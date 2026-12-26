(() => {
'use strict';
/* VORTEX · Powered by Nova Nexus — JS vanilla, sin dependencias.
   Pestañas: Seguimiento · Gráfico · Indicadores · Ajustes. Datos reales de Binance Spot (REST + WebSocket). */

const I = (n, z) => CCTI.svg(n, z); // iconos SVG (icons.js)
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const API = 'https://api.binance.com/api/v3';
/* Velas de VORTEX (las guarda el Motor del servidor en Firestore · candles/<PAR>_<15m|1h|4h>): si los exchanges no responden, el gráfico las usa.
   Se leen con una sola petición pública (sin iniciar sesión). */
if (window.CCTMarkets && CCTMarkets.setStore) CCTMarkets.setStore(async (sym, tf, n) => {
  if (!['15m', '1h', '4h'].includes(tf)) return null; const cfg = window.CCT_FIREBASE || {}; if (!cfg.projectId) return null;
  const r = await fetch(`https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/(default)/documents/candles/${encodeURIComponent(sym + '_' + tf)}?key=${cfg.apiKey}`); if (!r.ok) return null;
  const j = await r.json(), s = j && j.fields && j.fields.d && j.fields.d.stringValue; if (!s) return null;
  const cs = JSON.parse(s).map(a => ({t: +a[0], o: +a[1], h: +a[2], l: +a[3], c: +a[4], v: +a[5]})), ms = {'15m': 9e5, '1h': 36e5, '4h': 144e5}[tf];
  return cs.length && Date.now() - cs[cs.length - 1].t < 3 * ms ? cs.slice(-n) : null; // solo si están al día
});
const IV_MS = {'1m':6e4,'5m':3e5,'15m':9e5,'30m':18e5,'1h':36e5,'4h':144e5,'1d':864e5,'1w':6048e5,'1M':2592e6};
const INTERVALS = Object.keys(IV_MS);
const PANE = /[?&]pane=/.test(location.search); // gráficos extra (2.º a 5.º): la misma app dentro de un iframe, con su propio estado y sin sincronizar
const PANE_N = Math.min(10, Math.max(2, +((/[?&]pane=(\d+)/.exec(location.search) || [])[1]) || 2)); // hasta 10 gráficos
const STORE = PANE ? 'cct_pane' + PANE_N + '_v1' : 'cct_mobile_v1';
const ONEPT = ['horizontal', 'vertical', 'text', 'marker', 'hray', 'crossline', 'note', 'label', 'arrowup', 'arrowdown', 'flag', 'check', 'xmark', 'star', 'arrowleft', 'arrowright', 'avwap', 'signbuy', 'signsell', 'num', 'emoji'], THREEPT = ['channel', 'fibext', 'pitchfork', 'triangle', 'parallelogram', 'fibchannel', 'curve'];
const PRICE_ONLY = new Set(['avwap', 'rangevp']); // se calculan con las velas: siempre van en el precio, nunca en un panel
const TOOL_COL = {demand: '#089981', supply: '#f23645', signbuy: '#089981', signsell: '#f23645', avwap: '#548fff'}; // color de fábrica de las herramientas que ya significan algo
const EMO_OK = v => typeof v === 'string' && v.length <= 16 && /^[^\x00-\x7f]+$/.test(v), EMO_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
/* Patrones de varios puntos: se toca cada punto en orden (n = cuántos) */
const MULTI = {
  xabcd: {n: 5, labels: ['X', 'A', 'B', 'C', 'D']}, abcd: {n: 4, labels: ['A', 'B', 'C', 'D']}, trianglep: {n: 4, labels: ['A', 'B', 'C', 'D']},
  hs: {n: 7, labels: ['', 'Hombro', '', 'Cabeza', '', 'Hombro', '']}, impulse: {n: 6, labels: ['0', '1', '2', '3', '4', '5']}, abc: {n: 4, labels: ['0', 'A', 'B', 'C']},
  abcde: {n: 6, labels: ['0', 'A', 'B', 'C', 'D', 'E']}, doublep: {n: 5, labels: ['', '1', '', '2', '']},
  path: {n: 12, labels: [], open: true} // ruta: de 2 a 12 puntos; se termina tocando otra vez el último
};

/* ───────── Estado persistente ───────── */
const defaults = {
  symbols: ['BTCUSDT','ETHUSDT','SOLUSDT','BNBUSDT','XRPUSDT','DOGEUSDT'],
  symbol: 'BTCUSDT', interval: '1h',
  indicators: {derivs:true, oi:false, funding:false, lsr:false, taker:false, ema20:true, ema50:false, sma200:false, wma20:false, bollinger:false, vwap:false, supertrend:false, cross:false, rsi:true, macd:false, stoch:false, atr:false, obv:false, volume:true, vpvr:false, liqmap:false, adx:false, cci:false, willr:false, mfi:false, roc:false, stochrsi:false, ao:false, cmf:false, donchian:false, keltner:false, ichimoku:false, psar:false, patterns:false, dchan:false, nnIa:false, nnEma:false, nnTp:false, nnRules:false, nnSmc:false, nnOb:false, nnTrail:false, nnRev:false, nnSR:false, nnPiv:false, nnLiq:false, nnLiqBars:false, nnVP:false},
  groups: [], symGroup: {}, symColor: {}, wlists: [], wlCur: '', listRev: 0, drawTpl: [], light: false, chartStyle: {}, ctype: 'candles', layout: '1', stdParams: {}, stdHide: {}, candleZ: {}, drawings: {}, brush: {c: '#e9c36e', w: 3}, pine: [], designs: [], source: 'binance', ui: {}, novaSaved: null, novaParams: {}, alerts: [], acct: {start: 0, cur: 0, auto: true}, moveAlerts: {on: true, pct: 2, sound: true}, discord: {url: '', invite: '', on: {move: true, price: true, ind: true, s1h: true, s4h: true}, sent: {s1h: 0, s4h: 0}}
};
function sanTcast(t) { // Trades a Discord (solo el desarrollador): webhook del canal, qué trades y qué incluir
  t = t && typeof t === 'object' && !Array.isArray(t) ? t : {};
  const hook = /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d{5,25}\/[\w-]{20,120}$/;
  return {on: t.on === true, url: typeof t.url === 'string' && hook.test(t.url.trim()) ? t.url.trim() : '', real: t.real !== false, demo: t.demo === true, shot: t.shot !== false, close: t.close === true, wait: [0, 10, 20, 45].includes(+t.wait) ? +t.wait : 20, note: typeof t.note === 'string' ? t.note.slice(0, 300) : '', name: typeof t.name === 'string' ? t.name.slice(0, 32) : ''};
}
function sanAlert(a) {
  if (!a || typeof a.id !== 'string' || !/^([A-Z0-9][A-Z0-9_-]{1,24}(@[a-z]{2,12})?|\^?[A-Z0-9][A-Z0-9.=&-]{0,19}@yh)$/.test(a.symbol)) return null; // también monedas de otros exchanges (HYPEUSDT@binancef, BTCUSDT@bybit…): antes se borraban y nunca avisaban
  const base0 = {id: a.id, symbol: a.symbol, on: a.on !== false, note: String(a.note || '').slice(0, 140), created: +a.created || 0, firedAt: +a.firedAt || 0};
  if (['app', 'discord', 'both'].includes(a.notify)) base0.notify = a.notify;
  if (a.kind === 'ind') {
    if (!(a.interval in IV_MS) || !['pine', 'std', 'nova'].includes(a.src) || !a.spec || typeof a.spec !== 'object' || JSON.stringify(a.spec).length > 400) return null;
    return Object.assign(base0, {kind: 'ind', interval: a.interval, src: a.src, sid: typeof a.sid === 'string' ? a.sid.slice(0, 40) : '', spec: JSON.parse(JSON.stringify(a.spec)), label: String(a.label || '').slice(0, 120), repeat: a.repeat === 'every' ? 'every' : 'once', lastBar: +a.lastBar || 0, firedInfo: String(a.firedInfo || '').slice(0, 200)});
  }
  if (!Number.isFinite(a.price) || !(a.price > 0) || (a.dir !== 'up' && a.dir !== 'down')) return null;
  const pr = Object.assign(base0, {price: a.price, dir: a.dir, firedPrice: Number.isFinite(a.firedPrice) ? a.firedPrice : null});
  if (['up', 'down'].includes(a.cond)) pr.cond = a.cond; // cruce ascendente / descendente (sin cond = cruce normal)
  if (a.repeat === 'every') pr.repeat = 'every'; if (a.wait === true) pr.wait = true;
  if (Number.isFinite(+a.exp) && +a.exp > 0) pr.exp = Math.round(+a.exp); if (a.expired === true) pr.expired = true;
  return pr;
}
function sanAcct(a) { // saldo de la cuenta para la barra de progreso (USD)
  const q = a && typeof a === 'object' && !Array.isArray(a) ? a : {}, n = v => Number.isFinite(+v) && +v >= 0 && +v < 1e12 ? Math.round(+v * 100) / 100 : 0;
  const o = {start: n(q.start), cur: n(q.cur), auto: q.auto !== false}; if (q.ex === 'yes' || q.ex === 'no') o.ex = q.ex; return o; // ex: si aceptaste (o no) que el saldo de tu exchange llene la barra
}
function sanRisk(a) { // calculadora de riesgo: % por operación, apalancamiento, comisión, capital manual y si se muestra en los dibujos Long/Short
  const q = a && typeof a === 'object' && !Array.isArray(a) ? a : {}, n = (v, lo, hi, d) => Number.isFinite(+v) && +v >= lo && +v <= hi ? +v : d;
  return {pct: n(q.pct, .01, 100, 1), lev: Math.round(n(q.lev, 1, 200, 10)), fee: n(q.fee, 0, 1, .05), cap: n(q.cap, 0, 1e12, 0), show: q.show !== false};
}
function sanScrPush(a) { const q = a && typeof a === 'object' ? a : {}; return {on: q.on === true, h1: q.h1 !== false, h4: q.h4 !== false}; } // señales del Screener al celular
function sanMoveAlerts(a) { // avisos de movimientos bruscos del precio
  const q = a && typeof a === 'object' && !Array.isArray(a) ? a : {};
  return {on: q.on !== false, pct: Math.max(0.5, Math.min(25, Math.round((+q.pct || 2) * 10) / 10)), sound: q.sound !== false};
}
function sanConn(a) { // conectores (Telegram y webhook): se guardan en tu cuenta, privados
  const q = a && typeof a === 'object' && !Array.isArray(a) ? a : {}, K = ['price', 'ind', 'move', 'trade', 'bots', 'radar'];
  const kk = o => { const k = o && typeof o.k === 'object' ? o.k : {}; return Object.fromEntries(K.map(x => [x, k[x] !== false])); };
  const t = q.tg && typeof q.tg === 'object' ? q.tg : {}, w = q.wh && typeof q.wh === 'object' ? q.wh : {};
  const token = typeof t.token === 'string' && /^\d{5,12}:[A-Za-z0-9_-]{30,60}$/.test(t.token.trim()) ? t.token.trim() : '', chat = typeof t.chat === 'string' && /^(-?\d{3,20}|@[A-Za-z]\w{3,40})$/.test(t.chat.trim()) ? t.chat.trim() : '';
  let url = ''; try { const u = new URL(String(w.url || '')); if (u.protocol === 'https:' && String(w.url).length < 500) url = String(w.url); } catch {}
  return {tg: {on: t.on === true && !!(token && chat), token, chat, k: kk(t)}, wh: {on: w.on === true && !!url, url, k: kk(w)}};
}
function sanDiscord(a) { // Discord: webhook del canal #vortex, invitación al servidor y qué se envía (se guarda en la cuenta, privada del dueño)
  const q = a && typeof a === 'object' && !Array.isArray(a) ? a : {}, o = q.on && typeof q.on === 'object' ? q.on : {}, sn = q.sent && typeof q.sent === 'object' ? q.sent : {};
  const url = typeof q.url === 'string' && /^https:\/\/(?:(?:ptb|canary)\.)?discord(?:app)?\.com\/api\/webhooks\/\d{5,25}\/[\w-]{20,120}$/.test(q.url.trim()) ? q.url.trim() : '';
  const inv = typeof q.invite === 'string' && /^https:\/\/(?:discord\.gg\/|(?:www\.)?discord\.com\/invite\/)[\w-]{2,40}$/.test(q.invite.trim()) ? q.invite.trim() : '';
  const t = v => Number.isFinite(+v) && +v > 0 ? Math.round(+v) : 0;
  return {url, invite: inv, on: {bots: o.bots !== false, move: o.move !== false, price: o.price !== false, ind: o.ind !== false, s1h: o.s1h !== false, s4h: o.s4h !== false}, sent: {s1h: t(sn.s1h), s4h: t(sn.s4h)}};
}
const CTYPES = [['candles', 'Velas', 'c_candles'], ['hollow', 'Velas huecas', 'c_hollow'], ['ha', 'Heikin Ashi', 'c_ha'], ['bars', 'Barras OHLC', 'c_bars'], ['hlc', 'Barras HLC', 'c_hlc'], ['line', 'Línea', 'c_line'], ['area', 'Área', 'c_area'], ['step', 'Línea escalonada', 'c_step']];
const SOURCES = {yh: 'Mercados globales', binance: 'Binance Spot', binancef: 'Binance Futuros', bybit: 'Bybit Spot', bybitf: 'Bybit Perpetuos', okx: 'OKX Spot', okxf: 'OKX Perpetuos', coinbase: 'Coinbase', bingx: 'BingX Spot', bingxf: 'BingX Perpetuos', kucoin: 'KuCoin', gate: 'Gate.io', mexc: 'MEXC', bitget: 'Bitget', htx: 'HTX', kraken: 'Kraken', dom: 'Dominancia USDT/BTC'}; // exchanges (el exchange va en la clave del activo: BTCUSDT@bybit)
const CURSOR_MODES = ['Cruz', 'Flecha', 'Estrella', 'Órbita']; // tipo de puntero sobre el gráfico (la estrella deja estela al mantener presionado: star-cursor.js)
const CHART_DEF = {bg: '#07090e', grid: '', gridH: true, gridV: true, up: '#089981', down: '#f23645', upBorder: '', downBorder: '', upWick: '', downWick: '', hollow: false, cross: '', crossA: 55, crossS: 'Guiones', crossW: 1, cursor: 'Cruz', alertCol: '', alertA: 28, alertS: 'Puntos', alertW: 1,
  posCol: '', posA: 90, posS: 'Sólida', posW: 1, tpCol: '#20bf9f', tpA: 90, tpS: 'Guiones', tpW: 1, slCol: '#f06b79', slA: 90, slS: 'Guiones', slW: 1, liqCol: '#f0b90b', liqA: 55, liqS: 'Puntos', liqW: 1, ordCol: '#548fff', ordA: 90, ordS: 'Guiones', ordW: 1};
/* Colores del mercado (alcista / bajista) de TODA la app (no es el tema): velas, volumen, %, Mi seguimiento, mini gráficos, P&L…
   Cada combinación trae una versión para modo oscuro y otra para modo claro. Se pueden cambiar a mano después en Aspecto del gráfico. */
const UPDN = {
  clasico: {n: 'Clásico', up: '#089981', down: '#f23645', upL: '#089981', downL: '#f23645'},
  mono: {n: 'Monocromo', up: '#e9edf3', down: '#5e6878', upL: '#1d2330', downL: '#9aa3b2'},
  azul: {n: 'Océano', up: '#3b8cff', down: '#ff8a2a', upL: '#1f6fe0', downL: '#e8711a'},
  neon: {n: 'Neón', up: '#00e5a0', down: '#ff3d71', upL: '#00a874', downL: '#e0245a'},
  galaxia: {n: 'Galaxia', up: '#5ad1ff', down: '#b56bff', upL: '#1c9fd6', downL: '#8a3fe0'},
  aurora: {n: 'Aurora', up: '#4dffc3', down: '#b86bff', upL: '#0f9f74', downL: '#8a3fe0'},
  cometa: {n: 'Cometa', up: '#7ae7ff', down: '#ff5fa8', upL: '#1593b8', downL: '#d93a83'},
  supernova: {n: 'Supernova', up: '#ffcf5c', down: '#ff4f7b', upL: '#c48a00', downL: '#d9305a'}
}; // líneas de tus operaciones (entrada, TP, SL, liquidación y órdenes)
const TL_KINDS = ['pos', 'tp', 'sl', 'liq', 'ord'], TL_DASH = {'Sólida': [], Guiones: [6, 4], Puntos: [2, 4]};
function sanChartStyle(c) {
  const o = {}; if (!c || typeof c !== 'object' || Array.isArray(c)) return o;
  for (const k of ['bg', 'grid', 'up', 'down', 'upBorder', 'downBorder', 'upWick', 'downWick', 'cross', 'alertCol']) if (typeof c[k] === 'string' && /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(c[k])) o[k] = c[k];
  for (const k of ['gridH', 'gridV', 'hollow']) if (typeof c[k] === 'boolean') o[k] = c[k];
  if (typeof c.pal === 'string' && UPDN[c.pal] && c.pal !== 'clasico') o.pal = c.pal; // combinación de subida/bajada elegida en Personalización
  if (Number.isFinite(+c.crossA) && c.crossA !== '') o.crossA = Math.max(5, Math.min(100, Math.round(+c.crossA)));
  if (Number.isFinite(+c.crossW) && c.crossW !== '') o.crossW = Math.max(1, Math.min(4, Math.round(+c.crossW)));
  if (['Guiones', 'Sólida', 'Puntos'].includes(c.crossS)) o.crossS = c.crossS;
  if (CURSOR_MODES.includes(c.cursor)) o.cursor = c.cursor;
  if (Number.isFinite(+c.alertA) && c.alertA !== '') o.alertA = Math.max(5, Math.min(100, Math.round(+c.alertA)));
  if (Number.isFinite(+c.alertW) && c.alertW !== '') o.alertW = Math.max(1, Math.min(4, Math.round(+c.alertW)));
  if (['Guiones', 'Sólida', 'Puntos'].includes(c.alertS)) o.alertS = c.alertS;
  for (const k of TL_KINDS) { // líneas de entrada, TP, SL, liquidación y órdenes
    if (typeof c[k + 'Col'] === 'string' && /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(c[k + 'Col'])) o[k + 'Col'] = c[k + 'Col'];
    if (Number.isFinite(+c[k + 'A']) && c[k + 'A'] !== '') o[k + 'A'] = Math.max(5, Math.min(100, Math.round(+c[k + 'A'])));
    if (Number.isFinite(+c[k + 'W']) && c[k + 'W'] !== '') o[k + 'W'] = Math.max(1, Math.min(5, Math.round(+c[k + 'W'])));
    if (['Guiones', 'Sólida', 'Puntos'].includes(c[k + 'S'])) o[k + 'S'] = c[k + 'S'];
  }
  return o;
}
const STD_SCHEMA_BASE = {
  ema20: [['len', 'Período', 'int', 20, 1, 500], ['color', 'Color y opacidad', 'color', '#f5c568'], ['width', 'Grosor', 'int', 1, 1, 6], ['dash', 'Estilo de línea', 'string', 'Sólida', 0, 0, ['Sólida', 'Guiones', 'Puntos']]], ema50: [['len', 'Período', 'int', 50, 1, 500], ['color', 'Color y opacidad', 'color', '#6ca5f9'], ['width', 'Grosor', 'int', 1, 1, 6], ['dash', 'Estilo de línea', 'string', 'Sólida', 0, 0, ['Sólida', 'Guiones', 'Puntos']]],
  sma200: [['len', 'Período', 'int', 200, 1, 1000], ['color', 'Color y opacidad', 'color', '#b58dff'], ['width', 'Grosor', 'int', 1, 1, 6], ['dash', 'Estilo de línea', 'string', 'Sólida', 0, 0, ['Sólida', 'Guiones', 'Puntos']]], wma20: [['len', 'Período', 'int', 20, 1, 500], ['color', 'Color y opacidad', 'color', '#4dd0e1'], ['width', 'Grosor', 'int', 1, 1, 6], ['dash', 'Estilo de línea', 'string', 'Sólida', 0, 0, ['Sólida', 'Guiones', 'Puntos']]],
  bollinger: [['len', 'Período', 'int', 20, 2, 500], ['mult', 'Desviaciones', 'float', 2, .1, 10], ['color', 'Color y opacidad', 'color', '#748bab'], ['width', 'Grosor', 'int', 1, 1, 6], ['dash', 'Estilo de línea', 'string', 'Guiones', 0, 0, ['Sólida', 'Guiones', 'Puntos']], ['fill', 'Relleno entre bandas', 'color', '#748bab00']],
  rsi: [['len', 'Período', 'int', 14, 2, 200], ['color', 'Color y opacidad', 'color', '#bb9cff'], ['width', 'Grosor', 'int', 2, 1, 6], ['ob', 'Nivel sobrecompra', 'int', 70, 50, 100], ['os', 'Nivel sobreventa', 'int', 30, 0, 50]],
  macd: [['fast', 'Rápida', 'int', 12, 1, 200], ['slow', 'Lenta', 'int', 26, 2, 400], ['sig', 'Señal', 'int', 9, 1, 100], ['cLine', 'Color línea MACD', 'color', '#548fff'], ['cSig', 'Color señal', 'color', '#f5a623'], ['hUp', 'Histograma positivo', 'color', '#089981'], ['hDn', 'Histograma negativo', 'color', '#f23645'], ['width', 'Grosor', 'int', 1, 1, 6]],
  stoch: [['k', 'Longitud %K', 'int', 14, 1, 200], ['ks', 'Suavizado %K', 'int', 3, 1, 50], ['d', 'Suavizado %D', 'int', 3, 1, 50], ['cK', 'Color %K', 'color', '#548fff'], ['cD', 'Color %D', 'color', '#f5a623'], ['lo', 'Nivel inferior', 'int', 20, 0, 50], ['hi', 'Nivel superior', 'int', 80, 50, 100], ['width', 'Grosor', 'int', 1, 1, 6]],
  atr: [['len', 'Período', 'int', 14, 1, 200], ['color', 'Color y opacidad', 'color', '#e07b53'], ['width', 'Grosor', 'int', 1, 1, 6]],
  supertrend: [['len', 'Período ATR', 'int', 10, 1, 200], ['factor', 'Factor', 'float', 3, .1, 20], ['up', 'Color alcista', 'color', '#089981'], ['down', 'Color bajista', 'color', '#f23645'], ['width', 'Grosor', 'int', 1, 1, 6]],
  vwap: [['color', 'Color y opacidad', 'color', '#ff8a65'], ['width', 'Grosor', 'int', 1, 1, 6], ['dash', 'Estilo de línea', 'string', 'Sólida', 0, 0, ['Sólida', 'Guiones', 'Puntos']]], obv: [['color', 'Color y opacidad', 'color', '#2ec4b6'], ['width', 'Grosor', 'int', 1, 1, 6]],
  volume: [['up', 'Color alcista y opacidad', 'color', '#089981aa'], ['down', 'Color bajista y opacidad', 'color', '#f23645aa']],
  dchan: [['len', 'Longitud del pivote (velas)', 'int', 5, 2, 30], ['count', 'Escalas a revisar (1-3)', 'int', 3, 1, 3], ['ext', 'Extender a la derecha (velas)', 'int', 25, 0, 200], ['brk', 'Tolerancia de ruptura (× ATR)', 'float', 1, 0, 5], ['pole', 'Impulso mínimo del mástil (× ATR)', 'float', 4, 1, 20],
    ['fChUp', 'Mostrar: Canal alcista', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fChDn', 'Mostrar: Canal bajista', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fRange', 'Mostrar: Rango (canal lateral)', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fTriA', 'Mostrar: Triángulo ascendente', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fTriD', 'Mostrar: Triángulo descendente', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fTriS', 'Mostrar: Triángulo simétrico', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fPenU', 'Mostrar: Banderín alcista', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fPenD', 'Mostrar: Banderín bajista', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fFlagU', 'Mostrar: Bandera alcista', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fFlagD', 'Mostrar: Bandera bajista', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fWedU', 'Mostrar: Cuña ascendente', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fWedD', 'Mostrar: Cuña descendente', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fExp', 'Mostrar: Triángulo expansivo', 'string', 'Sí', 0, 0, ['Sí', 'No']],
    ['labels', 'Nombre de la figura', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['fill', 'Relleno suave', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['mid', 'Línea media', 'string', 'No', 0, 0, ['Sí', 'No']], ['cUp', 'Color figuras alcistas', 'color', '#20bf9fb0'], ['cDn', 'Color figuras bajistas', 'color', '#f23645b0'], ['cFlat', 'Color figuras neutrales', 'color', '#8796abb0'], ['width', 'Grosor', 'int', 1, 1, 4], ['dash', 'Estilo de línea', 'string', 'Puntos', 0, 0, ['Sólida', 'Guiones', 'Puntos']]],
  patterns: [['len', 'Longitud del pivote (velas)', 'int', 5, 2, 30], ['dev', 'Movimiento mínimo (× ATR)', 'float', 1.5, .2, 10], ['tol', 'Tolerancia de proporciones (%)', 'int', 10, 2, 30], ['min', 'Puntuación mínima (0-100)', 'int', 60, 0, 100], ['max', 'Máximo de patrones a mostrar', 'int', 3, 1, 10], ['keep', 'Antigüedad máxima (velas)', 'int', 200, 20, 1000],
    ['g123', '1-2-3', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['gabc', 'Corrección ABC', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['gharm', 'Armónicos (ABCD, Gartley, Bat, Butterfly, Crab, Cypher)', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['gchart', 'Chartistas (dobles, HCH, triángulos, cuñas)', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['gell', 'Ondas de Elliott', 'string', 'Sí', 0, 0, ['Sí', 'No']],
    ['labels', 'Etiquetas de los puntos', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['prz', 'Zona de reversión (PRZ) y objetivos', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['panel', 'Panel con los patrones detectados', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['cBull', 'Color alcista', 'color', '#089981'], ['cBear', 'Color bajista', 'color', '#f23645']],
  adx: [['len', 'Período', 'int', 14, 2, 100], ['cAdx', 'Color ADX', 'color', '#f5c568'], ['cP', 'Color +DI', 'color', '#089981'], ['cM', 'Color −DI', 'color', '#f23645'], ['lvl', 'Nivel de tendencia', 'int', 25, 5, 60], ['width', 'Grosor', 'int', 1, 1, 6]],
  cci: [['len', 'Período', 'int', 20, 2, 200], ['color', 'Color y opacidad', 'color', '#4dd0e1'], ['width', 'Grosor', 'int', 1, 1, 6]],
  willr: [['len', 'Período', 'int', 14, 2, 200], ['color', 'Color y opacidad', 'color', '#b58dff'], ['width', 'Grosor', 'int', 1, 1, 6]],
  mfi: [['len', 'Período', 'int', 14, 2, 200], ['color', 'Color y opacidad', 'color', '#ff8a65'], ['width', 'Grosor', 'int', 1, 1, 6]],
  roc: [['len', 'Período', 'int', 12, 1, 200], ['color', 'Color y opacidad', 'color', '#6ca5f9'], ['width', 'Grosor', 'int', 1, 1, 6]],
  stochrsi: [['rl', 'Longitud RSI', 'int', 14, 2, 100], ['sl', 'Longitud Estocástico', 'int', 14, 2, 100], ['ks', 'Suavizado %K', 'int', 3, 1, 50], ['ds', 'Suavizado %D', 'int', 3, 1, 50], ['cK', 'Color %K', 'color', '#548fff'], ['cD', 'Color %D', 'color', '#f5a623'], ['width', 'Grosor', 'int', 1, 1, 6]],
  ao: [['fast', 'Rápida', 'int', 5, 1, 100], ['slow', 'Lenta', 'int', 34, 2, 300], ['hUp', 'Color positivo', 'color', '#089981'], ['hDn', 'Color negativo', 'color', '#f23645']],
  cmf: [['len', 'Período', 'int', 20, 2, 200], ['hUp', 'Color positivo', 'color', '#089981'], ['hDn', 'Color negativo', 'color', '#f23645']],
  oi: [['color', 'Color y opacidad', 'color', '#f0b90b'], ['width', 'Grosor', 'int', 2, 1, 6]],
  funding: [['hUp', 'Color positivo', 'color', '#089981'], ['hDn', 'Color negativo', 'color', '#f23645']],
  lsr: [['cA', 'Color cuentas', 'color', '#6ca5f9'], ['cT', 'Color top traders', 'color', '#f5a623'], ['width', 'Grosor', 'int', 1, 1, 6]],
  taker: [['hUp', 'Color compradores', 'color', '#089981'], ['hDn', 'Color vendedores', 'color', '#f23645']],
  donchian: [['len', 'Período', 'int', 20, 2, 300], ['color', 'Color y opacidad', 'color', '#4dd0e1'], ['width', 'Grosor', 'int', 1, 1, 6], ['fill', 'Relleno entre bandas', 'color', '#4dd0e114']],
  keltner: [['len', 'Período EMA', 'int', 20, 2, 300], ['mult', 'Multiplicador ATR', 'float', 2, .1, 10], ['atr', 'Período ATR', 'int', 10, 1, 200], ['color', 'Color y opacidad', 'color', '#f5c568'], ['width', 'Grosor', 'int', 1, 1, 6], ['fill', 'Relleno entre bandas', 'color', '#f5c56814']],
  ichimoku: [['t', 'Tenkan', 'int', 9, 1, 100], ['k', 'Kijun', 'int', 26, 1, 200], ['b', 'Senkou B', 'int', 52, 1, 300], ['cT', 'Color Tenkan', 'color', '#2962ff'], ['cK', 'Color Kijun', 'color', '#b71c1c'], ['cUp', 'Nube alcista', 'color', '#08998133'], ['cDn', 'Nube bajista', 'color', '#f2364533'], ['cC', 'Color Chikou', 'color', '#43a047'], ['width', 'Grosor', 'int', 1, 1, 6]],
  psar: [['step', 'Paso', 'float', .02, .001, .5], ['max', 'Máximo', 'float', .2, .01, 1], ['up', 'Color alcista', 'color', '#089981'], ['down', 'Color bajista', 'color', '#f23645']],
  liqmap: [['rows', 'Resolución (filas de precio)', 'int', 160, 40, 300], ['gain', 'Intensidad (%)', 'int', 100, 30, 400], ['alpha', 'Opacidad (%)', 'int', 80, 20, 100],
    ['prof', 'Perfil de liquidaciones a la derecha', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['marks', 'Marcar las zonas más fuertes (imanes)', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['real', 'Liquidaciones reales en vivo (burbujas)', 'string', 'Sí', 0, 0, ['Sí', 'No']]],
  vpvr: [['rows', 'Número de filas', 'int', 24, 4, 200], ['va', 'Área de valor (% del volumen)', 'int', 70, 10, 100], ['mode', 'Volumen', 'string', 'Arriba/Abajo', 0, 0, ['Arriba/Abajo', 'Total', 'Delta']], ['place', 'Ubicación', 'string', 'Derecha', 0, 0, ['Derecha', 'Izquierda']], ['wpct', 'Ancho (% del gráfico)', 'int', 30, 5, 90],
    ['cUp', 'Volumen comprador (arriba)', 'color', '#2962ff'], ['cDn', 'Volumen vendedor (abajo)', 'color', '#fbc02d'], ['pocOn', 'Línea POC', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['cPoc', 'Color POC', 'color', '#ff5252'], ['vaOn', 'Líneas VAH / VAL', 'string', 'Sí', 0, 0, ['Sí', 'No']], ['cVa', 'Color VAH / VAL', 'color', '#2962ff']]
};
/* Copias de un mismo indicador (dos EMA, tres SMA…): la copia se llama base_c2, base_c3… y usa el esquema de su base */
const COPYABLE = {ema20: 'EMA', sma200: 'SMA', wma20: 'WMA', bollinger: 'Bollinger'}, COPY_RE = /^(ema20|sma200|wma20|bollinger)_c(\d{1,2})$/, MAX_COPIES = 8;
const baseOf = k => { const m = COPY_RE.exec(k); return m ? m[1] : k; }, isCopy = k => COPY_RE.test(k);
const STD_SCHEMA = new Proxy(STD_SCHEMA_BASE, {get: (t, k) => typeof k === 'string' && isCopy(k) ? t[baseOf(k)] : t[k]});
const COPY_COLS = ['#ff7ab6', '#4dd0e1', '#9ccc65', '#ffb74d', '#b39ddb', '#4fc3f7', '#f06292', '#aed581'];
const copyKeys = b => Object.keys(state.indicators || {}).filter(k => baseOf(k) === b && isCopy(k)).sort((x, y) => +x.split('_c')[1] - +y.split('_c')[1]);
function addCopy(b) { // agrega otra copia del indicador con su propio color (y para la EMA, otro período) y la deja encendida
  if (!COPYABLE[b]) return null; if (!indRoom()) return null; const have = copyKeys(b); if (have.length >= MAX_COPIES) { toast(`Máximo ${MAX_COPIES + 1} ${COPYABLE[b]}`); return null; }
  let n = 2; while (state.indicators[`${b}_c${n}`] !== undefined) n++; const k = `${b}_c${n}`;
  const q = Object.assign({}, (state.stdParams || {})[b]); q.color = COPY_COLS[(n - 2) % COPY_COLS.length];
  if (b !== 'bollinger') q.len = [50, 100, 200, 9, 21, 34, 89, 144][(n - 2) % 8];
  state.indicators[k] = true; state.stdParams = sanStdParams(Object.assign({}, state.stdParams, {[k]: q})); return k;
}
function removeCopy(k) { if (!isCopy(k)) return; delete state.indicators[k]; if (state.stdParams) delete state.stdParams[k]; if (state.stdHide) delete state.stdHide[k]; }
function bbands(c, bl, bm) { const n = c.length, m = sma(c, bl), up = Array(n).fill(null), lo = Array(n).fill(null); for (let i = bl - 1; i < n; i++) { let s = 0; for (let j = i - bl + 1; j <= i; j++) { const d = c[j] - m[i]; s += d * d; } const sd = Math.sqrt(s / bl); up[i] = m[i] + bm * sd; lo[i] = m[i] - bm * sd; } return {up, lo}; }
const sp = (key, name) => { const v = state.stdParams && state.stdParams[key] && state.stdParams[key][name]; if (v !== undefined) return v; const e = (STD_SCHEMA[key] || []).find(x => x[0] === name); return e ? e[3] : undefined; };
function sanStdParams(p) {
  const o = {}; if (!p || typeof p !== 'object' || Array.isArray(p)) return o;
  for (const key of [...Object.keys(STD_SCHEMA_BASE), ...Object.keys(p).filter(isCopy).slice(0, 40)]) { const src = p[key]; if (!src || typeof src !== 'object') continue; const q = {};
    for (const [nm, , type, def, mn, mx, opts] of STD_SCHEMA[key]) { const v = src[nm]; if (type === 'color') { if (typeof v === 'string' && /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/.test(v) && v !== def) q[nm] = v; } else if (type === 'string') { if (typeof v === 'string' && opts && opts.includes(v) && v !== def) q[nm] = v; } else if (Number.isFinite(v)) { const x = type === 'int' ? Math.round(v) : v; if (x >= mn && x <= mx && x !== def) q[nm] = x; } }
    if (Object.keys(q).length) o[key] = q; }
  return o;
}
const PLUS_IND = ['vpvr', 'dchan', 'patterns'], PLUS_FREE = ['autofib']; // indicadores que se desbloquean con el plan Plus
const stdOn = k => !!state.indicators[k] && !(state.stdHide && state.stdHide[k]) && !(PLUS_IND.includes(k) && !planOk('proInd')); // activo y no oculto con el ojito de la leyenda
const stdName = k => isCopy(k) ? (baseOf(k) === 'bollinger' ? `Bollinger ${sp(k, 'len')}` : `${COPYABLE[baseOf(k)]} ${sp(k, 'len')}`) : ({derivs: 'Derivados en vivo', oi: 'Interés abierto', funding: 'Funding', lsr: 'Ratio Long/Short', taker: 'Compra/venta agresiva', ema20: `EMA ${sp('ema20', 'len')}`, ema50: `EMA ${sp('ema50', 'len')}`, sma200: `SMA ${sp('sma200', 'len')}`, wma20: `WMA ${sp('wma20', 'len')}`, bollinger: 'Bollinger', vwap: 'VWAP', supertrend: 'Supertrend', rsi: `RSI ${sp('rsi', 'len')}`, macd: 'MACD', stoch: 'Estocástico', atr: 'ATR', obv: 'OBV', volume: 'Volumen', adx: `ADX ${sp('adx', 'len')}`, cci: `CCI ${sp('cci', 'len')}`, willr: `Williams %R ${sp('willr', 'len')}`, mfi: `MFI ${sp('mfi', 'len')}`, roc: `ROC ${sp('roc', 'len')}`, stochrsi: 'Estoc. RSI', ao: 'Awesome Osc.', cmf: `CMF ${sp('cmf', 'len')}`, donchian: `Donchian ${sp('donchian', 'len')}`, keltner: `Keltner ${sp('keltner', 'len')}`, ichimoku: 'Ichimoku', psar: 'Parabolic SAR', vpvr: 'VPVR', liqmap: 'Liquidaciones (heatmap)', patterns: 'Patrones', dchan: 'Figuras dinámicas', cross: 'Cruces EMA 20/50'}[k] || k);
const DASHES = {'Sólida': [], 'Guiones': [6, 4], 'Puntos': [1.5, 3]};
const lineSty = key => ({w: sp(key, 'width') || 1.4, d: DASHES[sp(key, 'dash')] || []});
const OLD_BG = /^#(0d1019|101725|090e19)$/i; // fondos por defecto anteriores: pasan al tema nuevo más oscuro
const tlSty = k => { const c = cstyle(); return {col: c[k + 'Col'] || CHART_DEF[k + 'Col'] || '', a: (+c[k + 'A'] || CHART_DEF[k + 'A'] || 90) / 100, w: +c[k + 'W'] || 1, d: TL_DASH[c[k + 'S']] || TL_DASH[CHART_DEF[k + 'S']] || []}; }; // estilo de cada línea de tus operaciones (Aspecto del gráfico)
const cstyle = () => { const o = Object.assign({}, CHART_DEF, state.chartStyle || {}); { const P = UPDN[o.pal], cs = state.chartStyle || {}, lt = document.body.classList.contains('light'); if (P) { if (!cs.up) o.up = lt ? P.upL : P.up; if (!cs.down) o.down = lt ? P.downL : P.down; } } if (OLD_BG.test(o.bg || '')) o.bg = CHART_DEF.bg; if (!(state.chartStyle && state.chartStyle.bg) && document.body.classList.contains('light')) o.bg = ''; return o; }; // fondo por defecto #07090e (el tema claro conserva el suyo)
let updnKey = '';
const txtOn = c => { const m = /^#?([\da-f]{6})/i.exec(String(c)); if (!m) return '#fff'; const n = parseInt(m[1], 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255 > .66 ? '#10151f' : '#fff'; }; // texto legible sobre colores claros (p. ej. velas blancas)
function syncUpDown() { // los verdes/rojos de la interfaz (--green / --red) siguen a los colores de las velas cuando no son los de siempre
  const c = cstyle(), up = String(c.up || '').slice(0, 7), dn = String(c.down || '').slice(0, 7), lt = document.body.classList.contains('light'), k = up + dn + lt;
  if (k === updnKey) return; updnKey = k; const def = up.toLowerCase() === CHART_DEF.up && dn.toLowerCase() === CHART_DEF.down;
  for (const el of [document.documentElement, document.body]) for (const [v, col] of [['--green', up], ['--red', dn], ['--up', up], ['--down', dn]]) { if (def && v.length > 4) el.style.removeProperty(v); else if (def) el.style.removeProperty(v); else el.style.setProperty(v, col, 'important'); }
  document.documentElement.classList.toggle('vx-updn', !def);
  setTimeout(() => { try { renderWatch(); } catch {} }, 0); // la lista se repinta con los colores nuevos (después: al abrir aún no está todo listo)
}
function setUpDown(id) { // elegir una combinación: borra los colores puestos a mano en las velas para que se vea la combinación completa
  if (!UPDN[id]) return; const cs = Object.assign({}, state.chartStyle || {}); for (const k of ['up', 'down', 'upBorder', 'downBorder', 'upWick', 'downWick']) delete cs[k];
  if (id === 'clasico') delete cs.pal; else cs.pal = id; state.chartStyle = sanChartStyle(cs); save(); syncUpDown(); scheduleRender(); toast('Paleta del mercado: ' + UPDN[id].n);
}
const DEVS = ['pc', 'tab', 'movil'], DEV = DEVS.includes(window.__vxDev) ? window.__vxDev : 'pc'; // cada aparato de tu cuenta guarda sus propias medidas
function sanPaneSizes(p) {
  const sizes = {};
  if (p?.paneH && typeof p.paneH === 'object' && !Array.isArray(p.paneH)) {
    sizes.paneH = {};
    for (const [key, raw] of Object.entries(p.paneH)) {
      const value = typeof raw === 'string' ? Number(raw) : raw;
      if (!/^[a-z\d:_.-]{1,80}$/i.test(key) || !Number.isFinite(value)) continue;
      if (value > 0 && value <= 1) sizes.paneH[key] = +value.toFixed(4);
      else if (value >= 20 && value <= 3000) sizes.paneH[key] = Math.round(value); // alturas antiguas en píxeles
    }
  }
  const scale = Number(p?.paneScale);
  if (scale >= .6 && scale <= 3) sizes.paneScale = scale;
  if (Number.isSafeInteger(p?.sizeAt) && p.sizeAt > 0) sizes.sizeAt = p.sizeAt;
  if (typeof p?.sizeTab === 'string' && /^[a-z0-9]{3,12}$/.test(p.sizeTab)) sizes.sizeTab = p.sizeTab;
  return sizes;
}
/* Preferencias de interfaz que también viajan a la cuenta: altura de paneles, tamaño de paneles, opciones del dibujo (imán, bloquear…) y color/ícono de la app */
function sanUi(u) {
  const q = u && typeof u === 'object' && !Array.isArray(u) ? u : {}, o = {};
  const sanPanes = c => { const r = sanPaneSizes(c); if (c && typeof c === 'object') { if (c.lay && typeof c.lay === 'object') { r.lay = {}; for (const k of ['side', 'code']) if (c.lay[k] >= 200 && c.lay[k] <= 1200) r.lay[k] = Math.round(c.lay[k]); if (c.lay.sideOff === true) r.lay.sideOff = true; } if (c.man && typeof c.man === 'object' && !Array.isArray(c.man)) { const m = {}; for (const [k, v] of Object.entries(c.man).slice(0, 24)) if (/^[A-Za-z0-9:_-]{1,40}$/.test(k) && Array.isArray(v) && v.length === 2 && v.every(Number.isFinite) && v[1] > v[0]) m[k] = [+v[0], +v[1]]; r.man = m; } if (Array.isArray(c.order)) r.order = c.order.filter(k => typeof k === 'string' && /^[A-Za-z0-9:_-]{1,40}$/.test(k)).slice(0, 64); } return r; };
  if (q.panes && typeof q.panes === 'object') { o.panes = {}; for (const k of DEVS) if (q.panes[k]) o.panes[k] = sanPanes(q.panes[k]); if (!q.panes.tab && DEV === 'tab' && q.panes.movil) o.panes.tab = sanPanes(q.panes.movil); } // medidas de PC, tablet y celular por separado (antes la tablet usaba las del celular: las hereda una vez)
  if (q.dopt && typeof q.dopt === 'object' && !Array.isArray(q.dopt)) { const d = {}; for (const k of ['magnet', 'stay', 'lock', 'hide']) if (typeof q.dopt[k] === 'boolean') d[k] = q.dopt[k]; o.dopt = d; }
  if (typeof q.icon === 'string' && /^[a-z][a-z0-9]{2,11}$/.test(q.icon)) o.icon = q.icon;
  if (q.prefs && typeof q.prefs === 'object') o.prefs = CCTPrefs.sanitize(q.prefs);
  if (q.favBar && typeof q.favBar === 'object') { const f = q.favBar, c01 = v => Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : null; o.favBar = {show: f.show !== false, x: c01(f.x), y: c01(f.y), mx: c01(f.mx), my: c01(f.my), mode: f.mode === 'flotante' ? 'flotante' : 'fija'}; }
  if (Array.isArray(q.pillFavs)) o.pillFavs = q.pillFavs.filter(x => typeof x === 'string' && /^[A-Za-z0-9-]{2,40}$/.test(x)).slice(0, 5); // favoritos de la píldora del celular (se sincronizan con tu cuenta)
  if (typeof q.symMin === 'boolean') o.symMin = q.symMin; // caja del precio minimizada (solo moneda y precio)
  if (Array.isArray(q.favs)) o.favs = q.favs.filter(x => typeof x === 'string' && /^[a-zA-Z0-9]{2,24}$/.test(x)).slice(0, 24);
  if (Array.isArray(q.myColors)) o.myColors = [...new Set(q.myColors.filter(x => typeof x === 'string' && /^#[0-9a-f]{6}$/i.test(x)).map(x => x.toLowerCase()))].slice(0, 20); // «Mis colores» de la paleta (se comparten en toda la app y en tu cuenta)
  return o;
}
function sanDrawExtra(d) { // estilo propio de cada dibujo: color, grosor, estilo de línea, texto, bloqueo y visibilidad
  const o = {...d}, hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);
  if (o.col != null && !hex(o.col)) delete o.col;
  if (o.tc != null && !hex(o.tc)) delete o.tc;
  if (o.lw != null) { const v = +o.lw; if (Number.isFinite(v) && v > 0) o.lw = Math.min(24, Math.max(.5, v)); else delete o.lw; }
  if (o.ds != null && o.ds !== 'dash' && o.ds !== 'dot') delete o.ds;
  if (o.ts != null) { const v = Math.round(+o.ts); if (Number.isFinite(v)) o.ts = Math.max(8, Math.min(36, v)); else delete o.ts; }
  if (o.label != null) { o.label = String(o.label).slice(0, 80); if (!o.label) delete o.label; }
  if (o.sm != null) { const m = o.sm, n = v => Number.isFinite(+v) ? +v : undefined; if (!m || typeof m !== 'object' || Array.isArray(m)) delete o.sm; else o.sm = {on: m.on === true, be: m.be !== false, trail: m.trail !== false, al: m.al !== false, phase: ['wait', 'live', 'out'].includes(m.phase) ? m.phase : 'wait', s0: n(m.s0), at: n(m.at), ext: n(m.ext), bh: n(m.bh), bl: n(m.bl), warned: m.warned === true, ntp: m.ntp === true, nosl: m.nosl === true, exw: n(m.exw), fa: n(m.fa), res: ['tp', 'sl', 'be', 'trail', ''].includes(m.res) ? m.res : undefined}; } // caja inteligente
  if (o.pane != null && !(typeof o.pane === 'string' && /^[A-Za-z0-9:_.-]{1,60}$/.test(o.pane))) delete o.pane; // dibujo sobre un panel (oscilador, RSI…)
  if (o.sp != null) { const v = +o.sp; if (Number.isFinite(v) && (v > 0 || o.pane)) o.sp = v; else delete o.sp; } // en un panel los valores pueden ser negativos (MACD…) // Long/Short: precio del stop puesto a mano
  if (o.gc != null && !hex(o.gc)) delete o.gc; if (o.rc != null && !hex(o.rc)) delete o.rc; // Long/Short: color del objetivo y del stop
  for (const k of ['nt', 'no', 'ns', 'nr']) if (o[k] !== true) delete o[k]; // Long/Short: ocultar título / texto del objetivo / texto del stop
  if (o.lv != null) { const v = Math.round(+o.lv); if (v >= 1 && v <= 125) o.lv = v; else delete o.lv; } // Long/Short agregado desde Atlas: apalancamiento de su plan
  if (o.emo != null && !EMO_OK(o.emo)) delete o.emo; // herramienta Emoji
  if (o.lock !== true) delete o.lock; if (o.hide !== true) delete o.hide;
  if (o.o != null) { const x = CCTDrawCfg.sanitize(o.o); if (x) o.o = x; else delete o.o; } // ajustes propios de la herramienta (niveles, fondo, extensiones…)
  return o;
}
function tabCfgSan(cfg) { // configuración propia de cada pestaña (indicadores, sus ajustes, colores, paneles): misma limpieza que una plantilla
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return {}; const d = sanDesigns([{id: 'tab', name: 'tab', snap: cfg}], 200000)[0]; if (!d) return {}; // con el tope chico de las plantillas, una pestaña con muchos ajustes perdía los suyos y mostraba los de la anterior
  delete d.snap.ctype; return {cfg: d.snap};
}
const DESIGN_KEYS = ['indicators', 'stdParams', 'stdHide', 'candleZ', 'pine', 'chartStyle', 'ctype', 'novaParams', 'novaSaved', 'pn'];
const sanCandleZ = z => z && typeof z === 'object' && !Array.isArray(z) ? Object.fromEntries(Object.entries(z).filter(([k, v]) => k === 'lock' ? ['top', 'bot', 'mid'].includes(v) : /^m:[^<>"']{1,80}$/.test(k) && (v === 1 || v === -1)).slice(0, 80)) : {}; // lugar de las velas frente a cada indicador (1 = el indicador va delante, -1 = detrás) y si están fijadas
function sanDesigns(a, max = 24000) { // diseños guardados (configuración completa del gráfico): máx. 20 y de tamaño acotado, viajan a la cuenta
  const out = [], seen = new Set(); if (!Array.isArray(a)) return out;
  for (const d of a) {
    if (!d || typeof d !== 'object' || typeof d.id !== 'string' || !/^[\w-]{1,24}$/.test(d.id) || seen.has(d.id) || !d.snap || typeof d.snap !== 'object' || Array.isArray(d.snap)) continue;
    const s = {}; for (const k of DESIGN_KEYS) if (d.snap[k] !== undefined) s[k] = d.snap[k];
    if (s.candleZ) s.candleZ = sanCandleZ(s.candleZ); if (s.chartStyle) s.chartStyle = sanChartStyle(s.chartStyle); if (s.stdParams) s.stdParams = sanStdParams(s.stdParams);
    if (s.pn) {
      const q = s.pn, order = Array.isArray(q.order) ? q.order.filter(x => typeof x === 'string').slice(0, 64) : [];
      if (q.byMode) {
        const byMode = {};
        for (const mode of DEVS) if (q.byMode[mode]) byMode[mode] = sanPaneSizes(q.byMode[mode]);
        s.pn = {byMode, order};
      } else s.pn = {paneH: {}, paneScale: 1.25, ...sanPaneSizes(q), order}; // plantillas anteriores
    }
    if (JSON.stringify(s).length > max) continue;
    seen.add(d.id); out.push({id: d.id, name: String(d.name || 'Diseño').slice(0, 40), t: +d.t || 0, snap: s}); if (out.length >= 20) break;
  }
  return out;
}
/* Nexus Pixel personalizado: tu estilo, reglas, notas, cómo te habla y cómo dibuja (se edita en la tarjeta de Pixel de la IA) */
const PIX_OPT = {estilo: ['scalping', 'intradía', 'swing', 'largo plazo'], riesgo: ['conservador', 'moderado', 'agresivo'], tono: ['corto y directo', 'explicado paso a paso'], trato: ['amigable', 'serio', 'divertido'], color: ['purple', 'blue', 'orange', 'mint', 'red'], completo: ['sr', 'trend', 'channel', 'range', 'fib']};
function sanPixel(x) {
  const q = x && typeof x === 'object' && !Array.isArray(x) ? x : {}, pick = (k, d) => PIX_OPT[k].includes(q[k]) ? q[k] : d, txt = (v, n) => typeof v === 'string' ? v.slice(0, n) : '', hex = v => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : '';
  return {nombre: txt(q.nombre, 30), estilo: pick('estilo', 'intradía'), riesgo: pick('riesgo', 'moderado'), tono: pick('tono', 'corto y directo'), trato: pick('trato', 'amigable'), color: pick('color', 'purple'),
    tfs: Array.isArray(q.tfs) ? q.tfs.filter(t => INTERVALS.includes(t)).slice(0, 6) : [], reglas: txt(q.reglas, 1500), notas: txt(q.notas, 1000),
    sr: Math.max(1, Math.min(5, Math.round(+q.sr) || 3)), colSup: hex(q.colSup), colRes: hex(q.colRes),
    tips: q.tips !== false, vigia: [0, 5, 15, 30].includes(+q.vigia) && q.vigia != null && q.vigia !== '' ? +q.vigia : 15, completo: Array.isArray(q.completo) && q.completo.filter(k => PIX_OPT.completo.includes(k)).length ? q.completo.filter(k => PIX_OPT.completo.includes(k)) : ['sr', 'trend', 'channel'], at: +q.at || 0};
}
const sanTpl = t => ({...(typeof t.k === 'string' && /^[a-z0-9_]{1,24}$/i.test(t.k) ? {k: t.k} : {}), ...(/^#[0-9a-f]{6}$/i.test(t.gc) ? {gc: t.gc} : {}), ...(/^#[0-9a-f]{6}$/i.test(t.rc) ? {rc: t.rc} : {}), ...['nt', 'no', 'ns', 'nr'].reduce((a, f) => typeof t[f] === 'boolean' ? (a[f] = t[f], a) : a, {}), ...(/^#[0-9a-f]{6}$/i.test(t.col) ? {col: t.col} : {}), ...(Number.isFinite(+t.lw) && +t.lw > 0 ? {lw: Math.min(24, +t.lw)} : {}), ...(t.ds === 'dash' || t.ds === 'dot' ? {ds: t.ds} : {}), ...(/^#[0-9a-f]{6}$/i.test(t.tc) ? {tc: t.tc} : {}), ...(Number.isFinite(+t.ts) && +t.ts > 0 ? {ts: Math.max(8, Math.min(36, Math.round(+t.ts)))} : {}), ...(typeof t.tx === 'string' && t.tx.trim() ? {tx: t.tx.slice(0, 200)} : {}), ...dSanO(t.o)});
function dSanO(o) { const x = o ? CCTDrawCfg.sanitize(o) : null; return x ? {o: x} : {}; } // ajustes propios de la herramienta (draw-cfg.js)
function merge(s) {
  const o = {...structuredClone(defaults), ...s};
  o.indicators = {...defaults.indicators, ...(s.indicators || {})};
  for (const k of Object.keys(o.indicators)) if (/_c\d+$/.test(k) && (!isCopy(k) || typeof o.indicators[k] !== 'boolean')) delete o.indicators[k]; // copias (EMA 2, SMA 2…): solo las válidas
  if (!o.drawings || typeof o.drawings !== 'object' || Array.isArray(o.drawings)) o.drawings = {};
  { // pincel: solo trazos bien formados y de tamaño acotado (el estado completo viaja en un documento de Firestore de máx. 1 MB)
    const okPt = q => Array.isArray(q) && q.length === 2 && Number.isFinite(q[0]) && Number.isFinite(q[1]);
    for (const k of Object.keys(o.drawings)) {
      const arr = Array.isArray(o.drawings[k]) ? o.drawings[k] : [];
      const clean = arr.filter(d => d && typeof d === 'object' && (d.type === 'brush' ? (Array.isArray(d.pts) && d.pts.length >= 2 && d.pts.length <= 400 && d.pts.every(okPt)) : (d.pts == null || (Array.isArray(d.pts) && d.pts.length >= 2 && d.pts.length <= 12 && d.pts.every(q => q && Number.isFinite(q.t) && Number.isFinite(q.p)))))).slice(-300)
        .map(d => d.type === 'brush' ? {id: String(d.id || '').slice(0, 16), type: 'brush', pts: d.pts, a: {t: d.pts[0][0], p: d.pts[0][1]}, col: /^#[0-9a-f]{6}$/i.test(d.col) ? d.col : '#e9c36e', w: Math.max(1, Math.min(24, +d.w || 3)), ...(d.hl === true ? {hl: true} : {}), ...(d.lock === true ? {lock: true} : {}), ...(d.hide === true ? {hide: true} : {}), ...(typeof d.pane === 'string' && /^[A-Za-z0-9:_.-]{1,60}$/.test(d.pane) ? {pane: d.pane} : {}), ...dSanO(d.o)} : sanDrawExtra(d));
      if (clean.length) o.drawings[k] = clean; else delete o.drawings[k];
    }
    const bq = o.brush && typeof o.brush === 'object' ? o.brush : {};
    o.brush = {c: /^#[0-9a-f]{6}$/i.test(bq.c) ? bq.c : '#e9c36e', w: Math.max(1, Math.min(24, Math.round(+bq.w) || 3))};
    o.emo = o.emo && typeof o.emo === 'object' && EMO_OK(o.emo.c) ? {c: o.emo.c, r: (Array.isArray(o.emo.r) ? o.emo.r : []).filter(EMO_OK).slice(0, 8)} : null; // último emoji y recientes de la herramienta Emoji
    o.lastStyle = o.lastStyle && typeof o.lastStyle === 'object' && !Array.isArray(o.lastStyle) ? Object.fromEntries(Object.entries(o.lastStyle).filter(([k, v]) => /^[a-z0-9_]{1,24}$/i.test(k) && v && typeof v === 'object').slice(0, 100).map(([k, t]) => [k, sanTpl(t)])) : {}; // última configuración por herramienta
    o.drawTpl = Array.isArray(o.drawTpl) ? o.drawTpl.filter(t => t && typeof t === 'object' && typeof t.n === 'string' && t.n.trim()).slice(0, 80).map(t => ({n: t.n.slice(0, 24), ...sanTpl(t)})) : [];
  }
  o.novaParams = o.novaParams && typeof o.novaParams === 'object' && !Array.isArray(o.novaParams) ? Object.fromEntries(Object.entries(o.novaParams).filter(([k, v]) => /^[a-zA-Z0-9]{1,24}$/.test(k) && (typeof v === 'number' ? Number.isFinite(v) : typeof v === 'boolean' || (typeof v === 'string' && v.length < 400))).slice(0, 120)) : {};
  o.ui = sanUi(o.ui); o.acct = sanAcct(o.acct); o.risk = sanRisk(o.risk); o.moveAlerts = sanMoveAlerts(o.moveAlerts); o.scrPush = sanScrPush(o.scrPush); o.discord = sanDiscord(o.discord); o.tcast = sanTcast(o.tcast); o.conn = sanConn(o.conn);
  o.novaSaved = o.novaSaved && typeof o.novaSaved === 'object' && !Array.isArray(o.novaSaved) ? o.novaSaved : null;
  o.pine = Array.isArray(o.pine) ? o.pine.filter(p => p && typeof p.sid === 'string').slice(0, 12).map(p => Object.assign({sid: p.sid, on: p.on !== false, inputs: p.inputs && typeof p.inputs === 'object' && !Array.isArray(p.inputs) ? p.inputs : {}}, p.style && typeof p.style === 'object' && !Array.isArray(p.style) ? {style: p.style} : {}, p.vis && typeof p.vis === 'object' && !Array.isArray(p.vis) ? {vis: p.vis} : {}, ['main', 'top', 'bottom'].includes(p.pane) ? {pane: p.pane} : {}, p.hide === true ? {hide: true} : {})) : [];
  { // Nova Nexus: queda un solo indicador, el completo (Pine, en Mis indicadores). El módulo nativo antiguo se apaga y, si estaba encendido, se pasa al completo para no perderlo
    const nnKeys = Object.keys(o.indicators).filter(k => /^nn[A-Z]/.test(k)), nnWasOn = nnKeys.some(k => o.indicators[k]);
    nnKeys.forEach(k => { o.indicators[k] = false; }); o.novaSaved = null;
    if (nnWasOn && !o.pine.some(p => p.sid === 'cat:nova-nexus') && o.pine.length < 12) o.pine.unshift({sid: 'cat:nova-nexus', on: true, inputs: {}});
  }
  o.source = Object.prototype.hasOwnProperty.call(SOURCES, o.source) ? o.source : 'binance';
  if (o.source !== 'binance' && window.CCTMarkets) { // antes la fuente era global: ahora cada activo lleva su exchange; se conservan los que ya usaba
    const sv = o.source, cv = k => { if (k.includes('@')) return k; const p = CCTMarkets.splitQ(k); return CCTMarkets.mk(['okx', 'coinbase', 'bingx'].includes(sv) && p ? p[0] + '-' + p[1] : k, sv); };
    o.symbols = o.symbols.map(cv); if (typeof o.symbol === 'string') o.symbol = cv(o.symbol); o.source = 'binance';
  }
  { // secciones del seguimiento: [{id, name, collapsed}] y a cuál pertenece cada activo
    const gs = []; if (Array.isArray(o.groups)) for (const x of o.groups.slice(0, 30)) if (x && typeof x.id === 'string' && /^[\w-]{1,24}$/.test(x.id) && typeof x.name === 'string' && !gs.some(y => y.id === x.id)) gs.push({id: x.id, name: x.name.slice(0, 40), collapsed: !!x.collapsed});
    o.groups = gs; const sg = {}; if (o.symGroup && typeof o.symGroup === 'object' && !Array.isArray(o.symGroup)) for (const [k, v] of Object.entries(o.symGroup)) if (o.symbols.includes(k) && gs.some(y => y.id === v)) sg[k] = v;
    o.symGroup = sg;
    const sc = {}; if (o.symColor && typeof o.symColor === 'object' && !Array.isArray(o.symColor)) for (const [k, v] of Object.entries(o.symColor)) if (o.symbols.includes(k) && TAGS.some(t => t[0] === v)) sc[k] = v;
    o.symColor = sc; o.listRev = Number.isFinite(+o.listRev) && +o.listRev > 0 ? +o.listRev : 0;
  }
  { // varias listas de seguimiento (cripto, forex…): la activa vive en symbols/groups/symGroup/symColor; las demás guardadas aquí
    const okSym = k => typeof k === 'string' && k.length <= 48 && /^\^?[\w.:\/=&-]+(@[a-z0-9]{2,12})?$/i.test(k), wl = [];
    if (Array.isArray(o.wlists)) for (const x of o.wlists.slice(0, 20)) {
      if (!x || typeof x.id !== 'string' || !/^[\w-]{1,24}$/.test(x.id) || wl.some(y => y.id === x.id) || typeof x.name !== 'string' || !x.name.trim()) continue;
      const sy = Array.isArray(x.symbols) ? [...new Set(x.symbols.filter(okSym))].slice(0, 300) : [], gs = Array.isArray(x.groups) ? x.groups.filter(g => g && typeof g.id === 'string' && /^[\w-]{1,24}$/.test(g.id) && typeof g.name === 'string').slice(0, 30).map(g => ({id: g.id, name: g.name.slice(0, 40), collapsed: !!g.collapsed})) : [];
      const sg = {}, sc = {}; if (x.symGroup && typeof x.symGroup === 'object') for (const [k, v] of Object.entries(x.symGroup)) if (sy.includes(k) && gs.some(g => g.id === v)) sg[k] = v;
      if (x.symColor && typeof x.symColor === 'object') for (const [k, v] of Object.entries(x.symColor)) if (sy.includes(k) && TAGS.some(t => t[0] === v)) sc[k] = v;
      wl.push({id: x.id, name: x.name.trim().slice(0, 30), emo: typeof x.emo === 'string' && x.emo.length <= 16 && /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(x.emo) && !/[<>&"']/.test(x.emo) ? x.emo : '', symbols: sy, groups: gs, symGroup: sg, symColor: sc});
    }
    o.wlists = wl; o.wlCur = typeof o.wlCur === 'string' && wl.some(x => x.id === o.wlCur) ? o.wlCur : (wl[0] ? wl[0].id : '');
  }
  o.layout = ['1', '2v', '2h', '3', '4', '5', '6', '7', '8', '9', '10'].includes(o.layout) ? o.layout : '1'; o.ctype = CTYPES.some(c => c[0] === o.ctype) ? o.ctype : 'candles'; o.chartStyle = sanChartStyle(o.chartStyle); o.stdParams = sanStdParams(o.stdParams);
  o.stdHide = o.stdHide && typeof o.stdHide === 'object' && !Array.isArray(o.stdHide) ? Object.fromEntries(Object.keys(o.stdHide).filter(k => o.stdHide[k] === true && Object.prototype.hasOwnProperty.call(o.indicators, k) && !k.startsWith('nn') && o.indicators[k]).map(k => [k, true])) : {}; // «oculto» (ojito) ≠ «apagado»: sigue activo en Indicadores, solo no se dibuja
  o.candleZ = sanCandleZ(o.candleZ);
  o.designs = sanDesigns(o.designs);
  o.pixel = sanPixel(o.pixel); // personalización de Nexus Pixel (viaja con tu cuenta)
  o.alerts = Array.isArray(o.alerts) ? o.alerts.map(sanAlert).filter(Boolean).slice(0, 50) : [];
  if (!Array.isArray(o.symbols) || (!o.symbols.length && !o.wlists.length)) o.symbols = [...defaults.symbols]; // una lista nueva puede quedar vacía
  if (!INTERVALS.includes(o.interval)) o.interval = '1h';
  o.tabs = Array.isArray(o.tabs) ? o.tabs.filter(t => t && typeof t.s === 'string' && /^[\w.:@\-/]{2,40}$/.test(t.s)).slice(0, 16).map((t, i) => Object.assign({id: /^[a-z0-9]{3,12}$/.test(t.id) ? t.id : 't' + i + Date.now().toString(36).slice(-4), s: t.s, i: INTERVALS.includes(t.i) ? t.i : '1h', c: CTYPES.some(x => x[0] === t.c) ? t.c : 'candles'}, typeof t.dk === 'string' && /^[a-z0-9]{0,12}$/.test(t.dk) ? {dk: t.dk} : {}, typeof t.n === 'string' && t.n.trim() ? {n: t.n.trim().slice(0, 24)} : {}, tabCfgSan(t.cfg))) : [];
  o.tab = typeof o.tab === 'string' ? o.tab.slice(0, 12) : ''; o.tabRev = Number.isFinite(+o.tabRev) ? +o.tabRev : 0;
  if (typeof o.symbol !== 'string') o.symbol = o.symbols[0];
  return o;
}
/* Cuenta de Google (Firebase) — opcional: se activa si firebase-config.js define window.CCT_FIREBASE */
const CFG = window.CCT_FIREBASE, cloudEnabled = !!(CFG && CFG.apiKey && CFG.projectId);
const LASTUID = 'cct_last_uid', CLOUD_DOC = u => `users/${u}/data/cct_mobile`;
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
let uid = cloudEnabled ? lsGet(LASTUID) : null, fbUser = null, auth = null, db = null, unsubCloud = null, unsubScripts = null, pushTimer = 0, lastRemote = '', syncStatus = '';
/* Colores de clasificación (se define aquí arriba: el estado guardado se limpia al arrancar y necesita esta lista) */
const TAGS = [['#f23645', 'Rojo'], ['#ff9800', 'Naranja'], ['#fbc02d', 'Amarillo'], ['#089981', 'Verde'], ['#00bcd4', 'Cian'], ['#2962ff', 'Azul'], ['#9c27b0', 'Morado'], ['#e91e63', 'Rosa']];
const storeKey = () => uid ? `${STORE}_${uid}` : STORE;
const readLocal = key => { try { return JSON.parse(lsGet(key) || '{}'); } catch { return {}; } };
const LAY_KEY = 'cct_layout_pref_v1', LAY_OK = ['1', '2v', '2h', '3', '4', '5', '6', '7', '8', '9', '10']; // el diseño (1 a 5 gráficos) depende de la pantalla de cada dispositivo: se guarda aquí y no lo pisa la nube
let layoutNow = null; // diseño en uso en este dispositivo (se actualiza al elegirlo)
const withLocalLayout = o => { const lp = lsGet(LAY_KEY) || layoutNow; return lp && LAY_OK.includes(lp) && o && typeof o === 'object' ? {...o, layout: lp} : o; };
const bootSaved = !!lsGet(storeKey()); // ¿este aparato ya tenía guardado algo de esta cuenta al abrir?
let state = merge(withLocalLayout(readLocal(storeKey()))), stateUid = uid; // stateUid: de qué cuenta viene el estado en memoria
let PR = CCTPrefs.sanitize((state.ui || {}).prefs); // preferencias: zona horaria, decimales, sonido y avisos (viajan a la cuenta)
if (PANE) { document.body.classList.add('pane'); const q = new URLSearchParams(location.search); if (!lsGet(STORE)) { state.symbol = /^\^?[A-Za-z0-9_.:=&-]{1,40}(@[a-z]{2,12})?$/.test(q.get('sym') || '') ? q.get('sym') : ['ETHUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'DOGEUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'SUIUSDT'][PANE_N - 1]; } state.light = q.get('light') === '1'; }
const dirtyKey = () => uid ? `${STORE}_dirty_${uid}` : null, bootDirty = !!(uid && lsGet(dirtyKey())); // ¿quedó algo sin subir la última vez?
const persistLocal = () => { if (window.__vxAcctSwitch) return; try { localStorage.setItem(storeKey(), JSON.stringify(state)); } catch {} };
let remoteRev = 0; // versión (rev) más reciente que se sabe que hay en la nube
/* listRev: cuándo se cambió por última vez la lista de seguimiento (orden de monedas y secciones, sección y color de cada una). Al mezclar con la nube gana la lista más reciente:
   antes se usaba siempre el orden de la nube, y si otro dispositivo guardaba al mismo tiempo, el orden que acababas de arrastrar se deshacía. */
const listSigOf = st => JSON.stringify([st.symbols, st.groups, st.symGroup, st.symColor, (st.wlists || []).map(x => [x.id, x.name, x.id === st.wlCur ? 0 : x.symbols, x.id === st.wlCur ? 0 : x.groups, x.id === st.wlCur ? 0 : x.symGroup, x.id === st.wlCur ? 0 : x.symColor]), st.wlCur]);
let listSig = listSigOf(state);
/* kAt: cuándo cambió por última vez cada parte de tu configuración (Nexus Pixel, aspecto, IA, avisos…). Al mezclar dos dispositivos que guardaron
   a la vez gana la parte más reciente de cada lado; antes mandaba siempre la nube y, por ejemplo, la personalización de Pixel recién guardada se perdía. */
const K_SKIP = new Set(['rev', 'listRev', 'kAt', 'symbols', 'groups', 'symGroup', 'symColor', 'wlists', 'wlCur', 'drawings', 'designs', 'tabs', 'tab', 'tabRev', 'alerts', 'layout', 'sb']);
const kSigOf = v => { let x; try { x = JSON.stringify(v); } catch { return ''; } return x && x.length > 4000 ? x.length + ':' + x.slice(0, 1500) + x.slice(-1500) : x; };
let kSig = {}; const kBase = () => { kSig = {}; for (const k of Object.keys(state)) if (!K_SKIP.has(k)) kSig[k] = kSigOf(state[k]); }; kBase();
const kTouch = () => { const now = Date.now(); if (!state.kAt || typeof state.kAt !== 'object' || Array.isArray(state.kAt)) state.kAt = {}; for (const k of Object.keys(state)) { if (K_SKIP.has(k)) continue; const g = kSigOf(state[k]); if (kSig[k] !== g) { kSig[k] = g; state.kAt[k] = now; } } };
let cfgLive = false; // vista previa de una ventana de ajustes: se ve en el gráfico pero no se guarda hasta «Aceptar»
const save = () => { if (cfgLive || window.__vxAcctSwitch) return; tabTouch(); try { kTouch(); } catch {} const ls = listSigOf(state); if (ls !== listSig) { listSig = ls; state.listRev = Date.now(); } state.rev = Math.max(Date.now(), (+state.rev || 0) + 1, (+remoteRev || 0) + 1); try { localStorage.setItem(storeKey(), JSON.stringify(state)); const dk = dirtyKey(); if (dk) localStorage.setItem(dk, String(Date.now())); } catch {} cloudPush(); try { histOnSave(); } catch {} };
/* ───────── Deshacer / Rehacer de TODA la app (Ctrl+Z / Ctrl+Y) ─────────
   Antes solo se deshacían los dibujos: si borrabas un indicador sin querer, Deshacer no lo regresaba.
   Ahora cada cambio que TÚ haces y que se guarda (indicadores y sus ajustes, dibujos, Mi seguimiento, alertas, aspecto del gráfico,
   plantillas, preferencias…) entra al historial. Cada paso guarda solo las partes que cambiaron (antes y después), así deshacer no pisa
   lo demás. No entra la navegación (moneda, temporalidad, pestaña, diseño de ventanas) ni lo que llega solo de la nube o de procesos
   automáticos (eso se toma como el nuevo punto de partida). */
const HIST_SKIP = new Set(['rev', 'sb', 'kAt', 'listRev', 'tabRev', 'tabs', 'tab', 'symbol', 'interval', 'layout', 'conn', 'plan', 'source', 'novaSaved']);
const UH_MAX = 80, UH_ACT_MS = 2500, UH_MERGE_MS = 600;
const UH = {u: [], r: [], base: {}, tab: '', uid: null, act: 0, mute: false, lastAt: 0};
const histKeysOf = () => Object.keys(state).filter(k => !HIST_SKIP.has(k));
const histSer = v => { try { return v === undefined ? undefined : JSON.stringify(v); } catch { return undefined; } };
function histRebase() { const b = {}; for (const k of histKeysOf()) b[k] = histSer(state[k]); UH.base = b; UH.tab = state.tab || ''; UH.uid = uid; }
const histMark = () => { UH.act = Date.now(); };
histRebase(); // punto de partida: el estado con el que abre la app
['pointerdown', 'keydown', 'change', 'input', 'wheel'].forEach(t => document.addEventListener(t, histMark, {capture: true, passive: true}));
document.addEventListener('pointermove', e => { if (e.buttons) histMark(); }, {capture: true, passive: true});
function histOnSave() { // se llama en cada save()
  if (UH.mute) return;
  if (UH.uid !== uid) { UH.u.length = UH.r.length = 0; histRebase(); histBtns(); return; } // otra cuenta: historial nuevo
  if ((state.tab || '') !== UH.tab) { histRebase(); return; } // cambiar/abrir/cerrar pestaña es navegación
  const keys = new Set([...histKeysOf(), ...Object.keys(UH.base)]), b = {}, a = {}; let n = 0;
  for (const k of keys) { const now = HIST_SKIP.has(k) ? undefined : histSer(state[k]); if (now !== UH.base[k]) { b[k] = UH.base[k]; a[k] = now; n++; } }
  if (!n) return;
  const user = Date.now() - UH.act < UH_ACT_MS;
  if (user) {
    const t = Date.now(), last = UH.u[UH.u.length - 1], same = last && t - UH.lastAt < UH_MERGE_MS && !UH.r.length && Object.keys(last.a).length === n && Object.keys(a).every(k => k in last.a);
    if (same) Object.assign(last.a, a); // un mismo gesto (arrastrar, escribir un número…) es un solo paso
    else { UH.u.push({b, a, t: state.tab}); if (UH.u.length > UH_MAX) UH.u.shift(); }
    UH.r.length = 0; UH.lastAt = t;
  }
  for (const k of keys) { if (k in a) { if (a[k] === undefined) delete UH.base[k]; else UH.base[k] = a[k]; } }
  histBtns();
}
const HIST_LBL = [[/^(indicators|pine|stdParams|stdHide|novaParams)$/, 'indicadores'], [/^candleZ$/, 'lugar de las velas'], [/^drawings$/, 'dibujos'], [/^(symbols|groups|symGroup|symColor|wlists|wlCur)$/, 'Mi seguimiento'], [/^alerts$/, 'alertas'], [/^(chartStyle|ctype|light)$/, 'aspecto del gráfico'], [/^designs$/, 'plantillas'], [/^ui$/, 'ajustes de la interfaz']];
const histWhat = m => { const s = []; for (const k of Object.keys(m)) { const f = HIST_LBL.find(([re]) => re.test(k)); const l = f ? f[1] : 'ajustes'; if (!s.includes(l)) s.push(l); } return s.slice(0, 2).join(' y '); };
function histApply(m, from, tab) { // from = cómo estaba al otro lado del paso; solo se revierte lo que cambió ese paso (lo que llegó de otro aparato se queda)
  const live = Object.keys(m).some(k => CCTSync.LIVE.includes(k)); let skip = false;
  if (live && tab && tab !== state.tab) { if (state.tabs.some(t => t.id === tab)) switchTab(tab); else skip = true; } // los indicadores son de su pestaña: se deshace ahí, no en la que tengas abierta
  const val = v => { try { return v === undefined ? undefined : JSON.parse(v); } catch { return undefined; } };
  const next = {...state}; for (const k of Object.keys(m)) { if (skip && CCTSync.LIVE.includes(k)) continue; const v = CCTSync.key3(k, val(from[k]), val(m[k]), state[k]); if (v === undefined) delete next[k]; else next[k] = structuredClone(v); }
  UH.mute = true;
  try {
    applyState(next, true);
    try { selectedId = null; legSig = ''; pineKey = ''; if (candles.length) { calcNova(); calcExtra(); } schedulePine(); scheduleRender(); updateDrawUI(); } catch {}
    save();
  } finally { UH.mute = false; histRebase(); histBtns(); }
}
function histBtns() {
  try { const ub = document.getElementById('undoDraw'), rb = document.getElementById('redoDraw'); if (ub) ub.disabled = !UH.u.length && !getDrawings().length; if (rb) rb.disabled = !UH.r.length; } catch {}
}
function undoDrawing() { // (se conserva el nombre: lo usan el botón, Ctrl+Z, los menús y Nexus Pixel) — ahora deshace cualquier cambio
  if (!UH.u.length) { // sin historial (p. ej. recién abierta la app): como antes, quita el último dibujo
    const arr = getDrawings(); if (!arr.length) { toast('No hay nada que deshacer'); return; }
    const before = histSer(state.drawings); UH.mute = true; try { setDrawings(arr.slice(0, -1)); } finally { UH.mute = false; }
    UH.r.push({b: {drawings: histSer(state.drawings)}, a: {drawings: before}}); histRebase(); selectedId = null; updateDrawUI(); render(); histBtns(); return;
  }
  const e = UH.u.pop(); UH.r.push(e); histApply(e.b, e.a, e.t); toast('Deshecho: ' + histWhat(e.b));
}
function redoDrawing() {
  if (!UH.r.length) { toast('No hay nada que rehacer'); return; }
  const e = UH.r.pop(); UH.u.push(e); histApply(e.a, e.b, e.t); toast('Rehecho: ' + histWhat(e.a));
}


/* ───────── Utilidades ───────── */
const catalog = {BTC:['Bitcoin','₿'],ETH:['Ethereum','Ξ'],SOL:['Solana','◎'],BNB:['BNB','◆'],XRP:['XRP','✕'],DOGE:['Dogecoin','Ð'],ADA:['Cardano','₳'],AVAX:['Avalanche','▲'],LINK:['Chainlink','⬡'],DOT:['Polkadot','●'],LTC:['Litecoin','Ł'],TRX:['TRON','◈'],SUI:['Sui','≋'],NEAR:['NEAR','N'],ATOM:['Cosmos','A'],UNI:['Uniswap','U'],ARB:['Arbitrum','A'],OP:['Optimism','O'],APT:['Aptos','A'],PEPE:['Pepe','P']};
const QUOTES = ['USDT', 'USDC', 'FDUSD', 'USD', 'BTC', 'ETH', 'BNB', 'EUR', 'TRY', 'BRL']; // monedas de cotización admitidas (ETHBTC = ETH/BTC)
const isTrad = k => !!window.CCTTrad && srcOf(k) === 'yh';
const splitSym = s0 => { if (window.CCTMarkets && CCTMarkets.srcOf(s0) === 'yh' && window.CCTTrad) return [CCTTrad.info(CCTMarkets.symOf(s0)).label, '']; if (window.CCTMarkets && CCTMarkets.srcOf(s0) === 'dom') return [CCTMarkets.symOf(s0), '']; const s = window.CCTMarkets ? CCTMarkets.norm(CCTMarkets.symOf(s0)) : s0; for (const q of QUOTES) if (s.length > q.length + 1 && s.endsWith(q)) return [s.slice(0, -q.length), q]; return [s, 'USDT']; };
const srcOf = k => window.CCTMarkets ? CCTMarkets.srcOf(k) : 'binance', symOf = k => window.CCTMarkets ? CCTMarkets.symOf(k) : k, exName = k => (window.CCTMarkets ? CCTMarkets.EXCH[srcOf(k)] : 'Binance') || 'Binance';
const baseOnly = s => splitSym(s)[0], quoteOf = s => splitSym(s)[1], pairLbl = s => quoteOf(s) ? `${baseOnly(s)}/${quoteOf(s)}` : baseOnly(s);
const base = s => { const [b, q] = splitSym(s); return q === 'USDT' || !q ? b : b + '/' + q; };
const meta = s => isTrad(s) ? [CCTTrad.info(symOf(s)).name || base(s), base(s).slice(0, 1)] : catalog[baseOnly(s)] || [base(s), baseOnly(s).slice(0, 1)];
const fmt = (n, k) => { // k = activo del precio (si no se dice, el del gráfico): el forex se muestra con más decimales
  const key = typeof k === 'string' ? k : state.symbol, d = PR.dec === 'auto' && isTrad(key) ? CCTTrad.decimals(symOf(key), n) : null;
  return CCTPrefs.formatPrice(n, d == null ? PR : Object.assign({}, PR, {dec: d}));
};
const pct = n => !Number.isFinite(n) ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let toastTimer;
/* Menús y ventanas de ajustes: se desvanecen al cerrarse (la entrada la pone glass.css) */
/* Confirmación propia de VORTEX (en vez de la ventanita gris del navegador): cristal oscuro, animada, con Enter/Esc. Devuelve una promesa. */
function vxAsk(o) {
  o = o || {}; if (PR && PR.conf === 'off' && !o.always) return Promise.resolve(true);
  return new Promise(res => {
    const b = document.createElement('div'); b.className = 'vxa-back'; b.setAttribute('role', 'presentation');
    b.innerHTML = `<div class="vxa-dlg" role="alertdialog" aria-modal="true" aria-labelledby="vxaT"><span class="vxa-ic${o.danger ? ' danger' : ''}" aria-hidden="true"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${o.danger ? '<path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13"/><path d="M10 11v5M14 11v5"/>' : '<circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16.5v.5"/>'}</svg></span><b id="vxaT">${esc(o.title || '¿Seguro?')}</b>${o.text ? `<p>${esc(o.text)}</p>` : ''}<div class="vxa-btns"><button type="button" class="vxa-no">${esc(o.no || 'Cancelar')}</button><button type="button" class="vxa-ok${o.danger ? ' danger' : ''}">${esc(o.ok || 'Aceptar')}</button></div></div>`;
    document.body.appendChild(b);
    const done = v => { document.removeEventListener('keydown', key, true); b.classList.add('vxa-out'); setTimeout(() => b.remove(), 180); res(v); };
    const key = e => { if (e.key === 'Escape') { e.preventDefault(); done(false); } else if (e.key === 'Enter') { e.preventDefault(); done(true); } };
    document.addEventListener('keydown', key, true);
    b.addEventListener('click', e => { if (e.target === b || e.target.closest('.vxa-no')) done(false); else if (e.target.closest('.vxa-ok')) done(true); });
    setTimeout(() => { const ok = b.querySelector('.vxa-ok'); if (ok) ok.focus(); }, 30);
  });
}
window.CCT_ask = vxAsk;
function uxOut(el, ms = 190) { ms = Math.max(190, ms); /* la salida dura 160 ms: quitarla antes la cortaba */ if (!el) return; if (window.VXMotion && VXMotion.bye && !REDUCED) { el.style.pointerEvents = 'none'; VXMotion.bye(el); return; } if (!el || el.classList.contains('ux-out')) return; el.classList.add('ux-out'); if (el.id) el.removeAttribute('id'); el.style.pointerEvents = 'none'; setTimeout(() => el.remove(), ms); }
function toast(msg) { if (cfgLive) return; const el = $('#toast'); el.textContent = msg; el.style.display = 'block'; clearTimeout(toastTimer); toastTimer = setTimeout(() => el.style.display = 'none', 2400); }
function updateStatus(ok, msg) { $('#connection').textContent = '● ' + msg; $('#connection').className = 'connection ' + (ok ? 'online' : 'offline'); }
async function getJSON(url, signal) { const r = await fetch(url, {signal}); if (!r.ok) throw Error('Binance HTTP ' + r.status); return r.json(); }

/* ───────── Variables de ejecución ───────── */
let tickers = {}, candles = [], ind = {}, visible = 70, pan = 0, fetchCtl = null, botMarks = null, botSigs = []; // botMarks: operaciones de Nova Bot Lab dibujadas sobre el gráfico
let currentView = 'watchView', sheetMode = 'select', editMode = false;
let pineLastMs = 0, pineRes = {}, pineBusy = {}, pineDirty = {}, pineLast = 0, pineTimer = 0, pineKey = '', pineDraft = {name: '', code: ''}, pineSetSid = null, pineWorker = null, pineNoWorker = false, pineSeq = 0;
const PINE_MAX = 12; // tope técnico de scripts activos a la vez (rendimiento); el límite de cada plan lo pone indRoom()
/* Indicadores en el gráfico según tu plan: Gratis hasta 5, Plus hasta 10, Infinity sin límite de plan.
   Se revisa al agregar o encender uno, y al bajar de plan se apagan los que sobran (CCT_planFit). */
const IND_LIMIT = {free: 5, plus: 10, infinity: Infinity};
const indLimit = () => { const t = window.CCTPlans ? CCTPlans.current() : 'free'; return IND_LIMIT[t] != null ? IND_LIMIT[t] : 5; };
/* Cuentan TODOS los indicadores del gráfico: los comunes, los de VORTEX y también los tuyos (scripts Pine importados, IA…). El volumen no cuenta: viene de serie. */
function indCount() { return Object.entries(state.indicators).filter(([k, v]) => v && !k.startsWith('nn') && k !== 'derivs' && k !== 'volume').length + (typeof activePine === 'function' ? activePine().length : 0); }
function indRoom(n = 1) {
  const lim = indLimit(); if (indCount() + n <= lim) return true;
  const t = window.CCTPlans ? CCTPlans.current() : 'free', name = t === 'plus' ? 'Plus' : 'Gratis';
  if (!fbUser) { toast(`Sin cuenta puedes tener hasta ${lim} indicadores · inicia sesión para más`); showWelcome(true); return false; }
  toast(`Tu plan ${name} permite hasta ${lim} indicadores en el gráfico · ${t === 'plus' ? 'Infinity: sin límite' : 'Plus: hasta 10 · Infinity: sin límite'}`);
  if (window.CCTPlans) setTimeout(() => CCTPlans.open(t === 'plus' ? 'infinity' : 'plus'), 700); return false;
}
/* Alertas activas al mismo tiempo según tu plan: Gratis 3, Plus 10, Infinity sin límite (las disparadas o apagadas no cuentan) */
const AL_LIMIT = {free: 3, plus: 10, infinity: Infinity};
function alRoom() {
  const t = window.CCTPlans ? CCTPlans.current() : 'free', lim = AL_LIMIT[t] != null ? AL_LIMIT[t] : 3;
  if (state.alerts.filter(a => a.on).length < lim) return true;
  if (!fbUser) { toast(`Sin cuenta puedes tener hasta ${lim} alertas activas · inicia sesión para más`); showWelcome(true); return false; }
  toast(`Tu plan ${t === 'plus' ? 'Plus' : 'Gratis'} permite ${lim} alertas activas a la vez · ${t === 'plus' ? 'Infinity: sin límite' : 'Plus: 10 · Infinity: sin límite'}. Borra o espera a que se disparen otras.`);
  if (window.CCTPlans) setTimeout(() => CCTPlans.open(t === 'plus' ? 'infinity' : 'plus'), 900); return false;
}
function pineFull() { if (activePine().length >= PINE_MAX) { toast(`Máximo ${PINE_MAX} scripts activos a la vez`); return true; } return !indRoom(); }
const VIS_MAX = 2000; // velas visibles al alejar el gráfico al máximo (antes 400)
const HIST_MAX = 120000; // tope de velas guardadas en memoria al ir hacia atrás en el historial
let drawTool = '', pending = null, pending2 = null, preview = null, selectedId = null, cross = null, geo = null, multi = [];
let paneMan = {}, paneHit = []; // escala vertical manual por panel (oscilador, RSI…) y su zona táctil; se llena al dibujar
let dPanes = [], drawPaneKey = null; // paneles donde se puede DIBUJAR (oscilador, RSI, MACD, scripts…) con su escala · el panel del dibujo que estás haciendo
let priceMan = null, lastAxisTap = 0; // escala de precio manual {min,max}; null = automática
let lastBfTop = '';
let hist = {key: '', busy: false, done: false, failAt: 0, fails: 0}; // historial hacia atrás (ver loadOlder)
let ws = null, wsGen = 0, wsOpen = false, wsRetry = 0, wsPing = 0, dataSrc = 'binance', dataSym = '';
const lastShown = {};

/* ───────── Navegación ───────── */
const deskMQ = window.matchMedia ? window.matchMedia('(min-width: 1024px)') : {matches: false};
const isDesktop = () => deskMQ.matches;
const SUB_VIEWS = ['alertsView', 'discordView', 'customView', 'notifView']; let alBackTo = ''; // a dónde regresa el botón ‹ de Alertas
/* Seguridad de planes: cada sección premium se revisa AQUÍ, en el único lugar por donde se abren todas (PC, celular, tablet, Nexus Pixel, atajos).
   Antes solo se bloqueaban los botones conocidos; el dock de la tablet abría Bots, Lens, IA y Screener sin sesión. Sin sesión = plan Gratis. */
const VIEW_FEAT = {screenerView: 'screener', lensView: 'lens', botLabView: 'botlab', aiView: 'aiChart'}; // Discord: el panel es para todos (unirse al servidor); tu propio canal de avisos es Plus
function viewAllowed(id) {
  if (id === 'devView') return !!(window.CCTPlans && CCTPlans.dev); // modo desarrollador: solo tu cuenta, con la sesión comprobada
  const f = VIEW_FEAT[id]; if (!f) return true;
  return !!(window.CCTPlans && CCTPlans.can(f)); // sin plans.js cargado: bloqueado (nunca abierto por defecto)
}
function viewDenied(id) {
  if (id === 'devView') return;
  const P = window.CCTPlans, need = P && P.FEATURES && P.TIERS ? P.TIERS[P.FEATURES[VIEW_FEAT[id]]] : null;
  if (!fbUser) { toast('Inicia sesión con Google para usar ' + ({screenerView: 'el Screener', lensView: 'Nexus Lens', botLabView: 'Nova Bot Lab', aiView: 'la IA', discordView: 'Discord'}[id] || 'esta función')); showWelcome(true); return; }
  toast(`Se desbloquea con el plan ${need ? need.n : 'Plus'}`); if (P) P.open(P.FEATURES[VIEW_FEAT[id]]);
}
function kickPremium() { // al cerrar sesión o bajar de plan: si estás dentro de una sección que ya no te toca, te saca de ahí
  if (isDesktop()) { const sd = document.body.dataset.side; if (sd && !viewAllowed(sd)) setSide('watchView'); }
  else if (!viewAllowed(currentView)) switchView('chartView');
}
/* ───────── Panel derecho con movimiento (la misma idea que Gravedad Cero: se acomoda UNA vez y después solo se mueven capas) ─────────
   Mientras dura, la pantalla queda acomodada con el gráfico en su tamaño más ancho; el gráfico, lo que va pegado a su derecha y el panel se deslizan juntos como una sola pieza.
   Solo se anima `transform` (lo mueve la tarjeta gráfica): nunca se dibuja el gráfico ni se acomoda la página cuadro por cuadro. Las velas conservan su grosor: al cerrar se ven más
   velas a la izquierda, al abrir menos (`sideDraw`), así el primer y el último cuadro son idénticos a lo que ya se veía. `change` aplica el estado y dice si el panel queda abierto.
   Se puede tocar a media animación: regresa desde donde iba. Prueba: node tests/e2e/panel-derecho.js */
const SG = {on: false, an: [], el: null, W: 0, L: 0, P: 0, mv: [], fb: 0, end: null, fl: false, at: -1e9, t: null, dr: false};
const sideShown = () => [...document.querySelectorAll('main>.view:not(#chartView)')].find(e => e.offsetWidth) || null;
function sideUnpin(el) { if (el) for (const k of ['display', 'width', 'min-width', 'max-width', 'justify-self', 'position', 'z-index', 'background', 'will-change', 'pointer-events']) el.style.removeProperty(k); }
function sideDraw() { // dibuja con el tamaño nuevo sin cambiar el grosor de las velas
  barsH();
  const el = $('#priceCanvas'), w = el ? el.clientWidth : 0; if (!w || !geo) { scheduleRender(); return; }
  if (Math.abs(w - geo.w) > 1 && geo.plotW > 40) { stopMotion(); visible = clamp(clamp(visible, 15, VIS_MAX) * Math.max(40, geo.plotW + w - geo.w) / geo.plotW, 15, VIS_MAX); }
  SG.at = performance.now(); SG.dr = true; try { render(); } finally { SG.dr = false; } SG.at = performance.now();
}
function sideStop() {
  if (!SG.on) return; const {an, end, el, fl} = SG; Object.assign(SG, {on: false, an: [], el: null, end: null, mv: []});
  if (end) end(); sideUnpin(el); $('main').style.removeProperty('grid-template-columns'); an.forEach(a => a.cancel()); document.body.classList.remove('side-mo'); if (fl) scheduleRender(); else sideDraw();
}
function sideParts() { // piezas del gráfico que pueden cambiar de lugar cuando cambia su ancho
  const o = new Map();
  o.bars = barsH(); const q = s => [...document.querySelectorAll(s)], L = [...q('#chartView .chart-bar>*'), ...q('#chartStatus>*'), ...q('#chartArea>:not(canvas):not(.legend-box)'), ...q('#chartView>:not(.chart-bar):not(#chartStatus):not(#chartArea):not(#chartTabs):not(.gz-dock)'), ...q('main>.pane-fr')];
  for (const e of L) { const ref = e.classList.contains('chart-toolbar') ? [...e.children].filter(x => x.offsetWidth).pop() || e : e, r = ref.getBoundingClientRect(); if (r.width > 1 && r.height > 1) o.set(e, r); }
  o.chart = $('#chartView').getBoundingClientRect(); o.area = $('#chartArea').getBoundingClientRect(); return o;
}
function sideCascade(el) { // lo de adentro entra en cascada, de arriba abajo (solo lo que se alcanza a ver)
  const R = el.getBoundingClientRect(); let L = [...el.children];
  for (let d = 0; d < 2; d++) L = L.flatMap(x => x.children.length > 1 && x.getBoundingClientRect().height > R.height * .4 ? [...x.children] : [x]);
  L = L.filter(x => { const q = x.getBoundingClientRect(); return q.height > 4 && q.width > 4 && q.top < R.bottom && q.bottom > R.top; }).slice(0, 10);
  return L.map((x, i) => x.animate({opacity: [0, 1], translate: ['16px 0', '0 0']}, {duration: 340, delay: 50 + i * 24, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards'}));
}
function sideGlide(change, o = {}) {
  const main = $('main'), D = document.documentElement.classList; if (REDUCED || PANE || document.hidden || !main.animate) { sideStop(); const op = change(); if (o.end && !op) o.end(); scheduleRender(); return; }
  const cols = () => { const t = getComputedStyle(main).gridTemplateColumns.split(' ').map(parseFloat); return t.length > 1 && t.every(Number.isFinite) ? t : null; };
  const lay = (t, w) => { const q = [...t], n = q.length - 1; q[n - 1] += q[n] - w; q[n] = w; return q; }, setLay = t => main.style.setProperty('grid-template-columns', t.map(v => v + 'px').join(' '), 'important');
  let f0 = SG.on ? SG.fa + (SG.fb - SG.fa) * (SG.an[0].effect.getComputedTiming().progress || 0) : null, el0 = SG.on ? SG.el : o.fresh ? null : sideShown();
  const disp = el0 && getComputedStyle(el0).display; if (el0) el0.style.setProperty('display', disp, 'important'); // que no desaparezca entre un estado y otro
  let live = SG.on; const wasL = SG.L, wasP = SG.P, wasMv = SG.mv, oldEnd = SG.end, A = !live && !o.float ? sideParts() : null, pa0 = el0 ? el0.offsetWidth : 0, t0 = live ? null : cols();
  if (live) { SG.on = false; SG.an.forEach(a => a.cancel()); if (oldEnd && o.open) oldEnd(); main.style.removeProperty('grid-template-columns'); sideUnpin(SG.el); if (el0) el0.style.setProperty('display', disp, 'important'); }
  const open = change(); if (open) sideUnpin(el0); const el = open ? sideShown() : el0, t = cols();
  const quit = () => { SG.on = false; sideUnpin(el0); sideUnpin(el); main.style.removeProperty('grid-template-columns'); document.body.classList.remove('side-mo'); if (o.end && !open) o.end(); sideDraw(); };
  if (!el || (!t && !o.float)) return quit();
  const slow = D.contains('vx-lite'), opt = {duration: slow ? 260 : open ? 440 : 380, easing: open ? 'cubic-bezier(.25,.75,.15,1)' : 'cubic-bezier(.4,.05,.15,1)', fill: 'both'}, card = D.contains('vx-min') || D.contains('vx-space');
  let pb = o.float ? (open ? el.offsetWidth : 0) : open ? t[t.length - 1] : 0, L, P, fa, fb, W, mv = [];
  if (o.float) { W = pb || SG.W || pa0; L = 0; P = W; fa = live ? f0 : el0 && !open ? 1 : 0; fb = open ? 1 : 0; }
  else {
    if (live && !(Math.abs(pb - wasL) < 1.5 || Math.abs(pb - wasP) < 1.5)) { live = false; f0 = null; } // cambió a otro ancho a media animación: arranca de nuevo
    if (live) { L = wasL; P = wasP; fa = f0; fb = Math.abs(pb - wasP) < 1.5 ? 1 : 0; mv = wasMv; W = open ? pb : SG.W; setLay(SG.t); }
    else {
      const pa = A ? pa0 : pb; L = Math.min(pa, pb); P = Math.max(pa, pb); if (P - L < 1.5) return quit(); fa = pa === P ? 1 : 0; fb = 1 - fa; W = open ? pb : pa; const tL = !fb ? (t[t.length - 1] === L ? t : lay(t, L)) : t0 && A && A.chart.width > 1 && t0.length === t.length ? t0 : lay(t, L); SG.t = tL; if (!fb) { setLay(tL); SG.on = true; SG.fl = false; sideDraw(); }
      const B = sideParts(); if (fb) { setLay(tL); barsH(); } const rL = fb ? (A.chart.width > 1 ? A : sideParts()) : B, rP = fb ? B : A; // al abrir, el gráfico sigue ancho hasta el final
      const S = rP.chart.right - rL.chart.right, dt = rP.area.top + rP.bars - rL.area.top - rL.bars, sy = geo && geo.plotH > dt + 40 ? 1 - dt / geo.plotH : 1, cy = dt + (geo ? geo.plotTop * (1 - sy) : 0); // si la barra de arriba cambia de renglón, el gráfico se ajusta esos pixeles
      for (const c of document.querySelectorAll('#chartArea>canvas')) mv.push({e: c, x: S, y: cy, s: sy});
      for (const [e, a] of rL) { const b = rP.get(e); if (!b) { if (!/^(connPill|toast)$/.test(e.id)) mv.push({e, gone: 1}); continue; } const dl = b.left - a.left, dr = b.right - a.right; let x = Math.abs(b.width - a.width) < 1.5 || e.classList.contains('chart-toolbar') ? dl : Math.abs(dl) < .6 ? 0 : Math.abs(dr) < .6 ? dr : Math.min(dl, dr), y = b.top - a.top; if (e.classList.contains('gz-cap')) { x = rL.chart.right - a.right < 160 || rP.chart.right - b.right < 160 ? S : 0; y = 0; } if (e.id === 'forceSync') x = y = 0; if (Math.abs(x) > .5 || Math.abs(y) > .5) mv.push({e, x, y, s: 1, b: getComputedStyle(e).transform.replace('none', '')}); }
      mv.S = S;
    }
  }
  Object.assign(SG, {on: true, el, W, L, P, mv, fa, fb, end: open ? null : o.end || null, fl: !!o.float}); document.body.classList.add('side-mo');
  if (!o.float && geo && Math.abs($('#priceCanvas').clientWidth - geo.w) > 1) sideDraw();
  const ps = {'justify-self': 'end', width: W + 'px', 'min-width': '0', 'max-width': 'none', 'z-index': '5', 'will-change': 'transform'}; if (o.float) { delete ps['justify-self']; delete ps['z-index']; } else ps.position = 'relative'; if (!open) ps['pointer-events'] = 'none';
  if (!card && !o.float && !/^rgb\(/.test(getComputedStyle(el).backgroundColor)) ps.background = 'var(--bg)'; for (const k in ps) el.style.setProperty(k, ps[k], 'important');
  [...el.getAnimations(), ...(o.float ? [] : $('#chartView').getAnimations({subtree: true}))].forEach(a => { if (/^(vxPanelIn|vxTabCol|viewIn|swapIn|chartIn)$/.test(a.animationName || '')) a.finish(); }); // sus entradas de siempre no se suman a esta (en tablet oscurecían el gráfico un instante)
  const at = f => Math.max(0, W - (L + (P - L) * f)), px = v => v.toFixed(2) + 'px', rd = card ? ' round ' + (getComputedStyle(el).borderRadius || '0px') : '', an = [el.animate({transform: [`translate3d(${px(at(fa))},0,0)`, `translate3d(${px(at(fb))},0,0)`]}, opt)];
  for (const m of mv) { if (m.gone) { an.push(m.e.animate({opacity: [1 - fa, 1 - fb]}, opt)); continue; } const k = f => `translate3d(${px(m.x * f)},${px(m.y * f)},0)${m.s !== 1 ? ` scaleY(${(1 + (m.s - 1) * f).toFixed(5)})` : ''} ${m.b || ''}`; an.push(m.e.animate({transform: [k(fa), k(fb)], ...(m.s !== 1 ? {transformOrigin: ['0 0', '0 0']} : {})}, opt)); }
  if (card) { // tarjetas sueltas (Minimal y Espacial): lo que queda detrás no debe asomarse por los huecos
    an.push(el.animate({clipPath: [fa, fb].map(f => `inset(0 ${px(at(f))} 0 0${rd})`)}, opt)); if (!open) an.push(el.animate({opacity: [1, 1, 0], offset: [0, .55, 1]}, opt));
    if (mv.S) an.push($('#chartView').animate({clipPath: [fa, fb].map(f => `inset(0 ${px(Math.max(0, -mv.S * f))} 0 0 round ${getComputedStyle($('#chartView')).borderRadius || '0px'})`)}, opt));
  }
  const casc = open && fa < .05 && !slow ? sideCascade(el) : [], all = [...an, ...casc]; SG.an = an;
  all.forEach(x => { x.pause(); x.currentTime = 0; }); // arranca cuando el primer cuadro ya se pintó: lo que tarde en prepararse el panel no se come la animación
  requestAnimationFrame(() => requestAnimationFrame(() => { if (SG.an !== an) { casc.forEach(x => x.cancel()); return; } const n = document.timeline.currentTime; all.forEach(x => { x.startTime = n; }); }));
  an[0].onfinish = () => { if (SG.an === an) sideStop(); };
}
/* Tablet acostada: la columna de la derecha entra y sale igual. Al cerrar, la pantalla sigue dividida hasta que el panel termina de salir. */
let splitWant = false;
function splitTo(sp, old) {
  if (splitWant === sp && document.body.classList.contains('tab-split') === sp) return; splitWant = sp; const cl = document.body.classList, fin = () => { cl.remove('tab-split'); if (old) old.classList.remove('tab-bye'); };
  if (sp) sideGlide(() => { document.querySelectorAll('.tab-bye').forEach(x => x.classList.remove('tab-bye')); cl.add('tab-split'); return true; }, {open: true, fresh: true}); // fresh: la vista ya se marcó como activa, pero todavía no había columna
  else if (!old || !cl.contains('tab-split')) { sideStop(); fin(); requestAnimationFrame(() => render()); }
  else { old.classList.add('tab-bye'); sideGlide(() => false, {end: fin}); }
}
function setSide(id) {
  if (!viewAllowed(id)) { viewDenied(id); return; }
  { const cur = document.body.dataset.side; if (id === 'alertsView' && cur && !SUB_VIEWS.includes(cur)) alBackTo = cur; }
  document.body.dataset.side = id;
  if (id === 'lensView' && window.CCTLens) CCTLens.open(); // Nexus Lens (lens.js): se pinta y lee tu exchange al abrirlo
  if (id === 'mapView' && window.CCTMap) CCTMap.open(); // Radar del mercado (market-map.js)
  if (id === 'codeView' && window.CCTCode) CCTCode.show(); // Editor de código (pine-editor.js)
  if (window.CCT_sideApply) CCT_sideApply(); // el editor de código tiene su propio ancho
  $$('.right-rail [data-side]').forEach(b => b.classList.toggle('active', b.dataset.side === (id === 'customView' || id === 'notifView' ? 'settingsView' : id)));
}
/* Tablet en horizontal: Seguimiento, Noticias, IA, Bots… se abren en una columna a la derecha y el gráfico sigue a la vista (pantalla dividida) */
function chartOn() { return currentView === 'chartView' || document.body.classList.contains('tab-split'); } // el gráfico está a la vista (también en la pantalla dividida de la tablet)
const tabSplitOk = () => document.documentElement.classList.contains('vx-tab') && innerWidth >= 960 && innerWidth > innerHeight;
addEventListener('resize', () => { const sp = tabSplitOk() && currentView !== 'chartView'; if (document.body.classList.contains('tab-split') !== sp) { sideStop(); splitWant = sp; document.body.classList.toggle('tab-split', sp); requestAnimationFrame(() => render()); } });
function switchView(id) {
  if (!viewAllowed(id)) { viewDenied(id); if (!viewAllowed(currentView)) id = 'chartView'; else return; }
  if (isDesktop()) { // computadora: seguimiento + gráfico siempre visibles; Indicadores/Ajustes en el panel derecho
    if (id === 'watchView' || id === 'newsView' || id === 'aiView' || id === 'settingsView' || id === 'alertsView' || id === 'screenerView' || id === 'lensView' || id === 'mapView' || id === 'discordView' || id === 'botLabView' || id === 'customView' || id === 'notifView' || id === 'codeView' || id === 'devView') { setSide(id); if (id === 'customView') renderCustom(); if (id === 'notifView') { renderPrefs(); if (window.VortexPush) VortexPush.render(); } if (id === 'watchView') { wlOpenSym = null; renderWatch(); } if (id === 'alertsView') { renderAlerts(); checkAlertsPoll(); } return; }
    id = 'chartView';
  }
  if (id === 'alertsView' && currentView !== id && !SUB_VIEWS.includes(currentView)) alBackTo = currentView;
  currentView = id; try { wakeSync(); } catch {} if (id === 'customView') renderCustom(); if (id === 'notifView') { renderPrefs(); if (window.VortexPush) VortexPush.render(); }
  if (id === 'lensView' && window.CCTLens) CCTLens.open();
  if (id === 'mapView' && window.CCTMap) CCTMap.open();
  if (id === 'codeView' && window.CCTCode) CCTCode.show();
  const wasView = $('main>.view.active:not(#chartView)'); $$('.view').forEach(x => x.classList.toggle('active', x.id === id));
  $$('.bottom-nav button').forEach(x => x.classList.toggle('active', x.dataset.view === id));
  { const ta = $('#topAlertsBtn'); if (ta) ta.classList.toggle('active', id === 'alertsView'); } // celular: Alertas vive arriba, junto a Notificaciones
  document.body.classList.toggle('chart-mode', id === 'chartView');
  { const sp = tabSplitOk() && id !== 'chartView'; if (document.documentElement.classList.contains('vx-tab')) splitTo(sp, wasView); } // tablet horizontal: gráfico + panel lado a lado
  if (id === 'chartView' && typeof dvRefresh === 'function') setTimeout(() => dvRefresh(), 0);
  if (id !== 'chartView') document.body.classList.remove('expanded');
  if (id === 'chartView') requestAnimationFrame(() => { if (!candles.length) loadCandles(); render(); });
  if (id === 'watchView') { wlOpenSym = null; renderWatch(); }
  if (id === 'alertsView') { renderAlerts(); checkAlertsPoll(); if (window.CCTRadar) CCTRadar.paint(); }
  if (isDesktop()) renderWatch();
  syncFullscreenLabel();
  try { document.dispatchEvent(new CustomEvent('vx:view', {detail: id})); } catch {} // dock de la tablet
}
$$('.bottom-nav button').forEach(b => b.addEventListener('click', () => switchView(b.dataset.view)));
$('#settingsBtn').onclick = () => switchView('settingsView');
/* Discord en Configuración › Notificaciones: qué avisos llegan a TU canal y enviar señales ahora (el botón de Discord solo conecta tu canal o te une a Nova Nexus) */
function dcPrefRows(irow) {
  const D = (() => { try { return (window.CCT_discordStore && CCT_discordStore.get()) || {}; } catch { return {}; } })(), SW = (window.CCTDiscord && CCTDiscord.SW) || [], has = !!D.url, on = D.on || {};
  const sub = '<span class="sg-ic pref-ind" aria-hidden="true"></span>';
  if (!has) return irow(sub, 'Tu canal de Discord', 'Conéctalo con el botón de Discord para elegir aquí qué avisos te llegan', '<button type="button" class="pref-btn" id="alDiscord2">Conectar</button>', 'pref-sub');
  return SW.map(([k, n, d]) => irow(sub, n, d, `<button type="button" class="toggle ${on[k] !== false ? 'on' : ''}" data-dc="${k}" role="switch" aria-checked="${on[k] !== false}" aria-label="${n}"></button>`, 'pref-sub')).join('')
    + irow(sub, 'Enviar señales ahora', 'Manda a tu canal las señales del Screener en este momento', '<button type="button" class="pref-btn" id="dcNow1">1h</button><button type="button" class="pref-btn" id="dcNow4">4h</button>', 'pref-sub');
}
document.addEventListener('click', e => { if (!e.target.closest('#alDiscord2')) return; window.CCT_dcBack = 'notifView'; switchView('discordView'); if (window.CCTDiscord) setTimeout(() => CCTDiscord.paint(), 0); });
/* Centro de avisos: todo en la vista Alertas, en tres pestañas (Mis alertas · Cómo te aviso · Movimientos bruscos) */
let alTab = 'list';
function setAlTab(t) {
  alTab = t; $$('#alertsView [data-altab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.altab === t)));
  $$('#alertsView [data-alpane]').forEach(p => { p.hidden = p.dataset.alpane !== t; });
  if (t === 'move') { renderMoveAlerts(); renderScrPush(); scrStatus(); if (window.CCTRadar) CCTRadar.paint(); }
}
function alTabCount() { const n = (state.alerts || []).filter(a => a.on).length, e = $('#alTabN'); if (e) e.textContent = n ? String(n) : ''; }
function openAlerts(t) { switchView('alertsView'); setAlTab(t || alTab); }
$$('#alertsView [data-altab]').forEach(b => b.addEventListener('click', () => setAlTab(b.dataset.altab)));
{ const bk = $('#alBack'); if (bk) bk.onclick = () => switchView(alBackTo && alBackTo !== 'alertsView' ? alBackTo : (isDesktop() ? 'watchView' : 'chartView')); } // ‹ regresa a donde estabas antes de abrir Alertas
{ const bk = $('#cuBack'); if (bk) bk.onclick = () => switchView('settingsView'); const sc = $('#setCustom'); if (sc) sc.onclick = () => switchView('customView'); }
document.addEventListener('click', e => { if (!e.target.closest('#rrDiscord')) return; window.CCT_dcBack = 'bottom'; if (window.CCT_sideShow) CCT_sideShow(); switchView('discordView'); }); // botoncito de Discord en la barra de abajo del gráfico (PC)
document.addEventListener('click', e => { if (!e.target.closest('#alDiscord')) return; window.CCT_dcBack = 'notifView'; switchView('discordView'); if (window.CCTDiscord) setTimeout(() => CCTDiscord.paint(), 0); }); // el botón se vuelve a dibujar con los avisos
{ const s2 = $('#setAlerts'); if (s2) s2.onclick = () => switchView('notifView'); const nb = $('#ntBack'); if (nb) nb.onclick = () => switchView('settingsView'); } // Avisos viven en Configuración; Alertas = solo Mis alertas e Historial
{ const ta = $('#topAlertsBtn'); if (ta) ta.onclick = () => switchView('alertsView'); }
let prevSide = ''; // panel que estaba abierto antes del clic en la barra de iconos (volver a tocar el mismo lo oculta)
$$('.right-rail [data-side]').forEach(b => b.addEventListener('click', () => { prevSide = document.body.dataset.side || 'watchView'; setSide(b.dataset.side); }));
$('#scrOpen').addEventListener('click', () => { if (isDesktop()) setSide('screenerView'); else switchView('screenerView'); }); // celular: el Screener es una vista completa
function onLayoutChange() {
  if (isDesktop()) { setSide(document.body.dataset.side || 'watchView'); switchView('chartView'); }
  else { delete document.body.dataset.side; document.body.classList.remove('expanded'); switchView('watchView'); }
  requestAnimationFrame(() => { if (candles.length) { visible = defaultVisible(); pan = 0; } render(); });
}
if (deskMQ.addEventListener) deskMQ.addEventListener('change', onLayoutChange);

/* ───────── 1 · Seguimiento ───────── */
/* Fotos de las criptomonedas: logo real desde un CDN público (CoinCap, y de respaldo el set cryptocurrency-icons); si ninguno existe se queda la inicial de siempre */
const COIN_SRC = [b => `https://assets.coincap.io/assets/icons/${b}@2x.png`, b => `https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@1a63530be6e374711a8554f31b17e4cb92c25fa5/128/color/${b}.png`];
const coinKey = b => { b = String(b || '').toLowerCase().replace(/^(?:1000000|1000|1m)(?=[a-z])/, ''); return /^[a-z0-9]{1,12}$/.test(b) ? b : ''; };
const coinImg = b => { const k = coinKey(b); return k ? `<img class="coin-img" src="${COIN_SRC[0](k)}" data-k="${k}" data-i="0" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''; };
document.addEventListener('error', e => { const im = e.target; if (!im || !im.classList || !im.classList.contains('coin-img')) return; const i = +im.dataset.i + 1; if (i < COIN_SRC.length) { im.dataset.i = i; im.src = COIN_SRC[i](im.dataset.k); } else im.remove(); }, true);
document.addEventListener('load', e => { const im = e.target; if (im && im.classList && im.classList.contains('coin-img') && im.naturalWidth > 1) im.parentNode.classList.add('has-img'); }, true);
const tradIcon = y => { const x = CCTTrad.info(y); return `<span class="coin-icon trad trad-${x.cat}">${esc(x.label.replace(/[^A-Z0-9]/gi, '').slice(0, 1))}</span>`; };
function coinBadge(s) {
  const b = baseOnly(s);
  if (isTrad(s)) return tradIcon(symOf(s));
  return `<span class="coin-icon ${b === 'ETH' ? 'eth' : b === 'SOL' ? 'sol' : b === 'BNB' ? 'bnb' : b === 'XRP' ? 'xrp' : b === 'BTC' ? '' : 'other'}">${esc(meta(s)[1])}${b.endsWith('.D') ? '' : coinImg(b)}</span>`;
}
/* Mini gráficos (sparklines) de la lista: últimas 24 h con velas de 30 min de Binance Spot (49 puntos: la apertura de la primera vela y el cierre de cada una).
   El último punto se sustituye por el precio en vivo del ticker. Verde si la moneda sube en 24 h, rojo si baja (el mismo signo que el % de la fila). Sin datos no se dibuja nada inventado. */
const SPARK_TTL = 300000, SPARK_RETRY = 60000, spark = {}; let sparkBusy = false;
const sparkStale = s => { const e = spark[s]; return !e || Date.now() - e.ts > (e.v ? SPARK_TTL : SPARK_RETRY); };
async function sparkOne(s) {
  try { const sr = srcOf(s), f = SRC_FETCH[sr], k = sr === 'binance' ? (await getJSON(`${API}/klines?symbol=${s}&interval=30m&limit=48`)).map(bnRow) : await (f && f.ok('30m') ? f.get(symOf(s), '30m', 48) : f.get(symOf(s), '1h', 24)).then(a => a.slice(-48)), v = [k[0].o, ...k.map(x => x.c)].filter(x => Number.isFinite(x) && x > 0); spark[s] = {ts: Date.now(), v: v.length >= 8 ? v : null}; }
  catch { spark[s] = {ts: Date.now(), v: null}; }
}
async function loadSparks() {
  if (sparkBusy) return; const todo = state.symbols.filter(sparkStale).slice(0, 60); if (!todo.length) return;
  sparkBusy = true;
  try {
    for (let i = 0; i < todo.length; i += 8) { // en lotes de 8 para no saturar la API
      await Promise.all(todo.slice(i, i + 8).map(sparkOne));
      renderWatch();
    }
  } finally { sparkBusy = false; }
}
/* Versión suave para Mi seguimiento en el tema Clásico: suaviza los picos, curvas redondeadas, sin sombra, tenue al inicio y puntito al final.
   El primer y el último precio se respetan tal cual. */
function sparkSoft(raw, rising) {
  let v = raw;
  for (let k = 0; k < 3; k++) v = v.map((x, i) => (i && i < v.length - 1 ? (v[i - 1] + 2 * x + v[i + 1]) / 4 : x));
  v = v.filter((_, i) => i % 3 === 0 || i === v.length - 1);
  const lo = Math.min(...v), hi = Math.max(...v), W = 60, H = 20, P = 3, flat = !(hi - lo > hi * 1e-9), f = n => +n.toFixed(1);
  const p = v.map((x, i) => [f(1 + i / (v.length - 1) * (W - 4)), f(flat ? H / 2 : P + (hi - x) / (hi - lo) * (H - 2 * P))]), end = p[p.length - 1];
  let d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) d += `Q${p[i][0]} ${p[i][1]} ${f((p[i][0] + p[i + 1][0]) / 2)} ${f((p[i][1] + p[i + 1][1]) / 2)}`;
  d += `L${end[0]} ${end[1]}`;
  return `<svg class="spark soft ${rising ? 'positive' : 'negative'}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${rising ? 'Subiendo' : 'Bajando'} en las últimas 24 horas"><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${end[0]}" cy="${end[1]}" r="1.8" fill="currentColor"/></svg>`;
}
function sparkSVG(s, change, soft) {
  const e = spark[s]; if (!e || !e.v) return '<span class="spark" aria-hidden="true"></span>';
  const v = e.v.slice(), live = Number(tickers[s]?.lastPrice); if (Number.isFinite(live) && live > 0) v[v.length - 1] = live;
  const lo = Math.min(...v), hi = Math.max(...v), W = 72, H = 28, P = 3, n = v.length, flat = !(hi - lo > hi * 1e-9);
  const pts = v.map((x, i) => [+(i / (n - 1) * W).toFixed(1), +(flat ? H / 2 : P + (hi - x) / (hi - lo) * (H - 2 * P)).toFixed(1)]);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(''), rising = Number.isFinite(change) ? change >= 0 : v[n - 1] >= v[0], end = pts[n - 1];
  if (soft) return sparkSoft(v, rising);
  return `<svg class="spark ${rising ? 'positive' : 'negative'}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${rising ? 'Subiendo' : 'Bajando'} en las últimas 24 horas"><path d="${d}L${W} ${H}L0 ${H}Z" fill="currentColor" fill-opacity=".13"/><path d="${d}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${end[0]}" cy="${end[1]}" r="2.2" fill="currentColor"/></svg>`;
}
/* Colores para clasificar monedas (en vez de banderitas): se guardan por activo en la cuenta */
const tagOf = k => (state.symColor && state.symColor[k]) || '';
function setTag(k, c) { if (!state.symColor) state.symColor = {}; if (c) state.symColor[k] = c; else delete state.symColor[k]; save(); renderWatch(); }
function openTagPop(k, x, y) {
  $$('.tag-pop').forEach(m => m.remove());
  const m = document.createElement('div'); m.className = 'tag-pop'; m.setAttribute('role', 'menu');
  m.innerHTML = `<small>Color de ${esc(base(k))}</small><div class="tag-grid">${TAGS.map(([c, n]) => `<button type="button" data-tagc="${c}" style="--c:${c}" class="${tagOf(k) === c ? 'on' : ''}" aria-label="${n}" title="${n}"></button>`).join('')}</div><button type="button" class="tag-none" data-tagc="">Sin color</button>`;
  document.body.appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight; m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
  const close = () => { uxOut(m); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', onKey, true); }, away = ev => { if (!m.contains(ev.target)) close(); }, onKey = ev => { if (ev.key === 'Escape') close(); };
  m.addEventListener('click', ev => { const b = ev.target.closest('[data-tagc]'); if (!b) return; close(); setTag(k, b.dataset.tagc); });
  setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', onKey, true); });
}
/* Menú de tres puntos de cada moneda en Mi seguimiento: abrir, color, mover a sección, alerta y quitar */
function openRowMenu(k, x, y) {
  $$('.row-menu, .tag-pop').forEach(m => m.remove());
  const m = document.createElement('div'); m.className = 'row-menu'; m.setAttribute('role', 'menu');
  const ic = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const secs = state.groups.length ? `<button type="button" class="rm-it" data-rm="sec" aria-expanded="false">${ic('<path d="M4 7h16M4 12h10M4 17h6"/>')}<span>Mover a sección</span><i class="rm-car">›</i></button><div class="rm-sub" hidden><button type="button" class="rm-it ${grpOf(k) ? '' : 'on'}" data-rm-sec="">Sin sección</button>${state.groups.map(g => `<button type="button" class="rm-it ${grpOf(k) === g.id ? 'on' : ''}" data-rm-sec="${g.id}">${esc(g.name)}</button>`).join('')}</div>` : '';
  m.innerHTML = `<div class="rm-head"><b>${esc(base(k))}</b><small>${esc(meta(k)[0])}</small></div>
    <button type="button" class="rm-it" data-rm="open">${ic('<path d="M4 18l5-6 4 3 7-9"/>')}<span>Abrir en el gráfico</span></button>
    <div class="rm-color"><small>Color</small><div class="tag-grid">${TAGS.map(([c, n]) => `<button type="button" data-tagc="${c}" style="--c:${c}" class="${tagOf(k) === c ? 'on' : ''}" aria-label="${n}" title="${n}"></button>`).join('')}</div>${tagOf(k) ? '<button type="button" class="tag-none" data-tagc="">Sin color</button>' : ''}</div>
    ${secs}
    <button type="button" class="rm-it" data-rm="alert">${ic('<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 21h4"/>')}<span>Añadir alerta…</span></button>
    <button type="button" class="rm-it danger" data-rm="del">${ic('<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>')}<span>Quitar de la lista</span></button>`;
  document.body.appendChild(m);
  const w = m.offsetWidth, h = m.offsetHeight; m.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; m.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
  const close = () => { uxOut(m); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', onKey, true); }, away = ev => { if (!m.contains(ev.target)) close(); }, onKey = ev => { if (ev.key === 'Escape') close(); };
  m.addEventListener('click', ev => {
    const c = ev.target.closest('[data-tagc]'); if (c) { close(); setTag(k, c.dataset.tagc); return; }
    const sc = ev.target.closest('[data-rm-sec]'); if (sc) { close(); if (sc.dataset.rmSec) state.symGroup[k] = sc.dataset.rmSec; else delete state.symGroup[k]; save(); renderWatch(); return; }
    const b = ev.target.closest('[data-rm]'); if (!b) return;
    if (b.dataset.rm === 'sec') { const sub = m.querySelector('.rm-sub'); sub.hidden = !sub.hidden; b.setAttribute('aria-expanded', String(!sub.hidden)); const r = m.getBoundingClientRect(); if (r.bottom > innerHeight - 8) m.style.top = Math.max(8, innerHeight - 8 - r.height) + 'px'; return; }
    close();
    if (b.dataset.rm === 'open') selectSymbol(k);
    else if (b.dataset.rm === 'alert') { openAlertDialog({symbol: k}); }
    else if (b.dataset.rm === 'del') { state.symbols = state.symbols.filter(q => q !== k); delete state.symGroup[k]; delete (state.symColor || {})[k]; if (!state.symbols.length) editMode = false; save(); renderWatch(); }
  });
  setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', onKey, true); });
}
const grpOf = k => (state.symGroup && state.symGroup[k]) || '';
/* Agregar a Mi seguimiento: la moneda nueva queda HASTA ABAJO de tu lista (si tienes secciones, al final de la última; las monedas sin sección salen arriba de las secciones) */
function wlAdd(s) {
  if (!s || state.symbols.includes(s)) return false;
  state.symbols.push(s); const g = (state.groups || [])[state.groups.length - 1];
  if (g) { state.symGroup[s] = g.id; if (g.collapsed) g.collapsed = false; }
  return true;
}
/* Mi seguimiento: de qué exchange es cada moneda, como una insignia redonda pequeña en la esquina de la foto (sin nombre). Antes iba en la segunda
   línea junto a LONG/SHORT y el ROE, y en un trade abierto se encimaba con el mini gráfico; ahora la insignia tiene su propio círculo de
   tamaño fijo, así el logo se ve completo y nítido aunque sea chiquito. Los perpetuos llevan una «F» discreta junto al nombre. */
const exLogo = k => { const src = srcOf(k); if (!window.CCTExLogos || !CCTExLogos.has(src)) return ''; return `<i class="ex-badge ex-logo ex-${src}" title="${esc(exName(k))}" aria-label="${esc(exName(k))}">${(CCTExLogos.badge || CCTExLogos.svg)(src, 8)}</i>`; };
const perpMark = k => { const src = srcOf(k); return window.CCTMarkets && CCTMarkets.isPerp && CCTMarkets.isPerp(src) ? '<sup class="perp-f" title="Futuros perpetuos">F</sup>' : ''; };
function watchRow(s) {
  const t = tickers[s], change = Number(t?.priceChangePercent), price = Number(t?.lastPrice);
  let flash = '';
  if (Number.isFinite(price) && lastShown[s] != null && price !== lastShown[s]) flash = price > lastShown[s] ? ' flash-up' : ' flash-down';
  if (Number.isFinite(price)) lastShown[s] = price;
  const tr = window.CCTTradeWatch && CCTTradeWatch.of ? CCTTradeWatch.of(baseOnly(s), s) : null, trS = tr ? (tr.side > 0 ? 'long' : 'short') : ''; // ¿tienes un trade abierto en esta moneda?
  const trR = tr && Number.isFinite(tr.roe) ? `${tr.roe >= 0 ? '+' : '−'}${Math.abs(tr.roe).toFixed(Math.abs(tr.roe) >= 10 ? 0 : 1)}%` : '';
  const trPill = tr ? `<em class="tr-pill ${trS}" title="Trade abierto: ${tr.side > 0 ? 'LONG' : 'SHORT'}${tr.lev > 1 ? ' ' + tr.lev + 'x' : ''}${trR ? ' · ROE ' + trR : ''}">${tr.side > 0 ? 'LONG' : 'SHORT'}</em>${trR ? `<b class="tr-roe ${tr.roe >= 0 ? 'pos' : 'neg'}">${trR}</b>` : ''}` : '';
  const main = `<span class="coin-wrap">${coinBadge(s)}${exLogo(s)}</span><span class="row-main"><strong title="${esc(meta(s)[0])}">${esc(base(s))}${perpMark(s)}</strong>${trPill ? `<small class="tr-line">${trPill}</small>` : ''}</span>`;
  const tg = tagOf(s), tgA = (tr ? ' in-trade ' + trS : '') + (tg ? ` tagged" style="--tag:${tg}` : '');
  if (editMode) {
    const opts = `<option value="">Sin sección</option>` + state.groups.map(g => `<option value="${g.id}" ${grpOf(s) === g.id ? 'selected' : ''}>${esc(g.name)}</option>`).join('');
    return `<div class="watch-row editing${tgA}" data-symbol="${esc(s)}"><span class="drag-h" aria-hidden="true">⠿</span>${main}<span class="row-edit">${state.groups.length ? `<select class="sec-pick" data-assign="${esc(s)}" aria-label="Sección de ${esc(base(s))}">${opts}</select>` : ''}<button data-remove="${esc(s)}" class="danger" aria-label="Quitar ${esc(base(s))}">✕</button></span></div>`;
  }
  return `<button class="watch-row${tgA}" data-symbol="${esc(s)}"><span class="row-dots" role="button" tabindex="0" data-menu="${esc(s)}" aria-haspopup="menu" aria-label="Opciones de ${esc(base(s))}" title="Opciones"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg></span>${main}${sparkSVG(s, change, !/\bvx-(min|space)\b/.test(document.documentElement.className))}<span class="row-prices"><strong class="${flash}">${fmt(price, s)}</strong><small class="${change >= 0 ? 'positive' : 'negative'}">${pct(change)}</small></span></button>`;
}
let wlDragOn = false, wlDragPend = false; // mientras arrastras no se repinta la lista (los precios en vivo la reconstruían a mitad del gesto)
/* Actualiza un contenedor con HTML nuevo tocando SOLO lo que cambió (precios, %, colores…). Antes la lista entera se volvía a crear cada
   pocos segundos con cada precio nuevo y las fotos de las monedas se recargaban: en la PC se veía parpadear. Las imágenes se conservan. */
function domPatch(box, html) {
  if (!box) return; if (box.__h === html) return; box.__h = html;
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  const morph = (o, n) => {
    if (o.nodeType !== n.nodeType || o.nodeName !== n.nodeName || (o.nodeType === 1 && (o.dataset.symbol || o.dataset.sec || '') !== (n.dataset.symbol || n.dataset.sec || ''))) { o.replaceWith(n); return; }
    if (o.nodeType === 3 || o.nodeType === 8) { if (o.data !== n.data) o.data = n.data; return; }
    if (o.nodeType !== 1) return;
    for (const at of [...o.attributes]) if (!n.hasAttribute(at.name) && at.name !== 'style') o.removeAttribute(at.name); // «style» puede ser del efecto dock
    for (const at of [...n.attributes]) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
    if (o.nodeName === 'IMG') return;
    kids(o, n);
  };
  const kids = (o, n) => { const oc = [...o.childNodes], nc = [...n.childNodes]; for (let i = 0; i < nc.length; i++) { if (i < oc.length) morph(oc[i], nc[i]); else o.appendChild(nc[i]); } for (let i = nc.length; i < oc.length; i++) oc[i].remove(); };
  kids(box, tmp);
}
function renderWatch() {
  if (wlDragOn) { wlDragPend = true; return; }
  const q = $('#searchCoins').value.trim().toUpperCase();
  const list = state.symbols.filter(s => s.toUpperCase().includes(q) || meta(s)[0].toUpperCase().includes(q));
  const none = list.filter(s => !grpOf(s)), html = [none.map(watchRow).join('')];
  state.groups.forEach((g, gi) => {
    const items = list.filter(s => grpOf(s) === g.id), open = q || !g.collapsed;
    if (!items.length && q) return;
    html.push(`<div class="wl-sec ${g.collapsed ? 'closed' : ''}" data-sec="${g.id}"><span class="sec-grip" title="Arrastra para mover la sección" aria-label="Mover sección">⠿</span><button class="wl-sec-t" data-tog="${g.id}" aria-expanded="${!g.collapsed}"><span class="wl-car">▾</span><span class="wl-nm">${esc(g.name)}</span><small>${items.length}</small></button>${true ? `<span class="wl-sec-ed"><button hidden data-secmv="-1" data-sid="${g.id}" aria-label="Subir sección" ${gi === 0 ? 'disabled' : ''}>▲</button><button hidden data-secmv="1" data-sid="${g.id}" aria-label="Bajar sección" ${gi === state.groups.length - 1 ? 'disabled' : ''}>▼</button><button data-secren="${g.id}" aria-label="Renombrar sección">✎</button><button data-secdel="${g.id}" class="danger" aria-label="Eliminar sección">✕</button></span>` : ''}</div>`);
    if (open) html.push(items.map(watchRow).join('') || (editMode ? '<p class="small-note wl-empty">Sección vacía: arrastra aquí o elige la sección en cada activo.</p>' : ''));
  });
  domPatch($('#watchRows'), html.join('') || (q || state.symbols.length ? '<p class="small-note">No hay activos con ese nombre.</p>' : `<p class="small-note">La lista «${esc(wlName() || 'Mi seguimiento')}» está vacía: toca «Añadir» para poner sus activos (cripto, forex, acciones…).</p>`)); // solo cambia lo que cambió: las fotos de las monedas ya no parpadean
  $('#totalAssets').textContent = state.symbols.length;
  $('#winners').textContent = state.symbols.filter(s => Number(tickers[s]?.priceChangePercent) > 0).length;
  $('#losers').textContent = state.symbols.filter(s => Number(tickers[s]?.priceChangePercent) < 0).length;
  const as = $('#addSection'); if (as) as.hidden = false;
  paintWlFab(); wlLiveSync();
}
/* Precios en vivo de la lista (wl-live.js): solo se escucha mientras la lista está a la vista y se pinta únicamente el número que cambió. */
var wlLive = null;
function wlLiveSync() {
  if (PANE || !window.CCTWlLive) return;
  if (!wlLive) wlLive = CCTWlLive.create({box: $('#watchRows'), poll: src => (window.CCTMarkets ? CCTMarkets.universe(src, 10000) : Promise.resolve([])), tickers: () => tickers, shown: lastShown, fmt, pct, parse: k => ({sym: symOf(k), src: srcOf(k)}),  lite: () => document.documentElement.classList.contains('vx-lite'), active: () => !document.hidden && !wlDragOn && $('#watchRows').getClientRects().length > 0});
  wlLive.sync();
}
setInterval(wlLiveSync, 3000);
const moveInGroup = (k, dir) => { const g = grpOf(k), idx = state.symbols.map((x, i) => grpOf(x) === g ? i : -1).filter(i => i >= 0), p = idx.indexOf(state.symbols.indexOf(k)), o = idx[p + dir]; if (o === undefined) return; const i = state.symbols.indexOf(k); [state.symbols[i], state.symbols[o]] = [state.symbols[o], state.symbols[i]]; };
const newSecId = () => 's' + Date.now().toString(36) + Math.floor(Math.random() * 1e3).toString(36);
let dragKey = null;
$('#watchRows').addEventListener('click', e => {
  const rm = e.target.closest('[data-remove]'), row = e.target.closest('.watch-row'), tog = e.target.closest('[data-tog]');
  const sren = e.target.closest('[data-secren]'), sdel = e.target.closest('[data-secdel]');
  const mv = e.target.closest('[data-secmv]'), col = e.target.closest('[data-color]');
  if (mv) { const i = state.groups.findIndex(x => x.id === mv.dataset.sid), j = i + Number(mv.dataset.secmv); if (i >= 0 && j >= 0 && j < state.groups.length) { [state.groups[i], state.groups[j]] = [state.groups[j], state.groups[i]]; save(); renderWatch(); } return; }
  const dots = e.target.closest('[data-menu]'); if (dots) { const r = dots.getBoundingClientRect(); openRowMenu(dots.dataset.menu, r.left, r.bottom + 4); return; }
  if (col) { const r = col.getBoundingClientRect(); openTagPop(col.dataset.color, r.left, r.bottom + 6); return; }
  if (tog && Date.now() - suppressClick < 400) return;
  if (tog) { const g = state.groups.find(x => x.id === tog.dataset.tog); if (g) { g.collapsed = !g.collapsed; save(); renderWatch(); } return; }
  if (sren) { const g = state.groups.find(x => x.id === sren.dataset.secren), n = g && prompt('Nombre de la sección', g.name); if (n && n.trim()) { g.name = n.trim().slice(0, 40); save(); renderWatch(); } return; }
  if (sdel) { const id = sdel.dataset.secdel; state.groups = state.groups.filter(x => x.id !== id); for (const k of Object.keys(state.symGroup)) if (state.symGroup[k] === id) delete state.symGroup[k]; save(); renderWatch(); return; }
  if (rm) { const k = rm.dataset.remove; state.symbols = state.symbols.filter(s => s !== k); delete state.symGroup[k]; delete (state.symColor || {})[k]; if (!state.symbols.length) editMode = false; save(); renderWatch(); return; }
  if (e.target.closest('.sec-pick, .drag-h, .tag-btn')) return;
  if (Date.now() - suppressClick < 400) return;
  if (row && !editMode) selectSymbol(row.dataset.symbol);
});
$('#watchRows').addEventListener('change', e => { const sel = e.target.closest('[data-assign]'); if (!sel) return; const k = sel.dataset.assign; if (sel.value) state.symGroup[k] = sel.value; else delete state.symGroup[k]; save(); renderWatch(); });
/* Mover monedas y secciones DEJANDO PRESIONADO (≈0.4 s) y arrastrando, con el dedo o el mouse; al soltar queda guardado.
   Sobre otra moneda = se coloca justo antes (o después) y entra a su sección; sobre el encabezado de una sección = al inicio de esa sección; un encabezado arrastrado se reordena entre secciones. */
(() => {
  const box = $('#watchRows'); let st = null;
  const clear = () => { wlDragOn = false; if (!st) { if (wlDragPend) { wlDragPend = false; renderWatch(); } return; } clearTimeout(st.timer); if (st.ghost) st.ghost.remove(); box.classList.remove('wl-dragging'); $$('#watchRows .dragging, #watchRows .drop-before, #watchRows .drop-after, #watchRows .drop-on').forEach(x => x.classList.remove('dragging', 'drop-before', 'drop-after', 'drop-on')); st = null; if (wlDragPend) { wlDragPend = false; renderWatch(); } };
  const target = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest ? el.closest('.watch-row[data-symbol]:not(.pop-row), .wl-sec') : null; };
  box.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('button:not(.watch-row):not(.wl-sec-t), select, input, .wl-sec-ed, .tag-dot')) return;
    const el = e.target.closest('.watch-row[data-symbol]:not(.pop-row), .wl-sec'); if (!el) return;
    clear(); st = {el, x: e.clientX, y: e.clientY, id: e.pointerId, on: false, sec: el.classList.contains('wl-sec'), key: el.dataset.symbol || el.dataset.sec};
    const arm = () => {
      if (!st) return; st.on = true; wlDragOn = true; el.classList.add('dragging'); box.classList.add('wl-dragging');
      const r = el.getBoundingClientRect(), gh = el.cloneNode(true); gh.className += ' wl-ghost'; gh.style.cssText = `position:fixed;left:${r.left}px;top:${r.top}px;width:${r.width}px;pointer-events:none;z-index:300`; document.body.appendChild(gh); st.ghost = gh; st.dy = e.clientY - r.top;
      try { navigator.vibrate && navigator.vibrate(12); } catch {}
    };
    if (e.target.closest('.sec-grip')) { try { box.setPointerCapture(e.pointerId); } catch {} arm(); } // el asa de la sección agarra al instante (sin esperar ni arriesgar que la pantalla se desplace)
    else st.timer = setTimeout(arm, 400);
  });
  box.addEventListener('touchmove', e => { if (st && st.on) e.preventDefault(); }, {passive: false});
  document.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.on) { if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 9) clear(); return; } // se movió antes del tiempo: era un desplazamiento
    e.preventDefault(); st.ghost.style.top = (e.clientY - st.dy) + 'px';
    $$('#watchRows .drop-before, #watchRows .drop-after, #watchRows .drop-on').forEach(x => x.classList.remove('drop-before', 'drop-after', 'drop-on'));
    if (st.sec) { // una sección se puede soltar ENTRE las monedas (incluso entre las sueltas de arriba) o antes/después de otra sección
      const scr = () => { const sc2 = box.closest('.view'); if (sc2) { const vr = sc2.getBoundingClientRect(); if (e.clientY < vr.top + 50) sc2.scrollTop -= 10; else if (e.clientY > vr.bottom - 50) sc2.scrollTop += 10; } };
      const tc = target(e.clientX, e.clientY);
      if (tc && !tc.classList.contains('wl-sec') && tc.dataset.symbol && grpOf(tc.dataset.symbol) !== st.key) { // sobre una moneda: la sección queda justo antes o después de ella
        const rc = tc.getBoundingClientRect(), after = e.clientY > rc.top + rc.height / 2;
        st.drop = {sec: true, coin: tc.dataset.symbol, after}; tc.classList.add(after ? 'drop-after' : 'drop-before'); scr(); return;
      }
      if (tc && !tc.classList.contains('wl-sec')) { st.drop = null; scr(); return; } // sobre sus propias monedas: nada
      const kids = [...box.children], blocks = []; let cur = null;
      for (const k of kids) { const r0 = k.getBoundingClientRect(); if (k.classList.contains('wl-sec')) { cur = {head: k, top: r0.top, bottom: r0.bottom}; blocks.push(cur); } else if (cur) cur.bottom = r0.bottom; }
      const others = blocks.filter(b => b.head !== st.el), idx = others.filter(b => e.clientY > (b.top + b.bottom) / 2).length;
      st.drop = {sec: true, idx, others: others.map(b => b.head.dataset.sec)};
      if (idx < others.length) others[idx].head.classList.add('drop-before'); else if (others.length) { const last = others[others.length - 1].head, lk = kids.filter(k => k !== st.el); const tail = lk[lk.length - 1]; (tail || last).classList.add('drop-after'); }
      scr(); return;
    }
    const t = target(e.clientX, e.clientY); if (!t || t === st.el) { st.drop = null; return; }
    const r = t.getBoundingClientRect();
    if (t.classList.contains('wl-sec')) { if (st.sec) { st.drop = {t, after: e.clientY > r.top + r.height / 2}; t.classList.add(st.drop.after ? 'drop-after' : 'drop-before'); } else { st.drop = {t, into: true}; t.classList.add('drop-on'); } }
    else if (!st.sec) { st.drop = {t, after: e.clientY > r.top + r.height / 2}; t.classList.add(st.drop.after ? 'drop-after' : 'drop-before'); }
    else st.drop = null;
    const sc = box.closest('.view'); if (sc) { const vr = sc.getBoundingClientRect(); if (e.clientY < vr.top + 50) sc.scrollTop -= 10; else if (e.clientY > vr.bottom - 50) sc.scrollTop += 10; }
  }, {passive: false});
  const end = e => {
    if (!st || (e && e.pointerId !== st.id)) return;
    const s0 = st, d = s0.on ? s0.drop : null; clear();
    if (s0.on) { suppressClick = Date.now(); }
    if (!d) { if (s0.on) renderWatch(); return; }
    if (s0.sec) {
      const from = state.groups.findIndex(x => x.id === s0.key); if (from < 0 || !d.sec) return renderWatch();
      if (d.coin) { // entre las monedas: las monedas desde ese punto hasta el final de su bloque pasan a la sección, y la sección va justo después de ese bloque
        const S = state.groups[from], tk = d.coin, gid = grpOf(tk); if (gid === S.id) return renderWatch();
        const blk = state.symbols.filter(x => grpOf(x) === gid), ix = blk.indexOf(tk) + (d.after ? 1 : 0), moved = blk.slice(ix);
        state.symbols = state.symbols.filter(x => !moved.includes(x));
        const first = state.symbols.findIndex(x => grpOf(x) === S.id); if (first < 0) state.symbols.push(...moved); else state.symbols.splice(first, 0, ...moved);
        moved.forEach(x => { state.symGroup[x] = S.id; });
        state.groups = state.groups.filter(g => g.id !== S.id); state.groups.splice(gid ? state.groups.findIndex(g => g.id === gid) + 1 : 0, 0, S);
        save(); renderWatch(); return;
      }
      const [g1] = state.groups.splice(from, 1); let to = state.groups.length;
      if (d.idx < d.others.length) to = state.groups.findIndex(x => x.id === d.others[d.idx]); else if (d.others.length) to = state.groups.findIndex(x => x.id === d.others[d.others.length - 1]) + 1;
      state.groups.splice(to < 0 ? state.groups.length : to, 0, g1);
    }
    else {
      const k = s0.key; state.symbols = state.symbols.filter(x => x !== k);
      if (d.t.classList.contains('wl-sec')) { const id = d.t.dataset.sec, first = state.symbols.findIndex(x => grpOf(x) === id); if (first < 0) state.symbols.push(k); else state.symbols.splice(first, 0, k); state.symGroup[k] = id; }
      else { const tk = d.t.dataset.symbol; let at = state.symbols.indexOf(tk); if (d.after) at++; state.symbols.splice(at, 0, k); if (grpOf(tk)) state.symGroup[k] = grpOf(tk); else delete state.symGroup[k]; }
    }
    save(); renderWatch();
  };
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
  document.addEventListener('contextmenu', e => { if (st && st.on) e.preventDefault(); });
})();
let suppressClick = 0;
$('#watchRows').addEventListener('contextmenu', e => { const r = e.target.closest('.watch-row[data-symbol]'); if (!r || e.pointerType === 'touch' || $('#watchRows').classList.contains('wl-dragging')) return; e.preventDefault(); openTagPop(r.dataset.symbol, e.clientX, e.clientY); });
$('#addSection').onclick = () => { const n = prompt('Nombre de la sección (por ejemplo: BingX)'); if (!n || !n.trim()) return; state.groups.push({id: newSecId(), name: n.trim().slice(0, 40), collapsed: false}); save(); renderWatch(); };
/* ───────── Varias listas de seguimiento (cripto, forex, acciones…) ─────────
   La lista activa vive en state.symbols/groups/symGroup/symColor (todo lo demás la usa tal cual); las otras se guardan en state.wlists. */
const wlNewId = () => 'l' + Date.now().toString(36) + Math.floor(Math.random() * 1e3).toString(36);
const wlCopy = () => JSON.parse(JSON.stringify({symbols: state.symbols, groups: state.groups, symGroup: state.symGroup, symColor: state.symColor || {}}));
function wlEnsure() { if (!Array.isArray(state.wlists)) state.wlists = []; if (!state.wlists.length) { const id = wlNewId(); state.wlists.push({id, name: 'Cripto', emo: '🪙', ...wlCopy()}); state.wlCur = id; } if (!state.wlists.some(x => x.id === state.wlCur)) state.wlCur = state.wlists[0].id; }
function wlStash() { wlEnsure(); const cur = state.wlists.find(x => x.id === state.wlCur); if (cur) Object.assign(cur, wlCopy()); }
const wlName = () => { const l = (state.wlists || []).find(x => x.id === state.wlCur); return l ? l.name : ''; };
const wlEmo = l => (l && l.emo) || '📋';
function wlAfter() { editMode = false; save(); renderWatch(); try { renderPopular(); } catch {} fetchTicker(); paintWlBtn(); }
function wlSwitch(id) {
  wlStash(); const t = state.wlists.find(x => x.id === id); if (!t || id === state.wlCur) return;
  const c = JSON.parse(JSON.stringify(t)); state.symbols = c.symbols; state.groups = c.groups; state.symGroup = c.symGroup; state.symColor = c.symColor; state.wlCur = id;
  wlAfter(); toast(`Lista «${t.name}»`);
}
const wlAsk = o => window.CCTEmoji ? CCTEmoji.ask(o) : Promise.resolve((n => n ? {name: n.trim().slice(0, 30), emo: o.emo} : null)(prompt(o.title, o.name || '')));
async function wlCreate() {
  wlStash(); if (state.wlists.length >= 20) { toast('Máximo 20 listas'); return; }
  const r = await wlAsk({title: 'Nueva lista', placeholder: 'Nombre (por ejemplo: Forex)', emo: '📈', ok: 'Crear lista'}); if (!r || !r.name) return;
  wlStash(); const id = wlNewId(); state.wlists.push({id, name: r.name, emo: r.emo, symbols: [], groups: [], symGroup: {}, symColor: {}});
  wlSwitch(id); toast(`Lista ${r.emo} «${r.name}» creada: añade sus activos con «Añadir»`);
}
async function wlRename(id) { wlEnsure(); const l = state.wlists.find(x => x.id === id); if (!l) return; const r = await wlAsk({title: 'Editar lista', name: l.name, emo: wlEmo(l), ok: 'Guardar'}); if (!r || !r.name) return; const l2 = (state.wlists || []).find(x => x.id === id); if (!l2) return; l2.name = r.name; l2.emo = r.emo; save(); paintWlBtn(); renderWatch(); }
function wlDelete(id) {
  wlEnsure(); const l = state.wlists.find(x => x.id === id); if (!l) return; if (state.wlists.length < 2) { toast('Es tu única lista: crea otra antes de borrarla'); return; }
  vxAsk({title: '¿Borrar esta lista?', text: `«${l.name}» y sus ${id === state.wlCur ? state.symbols.length : l.symbols.length} activos. Tus otras listas no cambian.`, ok: 'Borrar', danger: true, always: true}).then(y => {
    if (!y) return; if (id === state.wlCur) wlSwitch(state.wlists.find(x => x.id !== id).id);
    state.wlists = state.wlists.filter(x => x.id !== id); save(); paintWlBtn();
  });
}
function paintWlBtn() { const b = $('#wlListsBtn'); if (!b) return; const n = wlName(), l = (state.wlists || []).find(x => x.id === state.wlCur); b.querySelector('em').innerHTML = n ? `<i>${esc(wlEmo(l))}</i><span>${esc(n)}</span>` : ''; b.querySelector('em').hidden = !n; b.title = n ? `Lista activa: ${n}` : 'Tus listas de seguimiento'; }
function openWlLists(btn) {
  const old = document.querySelector('.wl-lists-pop'); if (old) { old.remove(); return; }
  wlEnsure(); const m = document.createElement('div'); m.className = 'wl-lists-pop'; m.setAttribute('role', 'menu');
  const draw = () => { m.innerHTML = `<div class="wlp-title">Tus listas</div>${state.wlists.map(l => { const on = l.id === state.wlCur, nn = on ? state.symbols.length : l.symbols.length; return `<div class="wlp-row${on ? ' on' : ''}"><button class="wlp-pick" data-wlp="${l.id}"><span class="wlp-ck">${on ? I('check', 14) : ''}</span><span class="wlp-emo">${esc(wlEmo(l))}</span><b>${esc(l.name)}</b><small>${nn}</small></button><button class="wlp-ic" data-wlr="${l.id}" title="Nombre y emoji" aria-label="Editar nombre y emoji">${I('pencil', 14)}</button><button class="wlp-ic" data-wld="${l.id}" title="Borrar" aria-label="Borrar">${I('trash', 14)}</button></div>`; }).join('')}<button class="wlp-new" data-wln="1">＋ Nueva lista…</button><p class="wlp-note">Cada lista guarda sus activos, secciones y colores. Se sincroniza con tu cuenta.</p>`; };
  draw(); document.body.appendChild(m);
  const r = btn.getBoundingClientRect(); m.style.top = Math.round(r.bottom + 6) + 'px'; m.style.left = Math.round(Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left))) + 'px';
  const close = () => { m.remove(); document.removeEventListener('pointerdown', away, true); };
  const away = e => { if (!m.contains(e.target) && !btn.contains(e.target)) close(); };
  setTimeout(() => document.addEventListener('pointerdown', away, true));
  m.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if (D.wlp) { close(); wlSwitch(D.wlp); } else if (D.wlr) { close(); wlRename(D.wlr); } else if (D.wld) { close(); wlDelete(D.wld); } else if (D.wln) { close(); wlCreate(); } });
}
{ const ha = document.querySelector('#watchView .head-actions'); if (ha && !$('#wlListsBtn')) { const b = document.createElement('button'); b.className = 'small-button wl-lists-btn'; b.id = 'wlListsBtn'; b.type = 'button';
  b.innerHTML = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/></svg><span>Listas</span><em hidden></em>';
  ha.insertBefore(b, ha.firstChild); b.onclick = () => openWlLists(b); paintWlBtn(); } }

/* Precios de respaldo: si Binance no contesta, los mismos pares (BTCUSDT…) se toman de Bybit, OKX, BingX o MEXC, en ese orden. */
async function tickerFallback(plain) {
  if (!window.CCTMarkets) return [];
  for (const src of ['bybit', 'okx', 'bingx', 'mexc', 'gate']) {
    try {
      const keys = plain.map(k => CCTMarkets.mk(CCTMarkets.symFor(src, k), src)), m = await CCTMarkets.tickers(keys), out = [];
      plain.forEach((k, i) => { const t = m[keys[i]]; if (t && +t.lastPrice > 0) out.push(Object.assign({}, t, {symbol: k, via: src})); });
      if (out.length >= Math.ceil(plain.length / 2)) { fetchTicker.via = src; return out; } // sin aviso: los precios salen del exchange de respaldo en silencio
    } catch {}
  }
  return [];
}
async function fetchTicker() {
  try {
    const plain = state.symbols.filter(k => srcOf(k) === 'binance'), other = state.symbols.filter(k => srcOf(k) !== 'binance');
    if (other.length && window.CCTMarkets) CCTMarkets.tickers(other).then(m => { Object.assign(tickers, m); renderWatch(); updateChartHeader(); }).catch(() => {});
    let data = [];
    if (plain.length) {
      try { data = await getJSON(`${API}/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(plain))}`); }
      catch { try { data = await getJSON(`${API}/ticker/24hr`); } // por si algún símbolo añadido a mano no existe
        catch (e) { data = await tickerFallback(plain); if (!data.length) throw e; } } // Binance no responde: los mismos pares de otro exchange
    }
    for (const t of data) tickers[t.symbol] = t;
    if (data.length && !data[0].via) fetchTicker.via = '';
    updateStatus(true, data.length && data[0].via ? `Precios de ${SOURCES[data[0].via] || data[0].via}` : 'Binance en línea');
    renderWatch(); updateChartHeader(); checkAlertsPoll(); loadSparks();
  } catch {
    updateStatus(false, 'Sin conexión'); renderWatch();
    if (!candles.length) setFeedback('No hay datos. Revisa tu conexión o posibles restricciones de Binance en tu país.');
  }
}

/* ───────── Top criptomonedas populares ─────────
   Fuente: Binance Spot (pares USDT con más volumen) y CoinGecko «en tendencia» (de lo que más se busca/habla).
   Semana y mes: rendimiento de las 30 monedas con más volumen, calculado con velas diarias reales. Solo para descubrir; no se ejecutan operaciones. */
const POP_STABLE = new Set(['USDC', 'FDUSD', 'TUSD', 'USDP', 'DAI', 'BUSD', 'USDE', 'USDS', 'USD1', 'XUSD', 'PYUSD', 'BFUSD', 'EUR', 'AEUR', 'EURI', 'UST', 'USTC']);
const POP_NOTES = {
  hoy: 'Las más operadas en Binance en las últimas 24 h (por volumen).',
  tend: 'Las que más se están buscando y comentando hoy (CoinGecko), disponibles en Binance Spot.',
  sem: 'Entre las 30 con más volumen, las de mejor rendimiento en los últimos 7 días.',
  mes: 'Entre las 30 con más volumen, las de mejor rendimiento en los últimos 30 días.'
};
let popTab = 'hoy', popAll = [], popTrend = [], popTrendTs = 0, popKl = {}, popKlTs = 0, popMore = false, popBusy = false, popErr = '';
const popVol = n => n >= 1e9 ? (n / 1e9).toFixed(1) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(0) + 'M' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'K' : String(Math.round(n));

async function loadPopTickers() {
  let data; // si api.binance.com falla o limita, se prueba el espejo público de datos de mercado
  try { data = await getJSON(`${API}/ticker/24hr`); } catch (e1) { try { data = await getJSON('https://data-api.binance.vision/api/v3/ticker/24hr'); }
    catch (e2) { const l = window.CCTMarkets ? await CCTMarkets.universe('bybit').catch(() => []) : []; if (!l.length) throw e2; data = l.filter(r => r.quote === 'USDT').map(r => ({symbol: r.base + 'USDT', lastPrice: String(r.last), priceChangePercent: String(r.chg), quoteVolume: String(r.vol)})); } } // Binance caído: el top sale de Bybit
  popAll = data.filter(t => /^[A-Z0-9]{2,12}USDT$/.test(t.symbol) && !POP_STABLE.has(base(t.symbol)) && !(window.CCTDiscordFmt && CCTDiscordFmt.isStable(t)) && +t.quoteVolume > 2e6 && +t.lastPrice > 0)
    .sort((a, b) => +b.quoteVolume - +a.quoteVolume);
  for (const t of popAll) tickers[t.symbol] = t; // así el gráfico también muestra su cabecera
}
async function loadPopTrend() {
  if (popTrend.length && Date.now() - popTrendTs < 600000) return;
  const r = await fetch('https://api.coingecko.com/api/v3/search/trending');
  if (!r.ok) throw Error('CoinGecko HTTP ' + r.status);
  const j = await r.json();
  popTrend = (j.coins || []).map(c => String(c.item?.symbol || '').toUpperCase()).filter(Boolean);
  popTrendTs = Date.now();
}
async function loadPopKl() {
  if (Object.keys(popKl).length && Date.now() - popKlTs < 600000) return;
  const res = await Promise.all(popAll.slice(0, 30).map(t => getJSON(`${API}/klines?symbol=${t.symbol}&interval=1d&limit=31`).then(k => [t.symbol, k.map(x => +x[4])]).catch(() => null)));
  popKl = {}; for (const r of res) if (r && r[1].length >= 8) popKl[r[0]] = r[1];
  popKlTs = Date.now();
}
function popRowsFor(tab) {
  const by = new Map(popAll.map(t => [t.symbol, t]));
  if (tab === 'hoy') return popAll.map(t => ({s: t.symbol, ch: +t.priceChangePercent, sub: 'Vol ' + popVol(+t.quoteVolume)}));
  if (tab === 'tend') return popTrend.map((c, i) => by.get(c + 'USDT') ? {s: c + 'USDT', ch: +by.get(c + 'USDT').priceChangePercent, sub: `#${i + 1} en tendencia`} : null).filter(Boolean);
  const back = tab === 'sem' ? 7 : 30;
  return Object.entries(popKl).map(([s, c]) => {
    if (c.length < back + 1) return null;
    const now = +by.get(s)?.lastPrice || c[c.length - 1];
    return {s, ch: (now / c[c.length - 1 - back] - 1) * 100, sub: tab === 'sem' ? '7 días' : '30 días'};
  }).filter(Boolean).sort((a, b) => b.ch - a.ch);
}
function renderPopular() {
  const box = $('#popRows'); if (!box) return;
  $$('#popTabs [data-pop]').forEach(b => b.classList.toggle('active', b.dataset.pop === popTab));
  $('#popNote').textContent = popErr || (POP_NOTES[popTab] + ' No es una recomendación de inversión.');
  const rows = popRowsFor(popTab), limit = popMore ? 30 : 10, shown = rows.slice(0, limit);
  box.innerHTML = shown.map(r => {
    const tracked = state.symbols.includes(r.s), p = +tickers[r.s]?.lastPrice;
    return `<div class="watch-row pop-row" data-symbol="${r.s}" role="button" tabindex="0">${coinBadge(r.s)}<span class="row-main"><strong>${esc(base(r.s))}</strong><small>${esc(r.sub)}</small></span><span class="row-prices"><strong>${fmt(p)}</strong><small class="${r.ch >= 0 ? 'positive' : 'negative'}">${pct(r.ch)}</small></span>${tracked ? '<span class="pop-add done" title="Ya está en tu seguimiento">✓</span>' : `<button class="pop-add" data-padd="${r.s}" aria-label="Añadir ${esc(base(r.s))} a mi seguimiento" title="Añadir a mi seguimiento">＋</button>`}</div>`;
  }).join('') || `<p class="small-note">${popBusy ? 'Cargando populares…' : 'No hay datos por ahora.'}</p>${!popBusy ? '<button class="small-button pop-retry" type="button">Reintentar</button>' : ''}`;
  $('#popMore').hidden = rows.length <= 10; $('#popMore').textContent = popMore ? 'Ver menos' : 'Ver más';
}
async function refreshPop() {
  if (popBusy) return; popBusy = true; popErr = ''; renderPopular();
  try {
    await loadPopTickers();
    if (popTab === 'sem' || popTab === 'mes') await loadPopKl();
    if (popTab === 'tend') await loadPopTrend();
  } catch (e) { popErr = popTab === 'tend' ? 'No pude cargar las tendencias ahora. Prueba otra pestaña o reintenta en un momento.' : 'No pude cargar las populares. Revisa tu conexión.'; }
  popBusy = false; renderPopular();
}
$('#popTabs').addEventListener('click', e => { const b = e.target.closest('[data-pop]'); if (!b) return; popTab = b.dataset.pop; popMore = false; refreshPop(); });
$('#popMore').onclick = () => { popMore = !popMore; renderPopular(); };
$('#popRows').addEventListener('click', e => {
  const add = e.target.closest('[data-padd]'), row = e.target.closest('.pop-row');
  if (e.target.closest('.pop-retry')) { refreshPop(); return; }
  if (add) { const s = add.dataset.padd; if (wlAdd(s)) { save(); renderWatch(); renderPopular(); fetchTicker(); toast(`${base(s)} añadido a tu seguimiento`); } return; }
  if (row) selectSymbol(row.dataset.symbol);
});
$('#popRows').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('pop-row')) { e.preventDefault(); selectSymbol(e.target.dataset.symbol); } });


/* ───────── Alertas de precio ───────── */
const alertPrice = {}; // último precio conocido por símbolo (para alertas fuera del seguimiento)
let gzAt = -1e9, gzCalm = -1e9, trHit = [], trDrag = null, trOpen = ''; // trOpen: en el celular, la operación cuyos botones (+TP, +SL, ✕) están desplegados
 // operaciones (reales y del simulador): zonas tocables y arrastre en curso
let selAlertId = null, alDrag = null, alConfirm = null; // alerta seleccionada en el gráfico, arrastre en curso y confirmación pendiente
const alDiscordReady = () => { try { return !!(window.CCT_discordStore && CCT_discordStore.get().url) && planOk('discord'); } catch { return false; } }; // tu canal propio: plan Plus
const TONE_SEQ = {beep: [[880, 0, .6, 'sine']], chime: [[988, 0, .35, 'sine'], [1319, .16, .55, 'sine']], pulse: [[440, 0, .14, 'triangle'], [440, .22, .14, 'triangle'], [440, .44, .14, 'triangle']], alarm: [[780, 0, .18, 'square'], [620, .2, .18, 'square'], [780, .4, .18, 'square']]};
function alertBeep(force, tone) { // el sonido elegido en Configuración; force = prueba
  if (!force && (PR.sound === 'off' || quietNow())) return;
  const vk = (PR.vol || 70) / 70; // volumen elegido en Avisos (70 = el de siempre)
  try { const A = window.AudioContext || window.webkitAudioContext, c = new A(); for (const [f, t0, d, ty] of TONE_SEQ[tone || PR.tone] || TONE_SEQ.beep) { const o = c.createOscillator(), g = c.createGain(); o.type = ty; o.frequency.value = f; o.connect(g); g.connect(c.destination); const t = c.currentTime + t0; g.gain.setValueAtTime(Math.max(.002, (ty === 'square' ? .08 : .2) * vk), t); g.gain.exponentialRampToValueAtTime(.001, t + d); o.start(t); o.stop(t + d + .02); } setTimeout(() => { try { c.close(); } catch {} }, 1500); } catch {}
}
function quietNow() { try { const q = CCTPrefs.parts(Date.now(), PR.tz); return CCTPrefs.inQuiet(PR, q.h * 60 + q.mi); } catch { return false; } } // horario sin sonido (Avisos)
function buzz(p) { if (PR.vib === 'off' || quietNow()) return; try { navigator.vibrate && navigator.vibrate(p || [200, 100, 200]); } catch {} }
/* ───────── Avisos que llegan «atrasados» ─────────
   Con VORTEX minimizada en la PC el navegador frena los relojes de la página; antes, al volver, salían de golpe todos los avisos
   que no se habían mostrado (con su sonido y su notificación cada uno). Ahora:
   · la app sigue revisando aunque esté minimizada (más despacio, pero a tiempo) y avisa en ese momento;
   · lo que se calcule en los primeros segundos al volver (ya viejo) NO suena ni manda notificaciones: se junta en un solo mensaje. */
const NG = {hidAt: document.hidden ? Date.now() : 0, visAt: 0, away: 0, held: [], t: 0};
document.addEventListener('visibilitychange', () => { if (document.hidden) NG.hidAt = Date.now(); else { NG.visAt = Date.now(); NG.away = NG.hidAt ? NG.visAt - NG.hidAt : 0; NG.hidAt = 0; } });
const ngLate = () => !document.hidden && NG.away > 20000 && Date.now() - NG.visAt < 10000;
function ngFlush() { const n = NG.held.length; if (!n) return; const last = NG.held[n - 1]; NG.held = []; toast(n === 1 ? 'Mientras no estabas · ' + last : `Mientras no estabas: ${n} avisos (están en Alertas › Historial) · ${last}`); }
const appDest = () => !PR.n || PR.n.app !== false; // «¿Dónde te avisamos?» › En la app
/* Un solo camino para avisar en la app: mensaje, sonido, vibración y notificación del sistema */
function appAlert(msg, title, body, tag, o) {
  o = o || {}; if (!appDest()) return;
  if (ngLate()) { NG.held.push(o.short || msg); clearTimeout(NG.t); NG.t = setTimeout(ngFlush, 1500); return; }
  if (!document.hidden) toast(msg);
  if (!o.mute) { alertBeep(); buzz(o.vib); }
  if (!o.noSys) sysNotify(title, body, tag);
}
// Notificación del sistema. En Android/PWA «new Notification()» no existe: se usa el service worker. La etiqueta (tag) evita duplicados
// si el servidor de avisos con la app cerrada (push.js) manda el mismo aviso.
function sysNotify(title, body, tag) {
  try {
    if (!window.Notification || Notification.permission !== 'granted') return;
    const opts = {body, tag, renotify: true, badge: 'icons/notif-badge-96.png', silent: quietNow() || PR.sound === 'off', vibrate: PR.vib === 'off' || quietNow() ? [] : [200, 100, 200], data: {url: location.href.split('#')[0] + '#alerts'}};
    if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(title, opts)).catch(() => {});
    else new Notification(title, opts);
  } catch {}
}
const extSend = (kind, title, text) => { try { window.CCTConn && CCTConn.send(kind, title, text); } catch {} }; // Telegram y webhook (connectors.js)
const dcSend = (k, o) => { if (window.CCTDiscord && PR.n.discord) CCTDiscord.alert(k, o); }; // Discord solo si se quiere recibir ahí
const alNotify = (a, kind) => { const n = a.notify || 'both'; return {app: n !== 'discord', dc: n !== 'app' && !!PR.n.discord}; }; // dónde avisar: app, Discord o ambos. Con «Enviar avisos a Discord» apagado en Ajustes no sale nada a Discord
window.CCT_discordOn = kind => !!(PR && PR.n && PR.n.discord) && (!kind || PR.n[kind] !== false); // Discord encendido (y, si se pide, ese tipo de aviso también encendido arriba en «Qué te avisamos»)
function fireAlert(a, price) {
  const msg = `${base(a.symbol)} ${a.dir === 'up' ? 'subió a' : 'bajó a'} ${fmt(a.price)} (ahora ${fmt(price)})${a.note ? ' · ' + a.note : ''}`, dir0 = a.dir;
  a.firedAt = Date.now(); a.firedPrice = price;
  if (a.repeat === 'every') { if (a.cond) a.wait = true; else a.dir = a.dir === 'up' ? 'down' : 'up'; } else a.on = false; // «todo el tiempo»: el cruce normal vigila el sentido contrario; ascendente/descendente espera a que el precio vuelva
  const n = alNotify(a); if (PR.n.price === false) { n.app = false; n.dc = false; } // «Alertas de precio» apagado = no avisa en ningún lado
  if (n.app) appAlert(msg, 'VORTEX · Alerta', msg, 'al-' + a.id);
  if (PR.n.price !== false) extSend('price', 'Alerta de precio', msg);
  if (n.dc && window.CCTDiscord) CCTDiscord.alert('price', {symbol: base(a.symbol), dir: dir0, level: a.price, price, note: a.note, text: msg});
}
function checkAlerts(sym, price) {
  if (!Number.isFinite(price)) return;
  alertPrice[sym] = price; let hit = false;
  for (const a of state.alerts) {
    if (a.kind === 'ind' || !a.on || a.symbol !== sym) continue;
    if (a.exp && Date.now() > a.exp) { a.on = false; a.expired = true; hit = true; continue; }
    const past = a.dir === 'up' ? price >= a.price : price <= a.price;
    if (a.wait) { if (!past) { a.wait = false; hit = true; } continue; }
    if (past) { fireAlert(a, price); hit = true; }
  }
  if (hit) { save(); renderAlerts(); scheduleRender(); }
}
async function checkAlertsPoll() {
  const allS = [...new Set(state.alerts.filter(a => a.kind !== 'ind' && a.on).map(a => a.symbol))], syms = allS.filter(k => srcOf(k) === 'binance'), other = allS.filter(k => srcOf(k) !== 'binance');
  if (other.length && window.CCTMarkets) { // otros exchanges y futuros: precio de su propio mercado (aunque la moneda no esté en tu seguimiento)
    try { const t = await CCTMarkets.tickers(other); for (const k of other) { const p = Number((t[k] || tickers[k] || {}).lastPrice); if (Number.isFinite(p)) checkAlerts(k, p); } } catch { for (const k of other) { const p = Number(tickers[k]?.lastPrice); if (Number.isFinite(p)) checkAlerts(k, p); } }
  }
  if (!syms.length) return;
  try {
    const data = await getJSON(`${API}/ticker/price?symbols=${encodeURIComponent(JSON.stringify(syms))}`);
    for (const t of data) checkAlerts(t.symbol, +t.price);
  } catch {}
  if (currentView === 'alertsView') renderAlerts();
}
function curPrice(sym) { const t = tickers[sym]; return Number.isFinite(+t?.lastPrice) && t ? +t.lastPrice : alertPrice[sym]; }
function renderAlerts() {
  alTabCount();
  const el = $('#alertList'); if (!el) return;
  const act = state.alerts.filter(a => a.on), done = state.alerts.filter(a => !a.on);
  const row = a => { if (a.kind === 'ind') { const missing = a.src === 'pine' && !scripts.some(s => s.id === a.sid);
      return `<div class="setting-row alert-row ${a.on ? '' : 'dim'}"><div><b>${esc(a.label)}</b><small>${esc(base(a.symbol))} · ${a.interval} · ${a.repeat === 'every' ? 'cada vez' : 'una vez'}${missing ? ' · <span class="pine-err">el script ya no existe</span>' : ''}${a.firedAt ? ` · última: ${new Date(a.firedAt).toLocaleString()}${a.firedInfo ? ' (' + esc(a.firedInfo) + ')' : ''}` : ''}${a.note ? ' · ' + esc(a.note) : ''}</small></div><div class="alert-btns">${a.on ? '' : `<button class="small-button" data-al-re="${a.id}">Reactivar</button>`}<button class="small-button" data-al-del="${a.id}" aria-label="Eliminar">✕</button></div></div>`; }
    const p = curPrice(a.symbol), dist = Number.isFinite(p) ? ((a.price - p) / p * 100) : NaN;
    return `<div class="setting-row alert-row ${a.on ? '' : 'dim'}"><div><b>${esc(base(a.symbol))} ${a.dir === 'up' ? '≥' : '≤'} ${fmt(a.price)}</b><small>${a.on ? `Ahora ${fmt(p)}${Number.isFinite(dist) ? ` · a ${Math.abs(dist).toFixed(2)}%` : ''}` : a.expired ? 'Venció ' + new Date(a.exp).toLocaleString() : `Se disparó ${new Date(a.firedAt).toLocaleString()} a ${fmt(a.firedPrice)}`}${a.on && a.repeat === 'every' && a.firedAt ? ` · última: ${new Date(a.firedAt).toLocaleString()}` : ''} · ${alCondTxt(a)}${a.repeat === 'every' ? ' · todo el tiempo' : ''}${a.exp && a.on ? ' · vence ' + new Date(a.exp).toLocaleDateString() : ''}${alNotTxt(a) ? ' · ' + alNotTxt(a) : ''}${a.note ? ' · ' + esc(a.note) : ''}</small></div><div class="alert-btns"><button class="small-button" data-al-ed="${a.id}" aria-label="Editar">Editar</button>${a.on ? '' : `<button class="small-button" data-al-re="${a.id}">Reactivar</button>`}<button class="small-button" data-al-del="${a.id}" aria-label="Eliminar">✕</button></div></div>`; };
  el.innerHTML = (act.length ? `<div class="section-label">ACTIVAS (${act.length})</div>` + act.map(row).join('') : `<div class="soon"><div class="soon-ic">${I('bell', 28)}</div><b>Sin alertas activas</b><small>Crea una abajo, o en el gráfico con clic derecho (en el celular, mantén presionado) → «Añadir alerta». Te avisamos cuando el precio llegue.</small></div>`) + (done.length ? `<div class="section-label">DISPARADAS</div>` + done.map(row).join('') : '');
  const sel = $('#alSym'); if (sel && !sel.dataset.ready) { sel.dataset.ready = 1; sel.innerHTML = state.symbols.map(s => `<option value="${s}">${esc(pairLbl(s))}</option>`).join(''); }
  if (sel) { const s = state.symbols; if ([...sel.options].map(o => o.value).join() !== s.join()) { const v = sel.value; sel.innerHTML = s.map(x => `<option value="${x}">${esc(pairLbl(x))}</option>`).join(''); if (s.includes(v)) sel.value = v; } }
}
$('#alInd').onclick = openIndAlertDialog;
/* Diálogo «Crear alerta» (como en TradingView): activo, condición (precio o indicador), tipo de cruce, valor, activación, vencimiento, mensaje y dónde avisar */
const AL_EXP = [['0', 'Sin vencimiento'], ['1', '24 horas'], ['7', '7 días'], ['30', '30 días'], ['c', 'Elegir fecha…']];
const alCondTxt = a => a.cond === 'up' ? 'Cruce ascendente' : a.cond === 'down' ? 'Cruce descendente' : 'Cruce';
const alNotTxt = a => a.notify === 'discord' ? 'Discord' : a.notify === 'both' ? 'App y Discord' : a.notify === 'app' ? 'App' : '';
async function openAlertDialog(o) {
  o = o || {}; const ed = o.edit || null, sym0 = ed ? ed.symbol : (o.symbol || state.symbol);
  if (!ed && state.alerts.length >= 50) { toast('Máximo 50 alertas'); return; }
  const el = document.createElement('div'); el.className = 'cfg-overlay';
  const syms = state.symbols.includes(sym0) ? state.symbols : [sym0].concat(state.symbols), loc = ms => { const d = new Date(ms - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
  const hasExp = ed && ed.exp, v = {cond: ed ? (ed.cond || 'cross') : 'cross', price: ed ? ed.price : (o.price || ''), rep: ed ? ed.repeat || 'once' : 'once', note: ed ? ed.note : '', not: ed ? (ed.notify || 'both') : 'app'};
  el.innerHTML = `<div class="cfg-dlg al-dlg" role="dialog" aria-modal="true" aria-label="Crear alerta"><div class="cfg-head"><strong>${ed ? 'Editar alerta' : 'Crear alerta'} sobre</strong><select id="adSym" class="al-sym" ${ed ? 'disabled' : ''}>${syms.map(x => `<option value="${x}" ${x === sym0 ? 'selected' : ''}>${esc(pairLbl(x))}</option>`).join('')}</select><span class="cfg-sp"></span><button class="cfg-x" aria-label="Cerrar">✕</button></div>
    <div class="cfg-body"><div class="cfg-sec">
      <div class="al-r"><span>Condición</span><div class="al-c"><select id="adKind" ${ed ? 'disabled' : ''}><option value="price">Precio</option><option value="ind">Indicador…</option></select>
        <select id="adCond"><option value="cross">Cruce</option><option value="up">Cruce ascendente</option><option value="down">Cruce descendente</option></select>
        <input id="adPrice" inputmode="decimal" placeholder="Valor" aria-label="Valor"><small id="adNow" class="al-hint"></small></div></div>
      <div class="al-r"><span>Activación</span><select id="adRep"><option value="once">Solo una vez</option><option value="every">Todo el tiempo</option></select></div>
      <div class="al-r"><span>Vencimiento</span><div class="al-c"><select id="adExp">${AL_EXP.map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select><input id="adDate" type="datetime-local" hidden></div></div>
      <div class="al-r"><span>Mensaje</span><input id="adNote" maxlength="140" placeholder="Opcional · por defecto: el aviso del cruce"></div>
      <div class="al-r"><span>Notificaciones</span><select id="adNot"><option value="app">Solo en la app</option><option value="discord">Solo en Discord</option><option value="both">App y Discord</option></select></div>
      <p class="cfg-note">Te avisa aunque la app esté cerrada (con «Activar notificaciones» encendido). «Todo el tiempo» vuelve a avisar cada vez que el precio cruce otra vez el nivel. No ejecuta órdenes.</p>
    </div></div>
    <div class="cfg-foot"><span class="cfg-sp"></span><button class="cfg-btn" data-act="cancel">Cancelar</button><button class="cfg-btn cfg-ok" data-act="ok">${ed ? 'Guardar' : 'Crear'}</button></div></div>`;
  document.body.appendChild(el);
  const $e = q => el.querySelector(q), close = () => { el.remove(); document.removeEventListener('keydown', onKey, true); }, onKey = ev => { if (ev.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey, true);
  $e('#adCond').value = v.cond; $e('#adPrice').value = v.price === '' ? '' : String(v.price); $e('#adRep').value = v.rep; $e('#adNote').value = v.note; $e('#adNot').value = v.not;
  if (hasExp) { $e('#adExp').value = 'c'; $e('#adDate').value = loc(ed.exp); $e('#adDate').hidden = false; }
  $e('#adExp').onchange = () => { const c = $e('#adExp').value === 'c'; $e('#adDate').hidden = !c; if (c && !$e('#adDate').value) $e('#adDate').value = loc(Date.now() + 30 * 864e5); };
  const showNow = () => { const p = curPrice($e('#adSym').value); $e('#adNow').textContent = Number.isFinite(p) ? 'Precio actual: ' + fmt(p) : ''; };
  $e('#adSym').onchange = showNow; showNow(); if (!Number.isFinite(curPrice(sym0))) getJSON(`${API}/ticker/price?symbol=${sym0}`).then(r => { if (+r.price > 0) { alertPrice[sym0] = +r.price; showNow(); } }).catch(() => {});
  $e('#adKind').onchange = () => { if ($e('#adKind').value === 'ind') { close(); openIndAlertDialog(); } };
  setTimeout(() => { const f = $e('#adPrice'); f.focus(); f.select(); }, 60);
  el.addEventListener('click', async e => {
    if (e.target === el || e.target.closest('.cfg-x') || e.target.closest('[data-act=cancel]')) return close();
    if (!e.target.closest('[data-act=ok]')) return;
    const sym = $e('#adSym').value, price = parseFloat(String($e('#adPrice').value).replace(',', '.')), cond = $e('#adCond').value, rep = $e('#adRep').value, nt = $e('#adNot').value, note = $e('#adNote').value.trim().slice(0, 140);
    if (!sym || !(price > 0)) { toast('Escribe un valor válido'); return; }
    let exp = 0; const xk = $e('#adExp').value;
    if (xk === 'c') { exp = Date.parse($e('#adDate').value); if (!(exp > Date.now())) { toast('El vencimiento debe ser una fecha futura'); return; } } else if (xk !== '0') exp = Date.now() + (+xk) * 864e5;
    let p = curPrice(sym); if (!Number.isFinite(p)) { try { p = +(await getJSON(`${API}/ticker/price?symbol=${sym}`)).price; } catch {} }
    if (!Number.isFinite(p)) { toast('No pude leer el precio actual; revisa tu conexión'); return; }
    if (price === p) { toast('El precio ya está en ese nivel'); return; }
    if (cond === 'up' && price < p) { toast(`Cruce ascendente: el valor debe estar por encima de ${fmt(p)}`); return; }
    if (cond === 'down' && price > p) { toast(`Cruce descendente: el valor debe estar por debajo de ${fmt(p)}`); return; }
    const dir = price > p ? 'up' : 'down', f = {price, dir, note, repeat: rep, notify: nt, exp: exp || 0}; if (cond === 'cross') delete f.cond; else f.cond = cond;
    if (nt !== 'app' && !alDiscordReady()) toast('Aún no conectas Discord (barra derecha): el aviso llegará solo a la app');
    if (!(ed && (state.alerts.find(x => x.id === ed.id) || {}).on) && !alRoom()) return; // editar una que ya está activa no cuenta como nueva
    if (ed) { const a = state.alerts.find(x => x.id === ed.id); if (!a) return close(); for (const k of ['cond', 'wait', 'expired']) delete a[k]; Object.assign(a, f, {on: true, firedAt: 0, firedPrice: null}); if (!f.cond) delete a.cond; if (rep !== 'every') delete a.repeat; }
    else { const a = {id: 'al' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), symbol: sym, on: true, created: Date.now(), firedAt: 0, firedPrice: null, ...f}; if (rep !== 'every') delete a.repeat; state.alerts.unshift(a); }
    alertPrice[sym] = p; save(); renderAlerts(); scheduleRender(); close(); toast(ed ? 'Alerta actualizada' : 'Alerta creada');
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch {}
  });
}
$('#alAdd').onclick = () => openAlertDialog({symbol: state.symbol});
$('#alertsView').addEventListener('click', e => {
  const d = e.target.closest('[data-al-del]'), r = e.target.closest('[data-al-re]'), ed = e.target.closest('[data-al-ed]');
  if (ed) { const a = state.alerts.find(x => x.id === ed.dataset.alEd); if (a && a.kind !== 'ind') openAlertDialog({edit: a}); else if (a) toast('Para cambiar una alerta con indicador, créala de nuevo'); return; }
  if (d) { // borrar pide confirmación (se puede apagar en Ajustes › Confirmar antes de borrar)
    const id = d.dataset.alDel, a = state.alerts.find(x => x.id === id); if (!a) return;
    const what = a.kind === 'ind' ? `${base(a.symbol)} · ${a.label || 'indicador'}` : `${base(a.symbol)} ${a.dir === 'up' ? '≥' : '≤'} ${fmt(a.price)}`;
    vxAsk({title: '¿Borrar esta alerta?', text: what + (a.note ? ' · ' + a.note : ''), ok: 'Borrar', danger: true}).then(yes => { if (!yes) return; state.alerts = state.alerts.filter(x => x.id !== id); save(); renderAlerts(); scheduleRender(); toast('Alerta borrada'); });
  }
  if (r && !alRoom()) return;
  if (r) { const a = state.alerts.find(x => x.id === r.dataset.alRe), p = curPrice(a?.symbol); if (a && a.kind === 'ind') { a.on = true; a.firedAt = 0; a.firedInfo = ''; lastClosedBar(a.symbol, a.interval).then(t => { if (t != null) a.lastBar = t; save(); renderAlerts(); }); } else if (a) { if (!a.cond) a.dir = Number.isFinite(p) ? (a.price > p ? 'up' : 'down') : a.dir; a.on = true; a.firedAt = 0; a.firedPrice = null; a.wait = false; if (a.expired) { a.expired = false; a.exp = 0; } save(); renderAlerts(); checkAlertsPoll(); } }
});

/* ───────── Avisos de movimientos bruscos ─────────
   Cada 15 s se lee el precio de tu seguimiento y se compara con los últimos 5 minutos y la última hora.
   Si sube o cae más de ±X % en 5 min (o ±2.5·X % en 1 h) llega un aviso con sonido, vibración y notificación del sistema (si diste permiso). Máximo uno cada 15 min por moneda y sentido.
   Solo avisa, no opera. Se calcula con precios reales de Binance Spot; sin datos no se inventa nada. */
const MOVE_WIN = [[300000, '5 min', 1], [3600000, '1 h', 2.5]], MOVE_COOL = 900000, MOVE_LOG_KEY = 'cct_move_log_v1';
const moveBuf = {}, moveLast = {}; let moveLog = (() => { try { const a = JSON.parse(lsGet(MOVE_LOG_KEY) || '[]'); return Array.isArray(a) ? a.slice(0, 30) : []; } catch { return []; } })();
const MOVE_TOP = ['BTC', 'ETH', 'BNB', 'XRP', 'SOL']; // los avisos de movimientos bruscos son solo del top 5 por capitalización (sin stablecoins); el Screener sigue revisando todas
function moveCheck(sym, price, now) {
  const b = moveBuf[sym] || (moveBuf[sym] = []); b.push([now, price]);
  while (b.length && now - b[0][0] > 3720000) b.shift();
  const M = state.moveAlerts || {}; if (!M.on || !MOVE_TOP.includes(baseOnly(sym))) return;
  for (const [W, lbl, mult] of MOVE_WIN) {
    const start = b.find(x => x[0] >= now - W); if (!start || now - start[0] < W * 0.6) continue; // todavía no hay historia suficiente
    const ch = (price / start[1] - 1) * 100, thr = M.pct * mult; if (!Number.isFinite(ch) || Math.abs(ch) < thr) continue;
    const dir = ch > 0 ? 'up' : 'down', k = sym + '|' + dir; if (now - (moveLast[k] || 0) < MOVE_COOL) continue;
    moveLast[k] = now; fireMove(sym, dir, ch, lbl, price); break;
  }
}
function fireMove(sym, dir, ch, lbl, price) {
  const msg = `${base(sym)} ${dir === 'up' ? 'sube' : 'cae'} ${Math.abs(ch).toFixed(1)}% en ${lbl} · ${fmt(price)}`;
  moveLog.unshift({t: Date.now(), s: sym, d: dir, c: +ch.toFixed(2), w: lbl, p: price}); moveLog = moveLog.slice(0, 30); try { localStorage.setItem(MOVE_LOG_KEY, JSON.stringify(moveLog)); } catch {}
  appAlert('Movimiento brusco: ' + msg, 'VORTEX · Movimiento brusco', msg, 'mv-' + sym + '-' + dir, {short: msg});
  dcSend('move', {symbol: base(sym), dir, pct: ch, win: lbl, price, text: msg}); extSend('move', 'Movimiento brusco', msg);
  renderMoveAlerts();
}
async function movePoll() {
  if (PANE || !(state.moveAlerts || {}).on) return;
  const syms = [...new Set([...state.symbols, state.symbol])].filter(k => srcOf(k) === 'binance' && /^[A-Z0-9]{5,20}$/.test(k)).slice(0, 60); if (!syms.length) return;
  try {
    const data = await getJSON(`${API}/ticker/price?symbols=${encodeURIComponent(JSON.stringify(syms))}`), now = Date.now();
    for (const t of data) { const p = +t.price; if (Number.isFinite(p) && p > 0) moveCheck(t.symbol, p, now); }
  } catch {}
}
const MOVE_LEVELS = [[1, 'Muy sensible · ±1 % en 5 min'], [2, 'Normal · ±2 % en 5 min'], [4, 'Solo grandes · ±4 % en 5 min'], [8, 'Solo extremos · ±8 % en 5 min']];
function renderMoveAlerts() { // pestaña Historial: los últimos movimientos bruscos (el interruptor y la sensibilidad están en Avisos › Qué te avisamos)
  const box = $('#moveBox'); if (!box) return;
  const sv = p => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="vertical-align:-3px">${p}</svg>`; // (SV aún no existe cuando esto corre por primera vez)
  const ic = d => d === 'up' ? sv('<path d="M5 15l5-5 3 3 6-7"/><path d="M15 6h4v4"/>') : sv('<path d="M5 9l5 5 3-3 6 7"/><path d="M15 18h4v-4"/>');
  box.innerHTML = `<div class="section-label">MOVIMIENTOS BRUSCOS</div>` + (moveLog.length ? moveLog.slice(0, 12).map(x => `<div class="setting-row move-row ${x.d}"><div><b>${ic(x.d)} ${esc(base(x.s))} ${x.c > 0 ? '+' : ''}${x.c}% en ${esc(x.w)}</b><small>${new Date(x.t).toLocaleString()} · ${fmt(x.p)}</small></div></div>`).join('')
    : `<p class="small-note">${(state.moveAlerts || {}).on ? 'Todavía no hay movimientos bruscos en el top 5.' : 'Los avisos de movimientos bruscos están apagados (Avisos › Qué te avisamos).'}</p>`);
}
renderMoveAlerts();
/* Señales del Screener al celular: las calcula el servidor al empezar cada hora (1h) y cada 4 h, aunque la app esté cerrada */
let scrSrv = null;
async function scrStatus() { try { const r = await fetch('https://vortex-push.soobroon.workers.dev/scr/state'); if (r.ok) { scrSrv = await r.json(); renderScrPush(); } } catch {} }
function renderScrPush() { // pestaña Historial: último análisis del Screener (el interruptor está en Avisos › Qué te avisamos)
  const box = $('#scrPushBox'); if (!box) return; const S = state.scrPush || {};
  const last = tf => { const l = scrSrv && scrSrv.last && scrSrv.last[tf]; return l ? `Último análisis ${new Date(l.at).toLocaleString([], {hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short'})}: ${l.n} con señal de ${l.of}` : 'Se analiza al empezar cada ' + (tf === '1h' ? 'hora' : '4 horas'); };
  box.innerHTML = `<div class="section-label">SEÑALES DEL SCREENER</div>`
    + (S.on ? [['1h', 'Temporalidad 1 hora', S.h1 !== false], ['4h', 'Temporalidad 4 horas', S.h4 !== false]].map(([tf, t, on]) => `<div class="setting-row"><div><b>${t}${on ? '' : ' · apagada'}</b><small>${esc(last(tf))}</small></div></div>`).join('')
      : `<p class="small-note">Las señales del Screener están apagadas (Avisos › Qué te avisamos).</p>`);
}
renderScrPush();

/* ───────── Alertas con indicadores ─────────
   Se evalúan sobre la ÚLTIMA VELA CERRADA (sin repintado) del símbolo y temporalidad elegidos, aunque no estén en el gráfico.
   Fuentes: indicadores comunes, Nova Nexus (señales) y cualquier script Pine (alertcondition, alert(), formas y cruces de líneas). */
const STD_CONDS = [
  ['ema_x_up', 'EMA 20 cruza al alza la EMA 50'], ['ema_x_dn', 'EMA 20 cruza a la baja la EMA 50'],
  ['px_ema20_up', 'Precio cruza al alza la EMA 20'], ['px_ema20_dn', 'Precio cruza a la baja la EMA 20'],
  ['px_sma200_up', 'Precio cruza al alza la SMA 200'], ['px_sma200_dn', 'Precio cruza a la baja la SMA 200'],
  ['rsi_up', 'RSI cruza al alza el nivel'], ['rsi_dn', 'RSI cruza a la baja el nivel'],
  ['macd_up', 'MACD cruza al alza su señal'], ['macd_dn', 'MACD cruza a la baja su señal'],
  ['bb_up', 'Cierre rompe por encima la banda superior de Bollinger'], ['bb_dn', 'Cierre rompe por debajo la banda inferior de Bollinger'],
  ['st_up', 'Supertrend cambia a alcista'], ['st_dn', 'Supertrend cambia a bajista']
];
const crossUp = (a, b, k) => k > 0 && a[k] != null && b[k] != null && a[k - 1] != null && b[k - 1] != null && a[k - 1] <= b[k - 1] && a[k] > b[k];
const crossDn = (a, b, k) => k > 0 && a[k] != null && b[k] != null && a[k - 1] != null && b[k - 1] != null && a[k - 1] >= b[k - 1] && a[k] < b[k];
const stdHit = (cs, k, spec) => CCTAlertEval.stdHit(cs, k, spec); // alert-eval.js: la misma lógica corre en el servidor con la app cerrada
function novaOpts() {
  const I = state.indicators, NP = novaP;
  return {smc: !!(I.nnSmc || I.nnOb), emaLen: NP('emaLen'), emaMult: NP('emaMult'), minScore: NP('minScore'), cooldown: NP('cooldown'), cdBoth: NP('cdBoth'), slMult: NP('slMult'), tp1Mult: NP('tp1'), tp2Mult: NP('tp2'), tp3Mult: NP('tp3'), tpBars: NP('tpBars'), smcOpts: {mslen: NP('smcLen'), window: NP('smcWindow'), swingLimit: NP('smcSwing'), sweep: NP('smcSweep'), oblast: NP('obLast'), obmiti: NP('obMiti')}};
}
const pineHit = (res, spec, cs, k) => CCTAlertEval.pineHit(res, spec, cs, k); // → {hit, msg}
function indSummary(a) { // texto legible de una alerta de indicador
  return a.label || 'Indicador';
}
const alGroups = new Map(); let alBusy = false;
function closedIdx(cs, lastClosedT) { for (let i = cs.length - 1; i >= 0; i--) if (cs[i].t === lastClosedT) return i; return -1; }
function fireInd(a, info) {
  a.firedAt = Date.now(); a.firedInfo = info; if (a.repeat === 'once') a.on = false;
  const msg = `${base(a.symbol)} ${a.interval} · ${a.label}${info ? ' · ' + info : ''}${a.note ? ' · ' + a.note : ''}`;
  const n = alNotify(a); if (PR.n.ind === false) { n.app = false; n.dc = false; } // igual que en precio: apagado = no avisa en ningún lado
  if (n.app) appAlert(msg, 'VORTEX · Alerta', msg, 'in-' + a.id);
  if (PR.n.ind !== false) extSend('ind', 'Alerta con indicador', msg);
  if (n.dc && window.CCTDiscord) CCTDiscord.alert('ind', {symbol: base(a.symbol), interval: a.interval, label: a.label, info, note: a.note, text: msg});
}
async function lastClosedBar(sym, itv) {
  if (sym.includes('@')) { const cs = await CCTMarkets.klinesAny(sym, itv, 3); return cs.length ? cs[cs.length - 1].t : null; } // cualquier exchange (markets.js)
  const raw = await getJSON(`${API}/klines?symbol=${sym}&interval=${itv}&limit=2`), now = Date.now(), cl = raw.filter(d => d[6] < now);
  return cl.length ? cl[cl.length - 1][0] : null;
}
async function indAlertTick(force) {
  if (alBusy) return; const act = state.alerts.filter(a => a.kind === 'ind' && a.on); if (!act.length) return;
  alBusy = true; let changed = false;
  try {
    const groups = new Map(); for (const a of act) { const key = a.symbol + '|' + a.interval; (groups.get(key) || groups.set(key, []).get(key)).push(a); }
    for (const [key, list] of groups) {
      const [sym, itv] = key.split('|'), g = alGroups.get(key) || {next: 0, at: 0}, now = Date.now();
      if (!force && now < g.next && now - g.at < 300000) continue;
      let lc; try { lc = await lastClosedBar(sym, itv); } catch { continue; }
      if (lc === null) continue;
      g.at = now; g.next = lc + 2 * IV_MS[itv] + 2000; alGroups.set(key, g);
      const due = list.filter(a => a.lastBar < lc); if (!due.length) continue;
      const cs = sym.includes('@') ? await CCTMarkets.klinesAny(sym, itv, 1000).catch(() => []) : await pineSecCandles(sym, itv), k = closedIdx(cs, lc); if (k < 1) continue; // velas del exchange de la moneda
      const runs = new Map(); let nova = null;
      for (const a of due) {
        const from = Math.max(1, k - 4), bars = []; for (let i = from; i <= k; i++) if (cs[i].t > a.lastBar) bars.push(i);
        let hitInfo = null;
        try {
          if (a.src === 'std') { for (const i of bars) if (stdHit(cs, i, a.spec)) hitInfo = fmt(cs[i].c); }
          else if (a.src === 'nova') {
            if (!nova) nova = NovaNexus.compute(cs, novaOpts());
            for (const i of bars) { const sg = nova.bySignal[i]; if (sg && (a.spec.side === 'any' || sg.side === a.spec.side) && sg.score >= (a.spec.minScore || 0)) hitInfo = `${sg.side === 'buy' ? 'COMPRA' : 'VENTA'} ★${sg.score} @ ${fmt(sg.price)}`; }
          } else if (a.src === 'pine') {
            const s = scripts.find(x => x.id === a.sid), p = state.pine.find(x => x.sid === a.sid);
            if (s) {
              if (s.lazy && !s.code) await ossLoad(s);
              if (!runs.has(a.sid)) runs.set(a.sid, await pineRunFull(s.code, {inputs: (p && p.inputs) || {}, interval: itv, symbol: sym, name: s.name, cs, timeLimitMs: 12000}));
              const res = runs.get(a.sid);
              if (res && res.ok) for (const i of bars) { const r = pineHit(res, a.spec, cs, i); if (r.hit) hitInfo = r.msg || ''; }
            }
          }
        } catch (e) { console.warn('alerta', e); }
        a.lastBar = lc; changed = true;
        if (hitInfo !== null) fireInd(a, hitInfo);
      }
    }
  } finally { alBusy = false; }
  if (changed) { save(); renderAlerts(); }
}
window.CCTAlerts = {stdHit, pineHit, STD_CONDS}; // expuesto para pruebas
window.CCTPushBridge = {state: () => state, prefs: () => PR, save: () => save(), setSound: on => setPref('sound', on ? 'on' : 'off'), renderPrefs: () => renderPrefs(), renderAlerts: () => renderAlerts(), scheduleRender: () => scheduleRender(), toast: m => toast(m), uid: () => (fbUser && fbUser.uid) || '',
  indAlerts: () => state.alerts.filter(a => a.kind === 'ind').map(a => Object.assign({id: a.id, symbol: a.symbol, interval: a.interval, src: a.src, sid: a.sid, spec: a.spec, label: a.label, note: a.note, notify: a.notify, repeat: a.repeat, on: a.on, lastBar: a.lastBar || 0, firedAt: a.firedAt || 0, firedInfo: a.firedInfo || ''},
    a.src === 'pine' ? {inputs: (state.pine.find(p => p.sid === a.sid) || {}).inputs || {}} : {}, a.src === 'nova' ? {nopt: novaOpts()} : {})).concat(smartJobs()), // el servidor las revisa con la app cerrada (scripts/ind-alerts.js); las cajas inteligentes también
  applyInd: back => { let ch = false; smartBack((back || []).filter(s => /^sm/.test(s.id) && s.spec)); for (const s of back || []) { const a = state.alerts.find(x => x.id === s.id && x.kind === 'ind'); if (!a || !(s.firedAt > (a.firedAt || 0))) continue; a.on = s.on; a.firedAt = s.firedAt; a.firedInfo = s.firedInfo || ''; a.lastBar = Math.max(a.lastBar || 0, s.lastBar || 0); ch = true; } if (ch) { save(); renderAlerts(); } }}; // para push.js (avisos con la app cerrada)
/* Seguimiento de tus trades abiertos (trade-watch.js): avisos de cómo va cada posición real de tu exchange y resaltado en Mi seguimiento */
if (window.CCTTradeWatch && CCTTradeWatch.host) CCTTradeWatch.host({
  prefs: () => PR, fmt: v => fmt(v),
  levels: b => { // tus líneas y rayos horizontales de esa moneda (en cualquier exchange) = niveles importantes
    const out = []; for (const [k, arr] of Object.entries(state.drawings || {})) { if (CCTTradeWatch.stripBase(baseOnly(k.split('~')[0])) !== b || !Array.isArray(arr)) continue; for (const d of arr) if (d && (d.type === 'horizontal' || d.type === 'hray') && d.a && +d.a.p > 0) out.push(+d.a.p); }
    return out;
  },
  async prices(keys) {
    const out = {}, bin = keys.filter(k => !k.includes('@')), oth = keys.filter(k => k.includes('@'));
    if (bin.length) try { for (const t of await getJSON(`${API}/ticker/price?symbols=${encodeURIComponent(JSON.stringify(bin))}`)) out[t.symbol] = +t.price; } catch {}
    if (oth.length && window.CCTMarkets) try { const t = await CCTMarkets.tickers(oth); for (const k of oth) if (t[k]) out[k] = +t[k].lastPrice; } catch {}
    return out;
  },
  notify(title, body, tag, kind) {
    extSend('trade', String(title).replace(/^VORTEX · /, ''), body);
    appAlert(body, title, body, tag, {vib: kind === 'liqN' || kind === 'liq' || kind === 'sl' ? [120, 60, 120, 60, 120] : [200, 100, 200], noSys: !!(window.VortexPush && VortexPush.on)}); // con los avisos de app cerrada encendidos la notificación del sistema la manda el servidor (misma etiqueta, sin duplicados)
  }
});
if (window.CCTTradeWatch && CCTTradeWatch.onChange) CCTTradeWatch.onChange(() => renderWatch());
setInterval(() => indAlertTick(), 15000); // también con la app minimizada: así el aviso sale a su hora y no todos juntos al volver
setTimeout(indAlertTick, 4000);

/* Diálogo "Alerta con indicador" */
function openIndAlertDialog() {
  const pines = state.pine.filter(p => scripts.some(s => s.id === p.sid));
  const el = document.createElement('div'); el.className = 'cfg-overlay';
  const inds = [['std', 'Indicadores comunes (EMA, RSI, MACD…)'], ['nova', 'Nova Nexus (señales)']].concat(pines.map(p => ['pine:' + p.sid, 'Script: ' + pineName(p.sid)]));
  el.innerHTML = `<div class="cfg-dlg" role="dialog" aria-modal="true" aria-label="Alerta con indicador"><div class="cfg-head"><strong>Alerta con indicador</strong><button class="cfg-x" aria-label="Cerrar">✕</button></div>
    <div class="cfg-body"><div class="cfg-sec">
      <label class="al-f">Indicador<select id="aiSrc">${inds.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join('')}</select></label>
      <label class="al-f">Condición<select id="aiCond"></select></label>
      <div id="aiExtra"></div>
      <label class="al-f">Activo<select id="aiSym">${state.symbols.map(s => `<option value="${s}" ${s === state.symbol ? 'selected' : ''}>${esc(pairLbl(s))}</option>`).join('')}</select></label>
      <label class="al-f">Temporalidad<select id="aiTf">${INTERVALS.map(t => `<option ${t === state.interval ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <label class="al-f">Frecuencia<select id="aiRep"><option value="once">Solo una vez</option><option value="every">Cada vez que ocurra (al cerrar la vela)</option></select></label>
      <label class="al-f">Notificaciones<select id="aiNot"><option value="app">Solo en la app</option><option value="discord">Solo en Discord</option><option value="both">App y Discord</option></select></label>
      <label class="al-f">Mensaje (opcional)<input id="aiNote" maxlength="140"></label>
      <p class="cfg-note" id="aiHint">Se evalúa al cierre de cada vela, así evita falsas señales por repintado.</p>
    </div></div>
    <div class="cfg-foot"><span class="cfg-sp"></span><button class="cfg-btn" data-act="cancel">Cancelar</button><button class="cfg-btn cfg-ok" data-act="ok">Crear alerta</button></div></div>`;
  document.body.appendChild(el);
  const $e = s => el.querySelector(s), close = () => el.remove();
  let opts = []; // [{v, label, spec}]
  const fillCond = () => {
    const src = $e('#aiSrc').value, extra = $e('#aiExtra'); extra.innerHTML = ''; opts = [];
    if (src === 'std') opts = STD_CONDS.map(([k, l]) => ({label: l, spec: {k}}));
    else if (src === 'nova') opts = [{label: 'Señal de COMPRA', spec: {side: 'buy'}}, {label: 'Señal de VENTA', spec: {side: 'sell'}}, {label: 'Cualquier señal', spec: {side: 'any'}}];
    else {
      const sid = src.slice(5), r = pineRes[sid];
      if (!r || !r.ok) { $e('#aiCond').innerHTML = '<option value="">(abre el gráfico para que el script se calcule)</option>'; $e('#aiHint').textContent = 'El script aún no se ha calculado o tiene errores. Actívalo en el gráfico e inténtalo de nuevo.'; return; }
      (r.alerts || []).forEach((x, i) => opts.push({label: (x.kind === 'cond' ? 'alertcondition: ' : 'alert(): ') + x.title + (x.message && x.kind === 'cond' ? ` — ${x.message.slice(0, 40)}` : ''), spec: {t: 'ac', kind: x.kind, title: x.title, i}}));
      r.shapes.forEach((x, i) => { if (x.pts.length || true) opts.push({label: 'Señal/forma: ' + (x.title || 'sin título'), spec: {t: 'sh', kind: x.kind, title: x.title || '', i}}); });
      opts.push({label: 'Cruce de líneas del indicador…', spec: {t: 'x'}, cross: true});
      $e('#aiHint').textContent = `Condiciones leídas de este script: ${(r.alerts || []).length} alertcondition/alert(), ${r.shapes.length} forma(s) y cruces entre sus ${r.plots.length} línea(s).`;
    }
    $e('#aiCond').innerHTML = opts.map((o, i) => `<option value="${i}">${esc(o.label)}</option>`).join('');
    condChange();
  };
  const condChange = () => {
    const o = opts[+$e('#aiCond').value], extra = $e('#aiExtra'); extra.innerHTML = '';
    if (!o) return;
    if (o.spec.k === 'rsi_up' || o.spec.k === 'rsi_dn') extra.innerHTML = `<label class="al-f">Nivel RSI<input id="aiLvl" inputmode="decimal" value="${o.spec.k === 'rsi_up' ? 70 : 30}"></label>`;
    if (o.spec.side) extra.innerHTML = `<label class="al-f">Puntuación mínima (★)<select id="aiScore">${[0, 2, 3, 4, 5].map(n => `<option value="${n}">${n ? '≥ ' + n : 'Cualquiera'}</option>`).join('')}</select></label>`;
    if (o.cross) {
      const r = pineRes[$e('#aiSrc').value.slice(5)], pl = r.plots.map(p => `<option value="p:${p.id}">${esc(p.title || 'Línea ' + p.id)}</option>`).join('');
      extra.innerHTML = `<label class="al-f">Línea A<select id="aiA">${pl}<option value="price">Precio (cierre)</option></select></label><label class="al-f">Cruza<select id="aiDir"><option value="up">al alza</option><option value="dn">a la baja</option></select></label><label class="al-f">Línea B<select id="aiB"><option value="price">Precio (cierre)</option>${pl}<option value="n">Nivel fijo…</option></select></label><label class="al-f" id="aiNWrap" style="display:none">Nivel<input id="aiN" inputmode="decimal" placeholder="Ej. 50"></label>`;
      const ab = $e('#aiB'); if (r.plots.length > 1) ab.value = 'p:' + r.plots[1].id; ab.onchange = () => { $e('#aiNWrap').style.display = ab.value === 'n' ? '' : 'none'; };
    }
  };
  $e('#aiSrc').onchange = fillCond; $e('#aiCond').onchange = condChange; fillCond();
  const ser = v => v === 'price' ? {price: 1} : v.startsWith('p:') ? {p: +v.slice(2)} : {n: parseFloat(String($e('#aiN').value).replace(',', '.'))};
  el.addEventListener('click', async e => {
    if (e.target === el || e.target.closest('.cfg-x') || e.target.closest('[data-act=cancel]')) return close();
    if (!e.target.closest('[data-act=ok]')) return;
    const src = $e('#aiSrc').value, o = opts[+$e('#aiCond').value]; if (!o) { toast('Elige una condición'); return; }
    const spec = JSON.parse(JSON.stringify(o.spec)); let label = o.label, kind = src.startsWith('pine:') ? 'pine' : src;
    if (spec.k === 'rsi_up' || spec.k === 'rsi_dn') { const L = parseFloat(String($e('#aiLvl').value).replace(',', '.')); if (!Number.isFinite(L)) { toast('Nivel de RSI inválido'); return; } spec.lvl = L; label += ' ' + L; }
    if (spec.side) { spec.minScore = +$e('#aiScore').value; label += spec.minScore ? ` (★≥${spec.minScore})` : ''; label = 'Nova Nexus · ' + label; }
    if (o.cross) {
      spec.a = ser($e('#aiA').value); spec.b = ser($e('#aiB').value); spec.dir = $e('#aiDir').value;
      if (spec.b.n !== undefined && !Number.isFinite(spec.b.n)) { toast('Escribe el nivel fijo'); return; }
      const nm = s => s.price ? 'Precio' : s.n !== undefined ? String(s.n) : ((pineRes[src.slice(5)].plots.find(p => p.id === s.p) || {}).title || 'Línea');
      label = `${nm(spec.a)} cruza ${spec.dir === 'up' ? 'al alza' : 'a la baja'} ${nm(spec.b)}`;
    }
    if (kind === 'pine') label = pineName(src.slice(5)) + ' · ' + label.replace(/^(alertcondition|alert\(\)|Señal\/forma): /, '').replace(/ — .*$/, '');
    if (kind === 'std') label = 'Indicador · ' + label;
    const sym = $e('#aiSym').value, itv = $e('#aiTf').value; if ($e('#aiNot').value !== 'app' && !alDiscordReady()) toast('Aún no conectas Discord (barra derecha): el aviso llegará solo a la app');
    if (state.alerts.length >= 50) { toast('Máximo 50 alertas'); return; }
    if (!alRoom()) return;
    let lc; try { lc = await lastClosedBar(sym, itv); } catch {}
    if (lc == null) { toast('No pude leer las velas; revisa tu conexión'); return; }
    state.alerts.unshift({id: 'al' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), kind: 'ind', src: kind, sid: kind === 'pine' ? src.slice(5) : '', spec, label, symbol: sym, interval: itv, repeat: $e('#aiRep').value, notify: $e('#aiNot').value, on: true, note: $e('#aiNote').value.trim().slice(0, 140), created: Date.now(), firedAt: 0, lastBar: lc, firedInfo: ''});
    alGroups.delete(sym + '|' + itv); save(); renderAlerts(); close(); toast('Alerta con indicador creada');
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch {}
  });
}

/* ───────── Velas y datos en vivo ───────── */
function setFeedback(t) { $('#chartFeedback').textContent = t; }
function defaultVisible() { const w = $('#chartArea').clientWidth || 360; return clamp(Math.round((w - 70) / (isDesktop() ? 7 : 5.5)), 40, 260); }
function renderFrames() {
  $('#timeframes').innerHTML = INTERVALS.map(t => `<button class="${t === state.interval ? 'active' : ''}" data-tf="${t}">${t}</button>`).join('');
  const tfb = $('#tfBtn'); if (tfb) tfb.textContent = state.interval + ' ▾';
}
/* Móvil/tablet: la temporalidad y las opciones secundarias van en menús desplegables para dejar más sitio al gráfico (en escritorio siguen en la barra) */
(() => {
  const view = $('#chartView'), tb = view.querySelector('.chart-toolbar'), tf = $('#tfBtn'), more = $('#moreBtn');
  const close = () => { view.classList.remove('tf-open', 'more-open'); tf.setAttribute('aria-expanded', 'false'); more.setAttribute('aria-expanded', 'false'); };
  const toggle = (cls, btn, panel) => {
    const was = view.classList.contains(cls); close(); if (was) return;
    // la píldora del celular está abajo: los menús se abren hacia arriba
    const r = tb.getBoundingClientRect(), vr = view.getBoundingClientRect();
    if (r.top - vr.top > vr.height / 2) { panel.style.top = 'auto'; panel.style.bottom = (vr.bottom - r.top + 8) + 'px'; } else { panel.style.bottom = 'auto'; panel.style.top = (r.bottom - vr.top + 8) + 'px'; }
    view.classList.add(cls); btn.setAttribute('aria-expanded', 'true');
  };
  /* celular: desliza el dedo hacia arriba o hacia abajo sobre la temporalidad para cambiarla sin abrir el menú (arriba = más grande) */
  let sw = null, swHint = null, swAt = 0;
  const swShow = i => {
    if (!swHint) { swHint = document.createElement('div'); swHint.className = 'tf-wheel'; view.appendChild(swHint); }
    swHint.innerHTML = [i + 1, i, i - 1].map((k, n) => `<span class="${n === 1 ? 'cur' : ''}">${INTERVALS[k] || '·'}</span>`).join('');
    const r = tf.getBoundingClientRect(), vr = view.getBoundingClientRect(); swHint.style.left = (r.left - vr.left + r.width / 2) + 'px'; swHint.style.top = (r.top - vr.top - 8) + 'px';
  };
  tf.addEventListener('pointerdown', e => { if (isDesktop()) return; const i = INTERVALS.indexOf(state.interval); sw = {y: e.clientY, i0: i, i, moved: false}; try { tf.setPointerCapture(e.pointerId); } catch {} });
  tf.addEventListener('pointermove', e => {
    if (!sw) return; const dy = sw.y - e.clientY; if (!sw.moved && Math.abs(dy) < 10) return;
    if (!sw.moved) { sw.moved = true; close(); tf.classList.add('swiping'); }
    const i = clamp(sw.i0 + Math.round(dy / 24), 0, INTERVALS.length - 1); if (i !== sw.i) { sw.i = i; navigator.vibrate?.(6); }
    tf.textContent = INTERVALS[i] + ' ▾'; swShow(i); e.preventDefault();
  });
  const swEnd = e => {
    if (!sw) return; const s = sw; sw = null; tf.classList.remove('swiping'); if (swHint) { swHint.remove(); swHint = null; } if (!s.moved) return;
    swAt = Date.now(); // el toque que cierra el gesto no abre el menú
    if (e.type === 'pointerup' && s.i !== s.i0) { state.interval = INTERVALS[s.i]; save(); renderFrames(); clearTransient(); loadCandles(); } else renderFrames();
  };
  tf.addEventListener('pointerup', swEnd); tf.addEventListener('pointercancel', swEnd);
  tf.onclick = e => { e.stopPropagation(); if (Date.now() - swAt < 450) return; toggle('tf-open', tf, $('#timeframes')); };
  more.onclick = e => { e.stopPropagation(); toggle('more-open', more, $('#moreGroup')); };
  document.addEventListener('click', e => {
    if (!view.classList.contains('tf-open') && !view.classList.contains('more-open')) return;
    close();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  window.addEventListener('resize', close);
  // celular: en la píldora quedan solo los esenciales; lo demás pasa a «Más» (en escritorio todo vuelve a su lugar)
  // celular: la barra flotante solo lleva la temporalidad actual y la estrella; todo lo demás va en el menú que se despliega
  const MOVE = [tb.querySelector('[data-panel=indicators]'), $('#liqBtn'), tb.querySelector('[data-panel=tools]'), $('#designsBtn'), $('#tradeBtn'), $('#replayBtn'), $('#bookBtn')].filter(Boolean), UNDO = $('#undoDraw'), REDO = $('#redoDraw');
  const ORIG = [...tb.children], firstOwn = $('#layoutBtn'); // orden original de la barra (para volver a escritorio)
  const place = () => {
    const mob = !isDesktop(), grp = $('#moreGroup');
    if (mob) { MOVE.forEach(b => { if (b.parentNode !== grp) grp.insertBefore(b, firstOwn && firstOwn.parentNode === grp ? firstOwn : null); }); if (UNDO && UNDO.parentNode !== grp) grp.appendChild(UNDO); if (REDO && REDO.parentNode !== grp) grp.appendChild(REDO); if (grp.parentNode !== view) view.appendChild(grp); } // fuera de la barra para que no lo recorte
    else {
      if ([...tb.children].some((c, i) => c !== ORIG[i]) || tb.children.length !== ORIG.length) ORIG.forEach(c => tb.appendChild(c));
    }
    view.classList.toggle('pill-bar', mob); pillPos();
  };
  /* posición de la barra flotante: la mueves con la agarradera y se queda donde la dejaste (se guarda en este celular) */
  const PK = 'cct_pill_pos_v1'; let PP = (() => { try { const v = JSON.parse(localStorage.getItem(PK) || 'null'); return v && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : null; } catch { return null; } })();
  /* Celular · «Fija»: toda la cápsula (temporalidad, estrella, favoritos, menú) va en vertical arriba del logo VORTEX y se abre hacia arriba.
     «Flotante»: la cápsula horizontal de siempre, que mueves con la agarradera a donde quieras. Se elige en Configuración › Personalización. */
  const pillFixed = () => !isDesktop() && (window.__favMode || ((state.ui || {}).favBar || {}).mode || 'fija') !== 'flotante';
  function pillPos() {
    if (isDesktop()) { tb.style.left = tb.style.top = ''; view.classList.remove('pill-fixed'); return; }
    const fixed = pillFixed(); view.classList.toggle('pill-fixed', fixed);
    const W = view.clientWidth, Hh = view.clientHeight, w = tb.offsetWidth || 150, h = tb.offsetHeight || 40; if (!W || !Hh) return;
    if (fixed) { // centrada sobre el logo VORTEX (el logo sube o baja según los paneles de abajo)
      const bf = document.querySelector('#chartArea .brand-fab'), vr = view.getBoundingClientRect(), br = bf && bf.getClientRects().length ? bf.getBoundingClientRect() : null;
      const cx = br ? br.left - vr.left + br.width / 2 : 22, top = br ? br.top - vr.top - h - 8 : Hh - h - 70;
      tb.style.left = clamp(cx - w / 2, 2, Math.max(2, W - w)) + 'px'; tb.style.top = clamp(top, 4, Math.max(4, Hh - h)) + 'px'; return;
    }
    const x = PP ? PP.x * Math.max(0, W - w) : 10, y = PP ? PP.y * Math.max(0, Hh - h) : Hh - h - 34;
    tb.style.left = clamp(x, 0, Math.max(0, W - w)) + 'px'; tb.style.top = clamp(y, 0, Math.max(0, Hh - h)) + 'px';
  }
  const grip = $('#pillGrip');
  if (grip) grip.addEventListener('pointerdown', e => {
    if (isDesktop() || pillFixed()) return; e.preventDefault(); e.stopPropagation(); close(); if (fbOpen) setFbOpen(false);
    const r = tb.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top; tb.classList.add('dragging'); try { grip.setPointerCapture(e.pointerId); } catch {}
    const mv = ev => { const vr = view.getBoundingClientRect(), W = vr.width - tb.offsetWidth, Hh = vr.height - tb.offsetHeight;
      PP = {x: W > 0 ? clamp((ev.clientX - vr.left - ox) / W, 0, 1) : 0, y: Hh > 0 ? clamp((ev.clientY - vr.top - oy) / Hh, 0, 1) : 0}; pillPos(); };
    const up = () => { grip.removeEventListener('pointermove', mv); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); tb.classList.remove('dragging'); try { localStorage.setItem(PK, JSON.stringify(PP)); } catch {} navigator.vibrate?.(8); };
    grip.addEventListener('pointermove', mv); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up); navigator.vibrate?.(10);
  });
  if (window.ResizeObserver) new ResizeObserver(() => pillPos()).observe(view);
  more.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>';
  window.CCT_pillPos = pillPos;
  const fp = $('#favPillBtn'); if (fp) fp.addEventListener('click', e => { e.stopPropagation(); if (!FB.show) { FB.show = true; syncUi(); renderFavBar(); } setFbOpen(!fbOpen); placeFab(); });
  place(); if (deskMQ.addEventListener) deskMQ.addEventListener('change', () => { close(); place(); });
  /* Celular: deja presionado un botón del menú (Indicadores, Liquidaciones, Dibujar, Plantillas, Operar…) para fijarlo como favorito.
     Los favoritos salen junto a la estrella de la píldora: la píldora crece y ya no tienes que abrir el menú. Se guardan en este celular. */
  const grp = $('#moreGroup'), pf = $('#pillFavs'), PFK = 'cct_pill_favs_v1', PF_MAX = 5;
  let favs = (() => { const u = (state.ui || {}).pillFavs; if (Array.isArray(u)) return u.slice(0, PF_MAX); try { const a = JSON.parse(localStorage.getItem(PFK) || '[]'); return Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, PF_MAX) : []; } catch { return []; } })(); // de tu cuenta (o de este celular, la primera vez)
  const keyOf = b => b.id || (b.dataset.panel ? 'panel-' + b.dataset.panel : '');
  const btnOf = k => k.startsWith('panel-') ? document.querySelector(`#chartView [data-panel="${k.slice(6)}"]:not(.pf-btn)`) : document.getElementById(k);
  const labelOf = b => { const t = (b.textContent || '').replace(/ƒx/g, '').replace(/\(\d+\)/g, '').replace(/\s+/g, ' ').trim(); return t || (b.getAttribute('title') || '').split(' · ')[0].split(':')[0]; };
  const iconOf = b => { const s = b.querySelector('svg'); return s ? s.outerHTML : `<b class="pf-fx">${(b.textContent.trim().split(/\s+/)[0] || '•').slice(0, 2)}</b>`; };
  const syncOne = (p, b) => { const on = b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true'; p.classList.toggle('on', on); p.hidden = !!b.hidden; };
  function renderPF() {
    if (!pf) return; const show = favs.filter(k => btnOf(k)); // solo se muestran los que existen (no se borran de tu lista)
    pf.innerHTML = show.map(k => { const b = btnOf(k); return `<button type="button" class="pf-btn" data-pf="${esc(k)}" title="${esc(labelOf(b))}" aria-label="${esc(labelOf(b))}">${iconOf(b)}</button>`; }).join('');
    pf.querySelectorAll('[data-pf]').forEach(p => syncOne(p, btnOf(p.dataset.pf)));
    if (grp) grp.querySelectorAll('button').forEach(b => b.classList.toggle('is-fav', favs.includes(keyOf(b))));
    pillPos();
  }
  const saveFavs = () => { try { localStorage.setItem(PFK, JSON.stringify(favs)); } catch {} try { syncUi(); } catch {} }; // también a tu cuenta (los ves en tus otros celulares)
  window.CCT_pillFavs = () => favs.slice();
  window.CCT_setPillFavs = a => { const n = a.filter(x => typeof x === 'string').slice(0, PF_MAX); if (JSON.stringify(n) === JSON.stringify(favs)) return; favs = n; try { localStorage.setItem(PFK, JSON.stringify(favs)); } catch {} renderPF(); };
  if (pf) pf.addEventListener('click', e => {
    const p = e.target.closest('[data-pf]'); if (!p) return; e.stopPropagation(); close();
    const b = btnOf(p.dataset.pf); if (!b) return;
    const r = p.getBoundingClientRect(); b.getBoundingClientRect = () => r; // los menús que se abren junto al botón se colocan junto al favorito
    try { b.click(); } finally { setTimeout(() => { delete b.getBoundingClientRect; }, 0); }
    setTimeout(() => pf.querySelectorAll('[data-pf]').forEach(q => { const o = btnOf(q.dataset.pf); if (o) syncOne(q, o); }), 60);
  });
  if (grp) { // mantener presionado ≈0.5 s = fijar / quitar de favoritos
    let lp = 0, rt = 0, fired = false, st = null;
    grp.addEventListener('pointerdown', e => { if (isDesktop()) return; const b = e.target.closest('button'); if (!b || !keyOf(b)) return; fired = false; clearTimeout(rt); st = {x: e.clientX, y: e.clientY}; clearTimeout(lp);
      lp = setTimeout(() => { fired = true; const k = keyOf(b), i = favs.indexOf(k);
        if (i >= 0) { favs.splice(i, 1); toast(labelOf(b) + ' ya no está en la barra'); }
        else if (favs.length >= PF_MAX) { toast(`Máximo ${PF_MAX} favoritos en la barra: deja presionado uno para quitarlo`); return; }
        else { favs.push(k); toast(labelOf(b) + ' fijado junto a la estrella'); }
        navigator.vibrate?.(14); saveFavs(); renderPF(); clearTimeout(rt); rt = setTimeout(() => { fired = false; }, 900); b.classList.remove('fav-pop'); void b.offsetWidth; b.classList.add('fav-pop'); }, 500); });
    grp.addEventListener('pointermove', e => { if (st && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 8) clearTimeout(lp); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => grp.addEventListener(ev, () => { clearTimeout(lp); st = null; }));
    const block = e => { if (!fired) return; fired = false; e.stopImmediatePropagation(); e.preventDefault(); }; // el toque largo no abre la herramienta (ni los planes de un botón bloqueado)
    window.addEventListener('click', block, true);
    grp.addEventListener('contextmenu', e => { if (!isDesktop()) e.preventDefault(); });
    if (window.MutationObserver) new MutationObserver(() => { if (pf) pf.querySelectorAll('[data-pf]').forEach(q => { const o = btnOf(q.dataset.pf); if (o) syncOne(q, o); }); }).observe(grp, {subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'hidden']});
    if (!grp.querySelector('.mg-hint')) { const h = document.createElement('small'); h.className = 'mg-hint mob-only'; h.textContent = 'Deja presionado un botón para fijarlo junto a la estrella'; grp.appendChild(h); }
  }
  renderPF(); setTimeout(renderPF, 1500); // algunos botones (Liquidaciones, Plantillas) se completan después
})();
$('#timeframes').addEventListener('click', e => {
  const b = e.target.closest('[data-tf]'); if (!b) return;
  state.interval = b.dataset.tf; save(); renderFrames(); clearTransient(); loadCandles();
});
/* Botón «+» al lado derecho de la tarjeta de la moneda (nombre/precio): agrega la moneda abierta a Mi seguimiento.
   Se coloca pegado a la tarjeta aunque cambie de ancho (precio más largo, chips de derivados); si ya está en tu lista se vuelve una palomita. */
var wlOpenSym = null, wlFab = $('#wlAddFab'); // var: renderWatch() puede llamar a paintWlFab() antes de llegar aquí
function placeWlFab() {
  const h = $('#chartSymHead'); if (!wlFab || !h) return;
  const vis = h.offsetParent !== null && h.offsetWidth > 0; wlFab.hidden = !vis; if (!vis) return;
  const s = vxW() <= 760 ? 26 : 34, gap = vxW() <= 760 ? 6 : 8;
  wlFab.style.left = Math.round(h.offsetLeft + h.offsetWidth + gap) + 'px';
  wlFab.style.top = Math.round(h.offsetTop + Math.min(h.offsetHeight, vxW() <= 760 ? 44 : 52) / 2 - s / 2) + 'px';
  requestAnimationFrame(() => wlFab.classList.add('ready'));
}
function paintWlFab() {
  if (!wlFab) return; const on = state.symbols.includes(state.symbol), t = on ? `${base(state.symbol)} ya está en Mi seguimiento` : `Agregar ${base(state.symbol)} a Mi seguimiento`;
  if (wlFab.classList.contains('in') !== on) wlFab.classList.toggle('in', on);
  const gone = on && !(wlFab.dataset.just === state.symbol); // ya está en tu lista: el botón no aparece (solo se ve la palomita un momento al agregarla)
  if (wlFab.classList.contains('gone') !== gone) { wlFab.classList.toggle('gone', gone); wlFab.tabIndex = gone ? -1 : 0; wlFab.setAttribute('aria-hidden', String(gone)); }
  const fresh = wlOpenSym !== state.symbol; // destello solo al cambiar de moneda (la lista se repinta con cada precio)
  for (const r of document.querySelectorAll('#watchRows .watch-row[data-symbol]')) { const o = r.dataset.symbol === state.symbol; if (r.classList.contains('is-open') !== o) r.classList.toggle('is-open', o); if (o && fresh) { r.classList.add('sheen'); wlOpenSym = state.symbol; } } // la moneda abierta en el gráfico se resalta en Mi seguimiento
  if (wlFab.title !== t) { wlFab.title = t; wlFab.setAttribute('aria-label', t); }
}
if (wlFab) {
  wlFab.addEventListener('click', () => {
    const s = state.symbol; if (!s) return;
    if (state.symbols.includes(s)) { toast(`${base(s)} ya está en tu seguimiento`); return; }
    wlAdd(s); save(); renderWatch(); fetchTicker(); paintWlFab();
    wlFab.classList.remove('pop'); void wlFab.offsetWidth; wlFab.classList.add('pop');
    wlFab.dataset.just = s; clearTimeout(wlFab._t); wlFab._t = setTimeout(() => { delete wlFab.dataset.just; paintWlFab(); }, 1100); paintWlFab();
    try { navigator.vibrate && navigator.vibrate(12); } catch {}
    toast(`${base(s)} añadido a tu seguimiento${srcOf(s) !== 'binance' ? ' (' + exName(s) + ')' : ''}`);
  });
  wlFab.addEventListener('animationend', () => wlFab.classList.remove('pop'));
  { const h = $('#chartSymHead'); if (h && window.ResizeObserver) new ResizeObserver(placeWlFab).observe(h); }
  addEventListener('resize', placeWlFab); setTimeout(placeWlFab, 300);
}
const symHeadH = () => { const e = $('#chartSymHead'); return e && e.offsetParent !== null ? e.offsetHeight + 4 : 0; }; // alto que ocupa el nombre/precio flotante: solo baja la leyenda, el gráfico llega hasta arriba
/* Logo chiquito del exchange junto al nombre en el gráfico: el de las velas que se están viendo (si se usó el respaldo, el del respaldo) */
function paintChartEx() {
  const el = $('#chartExLogo'); if (!el) return;
  const src = dataSrc || srcOf(state.symbol), ok = !!window.CCTExLogos && CCTExLogos.has(src);
  el.hidden = !ok; if (!ok || el.dataset.src === src) return;
  const name = SOURCES[src] || exName(state.symbol);
  el.dataset.src = src; el.className = 'ex-logo chart-ex ex-' + src; el.title = name; el.setAttribute('aria-label', name); el.innerHTML = CCTExLogos.badge(src, 11);
}
function replayDay() { // cambio de 24 h (o contra la vela anterior en diario y mayores) en el momento que se está repitiendo
  const n = candles.length, iv = IV_MS[state.interval] || 864e5, j = n - 1 - Math.max(1, Math.round(864e5 / iv)), a = j >= 0 ? candles[j].c : 0; return a ? (candles[n - 1].c / a - 1) * 100 : 0;
}
function updateChartHeader() {
  const b = base(state.symbol), t = tickers[state.symbol];
  const last = liveGlide && candles.length ? liveGlide.to : candles.length ? candles[candles.length - 1].c : Number(t?.lastPrice); // el precio grande es siempre el dato real, aunque la vela todavía se esté deslizando
  const ch = RP.on() ? replayDay() : Number(t?.priceChangePercent);
  { const ci = $('#coinIcon'), sb = baseOnly(state.symbol), key = state.symbol; if (ci.dataset.k !== key) { ci.dataset.k = key; ci.classList.remove('has-img'); ci.className = ci.className.replace(/ ?\btrad(-\w+)?\b/g, '') + (isTrad(key) ? ' trad trad-' + CCTTrad.info(symOf(key)).cat : ''); ci.innerHTML = esc(meta(state.symbol)[1]) + (sb.endsWith('.D') || srcOf(state.symbol) === 'dom' || isTrad(key) ? '' : coinImg(sb)); } }
  paintWlFab();
  paintChartEx();
  $('#coinTitle').textContent = pairLbl(state.symbol).replace('/', ' / '); { const sl = $('#srcLabel'); if (sl) sl.textContent = (SOURCES[dataSrc || srcOf(state.symbol)] || 'Binance Spot').toUpperCase() + ' ▾'; }
  $('#chartLabel').textContent = isTrad(state.symbol) ? base(state.symbol) : symOf(state.symbol);
  $('#intervalLabel').textContent = state.interval;
  $('#lastPrice').textContent = fmt(last);
  $('#dayChange').textContent = pct(ch);
  $('#dayChange').className = ch >= 0 ? 'positive' : 'negative';
  if (typeof scheduleRender === 'function') scheduleRender();
}
/* Velas desde Binance o Bybit Spot (para que el perfil de volumen y el POC coincidan con TradingView/Bybit). Si Bybit falla o no lista el par, se usa Binance. */
const BYBIT = 'https://api.bybit.com/v5/market', BY_IV = {'1m':'1','5m':'5','15m':'15','30m':'30','1h':'60','4h':'240','1d':'D','1w':'W','1M':'M'};
async function fetchKlinesBybit(sym, tf, limit = 1000, end = null, signal) {
  const j = await getJSON(`${BYBIT}/kline?category=spot&symbol=${sym}&interval=${BY_IV[tf]}&limit=${Math.min(1000, limit)}${end ? '&end=' + end : ''}`, signal);
  if (!j || j.retCode !== 0 || !j.result || !Array.isArray(j.result.list) || !j.result.list.length) throw new Error('Bybit sin datos');
  return j.result.list.map(d => ({t: +d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]})).reverse(); // Bybit las entrega de la más nueva a la más vieja
}
const bnRow = d => ({t: d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]});
const OKX_BAR = {'1m': '1m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1H', '4h': '4H', '1d': '1Dutc', '1w': '1Wutc', '1M': '1Mutc'}, CB_GRAN = {'1m': 60, '5m': 300, '15m': 900, '1h': 3600, '1d': 86400};
const dashPair = s => { const [b, q] = splitSym(s); return `${b}-${q}`; };
async function fetchOkx(sym, tf, limit = 1000, signal) { // OKX Spot: 300 velas recientes y luego historial de 100 en 100
  const inst = dashPair(sym), bar = OKX_BAR[tf], out = [];
  let j = await getJSON(`https://www.okx.com/api/v5/market/candles?instId=${inst}&bar=${bar}&limit=300`, signal);
  if (!j || j.code !== '0' || !Array.isArray(j.data) || !j.data.length) throw new Error('OKX sin datos');
  out.push(...j.data);
  for (let page = 0; page < 6 && out.length < limit; page++) {
    j = await getJSON(`https://www.okx.com/api/v5/market/history-candles?instId=${inst}&bar=${bar}&limit=100&after=${out[out.length - 1][0]}`, signal);
    if (!j || j.code !== '0' || !Array.isArray(j.data) || !j.data.length) break; out.push(...j.data);
  }
  return out.slice(0, limit).map(d => ({t: +d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]})).reverse();
}
async function fetchCoinbase(sym, tf, limit = 900, signal) { // Coinbase: máx. 300 velas por consulta, temporalidades 1m 5m 15m 1h 1d
  const g = CB_GRAN[tf], prod = dashPair(sym), out = []; let end = Date.now();
  for (let page = 0; page < Math.ceil(limit / 300) && out.length < limit; page++) {
    const start = end - 300 * g * 1000, rows = await getJSON(`https://api.exchange.coinbase.com/products/${prod}/candles?granularity=${g}&start=${new Date(start).toISOString()}&end=${new Date(end).toISOString()}`, signal);
    if (!Array.isArray(rows) || !rows.length) break; out.push(...rows); end = start;
  }
  if (!out.length) throw new Error('Coinbase sin datos');
  return out.map(d => ({t: d[0] * 1000, o: +d[3], h: +d[2], l: +d[1], c: +d[4], v: +d[5]})).sort((a, b2) => a.t - b2.t).filter((c, i, arr) => !i || c.t !== arr[i - 1].t);
}
const SRC_FETCH = {
  binancef: {ok: () => true, get: (sym, tf, limit, sig) => getJSON(`https://fapi.binance.com/fapi/v1/klines?symbol=${sym}&interval=${tf}&limit=${Math.min(1500, limit)}`, sig).then(d => d.map(bnRow))},
  bybit: {ok: tf => !!BY_IV[tf], get: (sym, tf, limit, sig) => fetchKlinesBybit(sym, tf, limit, null, sig)},
  okx: {ok: tf => !!OKX_BAR[tf], get: fetchOkx},
  coinbase: {ok: tf => !!CB_GRAN[tf], get: fetchCoinbase},
  bingx: {ok: tf => !!(window.CCTMarkets && CCTMarkets.BX_IV[tf]), get: (sym, tf, limit) => CCTMarkets.klinesBingx(dashPair(sym), tf, limit)},
  dom: {ok: () => true, get: (sym, tf, limit) => CCTMarkets.klinesDom(sym, tf, limit)},
  yh: {ok: tf => !!(window.CCTTrad && CCTTrad.TFS.has(tf)), get: (sym, tf, limit) => CCTTrad.klines(sym, tf, limit)}
};
['bybitf', 'okxf', 'bingxf', 'kucoin', 'gate', 'mexc', 'bitget', 'htx', 'kraken'].forEach(x => { SRC_FETCH[x] = {ok: tf => !!(window.CCTMarkets && CCTMarkets.tfOk(x, tf)), get: (sym, tf, limit) => CCTMarkets.klines(x, sym, tf, limit)}; }); // más exchanges (spot y perpetuos)
async function fetchKlinesAny(key, tf, signal, limit = 1000) { // el exchange va en la clave del activo; si no tiene el par o la temporalidad, se usa Binance Spot
  const sym = symOf(key), src = srcOf(key), f = SRC_FETCH[src];
  if (src === 'dom' || src === 'yh') return {cs: await f.get(sym, tf, limit, signal), src}; // sin respaldo de cripto
  if (f && f.ok(tf)) { try { return {cs: await f.get(sym, tf, limit, signal), src}; } catch (e) { if (e.name === 'AbortError') throw e; } }
  try { const data = await getJSON(`${API}/klines?symbol=${CCTMarkets.norm(sym)}&interval=${tf}&limit=${Math.min(1000, limit)}`, signal); return {cs: data.map(bnRow), src: 'binance'}; }
  catch (e) { // Binance (o el exchange elegido) no responde: el mismo par de otro exchange (Bybit, OKX, BingX, MEXC…) o las velas guardadas por VORTEX
    if (e.name === 'AbortError' || !window.CCTMarkets || !CCTMarkets.fallbackChain) throw e;
    const r = await CCTMarkets.fallbackChain(src === 'binance' ? 'binance' : src, sym, tf, limit); if (signal && signal.aborted) throw Object.assign(Error('abort'), {name: 'AbortError'});
    return {cs: r.cs, src: r.src, sym: r.sym, fallback: true};
  }
}
async function loadCandles(silent = false) {
  if (RP.on() || RP.picking()) { if (silent && RP.on()) return false; if (!silent) RP.exit(false); } // en repetición, un refresco en segundo plano no toca las velas · cambiar de moneda o temporalidad termina la repetición
  if (fetchCtl) fetchCtl.abort();
  fetchCtl = new AbortController();
  const sym = state.symbol, tf = state.interval;
  if (!silent) { candles = []; ind = {}; setFeedback(''); render(); } // sin aviso «Cargando velas de…»: solo se conecta
  try {
    const r = await fetchKlinesAny(sym, tf, fetchCtl.signal);
    if (sym !== state.symbol || tf !== state.interval) return;
    const nsrc = r.src === 'vortex' ? 'binance' : r.src, hk = `${sym}|${tf}|${nsrc}|${r.sym || ''}`;
    // Refresco silencioso (VORTEX, volver a la app, reconexión): se conserva la historia vieja que ya cargaste hacia atrás
    let keep = []; if (silent && hist.key === hk && candles.length && r.cs.length) { const t0 = r.cs[0].t; keep = candles.filter(c => c.t < t0); if (liveGlide) liveGlideStop(); }
    if (!keep.length) hist = {key: hk, busy: false, done: false, failAt: 0, fails: 0};
    candles = keep.length ? keep.concat(r.cs) : r.cs; dataSrc = nsrc; dataSym = r.sym || '';
    recalc(); setTimeout(() => dvRefresh(), 0);
    if (!silent) { stopMotion(); visible = defaultVisible(); pan = 0; const ca = $('#chartArea'); if (ca) { ca.classList.remove('swap-in'); void ca.offsetWidth; ca.classList.add('swap-in'); } }
    setFeedback(''); updateChartHeader(); render();
    setLive(true); // velas reales y recientes recién llegadas: el gráfico SÍ está al día (antes el aviso seguía en «Conectando…» aunque la vela se movía)
    if (!(silent && wsHealthy())) connectWS(); // la conexión en vivo sigue sana (o se está abriendo): no se corta solo por refrescar velas
    return true;
  } catch (e) {
    if (e.name === 'AbortError') return false;
    if (!silent && srcOf(sym) === 'yh') { setFeedback(`No se pudieron cargar las velas de ${base(sym)}. No se muestran datos simulados.`); render(); return; }
    if (!silent && srcOf(sym) === 'dom') { setFeedback(e.message || 'Sin datos de dominancia'); render(); return; }
    if (!silent) { setFeedback(`No se pudieron cargar las velas de ${SOURCES[srcOf(sym)] || 'Binance'}${srcOf(sym) !== 'binance' ? ' ni de Binance Spot' : ''}. No se muestran datos simulados.`); render(); }
    if (!CONN.live) connLive(false); // el aviso de «sin conexión» espera su gracia (no sale al primer fallo)
  }
}
/* ───────── Historial completo hacia atrás (como en TradingView) ─────────
   Al abrir se bajan las últimas 1000 velas. Cuando te acercas al inicio de lo cargado (desplazando o alejando el gráfico), se piden en
   segundo plano las 1000 anteriores al mismo exchange, y así bloque tras bloque hasta la primera vela de la moneda. Lo que estás viendo
   no se mueve al llegar las velas viejas; los indicadores Pine siguen dibujados en su lugar mientras se recalculan. */
let histFx = null, snapT = 0; // animación de las velas viejas que van llegando · regreso suave al llegar al principio de la historia
/* Al irte hasta el principio de la historia (ya no hay velas más viejas) y soltar, el gráfico se acomoda solo con un deslizamiento suave
   para que las velas vuelvan a llenar la pantalla (antes se quedaba un hueco vacío a la izquierda). */
function snapBack(n, count) {
  if (snapT || REDUCED || RP.on() || !hist.done || n <= count) return; const lim = n - count; if (pan <= lim + .5) return;
  snapT = setTimeout(() => { snapT = 0; if (typeof ptrs !== 'undefined' && ptrs.size) return; if (glideRaf || inertiaRaf) { scheduleRender(); return; } if (hist.done && pan > n - clamp(visible, 15, VIS_MAX) + .5 && candles.length === n) glide({pan: Math.max(0, n - clamp(visible, 15, VIS_MAX))}); }, 420);
}
const HIST_AHEAD = 2; // se piden más velas cuando quedan menos de 2 pantallas (o 400 velas) de historia a la izquierda: llegan antes de que veas el borde
function histNeed(start, count) { return !hist.done && !hist.busy && !RP.on() && candles.length && start < Math.max(count * HIST_AHEAD, 400); }
async function loadOlder() {
  if (hist.busy || hist.done || RP.on() || !candles.length || !window.CCTMarkets || !CCTMarkets.klinesBefore) return;
  if (candles.length >= HIST_MAX) { hist.done = true; return; }
  if (hist.failAt && Date.now() - hist.failAt < Math.min(30000, 1500 * 2 ** hist.fails)) return; // el exchange falló: se reintenta con calma
  const h = hist, sym0 = state.symbol, tf = state.interval, src = dataSrc || srcOf(sym0), sym = (dataSym && src !== srcOf(sym0) ? dataSym : '') || symOf(sym0), end = candles[0].t;
  h.busy = true;
  try {
    let cs = await CCTMarkets.klinesBefore(src, sym, tf, end, 1000);
    if (h !== hist || sym0 !== state.symbol || tf !== state.interval || !candles.length || candles[0].t !== end || RP.on()) return;
    cs = (cs || []).filter(c => c.t < end && Number.isFinite(c.o) && Number.isFinite(c.h) && Number.isFinite(c.l) && Number.isFinite(c.c));
    if (!cs.length) { h.done = true; return; } // primera vela del exchange: ya no hay más historia
    h.fails = 0; h.failAt = 0;
    const room = HIST_MAX - candles.length; if (cs.length > room) { cs = cs.slice(-room); h.done = true; }
    const oldKey = `${state.symbol}|${state.interval}|${end}`;
    candles = cs.concat(candles); histFx = {n: cs.length, t0: performance.now()}; // «pan» se cuenta desde la derecha: la vista no se mueve; las velas nuevas aparecen con un desvanecido
    try { if (pinch && Number.isFinite(pinch.idx)) pinch.idx += cs.length; if (rz && Number.isFinite(rz.iA)) rz.iA += cs.length; } catch {} // zoom en curso: su vela de referencia también se recorre
    pineShiftAll(oldKey, cs.length);
    recalc(); if (typeof dvRefresh === 'function') setTimeout(() => dvRefresh(), 0);
  } catch (e) { h.fails++; h.failAt = Date.now(); }
  finally { h.busy = false; if (h === hist && chartOn()) scheduleRender(); }
}
const pineShift = (res, k) => (window.CCTPineDraw && CCTPineDraw.shift ? CCTPineDraw.shift(res, k) : res); // (pine-draw.js)
function pineShiftAll(oldKey, k) {
  if (!candles.length) return; const nk = `${state.symbol}|${state.interval}|${candles[0].t}`;
  for (const sid of Object.keys(pineRes)) { const r = pineRes[sid]; if (r && r.ok && r._key === oldKey) { const s2 = pineShift(r, k); s2._key = nk; pineRes[sid] = s2; } }
}
/* Ventana de velas para cada script Pine: con poca historia corre sobre todo; con mucha, sobre las más recientes que alcance a calcular
   en ~6 s en este dispositivo (nunca menos de 1000, lo mismo de siempre). Las velas más viejas quedan sin ese indicador, como en TradingView. */
const pineRate = {}; // ms por vela que tardó cada script la última vez
const PINE_WIN = () => (isDesktop() ? 20000 : 8000);
function pineWindow(sid, n) {
  let w = PINE_WIN(); const r = pineRate[sid];
  if (r > 0) w = Math.min(w, Math.floor(6000 / r)); if (pineHeavy.has(sid)) w = Math.min(w, 1000);
  return Math.min(n, Math.max(1000, w));
}
/* ───────── Repetición de mercado: el motor, la cámara y la barra viven en replay.js; aquí solo se conecta con el gráfico ───────── */
const RP = CCTReplay.create({
  area: $('#chartArea'), reduced: !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), toast: t => toast(t), when: t => CCTPrefs.full(t, PR),
  get candles() { return candles; }, set candles(v) { candles = v; }, get pan() { return pan; }, set pan(v) { pan = v; }, get visible() { return clamp(visible, 15, VIS_MAX); }, geo: () => geo,
  recalc: () => recalc(), header: () => updateChartHeader(), render: () => render(), schedule: () => scheduleRender(), busy: () => uiBusy(), reload: () => loadCandles(true),
  stop() { if (liveGlide) liveGlideStop(); stopMotion(); clearTimeout(rcTimer); rcTimer = 0; }, panning: () => !!(inertiaRaf || (gest && gest.mode === 'pan')),
  shift(d) { pan += d; if (gest) gest.pan0 += d; }, // sin «Seguir», lo que ves se queda quieto aunque lleguen velas
  fly(to, ms, done) { // recorre el gráfico hasta «to» con aceleración y frenado; si tocas el gráfico, se suelta
    const from = pan, t0 = performance.now(), end = () => { if (done) { const f = done; done = null; f(); } }; if (REDUCED || Math.abs(from - to) < .01) { pan = to; render(); end(); return; }
    stopMotion(); const step = t => { const k = clamp((t - t0) / ms, 0, 1), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2; pan = from + (to - from) * e; if (k < 1) { glideRaf = requestAnimationFrame(step); render(); } else { glideRaf = 0; render(); } }; glideRaf = requestAnimationFrame(step); setTimeout(end, ms + 80);
  },
  purge(n) { for (const k of Object.keys(pineRes)) { const r = pineRes[k]; if (r && r.ok && !(r._n <= n)) r._key = ''; } pineKey = ''; }, // resultados de Pine calculados con velas que en la repetición aún no existen: no se dibujan
  pickMode(on) { document.body.classList.toggle('rp-picking', on); if (on) { if (typeof currentView !== 'undefined' && currentView !== 'chartView') switchView('chartView'); if (drawTool) cancelTool(); } },
  sim: {start: (all, k) => window.CCTSim && CCTSim.rpStart(all, k, state.symbol), feed: (all, k, f) => window.CCTSim && CCTSim.rpFeed(all, k, f), end: () => window.CCTSim && CCTSim.rpEnd()}, // Gravedad Cero: operar dentro de la repetición, en una sesión aparte
  button: on => { const b = $('#replayBtn'); if (b) b.classList.toggle('on', on); }
});
{ const b = $('#replayBtn'); if (b) b.addEventListener('click', () => RP.start()); }
window.__cctReplay = {state: () => RP.state(), rp: RP, bars: () => candles, geo: () => geo, pine: () => candles.length ? Object.values(pineRes).filter(r => r && r.ok && r._key === `${state.symbol}|${state.interval}|${candles[0].t}`).map(r => r._n) : []}; // expuesto para pruebas
function setLive(on) { $('#liveDot').classList.toggle('on', !!on); connLive(!!on); }
/* ───────── Aviso de conexión en vivo ─────────
   Solo sale en dos casos: al ABRIR la app («Conectando…» → «En vivo» un momento y se va) y cuando, ya conectado, pasan más de 8 s seguidos
   sin precio en vivo («Sin conexión · reintentando»). Un corte corto del flujo (cambiar de moneda, volver a la app, un parpadeo del exchange
   o del internet) ya no muestra nada: se reconecta en silencio. (Se puede apagar en Ajustes) */
const CONN = {st: '', live: false, waitT: 0, offT: 0, hideT: 0, seen: false, ever: false}, CONN_GRACE = 8000;
function connEl() {
  let el = $('#connPill'); if (el) return el; const ca = $('#chartArea'); if (!ca) return null;
  el = document.createElement('div'); el.id = 'connPill'; el.hidden = true; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); el.innerHTML = '<i></i><span></span>'; ca.appendChild(el); return el;
}
function connHide() { const el = $('#connPill'); clearTimeout(CONN.hideT); if (el) el.hidden = true; CONN.st = ''; }
function connShow(st) {
  if (document.hidden && st !== 'live') { CONN.pend = st; return; } // en segundo plano no se arma ningún aviso: al volver se decide de nuevo
  const el = connEl(); if (!el) return; clearTimeout(CONN.hideT); CONN.st = st;
  if (PR.conn === 'off') { el.hidden = true; return; }
  const txt = {wait: '<span class="cp-dots">Conectando</span>', live: 'En vivo', off: navigator.onLine === false ? 'Sin internet · reconectando' : 'Sin conexión · reintentando'}[st];
  el.className = st; el.querySelector('span').outerHTML = `<span>${txt}</span>`; el.hidden = false; CONN.seen = true;
  if (st === 'live') CONN.hideT = setTimeout(() => { el.hidden = true; CONN.st = ''; }, 1700);
}
function connArmOff() { clearTimeout(CONN.offT); CONN.offT = setTimeout(() => { if (CONN.live) return; if (document.hidden) { CONN.offT = 0; return; } connShow('off'); }, CONN.ever ? CONN_GRACE : 14000); } // ya conectado antes: 8 s de gracia
function connLive(on) {
  clearTimeout(CONN.waitT);
  if (on) { clearTimeout(CONN.offT); const was = CONN.live; CONN.live = true; const first = !CONN.ever; CONN.ever = true;
    if (!was && (first || CONN.st === 'off' || CONN.st === 'wait')) connShow('live'); else if (CONN.st && CONN.st !== 'live') connHide(); return; } // «En vivo» solo al abrir o al volver tras el aviso de sin conexión
  if (CONN.live || !CONN.offT) { CONN.live = false; if (!CONN.ever) CONN.waitT = setTimeout(() => { if (!CONN.live) connShow('wait'); }, 1500); connArmOff(); } // al abrir: «Conectando…»; después: nada hasta 8 s sin datos
}
function connPaint() { const el = $('#connPill'); if (!el) return; if (PR.conn === 'off') el.hidden = true; else if (!CONN.live && CONN.st) connShow(CONN.st); }
addEventListener('offline', () => { if (!CONN.live && CONN.st === 'off') return; CONN.live = false; connArmOff(); }); // sin internet: también se espera la gracia
addEventListener('online', () => { if (CONN.st === 'off' && !CONN.live) { /* sigue el aviso hasta que llegue el precio */ } });
setTimeout(() => { if (!CONN.live && !CONN.st) connLive(false); }, 0); // al abrir la app: «Conectando…» hasta que llegue el primer precio real
function closeWS(quiet) { wsGen++; wsOpen = false; clearInterval(wsPing); clearTimeout(wsQuietT); if (ws) { ws.onclose = ws.onmessage = ws.onopen = ws.onerror = null; try { ws.close(); } catch {} } ws = null; wsFor = ''; if (!quiet) setLive(false); }
/* Reconexión «silenciosa»: al cambiar de moneda o al refrescar, el aviso no pasa a «Conectando…» si el nuevo flujo llega en menos de 8 s
   (antes cada vuelta a la app, cada recarga de respaldo y cada cambio de moneda cerraba la conexión y el aviso parpadeaba). */
let wsQuietT = 0, wsFor = '', wsStartAt = 0;
/* Binance Spot: el puerto 9443 lo bloquean muchas redes móviles y Wi-Fi públicas (el socket nunca abre y la app se quedaba «reintentando»).
   Ahora se usa el 443 (el mismo de cualquier página web) y, si no abre, se prueba el servidor solo-datos de Binance y al final el 9443.
   El que funcione se recuerda para la próxima vez que abras la app. */
const BN_WS = ['wss://stream.binance.com:443', 'wss://data-stream.binance.vision', 'wss://stream.binance.com:9443'];
let bnHost = (() => { try { const i = +localStorage.getItem('vx.bnws'); return i >= 0 && i < BN_WS.length ? i : 0; } catch { return 0; } })();
function wsHealthy() { // hay un socket para esta moneda/temporalidad que está vivo o se acaba de abrir
  return !!(ws && wsFor === state.symbol + '|' + state.interval + '|' + (dataSrc || 'binance') && (wsOpen ? Date.now() - wsLast < 10000 : Date.now() - wsStartAt < 6000));
}
let wsLast = 0, wsReloadAt = 0; // último dato en vivo recibido / última recarga del vigilante
let tradeBuf = null, tradeT = 0, tradeLastT = 0, tradeLastP = 0;
let liveGlide = null;
/* ───────── Tiempo real con respaldo automático ─────────
   Si el tiempo real de Binance no abre o se queda callado 2 veces seguidas, el gráfico se pasa SOLO al tiempo real de Bybit (u OKX)
   de la misma moneda, sin avisos. Los precios entre exchanges grandes casi no varían; el volumen de la vela se queda el de Binance.
   Cada 10 min se vuelve a probar Binance en silencio: si ya responde, se queda ahí; si no, de regreso al respaldo. */
const WS_ALT = {binance: ['bybit', 'okx'], binancef: ['bybitf', 'okxf']};
let wsAlt = '', wsAltI = -1, wsAltT = 0, wsFails = 0;
function wsAltOk(s, tf) { return /^bybit/.test(s) ? !!BY_IV[tf] : /^okx/.test(s) ? !!OKX_BAR[tf] : false; }
function wsFailed(src0, tf) { // un intento sin datos: tras 2 seguidos se cambia de exchange
  if (!WS_ALT[src0] || ++wsFails < 2) return; wsFails = 0;
  const alts = WS_ALT[src0].filter(s => wsAltOk(s, tf)); if (!alts.length) return;
  if (!wsAlt) wsAltI = -1; // venía de Binance: primer respaldo
  wsAltI++; if (wsAltI >= alts.length) { wsAlt = ''; wsAltI = -1; clearTimeout(wsAltT); return; } // los respaldos también fallaron: de nuevo Binance
  wsAlt = alts[wsAltI]; clearTimeout(wsAltT);
  wsAltT = setTimeout(() => { wsAlt = ''; wsAltI = -1; wsFails = 0; if (!document.hidden && candles.length && !RP.on()) connectWS(); }, 10 * 6e4);
}
function keepVol(k) { const L = candles[candles.length - 1]; return L && L.t === k.t ? Object.assign({}, k, {v: L.v}) : k; } // dato de otro exchange: el volumen no se mezcla
function connectWS() {
  const wasLive = CONN.live; closeWS(wasLive); wsLast = Date.now();
  if (wasLive) { const g0 = wsGen; wsQuietT = setTimeout(() => { if (g0 === wsGen && Date.now() - wsLast > 7000) setLive(false); }, 8000); }
  if (typeof WebSocket === 'undefined') return;
  const gen = wsGen, src0 = dataSrc || 'binance', sym = (dataSym && src0 !== srcOf(state.symbol) ? dataSym : '') || symOf(state.symbol), tf = state.interval;
  if (wsAlt && !(WS_ALT[src0] || []).includes(wsAlt)) { wsAlt = ''; wsAltI = -1; } // cambiaste a otro exchange: el respaldo ya no aplica
  const src = wsAlt && wsAltOk(wsAlt, tf) ? wsAlt : src0, foreign = src !== src0, canAlt = !!WS_ALT[src0];
  const put = k => applyKline(foreign ? keepVol(k) : k);
  if (src === 'yh') { setLive(true); wsPing = setInterval(async () => { if (gen !== wsGen || document.hidden) return; try { const cs = await SRC_FETCH.yh.get(sym, tf, 3); if (gen === wsGen) cs.forEach(applyKline); } catch {} }, 20000); return; } // bolsa y forex: se consultan cada 20 s
  if (src === 'dom') { setLive(true); wsPing = setInterval(async () => { if (gen !== wsGen || document.hidden) return; try { const cs = await SRC_FETCH.dom.get(sym, tf, 3); if (gen === wsGen) cs.forEach(applyKline); } catch {} }, 60000); return; }
  if (SRC_FETCH[src] && !(window.CCTMarkets ? CCTMarkets.LIVE_WS : ['binance', 'binancef', 'bybit', 'okx']).includes(src)) { // Coinbase, BingX, KuCoin, Gate, MEXC, Bitget, HTX, Kraken: sin WebSocket público sencillo, se consulta cada 8 s
    setLive(true); wsPing = setInterval(async () => { if (gen !== wsGen || document.hidden) return; try { const cs = await SRC_FETCH[src].get(sym, tf, 3); if (gen === wsGen) cs.forEach(applyKline); } catch {} }, 8000); return;
  }
  const by = (src === 'bybit' || src === 'bybitf') && BY_IV[tf], ok = (src === 'okx' || src === 'okxf') && OKX_BAR[tf];
  const ls = sym.toLowerCase(), url = by ? `wss://stream.bybit.com/v5/public/${src === 'bybitf' ? 'linear' : 'spot'}` : ok ? 'wss://ws.okx.com:8443/ws/v5/business' : src === 'binancef' ? `wss://fstream.binance.com/market/stream?streams=${ls}@kline_${tf}/${ls}@aggTrade` : `${BN_WS[bnHost]}/stream?streams=${ls}@kline_${tf}/${ls}@aggTrade`; // vela + cada operación (aggTrade): el precio se mueve en vivo, no cada 2 s
  tradeBuf = null; tradeLastT = 0; tradeLastP = 0;
  const spot = src === 'binance';
  try { ws = new WebSocket(url); } catch { return; }
  wsFor = state.symbol + '|' + tf + '|' + src0; wsStartAt = Date.now(); let got = false, quietT = 0;
  const sock = ws, openT = setTimeout(() => { if (gen === wsGen && !wsOpen && ws === sock) { if (spot) bnHost = (bnHost + 1) % BN_WS.length; try { sock.close(); } catch {} } }, 5000); // no abrió en 5 s: se prueba otro servidor
  ws.onopen = () => { clearTimeout(openT); if (gen === wsGen) { wsOpen = true; wsRetry = 0; if (spot) try { localStorage.setItem('vx.bnws', bnHost); } catch {} $('#liveDot').classList.add('on');
    if (by) { ws.send(JSON.stringify({op: 'subscribe', args: [`kline.${BY_IV[tf]}.${sym}`, `publicTrade.${sym}`]})); clearInterval(wsPing); wsPing = setInterval(() => { try { ws.send(JSON.stringify({op: 'ping'})); } catch {} }, 20000); }
    if (ok) { ws.send(JSON.stringify({op: 'subscribe', args: [{channel: 'candle' + OKX_BAR[tf], instId: dashPair(sym) + (src === 'okxf' ? '-SWAP' : '')}]})); clearInterval(wsPing); wsPing = setInterval(() => { try { ws.send('ping'); } catch {} }, 20000); }
    if (canAlt) quietT = setTimeout(() => { if (gen === wsGen && !got && ws === sock) try { sock.close(); } catch {} }, 10000); } }; // abrió pero no manda nada: cuenta como fallo
  ws.onmessage = e => {
    if (gen !== wsGen) return; wsLast = Date.now(); if (!got) { got = true; clearTimeout(quietT); wsFails = 0; } if (!CONN.live) setLive(true); // llegó el primer precio real
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (by) { if (m && typeof m.topic === 'string' && m.topic.startsWith('publicTrade.') && Array.isArray(m.data)) { for (const q of m.data) pushTrade(+q.p, foreign ? 0 : +q.v, +q.T); return; } const d = m && typeof m.topic === 'string' && m.topic.startsWith('kline.') && Array.isArray(m.data) ? m.data[0] : null; if (d) put({t: +d.start, o: +d.open, h: +d.high, l: +d.low, c: +d.close, v: +d.volume}); return; }
    if (ok) { const d = m && m.arg && /^candle/.test(m.arg.channel || '') && Array.isArray(m.data) ? m.data[0] : null; if (d) put({t: +d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]}); return; }
    const dm = m && m.data && m.stream ? m.data : m; if (dm && dm.e === 'aggTrade') { pushTrade(+dm.p, +dm.q, +dm.T); return; }
    const k = dm && dm.k; if (k) { let c = +k.c, h = +k.h, l = +k.l; const n = candles.length, L = n ? (liveGlide ? liveGlide.k : candles[n - 1]) : null;
      if (L && L.t === k.t && tradeLastT > (+dm.E || 0) && tradeLastP > 0) { c = tradeLastP; h = Math.max(h, c); l = Math.min(l, c); } // la vela llega cada ~2 s: si ya hubo operaciones más nuevas, el precio no se regresa
      applyKline({t: k.t, o: +k.o, h, l, c, v: +k.v}); }
  };
  ws.onerror = () => { try { ws.close(); } catch {} };
  ws.onclose = () => {
    if (gen !== wsGen) return;
    clearTimeout(openT); clearTimeout(quietT); if (!wsOpen && spot && Date.now() - wsStartAt < 4900) bnHost = (bnHost + 1) % BN_WS.length; // ni siquiera abrió: otro servidor
    if (!got) wsFailed(src0, tf); // no llegó ni un precio: tras 2 así, se pasa al respaldo
    wsOpen = false; setLive(false);
    setTimeout(() => { if (gen === wsGen && !document.hidden) connectWS(); }, ++wsRetry <= 10 ? Math.min(2, wsRetry) * 1000 : 15000); // reintentos rápidos (1 s y luego cada 2 s; tras 10 fallos, cada 15 s): un corte corto se recupera antes de los 8 s del aviso
  };
}
/* Operaciones en vivo (aggTrade / publicTrade): se juntan y se aplican a la última vela cada ~70 ms; entre medio el precio se desliza
   (modo Completo), así la vela se mueve como en vivo de verdad. Si una operación ya cae en la vela siguiente, se abre provisional
   y el stream de velas la confirma después. */
function pushTrade(p, q, t) {
  if (!(p > 0) || RP.on() || !candles.length) return;
  const b = tradeBuf || (tradeBuf = {h: p, l: p, c: p, v: 0, t}); if (p > b.h) b.h = p; if (p < b.l) b.l = p; b.c = p; b.v += q > 0 ? q : 0; b.t = Math.max(b.t || 0, t || 0);
  if (!tradeT) tradeT = setTimeout(flushTrades, 70);
}
function flushTrades() {
  tradeT = 0; const b = tradeBuf; tradeBuf = null; if (!b || !candles.length) return; tradeLastT = b.t || Date.now(); tradeLastP = b.c;
  const n = candles.length, L = liveGlide ? liveGlide.k : candles[n - 1], iv = IV_MS[state.interval];
  if (iv && state.interval !== '1M' && b.t >= L.t + iv) { const t0 = L.t + Math.floor((b.t - L.t) / iv) * iv; applyKline({t: t0, o: b.c, h: b.h, l: b.l, c: b.c, v: b.v}); return; }
  if (b.t && b.t < L.t) return;
  applyKline({t: L.t, o: L.o, h: Math.max(L.h, b.h), l: Math.min(L.l, b.l), c: b.c, v: (L.v || 0) + b.v});
}
/* La vela se pinta con CADA dato en vivo; los indicadores (lo pesado) se recalculan como mucho unas veces por segundo,
   según lo que tarden: así el hilo no se satura y el gráfico nunca se queda «a tirones». Una vela nueva sí recalcula al instante. */
let rcAt = 0, rcCost = 0, rcTimer = 0;
function recalcSoon(force) {
  const now = performance.now(), gap = Math.min(3000, Math.max(uiBusy() ? 800 : 300, rcCost * 4));
  if (force || now - rcAt >= gap) { clearTimeout(rcTimer); rcTimer = 0; const t0 = performance.now(); recalc(); rcCost = performance.now() - t0; rcAt = performance.now(); }
  else if (!rcTimer) rcTimer = setTimeout(() => { rcTimer = 0; recalcSoon(true); scheduleRender(); }, gap - (now - rcAt));
}
/* Modo Completo: el precio de la vela en vivo se desliza suave hasta el dato nuevo (≈170 ms) en vez de saltar,
   así la vela, la línea y la etiqueta del precio se mueven fluidas a la frecuencia de la pantalla (60, 120 o 144 Hz).
   En modo Ligero (o con «reducir movimiento») el precio salta directo como siempre. Las alertas usan siempre el dato real. */
function liveGlideStop() { if (!liveGlide) return; cancelAnimationFrame(liveGlide.raf); const n = candles.length, L = liveGlide; liveGlide = null; if (n && candles[n - 1].t === L.t) candles[n - 1] = L.k; }
function liveGlideStart(k, last) {
  if (REDUCED || SG.on || performance.now() - gzAt < 420 || performance.now() - gzCalm < 520 || document.hidden || !chartOn() || !Number.isFinite(last.c) || last.c === k.c) { liveGlideStop(); return false; }
  if (liveGlide && performance.now() - liveGlide.at > 400) { liveGlideStop(); return false; } // el navegador no está pintando cuadros: el precio va directo
  const from = last.c, at = liveGlide ? liveGlide.at : performance.now(); if (liveGlide) cancelAnimationFrame(liveGlide.raf);
  const L = liveGlide = {t: k.t, k, from, to: k.c, t0: performance.now(), at, raf: 0}, D = 170; // at: último cuadro pintado
  candles[candles.length - 1] = {...k, c: from};
  const step = () => { if (liveGlide !== L) return; const now = L.at = performance.now(), n = candles.length; if (!n || candles[n - 1].t !== L.t) { liveGlide = null; return; }
    const p = Math.max(0, Math.min(1, (now - L.t0) / D)), e = 1 - Math.pow(1 - p, 3); // nunca negativo: en equipos lentos «now» puede ser anterior a t0 y el precio se disparaba
    if (p >= 1) { candles[n - 1] = L.k; liveGlide = null; recalcSoon(); try { updateChartHeader(); } catch {} } else { candles[n - 1] = {...L.k, c: L.from + (L.to - L.from) * e}; L.raf = requestAnimationFrame(step); }
    if (uiBusy()) scheduleRender(); else render(); };
  L.raf = requestAnimationFrame(step); return true;
}
function applyKline(k) {
  if (RP.on()) { RP.live(k); if (window.CCTSim) CCTSim.tick(state.symbol, k.c); return; } // en repetición el gráfico no se mueve con el precio en vivo
  const n = candles.length; if (!n) return;
  const last = candles[n - 1];
  let isNew = false;
  if (k.t === last.t) { if (!liveGlideStart(k, last)) candles[n - 1] = k; }
  else if (k.t > last.t) { liveGlideStop(); candles.push(k); if (pan > 0) pan += 1; isNew = true; }
  else return;
  recalcSoon(isNew); updateChartHeader(); if (wlLive && !wsAlt && (dataSrc || 'binance') === srcOf(state.symbol)) wlLive.tick(state.symbol, k.c); checkAlerts(state.symbol, k.c); if (window.CCTSim) CCTSim.tick(state.symbol, k.c); smartTick(isNew);
  if (chartOn()) scheduleRender();
}
/* Celular: al mandar la app a segundo plano el sistema congela o corta el socket. Antes, el aviso «Sin conexión · reintentando» se armaba
   mientras la app estaba escondida y aparecía de golpe al volver, y la reconexión esperaba a que bajaran las velas. Ahora: en segundo plano
   no se arma ningún aviso; al volver se reabre el tiempo real AL INSTANTE (en paralelo con las velas) y solo se avisa si de verdad no llega nada. */
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { clearTimeout(CONN.offT); clearTimeout(CONN.waitT); CONN.offT = 0; if (CONN.st && CONN.st !== 'live') connHide(); return; }
  CONN.pend = ''; if (CONN.st === 'off') connHide();
  if (!CONN.live) connArmOff(); // nueva gracia completa desde que vuelves
  fetchTicker();
  if (chartOn() && candles.length && !RP.on()) { if (!(wsOpen && Date.now() - wsLast < 5000)) connectWS(); wsReloadAt = Date.now(); loadCandles(true); }
});
/* Vigilante del tiempo real: si la conexión se queda «colgada» sin avisar (la compu durmió, cambió la red, el exchange la soltó),
   a los 20 s sin datos se bajan las velas recientes y se reconecta solo. Así el gráfico abierto nunca se queda congelado. */
function liveKick(why) { if (document.hidden || RP.on() || !candles.length || !chartOn()) return; wsReloadAt = Date.now(); fetchTicker(); loadCandles(true); }
setInterval(() => {
  if (document.hidden || RP.on() || !candles.length || !chartOn() || !ws) return; // (las fuentes sin WebSocket ya se consultan solas cada pocos segundos)
  const now = Date.now(); if (now - wsLast > 12000 && now - wsReloadAt > 12000) liveKick('sin datos');
}, 3000);
/* Respaldo: si el tiempo real lleva más de 4 s callado, la última vela se pide directo al exchange cada 2 s mientras se reconecta.
   La vela se sigue moviendo aunque la conexión en vivo falle. */
let restBusy = false;
setInterval(async () => {
  if (document.hidden || RP.on() || !candles.length || !chartOn() || !ws || restBusy || Date.now() - wsLast < 4000) return;
  const sym = state.symbol, tf = state.interval, gen = wsGen; restBusy = true;
  try { const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 5000), r = await fetchKlinesAny(sym, tf, ctl.signal, 3); clearTimeout(to); if (gen === wsGen && sym === state.symbol && tf === state.interval && r.cs.length) { const fx = r.src !== (dataSrc || 'binance'); r.cs.forEach(k => applyKline(fx ? keepVol(k) : k)); setLive(true); } } catch {} // de Binance o de cualquier exchange de respaldo: la vela nunca se queda parada // la vela se movió por el respaldo: no se avisa «sin conexión»
  restBusy = false;
}, 2000);
window.addEventListener('online', () => liveKick('red'));
window.addEventListener('focus', () => { if (Date.now() - wsLast > 12000 && Date.now() - wsReloadAt > 12000) liveKick('foco'); });
{ let beat = Date.now(); setInterval(() => { const n = Date.now(); if (n - beat > 30000) liveKick('despertó'); beat = n; }, 4000); } // el reloj «saltó»: la compu estuvo dormida

/* ───────── Indicadores ───────── */
/* Miniaturas muy básicas de cada indicador común (viewBox 40×24; la línea toma el color del indicador) */
const W = 'M2 18C8 17 11 11 17 12S27 7 38 4', Wb = 'M2 20C8 19 11 14 17 15S27 10 38 7';
const IND_ART = {
  derivs: '<rect x="2" y="6" width="10" height="12" rx="3"/><rect x="15" y="6" width="10" height="12" rx="3" opacity=".7"/><rect x="28" y="6" width="10" height="12" rx="3" opacity=".45"/>',
  oi: '<path d="M2 18c6-1 8-6 13-7s8 3 12 0 7-7 11-8"/><path d="M2 21h36" opacity=".25"/>',
  funding: '<path d="M4 12v-5M10 12v-3M16 12v-6M22 12v3M28 12v5M34 12v-2" stroke-width="3.2"/><path d="M2 12h36" opacity=".3"/>',
  lsr: '<path d="M2 12h36" opacity=".3" stroke-dasharray="2 2"/><path d="M2 9c6 0 8 6 14 5s9-8 14-6 6 4 8 3"/><path d="M2 15c6 1 10-4 15-3s9 5 13 3 6-2 8-3" opacity=".6"/>',
  taker: '<path d="M4 12V6M9 12v4M14 12V4M19 12v6M24 12V8M29 12v3M34 12V5" stroke-width="3.2"/>',
  ema20: `<path d="${W}"/>`, ema50: `<path d="${W}"/>`, sma200: `<path d="M2 16C12 15 22 12 38 8"/>`, wma20: `<path d="${W}"/>`,
  bollinger: '<path d="M2 8C12 4 24 9 38 5M2 20C12 16 24 21 38 17" opacity=".7"/><path d="M2 14C12 10 24 15 38 11"/>',
  rsi: '<path d="M2 17l6-6 5 4 6-9 6 8 5-4 8 3"/><path d="M2 6h36M2 19h36" opacity=".25" stroke-dasharray="2 2"/>',
  vwap: '<path d="M2 18C10 16 16 12 38 9" stroke-dasharray="0"/><path d="M4 21l8-6 6 2 8-8 8 2" opacity=".35"/>',
  supertrend: '<path d="M2 18h12l3-3h8l3-8h10" />',
  halftrend: '<path d="M2 15l5-7h11v8H2zM21 9l5 7h12V6z" fill="currentColor" fill-opacity=".22" stroke="none"/><path d="M2 15l5-7h11"/><path d="M21 9l5 7h12" opacity=".6"/><circle cx="2.6" cy="20" r="1.6" fill="currentColor"/><circle cx="21" cy="4" r="1.6" fill="currentColor"/>',
  cross: '<path d="M2 18 38 6M2 8l36 10"/><circle cx="20" cy="12" r="2.4" fill="currentColor"/>',
  ichimoku: '<path d="M2 14C12 12 22 12 38 10"/><path d="M12 6l26 4v8l-26-4z" fill="currentColor" fill-opacity=".22" stroke="none"/><path d="M12 6l26 4M12 14l26 4" opacity=".6"/>',
  psar: '<circle cx="6" cy="19" r="1.6"/><circle cx="13" cy="16" r="1.6"/><circle cx="20" cy="12" r="1.6"/><circle cx="27" cy="5" r="1.6"/><circle cx="34" cy="3" r="1.6"/>',
  donchian: '<path d="M2 6h10v4h12V5h14M2 18h8v-3h14v4h14" opacity=".8"/><path d="M2 12h36" opacity=".4"/>',
  keltner: '<path d="M2 8C12 5 24 9 38 5M2 20C12 17 24 21 38 17" opacity=".7"/><path d="M2 14C12 11 24 15 38 11"/>',
  adx: '<path d="M2 18C10 16 16 8 24 7s10 4 14 3"/><path d="M2 10l10 5 10-4 16 6" opacity=".55"/>',
  cci: '<path d="M2 12 8 4l6 14 6-12 6 12 6-10 6 6"/><path d="M2 12h36" opacity=".25" stroke-dasharray="2 2"/>',
  willr: '<path d="M2 5l6 12 6-9 6 11 6-14 6 12 6-8"/>',
  mfi: '<path d="M2 18l7-10 6 7 7-11 6 12 10-6"/>',
  roc: '<path d="M2 12c4-8 8-8 12 0s8 8 12 0 8-8 12 0"/><path d="M2 12h36" opacity=".25"/>',
  stochrsi: '<path d="M2 18l8-12 8 10 8-11 12 10"/><path d="M2 16l9-8 8 8 8-8 11 8" opacity=".55"/>',
  ao: '<path d="M4 12v5M9 12v7M14 12v4M19 12v-3M24 12v-6M29 12v-8M34 12v-5" stroke-width="3.2"/>',
  cmf: '<path d="M4 12v-4M9 12v-6M14 12v-3M19 12v4M24 12v6M29 12v3M34 12v-3" stroke-width="3.2"/>',
  macd: '<path d="M2 16C10 16 16 8 24 9s10 6 14 4"/><path d="M2 14C10 15 16 11 24 12s10 4 14 3" opacity=".55"/><path d="M6 20v-2M12 20v-4M18 20v-1M24 20v1M30 20v2" opacity=".5"/>',
  stoch: '<path d="M2 17l8-10 7 8 8-9 13 10"/><path d="M2 14l9-6 8 8 8-6 11 8" opacity=".55"/>',
  atr: '<path d="M2 18l5-4 4 2 5-9 5 7 5-2 5-8 7 6"/>',
  obv: '<path d="M2 18l7-3 5-6 6 4 6-8 6 3 6-3"/>',
  volume: '<path d="M5 20v-6M11 20v-10M17 20v-5M23 20v-12M29 20v-7M35 20v-9" stroke-width="3.6"/>',
  liqmap: '<path d="M2 5h36M2 11h36M2 17h36" stroke-width="4" opacity=".28"/><path d="M12 11h20" stroke-width="4" opacity=".75"/>',
  vpvr: '<path d="M38 3h-16M38 7h-26M38 11h-30M38 15h-20M38 19h-10" stroke-width="2.6"/>',
  dchan: '<path d="M3 30 12 14" opacity=".55"/><path d="M12 10 37 17" stroke-dasharray="2 3"/><path d="M12 24 37 19" stroke-dasharray="2 3"/><path d="M12 10v14" opacity=".35" stroke-dasharray="1 3"/>',
  patterns: '<path d="M3 20 11 6l6 9 7-12 6 10 7-5"/><circle cx="11" cy="6" r="1.6" fill="currentColor"/><circle cx="24" cy="3" r="1.6" fill="currentColor"/>'
};
const indArt = (k, col) => (k = baseOf(k), IND_ART[k]) ? `<span class="ind-art" style="color:${col}"><svg viewBox="0 0 40 24" width="40" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IND_ART[k]}</svg></span>` : '';
const indicatorMeta = [
  ['ema20','EMA','Media móvil exponencial: cambia el período en el engrane (20 por defecto)','#f5c568'],
  ['ema50','EMA 50','Media móvil exponencial de 50 períodos','#6ca5f9'],
  ['sma200','SMA 200','Media móvil simple de 200 períodos','#b58dff'],
  ['bollinger','Bandas de Bollinger','20 períodos · 2 desviaciones','#a3b0c3'],
  ['rsi','RSI 14','Índice de fuerza relativa en panel inferior','#bb9cff'],
  ['wma20','WMA 20','Media móvil ponderada de 20 períodos','#4dd0e1'],
  ['vwap','VWAP','Precio medio ponderado por volumen, reinicia cada día UTC (solo intradía)','#ff8a65'],
  ['supertrend','Supertrend','ATR 10 · factor 3 · verde = alcista, rojo = bajista','#089981'],
  ['cross','Cruces EMA 20/50','Marca los cruces de la EMA 20 con la EMA 50','#f5c568'],
  ['ichimoku','Ichimoku Kinko Hyo','Tenkan, Kijun, nube (Senkou A/B) y Chikou','#2962ff'],
  ['psar','Parabolic SAR','Puntos de parada y reversa (paso 0.02, máx. 0.2)','#089981'],
  ['donchian','Canales de Donchian','Máximo y mínimo de N velas con línea media','#4dd0e1'],
  ['keltner','Canales de Keltner','EMA ± múltiplo del ATR','#f5c568'],
  ['adx','ADX / DMI','Fuerza de la tendencia con +DI y −DI en panel inferior','#f5c568'],
  ['cci','CCI','Índice de canal de materias primas en panel inferior','#4dd0e1'],
  ['willr','Williams %R','Oscilador −100 a 0 en panel inferior (−20 / −80)','#b58dff'],
  ['mfi','MFI','Índice de flujo de dinero (RSI con volumen) en panel inferior','#ff8a65'],
  ['roc','ROC','Tasa de cambio (%) en panel inferior','#6ca5f9'],
  ['stochrsi','Estocástico RSI','%K y %D del RSI en panel inferior','#548fff'],
  ['ao','Awesome Oscillator','Histograma SMA 5 − SMA 34 del punto medio','#089981'],
  ['cmf','Chaikin Money Flow','Flujo de dinero de Chaikin (20) en panel inferior','#2ec4b6'],
  ['derivs','Derivados en vivo','Funding, interés abierto, ratio long/short y prima junto al precio (futuros de Binance)','#f0b90b'],
  ['oi','Interés abierto','Contratos abiertos de futuros en USD, en panel inferior','#f0b90b'],
  ['funding','Funding','Tasa de financiamiento de cada 8 h (verde = largos pagan, rojo = cortos pagan)','#089981'],
  ['lsr','Ratio Long/Short','Cuentas en largo vs. en corto y posiciones de los top traders (1 = equilibrio)','#6ca5f9'],
  ['taker','Compra/venta agresiva','Volumen de órdenes a mercado: compradores menos vendedores (delta de futuros)','#2ec4b6'],
  ['macd','MACD 12 26 9','Línea, señal e histograma en panel inferior','#548fff'],
  ['stoch','Estocástico 14 3 3','%K y %D en panel inferior (niveles 20/80)','#548fff'],
  ['atr','ATR 14','Rango verdadero medio (Wilder) en panel inferior','#e07b53'],
  ['obv','OBV','Volumen en balance en panel inferior','#2ec4b6'],
  ['volume','Volumen','Barras de volumen por vela','#8294a8'],
  ['liqmap','Mapa de calor de liquidaciones','Zonas donde se estima que hay liquidaciones apalancadas (estilo CoinGlass): se calcula con el volumen de cada vela y varios apalancamientos; cuanto más claro, más liquidaciones esperadas','#f5d90a'],
  ['vpvr','Perfil de volumen de rango visible (VPVR)','Volumen por nivel de precio de las velas que ves en pantalla, con POC y área de valor; se recalcula al mover o hacer zoom','#2962ff'],
  ['dchan','Figuras dinámicas','Marca las figuras que se van formando: canales, rangos, triángulos ascendentes, descendentes, simétricos y expansivos, cuñas, banderas y banderines alcistas y bajistas, con su nombre. En ⚙ eliges cuáles mostrar (por defecto todas); se recalculan con cada vela y se quitan cuando el precio las rompe','#20bf9f'],
  ['patterns','Patrones (1-2-3, ABC, armónicos, chartistas, Elliott)','Detecta y dibuja sobre el gráfico el patrón que se está formando: 1-2-3, ABC, ABCD/Gartley/Bat/Butterfly/Crab/Cypher con zona de reversión, dobles techos y suelos, hombro-cabeza-hombro, triángulos, cuñas e impulsos de Elliott','#f5a623'],
  ['nnIa','Nova Nexus · Señales IA','BUY/SELL con score ★, cooldown y divergencias (v2.7)','#11cf77'],
  ['nnEma','Nova Nexus · EMA Cloud','Nube EMA 55 ± 0.6 ATR','#8a97b3'],
  ['nnTp','Nova Nexus · TP / SL','Niveles de la última señal (SL 1 · TP 1.5 / 2.5 / 4 ATR)','#ff9900'],
  ['nnSmc','Nova Nexus · Estructura SMC','BOS / CHoCH con barridos (swing, longitud 5)','#089981'],
  ['nnOb','Nova Nexus · Order Blocks','Order Blocks volumétricos con actividad compra/venta (últimos 5)','#f23645'],
  ['nnTrail','Nova Nexus · Smooth Trail','Trailing stop EMA 30 ± 2 ATR(20), suavizado 2 · verde alcista, morado bajista','#119c7e'],
  ['nnRev','Nova Nexus · Reversal Bands','SMA 70 ± 6/7/8 ATR(70): zonas de posible reversión','#f23645'],
  ['nnVP','Nova Nexus · Volume Profile','Perfil de volumen (25 filas, últimas 200 velas): nodos, sentimiento y zona POC en un margen a la derecha','#ffeb3b'],
  ['nnLiq','Nova Nexus · Liquidaciones','Niveles de liquidación 5x/10x/25x/50x/100x desde pivotes con filtro de volumen, y tabla de niveles activos','#22ab94'],
  ['nnLiqBars','Nova Nexus · Liquidaciones: velas lima','Opcional: colorea todas las velas de lima, como el barcolor del Pine al activar Liquidaciones (requiere Liquidaciones)','#00e676'],
  ['nnPiv','Nova Nexus · Pivots','Zigzag de pivotes (50), pivotes perdidos y niveles fantasma','#26a69a'],
  ['nnSR','Nova Nexus · Soporte y Resistencia','Cajas de soporte/resistencia con Break y Retest (pivotes de 20 velas)','#ff5252'],
  ['nnRules','Nova Nexus · Reglas','Panel de reglas de trading sobre el gráfico','#4361cf']
];
function ema(xs, n) {
  const out = Array(xs.length).fill(null); if (xs.length < n) return out;
  const k = 2 / (n + 1); let e = xs.slice(0, n).reduce((a, b) => a + b, 0) / n; out[n - 1] = e;
  for (let i = n; i < xs.length; i++) { e = xs[i] * k + e * (1 - k); out[i] = e; }
  return out;
}
function sma(xs, n) {
  const out = Array(xs.length).fill(null); let s = 0;
  for (let i = 0; i < xs.length; i++) { s += xs[i]; if (i >= n) s -= xs[i - n]; if (i >= n - 1) out[i] = s / n; }
  return out;
}
function rsi(xs, n = 14) {
  const out = Array(xs.length).fill(null); if (xs.length <= n) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= n; i++) { const d = xs[i] - xs[i - 1]; gain += Math.max(0, d); loss += Math.max(0, -d); }
  gain /= n; loss /= n; out[n] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = n + 1; i < xs.length; i++) {
    const d = xs[i] - xs[i - 1];
    gain = (gain * (n - 1) + Math.max(0, d)) / n; loss = (loss * (n - 1) + Math.max(0, -d)) / n;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}
function recalc() {
  const c = candles.map(x => x.c), n = c.length, bl = sp('bollinger', 'len'), bm = sp('bollinger', 'mult'), m = sma(c, bl);
  const up = Array(n).fill(null), lo = Array(n).fill(null);
  for (let i = bl - 1; i < n; i++) { let s = 0; for (let j = i - bl + 1; j <= i; j++) { const d = c[j] - m[i]; s += d * d; } const sd = Math.sqrt(s / bl); up[i] = m[i] + bm * sd; lo[i] = m[i] - bm * sd; }
  ind = {ema20: ema(c, sp('ema20', 'len')), ema50: ema(c, sp('ema50', 'len')), sma200: sma(c, sp('sma200', 'len')), bbU: up, bbL: lo, rsi: rsi(c, sp('rsi', 'len'))};
  ind.nn = null; calcNova(); calcExtra(); schedulePine();
}
/* Mapa de liquidaciones: se calcula con el interés abierto real de Binance Futures (cuándo entran y salen posiciones) y se guarda
   en caché: solo se rehace con una vela nueva, cuando la vela en vivo marca un máximo/mínimo nuevo (eso liquida bandas) o cada 15 s. */
let lmCache = null;
if (window.CCTLiqLive) CCTLiqLive.on(() => { if (state.indicators.liqmap && candles.length) scheduleRender(); });
function liqCalc(T, iv) {
  const n = candles.length, L = candles[n - 1], fs = dvSym(); let oiA = null;
  if (fs && window.CCTDerivs) { oiA = CCTDerivs.series(fs, iv, 'oi', candles); CCTDerivs.loadSeries(fs, iv, ['oi']); }
  const oiN = oiA ? oiA.reduce((a, v) => a + (v != null ? 1 : 0), 0) : 0;
  const k = `${state.symbol}|${state.interval}|${n}|${candles[0].t}|${sp('liqmap', 'rows')}|${oiN}|${L.h}|${L.l}`;
  if (lmCache && lmCache._k === k) return lmCache;
  if (lmCache && lmCache._k.split('|').slice(0, 6).join('|') === k.split('|').slice(0, 6).join('|')) { const age = Date.now() - lmCache._at; // misma vela: máximo un cálculo cada 2 s, y sin extremos nuevos aguanta 15 s
    if (age < 2000 || (age < 15000 && L.h <= lmCache._h && L.l >= lmCache._l)) return lmCache; }
  const m = T.liquidationHeatmap(candles, {rows: sp('liqmap', 'rows'), oi: oiN > 5 ? oiA : null});
  if (m) { m._k = k; m._at = Date.now(); m._h = L.h; m._l = L.l; m.src = oiN > 5 ? 'oi' : 'vol'; m.fs = fs; }
  return (lmCache = m);
}
const PANELS = ['macd', 'stoch', 'atr', 'obv', 'adx', 'cci', 'willr', 'mfi', 'roc', 'stochrsi', 'ao', 'cmf', 'oi', 'funding', 'lsr', 'taker'];
function calcExtra() { // indicadores de la fase 2: solo se calculan los activados
  const I = state.indicators, T = window.CCTIndicators, n = candles.length;
  if (!T || !n) return;
  const c = candles.map(x => x.c), iv = IV_MS[state.interval];
  ind.wma20 = I.wma20 ? T.wma(c, sp('wma20', 'len')) : null;
  for (const k of Object.keys(I)) { if (!isCopy(k)) continue; if (!I[k]) { ind[k] = null; continue; } const bs = baseOf(k); // copias del mismo indicador (EMA 2, SMA 2…)
    ind[k] = bs === 'ema20' ? ema(c, sp(k, 'len')) : bs === 'sma200' ? sma(c, sp(k, 'len')) : bs === 'wma20' ? T.wma(c, sp(k, 'len')) : bbands(c, sp(k, 'len'), sp(k, 'mult')); }
  ind.vwap = I.vwap ? T.vwap(candles, iv) : null;
  const st = I.supertrend ? T.supertrend(candles, sp('supertrend', 'len'), sp('supertrend', 'factor')) : null; ind.stUp = st && st.up; ind.stDn = st && st.dn; ind.stDir = st && st.dir;
  ind.cross = I.cross ? T.crosses(ind.ema20, ind.ema50) : null;
  ind.macd = I.macd ? T.macd(c, sp('macd', 'fast'), sp('macd', 'slow'), sp('macd', 'sig')) : null;
  ind.stoch = I.stoch ? T.stoch(candles, sp('stoch', 'k'), sp('stoch', 'ks'), sp('stoch', 'd')) : null;
  ind.atr = I.atr ? T.atr(candles, sp('atr', 'len')) : null;
  ind.obv = I.obv ? T.obv(candles) : null;
  ind.adx = I.adx ? T.adx(candles, sp('adx', 'len')) : null;
  ind.cci = I.cci ? T.cci(candles, sp('cci', 'len')) : null;
  ind.willr = I.willr ? T.willr(candles, sp('willr', 'len')) : null;
  ind.mfi = I.mfi ? T.mfi(candles, sp('mfi', 'len')) : null;
  ind.roc = I.roc ? T.roc(candles, sp('roc', 'len')) : null;
  ind.stochrsi = I.stochrsi ? T.stochRsi(candles, sp('stochrsi', 'rl'), sp('stochrsi', 'sl'), sp('stochrsi', 'ks'), sp('stochrsi', 'ds')) : null;
  ind.ao = I.ao ? T.awesome(candles, sp('ao', 'fast'), sp('ao', 'slow')) : null;
  ind.cmf = I.cmf ? T.cmf(candles, sp('cmf', 'len')) : null;
  dvCalc();
  ind.donchian = I.donchian ? T.donchian(candles, sp('donchian', 'len')) : null;
  ind.keltner = I.keltner ? T.keltner(candles, sp('keltner', 'len'), sp('keltner', 'mult'), sp('keltner', 'atr')) : null;
  ind.ichimoku = I.ichimoku ? T.ichimoku(candles, sp('ichimoku', 't'), sp('ichimoku', 'k'), sp('ichimoku', 'b')) : null;
  ind.psar = I.psar ? T.psar(candles, sp('psar', 'step'), sp('psar', 'max')) : null;
  const NP = novaP;
  ind.trail = I.nnTrail ? T.smoothTrail(candles, NP('trailLen'), NP('trailAtr'), NP('trailMult'), NP('trailSmooth')) : null;
  ind.rev = I.nnRev ? T.reversalBands(candles, NP('revLen')) : null;
  ind.sr = I.nnSR ? T.supportResistance(candles, {lookback: NP('srLookback'), retSince: NP('srSince'), retValid: NP('srLimit')}) : null;
  ind.piv = I.nnPiv ? T.pivots(candles, NP('pivLen')) : null;
  if (window.CCTLiqLive) CCTLiqLive.watch(I.liqmap && planOk('liq') && sp('liqmap', 'real') !== 'No' ? dvSym() : null); // liquidaciones reales: solo con el mapa encendido
  ind.lm = isTrad(state.symbol) ? null : I.liqmap && planOk('liq') && !RP.on() ? liqCalc(T, iv) : (I.liqmap && planOk('liq') ? T.liquidationHeatmap(candles, {rows: sp('liqmap', 'rows')}) : null);
  ind.liq = I.nnLiq ? T.liquidations(candles, iv, {lookback: NP('liqLookback')}) : null;
  ind.dch = I.dchan && planOk('proInd') && window.CCTChannels ? CCTChannels.detect(candles, {len: sp('dchan', 'len'), count: sp('dchan', 'count'), brk: sp('dchan', 'brk'), pole: sp('dchan', 'pole'), types: dchanTypes()}) : null;
  { const Q = k => sp('patterns', k); ind.pat = I.patterns && planOk('proInd') && window.CCTPatterns ? CCTPatterns.detect(candles, {len: Q('len'), dev: Q('dev'), tol: Q('tol') / 100, min: Q('min'), max: Q('max'), keep: Q('keep'), p123: Q('g123') === 'Sí', abc: Q('gabc') === 'Sí', harm: Q('gharm') === 'Sí', chart: Q('gchart') === 'Sí', ell: Q('gell') === 'Sí'}) : null; }
  ind.vp = I.nnVP ? T.volumeProfile(candles, {rows: NP('vpRows'), lookback: NP('vpLookback'), hiThr: NP('vpHi'), loThr: NP('vpLo')}) : null;
}
// Parámetros de Nova Nexus editables (misma presentación que la ventana de TradingView: grupos, filas y ayudas)
const NOVA_STRATS = {'Ninguna (usar módulos)': null, 'Mobile (IA + Smooth Trail + Reversal Bands)': ['nnIa', 'nnTrail', 'nnRev'], 'Cloud (IA + EMA Cloud + Volume Profile + S/R)': ['nnIa', 'nnEma', 'nnVP', 'nnSR'], 'SMC (IA + SMC + Pivots + Volume Profile)': ['nnIa', 'nnSmc', 'nnOb', 'nnPiv', 'nnVP']};
const NOVA_SCHEMA = [
  {key: 'emaLen', title: 'EMA Periodos', type: 'int', def: 55, min: 2, max: 500, group: 'EMA CLOUD'},
  {key: 'emaMult', title: 'Multiplicador ATR', type: 'float', def: 0.6, min: 0.1, max: 10, step: 0.1, group: 'EMA CLOUD'},
  {key: 'trailLen', title: 'Longitud EMA Base', type: 'int', def: 30, min: 2, max: 500, group: 'SMOOTH TRAIL'},
  {key: 'trailAtr', title: 'ATR Length', type: 'int', def: 20, min: 1, max: 500, group: 'SMOOTH TRAIL'},
  {key: 'trailMult', title: 'Multiplicador ATR', type: 'float', def: 2, min: 0.1, max: 20, step: 0.1, group: 'SMOOTH TRAIL'},
  {key: 'trailSmooth', title: 'Suavizado', type: 'int', def: 2, min: 1, max: 50, group: 'SMOOTH TRAIL'},
  {key: 'pivLen', title: 'Pivot Length', type: 'int', def: 50, min: 2, max: 200, group: 'PIVOTS (High/Low & Missed)'},
  {key: 'revLen', title: 'Length', type: 'int', def: 70, min: 2, max: 500, group: 'REVERSAL BANDS'},
  {key: 'smcLen', title: 'Longitud del swing', type: 'int', def: 5, min: 2, max: 50, group: 'MARKET STRUCTURE'},
  {key: 'smcWindow', title: 'Window', type: 'int', def: 500, min: 50, max: 1000, group: 'MARKET STRUCTURE', tooltip: 'Cantidad de velas recientes donde se busca la estructura.'},
  {key: 'smcSwing', title: 'Swing', type: 'int', def: 100, min: 10, max: 500, group: 'MARKET STRUCTURE'},
  {key: 'smcSweep', title: 'Build Sweep (x)', type: 'bool', def: true, group: 'MARKET STRUCTURE'},
  {key: 'obLast', title: 'Show Last', type: 'int', def: 5, min: 1, max: 20, group: 'VOLUMETRIC ORDER BLOCKS'},
  {key: 'obMiti', title: 'Mitigación', type: 'string', def: 'Close', options: ['Close', 'Wick', 'Avg'], group: 'VOLUMETRIC ORDER BLOCKS'},
  {key: 'vpRows', title: 'Number of Rows', type: 'int', def: 25, min: 5, max: 100, group: 'Volume Profile'},
  {key: 'vpLookback', title: 'Lookback Length', type: 'int', def: 200, min: 10, max: 1000, group: 'Volume Profile'},
  {key: 'vpHi', title: 'High Traded Nodes Threshold %', type: 'float', def: 53, min: 0, max: 100, group: 'Volume Profile'},
  {key: 'vpLo', title: 'Low Traded Nodes Threshold %', type: 'float', def: 37, min: 0, max: 100, group: 'Volume Profile'},
  {key: 'liqLookback', title: 'Lookback Period', type: 'int', def: 40, min: 5, max: 500, group: 'LIQUIDATIONS'},
  {key: 'srLookback', title: 'Lookback Range', type: 'int', def: 20, min: 2, max: 200, group: 'Support and Resistance'},
  {key: 'srSince', title: 'Bars Since Breakout', type: 'int', def: 2, min: 1, max: 50, group: 'Support and Resistance'},
  {key: 'srLimit', title: 'Retest Detection Limiter', type: 'int', def: 2, min: 1, max: 50, group: 'Support and Resistance'},
  {key: 'slMult', title: 'SL x ATR', type: 'float', def: 1, min: 0.1, max: 20, step: 0.1, group: 'IA Signals — TP / SL'},
  {key: 'tp1', title: 'TP1 x ATR', type: 'float', def: 1.5, min: 0.1, max: 50, step: 0.1, group: 'IA Signals — TP / SL'},
  {key: 'tp2', title: 'TP2 x ATR', type: 'float', def: 2.5, min: 0.1, max: 50, step: 0.1, group: 'IA Signals — TP / SL'},
  {key: 'tp3', title: 'TP3 x ATR', type: 'float', def: 4, min: 0.1, max: 50, step: 0.1, group: 'IA Signals — TP / SL'},
  {key: 'tpBars', title: 'Velas de vigencia TP / SL', type: 'int', def: 40, min: 5, max: 500, group: 'IA Signals — TP / SL'},
  {key: 'minScore', title: 'Score mínimo para mostrar señal', type: 'int', def: 1, min: 1, max: 5, group: 'IA Signals — Score'},
  {key: 'cooldown', title: 'Velas mínimas entre señales', type: 'int', def: 10, min: 0, max: 200, group: 'IA Signals — Cooldown'},
  {key: 'cdBoth', title: 'Cooldown compartido (BUY y SELL)', type: 'bool', def: false, group: 'IA Signals — Cooldown'},
  {key: 'cloudBull', title: 'EMA Cloud alcista', type: 'color', def: '#8c9bb933', group: 'COLORES Y OPACIDAD'},
  {key: 'cloudBear', title: 'EMA Cloud bajista', type: 'color', def: '#78828c33', group: 'COLORES Y OPACIDAD'},
  {key: 'cloudEdge', title: 'EMA Cloud bordes', type: 'color', def: '#c8d2e64d', group: 'COLORES Y OPACIDAD'},
  {key: 'trailBull', title: 'Smooth Trail alcista', type: 'color', def: '#119c7e', group: 'COLORES Y OPACIDAD'},
  {key: 'trailBear', title: 'Smooth Trail bajista', type: 'color', def: '#7c3cf3', group: 'COLORES Y OPACIDAD'},
  {key: 'revUp', title: 'Reversal Bands superior', type: 'color', def: '#f23645', group: 'COLORES Y OPACIDAD'},
  {key: 'revDn', title: 'Reversal Bands inferior', type: 'color', def: '#089981', group: 'COLORES Y OPACIDAD'},
  {key: 'revOp', title: 'Reversal Bands · opacidad %', type: 'int', def: 100, min: 0, max: 200, group: 'COLORES Y OPACIDAD'},
  {key: 'srSup', title: 'Soporte', type: 'color', def: '#ff5252', group: 'COLORES Y OPACIDAD'},
  {key: 'srRes', title: 'Resistencia', type: 'color', def: '#089981', group: 'COLORES Y OPACIDAD'},
  {key: 'srOp', title: 'Soporte/Resistencia · opacidad %', type: 'int', def: 100, min: 0, max: 300, group: 'COLORES Y OPACIDAD'},
  {key: 'vpHvc', title: 'Volume Profile · nodo de alto volumen', type: 'color', def: '#ffeb3b80', group: 'COLORES Y OPACIDAD'},
  {key: 'vpAvc', title: 'Volume Profile · nodo promedio', type: 'color', def: '#2962ff80', group: 'COLORES Y OPACIDAD'},
  {key: 'vpLvc', title: 'Volume Profile · nodo de bajo volumen', type: 'color', def: '#f2364580', group: 'COLORES Y OPACIDAD'},
  {key: 'vpBlc', title: 'Volume Profile · compras', type: 'color', def: '#26a69aff', group: 'COLORES Y OPACIDAD'},
  {key: 'vpBrc', title: 'Volume Profile · ventas', type: 'color', def: '#ef5350ff', group: 'COLORES Y OPACIDAD'},
  {key: 'vpOp', title: 'Volume Profile · opacidad %', type: 'int', def: 100, min: 0, max: 100, group: 'COLORES Y OPACIDAD'},
  {key: 'strat', title: 'Estrategia', type: 'string', def: 'Ninguna (usar módulos)', options: Object.keys(NOVA_STRATS), group: 'ESTRATEGIAS', tooltip: 'Como en el Pine original: Mobile / Cloud / SMC activan un conjunto fijo de módulos y desactivan el resto. «Ninguna» devuelve tus módulos.'},
  {key: 'rulesText', title: 'Texto de Reglas', type: 'string', def: '', group: 'REGLAS', tooltip: 'Una regla por línea separada con «|». Vacío = reglas por defecto.'}
];
const novaDef = k => { const e = NOVA_SCHEMA.find(x => x.key === k); return e ? e.def : undefined; };
function novaP(k) { const v = state.novaParams && state.novaParams[k]; const d = novaDef(k); if (k === 'rulesText') return v ? String(v).split('|').map(x => '• ' + x.trim().replace(/^•\s*/, '')).join('\n') : undefined; return v === undefined ? d : v; }
/* Ventanas de ajustes con vista previa en vivo: snap() copia lo que se puede cambiar y restore(copia) lo regresa si cancelas */
function liveCfg(c, snap, restore) {
  const s0 = snap(); let touched = false;
  c.onPreview = res => { touched = true; cfgLive = true; try { c.onApply(res); } finally { cfgLive = false; } };
  c.onCancel = () => { if (touched) try { restore(s0); } catch (e) { console.warn(e); } };
  return c;
}
const jcopy = o => o == null ? o : JSON.parse(JSON.stringify(o));
function openNovaDialog() {
  const mods = NOVA_GROUPS.flatMap(([t, ks]) => ks.map(k => ({key: 'mod:' + k, title: novaTitle(k), type: 'bool', def: NOVA_DEFAULT.includes(k), value: !!state.indicators[k], group: 'MÓDULOS (ON/OFF)', tooltip: novaDesc(k)})));
  const params = NOVA_SCHEMA.map(e => Object.assign({}, e, {value: state.novaParams[e.key] !== undefined ? state.novaParams[e.key] : e.def}));
  const values = {}; for (const i of mods.concat(params)) values[i.key] = i.value;
  CCTSettings.open(liveCfg({title: 'Nova Nexus', tabs: ['in'], note: 'Estos son los parámetros que el indicador ya permite cambiar. Para tener TODOS los parámetros del Pine original, pega su código en «Scripts de Pine».', inputs: mods.concat(params), values, plots: [], hlines: [], objects: [], shapes: [], onApply: res => {
    const get = i => res.inputs[i.key] !== undefined ? res.inputs[i.key] : i.def;
    const prevStrat = state.novaParams.strat, strat = NOVA_STRATS[get(params.find(p => p.key === 'strat'))];
    if (strat) {
      if (!prevStrat || !NOVA_STRATS[prevStrat]) state.novaSaved = Object.fromEntries(mods.map(i => [i.key.slice(4), !!get(i)]));
      for (const k of NN_KEYS) state.indicators[k] = strat.includes(k);
    } else if (prevStrat && NOVA_STRATS[prevStrat] && state.novaSaved) { for (const k of NN_KEYS) state.indicators[k] = !!state.novaSaved[k]; if (!novaOn()) NOVA_DEFAULT.forEach(k => state.indicators[k] = true); state.novaSaved = null; }
    else { for (const i of mods) state.indicators[i.key.slice(4)] = !!get(i); state.novaSaved = null; } const np = {}; for (const i of params) { const v = get(i); if (JSON.stringify(v) !== JSON.stringify(i.def)) np[i.key] = v; } state.novaParams = np;
    save(); renderIndicators(); countIndicators(); calcNova(); calcExtra(); scheduleRender(); toast('Configuración aplicada');
  }}, () => ({ind: jcopy(state.indicators), np: jcopy(state.novaParams), ns: jcopy(state.novaSaved)}),
  s0 => { state.indicators = s0.ind; state.novaParams = s0.np; state.novaSaved = s0.ns; renderIndicators(); countIndicators(); calcNova(); calcExtra(); scheduleRender(); }));
}
function calcNova() {
  const I = state.indicators;
  if (!window.NovaNexus || !candles.length || !(I.nnIa || I.nnEma || I.nnTp || I.nnRules || I.nnSmc || I.nnOb)) { ind.nn = null; return; }
  const NP = novaP;
  try { ind.nn = NovaNexus.compute(candles, {smc: !!(I.nnSmc || I.nnOb), emaLen: NP('emaLen'), emaMult: NP('emaMult'), minScore: NP('minScore'), cooldown: NP('cooldown'), cdBoth: NP('cdBoth'), slMult: NP('slMult'), tp1Mult: NP('tp1'), tp2Mult: NP('tp2'), tp3Mult: NP('tp3'), tpBars: NP('tpBars'), smcOpts: {mslen: NP('smcLen'), window: NP('smcWindow'), swingLimit: NP('smcSwing'), sweep: NP('smcSweep'), oblast: NP('obLast'), obmiti: NP('obMiti')}}); } catch (e) { ind.nn = null; console.warn('Nova Nexus:', e); }
}
const NN_KEYS = indicatorMeta.map(m => m[0]).filter(k => k.startsWith('nn')), novaOn = () => NN_KEYS.some(k => state.indicators[k]);
let indTab = 'std';
const indTabs = () => `<div class="ind-tabs"><button data-indtab="std" class="${indTab === 'std' ? 'active' : ''}">Gratuitos</button><button data-indtab="mine" class="${indTab === 'mine' ? 'active' : ''}">Mis indicadores</button></div>`;
const LEGACY_IND = ['ema50', 'sma200', 'wma20', 'cross']; // la lista muestra una sola EMA (con período editable); estos solo aparecen si ya los tenías encendidos
const indicatorRows = () => indBrowser();
const indicatorRowsOld = () => { document.body.dataset.indtab = indTab; return indTabs() + (indTab === 'std'
  ? indicatorMeta.filter(m => !m[0].startsWith('nn') && !(LEGACY_IND.includes(m[0]) && !state.indicators[m[0]])).map(([key, title, desc, col]) =>
    `<div class="setting-row ind-row">${indArt(key, col)}<div><b>${title}</b><small>${desc}</small></div><div class="script-btns">${STD_SCHEMA[key] ? `<button class="small-button" data-std-set="${key}" aria-label="Ajustes de ${title}">${I('gear', 16)}</button>` : ''}<button class="toggle ${state.indicators[key] ? 'on' : ''}" data-ind="${key}" aria-label="${title}" aria-pressed="${!!state.indicators[key]}"></button></div></div>`).join('')
  : catalogCards() + pineSection()); };
document.addEventListener('change', e => { const s = e.target.closest('[data-pine-pane]'); if (!s) return; const p = state.pine.find(x => x.sid === s.dataset.pinePane); if (!p) return; if (s.value) p.pane = s.value; else delete p.pane; save(); renderIndicators(); if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh(); scheduleRender(); });
document.addEventListener('click', e => { const t = e.target.closest('[data-indtab]'); if (!t) return; indTab = t.dataset.indtab; renderIndicators(); if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh(); });
function renderIndicators() { const l = $('#indicatorList'); if (l && !l.offsetParent) { if (l.firstChild) l.textContent = ''; return; } if (l) { /* la vista antigua está escondida: no se arma una segunda lista que nadie ve */ const sc = l.querySelector('.ib-list'), y = sc ? sc.scrollTop : 0; l.innerHTML = indicatorRows(); const n = l.querySelector('.ib-list'); if (n) n.scrollTop = y; } }

/* ───────── Explorador de indicadores (por categorías, con buscador) ───────── */
const IB_CATS = [['active', 'En el gráfico', '<path d="M4 19V5M4 19h16"/><path d="m7 15 4-4 3 3 5-6"/>'],
  ['com', 'Comunidad', '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.4 2.9-5 6-5s5.4 1.6 6 5"/><path d="M15.5 5.2a3 3 0 0 1 0 5.6M17.5 14.3c2 .6 3.2 2.2 3.5 4.7"/>'],
  ['free', 'Gratuitos de VORTEX', '<path d="M12 3 4 7v5c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V7z"/><path d="m9 12 2 2 4-4"/>'],
  ['trend', 'Tendencia', '<path d="M3 17 9 11l4 4 8-8"/><path d="M15 7h6v6"/>'],
  ['osc', 'Osciladores', '<path d="M2 12c2.5-6 5-6 7.5 0s5 6 7.5 0 3-4 5-2"/>'],
  ['volume', 'Volumen', '<path d="M5 20v-6M10 20V8M15 20v-9M20 20V4"/>'],
  ['volat', 'Volatilidad y canales', '<path d="M3 8c4-3 8 3 18-2M3 16c4-3 8 3 18-2"/>'],
  ['struct', 'Estructura y patrones', '<path d="M3 18 9 6l5 8 3-5 4 9"/>'],
  ['deriv', 'Derivados', '<path d="M3 17 8 12l4 3 4-6 5 4"/><circle cx="8" cy="12" r="1.4"/><circle cx="16" cy="9" r="1.4"/><path d="M3 21h18"/>'],
  ['pro', 'Pro de VORTEX', '<path d="M12 2.5c.7 6.2 3.3 8.8 9.5 9.5-6.2.7-8.8 3.3-9.5 9.5-.7-6.2-3.3-8.8-9.5-9.5 6.2-.7 8.8-3.3 9.5-9.5z"/>'],
  ['mine', 'Mis indicadores', '<path d="M4 4h10l6 6v10H4z"/><path d="M14 4v6h6"/>'],
  ['nova', 'Nova Nexus ©', '<path d="M12 2 14.6 9.4 22 12l-7.4 2.6L12 22l-2.6-7.4L2 12l7.4-2.6z"/>']];
const STD_CAT = {ema20: 'trend', ema50: 'trend', sma200: 'trend', wma20: 'trend', vwap: 'trend', supertrend: 'trend', cross: 'trend', ichimoku: 'trend', psar: 'trend',
  rsi: 'osc', macd: 'osc', stoch: 'osc', stochrsi: 'osc', cci: 'osc', willr: 'osc', roc: 'osc', ao: 'osc', volume: 'volume', obv: 'volume', mfi: 'volume', cmf: 'volume', vpvr: 'volume',
  bollinger: 'volat', donchian: 'volat', keltner: 'volat', atr: 'volat', adx: 'volat', dchan: 'volat', patterns: 'struct', liqmap: 'struct', derivs: 'deriv', oi: 'deriv', funding: 'deriv', lsr: 'deriv', taker: 'deriv'};
const FREE_GROUPS = ['trend', 'osc', 'volume', 'volat', 'struct'], IB_SUB = [...FREE_GROUPS, 'deriv']; // grupos (títulos) dentro de «Gratuitos de VORTEX»; no salen como botones
let ibCat = 'com', ibPicked = false, ibQ = '', ibCom = 'all'; // ibCom: filtro dentro de «Comunidad»
const ibIsCom = it => it.kind === 'free' && !!it.oss, ibOwn = it => (it.kind === 'std' || it.kind === 'free') && !it.oss && !isProItem(it), ibOrd = t => ibNorm(t).replace(/^[^a-z0-9]+/, '').replace(/^\d/, '~$&'); // Comunidad = indicadores de código abierto de otros autores
const ibNorm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const ibIc = d => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
function ibItems() {
  const out = [];
  for (const [key, title, desc, col] of indicatorMeta) { if (key.startsWith('nn') || (LEGACY_IND.includes(key) && !state.indicators[key])) continue; out.push({kind: 'std', key, title, desc, col, cat: STD_CAT[key] || 'trend', on: !!state.indicators[key], premium: key === 'liqmap', copyable: !!COPYABLE[key]});
    if (COPYABLE[key]) for (const k of copyKeys(key)) out.push({kind: 'std', key: k, title: stdName(k), desc: 'Copia: tiene su propia configuración', col: sp(k, 'color'), cat: STD_CAT[key] || 'trend', on: true, copy: true}); }
  for (const f of window.CCTFree || []) { const p = state.pine.find(x => x.sid === 'free:' + f.id); out.push({kind: 'free', key: f.id, sid: 'free:' + f.id, title: f.name, desc: f.oss ? f.desc.replace(/ · código abierto.*$/, '') : f.desc, col: f.col, art: f.art, cat: f.cat, kw: f.kw, pic: !!f.oss, oss: f.oss || null, on: !!(p && p.on), p}); }
  for (const c of window.CCTCatalog || []) { const p = catPineOf(c); out.push({kind: 'cat', c, title: nnName(c.name), desc: c.desc, cat: 'nova', on: !!(p && p.on)}); }
  for (const x of userScripts()) { const p = state.pine.find(q => q.sid === x.id); out.push({kind: 'mine', x, title: x.name, desc: '', cat: 'mine', on: !!(p && p.on), p}); }
  return out;
}
const codeBtn = (t, id, n) => codeOk(t, id) ? `<button class="ib-ib" data-code="${esc(id)}" data-code-t="${t}" title="Ver código" aria-label="Ver código de ${esc(n)}">${ibIc(IC_CODE)}</button>` : '';
const ibBy = o => `<span class="ib-by"><button type="button" data-ib-by="${esc(o.author)}" title="Ver todo lo de ${esc(o.author)}">${esc(o.author)}</button><i>${esc(o.license)}</i><a href="${esc(o.url)}" target="_blank" rel="noopener noreferrer">Fuente</a></span>`; // autor (toca para ver todo lo suyo), licencia y código de origen
function ibCard(it) {
  const tog = (attr, on, t) => `<button class="toggle ${on ? 'on' : ''}" ${attr} aria-label="${esc(t)}" aria-pressed="${!!on}"></button>`;
  if (it.kind === 'std') return `<div class="ib-card ${it.on ? 'on' : ''}"${it.key === 'liqmap' ? ' data-pl="inf"' : PLUS_IND.includes(it.key) ? ' data-pl="plus"' : ''}>${indArt(it.key, it.col)}<div class="ib-t"><b>${esc(it.title)}${it.premium ? ' <span class="prem-tag"><svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>PRO</span>' : ''}</b><small>${esc(it.desc)}</small></div><div class="ib-act">${it.copyable ? `<button class="ib-ib ib-copy" data-std-copy="${it.key}" title="Agregar otra ${esc(COPYABLE[it.key])} al gráfico" aria-label="Agregar otra ${esc(COPYABLE[it.key])}">${I('plus', 15)}</button>` : ''}${STD_SCHEMA[it.key] ? `<button class="ib-ib" data-std-set="${it.key}" aria-label="Ajustes de ${esc(it.title)}">${I('gear', 15)}</button>` : ''}${codeBtn('std', it.key, it.title)}${tog(`data-ind="${it.key}"`, it.on, it.title)}</div></div>`;
  if (it.kind === 'free') return `<div class="ib-card${it.pic ? ' pic' : ''} ${it.on ? 'on' : ''}"${PLUS_FREE.includes(it.key) ? ' data-pl="plus"' : ''}>${it.pic ? `<span class="ib-pic"><img src="oss/p/${esc(it.key)}.webp" alt="" loading="lazy" decoding="async" width="88" height="50"></span>` : indArt(it.art, it.col)}<div class="ib-t"><b>${esc(it.title)}</b><small>${esc(it.desc)}</small>${it.oss ? ibBy(it.oss) : ''}</div><div class="ib-act">${it.p ? `<button class="ib-ib" data-pine-set="${it.sid}" aria-label="Ajustes de ${esc(it.title)}">${I('gear', 15)}</button>` : ''}${codeBtn('pine', it.sid, it.title)}${tog(`data-free="${it.key}"`, it.on, it.title)}</div></div>`;
  if (it.kind === 'cat') return catalogCards([it.c]);
  const x = it.x, p = it.p, r = p && pineRes[p.sid]; let st = `${x.lines} líneas · ${Math.max(1, Math.round(x.size / 1024))} KB`;
  if (p && p.on && r && !r.ok) st = `<span class="pine-err">Error${r.error.line ? ' · línea ' + r.error.line : ''}: ${esc(r.error.msg)}</span>`;
  else if (p && p.on && r && r.ok) { const u = r.warnings.filter(w => w.level === 'unsupported').length; st += u ? ` · <span class="pine-warn">${u} parte(s) sin soporte</span>` : ' · <span class="ib-okt">funcionando</span>'; }
  else if (p && p.on && !r) st += ' · calculando…';
  const bad = (p && r && (!r.ok || r.warnings.some(w => w.level === 'unsupported'))) || scriptPrev(x) === 'err';
  return `<div class="ib-card mine ${it.on ? 'on' : ''}"><div class="ib-thumb">${prevImg(x)}</div><div class="ib-t"><b>${esc(nnName(x.name))}</b><small>${st}</small>
    <div class="ib-btns">${p ? `<button class="ib-pill" data-pine-set="${x.id}">${I('gear', 13)} Ajustes</button><button class="ib-pill" data-pine-del="${x.id}">Quitar del gráfico</button>` : `<button class="ib-pill main" data-pine-add="${x.id}">＋ Al gráfico</button>`}${bad ? `<button class="ib-pill warn" data-pine-conv="${x.id}">${I('wrench', 13)} Convertir de nuevo</button>` : ''}${codeOk('pine', x.id) ? `<button class="ib-pill" data-code="${x.id}">${ibIc(IC_CODE).replace(/17/g, '13')} Código</button>` : ''}<button class="ib-pill del" data-ib-del="${x.id}" aria-label="Eliminar ${esc(x.name)}">${I('trash', 13)}</button></div></div>${p ? `<div class="ib-act">${tog(`data-pine-tog="${x.id}"`, p.on, x.name)}</div>` : ''}</div>`;
}
const isProItem = it => (it.kind === 'std' && (it.key === 'liqmap' || PLUS_IND.includes(it.key))) || (it.kind === 'free' && PLUS_FREE.includes(it.key)); // pestaña «Pro»: los indicadores premium que no son Nova Nexus
/* Con cientos de indicadores, la lista pinta 40 y agrega más al acercarse al final (abrir el panel sigue siendo inmediato) */
const IB_STEP = 40; let ibMax = IB_STEP, ibAll = null; // ibAll: lista completa que se está paginando (para agregar solo lo que sigue)
const ibMore = left => left > 0 ? `<button class="ib-more" data-ib-more="1">Mostrar más (${left})</button>` : '';
const ibPage = a => (ibAll = a, a).slice(0, ibMax).map(ibCard).join('') + ibMore(a.length - ibMax);
const IB_OSS = '<a class="ib-oss" href="oss-creditos.txt" target="_blank" rel="noopener">Autores y licencias de los indicadores de código abierto</a>';
function ibFind(all, q) { // todas las palabras, en cualquier orden; primero los que las traen en el nombre
  const w = q.split(/\s+/).filter(Boolean), out = [];
  for (const it of all) { const t = ibNorm(it.title); if (w.every(x => t.includes(x))) { out.push([t.startsWith(q) ? 0 : 1, it]); continue; } const f = t + ' ' + ibNorm(it.desc + ' ' + (it.kw || '') + (it.oss ? ' ' + it.oss.author : '')); if (w.every(x => f.includes(x))) out.push([2, it]); }
  return out.sort((a, b) => a[0] - b[0]).map(x => x[1]);
}
/* La lista NUNCA se vuelve a crear entera mientras está abierta: antes, cada recálculo de un indicador con el precio en vivo (y cada tramo nuevo al bajar)
   la destruía y la armaba otra vez, con sus imágenes, y por eso se trababa al desplazarse. ibPut compara tarjeta por tarjeta y cambia solo la que cambió. */
const ibKids = html => { const t = document.createElement('template'); t.innerHTML = html; return [...t.content.children]; };
function ibPut(l, html) {
  if (l._h === html && l._k && l._k.length === l.children.length) return;
  const nw = ibKids(html), k = nw.map(x => x.outerHTML), old = l._k; l._h = html; l._k = k;
  if (!old || old.length !== l.children.length) { l.replaceChildren(...nw); return; }
  const cur = [...l.children];
  if (old.length === k.length) { nw.forEach((x, i) => { if (old[i] === k[i]) return; const c = cur[i];
    if (!/^(ib-card|nova-card)/.test(x.className) || c.tagName !== x.tagName || c.dataset.pl !== x.dataset.pl) { c.replaceWith(x); return; }
    const gx = ['gx-lock', 'gx-hide'].filter(q => c.classList.contains(q)); c.className = x.className; if (gx.length) c.classList.add(...gx); c.replaceChildren(...x.childNodes); }); return; } // la misma caja con contenido nuevo: conserva su alto y la lista no brinca
  let i = 0, a = old.length, b = k.length; while (i < a && i < b && old[i] === k[i]) i++; while (a > i && b > i && old[a - 1] === k[b - 1]) { a--; b--; }
  const ref = cur[a] || null; for (let j = i; j < a; j++) cur[j].remove(); for (let j = i; j < b; j++) l.insertBefore(nw[j], ref);
}
const ibFresh = l => { l._k = null; ibPut(l, ibList()); l.scrollTop = 0; }; // otra categoría, filtro o búsqueda: desde arriba
function ibGrow(l) { // agrega solo las tarjetas que siguen
  const m = l && l.querySelector('.ib-more'); if (!m) return; const from = ibMax; ibMax += IB_STEP; const i = l._k ? [...l.children].indexOf(m) : -1;
  if (!ibAll || i < 0 || l._k.length !== l.children.length) { ibPut(l, ibList()); return; }
  const nw = ibKids(ibAll.slice(from, ibMax).map(ibCard).join('') + ibMore(ibAll.length - ibMax)); l._k.splice(i, 1, ...nw.map(x => x.outerHTML)); l._h = ''; m.replaceWith(...nw);
}
document.addEventListener('scroll', e => { const l = e.target; if (l && l.classList && l.classList.contains('ib-list') && l.scrollTop + l.clientHeight > l.scrollHeight - 1400) ibGrow(l); }, {capture: true, passive: true});
document.addEventListener('click', e => { const b = e.target.closest('[data-ib-more]'); if (b) ibGrow(b.closest('.ib-list')); });
function ibList() {
  ibAll = null;
  const all = ibItems(), q = ibNorm(ibQ).trim(), sec = (t, a) => a.length ? `<div class="ib-sec">${t}</div>${a.map(ibCard).join('')}` : '';
  if (q) { const hit = ibFind(all, q); return hit.length ? `<div class="ib-sec">${hit.length} resultado${hit.length === 1 ? '' : 's'}</div>` + ibPage(hit) : `<div class="ib-empty">Nada coincide con «${esc(ibQ)}».<br>¿Lo tienes en TradingView? Importa su código Pine y se convierte aquí.</div>`; }
  if (ibCat === 'pro') return `<div class="ib-sec">Pro de VORTEX<span class="ib-lockt"> · se desbloquean con Plus</span></div>` + all.filter(isProItem).map(ibCard).join('');
  if (ibCat === 'active') { const on = all.filter(it => it.on); return on.length ? on.map(ibCard).join('') : '<div class="ib-empty">No tienes indicadores en el gráfico.<br>Elige uno en «Comunidad», «Gratuitos de VORTEX» o «Mis indicadores».</div>'; }
  if (ibCat === 'com') { const c = all.filter(ibIsCom), a = c.filter(it => ibCom === 'all' || it.cat === ibCom).map(it => [ibOrd(it.title), it]).sort((x, y) => x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0).map(x => x[1]);
    return `<div class="ib-com"><p>Indicadores de código abierto hechos por ${new Set(c.map(it => it.oss.author)).size} desarrolladores. Cada uno es de su autor y conserva su licencia.</p><div class="ib-chips" role="group" aria-label="Filtrar Comunidad">${[['all', 'Todos'], ...FREE_GROUPS.map(g => [g, IB_CATS.find(q => q[0] === g)[1]])].map(([k, t]) => `<button type="button" data-ibcom="${k}" class="${ibCom === k ? 'on' : ''}" aria-pressed="${ibCom === k}">${t} <em>${k === 'all' ? c.length : c.filter(it => it.cat === k).length}</em></button>`).join('')}</div></div>` + ibPage(a) + IB_OSS; }
  if (ibCat === 'free') { let left = ibMax, tot = 0; const out = IB_SUB.map(g => { const a = all.filter(it => ibOwn(it) && it.cat === g), k = Math.max(0, left); tot += a.length; left -= a.length; return sec(IB_CATS.find(c => c[0] === g)[1], a.slice(0, k)); }).join(''); return out + ibMore(tot - ibMax); }
  if (ibCat === 'mine') { const m = all.filter(it => it.kind === 'mine'); return `<div class="ib-import"><div><b>Importa tus indicadores de TradingView</b><small>Pega el código Pine o sube el archivo: se convierte, se prueba en tus velas y se corrige solo si hace falta. Queda guardado en tu cuenta con su imagen.</small></div><div class="ib-btns"><button class="ib-pill main" data-pine-new="1">${I('clipboard', 13)} Pegar código</button><button class="ib-pill" data-ib-file="1">Subir archivo .pine</button></div></div>` + (m.length ? m.map(ibCard).join('') : '<div class="ib-empty">Aún no tienes scripts propios.</div>'); }
  return ibPage(all.filter(it => it.cat === ibCat));
}
const ibCounts = () => { const all = ibItems(); return c => c === 'pro' ? all.filter(isProItem).length : c === 'active' ? all.filter(i => i.on).length : c === 'com' ? all.filter(ibIsCom).length : c === 'free' ? all.filter(ibOwn).length : all.filter(i => i.cat === c).length; };
function indBrowser() {
  const n = ibCounts();
  return `<div class="ib"><div class="ib-top"><label class="ib-search">${ibIc('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>')}<input id="ibQ" type="search" placeholder="Buscar indicador…" autocomplete="off" value="${esc(ibQ)}"></label><button class="ib-new alt" data-code-open="1" title="Editor de código">${ibIc(IC_CODE)}<span>Editor</span></button><button class="ib-new" data-pine-new="1">${ibIc('<path d="M12 5v14M5 12h14"/>')}<span>Importar Pine</span></button></div>
    <div class="ib-main"><nav class="ib-cats" aria-label="Categorías">${IB_CATS.filter(c => !IB_SUB.includes(c[0])).map(([k, t, ic]) => `<button data-ibcat="${k}" class="${ibCat === k && !ibQ ? 'on' : ''}">${ibIc(ic)}<span>${t}</span><em>${n(k)}</em></button>`).join('')}</nav><div class="ib-list">${ibList()}</div></div></div>`;
}
document.addEventListener('input', e => { if (e.target.id !== 'ibQ') return; ibQ = e.target.value; ibMax = IB_STEP; const l = e.target.closest('.ib').querySelector('.ib-list'); if (l) ibFresh(l); e.target.closest('.ib').querySelectorAll('[data-ibcat]').forEach(b => b.classList.toggle('on', !ibQ && b.dataset.ibcat === ibCat)); });
document.addEventListener('click', e => {
  const g = e.target.closest('[data-ibcom]'); if (g) { ibCom = g.dataset.ibcom; ibMax = IB_STEP; const l = g.closest('.ib-list'), x = g.parentNode.scrollLeft; ibFresh(l); l.querySelector('.ib-chips').scrollLeft = x; return; }
  const by = e.target.closest('[data-ib-by]'); if (by) { const box = by.closest('.ib'), qi = box && box.querySelector('#ibQ'); if (qi) { qi.value = by.dataset.ibBy; qi.dispatchEvent(new Event('input', {bubbles: true})); } return; }
  const c = e.target.closest('[data-ibcat]'); if (c) { ibCat = c.dataset.ibcat; ibPicked = true; ibQ = ''; ibMax = IB_STEP; const box = c.closest('.ib'); const qi = box.querySelector('#ibQ'); if (qi) qi.value = ''; box.querySelectorAll('[data-ibcat]').forEach(b => b.classList.toggle('on', b === c)); ibFresh(box.querySelector('.ib-list')); return; }
  const f = e.target.closest('[data-free]'); if (f) { const sid = 'free:' + f.dataset.free, p = state.pine.find(x => x.sid === sid); if (p) { if (!p.on && pineFull()) return; p.on = !p.on; } else { if (pineFull()) return; state.pine.push({sid, on: true, inputs: {}}); } save(); countIndicators(); pineKey = ''; schedulePine(); renderIndicators(); if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh(); scheduleRender(); return; }
  const cv = e.target.closest('[data-pine-conv]'); if (cv) { const x = scripts.find(y => y.id === cv.dataset.pineConv); if (x && window.CCTConvert) { closeSheet(); if (!candles.length) { toast('Abre un gráfico y espera a que carguen las velas'); return; } CCTConvert.open(x.code, x.name, {replaceId: x.id}); } return; }
  const fl = e.target.closest('[data-ib-file]'); if (fl) { $('#scriptFile').click(); return; }
  const d = e.target.closest('[data-ib-del]'); if (d) { const x = scripts.find(y => y.id === d.dataset.ibDel); if (x) vxAsk({title: '¿Eliminar este indicador?', text: `«${x.name}» se quita de tus indicadores.`, ok: 'Eliminar', danger: true, always: true}).then(y => { if (!y) return; scripts = scripts.filter(y2 => y2.id !== x.id); state.pine = state.pine.filter(q => q.sid !== x.id); delete pineRes[x.id]; save(); saveScripts(); renderScripts(); countIndicators(); scheduleRender(); ibRefresh(); }); }
});
function ibRefresh() { const sl = $('#sheetList'); if (sheetMode !== 'indicators' || !sl || !$('#sheet').classList.contains('open')) return; const l = sl.querySelector('.ib-list'); if (!l) { sl.innerHTML = indBrowser(); return; }
  const y = l.scrollTop, n = ibCounts(); ibPut(l, ibList()); if (l.scrollTop !== y) l.scrollTop = y; // el buscador conserva lo escrito y el foco
  sl.querySelectorAll('[data-ibcat]').forEach(b => { const e = b.querySelector('em'), t = String(n(b.dataset.ibcat)); if (e && e.textContent !== t) e.textContent = t; b.classList.toggle('on', !ibQ && b.dataset.ibcat === ibCat); });
}
function syncLiqBtn() { const b = $('#liqBtn'); if (!b) return; const on = !!state.indicators.liqmap; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }
{ const b = $('#liqBtn'); if (b) b.addEventListener('click', () => { state.indicators.liqmap = !state.indicators.liqmap; if (state.stdHide) delete state.stdHide.liqmap; save(); renderIndicators(); countIndicators(); if (candles.length) { calcNova(); calcExtra(); } scheduleRender(); toast(state.indicators.liqmap ? 'Heatmap de liquidaciones activado (estimado)' : 'Heatmap de liquidaciones apagado'); }); }
document.addEventListener('click', e => { // «＋» en EMA, SMA, WMA y Bollinger: agrega otra copia con su propia configuración
  const b = e.target.closest('[data-std-copy]'); if (!b) return; e.stopPropagation();
  const k = addCopy(b.dataset.stdCopy); if (!k) return;
  save(); renderIndicators(); countIndicators(); if (candles.length) calcExtra(); if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh(); scheduleRender();
  toast(`${stdName(k)} agregada · cámbiale el período o el color con el engrane`);
});
function countIndicators() { syncLiqBtn(); const n = indCount() + (novaOn() ? 1 : 0), lim = indLimit(); $('#indicatorCount').textContent = n ? `Indicadores (${Number.isFinite(lim) ? n + '/' + lim : n})` : 'Indicadores'; } // el número incluye tus propios indicadores (el volumen no cuenta)
document.addEventListener('click', e => {
  const b = e.target.closest('[data-ind]'); if (!b) return;
  if (isCopy(b.dataset.ind)) removeCopy(b.dataset.ind); else { if (!state.indicators[b.dataset.ind] && b.dataset.ind !== 'derivs' && b.dataset.ind !== 'volume' && !indRoom()) return; state.indicators[b.dataset.ind] = !state.indicators[b.dataset.ind]; if (state.stdHide) delete state.stdHide[b.dataset.ind]; }
  save(); renderIndicators(); countIndicators(); if (candles.length) { calcNova(); calcExtra(); }
  if (/^(derivs|oi|funding|lsr|taker)$/.test(b.dataset.ind)) dvRefresh(true);
  if (['indicators', 'novaSet'].includes(sheetMode) && $('#sheet').classList.contains('open')) renderSheet();
  scheduleRender();
});

/* ───────── Hojas inferiores (activo / añadir / dibujar / indicadores) ───────── */
function openSheet(mode = 'select') {
  if (mode === 'select' || mode === 'add') { sheetMode = mode; openSym(mode); return; }
  sheetMode = mode; $('#sheet').dataset.mode = mode;
  $('#sheetTitle').textContent = {add: 'Añadir a seguimiento', tools: 'Herramientas de dibujo', indicators: 'Indicadores', select: 'Seleccionar activo', script: 'Código del script', paste: 'Pegar script de Pine', pine: 'Convertir script de Pine', pineSet: 'Script de Pine', novaSet: 'Nova Nexus'}[mode];
  $('#sheetSearch').style.display = ['tools', 'indicators', 'paste', 'pine', 'pineSet', 'novaSet'].includes(mode) ? 'none' : 'block';
  $('#sheetSearch').value = '';
  uiHold(450); renderSheet(); $('#sheetBackdrop').classList.add('open'); $('#sheet').classList.add('open'); /* primero el contenido y luego la animación: así arranca completa */ if (['add', 'select'].includes(mode)) loadSheetUniverse();
}
function closeSheet() { uiHold(350); $('#sheetBackdrop').classList.remove('open'); $('#sheet').classList.remove('open'); closeSym(); }
/* ───────── Catálogo de herramientas de dibujo (estilo TradingView) ─────────
   Cada grupo = un botón en la barra izquierda (escritorio) y una sección en la hoja «Dibujar» (móvil).
   Herramienta: [clave, nombre, ayuda, icono SVG] */
const SV = (inner, s = 22) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const DOT = (x, y) => `<circle cx="${x}" cy="${y}" r="1.7" fill="currentColor" stroke="none"/>`;
const IC = {
  cursor: '<path d="m6 4 12 7-5.2 1.6L11 18z"/>',
  trend: '<path d="M5 19 19 5"/>' + DOT(5, 19) + DOT(19, 5),
  ray: DOT(5, 18) + '<path d="M5 18 21 6M17 5.5 21 6l-1.3 4"/>',
  info: '<path d="M4 18 15 7"/><rect x="11" y="11" width="9" height="7" rx="1.5"/><path d="M13 14.5h5"/>',
  extended: '<path d="M3 21 21 3"/>' + DOT(9, 15) + DOT(15, 9),
  angle: '<path d="M4 19h16M4 19 17 8M12 19a8 8 0 0 0-2.4-5.6"/>',
  horizontal: '<path d="M3 12h18"/>' + DOT(12, 12),
  hray: DOT(5, 12) + '<path d="M5 12h16M17 8.5l4 3.5-4 3.5"/>',
  vertical: '<path d="M12 3v18"/>' + DOT(12, 12),
  crossline: '<path d="M3 12h18M12 3v18"/>' + DOT(12, 12),
  channel: '<path d="M4 14 18 4M6 20 20 10"/>',
  pitchfork: '<path d="M4 20l6-8M10 12 21 6M10 12h11M10 12l11 7"/>',
  fib: '<path d="M3 5h18M3 10h18M3 14h18M3 19h18"/><path d="m6 19 12-14" stroke-dasharray="2 2"/>',
  fibext: '<path d="M3 6h18M3 11h18M3 16h18"/><path d="m5 20 4-11 4 6" />',
  fibtime: '<path d="M4 4v16M8 4v16M13 4v16M21 4v16"/>',
  fibfan: '<path d="M4 20 20 4M4 20 20 9M4 20 20 14M4 20h16"/>',
  fibcircle: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="9"/>',
  xabcd: '<path d="m3 18 4-12 5 9 4-8 5 11"/>',
  abcd: '<path d="M4 18 9 7l6 8 5-9"/>',
  trianglep: '<path d="M3 6l18 4M3 18l18-4M3 6v12"/>',
  hs: '<path d="m2 17 4-7 3 5 3-10 3 10 3-5 4 7"/>',
  impulse: '<path d="m3 20 4-8 2 3 6-10 2 4 5-5"/>',
  abc: '<path d="m4 6 5 12 4-8 7 10"/>',
  long: '<rect x="5" y="4" width="14" height="8" fill="currentColor" fill-opacity=".25"/><rect x="5" y="12" width="14" height="6"/>',
  short: '<rect x="5" y="6" width="14" height="6"/><rect x="5" y="12" width="14" height="8" fill="currentColor" fill-opacity=".25"/>',
  measure: '<path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3"/>',
  pricerange: '<path d="M12 4v16M9 7l3-3 3 3M9 17l3 3 3-3M5 4h14M5 20h14"/>',
  daterange: '<path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3M4 5v14M20 5v14"/>',
  brush: '<path d="m4 20 1-4L16 5l3 3L8 19zM14 7l3 3"/>',
  highlighter: '<path d="m5 17 3-1 9-9-2-2-9 9zM13 5l6 6M4 21h8"/>',
  ghost: '<path d="M4 17c2.5-5 5-1.5 8-5.5s4.5-5.5 8-6"/><path d="M4 21h2.5M9.5 21h2M15 21h1.2M19 21h.6" opacity=".55"/><path d="M18.5 3.2l.45 1.35 1.35.45-1.35.45-.45 1.35-.45-1.35-1.35-.45 1.35-.45z" fill="currentColor" stroke="none"/>',
  ruler: '<rect x="2.5" y="7.5" width="19" height="9" rx="2"/><path d="M6.5 7.5v3M10 7.5v4.5M13.5 7.5v3M17 7.5v4.5"/>',
  rect: '<rect x="4" y="6" width="16" height="12" rx="1"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6"/>',
  triangle: '<path d="M12 4 21 19H3z"/>',
  text: '<path d="M5 6V4h14v2M12 4v16M9 20h6"/>',
  note: '<path d="M4 5h16v11H11l-4 4v-4H4z"/>',
  label: '<path d="M3 12 8 6h13v12H8z"/>',
  arrow: '<path d="M5 19 19 5M10 5h9v9"/>',
  arrowup: '<path d="M12 20V6M6 12l6-6 6 6"/>',
  arrowdown: '<path d="M12 4v14M6 12l6 6 6-6"/>',
  marker: '<path d="M12 21 6 11a6 6 0 1 1 12 0z"/><circle cx="12" cy="10" r="2"/>',
  regression: '<path d="M3 17 21 7M3 11 21 1M3 23 21 13" opacity=".9"/>',
  cyclic: '<path d="M5 4v16M10 4v16M15 4v16M20 4v16"/>',
  sinewave: '<path d="M2 12c3-9 5-9 8 0s5 9 8 0 3-5 4-4"/>',
  gannfan: '<path d="M4 20 20 4M4 20 20 9M4 20 20 14M4 20 14 4M4 20 9 4M4 20h16"/>',
  gannbox: '<rect x="4" y="4" width="16" height="16"/><path d="M4 4 20 20M20 4 4 20M12 4v16M4 12h16"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  diamond: '<path d="M12 3 21 12 12 21 3 12z"/>',
  parallelogram: '<path d="M7 6h14l-4 12H3z"/>',
  callout: '<path d="M4 4h12v8H9l-3 3v-3H4z"/><path d="M13 12l6 7"/>',
  flag: '<path d="M6 21V4M6 4h12l-3 4 3 4H6"/>',
  check: '<path d="m4 12.5 5 5L20 6.5"/>',
  xmark: '<path d="M6 6l12 12M18 6 6 18"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  arrowleft: '<path d="M20 12H5M11 6l-6 6 6 6"/>',
  arrowright: '<path d="M4 12h15M13 6l6 6-6 6"/>',
  fibchannel: '<path d="M3 13 15 3M3 17.5 19 4.5M5 20.5 21 7.5M10 21l11-9" />',
  abcde: '<path d="M3 5l4 13 4-10 3.5 8 3-5.5 3.5 3"/>',
  doublep: '<path d="M3 19 7.5 6 12 14l4.5-8L21 19"/><path d="M3 14h18" stroke-dasharray="2 2.5"/>',
  demand: '<rect x="3" y="14" width="18" height="6" rx="1"/><path d="M12 11V3.5M8.5 7 12 3.5 15.5 7"/>',
  supply: '<rect x="3" y="4" width="18" height="6" rx="1"/><path d="M12 13v7.5M8.5 17l3.5 3.5 3.5-3.5"/>',
  avwap: '<path d="M5 17c4-1 5-7 9-7 3 0 4 1.5 7-3"/><circle cx="5" cy="17" r="2"/><path d="M5 15V4" stroke-dasharray="2 2.5"/>',
  rangevp: '<path d="M4 3v18M20 3v18" stroke-dasharray="2 2.5"/><path d="M4 6h5M4 10h11M4 14h8M4 18h4" stroke-width="2.6"/>',
  path: '<path d="m4 18 5-8 5 5 6-10"/>' + DOT(4, 18) + DOT(9, 10) + DOT(14, 15) + '<path d="M16 5h4v4"/>',
  curve: '<path d="M4 19C6 6 13 4 20 6"/>' + DOT(4, 19) + DOT(20, 6),
  pricenote: '<path d="M5 19 11 12"/>' + DOT(5, 19) + '<rect x="9" y="5" width="12" height="7" rx="1.5"/><path d="M12 8.5h6"/>',
  signbuy: '<path d="M12 3.5 15.5 8H20a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h4.5z"/><path d="M9 14h6M12 11v6"/>',
  signsell: '<path d="M12 20.5 8.5 16H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-4.5z"/><path d="M9 10h6"/>',
  num: '<circle cx="12" cy="12" r="8.5"/><path d="M10 9.5 12.5 8v8"/>',
  emoji: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 14.2a4.2 4.2 0 0 0 7 0"/><circle cx="9" cy="9.8" r="1" fill="currentColor" stroke="none"/><circle cx="15" cy="9.8" r="1" fill="currentColor" stroke="none"/>',
  starfill: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" fill="currentColor"/>',
  magnet: '<path d="M6 4v8a6 6 0 0 0 12 0V4h-4v8a2 2 0 0 1-4 0V4zM6 8h4M14 8h4"/>',
  keep: '<path d="M9 4h6v5l3 4H6l3-4zM12 13v7"/>',
  tree: '<path d="M12 3 3 7.5l9 4.5 9-4.5z"/><path d="m3 12 9 4.5 9-4.5"/><path d="m3 16.5 9 4.5 9-4.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 6c6 0 10 6 10 6a17 17 0 0 1-3.2 3.9M6.5 7.6A16 16 0 0 0 2 12s4 7 10 7a9.5 9.5 0 0 0 4.2-1M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  gear: '<path d="M10.6 4.8L10.8 2.1A10 10 0 0 1 13.2 2.1L13.4 4.8A7.3 7.3 0 0 1 16.1 5.9L18.2 4.1A10 10 0 0 1 19.9 5.8L18.1 7.9A7.3 7.3 0 0 1 19.2 10.6L21.9 10.8A10 10 0 0 1 21.9 13.2L19.2 13.4A7.3 7.3 0 0 1 18.1 16.1L19.9 18.2A10 10 0 0 1 18.2 19.9L16.1 18.1A7.3 7.3 0 0 1 13.4 19.2L13.2 21.9A10 10 0 0 1 10.8 21.9L10.6 19.2A7.3 7.3 0 0 1 7.9 18.1L5.8 19.9A10 10 0 0 1 4.1 18.2L5.9 16.1A7.3 7.3 0 0 1 4.8 13.4L2.1 13.2A10 10 0 0 1 2.1 10.8L4.8 10.6A7.3 7.3 0 0 1 5.9 7.9L4.1 5.8A10 10 0 0 1 5.8 4.1L7.9 5.9A7.3 7.3 0 0 1 10.6 4.8z"/><circle cx="12" cy="12" r="3"/>',
  swap: '<path d="M8 4v16M8 4 5 7M8 4l3 3M16 20V4M16 20l-3-3M16 20l3-3"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>'
};
const TOOL_GROUPS = [
  {id: 'lines', name: 'Líneas', tools: [
    ['trend', 'Línea de tendencia', 'Arrastra o toca dos puntos', IC.trend],
    ['ray', 'Rayo', 'Dos puntos; la línea sigue hacia la derecha', IC.ray],
    ['info', 'Línea de información', 'Tendencia con variación, % y velas', IC.info],
    ['extended', 'Línea extendida', 'Dos puntos; la línea sigue en ambos sentidos', IC.extended],
    ['angle', 'Ángulo de tendencia', 'Dos puntos; muestra el ángulo', IC.angle],
    ['horizontal', 'Línea horizontal', 'Toca un precio', IC.horizontal],
    ['hray', 'Rayo horizontal', 'Toca un punto; sigue hacia la derecha', IC.hray],
    ['vertical', 'Línea vertical', 'Toca una vela', IC.vertical],
    ['crossline', 'Línea cruzada', 'Toca un punto: horizontal y vertical', IC.crossline],
    ['channel', 'Canal paralelo', 'Dos puntos y un tercero para el ancho', IC.channel],
    ['regression', 'Canal de regresión', 'Dos velas; regresión lineal ±2σ', IC.regression],
    ['cyclic', 'Líneas cíclicas', 'Dos puntos; verticales a intervalos iguales', IC.cyclic],
    ['sinewave', 'Línea sinusoidal', 'Dos puntos; onda que se repite', IC.sinewave]
  ]},
  {id: 'fib', name: 'Fibonacci y horquillas', tools: [
    ['fib', 'Retroceso de Fibonacci', 'Inicio y fin del movimiento', IC.fib],
    ['fibext', 'Extensión de Fibonacci', 'Tres puntos: inicio, fin y retroceso', IC.fibext],
    ['fibtime', 'Zonas de tiempo de Fibonacci', 'Dos puntos; marca 1, 2, 3, 5, 8, 13…', IC.fibtime],
    ['fibfan', 'Abanico de Fibonacci', 'Dos puntos; abanico de velocidad', IC.fibfan],
    ['fibcircle', 'Círculos de Fibonacci', 'Dos puntos; círculos concéntricos', IC.fibcircle],
    ['gannfan', 'Abanico de Gann', 'Dos puntos; rayos 1x1, 1x2, 2x1…', IC.gannfan],
    ['gannbox', 'Caja de Gann', 'Dos esquinas; diagonales y divisiones', IC.gannbox],
    ['pitchfork', 'Horquilla de Andrews', 'Tres puntos: mango y dos extremos', IC.pitchfork],
    ['fibchannel', 'Canal de Fibonacci', 'Dos puntos y un tercero para el ancho', IC.fibchannel]
  ]},
  {id: 'patterns', name: 'Patrones de gráficos', tools: [
    ['xabcd', 'Patrón XABCD', 'Toca 5 puntos: X, A, B, C, D', IC.xabcd],
    ['abcd', 'Patrón ABCD', 'Toca 4 puntos: A, B, C, D', IC.abcd],
    ['trianglep', 'Patrón de triángulo', 'Toca 4 puntos: dos líneas que convergen', IC.trianglep],
    ['hs', 'Cabeza y hombros', 'Toca 7 puntos del patrón', IC.hs],
    ['impulse', 'Onda de impulso (1-5)', 'Toca 6 puntos: 0 a 5', IC.impulse],
    ['abc', 'Onda correctiva (ABC)', 'Toca 4 puntos: 0, A, B, C', IC.abc],
    ['abcde', 'Onda triangular (ABCDE)', 'Toca 6 puntos: 0, A, B, C, D, E', IC.abcde],
    ['doublep', 'Doble techo o doble suelo', 'Toca 5 puntos: inicio, 1, cuello, 2 y final', IC.doublep]
  ]},
  {id: 'zones', name: 'Zonas y volumen', tools: [
    ['demand', 'Zona de demanda', 'Dos esquinas; se extiende a la derecha', IC.demand],
    ['supply', 'Zona de oferta', 'Dos esquinas; se extiende a la derecha', IC.supply],
    ['avwap', 'VWAP anclado', 'Toca la vela desde donde se calcula', IC.avwap],
    ['rangevp', 'Perfil de volumen de rango fijo', 'Dos velas: volumen por precio entre ellas', IC.rangevp]
  ]},
  {id: 'proj', name: 'Proyección y medición', tools: [
    ['long', 'Posición Long', 'Entrada y objetivo arriba (stop a 2:1)', IC.long],
    ['short', 'Posición Short', 'Entrada y objetivo abajo (stop a 2:1)', IC.short],
    ['pricerange', 'Rango de precio', 'Diferencia de precio entre dos puntos', IC.pricerange],
    ['daterange', 'Rango de fechas', 'Velas y tiempo entre dos puntos', IC.daterange]
  ]},
  {id: 'shapes', name: 'Pincel y formas', tools: [
    ['brush', 'Pincel', 'Dibuja a mano alzada sobre el gráfico', IC.brush],
    ['highlighter', 'Resaltador', 'Trazo ancho y translúcido', IC.highlighter],
    ['ghost', 'Pincel fugaz', 'Para explicar: el trazo se desvanece solo y se borra al dibujar otro', IC.ghost],
    ['rect', 'Rectángulo', 'Dos esquinas', IC.rect],
    ['ellipse', 'Elipse', 'Dos esquinas del recuadro', IC.ellipse],
    ['triangle', 'Triángulo', 'Tres puntos', IC.triangle],
    ['circle', 'Círculo', 'Centro y borde', IC.circle],
    ['diamond', 'Rombo', 'Dos esquinas del recuadro', IC.diamond],
    ['parallelogram', 'Paralelogramo', 'Tres puntos', IC.parallelogram],
    ['curve', 'Curva', 'Inicio, fin y un tercero para doblarla', IC.curve],
    ['path', 'Ruta', 'De 2 a 12 puntos; toca otra vez el último para terminar', IC.path]
  ]},
  {id: 'notes', name: 'Texto y notas', tools: [
    ['text', 'Texto', 'Toca dónde quieres escribir', IC.text],
    ['note', 'Nota', 'Globo de nota con texto', IC.note],
    ['callout', 'Llamada', 'Punto señalado y posición del texto', IC.callout],
    ['label', 'Etiqueta de precio', 'Toca un punto: muestra su precio', IC.label],
    ['pricenote', 'Nota de precio', 'Punto señalado y posición de su precio', IC.pricenote]
  ]},
  {id: 'marks', name: 'Flechas y marcas', tools: [
    ['arrow', 'Flecha', 'Inicio y punta', IC.arrow],
    ['signbuy', 'Señal de compra', 'Toca un punto; el texto se puede cambiar', IC.signbuy],
    ['signsell', 'Señal de venta', 'Toca un punto; el texto se puede cambiar', IC.signsell],
    ['num', 'Número', 'Toca un punto: 1, 2, 3… sigue la cuenta solo', IC.num],
    ['marker', 'Marcador de máximo/mínimo', 'Toca un máximo o mínimo', IC.marker],
    ['arrowup', 'Flecha arriba', 'Toca un punto', IC.arrowup],
    ['arrowdown', 'Flecha abajo', 'Toca un punto', IC.arrowdown],
    ['flag', 'Bandera', 'Toca un punto', IC.flag],
    ['check', 'Marca ✓', 'Toca un punto', IC.check],
    ['xmark', 'Marca ✕', 'Toca un punto', IC.xmark],
    ['star', 'Estrella', 'Toca un punto', IC.star],
    ['arrowleft', 'Flecha izquierda', 'Toca un punto', IC.arrowleft],
    ['arrowright', 'Flecha derecha', 'Toca un punto', IC.arrowright]
  ]},
  {id: 'emoji', name: 'Emojis', tools: [
    ['emoji', 'Emoji', 'Elige uno y toca dónde ponerlo', IC.emoji]
  ]},
  {id: 'measure', name: 'Medir', tools: [
    ['measure', 'Medir', 'Arrastra entre dos puntos: velas, tiempo, precio, % y volumen', IC.ruler]
  ]}
];
/* Favoritos: la estrella de cada herramienta la sube a la sección «Favoritos» (arriba de la barra y de la hoja del celular) */
const FAV_KEY = 'cct_favtools_v1';
let FAVS = deskMQ.matches ? ['brush'] : []; /* celular/tablet nuevos: sin favoritas → la barra trae las herramientas básicas */ try { const f = JSON.parse(lsGet(FAV_KEY) || 'null'); if (Array.isArray(f)) FAVS = f.filter(x => typeof x === 'string').slice(0, 24); } catch {}
let FB = Object.assign({show: true, x: null, y: null, mx: null, my: null, mode: 'fija'}, (state.ui && state.ui.favBar) || {}); // (mx,my: posición del botón estrella en celular) barra flotante de favoritos: visible y posición (fracciones del gráfico)
/* Caja del precio minimizable (triangulito): minimizada solo deja el nombre de la moneda y el precio (sin exchange, %, ni derivados) */
let SYMMIN = !!((state.ui || {}).symMin); try { const v = localStorage.getItem('vx_symmin'); if (v != null && (state.ui || {}).symMin === undefined) SYMMIN = v === '1'; } catch {}
function applySymMin(anim) {
  const h = $('#chartSymHead'), b = $('#symMinBtn'); if (!h) return;
  h.classList.toggle('sym-min-on', SYMMIN);
  if (b) { b.setAttribute('aria-expanded', String(!SYMMIN)); b.title = SYMMIN ? 'Mostrar todo (exchange, %, derivados)' : 'Minimizar (solo moneda y precio)'; b.setAttribute('aria-label', SYMMIN ? 'Mostrar la caja del precio completa' : 'Minimizar la caja del precio'); }
  if (anim) { h.classList.remove('sym-anim'); void h.offsetWidth; h.classList.add('sym-anim'); }
  try { localStorage.setItem('vx_symmin', SYMMIN ? '1' : '0'); } catch {}
  if (typeof scheduleRender === 'function') scheduleRender(); // la leyenda sube o baja según el alto de la caja
}
{ const b = $('#symMinBtn'); if (b) { b.addEventListener('pointerdown', e => e.stopPropagation()); b.addEventListener('click', e => { e.stopPropagation(); SYMMIN = !SYMMIN; applySymMin(true); syncUi(); }); } }
if (state.ui && Array.isArray(state.ui.favs)) FAVS = state.ui.favs.slice(0, 24);
let MYCOL = state.ui && Array.isArray(state.ui.myColors) ? state.ui.myColors.slice(0, 20) : []; // tus colores guardados (máx. 20)
window.CCTColors = {pal: () => SB_PAL, get: () => MYCOL.slice(), has: c => MYCOL.includes(String(c).toLowerCase()), add(c) { c = String(c || '').toLowerCase(); if (!/^#[0-9a-f]{6}$/.test(c)) return false; if (MYCOL.includes(c)) return true; if (MYCOL.length >= 20) return 'full'; MYCOL = [...MYCOL, c]; syncUi(); return true; }, remove(c) { c = String(c || '').toLowerCase(); MYCOL = MYCOL.filter(x => x !== c); syncUi(); }};
const favTools = () => FAVS.map(k => toolOf(k)).filter(Boolean);
window.CCT_favTools = {get: () => FAVS.slice(), set: a => { FAVS = (Array.isArray(a) ? a : []).filter(x => typeof x === 'string').slice(0, 24); try { localStorage.setItem(FAV_KEY, JSON.stringify(FAVS)); } catch {} if (typeof syncUi === 'function') syncUi(); renderFavBar(); }};
const MOB_BASIC = ['trend', 'horizontal', 'rect', 'fib', 'long', 'short', 'brush', 'text']; // celular/tablet sin favoritas: las de siempre
function toggleFav(k) {
  FAVS = FAVS.includes(k) ? FAVS.filter(x => x !== k) : [...FAVS, k];
  try { localStorage.setItem(FAV_KEY, JSON.stringify(FAVS)); } catch {}
  if (typeof syncUi === 'function') syncUi(); if (typeof renderFavBar === 'function') renderFavBar();
  buildRail(); const fl = $('#railFly'); if (fl) { fl.querySelectorAll('[data-star]').forEach(b => b.classList.toggle('on', FAVS.includes(b.dataset.star))); }
  if (typeof sheetMode !== 'undefined' && sheetMode === 'tools' && typeof renderSheet === 'function') renderSheet();
}
const starBtn = k => `<span class="star${FAVS.includes(k) ? ' on' : ''}" data-star="${k}" role="button" aria-label="Favorito" title="Añadir o quitar de favoritos">${SV(IC.star, 16)}</span>`;
/* Opciones de la barra: imán (ajusta a O/H/L/C), mantener herramienta, bloquear y ocultar dibujos */
const DOPT_KEY = 'cct_dopts_v1';
const DOPT = Object.assign({magnet: true, stay: false, lock: false, hide: false}, (() => { try { return JSON.parse(lsGet(DOPT_KEY) || '{}') || {}; } catch { return {}; } })());
const saveDopt = () => { try { localStorage.setItem(DOPT_KEY, JSON.stringify(DOPT)); } catch {} if (typeof syncUi === 'function') syncUi(); };
const isBrushTool = t => t === 'brush' || t === 'highlighter' || t === 'ghost';
function renderSheet() {
  const list = $('#sheetList');
  if (sheetMode === 'indicators') { if (!ibPicked) { ibCat = ibItems().some(it => it.on) ? 'active' : 'com'; ibPicked = true; } if ($('#sheet').classList.contains('open') && list.querySelector('.ib-list')) ibRefresh(); else list.innerHTML = indicatorRows(); return; }
  if (sheetMode === 'novaSet') { renderNovaSettings(list); return; }
  if (sheetMode === 'pine') { renderPineEditor(list); return; }
  if (sheetMode === 'pineSet') { renderPineSettings(list); return; }
  if (sheetMode === 'paste') {
    list.innerHTML = `<input id="pasteName" class="paste-name" placeholder="Nombre (opcional)" autocomplete="off"><textarea id="pasteCode" placeholder="Pega aquí tu código Pine…" spellcheck="false"></textarea><div class="paste-actions"><button class="primary" id="pasteSave" style="margin:0">Convertir y guardar</button></div>`;
    $('#pasteSave').onclick = () => { const code = $('#pasteCode').value; if (!code.trim()) { toast('Pega primero el código'); return; } closeSheet(); convertPine(code, $('#pasteName').value.trim() || 'Script pegado'); };
    return;
  }
  if (sheetMode === 'tools') {
    const item = ([k, t, d, ic]) => `<button class="sheet-item" data-tool="${k}"><span class="tool-line"><span class="ti">${SV(ic, 18)}</span>${esc(t)}${starBtn(k)}</span><small>${esc(d)}</small></button>`;
    list.innerHTML = (FAVS.length ? `<div class="section-label">FAVORITOS</div>` + favTools().map(item).join('') : '') + TOOL_GROUPS.map(gr => `<div class="section-label">${esc(gr.name).toUpperCase()}</div>` + gr.tools.map(item).join('')).join('')
      + `<div class="section-label">OPCIONES</div><button class="sheet-item" data-tool="clear"><span class="tool-line"><span class="ti">${SV(IC.trash, 18)}</span>Borrar todos los dibujos</span><small>Solo de este activo</small></button>`;
    $$('.sheet-item[data-tool]').forEach(b => b.onclick = e => {
      const st = e.target.closest('[data-star]'); if (st) { e.stopPropagation(); toggleFav(st.dataset.star); return; }
      const k = b.dataset.tool; closeSheet();
      if (k === 'clear') { snapDraw(); setDrawings([]); selectedId = null; updateDrawUI(); render(); toast('Dibujos borrados'); }
      else pickTool(k);
    });
    return;
  }
  /* Buscador de activos estilo TradingView: escribe «btc» y salen Bitcoin de Binance, Bybit, BingX, OKX… cada uno con su exchange; al elegir uno se guarda ese par de ese exchange. */
  const search = $('#sheetSearch').value.trim().toUpperCase(), M = window.CCTMarkets, q2 = search.replace(/[^A-Z0-9.]/g, '');
  let rows;
  if (!q2) { const pool = sheetMode === 'add' ? Object.keys(catalog).map(x => x + 'USDT') : state.symbols; rows = pool.map(k => ({key: k, base: baseOnly(k), quote: quoteOf(k), src: srcOf(k)})); }
  else {
    if (M && !M.loaded().length) list.innerHTML = '<p class="small-note">Buscando en los exchanges…</p>';
    rows = M ? M.search(q2, {names: b => (catalog[b] || [''])[0], limit: 80}) : [];
    if (!rows.length && !(M && M.ORDER.every(x => sheetLoad[x] === 'done'))) list.innerHTML = '<p class="small-note">Buscando en los exchanges…</p>';
    if (sheetMode === 'add' && q2 && /^[A-Z0-9]{2,15}$/.test(q2) && !rows.length && M && M.ORDER.every(x => sheetLoad[x] === 'done')) { const full = QUOTES.some(q => q2.length > q.length + 1 && q2.endsWith(q)) ? q2 : q2 + 'USDT'; rows = [{key: full, base: baseOnly(full), quote: quoteOf(full), src: 'binance'}]; }
  }
  if (!rows.length && q2 && M && !M.ORDER.every(x => sheetLoad[x] === 'done')) return;
  const tag = r => `<span class="ex-tag ex-${r.src}">${esc((M && M.SHORT[r.src]) || 'BINANCE')}</span>`;
  list.innerHTML = rows.map(r => `<button class="sheet-item pick-row" data-pick="${esc(r.key)}"><span class="pk-main"><strong>${esc(r.base + '/' + r.quote)}</strong> <small>${esc(meta(r.key)[0])}</small></span>${tag(r)}<span class="pk-go">${state.symbols.includes(r.key) ? (sheetMode === 'add' ? '✓' : '→') : '＋'}</span></button>`).join('') || '<p class="small-note">No se encontraron monedas.</p>';
  $$('[data-pick]').forEach(b => b.onclick = () => {
    const s = b.dataset.pick;
    if (sheetMode !== 'add') { if (wlAdd(s)) { save(); renderWatch(); fetchTicker(); } selectSymbol(s); return; }
    if (state.symbols.includes(s)) { closeSheet(); return; }
    wlAdd(s); save(); renderWatch(); fetchTicker(); toast(`${base(s)} añadido (${exName(s)})`); closeSheet();
  });
}
const sheetLoad = {};
function loadSheetUniverse() { if (!window.CCTMarkets) return; CCTMarkets.ORDER.forEach(x => { if (sheetLoad[x]) return; sheetLoad[x] = 'busy'; CCTMarkets.universe(x).then(() => { sheetLoad[x] = 'done'; if (symOpen) renderSym(); }); }); }

/* ───────── Buscador de activos visual (estilo openmarket / TradingView) ─────────
   Categorías arriba, filtros a la izquierda, lista de activos con mini gráfico en el centro y, a la derecha, el mismo activo en cada exchange.
   Elegir un exchange abre ese par; en «Añadir» lo guarda en Mi seguimiento. En celular el panel de exchanges ocupa la pantalla y tiene botón «Volver». */
let symOpen = false, symMode = 'select', symTab = 'all', symExp = 'vol', symSel = '', symF = {src: '', quote: '', prod: ''}, symAssets = [], symCur = 0;
const SYM_TABS = [['all', 'Todos'], ['crypto', 'Cripto'], ['stock', 'Acciones'], ['index', 'Índices'], ['forex', 'Forex'], ['commodity', 'Materias primas'], ['etf', 'ETFs'], ['dom', 'Dominancia'], ['fav', 'Mi seguimiento']];
const isTradTab = () => !!(window.CCTTrad && CCTTrad.CATS[symTab]);
const SYM_EXP = [['vol', 'Más volumen'], ['up', 'Suben hoy'], ['down', 'Bajan hoy']];
const symName = b => (catalog[b] || [(window.CCTMarkets && CCTMarkets.DOM_NAMES[b]) || ''])[0];
const symIcon = b => `<span class="coin-icon ${b === 'ETH' ? 'eth' : b === 'SOL' ? 'sol' : b === 'BNB' ? 'bnb' : b === 'XRP' ? 'xrp' : b === 'BTC' ? '' : 'other'}">${esc(b.endsWith('.D') ? 'D' : (catalog[b] || [0, b.slice(0, 1)])[1])}${b.endsWith('.D') ? '' : coinImg(b)}</span>`;
const symPx = r => Number.isFinite(r.last) ? fmt(r.last, r.key) + (r.src === 'dom' ? '%' : '') : '—';
const symChg = r => Number.isFinite(r.chg) ? `<small class="${r.chg >= 0 ? 'positive' : 'negative'}">${r.chg >= 0 ? '▲' : '▼'} ${Math.abs(r.chg).toFixed(2)}%</small>` : '<small>—</small>';
/* Acciones, índices, forex y materias primas (tradfi.js): catálogo propio + lo que encuentre el buscador del servidor */
let symRemote = [], symRemoteQ = '', symRemoteBusy = false, symRemoteT = 0, symQuotesBusy = false;
function symTradAssets(text) {
  const T = window.CCTTrad; if (!T || symF.src || symF.quote || symF.prod || symTab === 'crypto' || symTab === 'dom') return [];
  const cat = isTradTab() ? symTab : '', q = text.trim();
  if (!q && !cat && symTab !== 'fav') return [];
  const rows = T.search(q, cat);
  if (q && symRemoteQ === q.toUpperCase()) for (const x of symRemote) if ((!cat || x.cat === cat) && !rows.some(y => y.sym === x.sym)) rows.push(Object.assign({score: 10}, x));
  return rows.map(x => {
    const key = x.sym + '@yh'; if (symTab === 'fav' && !state.symbols.includes(key)) return null;
    const c = T.quoteOf(x.sym), r = {key, sym: x.sym, src: 'yh', base: x.label, quote: '', last: c ? c.p : NaN, chg: c && c.prev > 0 ? (c.p / c.prev - 1) * 100 : NaN, vol: 0};
    return {id: key, base: x.label, name: x.name || T.CATS[x.cat], trad: true, cat: x.cat, score: x.score, rows: [r], best: r, vol: 0};
  }).filter(Boolean);
}
function symAskRemote(text) {
  const q = text.trim().toUpperCase(); clearTimeout(symRemoteT);
  if (!window.CCTTrad || !q || symTab === 'crypto' || symTab === 'dom' || symTab === 'fav' || symRemoteQ === q) { symRemoteBusy = false; return; }
  symRemoteBusy = true;
  symRemoteT = setTimeout(() => CCTTrad.remote(q).then(rows => {
    if ($('#symInput').value.trim().toUpperCase() !== q) return;
    symRemote = rows; symRemoteQ = q; symRemoteBusy = false; if (symOpen) renderSym();
  }), 350);
}
async function symTradQuotes(assets) {
  if (symQuotesBusy) return; const T = window.CCTTrad; if (!T) return;
  const syms = assets.filter(a => a.trad && !Number.isFinite(a.best.last)).slice(0, 40).map(a => a.best.sym); if (!syms.length) return;
  symQuotesBusy = true;
  try { const got = await T.quotes(syms); if (symOpen && syms.some(s => got[s])) { const el = $('#symAssets'), y = el.scrollTop; symQuotesBusy = false; renderSym(); el.scrollTop = y; } }
  finally { symQuotesBusy = false; }
}
function symBuild() {
  const M = window.CCTMarkets; if (!M) return [];
  const typed = $('#symInput').value;
  if (isTradTab()) return symTradAssets(typed).slice(0, 60);
  const q = $('#symInput').value.trim().toUpperCase().replace(/[^A-Z0-9.]/g, '');
  let rows = M.search(q, {names: symName, limit: 6000});
  rows = rows.filter(r => {
    if (symTab === 'dom' && r.src !== 'dom') return false;
    if (symTab === 'crypto' && r.src === 'dom') return false;
    if (r.src === 'yh') return false;
    if (symTab === 'fav' && !state.symbols.includes(r.key)) return false;
    if (symF.src && r.src !== symF.src) return false;
    if (symF.quote && r.quote !== symF.quote) return false;
    if (symF.prod === 'spot' && (CCTMarkets.isPerp(r.src) || r.src === 'dom')) return false;
    if (symF.prod === 'perp' && !CCTMarkets.isPerp(r.src)) return false;
    return true;
  });
  const g = new Map();
  for (const r of rows) { const k = r.base; if (!g.has(k)) g.set(k, {id: k, base: k, name: symName(k), rows: [], rank: g.size}); g.get(k).rows.push(r); }
  const out = [...g.values()];
  for (const a of out) { // fila «principal»: la de más volumen con precio, preferiblemente en dólares
    const pr = a.rows.filter(r => Number.isFinite(r.last)), pool = pr.length ? pr : a.rows;
    a.best = pool.slice().sort((x, y) => ((y.quote === 'USDT' || y.quote === 'USD' || y.src === 'dom') - (x.quote === 'USDT' || x.quote === 'USD' || x.src === 'dom')) || y.vol - x.vol)[0];
    a.vol = Math.max(...a.rows.map(r => r.vol || 0));
  }
  if (!q) { // sin texto: orden según «Explorar»
    if (symExp === 'up') out.sort((a, b) => (b.best.chg || -1e9) - (a.best.chg || -1e9));
    else if (symExp === 'down') out.sort((a, b) => (a.best.chg || 1e9) - (b.best.chg || 1e9));
    else out.sort((a, b) => (b.best.src === 'dom') - (a.best.src === 'dom') || b.vol - a.vol);
    if (symExp !== 'vol') return out.filter(a => Number.isFinite(a.best.chg) && a.vol > 5e6).slice(0, 60);
  }
  const trad = symTradAssets(typed);
  if (symTab === 'fav') return trad.concat(out).slice(0, 60);
  if (!trad.length) return out.slice(0, 60);
  const top = trad.filter(a => a.score >= 50).slice(0, 12), rest = trad.filter(a => !top.includes(a)).slice(0, 15); // coincidencias claras (AAPL, oro, EURUSD) arriba
  const exact = out.filter(a => a.base === q);
  return exact.concat(top, out.filter(a => a.base !== q).slice(0, 60 - exact.length - top.length - rest.length), rest);
}
function symSparkCell(r) { return `<span class="sym-sp" data-sp="${esc(r.key)}">${sparkSVG(r.key, r.chg)}</span>`; }
async function symSparks(keys) {
  const todo = keys.filter(sparkStale).slice(0, 40);
  for (let i = 0; i < todo.length && symOpen; i += 8) {
    await Promise.all(todo.slice(i, i + 8).map(sparkOne));
    $$('#symModal [data-sp]').forEach(el => { const k = el.dataset.sp; if (spark[k] && spark[k].v) { const r = symAllRows.get(k); el.innerHTML = sparkSVG(k, r ? r.chg : NaN); } });
  }
}
let symAllRows = new Map();
function renderSym() {
  if (!symOpen) return;
  const M = window.CCTMarkets, loading = M && !M.ORDER.every(x => sheetLoad[x] === 'done');
  $('#symTabs').innerHTML = SYM_TABS.map(([k, n]) => `<button class="${symTab === k ? 'on' : ''}" data-symtab="${k}" type="button">${n}</button>`).join('');
  const quotes = ['USDT', 'USDC', 'USD', 'BTC', 'EUR'], srcs = M ? M.ORDER.filter(x => x !== 'dom') : [];
  const sel = (id, lab, cur, opts) => `<label class="sym-sel"><small>${lab}</small><select id="${id}"><option value="">Todos</option>${opts.map(([v, n]) => `<option value="${v}" ${cur === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>`;
  $('#symSide').innerHTML = `<h6>Explorar</h6>${SYM_EXP.map(([k, n]) => `<button class="sym-nav ${symExp === k ? 'on' : ''}" data-symexp="${k}" type="button">${n}${symExp === k ? '<i>✓</i>' : ''}</button>`).join('')}
    <h6>Refinar</h6>${sel('symFSrc', 'Exchange', symF.src, srcs.map(x => [x, M.EXCH[x]]))}${sel('symFQuote', 'Cotización', symF.quote, quotes.map(x => [x, x]))}
    <h6>Producto</h6><div class="sym-chips">${[['spot', 'Spot'], ['perp', 'Perpetuos']].map(([k, n]) => `<button class="${symF.prod === k ? 'on' : ''}" data-symprod="${k}" type="button">${n}</button>`).join('')}</div>`;
  symAskRemote($('#symInput').value);
  symAssets = symBuild(); symTradQuotes(symAssets); symAllRows = new Map(); symAssets.forEach(a => a.rows.forEach(r => symAllRows.set(r.key, r)));
  if (!symAssets.some(a => a.id === symSel)) symSel = symAssets[0] ? symAssets[0].id : '';
  symCur = Math.max(0, symAssets.findIndex(a => a.id === symSel));
  $('#symModal').classList.toggle('trad-only', isTradTab()); // un solo mercado por activo: sin columna de exchanges
  $('#symAssets').innerHTML = `<div class="sym-head"><b>Activos</b><small>${symAssets.length}${symAssets.length >= 60 ? '+' : ''} resultados</small></div>` + (symAssets.map(a => `<button class="sym-row ${a.id === symSel ? 'on' : ''}" ${a.trad ? `data-sympick="${esc(a.best.key)}"` : `data-symbase="${esc(a.id)}"`} type="button">${a.trad ? tradIcon(a.best.sym) : symIcon(a.base)}<span class="sym-nm"><strong>${esc(a.base)}</strong><small>${esc(a.trad ? a.name + ' · ' + CCTTrad.CATS[a.cat] : a.name || (a.rows.length + (a.rows.length === 1 ? ' mercado' : ' mercados')))}</small></span>${a.trad ? '' : symSparkCell(a.best)}<span class="sym-px"><strong>${symPx(a.best)}</strong>${symChg(a.best)}</span>${a.trad ? `<span class="sym-go">${state.symbols.includes(a.best.key) ? '✓' : '＋'}</span>` : ''}</button>`).join('') || `<p class="small-note">${loading || symRemoteBusy ? 'Buscando…' : 'No se encontraron activos. Prueba otro texto o quita filtros.'}</p>`);
  renderSymEx();
  symSparks(symAssets.filter(a => !a.trad).slice(0, 24).map(a => a.best.key));
}
function renderSymEx() {
  const a = symAssets.find(x => x.id === symSel), box = $('#symEx');
  if (!a || a.trad) { box.innerHTML = ''; return; }
  const rows = a.rows.slice().sort((x, y) => (y.vol || 0) - (x.vol || 0) || M_ORDER(x) - M_ORDER(y)).slice(0, 40);
  box.innerHTML = `<div class="sym-head"><button class="sym-back" id="symBack" type="button">‹ Volver</button>${symIcon(a.base)}<b>${esc(a.base)}</b><small>${esc(a.name)}</small><span class="sym-count">${a.rows.length} ${a.rows.length === 1 ? 'mercado' : 'mercados'}</span></div>` +
    rows.map(r => `<button class="sym-row ex" data-sympick="${esc(r.key)}" type="button"><span class="ex-tag ex-${r.src}">${esc(CCTMarkets.SHORT[r.src])}</span><span class="sym-nm"><strong>${esc(r.quote ? r.base + '/' + r.quote : r.base)}</strong><small>${CCTMarkets.isPerp(r.src) ? 'Perpetuo' : r.src === 'dom' ? 'Índice' : 'Spot'}</small></span>${symSparkCell(r)}<span class="sym-px"><strong>${symPx(r)}</strong>${symChg(r)}</span><span class="sym-go">${state.symbols.includes(r.key) ? '✓' : '＋'}</span></button>`).join('');
  symSparks(rows.map(r => r.key));
}
const M_ORDER = r => CCTMarkets.ORDER.indexOf(r.src);
function symPick(key) {
  if (window.CCTTrad && srcOf(key) === 'yh') CCTTrad.remember([CCTTrad.info(symOf(key))].concat(symRemote.filter(x => x.sym === symOf(key))));
  if (symMode === 'add') { if (wlAdd(key)) { save(); renderWatch(); fetchTicker(); toast(`${base(key)} añadido (${exName(key)})`); } closeSym(); return; }
  if (wlAdd(key)) { save(); renderWatch(); fetchTicker(); }
  selectSymbol(key);
}
function openSym(mode) {
  symMode = mode; symOpen = true; symTab = 'all'; symExp = 'vol'; symSel = ''; symF = {src: '', quote: '', prod: ''};
  $('#symInput').value = ''; $('#symTitle').textContent = mode === 'add' ? 'Añadir a Mi seguimiento' : 'Buscar activo';
  $('#symBackdrop').classList.add('open'); $('#symModal').classList.remove('ex-open');
  renderSym(); loadSheetUniverse(); setTimeout(() => { try { $('#symInput').focus(); } catch {} }, 60);
}
function closeSym() { if (!symOpen) return; symOpen = false; $('#symBackdrop').classList.remove('open'); }
{
  const modal = $('#symModal');
  $('#symInput').addEventListener('input', () => { symSel = ''; renderSym(); });
  $('#symClose').onclick = closeSym;
  $('#symBackdrop').addEventListener('mousedown', e => { if (e.target.id === 'symBackdrop') closeSym(); });
  modal.addEventListener('click', e => {
    const t = e.target.closest('button'); if (!t) return;
    if (t.dataset.symtab) { symTab = t.dataset.symtab; symSel = ''; renderSym(); }
    else if (t.dataset.symexp) { symExp = t.dataset.symexp; symSel = ''; renderSym(); }
    else if (t.dataset.symprod) { symF.prod = symF.prod === t.dataset.symprod ? '' : t.dataset.symprod; symSel = ''; renderSym(); }
    else if (t.dataset.symbase) { symSel = t.dataset.symbase; $$('#symAssets .sym-row').forEach(b => b.classList.toggle('on', b.dataset.symbase === symSel)); renderSymEx(); modal.classList.add('ex-open'); }
    else if (t.dataset.sympick) symPick(t.dataset.sympick);
    else if (t.id === 'symBack') modal.classList.remove('ex-open');
  });
  modal.addEventListener('dblclick', e => { const t = e.target.closest('[data-symbase]'); if (t) { const a = symAssets.find(x => x.id === t.dataset.symbase); if (a) symPick(a.best.key); } });
  modal.addEventListener('change', e => { if (e.target.id === 'symFSrc') symF.src = e.target.value; else if (e.target.id === 'symFQuote') symF.quote = e.target.value; else return; symSel = ''; renderSym(); });
  document.addEventListener('keydown', e => {
    if (!symOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); closeSym(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!symAssets.length) return; symCur = clamp(symCur + (e.key === 'ArrowDown' ? 1 : -1), 0, symAssets.length - 1); symSel = symAssets[symCur].id; $$('#symAssets .sym-row').forEach(b => b.classList.toggle('on', b.dataset.symbase === symSel)); const on = $('#symAssets .sym-row.on'); if (on) on.scrollIntoView({block: 'nearest'}); renderSymEx(); }
    else if (e.key === 'Enter') { const a = symAssets.find(x => x.id === symSel); if (a) { e.preventDefault(); symPick(a.best.key); } }
  });
}

$('#closeSheet').onclick = closeSheet; $('#sheetBackdrop').onclick = closeSheet; $('#sheetSearch').oninput = renderSheet;
$('#symbolButton').onclick = () => openSheet(); $('#addAsset').onclick = () => openSheet('add'); $('#searchCoins').oninput = renderWatch;
$$('[data-panel]').forEach(b => b.onclick = () => openSheet(b.dataset.panel === 'tools' ? 'tools' : 'indicators'));
$('#goChart').onclick = () => switchView('chartView');
function selectSymbol(s) {
  state.symbol = s; save(); closeSheet(); clearTransient(); closeWS(); candles = []; ind = {};
  updateChartHeader(); if (!document.body.classList.contains('tab-split')) switchView('chartView'); loadCandles(); // tablet dividida: la lista se queda abierta y el gráfico cambia al lado
  symNotice();
}
/* Cambió la moneda (de la lista, del buscador o de pestaña): Operar limpia su precio, el Libro pide el de la nueva y se cierran los derivados de la anterior */
function symNotice() { liveGlideStop(); if (window.CCTTrade) CCTTrade.symChanged(); if (window.CCTBook) CCTBook.symChanged(); dvClose(); dvFs = ''; setTimeout(() => dvRefresh(true), 50); }

/* ───────── Pestañas de gráficos: varios gráficos abiertos, cada uno con su moneda, temporalidad y tipo de vela ───────── */
const MAX_TABS = 8; let tabPrevEl = null;
function tabEnsure() {
  if (!Array.isArray(state.tabs)) state.tabs = [];
  if (!state.tabs.length) { const id = 'tprimera'; state.tabs = [{id, s: state.symbol, i: state.interval, c: state.ctype || 'candles'}]; state.tab = id; } // la primera pestaña se llama igual en todos los aparatos: así no se duplica al sincronizar
  if (!state.tabs.some(t => t.id === state.tab)) state.tab = state.tabs[0].id;
  if (state.tabs.some(t => !('dk' in t))) { // pestañas de antes: la primera se queda con los dibujos de siempre y cada una de las demás recibe su propio espacio
    const seen = new Set(state.tabs.filter(t => 'dk' in t && !t.dk).map(t => t.s)); let first = !state.tabs.some(t => 'dk' in t && !t.dk);
    for (const t of state.tabs) { if ('dk' in t) continue; if (first) { t.dk = ''; first = false; seen.add(t.s); continue; } t.dk = t.id; const k = t.s + '~' + t.id; if (!seen.has(t.s) && state.drawings && Array.isArray(state.drawings[t.s]) && !state.drawings[k]) state.drawings[k] = structuredClone(state.drawings[t.s]); seen.add(t.s); }
  }
}
function tabTouch() { // la pestaña activa siempre refleja el gráfico que se está viendo
  try {
    if (typeof PANE !== 'undefined' && PANE) return; tabEnsure();
    const t = state.tabs.find(x => x.id === state.tab); if (!t) return;
    const c = state.ctype || 'candles';
    if (t.s !== state.symbol || t.i !== state.interval || t.c !== c) { t.s = state.symbol; t.i = state.interval; t.c = c; if (typeof renderTabs === 'function') renderTabs(); }
  } catch {}
}
function renderTabs() {
  const bar = $('#chartTabs'); if (!bar) return;
  if (PANE) { bar.hidden = true; return; } bar.hidden = false; tabEnsure();
  const ct = c => (CTYPES.find(x => x[0] === c) || CTYPES[0]);
  bar.innerHTML = state.tabs.map(t => `<div class="ctab${t.id === state.tab ? ' on' : ''}" role="tab" tabindex="0" aria-selected="${t.id === state.tab}" data-tab="${t.id}" title="${t.n ? esc(t.n) + ' · ' : ''}${esc(base(t.s))} · ${t.i} · ${esc(ct(t.c)[1])} · clic derecho: cambiar nombre"><span class="ct-t">${t.n ? esc(t.n) : esc(base(t.s).replace('/USDT', ''))}<small>${t.n ? esc(base(t.s).replace('/USDT', '')) + ' · ' : ''}${t.i}</small></span>${state.tabs.length > 1 ? `<button type="button" class="ct-x" data-tab-x="${t.id}" aria-label="Cerrar pestaña" tabindex="-1">&times;</button>` : ''}</div>`).join('')
    + (state.tabs.length < MAX_TABS ? `<button type="button" class="ct-add" id="tabAdd" aria-label="Nueva pestaña" title="Nueva pestaña">${I('plus', 16)}</button>` : '');
  const on = bar.querySelector('.ctab.on'); if (on && bar.scrollWidth > bar.clientWidth) on.scrollIntoView({inline: 'nearest', block: 'nearest'});
}
function loadTabChart() { clearTransient(); closeWS(); candles = []; ind = {}; updateChartHeader(); renderFrames(); syncCtypeBtn(); render(); loadCandles(); symNotice(); }
const tabSnap = previous => { const sn = designSnap(previous); delete sn.ctype; delete sn.chartStyle; return structuredClone(sn); }; // el aspecto (fondo, colores de velas, cursor…) es de tu cuenta, igual en todas las pestañas y dispositivos
function tabStore() { const o = state.tabs.find(x => x.id === state.tab); if (o && !PANE) o.cfg = tabSnap(o.cfg?.pn); } // guarda en la pestaña activa sus indicadores y ajustes actuales
function tabApply(t) { if (t && t.cfg) { const sn = Object.assign({}, t.cfg); delete sn.chartStyle; applyDesign({snap: sn}, true); } else { renderIndicators(); countIndicators(); } }
function switchTab(id) {
  const t = state.tabs.find(x => x.id === id); if (!t || id === state.tab) return;
  tabTouch(); hideTabPrev(); tabStore(); state.tab = id; state.tabRev = Date.now(); state.symbol = t.s; state.interval = t.i; state.ctype = t.c; tabApply(t); renderIndicators(); countIndicators(); save(); renderTabs(); loadTabChart();
}
function newTab() {
  if (state.tabs.length >= MAX_TABS) { toast(`Máximo ${MAX_TABS} pestañas`); return; }
  tabTouch(); tabStore(); const id = 't' + Date.now().toString(36).slice(-6);
  const cfg = tabSnap(); cfg.candleZ = {}; cfg.indicators = Object.fromEntries(Object.keys(cfg.indicators || {}).map(k => [k, k === 'volume'])); // el volumen viene de serie cfg.stdHide = {}; cfg.pine = []; // la pestaña nueva empieza limpia, sin indicadores; desde aquí cada pestaña guarda los suyos
  const t = {id, s: state.symbol, i: state.interval, c: state.ctype || 'candles', dk: id, cfg}; state.tabs.push(t); state.tab = id; state.tabRev = Date.now();
  tabApply(t); renderIndicators(); countIndicators(); save(); renderTabs(); loadTabChart(); openSheet(); // elige la moneda para la pestaña nueva
}
function moveTab(id, to) { const i = state.tabs.findIndex(x => x.id === id); if (i < 0) return; to = Math.max(0, Math.min(state.tabs.length - 1, to)); if (to === i) { renderTabs(); return; } const [t] = state.tabs.splice(i, 1); state.tabs.splice(to, 0, t); state.tabRev = Date.now(); save(); renderTabs(); }
function closeTab(id) {
  if (state.tabs.length < 2) return; const i = state.tabs.findIndex(x => x.id === id); if (i < 0) return; const wasOn = id === state.tab;
  state.tabs.splice(i, 1); state.tabRev = Date.now();
  if (wasOn) { const n = state.tabs[Math.min(i, state.tabs.length - 1)]; state.tab = n.id; state.symbol = n.s; state.interval = n.i; state.ctype = n.c; tabApply(n); renderIndicators(); countIndicators(); save(); renderTabs(); loadTabChart(); } else { save(); renderTabs(); }
}
function hideTabPrev() { if (tabPrevEl) { tabPrevEl.remove(); tabPrevEl = null; } }
function showTabPrev(el) { // vista previa de la pestaña: moneda, temporalidad, tipo de vela, precio y mini gráfico de 24 h
  const t = state.tabs.find(x => x.id === el.dataset.tab); if (!t) return; hideTabPrev();
  const tk = tickers[t.s], chg = Number(tk && tk.priceChangePercent), px = Number(tk && tk.lastPrice), cty = (CTYPES.find(x => x[0] === t.c) || CTYPES[0])[1];
  const m = document.createElement('div'); m.className = 'tab-prev'; tabPrevEl = m;
  const paint = () => { m.innerHTML = `<div class="tp-h"><b>${esc(base(t.s))}</b><span>${t.i} · ${esc(cty)}</span></div><div class="tp-spark">${sparkSVG(t.s, chg)}</div><div class="tp-f"><span>${Number.isFinite(px) ? fmt(px) : '—'}</span><span class="${chg >= 0 ? 'positive' : 'negative'}">${Number.isFinite(chg) ? pct(chg) : ''}</span></div>`; };
  paint(); document.body.appendChild(m);
  const r = el.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  if (sparkStale(t.s)) sparkOne(t.s).then(() => { if (tabPrevEl === m) paint(); });
}
{
  const bar = $('#chartTabs'); let hov = 0, lp = 0, lpFired = false;
  bar.addEventListener('click', e => {
    if (lpFired) { lpFired = false; return; }
    const x = e.target.closest('[data-tab-x]'); if (x) { e.stopPropagation(); closeTab(x.dataset.tabX); return; }
    if (e.target.closest('#tabAdd')) { newTab(); return; }
    const t = e.target.closest('[data-tab]'); if (t) switchTab(t.dataset.tab);
  });
  bar.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const t = e.target.closest('[data-tab]'); if (t) { e.preventDefault(); switchTab(t.dataset.tab); } } });
  bar.addEventListener('mouseover', e => { const t = e.target.closest('[data-tab]'); if (!t || e.target.closest('[data-tab-x]')) return; clearTimeout(hov); hov = setTimeout(() => showTabPrev(t), 350); });
  bar.addEventListener('mouseout', () => { clearTimeout(hov); hideTabPrev(); });
  bar.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch') return; const t = e.target.closest('[data-tab]'); if (!t) return; clearTimeout(lp); lpFired = false; lp = setTimeout(() => { lpFired = true; showTabPrev(t); navigator.vibrate?.(8); }, 450); });
  ['pointerup', 'pointercancel', 'pointermove'].forEach(ev => bar.addEventListener(ev, e => { if (ev === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 3) return; clearTimeout(lp); if (ev !== 'pointermove') setTimeout(hideTabPrev, 900); else hideTabPrev(); }));
  const tabMenu = (id, x, r) => {
    const k0 = state.tabs.findIndex(q => q.id === id), n = state.tabs.length;
    openMx({left: x || r.left, top: r.top, bottom: r.bottom, right: x || r.right}, 'Pestaña',
      `<button type="button" class="mx-it" data-mx="ren">${SVX('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>')}<span>Cambiar nombre</span></button>`
      + (k0 > 0 ? `<button type="button" class="mx-it" data-mx="left">${SVX('<path d="M15 6l-6 6 6 6"/>')}<span>Mover a la izquierda</span></button>` : '')
      + (k0 < n - 1 ? `<button type="button" class="mx-it" data-mx="right">${SVX('<path d="M9 6l6 6-6 6"/>')}<span>Mover a la derecha</span></button>` : '')
      + (n > 1 ? `<button type="button" class="mx-it danger" data-mx="close">${SVX('<path d="M6 6l12 12M18 6 6 18"/>')}<span>Cerrar pestaña</span></button>` : ''),
      k => { closeMx(); if (k === 'ren') renameTab(id); else if (k === 'close') closeTab(id); else if (k === 'left' || k === 'right') moveTab(id, k === 'left' ? k0 - 1 : k0 + 1); });
  };
  bar.addEventListener('contextmenu', e => { // clic derecho en una pestaña: cambiar nombre, moverla o cerrar
    const t = e.target.closest('[data-tab]'); if (!t) return; e.preventDefault(); clearTimeout(hov); hideTabPrev(); if (lpFired) return;
    tabMenu(t.dataset.tab, e.clientX, t.getBoundingClientRect());
  });
  bar.addEventListener('pointerup', e => { if (e.pointerType === 'touch' && lpFired) { const t = e.target.closest('[data-tab]'); if (t) setTimeout(() => { hideTabPrev(); tabMenu(t.dataset.tab, 0, t.getBoundingClientRect()); }, 60); } }); // celular: mantener presionada la pestaña → vista previa y, al soltar, el menú (mover, nombre, cerrar)
  /* Arrastrar una pestaña con el mouse para cambiarla de lugar (izquierda / derecha) */
  let dg = null;
  bar.addEventListener('pointerdown', e => { if (e.pointerType === 'touch' || e.button !== 0 || e.target.closest('[data-tab-x],#tabAdd,input')) return; const t = e.target.closest('[data-tab]'); if (!t) return; dg = {t, id: t.dataset.tab, x0: e.clientX, on: false, pid: e.pointerId}; });
  addEventListener('pointermove', e => {
    if (!dg || e.pointerId !== dg.pid) return; const dx = e.clientX - dg.x0;
    if (!dg.on) { if (Math.abs(dx) < 6) return; dg.on = true; clearTimeout(hov); hideTabPrev(); dg.t.classList.add('ct-drag'); bar.classList.add('ct-dragging'); try { bar.setPointerCapture(e.pointerId); } catch {} }
    dg.t.style.transform = `translateX(${dx}px)`;
    const tabs = [...bar.querySelectorAll('.ctab')], me = tabs.indexOf(dg.t), cx = dg.t.getBoundingClientRect(), mid = cx.left + cx.width / 2; let to = me;
    tabs.forEach((o, k) => { if (o === dg.t) return; const r = o.getBoundingClientRect(), m = r.left + r.width / 2; if (k < me && mid < m) to = Math.min(to, k); if (k > me && mid > m) to = Math.max(to, k); });
    tabs.forEach((o, k) => { if (o === dg.t) return; const sh = me < to && k > me && k <= to ? -cx.width - 4 : me > to && k < me && k >= to ? cx.width + 4 : 0; o.style.transform = sh ? `translateX(${sh}px)` : ''; });
    dg.to = to;
  });
  const dgEnd = () => { if (!dg) return; const d = dg; dg = null; if (!d.on) return; lpFired = true; setTimeout(() => { lpFired = false; }, 0); // el clic que sigue a soltar no cambia de pestaña
    bar.classList.remove('ct-dragging'); bar.querySelectorAll('.ctab').forEach(o => { o.style.transform = ''; o.classList.remove('ct-drag'); });
    if (d.to != null) moveTab(d.id, d.to); };
  addEventListener('pointerup', dgEnd); addEventListener('pointercancel', dgEnd);
}
/* Cambiar el nombre de una pestaña: se escribe ahí mismo (Enter guarda, Esc cancela; vacío = vuelve al nombre de la moneda) */
function renameTab(id, done) {
  const t = state.tabs.find(x => x.id === id); if (!t) return;
  const el = !isDesktop() || done ? null : document.querySelector(`#chartTabs [data-tab="${id}"] .ct-t`);
  const apply = v => { v = String(v || '').trim().slice(0, 24); if (v) t.n = v; else delete t.n; state.tabRev = Date.now(); save(); renderTabs(); if (done) done(); };
  if (!el) { const v = prompt('Nombre de la pestaña (vacío = el de la moneda)', t.n || ''); if (v !== null) apply(v); return; }
  const inp = document.createElement('input'); inp.className = 'ct-ren'; inp.value = t.n || ''; inp.placeholder = base(t.s).replace('/USDT', ''); inp.maxLength = 24; inp.setAttribute('aria-label', 'Nombre de la pestaña');
  el.replaceWith(inp); inp.focus(); inp.select(); let fin = false;
  const end = ok => { if (fin) return; fin = true; if (ok) apply(inp.value); else renderTabs(); };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } });
  inp.addEventListener('blur', () => end(true)); ['click', 'pointerdown', 'dblclick'].forEach(ev => inp.addEventListener(ev, e => e.stopPropagation()));
}
{ const bar = $('#chartTabs'); if (bar) bar.addEventListener('dblclick', e => { const t = e.target.closest('[data-tab]'); if (t && !e.target.closest('[data-tab-x]')) renameTab(t.dataset.tab); }); } // doble clic también cambia el nombre

/* ───────── Menús flotantes (pestañas en el celular, ver/ocultar y borrar) con el liquid glass oscuro de la app ───────── */
const SVX = (d, z = 16) => `<svg viewBox="0 0 24 24" width="${z}" height="${z}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
let mxPop = null, mxAC = null;
function closeMx() { if (mxAC) { mxAC.abort(); mxAC = null; } if (mxPop) { const m = mxPop; mxPop = null; m.classList.add('out'); setTimeout(() => m.remove(), 160); } }
function openMx(at, title, html, onPick) {
  closeMx(); const m = document.createElement('div'); m.className = 'mx-pop'; m.setAttribute('role', 'menu');
  m.innerHTML = `<div class="mx-h">${title}</div><div class="mx-b">${html}</div>`; document.body.appendChild(m); mxPop = m;
  const place = () => { const w = m.offsetWidth, h = m.offsetHeight, below = at.bottom + 8 + h < innerHeight - 8;
    m.style.left = Math.round(clamp(isDesktop() ? at.left : (innerWidth - w) / 2, 8, innerWidth - w - 8)) + 'px';
    m.style.top = Math.round(below ? at.bottom + 8 : Math.max(8, at.top - h - 8)) + 'px'; m.classList.toggle('up', !below); };
  place(); m.mxPlace = place;
  m.addEventListener('click', e => { const b = e.target.closest('[data-mx]'); if (b) { e.stopPropagation(); onPick(b.dataset.mx, b, e); } });
  mxAC = new AbortController(); const sig = {capture: true, signal: mxAC.signal};
  setTimeout(() => { if (!mxAC) return; document.addEventListener('pointerdown', e => { if (!m.contains(e.target)) closeMx(); }, sig); document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMx(); }, sig); addEventListener('resize', closeMx, {signal: mxAC.signal}); });
  return m;
}
const mxFill = (m, html) => { const b = m && m.querySelector('.mx-b'); if (b) { b.innerHTML = html; b.classList.add('quiet'); if (m.mxPlace) m.mxPlace(); } };
/* Indicadores en el gráfico (los mismos que cuenta el botón Indicadores) */
const chartInds = () => Object.keys(state.indicators).filter(k => state.indicators[k] && !k.startsWith('nn') && k !== 'derivs');
const indAnyVisible = () => chartInds().some(k => !(state.stdHide && state.stdHide[k])) || state.pine.some(p => p.on && !p.hide);
const IND_HIDE_KEY = 'cct_indhide_v1';
function setIndsHidden(hide) { // ocultar/mostrar TODOS los indicadores a la vez (siguen activos; al mostrarlos vuelven los que estaban visibles)
  state.stdHide = state.stdHide || {};
  if (hide) {
    const rec = {std: chartInds().filter(k => !state.stdHide[k]), pine: state.pine.filter(p => p.on && !p.hide).map(p => p.sid)};
    rec.std.forEach(k => { state.stdHide[k] = true; }); state.pine.forEach(p => { if (rec.pine.includes(p.sid)) p.hide = true; });
    try { localStorage.setItem(IND_HIDE_KEY, JSON.stringify(rec)); } catch {}
  } else {
    let rec = null; try { rec = JSON.parse(localStorage.getItem(IND_HIDE_KEY) || 'null'); } catch {}
    const okS = k => !rec || !rec.std.length || rec.std.includes(k), okP = sid => !rec || !rec.pine.length || rec.pine.includes(sid);
    let any = false; chartInds().forEach(k => { if (state.stdHide[k] && okS(k)) { delete state.stdHide[k]; any = true; } }); state.pine.forEach(p => { if (p.hide && okP(p.sid)) { delete p.hide; any = true; } });
    if (!any) { state.stdHide = {}; state.pine.forEach(p => { delete p.hide; }); } // si lo guardado ya no aplica, se muestran todos
    try { localStorage.removeItem(IND_HIDE_KEY); } catch {}
  }
  save(); legSig = ''; legStruct = ''; scheduleRender();
}
function clearAllInds() {
  const n = chartInds().length + state.pine.length; if (!n) { toast('No hay indicadores en este gráfico'); return; }
  if (!confirm(`¿Quitar los ${n} indicador${n > 1 ? 'es' : ''} de este gráfico? (tus scripts siguen guardados en Mis indicadores)`)) return;
  chartInds().forEach(k => { if (isCopy(k)) removeCopy(k); else state.indicators[k] = false; }); state.stdHide = {};
  state.pine.forEach(p => { delete pineRes[p.sid]; }); state.pine = [];
  save(); renderIndicators(); countIndicators(); if (candles.length) { calcNova(); calcExtra(); } legSig = ''; legStruct = ''; scheduleRender(); toast('Indicadores quitados del gráfico');
}
const EYE = '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', EYE_OFF = '<path d="M3 3l18 18"/><path d="M10.6 5.2A9.6 9.6 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.8C3.6 8.7 2 12 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.5-1.8"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>';
const TRASH = '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>';
function visHtml() {
  const dOn = !DOPT.hide, iOn = indAnyVisible(), nd = getDrawings().length, ni = chartInds().length + state.pine.filter(p => p.on).length;
  const row = (k, on, t, n) => `<button type="button" class="mx-it${on ? '' : ' off'}" data-mx="${k}" role="menuitemcheckbox" aria-checked="${on}">${SVX(on ? EYE : EYE_OFF)}<span>${t}</span><em>${on ? 'Visibles' : 'Ocultos'}${n ? ' · ' + n : ''}</em></button>`;
  return row('draw', dOn, 'Dibujos', nd) + row('ind', iOn, 'Indicadores', ni) + `<button type="button" class="mx-it ghost" data-mx="all">${SVX(dOn || iOn ? EYE_OFF : EYE)}<span>${dOn || iOn ? 'Ocultar todo' : 'Mostrar todo'}</span></button>`;
}
function openVisMenu(at) {
  const m = openMx(at, 'Ver u ocultar', visHtml(), k => {
    if (k === 'draw') toggleOpt('hide');
    else if (k === 'ind') setIndsHidden(indAnyVisible());
    else if (k === 'all') { const hide = !DOPT.hide || indAnyVisible(); if (!!DOPT.hide !== hide) toggleOpt('hide'); if (indAnyVisible() === hide) setIndsHidden(hide); }
    mxFill(m, visHtml());
  });
}
function openClearMenu(at) {
  const nd = getDrawings().length, ni = chartInds().length + state.pine.length;
  openMx(at, 'Borrar', `<button type="button" class="mx-it danger" data-mx="draw"${nd ? '' : ' disabled'}>${SVX(TRASH)}<span>Solo los dibujos</span><em>${nd || 'ninguno'}</em></button><button type="button" class="mx-it danger" data-mx="ind"${ni ? '' : ' disabled'}>${SVX(TRASH)}<span>Solo los indicadores</span><em>${ni || 'ninguno'}</em></button>`,
    k => { closeMx(); if (k === 'draw') clearAllDrawings(); else clearAllInds(); });
}
function tabsHtml() {
  tabEnsure();
  return state.tabs.map(t => `<div class="mx-tab${t.id === state.tab ? ' on' : ''}"><button type="button" class="mx-it" data-mx="go:${t.id}">${coinBadge(t.s)}<span>${esc(t.n || base(t.s).replace('/USDT', ''))}</span><em>${t.n ? esc(base(t.s).replace('/USDT', '')) + ' · ' : ''}${t.i}</em></button><button type="button" class="mx-ic" data-mx="ren:${t.id}" aria-label="Cambiar nombre" title="Cambiar nombre">${SVX('<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>', 15)}</button>${state.tabs.length > 1 ? `<button type="button" class="mx-ic" data-mx="x:${t.id}" aria-label="Cerrar pestaña" title="Cerrar pestaña">${SVX('<path d="M6 6l12 12M18 6 6 18"/>', 15)}</button>` : ''}</div>`).join('')
    + (state.tabs.length < MAX_TABS ? `<button type="button" class="mx-it ghost" data-mx="new">${SVX('<path d="M12 5v14M5 12h14"/>')}<span>Nueva pestaña</span></button>` : '');
}
function openTabsMenu(at) {
  const m = openMx(at, 'Pestañas', tabsHtml(), k => {
    const [a, id] = k.split(':');
    if (a === 'go') { closeMx(); switchTab(id); }
    else if (a === 'new') { closeMx(); newTab(); }
    else if (a === 'x') { closeTab(id); mxFill(m, tabsHtml()); }
    else if (a === 'ren') renameTab(id, () => mxFill(m, tabsHtml()));
  });
}
{ const at = b => { const r = b.getBoundingClientRect(); return {left: r.left, right: r.right, top: r.top, bottom: r.bottom}; };
  const wire = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', e => { e.stopPropagation(); const r = at(b); const v = $('#chartView'); if (v) v.classList.remove('more-open', 'tf-open'); const mb = $('#moreBtn'); if (mb) mb.setAttribute('aria-expanded', 'false'); fn(r); }); };
  wire('#tabsMBtn', openTabsMenu); wire('#visMBtn', openVisMenu); wire('#clearMBtn', openClearMenu); }

/* ───────── Dibujos (anclados a tiempo y precio, guardados por activo) ───────── */
/* Dibujos POR PESTAÑA: cada pestaña de gráficos guarda los suyos (antes, dos pestañas con la misma moneda compartían los dibujos).
   La primera pestaña (y el celular, que no tiene pestañas) usa la clave de siempre «BTCUSDT»; las demás «BTCUSDT~idPestaña». */
const dKey = () => { if (PANE || !Array.isArray(state.tabs)) return state.symbol; const t = state.tabs.find(x => x.id === state.tab); return t && t.dk ? state.symbol + '~' + t.dk : state.symbol; };
const getDrawings = () => state.drawings[dKey()] || [];
const setDrawings = arr => { const k = dKey(); if (arr.length) state.drawings[k] = arr; else delete state.drawings[k]; save(); };
function clearTransient() { drawTool = ''; pending = null; pending2 = null; multi = []; preview = null; selectedId = null; cross = null; priceMan = null; updateAutoBtn(); updateDrawUI(); }
const two = (first, second) => p => p ? second : first;
const HINTS = {
  trend: two('Arrastra o toca el primer punto', 'Toca el segundo punto'),
  ray: two('Arrastra o toca el primer punto', 'Toca el segundo punto'),
  arrow: two('Arrastra o toca el inicio de la flecha', 'Toca la punta de la flecha'),
  measure: two('Arrastra o toca el punto de partida', 'Toca el punto final'),
  brush: () => 'Pincel: dibuja con el dedo o el ratón',
  horizontal: () => 'Toca el precio donde quieres la línea',
  vertical: () => 'Toca la vela donde quieres la línea',
  text: () => 'Toca dónde quieres el texto',
  marker: () => 'Toca el máximo o mínimo a marcar',
  rect: two('Arrastra o toca la primera esquina', 'Toca la esquina opuesta'),
  fib: two('Arrastra o toca el inicio del movimiento', 'Toca el final del movimiento'),
  long: two('Arrastra o toca la entrada', 'Toca el objetivo (arriba de la entrada)'),
  short: two('Arrastra o toca la entrada', 'Toca el objetivo (abajo de la entrada)'),
  channel: (p, p2) => p2 ? 'Toca el tercer punto (ancho del canal)' : p ? 'Toca el segundo punto' : 'Arrastra o toca el primer punto',
  fibext: (p, p2) => p2 ? 'Toca el punto del retroceso' : p ? 'Toca el final del movimiento' : 'Arrastra o toca el inicio del movimiento'
};
const TWO = two('Arrastra o toca el primer punto', 'Toca el segundo punto');
Object.assign(HINTS, {
  highlighter: () => 'Resaltador: dibuja con el dedo o el ratón',
  ghost: () => 'Pincel fugaz: explica dibujando · el trazo se borra solo',
  info: TWO, extended: TWO, angle: TWO, fibtime: TWO, fibfan: TWO, fibcircle: TWO, pricerange: TWO, daterange: TWO, ellipse: TWO,
  hray: () => 'Toca el punto donde empieza el rayo', crossline: () => 'Toca el punto donde se cruzan las líneas', note: () => 'Toca dónde va la nota',
  label: () => 'Toca el punto a etiquetar', arrowup: () => 'Toca el punto al que apunta la flecha', arrowdown: () => 'Toca el punto al que apunta la flecha',
  pitchfork: (p, p2) => p2 ? 'Toca el tercer punto' : p ? 'Toca el segundo punto' : 'Arrastra o toca el primer punto (mango)',
  triangle: (p, p2) => p2 ? 'Toca el tercer vértice' : p ? 'Toca el segundo vértice' : 'Arrastra o toca el primer vértice'
});
Object.assign(HINTS, {
  demand: two('Arrastra o toca la primera esquina', 'Toca la esquina opuesta'), supply: two('Arrastra o toca la primera esquina', 'Toca la esquina opuesta'),
  avwap: () => 'Toca la vela desde donde se calcula el VWAP', rangevp: two('Arrastra o toca la primera vela', 'Toca la última vela'),
  pricenote: two('Arrastra o toca el precio a señalar', 'Toca dónde va la etiqueta'),
  signbuy: () => 'Toca el punto de compra', signsell: () => 'Toca el punto de venta', num: () => `Toca dónde va el número ${nextNum()}`, emoji: () => `Toca dónde poner ${curEmo()}`,
  fibchannel: HINTS.channel, curve: (p, p2) => p2 ? 'Toca por dónde pasa la curva' : p ? 'Toca el final' : 'Arrastra o toca el inicio'
});
/* Emoji: el último elegido y los recientes viajan con tu cuenta (state.emo) */
const curEmo = () => (state.emo && state.emo.c) || '🚀';
function setEmo(c) { if (!EMO_OK(c)) return; state.emo = {c, r: [c, ...((state.emo && state.emo.r) || []).filter(x => x !== c)].slice(0, 8)}; save(); }
const askEmo = () => window.CCTEmoji ? CCTEmoji.ask({title: 'Emoji para el gráfico', emo: curEmo(), pick: true}).then(r => r && r.emo) : Promise.resolve(null);
const nextNum = () => { let m = 0; for (const d of getDrawings()) if (d.type === 'num' && +d.text > m) m = Math.floor(+d.text); return String(Math.min(999, m + 1)); }; // sigue la cuenta de los números que ya pusiste
for (const k of Object.keys(MULTI)) HINTS[k] = () => `Toca el punto ${Math.min(multi.length + 1, MULTI[k].n)} de ${MULTI[k].n}${MULTI[k].labels[multi.length] ? ' (' + MULTI[k].labels[multi.length] + ')' : ''}`;
HINTS.path = () => multi.length < 2 ? `Toca el punto ${multi.length + 1} de la ruta` : 'Sigue tocando puntos · toca otra vez el último para terminar';
const pathReady = () => drawTool === 'path' && multi.length >= 2;
function startTool(k) { drawTool = k; pending = null; pending2 = null; multi = []; preview = null; selectedId = null; updateDrawUI(); scheduleRender(); }
const BRUSH_COLORS = ['#e9c36e', '#f23645', '#089981', '#548fff', '#ffffff'], BRUSH_W = [2, 4, 7];
function brushOptsHtml() { return `<span id="brushOpts">${BRUSH_COLORS.map(c => `<button class="bsw${state.brush.c === c ? ' on' : ''}" data-bc="${c}" style="background:${c}" aria-label="Color ${c}"></button>`).join('')}${BRUSH_W.map(w => `<button class="bw${state.brush.w === w ? ' on' : ''}" data-bw="${w}" aria-label="Grosor ${w}"><i style="height:${w}px"></i></button>`).join('')}</span>`; }
document.addEventListener('click', e => {
  const c = e.target.closest('[data-bc]'), w = e.target.closest('[data-bw]'); if (!c && !w) return;
  if (c) state.brush.c = c.dataset.bc; else state.brush.w = +w.dataset.bw; save(); updateDrawUI();
});
function updateDrawUI() {
  $('#drawHint').hidden = !drawTool;
  { const bo = $('#brushOpts'); if (bo) bo.remove(); $('#cancelDraw').textContent = isBrushTool(drawTool) || pathReady() ? 'Listo' : 'Cancelar'; } // la caja antigua de colores ya no existe: color y grosor están en la barra nueva
  if (drawTool) $('#drawHintText').textContent = (HINTS[drawTool] || HINTS.trend)(pending, pending2);
  $('#deleteDraw').hidden = !selectedId;
  histBtns();
  renderSelBar(); syncHiddenChip(); if (typeof renderFavBar === 'function') renderFavBar();
  $('#chartArea').classList.toggle('drawing', !!drawTool); $('#chartArea').dataset.tool = drawTool;
  syncRail();
}
$('#cancelDraw').onclick = () => { if (pathReady()) { commitMulti(); return; } drawTool = ''; pending = null; pending2 = null; multi = []; preview = null; updateDrawUI(); scheduleRender(); };
const snapDraw = () => histMark(); // el historial ahora es de toda la app (ver «Deshacer / Rehacer de TODA la app»): aquí solo se marca que el cambio lo hiciste tú
function deleteSelected() { if (!selectedId) return; snapDraw(); setDrawings(getDrawings().filter(x => x.id !== selectedId)); selectedId = null; updateDrawUI(); render(); toast('Dibujo eliminado · Ctrl+Z para recuperarlo'); }
$('#undoDraw').onclick = undoDrawing;
{ const rb = $('#redoDraw'); if (rb) rb.onclick = redoDrawing; }
$('#deleteDraw').onclick = deleteSelected;
/* ───────── Barra flotante de propiedades de un dibujo (estilo TradingView) ─────────
   Aparece al crear o tocar un dibujo: plantillas · color · texto · grosor · estilo · ajustes · alerta · bloquear · eliminar · más (clonar, copiar, ocultar…).
   Con el pincel activo (sin trazo seleccionado) muestra color y grosor del pincel. */
const SEL_COLORS = ['#e9c36e', '#f23645', '#089981', '#548fff', '#ffffff', '#b07cff'];
const SB_PAL = [
  ['#ffffff', '#d1d4dc', '#b2b5be', '#868993', '#5d606b', '#434651', '#2a2e39', '#000000'],
  ['#f23645', '#ff9800', '#ffeb3b', '#4caf50', '#089981', '#00bcd4', '#2962ff', '#9c27b0'],
  ['#fccbcd', '#ffe0b2', '#fff9c4', '#c8e6c9', '#b2dfdb', '#b2ebf2', '#bbd9fb', '#e1bee7'],
  ['#faa1a4', '#ffcc80', '#fff59d', '#a5d6a7', '#80cbc4', '#80deea', '#90bff9', '#ce93d8'],
  ['#b22833', '#e65100', '#f9a825', '#2e7d32', '#056656', '#00838f', '#1848cc', '#6a1b9a'],
  ['#e9c36e', '#e91e63', '#ff5252', '#69f0ae', '#40c4ff', '#7c4dff', '#ffd54f', '#ff6e40']
];
const SB_NOSTYLE = new Set(['marker', 'arrowup', 'arrowdown', 'flag', 'check', 'xmark', 'star', 'arrowleft', 'arrowright', 'label', 'emoji']); // solo color
const SB_TEXT = new Set(['text', 'note', 'callout', 'signbuy', 'signsell', 'num']);       // el texto ES el dibujo
const SB_ALERT = new Set(['horizontal', 'hray', 'trend', 'ray', 'extended']); // líneas con un precio al que se puede poner alerta
const SB_LW = [1, 2, 3, 4, 5, 6, 8], SB_BW = [1, 2, 3, 4, 6, 8, 12, 16], SB_TS = [[11, 'S'], [13, 'M'], [16, 'L'], [20, 'XL']];
const SBI = {
  tpl: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13.5v7M13 17h7"/>',
  pen: '<path d="m4 20 1-4L16.5 4.5a2 2 0 0 1 3 3L8 19z"/><path d="m14.5 6.5 3 3"/>',
  txt: '<path d="M5 6V4.5h14V6M12 4.5V20M9 20h6"/>',
  dots: '<circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/>',
  set: '<path d="M12 3 20 7.5v9L12 21l-8-4.5v-9z"/><circle cx="12" cy="12" r="2.6"/>',
  alert: '<circle cx="11" cy="13" r="7"/><path d="M11 9.5V13l2.5 1.5M4 5.5 7 3M18 3l3 2.5M18 17v5M15.5 19.5h5"/>',
  lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-1.8"/>',
  trash: '<path d="M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13M10.5 11v6M13.5 11v6"/>'
};
let selPop = '', selPos = null, drawClip = '', pasteN = 0;
const curDraw = () => selectedId ? getDrawings().find(x => x.id === selectedId) || null : null;
const newDrawId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const sbDefCol = () => cstyle().draw || '#e9c36e';
function patchD(props, snap = true) {
  const d = curDraw(); if (!d) return;
  if (snap) snapDraw();
  let nd = null; setDrawings(getDrawings().map(x => { if (x.id !== d.id) return x; const n = {...x, ...props}; for (const k of Object.keys(props)) if (props[k] == null || props[k] === false) delete n[k]; nd = n; return n; }));
  if (nd) { const {k, tx, ...st} = tplOf(nd); state.lastStyle = {...(state.lastStyle || {}), [k]: nd.type === 'brush' ? (st.o ? {o: st.o} : {}) : st}; save(); } // el próximo dibujo de este tipo sale con esta configuración
  renderSelBar(); render();
}
const sbBrushMode = d => (d && d.type === 'brush') || (!d && isBrushTool(drawTool));
function sbSetColor(c) { const d = curDraw(); if (d) patchD({col: c}); if (sbBrushMode(d)) { state.brush.c = c; save(); } if (!d) updateDrawUI(); }
function sbSetWidth(w) {
  const d = curDraw();
  if (d) patchD(d.type === 'brush' ? {w: d.hl ? w * 3 : w} : {lw: w});
  if (sbBrushMode(d)) { state.brush.w = w; save(); }
  if (!d) updateDrawUI();
}
function sbPrice(d) { // precio de la línea ahora (nivel de la línea en la última vela)
  if (d.type === 'horizontal' || d.type === 'hray') return d.a.p;
  const ia = idxOfTime(d.a.t), ib = idxOfTime(d.b.t); if (ia === ib || !candles.length) return NaN;
  return d.a.p + (d.b.p - d.a.p) * (candles.length - 1 - ia) / (ib - ia);
}
/* Cuenta regresiva del cierre de la vela actual (según la temporalidad) */
function candleCountdown(c) {
  if (!c || !(c.t > 0)) return null; const iv = state.interval; if (!(iv in IV_MS)) return null;
  const end = iv === '1M' ? (() => { const d = new Date(c.t); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); })() : c.t + IV_MS[iv], left = end - Date.now();
  return left > -2000 && left <= IV_MS[iv] * 1.01 + 864e5 ? Math.max(0, left) : null; // si la última vela ya está vieja (mercado sin datos), no se muestra
}
function fmtCountdown(ms, secs) {
  const t = Math.floor(ms / 1000), d = Math.floor(t / 86400), h = Math.floor(t % 86400 / 3600), m = Math.floor(t % 3600 / 60), sc = t % 60, p2 = x => String(x).padStart(2, '0');
  if (d > 0) return secs ? `${d}d ${p2(h)}h ${p2(m)}m` : `${d}d ${p2(h)}h`;
  if (h > 0) return secs ? `${h}:${p2(m)}:${p2(sc)}` : `${h}:${p2(m)}`;
  return `${p2(m)}:${p2(sc)}`;
}
setInterval(() => { if (document.visibilityState === 'visible' && candles.length) scheduleRender(); }, 1000);
function sbAlert() {
  const d = curDraw(); if (!d) return;
  if (!SB_ALERT.has(d.type)) { toast('Las alertas se ponen en líneas de precio (horizontal, tendencia, rayo…)'); return; }
  const price = +sbPrice(d).toPrecision(8), last = candles.length ? candles[candles.length - 1].c : NaN, sym = state.symbol;
  if (!(price > 0) || !Number.isFinite(last)) { toast('No se pudo calcular el precio de la línea'); return; }
  if (!/^([A-Z0-9][A-Z0-9_-]{1,24}(@[a-z]{2,12})?|\^?[A-Z0-9][A-Z0-9.=&-]{0,19}@yh)$/.test(sym)) { toast('Este activo no admite alertas de precio'); return; }
  if (state.alerts.length >= 50) { toast('Máximo 50 alertas'); return; }
  if (!alRoom()) return;
  if (price === last) { toast('El precio ya está en ese nivel'); return; }
  state.alerts.unshift({id: 'al' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), symbol: sym, price, dir: price > last ? 'up' : 'down', on: true, note: ('Línea ' + (d.label || d.text || '')).trim().slice(0, 80), created: Date.now(), firedAt: 0, firedPrice: null});
  alertPrice[sym] = last; save(); renderAlerts(); toast(`Alerta creada en ${fmt(price)}`);
  try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch {}
}
function shiftPoint(q, dx, dy) { const x = X(idxOfTime(q.t)) + dx, y = Y(q.p) + dy; return {...q, t: Math.round(timeOfIdx(IDX(x))), p: +PRICE(y).toPrecision(8)}; }
function dupDrawing(d, dx, dy) {
  const n = JSON.parse(JSON.stringify(d)); n.id = newDrawId(); delete n.lock; delete n.hide;
  if (n.type === 'horizontal') n.a = {t: n.a.t, p: shiftPoint(n.a, 0, dy).p};
  else if (n.type === 'vertical') n.a = {t: shiftPoint(n.a, dx, 0).t, p: n.a.p};
  else if (n.type === 'brush') { n.pts = n.pts.map(([t, p]) => { const m = shiftPoint({t, p}, dx, dy); return [m.t, m.p]; }); n.a = {t: n.pts[0][0], p: n.pts[0][1]}; }
  else { for (const k of ['a', 'b', 'c']) if (n[k]) n[k] = shiftPoint(n[k], dx, dy); if (n.pts) { n.pts = n.pts.map(q => shiftPoint(q, dx, dy)); n.a = n.pts[0]; } }
  return n;
}
function sbAdd(n, msg) { snapDraw(); setDrawings([...getDrawings(), n]); selectedId = n.id; updateDrawUI(); render(); if (msg) toast(msg); }
function sbClone() { const d = curDraw(); if (d && geo) sbAdd(dupDrawing(d, 18, 18), 'Dibujo clonado'); }
function sbCopy() { const d = curDraw(); if (!d) return; drawClip = JSON.stringify(d); pasteN = 0; toast('Dibujo copiado · Ctrl+V o «Pegar» para duplicarlo'); renderSelBar(); }
function sbPaste() { if (!drawClip || !geo) { toast('No hay nada copiado'); return; } pasteN++; sbAdd(dupDrawing(JSON.parse(drawClip), 18 * pasteN, 18 * pasteN), 'Dibujo pegado'); }
function sbOrder(front) { const d = curDraw(); if (!d) return; snapDraw(); const rest = getDrawings().filter(x => x.id !== d.id); setDrawings(front ? [...rest, d] : [d, ...rest]); render(); toast(front ? 'Traído al frente' : 'Enviado al fondo'); }
function sbHide() { const d = curDraw(); if (!d) return; patchD({hide: true}); selectedId = null; updateDrawUI(); render(); toast('Dibujo oculto · toca «ocultos» abajo a la izquierda para mostrarlo'); }
function sbLock() { const d = curDraw(); if (!d) return; patchD({lock: !d.lock}); toast(d.lock ? 'Dibujo desbloqueado' : 'Dibujo bloqueado: no se puede mover'); }
function sbEditText(val) {
  const d = curDraw(); if (!d) return; const v = String(val || '').trim().slice(0, 80);
  if (SB_TEXT.has(d.type)) { if (!v) { toast('El texto no puede quedar vacío'); return; } patchD({text: v}); } else patchD({label: v || null});
}
const tplKind = d => isPos(d) ? 'pos' : d.type === 'brush' && d.hl ? 'highlighter' : d.type;
const tplFits = (t, d) => t.k ? t.k === tplKind(d) || (t.k === 'brush' && d.type === 'brush') : !isPos(d); // las plantillas guardadas antes (sin tipo) valen para todo menos Long/Short
const tplOf = d => { const o = {k: tplKind(d)}; if (isPos(d)) { for (const f of ['gc', 'rc', 'nt', 'no', 'ns', 'nr']) if (d[f] != null) o[f] = d[f]; } if (d.col) o.col = d.col; const w = d.type === 'brush' ? (d.hl ? d.w / 3 : d.w) : d.lw; if (w) o.lw = w; if (d.ds) o.ds = d.ds; if (d.tc) o.tc = d.tc; if (d.ts) o.ts = d.ts; if (d.o) o.o = d.o; const tx = SB_TEXT.has(d.type) ? d.text : d.label; if (typeof tx === 'string' && tx.trim()) o.tx = tx; return o; }; // la plantilla guarda también el texto / etiqueta
function sbSaveTpl() {
  const d = curDraw(); if (!d) return; if ((state.drawTpl || []).filter(t => tplFits(t, d)).length >= 12) { toast('Máximo 12 plantillas de este tipo: borra alguna'); return; }
  const n = (prompt('Nombre de la plantilla:', 'Plantilla ' + ((state.drawTpl || []).filter(t => tplFits(t, d)).length + 1)) || '').trim().slice(0, 24); if (!n) return;
  state.drawTpl = [...(state.drawTpl || []), {n, ...tplOf(d)}]; save(); renderSelBar(); toast('Plantilla guardada');
}
function sbApplyTpl(i) {
  const d = curDraw(), t = (state.drawTpl || [])[i]; if (!d || !t) return;
  if (!tplFits(t, d)) return;
  const txt = t.tx ? (SB_TEXT.has(d.type) ? {text: t.tx} : d.type === 'brush' ? {} : {label: t.tx.slice(0, 80)}) : {}; // el texto de la plantilla también se aplica
  if (isPos(d)) { patchD({col: t.col, lw: t.lw, ds: t.ds, tc: t.tc, ts: t.ts, gc: t.gc, rc: t.rc, nt: t.nt, no: t.no, ns: t.ns, nr: t.nr, o: t.o, ...txt}); return; }
  patchD(d.type === 'brush' ? {col: t.col, w: Math.round((t.lw || (d.hl ? d.w / 3 : d.w)) * (d.hl ? 3 : 1)), o: t.o} : {col: t.col, lw: t.lw, ds: t.ds, tc: t.tc, ts: t.ts, o: t.o, ...txt});
  if (d.type === 'brush' && t.col) { state.brush.c = t.col; save(); }
}
const isPos = d => !!d && (d.type === 'long' || d.type === 'short');
function sbResetStyle() { const d = curDraw(); if (!d) return; patchD(d.type === 'brush' ? {col: '#e9c36e', w: d.hl ? 9 : 3, o: null} : {col: null, lw: null, ds: null, tc: null, ts: null, label: null, gc: null, rc: null, nt: null, no: null, ns: null, sp: null, o: null}); }
const posColors = d => `<label class="pp-lbl">Objetivo (ganancia)</label>${sbPal('data-pgc', d.gc || '#089981')}<label class="pp-lbl">Stop (pérdida)</label>${sbPal('data-prc', d.rc || '#f23645')}`;
const posToggles = d => `<label class="pp-lbl">Textos que se muestran</label><div class="pp-col">${[['nt', 'Título (Long / Short)'], ['no', 'Texto del objetivo'], ['ns', 'Texto del stop'], ['nr', 'Tamaño y riesgo (calculadora)']].map(([k, n]) => `<button class="pp-item${d[k] ? '' : ' on'}" data-ptog="${k}"><span class="pp-ic">${d[k] ? '' : I('check', 16)}</span><span>${n}</span></button>`).join('')}</div>`;
const sbSw = (attr, c, cur) => `<button class="pp-sw${String(cur || '').toLowerCase() === c ? ' on' : ''}" ${attr}="${c}" style="background:${c}" aria-label="${c}"></button>`;
function selPopMineRefresh() { setTimeout(() => { try { if (selPop) renderPop(); } catch {} }, 0); }
const sbMine = (attr, cur) => { const m = window.CCTColors ? CCTColors.get() : []; const ok = /^#[0-9a-f]{6}$/i.test(cur || ''); return `<div class="pp-mine"><div class="pp-mine-h"><span>Mis colores</span>${ok ? `<button type="button" class="pp-mine-add" data-mycol-add="${String(cur).toLowerCase()}" title="Guardar el color actual en Mis colores" aria-label="Guardar el color actual en Mis colores">+</button>` : ''}</div>${m.length ? `<div class="pp-grid">${m.map(c => sbSw(attr, c, cur)).join('')}</div>` : '<small class="pp-mine-e">Guarda hasta 20 colores y aparecerán en todas las paletas.</small>'}</div>`; };
const sbPal = (attr, cur) => `<div class="pp-grid">${SB_PAL.flat().map(c => sbSw(attr, c, cur)).join('')}</div>${sbMine(attr, cur)}<label class="pp-custom">Otro color <input type="color" ${attr}-in value="${/^#[0-9a-f]{6}$/i.test(cur || '') ? cur : '#e9c36e'}"></label>`;
const sbLwRow = (list, cur) => `<div class="pp-row">${list.map(w => `<button class="pp-lw${Math.round(cur) === w ? ' on' : ''}" data-pw="${w}"><i style="height:${Math.min(w, 8)}px"></i><span>${w}px</span></button>`).join('')}</div>`;
const sbDsRow = cur => `<div class="pp-col">${[['', 'Línea', ''], ['dash', 'Línea discontinua', '7 5'], ['dot', 'Línea de puntos', '1.5 4']].map(([k, n, da]) => `<button class="pp-item${(cur || '') === k ? ' on' : ''}" data-pd="${k}"><svg width="46" height="8" viewBox="0 0 46 8"><path d="M1 4h44" stroke="currentColor" stroke-width="2" ${da ? `stroke-dasharray="${da}" stroke-linecap="${k === 'dot' ? 'round' : 'butt'}"` : ''}/></svg><span>${n}</span></button>`).join('')}</div>`;
const sbSizeRow = cur => `<div class="pp-row">${SB_TS.map(([s, n]) => `<button class="pp-lw${(cur || 13) === s ? ' on' : ''}" data-pts="${s}"><span>${n}</span></button>`).join('')}</div>`;
function sbTextBlock(d) {
  const isT = SB_TEXT.has(d.type);
  return `<label class="pp-lbl">${isT ? 'Texto' : 'Etiqueta de texto'}</label><div class="pp-row"><input class="pp-input" id="sbTxt" maxlength="80" value="${esc(isT ? d.text || '' : d.label || '')}" placeholder="${isT ? 'Escribe el texto' : 'Añadir texto a este dibujo'}"><button class="pp-ok" data-sb="txtok">OK</button></div>`
    + `<label class="pp-lbl">Color del texto</label>${sbPal('data-ptc', d.tc || (isT && d.type === 'text' ? d.col : ''))}<label class="pp-lbl">Tamaño</label>${sbSizeRow(d.ts)}`;
}
function popHtml(kind, d) {
  const brush = sbBrushMode(d), col = d ? d.col || sbDefCol() : state.brush.c, lw = d ? (d.type === 'brush' ? (d.hl ? d.w / 3 : d.w) : d.lw || 2) : state.brush.w;
  if (kind === 'col') return isPos(d) ? `<div class="pp-title">Colores</div>${posColors(d)}` : `<div class="pp-title">Color</div>${sbPal('data-pc', col)}`;
  if (kind === 'lw') return `<div class="pp-title">Grosor</div>${sbLwRow(brush ? SB_BW : SB_LW, lw)}`;
  if (!d) return '';
  if (kind === 'ds') return `<div class="pp-title">Estilo de línea</div>${sbDsRow(d.ds)}`;
  if (kind === 'txt') return `<div class="pp-title">Texto</div>${isPos(d) ? posToggles(d) : ''}${sbTextBlock(d)}`;
  if (kind === 'tpl') {
    const list = (state.drawTpl || []).map((t, i) => tplFits(t, d) ? `<div class="pp-tpl"><button class="pp-item" data-ptpl="${i}"><i class="pp-dot" style="background:${t.col || sbDefCol()}"></i><span>${esc(t.n)}</span><small>${t.lw || ''}${t.lw ? 'px' : ''}${t.ds ? ' · ' + (t.ds === 'dash' ? 'discont.' : 'puntos') : ''}${t.tx ? ' · «' + esc(t.tx.slice(0, 14)) + (t.tx.length > 14 ? '…' : '') + '»' : ''}</small></button><button class="pp-x" data-ptpl-del="${i}" aria-label="Borrar plantilla">×</button></div>` : '').join('');
    return `<div class="pp-title">Plantillas de estilo</div><button class="pp-item" data-sb="tplsave">＋ Guardar estilo y texto como plantilla…</button><button class="pp-item" data-sb="tplreset">↺ Restablecer estilo</button>${list ? '<div class="pp-sep"></div>' + list : '<p class="pp-note">Aún no tienes plantillas. Guarda el estilo de este dibujo para aplicarlo en otros.</p>'}`;
  }
  if (kind === 'set') {
    const noStyle = SB_NOSTYLE.has(d.type) || brush;
    if (isPos(d)) return `<div class="pp-title">Ajustes</div>${dLevelsHtml(d)}${posColors(d)}<label class="pp-lbl">Grosor</label>${sbLwRow(SB_LW, lw)}<label class="pp-lbl">Estilo</label>${sbDsRow(d.ds)}${dCfgHtml(d)}${posToggles(d)}${sbTextBlock(d)}`;
    const lvFirst = CCTDrawCfg.has(d, 'lv'); // herramientas con niveles (Fibonacci, Gann…): sus niveles van arriba, que es lo que más se cambia
    return `<div class="pp-title">Ajustes</div>${lvFirst ? dCfgHtml(d) : ''}${d.type === 'emoji' ? '' : `<label class="pp-lbl">Color</label>${sbPal('data-pc', col)}`}`
      + (brush ? `<label class="pp-lbl">Grosor</label>${sbLwRow(SB_BW, lw)}` : noStyle ? '' : `<label class="pp-lbl">Grosor</label>${sbLwRow(SB_LW, lw)}<label class="pp-lbl">Estilo</label>${sbDsRow(d.ds)}`)
      + (lvFirst ? '' : dCfgHtml(d))
      + dLevelsHtml(d)
      + (brush || SB_NOSTYLE.has(d.type) ? '' : sbTextBlock(d));
  }
  if (kind === 'smart' && isPos(d)) return smartPop(d);
  if (kind === 'chk' && isPos(d)) return chkPop(d);
  if (kind === 'more') {
    const it = (a, ic, n, k) => `<button class="pp-item" data-sb="${a}"><span class="pp-ic">${ic}</span><span>${n}</span>${k ? `<small>${k}</small>` : ''}</button>`;
    return it('clone', I('layers', 16), 'Clonar', 'Ctrl+D') + it('copy', I('copy', 16), 'Copiar', 'Ctrl+C') + (drawClip ? it('paste', I('clipboard', 16), 'Pegar', 'Ctrl+V') : '') + '<div class="pp-sep"></div>'
      + it('front', I('toTop', 16), 'Traer al frente') + it('back', I('toBottom', 16), 'Enviar al fondo') + '<div class="pp-sep"></div>'
      + it('hide', I('eyeoff', 16), 'Ocultar') + it('lock', I(d.lock ? 'unlock' : 'lock', 16), d.lock ? 'Desbloquear' : 'Bloquear') + '<div class="pp-sep"></div>'
      + it('undo', I('undo', 16), 'Deshacer', 'Ctrl+Z') + it('redo', I('redo', 16), 'Rehacer', 'Ctrl+Y') + it('clear', I('trash', 16), 'Borrar todos los dibujos');
  }
  return '';
}
function sbMoreNoSel() { return `<button class="pp-item" data-sb="undo"><span class="pp-ic">${I('undo', 16)}</span><span>Deshacer</span></button><button class="pp-item" data-sb="redo"><span class="pp-ic">${I('redo', 16)}</span><span>Rehacer</span></button><button class="pp-item" data-sb="clear"><span class="pp-ic">${I('trash', 16)}</span><span>Borrar todos los dibujos</span></button>`; }
function closePop() { selPop = ''; dPpCol = ''; const p = $('#selPop'); if (p) uxOut(p); document.querySelectorAll('#selBar [data-sb].open').forEach(b => b.classList.remove('open')); }
function renderPop() {
  const old = $('#selPop'), bar = $('#selBar'), keepTop = old && old.dataset.k === selPop ? old.scrollTop : 0, again = !!(old && old.dataset.k === selPop); if (old) { if (again) old.remove(); else uxOut(old); } // al cambiar un ajuste el panel se vuelve a dibujar: conserva por dónde ibas
  if (!selPop || !bar) return;
  const d = curDraw(); let html = selPop === 'more' && !d ? sbMoreNoSel() : popHtml(selPop, d); if (!html) { selPop = ''; return; }
  const pop = document.createElement('div'); pop.id = 'selPop'; pop.className = 'pbar-pop' + (again ? ' ux-still' : ''); pop.dataset.k = selPop; pop.innerHTML = html; pop.addEventListener('wheel', e => e.stopPropagation(), {passive: true}); $('#chartArea').appendChild(pop); pop.scrollTop = keepTop; // la rueda del ratón desplaza el panel (no hace zoom al gráfico)
  const btn = bar.querySelector(`[data-sb="${selPop}"]`); if (btn) btn.classList.add('open');
  const ar = $('#chartArea').getBoundingClientRect(), br = (btn || bar).getBoundingClientRect(), below = br.top - ar.top < ar.height / 2;
  pop.style.left = clamp(br.left - ar.left - 4, 6, Math.max(6, ar.width - pop.offsetWidth - 6)) + 'px';
  pop.style.top = clamp(below ? br.bottom - ar.top + 6 : br.top - ar.top - pop.offsetHeight - 6, 6, Math.max(6, ar.height - pop.offsetHeight - 6)) + 'px';
}
const sbIc = (k, s = 20) => SV(SBI[k], s);
function applyBarPos(bar) { if (selPos) { bar.style.left = selPos.x + 'px'; bar.style.top = selPos.y + 'px'; bar.style.bottom = 'auto'; bar.style.transform = 'none'; } }
/* ───────── Niveles exactos: escribir a mano el precio de cada punto del dibujo (entrada/SL/TP en Long/Short) ───────── */
const lvFmt = v => Number.isFinite(+v) ? String(+(+v).toPrecision(8)) : '';
function dLevelKeys(d) { // [clave, nombre, precio] de cada punto con precio que se puede escribir
  if (!d || d.type === 'brush' || d.type === 'vertical' || d.type === 'emoji' || PRICE_ONLY.has(d.type)) return [];
  if (isPos(d)) { const st = Number.isFinite(d.sp) && (d.sp - d.a.p) * (d.b.p - d.a.p) < 0 ? d.sp : d.a.p - (d.b.p - d.a.p) / (dOpt(d, 'rr') || 2);
    return [['a', 'Entrada', d.a.p], ['sp', 'Stop loss', st], ['b', 'Take profit (objetivo)', d.b.p]]; }
  if (d.pts && MULTI[d.type]) return d.pts.map((q, i) => ['p' + i, 'Punto ' + (i + 1), q.p]);
  const ks = ['a', 'b', 'c'].filter(k => d[k] && Number.isFinite(d[k].p));
  if (ks.length === 1) return [['a', 'Precio', d.a.p]];
  return ks.map((k, i) => [k, ks.length === 2 ? (i ? 'Punto final' : 'Punto inicial') : 'Punto ' + (i + 1), d[k].p]);
}
function dLevelsHtml(d) {
  const L = dLevelKeys(d); if (!L.length) return '';
  return `<label class="pp-lbl">${isPos(d) ? 'Niveles exactos' : L.length === 1 ? 'Nivel exacto' : 'Niveles exactos (precio de cada punto)'}</label><div class="pp-lvin">${L.map(([k, n, v]) => `<label class="pp-lvf"><span>${n}</span><input class="pp-input" data-lvk="${k}" inputmode="decimal" value="${lvFmt(v)}"></label>`).join('')}<button class="pp-ok pp-lvok" data-sb="lvok">Aplicar niveles</button></div>`;
}
function dApplyLevels() {
  const d = curDraw(); if (!d) return; const vals = {};
  for (const i of document.querySelectorAll('#selPop [data-lvk]')) { const v = parseFloat(String(i.value).replace(',', '.')); if (!Number.isFinite(v) || (!d.pane && v <= 0)) { toast('Escribe un precio válido en «' + (i.previousElementSibling || {}).textContent + '»'); i.focus(); return; } vals[i.dataset.lvk] = v; }
  if (isPos(d)) { const e = vals.a, s = vals.sp, t = vals.b; if ((s - e) * (t - e) >= 0) { toast(t > e ? 'En un Long el stop va debajo de la entrada' : 'En un Short el stop va encima de la entrada'); return; } patchD({a: {...d.a, p: e}, b: {...d.b, p: t}, sp: s}); toast('Niveles aplicados'); return; }
  const P = {}; if (d.pts && MULTI[d.type]) { const pts = d.pts.map((q, i) => vals['p' + i] != null ? {...q, p: vals['p' + i]} : q); P.pts = pts; P.a = pts[0]; }
  for (const k of ['a', 'b', 'c']) if (vals[k] != null && d[k]) P[k] = {...d[k], p: vals[k]};
  patchD(P); toast('Niveles aplicados');
}
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.closest && e.target.closest('#selPop [data-lvk]')) { e.preventDefault(); dApplyLevels(); } });
/* ───────── Ajustes propios de cada herramienta (esquema en draw-cfg.js) ─────────
   El panel «Ajustes» añade, debajo de color/grosor/estilo, lo que solo tiene esa herramienta: niveles de Fibonacci,
   fondo, extensiones, textos… Cada cambio queda como «última configuración» de la herramienta y entra en sus plantillas. */
let dPpCol = '', dRangeSnap = false; // dPpCol: qué color está desplegado ('o:clave' de un ajuste o 'l:nivel')
const dOpt = (d, k) => CCTDrawCfg.get(d, k);
const dLv = d => CCTDrawCfg.levelsOf(d);
const dLvCol = (d, lv, col) => CCTDrawCfg.levelColor(d, lv, col);
function dCfgHtml(d) {
  const S = CCTDrawCfg.schema(d); if (!S.length) return '';
  const base = d.col || (d.type === 'brush' ? '#e9c36e' : sbDefCol()), chk = on => `<span class="pp-ic">${on ? I('check', 16) : ''}</span>`;
  return S.map(f => {
    const v = f.k ? dOpt(d, f.k) : null;
    if (f.t === 'sec') return `<label class="pp-lbl">${f.n}</label>`;
    if (f.t === 'bool') return `<button class="pp-item${v ? ' on' : ''}" data-oo="${f.k}">${chk(v)}<span>${f.n}</span></button>`;
    if (f.t === 'pick') return `<label class="pp-lbl">${f.n}</label><div class="pp-row">${f.opts.map(([x, n]) => `<button class="pp-lw${v === x ? ' on' : ''}" data-ok="${f.k}" data-ov="${x}"><span>${n}</span></button>`).join('')}</div>`;
    if (f.t === 'range') return `<label class="pp-lbl">${f.n} <b id="orv_${f.k}">${v}${f.u}</b></label><input class="pp-range" type="range" data-or="${f.k}" data-u="${f.u}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}">`;
    if (f.t === 'col') { const cur = v || base, open = dPpCol === 'o:' + f.k;
      return `<button class="pp-item${open ? ' open' : ''}" data-ocol="o:${f.k}"><i class="pp-dot" style="background:${cur}"></i><span>${f.n}</span><small>${open ? '▴' : '▾'}</small></button>` + (open ? `<div class="pp-sub">${sbPal('data-opc', cur)}${f.def === '' ? '<button class="pp-item" data-opc="">↺ Igual que el color de línea</button>' : ''}</div>` : ''); }
    if (f.t === 'levels') { const act = dLv(d), all = [...new Set([...f.all, ...act])].sort((a, b) => a - b), open = dPpCol.startsWith('l:') ? +dPpCol.slice(2) : null;
      return `<label class="pp-lbl">${f.n}</label><div class="pp-lvs">${all.map(lv => { const on = act.includes(lv); return `<div class="pp-lv${on ? ' on' : ''}"><button data-olv="${lv}">${chk(on)}<span>${esc(CCTDrawCfg.levelLabel(d, lv))}</span></button><button class="pp-lvc${open === lv ? ' open' : ''}" data-ocol="l:${lv}" style="background:${dLvCol(d, lv, base)}" title="Color de este nivel" aria-label="Color del nivel ${lv}"></button></div>`; }).join('')}</div>`
        + (open != null ? `<div class="pp-sub"><label class="pp-lbl">Color de ${esc(CCTDrawCfg.levelLabel(d, open))}</label>${sbPal('data-opc', dLvCol(d, open, base))}<button class="pp-item" data-opc="">↺ Quitar el color propio</button></div>` : '')
        + (f.custom ? `<div class="pp-row pp-lvadd"><input class="pp-input" id="olvNew" inputmode="decimal" maxlength="8" placeholder="Otro nivel (ej. 0.886)"><button class="pp-ok" data-olvadd="1" aria-label="Añadir nivel">＋</button></div>` : ''); }
    return '';
  }).join('');
}
function dApplyCol(c) { // color elegido en la paleta desplegada: de un ajuste o de un nivel
  const d = curDraw(); if (!d || !dPpCol) return; const key = dPpCol.slice(2);
  if (dPpCol[0] === 'o') { patchD({o: CCTDrawCfg.set(d, key, c || null)}); return; }
  const lk = {...((d.o && d.o.lk) || {})}; if (c) lk[key] = c; else delete lk[key];
  patchD({o: CCTDrawCfg.set(d, 'lk', Object.keys(lk).length ? lk : null)});
}
function dAddLevel() {
  const d = curDraw(), i = $('#olvNew'); if (!d || !i) return; const v = parseFloat(String(i.value).replace(',', '.')), act = dLv(d);
  if (!Number.isFinite(v) || v < -10 || v > 1000) { toast('Escribe un nivel válido (por ejemplo 0.886)'); return; }
  if (act.length >= 24) { toast('Máximo 24 niveles'); return; }
  patchD({o: CCTDrawCfg.set(d, 'lv', [...act, CCTDrawCfg.r4(v)])});
}
document.addEventListener('click', e => {
  const t = e.target.closest('#selPop [data-oo], #selPop [data-ok], #selPop [data-ocol], #selPop [data-opc], #selPop [data-olv], #selPop [data-olvadd]'); if (!t) return;
  const D = t.dataset, d = curDraw(); if (!d) return;
  if (D.oo) { patchD({o: CCTDrawCfg.set(d, D.oo, !dOpt(d, D.oo))}); return; }
  if (D.ok) { const f = CCTDrawCfg.field(d, D.ok), op = f && f.opts.find(x => String(x[0]) === D.ov); if (op) patchD({o: CCTDrawCfg.set(d, D.ok, op[0])}); return; }
  if (D.ocol) { dPpCol = dPpCol === D.ocol ? '' : D.ocol; renderPop(); return; }
  if (D.opc !== undefined) { dApplyCol(D.opc); return; }
  if (D.olv !== undefined) { const lv = +D.olv, f = CCTDrawCfg.field(d, 'lv'), act = dLv(d), nx = act.includes(lv) ? act.filter(x => x !== lv) : [...act, lv]; if (f && nx.length < f.min) { toast('Deja al menos un nivel activo'); return; } patchD({o: CCTDrawCfg.set(d, 'lv', nx)}); return; }
  if (D.olvadd) dAddLevel();
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'olvNew') { e.preventDefault(); dAddLevel(); } });
/* Deslizadores (opacidad…): el dibujo cambia en vivo mientras arrastras; al soltar queda guardado como última configuración */
document.addEventListener('input', e => {
  const i = e.target.closest('#selPop input[data-or]'); if (!i) return; const d = curDraw(); if (!d) return;
  if (!dRangeSnap) { snapDraw(); dRangeSnap = true; }
  const o = CCTDrawCfg.set(d, i.dataset.or, +i.value);
  setDrawings(getDrawings().map(x => { if (x.id !== d.id) return x; const n = {...x}; if (o) n.o = o; else delete n.o; return n; }));
  const b = document.getElementById('orv_' + i.dataset.or); if (b) b.textContent = i.value + (i.dataset.u || ''); scheduleRender();
});
document.addEventListener('change', e => { const i = e.target.closest('#selPop input[data-or]'); if (!i) return; dRangeSnap = false; const d = curDraw(); if (d) patchD({o: d.o || null}, false); });
/* ───────── Calculadora de riesgo ───────── */
const riskCap = () => { const R = state.risk || {}, A = state.acct || {}; return R.cap > 0 ? R.cap : (A.cur > 0 ? A.cur : A.start > 0 ? A.start : 0); };
const usd = v => (Math.abs(v) >= 1000 ? '$' + Math.round(v).toLocaleString('en-US') : '$' + (+v).toFixed(2));
const fmtQty = v => v >= 1000 ? Math.round(v).toLocaleString('en-US') : v >= 1 ? (+v).toFixed(v >= 100 ? 1 : 3) : (+v).toPrecision(3);
function openRisk(d, priceHint, loose) { // loose: plan de la IA que aún no es un dibujo (sin «Aplicar al dibujo»)
  document.querySelectorAll('.rk-back').forEach(x => x.remove());
  const R = state.risk = sanRisk(state.risk), last = candles.length ? candles[candles.length - 1].c : 0, q = d && isPos(d) ? posBox(d) : null, base = symOf(state.symbol).replace(/USDT$|USDC$|USD$/, '');
  const entry0 = q ? q.entry : (priceHint > 0 ? priceHint : last), stop0 = q ? q.stop : +(entry0 * .99).toPrecision(8), tgt0 = q ? q.target : +(entry0 * 1.02).toPrecision(8);
  const m = document.createElement('div'); m.className = 'rk-back';
  const fld = (id, lbl, v, step, suf) => `<label class="rk-f"><span>${lbl}</span><div><input id="${id}" type="number" inputmode="decimal" step="${step || 'any'}" value="${v}">${suf ? `<em>${suf}</em>` : ''}</div></label>`;
  m.innerHTML = `<div class="rk-dlg" role="dialog" aria-label="Calculadora de riesgo"><div class="rk-head"><div><b>Calculadora de riesgo</b><small>${esc(symOf(state.symbol))} · ${q ? (q.entry > q.stop ? 'Long' : 'Short') + (loose ? ' del plan' : ' del dibujo') : 'precio actual'}</small></div><button class="rk-x" type="button" aria-label="Cerrar">✕</button></div>
    <div class="rk-body"><div class="rk-in">
      <div class="rk-sec">Tu cuenta</div>${fld('rkCap', 'Capital', riskCap() || '', 'any', 'USDT')}${fld('rkPct', 'Riesgo por operación', R.pct, '0.1', '%')}
      <div class="rk-lev"><span>Apalancamiento</span><input id="rkLev" type="range" min="1" max="125" step="1" value="${R.lev}"><b id="rkLevV">x${R.lev}</b></div>${fld('rkFee', 'Comisión por lado', R.fee, '0.01', '%')}
      <div class="rk-sec">Operación</div>${fld('rkE', 'Entrada', +entry0.toPrecision(8), 'any')}${fld('rkS', 'Stop loss', +(+stop0).toPrecision(8), 'any')}${fld('rkT', 'Objetivo (opcional)', +(+tgt0).toPrecision(8), 'any')}
    </div><div class="rk-out" id="rkOut"></div></div>
    <div class="rk-foot"><label class="rk-chk"><input type="checkbox" id="rkShow" ${R.show ? 'checked' : ''}> Mostrar el tamaño en los dibujos Long/Short</label><div class="rk-btns">${q && !loose ? '<button class="rk-b" data-rk="apply" type="button">Aplicar al dibujo</button>' : ''}<button class="rk-b main" data-rk="save" type="button">Guardar</button></div></div></div>`;
  document.body.appendChild(m);
  const $v = id => parseFloat(String(m.querySelector('#' + id).value).replace(',', '.'));
  const paint = () => {
    m.querySelector('#rkLevV').textContent = 'x' + m.querySelector('#rkLev').value;
    const r = CCTRisk.calc({capital: $v('rkCap'), riskPct: $v('rkPct'), entry: $v('rkE'), stop: $v('rkS'), target: $v('rkT'), leverage: +m.querySelector('#rkLev').value, feePct: $v('rkFee')}), o = m.querySelector('#rkOut');
    if (!r.ok) { o.innerHTML = `<div class="rk-empty">${esc(r.error)}</div>`; return; }
    const big = (l, v, s, c) => `<div class="rk-kpi ${c || ''}"><small>${l}</small><b>${v}</b>${s ? `<em>${s}</em>` : ''}</div>`;
    o.innerHTML = `<div class="rk-side ${r.long ? 'l' : 's'}">${r.long ? 'LONG' : 'SHORT'} · stop a ${r.distPct.toFixed(2)} %</div>`
      + big('Tamaño de la posición', `${fmtQty(r.qty)} ${esc(base)}`, `≈ ${usd(r.notional)} en la operación`, 'hero')
      + `<div class="rk-grid">${big('Margen necesario', usd(r.margin), 'con x' + r.lev)}${big('Pierdes en el stop', '−' + usd(r.loss), 'comisiones incluidas', 'neg')}${r.gain != null ? big('Ganas en el objetivo', '+' + usd(r.gain), 'R:R ' + r.rr.toFixed(2), 'pos') : big('Objetivo', '—', 'sin objetivo')}${big('Liquidación aprox.', fmt(r.liq), 'margen aislado', 'liq')}</div>`
      + (r.warn.length ? `<ul class="rk-warn">${r.warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : '<p class="rk-ok">Todo en orden: el stop está antes de la liquidación y el margen cabe en tu capital.</p>')
      + `<p class="rk-note">Cálculo educativo para futuros con margen aislado (mantenimiento ${(CCTRisk.MMR * 100).toFixed(1)} %). El exchange puede variar un poco. No es asesoría financiera.</p>`;
  };
  m.addEventListener('input', paint); paint();
  const close = () => uxOut(m, 180);
  m.querySelector('.rk-x').onclick = close; m.addEventListener('pointerdown', e => { if (e.target === m) close(); });
  m.addEventListener('click', e => {
    const b = e.target.closest('[data-rk]'); if (!b) return;
    state.risk = sanRisk({pct: $v('rkPct'), lev: +m.querySelector('#rkLev').value, fee: $v('rkFee'), cap: Math.abs($v('rkCap') - ((state.acct || {}).cur || (state.acct || {}).start || 0)) < .005 ? 0 : $v('rkCap'), show: m.querySelector('#rkShow').checked});
    if (b.dataset.rk === 'apply' && d) { const e2 = $v('rkE'), s2 = $v('rkS'), t2 = $v('rkT'); if (e2 > 0 && t2 > 0 && s2 > 0 && (s2 - e2) * (t2 - e2) < 0) patchD({a: {...d.a, p: e2}, b: {...d.b, p: t2}, sp: s2}); else { toast('Revisa entrada, stop y objetivo'); return; } }
    save(); scheduleRender(); close(); toast(b.dataset.rk === 'apply' ? 'Dibujo actualizado con la calculadora' : 'Riesgo guardado'); if (window.CCTAtlas && CCTAtlas.refresh) CCTAtlas.refresh();
  });
  setTimeout(() => { const i = m.querySelector(riskCap() ? '#rkS' : '#rkCap'); if (i && deskMQ.matches) i.focus(); }, 50);
}
/* ───────── Caja inteligente (smart-box.js): stop y objetivo sugeridos + gestión automática mientras VORTEX está abierta en esa moneda ───────── */
const smartNew = () => ({on: true, be: true, trail: true, al: true, phase: 'wait', at: candles.length ? candles[candles.length - 1].t : Date.now()});
const posStop = d => { // stop movido a mano (del lado contrario al objetivo) o, con la caja inteligente, también en la entrada o más allá (asegurando ganancia)
  const ok = Number.isFinite(d.sp) && ((d.sp - d.a.p) * (d.b.p - d.a.p) < 0 || (d.sm && d.sm.on && (d.sp - d.b.p) * (d.b.p - d.a.p) < 0));
  return ok ? d.sp : d.a.p - (d.b.p - d.a.p) / (dOpt(d, 'rr') || 2); };
function smartSug(d) {
  if (!window.CCTSmart || !candles.length || RP.on()) return null; const extra = [];
  if (ind.lm && window.CCTIndicators && CCTIndicators.liqClusters) { const C = CCTIndicators.liqClusters(ind.lm, d.a.p, 3); for (const q of [...C.up, ...C.dn]) extra.push({p: q.p, why: `zona de liquidaciones de ${q.side === 'long' ? 'largos' : 'cortos'}`}); }
  return CCTSmart.suggest(candles, {side: d.type === 'long' ? 1 : -1, entry: d.a.p, extra});
}
/* La posición REAL del exchange conectado que corresponde a esta caja (misma moneda y mismo lado) */
function smartReal(d) {
  const X = window.CCTExchange; if (!X || !X.connected || !X.connected()) return null; let sn = null; try { sn = X.snap(); } catch {} if (!sn || !Array.isArray(sn.positions)) return null;
  const want = base(state.symbol).replace(/^1000+/, '').toUpperCase(), side = d.type === 'long' ? 'long' : 'short';
  const pos = sn.positions.find(p => (X.onChart ? X.onChart(p, state.symbol) : String(p.symbol || '').split(/[/:]/)[0].replace(/^1000+/, '').toUpperCase() === want) && String(p.side || '').toLowerCase() === side && Math.abs(+p.contracts || 0) > 0);
  if (!pos) return null; let pr = {}; try { pr = X.protections(pos) || {}; } catch {}
  return {pos, sl: pr.sl ? pr.sl.price : null, tp: pr.tp ? pr.tp.price : null, name: (X.info && X.info() && X.info().name) || 'tu exchange', trade: !!(X.canTrade && X.canTrade())};
}
const smartOn = () => PR.n.smart !== false;
/* Con la app CERRADA: cada caja inteligente activa viaja al servidor de avisos (como una alerta) y el motor la revisa cada minuto con
   velas de 1 min (scripts/ind-alerts.js). Lo que avance allá (fase, stop movido) regresa a la caja al abrir la app. */
function smartJobs() {
  if (!window.CCTSmart || PR.n.smart === false) return []; const out = [];
  for (const [dk, arr] of Object.entries(state.drawings || {})) for (const d of arr || []) { const sym = dk.split('~')[0];
    if (!isPos(d) || !d.sm || !d.sm.on || d.sm.phase === 'out' || !/^([A-Z0-9][A-Z0-9_-]{1,24}(@[a-z]{2,12})?|\^?[A-Z0-9][A-Z0-9.=&-]{0,19}@yh)$/.test(sym)) continue;
    const m = d.sm, plan = CCTSmart.toSpec({side: d.type === 'long' ? 1 : -1, entry: d.a.p, stop: posStopOf(d), target: d.b.p}, {s0: m.phase === 'wait' ? posStopOf(d) : m.s0, be: m.be, trail: m.trail, phase: m.phase});
    out.push({id: ('sm' + d.id).slice(0, 40), symbol: sym, interval: '1m', src: 'smart', sid: '', spec: plan, label: `Caja inteligente ${d.type === 'long' ? 'LONG' : 'SHORT'}`, note: '', notify: 'both', repeat: 'every', on: true, lastBar: 0, firedAt: m.fa || 0, firedInfo: ''});
    if (out.length >= 20) return out;
  }
  return out;
}
const posStopOf = d => { const ok = Number.isFinite(d.sp) && ((d.sp - d.a.p) * (d.b.p - d.a.p) < 0 || (d.sm && d.sm.on && (d.sp - d.b.p) * (d.b.p - d.a.p) < 0)); return ok ? d.sp : d.a.p - (d.b.p - d.a.p) / (CCTDrawCfg.get(d, 'rr') || 2); };
function smartBack(list) { // avance que hizo el servidor mientras la app estaba cerrada
  if (!list.length || !window.CCTSmart) return; let ch = false;
  for (const [sym, arr] of Object.entries(state.drawings || {})) state.drawings[sym] = (arr || []).map(d => {
    const b = list.find(s => s.id === ('sm' + d.id).slice(0, 40)); if (!b || !isPos(d) || !d.sm || (b.firedAt || 0) <= (d.sm.fa || 0)) return d;
    const {st} = CCTSmart.fromSpec(b.spec); ch = true;
    return {...d, sp: +b.spec.s, sm: {...d.sm, phase: st.phase, s0: st.s0, ext: st.ext, warned: st.warned, ntp: st.ntp, res: st.res, at: st.at, bh: st.bh, bl: st.bl, fa: b.firedAt}};
  });
  if (ch) { save(); scheduleRender(); toast('Tus cajas inteligentes se pusieron al día con lo que pasó mientras estabas fuera'); }
}
/* Mensaje emergente al activar algo que actúa por ti */
function smartModal(title, html, okTxt, onOk) {
  const ov = document.createElement('div'); ov.className = 'sm-modal-ov'; ov.innerHTML = `<div class="sm-modal" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="sm-modal-ic">${SV('<path d="M12 3 5 6v5.5c0 4.4 3 7.7 7 9.5 4-1.8 7-5.1 7-9.5V6z"/><path d="M9 12.5l2 2 4-4.5"/>', 26)}</div><h3>${esc(title)}</h3>${html}<div class="sm-modal-b">${onOk ? '<button type="button" class="sm-no">Cancelar</button>' : ''}<button type="button" class="sm-ok">${esc(okTxt)}</button></div></div>`;
  const close = ok => { ov.classList.add('out'); setTimeout(() => ov.remove(), 180); if (ok && onOk) onOk(); };
  ov.addEventListener('click', e => { if (e.target === ov || e.target.closest('.sm-no')) close(false); else if (e.target.closest('.sm-ok')) close(true); });
  document.body.appendChild(ov); setTimeout(() => { const b = ov.querySelector('.sm-ok'); if (b) b.focus(); }, 50);
}
async function smartExMove(d, price, why) { // mueve el SL real (si lo permitiste) o te avisa qué hacer
  const R = smartReal(d); if (!R) return false; const t = `${base(state.symbol)} · caja inteligente`;
  const better = R.sl == null || (price - R.sl) * (d.type === 'long' ? 1 : -1) > Math.abs(price) * 1e-5; if (!better) return false; // tu stop real ya está igual o mejor
  if (PR.n.smartEx && R.trade) {
    try { await CCTExchange.setTpSl(R.pos, 'sl', price); appAlert(`${t}: moví tu stop loss en ${R.name} a ${fmt(price)}. ${why}`, t, `Stop loss en ${R.name}: ${fmt(price)}. ${why}`, 'smart-ex'); return true; }
    catch (e) { appAlert(`${t}: no pude mover el stop en ${R.name} (${String(e && e.message || e).slice(0, 90)}). Muévelo tú a ${fmt(price)}.`, t, `Mueve tu stop loss a ${fmt(price)}`, 'smart-ex'); return false; }
  }
  appAlert(`${t}: mueve tu stop loss en ${R.name} a ${fmt(price)}. ${why}`, t, `Mueve tu stop loss en ${R.name} a ${fmt(price)}. ${why}`, 'smart-ex'); return false;
}
function smartPop(d) {
  const sg = smartSug(d), m = d.sm || {}, on = !!m.on, lg = d.type === 'long', E = d.a.p, st = posStop(d), R = Math.abs(E - st), rr = Math.abs(d.b.p - E) / (R || 1), p = v => `${v >= E ? '+' : '−'}${Math.abs((v - E) / E * 100).toFixed(2)}%`;
  const row = (n, v, sub, col) => `<div class="sm-row"><span>${n}</span><b style="color:${col}">${fmt(v)}</b><small>${sub}</small></div>`, tg = (k, n, sub, val) => `<button class="pp-item${val ? ' on' : ''}" data-psm="${k}"><span class="pp-ic">${val ? I('check', 16) : ''}</span><span>${n}${sub ? `<small class="sm-sub">${sub}</small>` : ''}</span></button>`;
  const warn = [];
  if (sg) { if (R < sg.atr * .5) warn.push('Tu stop está muy pegado: con el ruido normal de esta moneda es fácil que te saque.'); else if (R > sg.atr * 4) warn.push('Tu stop está muy lejos: arriesgas mucho para lo que se mueve esta moneda.'); }
  if (rr < 1.2) warn.push(`Ganas ${rr.toFixed(2)} por cada 1 que arriesgas: busca al menos 1.5.`);
  const RK = state.risk || {}, cap = riskCap(); if (cap > 0 && window.CCTRisk) { const r = CCTRisk.calc({capital: cap, riskPct: RK.pct, entry: E, stop: st, target: d.b.p, leverage: RK.lev, feePct: RK.fee}); if (r.ok) warn.push(`Con tu riesgo de ${RK.pct || 1}% arriesgas ${usd(r.loss)} en este trade.`); }
  const phase = !on ? '' : m.phase === 'wait' ? 'Esperando a que el precio toque tu entrada.' : m.phase === 'live' ? 'Activa: vigilando el stop y el objetivo.' : 'Terminó. Puedes reiniciarla moviendo la caja.';
  return `<div class="pp-title">Caja inteligente</div>
    ${sg ? `<div class="sm-box"><div class="sm-h">Sugerencia para tu entrada en ${fmt(E)}</div>${row('Stop', sg.stop, p(sg.stop), d.rc || '#f23645')}${row('Objetivo', sg.target, `${p(sg.target)} · R:R ${sg.rr.toFixed(2)}`, d.gc || '#089981')}${row('Objetivo 2', sg.t2, p(sg.t2), d.gc || '#089981')}
      <ul class="sm-why">${sg.why.map(w => `<li>${esc(w)}</li>`).join('')}</ul><button class="pp-item sm-go" data-sb="smapply"><span class="pp-ic">${I('check', 16)}</span><span>Aplicar stop y objetivo sugeridos</span></button></div>` : '<p class="pp-note">Necesito el gráfico cargado (fuera de la repetición) para sugerir niveles.</p>'}
    ${warn.length ? `<ul class="sm-warn">${warn.map(w => `<li>${esc(w)}</li>`).join('')}</ul>` : ''}
    ${(() => { const R = smartReal(d); if (!R) return ''; const want = sg ? sg.stop : st;
      return `<label class="pp-lbl">Tu posición real en ${esc(R.name)}</label><div class="sm-box"><div class="sm-row"><span>Entrada</span><b>${fmt(+R.pos.entryPrice)}</b><small>${esc(String(R.pos.side).toUpperCase())}</small></div><div class="sm-row"><span>Stop real</span><b style="color:${R.sl ? (d.rc || '#f23645') : '#f0b90b'}">${R.sl ? fmt(R.sl) : 'sin stop'}</b><small>${R.sl ? '' : '¡ponle uno!'}</small></div>
        ${R.trade ? `<button class="pp-item sm-go" data-sb="smex"><span class="pp-ic">${I('check', 16)}</span><span>Poner el stop ${fmt(st)} en ${esc(R.name)}</span></button>` : `<p class="pp-note">Para que VORTEX lo mueva por ti, activa «Permitir operar en vivo» en tu exchange conectado y «Mover el stop en mi exchange solo» en Avisos. Mientras, te aviso cuándo moverlo.</p>`}</div>`; })()}
    <label class="pp-lbl">Gestión automática</label><div class="pp-col">${tg('on', on ? 'Activada' : 'Activar gestión', on ? phase : 'Vigila tu caja mientras VORTEX está abierta en esta moneda', on)}
    ${on ? tg('be', 'Stop a la entrada en +1R', 'Cuando vas ganando 1 vez tu riesgo, ya no puedes perder', m.be !== false) + tg('trail', 'Seguir al precio con el stop', 'Desde +1.5R sube el stop detrás del precio para asegurar ganancia', m.trail !== false) + tg('al', 'Avisarme', 'Entrada, cerca del stop, objetivo y salida', m.al !== false) : ''}</div>
    <div class="pp-sep"></div><button class="pp-item${state.smartAuto ? ' on' : ''}" data-sb="smauto"><span class="pp-ic">${state.smartAuto ? I('check', 16) : ''}</span><span>Usarla en todas mis cajas nuevas</span></button>
    <p class="pp-note">El stop solo se mueve a tu favor, nunca en contra. No es asesoría financiera.</p>`;
}
/* ───────── Revisión antes de entrar (ai-trade.js): tendencia de 4h y diario, riesgo/ganancia, eventos, liquidaciones, tu 2 % y tu historial ───────── */
const chkRes = {}; // por dibujo: {k: niveles revisados, at, r}
const chkKey = d => [state.symbol, d.type, d.a.p, posStop(d), d.b.p].join('|');
async function chkRun(d) {
  const key = chkKey(d), c = chkRes[d.id]; if (c && c.k === key && (c.busy || Date.now() - c.at < 12e4)) return; chkRes[d.id] = {k: key, at: Date.now(), busy: true, r: c && c.k === key ? c.r : null};
  const H = window.CCT_aiHost, side = d.type === 'long' ? 1 : -1, E = d.a.p, st = posStop(d), RK = sanRisk(state.risk), b = baseOnly(state.symbol).replace(/^1000+/, '').toUpperCase(), o = {side, entry: E, stop: st, target: d.b.p, base: b, riskPct: RK.pct, lev: RK.lev, liq: null, hist: null};
  const jobs = [H.mtf(state.symbol).then(r => { o.reads = r; }, () => {}), H.nextEvent().then(e => { o.eventMs = e ? e.ms : null; if (e) o.eventName = e.name; }, () => {}), H.lensHist(b).then(h => { o.hist = h; }, () => {})];
  if (ind.lm && window.CCTIndicators && CCTIndicators.liqClusters) { const C = CCTIndicators.liqClusters(ind.lm, E, 4); o.liq = [...C.up, ...C.dn].map(q => ({p: q.p})); }
  if (window.CCTRisk) { const r = CCTRisk.calc({capital: riskCap() || 1000, riskPct: RK.pct || 1, entry: E, stop: st, target: d.b.p, leverage: RK.lev, feePct: RK.fee}); if (r.ok) o.liqPrice = r.liq; }
  const R = smartReal(d); if (R) { let eq = NaN; try { eq = +CCTExchange.snap().equity; } catch {} const q = Math.abs(+R.pos.contracts || 0) * (+R.pos.contractSize || 1); if (eq > 0 && q > 0) o.realRisk = Math.max(0, (E - st) * side) * q / eq * 100; if (+R.pos.liquidationPrice > 0) { o.liqPrice = +R.pos.liquidationPrice; o.lev = +R.pos.leverage || o.lev; } }
  await Promise.all(jobs); const cur = chkRes[d.id]; if (!cur || cur.k !== key) return; chkRes[d.id] = {k: key, at: Date.now(), busy: false, r: CCTAITrade.check(o)};
  if (selPop === 'chk' && selectedId === d.id) renderPop();
}
function chkPop(d) {
  const c = chkRes[d.id], ok = c && c.k === chkKey(d) && c.r; if (!ok) { chkRun(d); return '<div class="pp-title">Revisión antes de entrar</div><p class="pp-note ck-load"><i></i> Revisando tendencia, eventos y riesgo…</p>'; }
  if (Date.now() - c.at > 18e4) { c.at = 0; setTimeout(() => chkRun(d), 0); } // lleva rato abierta: se actualiza sola
  const r = c.r, ic = {ok: I('check', 14), warn: '!', bad: '✕', na: '–'};
  return `<div class="pp-title">Revisión antes de entrar</div><div class="ck-top ${r.lvl}"><i></i><b>${esc(r.t)}</b></div><ul class="ck-list">${r.items.map(x => `<li class="${x.s}"><i>${ic[x.s]}</i><span>${esc(x.t)}</span></li>`).join('')}</ul>
    <button class="pp-item sm-go" data-sb="chkai"><span class="pp-ic">${SV('<path d="M5 5h14v10H9l-4 4z"/>', 16)}</span><span>Platicarlo con la IA</span></button><p class="pp-note">Si mueves la caja se vuelve a revisar. No es asesoría financiera.</p>`;
}
function smartApply() { const d = curDraw(), sg = d && smartSug(d); if (!sg) { toast('Carga el gráfico para calcular la sugerencia'); return; } const sm = d.sm ? {...d.sm, s0: sg.stop} : d.sm; patchD({sp: sg.stop, b: {...d.b, p: sg.target}, ...(sm ? {sm} : {})}); toast(`Stop ${fmt(sg.stop)} y objetivo ${fmt(sg.target)} (R:R ${sg.rr.toFixed(2)})`); }
function smartToggle(k) {
  const d = curDraw(); if (!d) return; let m = d.sm ? {...d.sm} : null;
  if (k === 'on') m = m && m.on ? {...m, on: false} : {...smartNew(), be: m ? m.be !== false : true, trail: m ? m.trail !== false : true, al: m ? m.al !== false : true, s0: posStop(d)};
  else if (m) m[k] = m[k] === false;
  patchD({sm: m}); if (k === 'on' && m.on) { smartTick(true); if (window.VortexPush) setTimeout(() => VortexPush.sync(true), 300);
    if (!state.smartIntro) { state.smartIntro = 1; save(); smartModal('Tu caja inteligente está vigilando', `<p>VORTEX va a cuidar esta operación por ti, <b>aunque cierres la app o el gráfico</b>:</p><ul><li>Te avisa cuando el precio llegue a tu <b>entrada</b>, con tu stop y objetivo.</li><li>Cuando vas ganando 1 vez lo que arriesgas, te dice que <b>muevas el stop a la entrada</b> (ya no puedes perder).</li><li>Después te va diciendo a dónde <b>subir el stop</b> para asegurar ganancia y te avisa cerca del <b>objetivo</b>.</li><li>Si el precio se acerca a tu stop, te recuerda <b>respetar el plan</b>.</li></ul><p class="sm-modal-n">Para recibirlo con la app cerrada, ten encendido «Activar notificaciones» en Configuración › Avisos. Si además quieres que mueva el stop de tu exchange, actívalo ahí mismo.</p>`, 'Entendido'); }
    else toast('Caja inteligente activada'); }
}
let smT = 0;
function smartTick(now) {
  if (!window.CCTSmart || RP.on() || !candles.length) return; if (!now && Date.now() - smT < 800) return; smT = Date.now();
  let ch = false; const out = [], exJobs = [];
  const arr = getDrawings().map(d => {
    if (!isPos(d) || !d.sm || !d.sm.on || d.sm.phase === 'out') return d;
    const st0 = posStop(d), sm = {...d.sm}; if (sm.phase === 'wait' || !Number.isFinite(sm.s0)) sm.s0 = st0; // mientras espera la entrada, el riesgo es el que tengas dibujado
    const r = CCTSmart.manage(candles, {side: d.type === 'long' ? 1 : -1, entry: d.a.p, stop: st0, target: d.b.p}, sm, fmt);
    const moved = Math.abs(r.stop - st0) > 1e-12, keyCh = r.st.phase !== d.sm.phase || r.st.res !== d.sm.res || r.st.warned !== d.sm.warned || r.events.length;
    if (!moved && !keyCh) { Object.assign(d.sm, {at: r.st.at, ext: r.st.ext, bh: r.st.bh, bl: r.st.bl, s0: r.st.s0}); return d; } // sin cambios importantes: no guarda en la nube
    ch = true; if (sm.al !== false && smartOn() && !(window.VortexPush && VortexPush.on)) for (const e of r.events) out.push(e); // con el servidor de avisos activo, la notificación llega de allá (sin repetir)
    if (moved && smartOn() && r.events.some(e => e.k === 'be' || e.k === 'trail')) exJobs.push([d, r.stop, r.events.find(e => e.k === 'be' || e.k === 'trail').txt]);
    return {...d, sm: r.st, ...(moved ? {sp: r.stop} : {})};
  });
  if (ch) { setDrawings(arr); scheduleRender(); if (selectedId) { renderSelBar(); } }
  for (const [d, p, why] of exJobs) smartExMove(d, p, why);
  if (smartOn()) for (const d of getDrawings()) { // posición real sin stop: avísale una vez por caja
    if (!isPos(d) || !d.sm || !d.sm.on || d.sm.phase === 'out' || d.sm.nosl) continue; const R = smartReal(d); if (!R || R.sl != null) continue;
    d.sm.nosl = true; save(); const t = `${base(state.symbol)} · caja inteligente`, sp = posStop(d);
    appAlert(`${t}: tu posición real en ${R.name} NO tiene stop loss. Ponlo en ${fmt(sp)} para no correr en pérdidas.`, t, `Tu posición no tiene stop loss: ponlo en ${fmt(sp)}`, 'smart-nosl');
  }
  for (const e of out) { const t = `${base(state.symbol)} · caja inteligente`; try { appAlert(`${t}: ${e.txt}`, t, e.txt, 'smart-' + e.k, {}); } catch { toast(e.txt); } } // mensaje, sonido y notificación (respeta tus ajustes de avisos)
}
function renderSelBar() {
  let bar = $('#selBar'); const d = curDraw(), show = !!d || isBrushTool(drawTool);
  if (!show) { if (bar) { bar.removeAttribute('id'); bar.classList.add('pbar-out'); bar.style.pointerEvents = 'none'; setTimeout(() => bar.remove(), 170); } closePop(); return; } // se desvanece al soltar el dibujo
  if (!bar) { bar = document.createElement('div'); bar.id = 'selBar'; bar.className = 'pbar pbar-in'; $('#chartArea').appendChild(bar); setTimeout(() => bar.classList.remove('pbar-in'), 320); } // aparece con animación
  const brush = sbBrushMode(d), col = d ? d.col || sbDefCol() : state.brush.c, lw = d ? (d.type === 'brush' ? (d.hl ? d.w / 3 : d.w) : d.lw || 2) : state.brush.w;
  const line = d && !brush && !SB_NOSTYLE.has(d.type) && !SB_TEXT.has(d.type), canText = d && !brush && !SB_NOSTYLE.has(d.type);
  const b = (k, ic, tip, extra = '') => `<button data-sb="${k}" title="${tip}" aria-label="${tip}" class="${selPop === k ? 'open' : ''}">${extra || ic}</button>`;
  const ul = c => `<i class="sb-ul" style="background:${c}"></i>`;
  bar.innerHTML = '<span class="sb-grip" title="Arrastra para mover la barra" aria-label="Mover barra">⋮⋮</span>'
    + (d ? b('tpl', '', 'Plantillas de estilo', sbIc('tpl')) + '<i class="sb-sep"></i>' : '')
    + (d && d.type === 'emoji' ? `<button data-sb="emo" title="Cambiar emoji" aria-label="Cambiar emoji"><span class="sb-emo">${esc(d.emo || '🚀')}</span></button>` : b('col', '', isPos(d) ? 'Colores del objetivo y del stop' : 'Color', `<span class="sb-st">${sbIc('pen')}${ul(isPos(d) ? (d.gc || '#089981') : col)}</span>`))
    + (canText ? b('txt', '', SB_TEXT.has(d.type) ? 'Editar texto y su color' : 'Añadir texto y cambiar su color', `<span class="sb-st">${sbIc('txt')}${ul(d.tc || (d.type === 'text' && d.col) || '#2962ff')}</span>`) : '')
    + ((line || brush) ? b('lw', '', 'Grosor', `<i class="sb-ln" style="height:${Math.min(8, Math.max(1, lw))}px"></i><b>${lw}px</b>`) : '')
    + (line ? b('ds', '', 'Estilo de línea', `<svg width="30" height="8" viewBox="0 0 30 8"><path d="M1 4h28" stroke="currentColor" stroke-width="2" ${d.ds === 'dash' ? 'stroke-dasharray="6 4"' : d.ds === 'dot' ? 'stroke-dasharray="1.5 4" stroke-linecap="round"' : 'stroke-dasharray="1.5 4" stroke-linecap="round"'}/></svg>`) : '')
    + (d ? '<i class="sb-sep"></i>' + b('set', '', 'Ajustes', sbIc('set')) : '')
    + (d && SB_ALERT.has(d.type) ? b('alert', '', 'Añadir alerta a esta línea', sbIc('alert')) : '')
    + (isPos(d) ? b('smart', '', 'Caja inteligente: stop y objetivo sugeridos y gestión automática', `<span class="sb-smart${d.sm && d.sm.on ? ' on' : ''}">${SV('<path d="M12 3 5 6v5.5c0 4.4 3 7.7 7 9.5 4-1.8 7-5.1 7-9.5V6z"/><path d="M12 8.2l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.3-2.3 1.3.5-2.5-1.8-1.7 2.5-.3z"/>', 20)}</span>`) : '')
    + (isPos(d) && window.CCTAITrade && planOk('aiChart') ? b('chk', '', 'Revisión antes de entrar: verde, amarillo o rojo', SV('<rect x="8" y="2.5" width="8" height="19" rx="4"/><circle cx="12" cy="7.2" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="12" cy="16.8" r="1.5"/>', 20)) : '')
    + (isPos(d) && window.CCTSim && !PANE ? b('sim', '', 'Operar esta idea en el simulador', SV('<circle cx="12" cy="12" r="4.6"/><path d="M7.9 14.6C4.7 16.8 2.7 18.6 3.3 19.5c.9 1.4 7.3-1.4 12.300-5.500 3.900-3.200 6.200-6.700 5.200-8-.700-.900-3.100-.100-6 1.600"/>', 20)) : '')
    + (isPos(d) ? b('risk', '', 'Calculadora de riesgo: tamaño de la posición', SV('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11v6M8 14h2M12 14h2M8 17h2M12 17h2"/>', 20)) : '')
    + (d ? b('lock', '', d.lock ? 'Desbloquear' : 'Bloquear', sbIc(d.lock ? 'lock' : 'unlock')) + b('del', '', 'Eliminar (Supr)', sbIc('trash')) : '')
    + b('more', '', 'Más opciones', sbIc('dots'));
  bar.classList.toggle('locked', !!(d && d.lock));
  applyBarPos(bar); renderPop();
}
/* Mover la barra arrastrando el asa */
document.addEventListener('pointerdown', e => {
  const gr = e.target.closest('.sb-grip'); if (!gr) return; const bar = $('#selBar'); if (!bar) return; e.preventDefault(); closePop();
  const ar = $('#chartArea').getBoundingClientRect(), br = bar.getBoundingClientRect(), ox = e.clientX - br.left, oy = e.clientY - br.top;
  const mv = ev => { selPos = {x: clamp(ev.clientX - ar.left - ox, 0, Math.max(0, ar.width - br.width)), y: clamp(ev.clientY - ar.top - oy, 0, Math.max(0, ar.height - br.height))}; applyBarPos(bar); };
  const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
document.addEventListener('pointerdown', e => { if (selPop && !e.target.closest('.pbar, .pbar-pop')) closePop(); }, true);
document.addEventListener('click', e => {
  const t = e.target.closest('#selBar [data-sb], #selPop [data-sb], #selPop [data-pc], #selPop [data-ptc], #selPop [data-pgc], #selPop [data-prc], #selPop [data-ptog], #selPop [data-pw], #selPop [data-pd], #selPop [data-pts], #selPop [data-ptpl], #selPop [data-ptpl-del], #selPop [data-psm]'); if (!t) return;
  const D = t.dataset, keep = selPop === 'set' || selPop === 'txt' || selPop === 'smart' || selPop === 'chk' || (selPop === 'col' && isPos(curDraw())), done = () => { if (!keep) closePop(); }; // color, grosor, estilo y plantilla se cierran al elegir; Texto y Ajustes siguen abiertos
  if (D.pc) { sbSetColor(D.pc); done(); return; }
  if (D.ptc) { patchD({tc: D.ptc}); return; }
  if (D.pgc) { patchD({gc: D.pgc}); return; } if (D.prc) { patchD({rc: D.prc}); return; }
  if (D.ptog) { const d = curDraw(); if (d) patchD({[D.ptog]: !d[D.ptog]}); return; }
  if (D.pw) { sbSetWidth(+D.pw); done(); return; }
  if (D.pd !== undefined) { patchD({ds: D.pd || null}); done(); return; }
  if (D.pts) { patchD({ts: +D.pts}); return; }
  if (D.psm) { smartToggle(D.psm); return; }
  if (D.ptpl !== undefined) { sbApplyTpl(+D.ptpl); done(); return; }
  if (D.ptplDel !== undefined) { state.drawTpl = (state.drawTpl || []).filter((_, i) => i !== +D.ptplDel); save(); renderSelBar(); return; }
  const k = D.sb;
  if (k === 'smapply') { smartApply(); return; }
  if (k === 'chkai') { const d = curDraw(), c = d && chkRes[d.id]; if (!c) return; closePop(); if (isDesktop()) setSide('aiView'); else switchView('aiView'); setTimeout(() => { if (window.CCTAIUI && CCTAIUI.ask) CCTAIUI.ask(`Estoy por entrar en ${d.type === 'long' ? 'LONG' : 'SHORT'} de ${baseOnly(state.symbol)}: entrada ${fmt(d.a.p)}, stop ${fmt(posStop(d))}, objetivo ${fmt(d.b.p)}. Explícame esta revisión y qué cambiarías.`, 'REVISIÓN CALCULADA POR LA APP: ' + c.r.t + '\n' + c.r.items.map(x => `- [${{ok: 'a favor', warn: 'cuidado', bad: 'en contra', na: 'sin revisar'}[x.s]}] ${x.t}`).join('\n')); }, 120); return; }
  if (k === 'smex') { const d = curDraw(), R = d && smartReal(d); if (!R) { toast('No encontré tu posición real de esta moneda'); return; } const sp = posStop(d); if (!confirm(`¿Poner el stop loss REAL de ${base(state.symbol)} en ${fmt(sp)} en ${R.name}?`)) return; CCTExchange.setTpSl(R.pos, 'sl', sp).then(() => { toast(`Stop loss puesto en ${R.name}: ${fmt(sp)}`); setTimeout(renderPop, 1500); }, e => toast(String(e && e.message || e).slice(0, 140))); return; }
  if (k === 'smauto') { state.smartAuto = !state.smartAuto; save(); renderPop(); toast(state.smartAuto ? 'Tus cajas nuevas de Long/Short saldrán con la gestión inteligente' : 'Gestión inteligente solo en las cajas que elijas'); return; }
  if (['tpl', 'col', 'txt', 'lw', 'ds', 'set', 'more', 'smart', 'chk'].includes(k)) { selPop = selPop === k ? '' : k; if (!selPop) closePop(); else renderPop(); return; }
  if (k === 'emo') { const id = selectedId; askEmo().then(c => { if (!c || selectedId !== id) return; setEmo(c); patchD({emo: c}); }); return; }
  if (k === 'txtok') { sbEditText($('#sbTxt').value); return; }
  if (k === 'lvok') { dApplyLevels(); return; }
  if (k === 'priceok') { const v = parseFloat(String($('#sbPrice').value).replace(',', '.')), d = curDraw(); if (d && v > 0) patchD({a: {...d.a, p: v}}); else toast('Escribe un precio válido'); return; }
  if (k === 'tplsave') { sbSaveTpl(); return; } if (k === 'tplreset') { sbResetStyle(); return; }
  if (k === 'sim') { closePop(); const d = curDraw(); if (d && isPos(d) && window.CCTSim) { if (CCTSim.plan({side: d.type === 'long' ? 1 : -1, e: d.a.p, sl: posStop(d), tp: d.b.p})) { selectedId = null; updateDrawUI(); scheduleRender(); } } return; }
  if (k === 'risk') { closePop(); openRisk(curDraw()); return; }
  if (k === 'alert') { sbAlert(); return; } if (k === 'lock') { sbLock(); return; } if (k === 'del') { closePop(); deleteSelected(); return; }
  if (k === 'clone') { sbClone(); closePop(); return; } if (k === 'copy') { sbCopy(); closePop(); return; } if (k === 'paste') { sbPaste(); closePop(); return; }
  if (k === 'front') { sbOrder(true); closePop(); return; } if (k === 'back') { sbOrder(false); closePop(); return; } if (k === 'hide') { closePop(); sbHide(); return; }
  if (k === 'undo') undoDrawing(); else if (k === 'redo') redoDrawing();
  else if (k === 'clear') { closePop(); if (!getDrawings().length) return toast('No hay dibujos'); vxAsk({title: '¿Borrar todos los dibujos?', text: 'Se quitan de este gráfico. Ctrl+Z los recupera.', ok: 'Borrar todo', danger: true, always: true}).then(y => { if (y) { snapDraw(); setDrawings([]); selectedId = null; updateDrawUI(); render(); } }); }
});
document.addEventListener('change', e => { const i = e.target.closest('#selPop input[type=color]'); if (!i) return; if (window.CCTColors && CCTColors.add(i.value) === true) selPopMineRefresh(); /* «Otro color» se suma solo a Mis colores: así sale en todas las paletas */ if (i.hasAttribute('data-pc-in')) sbSetColor(i.value); else if (i.hasAttribute('data-ptc-in')) patchD({tc: i.value}); else if (i.hasAttribute('data-pgc-in')) patchD({gc: i.value}); else if (i.hasAttribute('data-prc-in')) patchD({rc: i.value}); else if (i.hasAttribute('data-opc-in')) dApplyCol(i.value); });
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'sbTxt') { e.preventDefault(); sbEditText(e.target.value); } else if (e.key === 'Enter' && e.target.id === 'sbPrice') { e.preventDefault(); document.querySelector('#selPop [data-sb="priceok"]').click(); } });
document.addEventListener('keydown', e => { // atajos de escritorio: copiar / pegar / clonar
  if (!(e.ctrlKey || e.metaKey) || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || !chartOn()) return;
  const k = e.key.toLowerCase();
  if (k === 'c' && curDraw()) { e.preventDefault(); sbCopy(); } else if (k === 'v' && drawClip) { e.preventDefault(); sbPaste(); } else if (k === 'd' && curDraw()) { e.preventDefault(); sbClone(); }
});
/* Chip «N ocultos» para volver a mostrar los dibujos ocultos uno a uno desde la barra */
function syncHiddenChip() {
  const n = getDrawings().filter(x => x.hide).length; let c = $('#showHidden');
  if (!n) { if (c) c.remove(); return; }
  if (!c) { c = document.createElement('button'); c.id = 'showHidden'; c.className = 'pbar-hidden'; c.onclick = () => { snapDraw(); setDrawings(getDrawings().map(({hide, ...r}) => r)); updateDrawUI(); render(); toast('Dibujos visibles otra vez'); }; $('#chartArea').appendChild(c); }
  c.innerHTML = `${I('eye', 14)} ${n} oculto${n > 1 ? 's' : ''} · mostrar`;
}

/* ───────── Barra izquierda de herramientas de dibujo (escritorio, estilo TradingView) ───────── */
const RAIL_KEY = 'cct_railLast_v1';
let railLast = {}; try { railLast = JSON.parse(lsGet(RAIL_KEY) || '{}') || {}; } catch {}
const groupOf = k => TOOL_GROUPS.find(gr => gr.tools.some(t => t[0] === k));
const toolOf = k => { for (const gr of TOOL_GROUPS) { const t = gr.tools.find(x => x[0] === k); if (t) return t; } return null; };
const lastOf = gr => (railLast[gr.id] && gr.tools.some(t => t[0] === railLast[gr.id])) ? railLast[gr.id] : gr.tools[0][0];
const RAIL_OPTS = [['tree', 'Árbol de objetos: dibujos e indicadores, adelante o atrás', IC.tree], ['magnet', 'Imán: ajusta a máximo, mínimo, apertura y cierre', IC.magnet], ['stay', 'Mantener la herramienta activa después de dibujar', IC.keep], ['lock', 'Bloquear dibujos (no se seleccionan ni se mueven)', IC.lock], ['hide', 'Ver u ocultar dibujos e indicadores', IC.eye], ['clear', 'Borrar dibujos o indicadores', IC.trash]];
const railFavOnBar = () => deskMQ.matches && !PANE && !!FB.show; // ¿la barra flotante de favoritos está a la vista? (PC/tablet)
function buildRail() {
  const rail = $('#toolRail'); if (!rail) return;
  const onBar = railFavOnBar(); rail.dataset.favbar = onBar ? '1' : '0'; // con la barra flotante de favoritos visible, los favoritos NO se repiten en la barra izquierda
  rail.innerHTML = `<button class="rail-btn grp" data-rail="cursor" title="Cursor (Esc)" aria-label="Cursor">${SV(CURSOR_IC[effCursor()] || CURSOR_IC.Cruz)}<i class="caret" data-curfly="1" title="Elegir cursor: cruz, flecha o estrella"></i></button><div class="rail-sep"></div>`
    + (FAVS.length && !onBar ? favTools().map(t => `<button class="rail-btn fav" data-ftool="${t[0]}" title="${esc(t[1])} (favorito)" aria-label="${esc(t[1])}">${SV(t[3])}</button>`).join('') + `<div class="rail-sep"></div>` : '')
    + TOOL_GROUPS.map(gr => { const t = toolOf(lastOf(gr)); return `<button class="rail-btn grp" data-group="${gr.id}" data-last="${t[0]}" title="${esc(t[1])}" aria-label="${esc(gr.name)}">${SV(t[3])}${gr.tools.length > 1 || gr.id === 'emoji' ? `<i class="caret" data-fly="${gr.id}" title="${esc(gr.name)}: ver todas"></i>` : ''}</button>`; }).join('')
    + `<div class="rail-spacer"></div><div class="rail-sep"></div>`
    + RAIL_OPTS.map(([k, t, ic]) => `<button class="rail-btn" data-opt="${k}" title="${esc(t)}" aria-label="${esc(t)}">${SV(ic)}</button>`).join('');
  syncRail();
}
function syncRail() {
  const rail = $('#toolRail'); if (!rail || !rail.firstChild) return;
  const cg = drawTool ? groupOf(drawTool) : null;
  rail.querySelector('[data-rail="cursor"]').classList.toggle('on', !drawTool);
  rail.querySelectorAll('[data-ftool]').forEach(b => b.classList.toggle('on', drawTool === b.dataset.ftool));
  rail.querySelectorAll('[data-group]').forEach(b => {
    const gr = TOOL_GROUPS.find(x => x.id === b.dataset.group), active = !!cg && cg.id === gr.id, k = active ? drawTool : lastOf(gr), t = toolOf(k);
    b.classList.toggle('on', active);
    if (b.dataset.last !== k || !b.querySelector('svg')) { b.dataset.last = k; const old = b.querySelector('svg'); if (old) old.outerHTML = SV(t[3]); }
    b.title = t[1];
  });
  rail.querySelectorAll('[data-opt]').forEach(b => { const k = b.dataset.opt; if (k === 'tree') { b.classList.toggle('on', !!document.getElementById('objTree')); return; } if (k === 'clear') return; b.classList.toggle('on', !!DOPT[k]); if (k === 'hide') { const want = DOPT.hide ? IC.eyeoff : IC.eye; if (b.dataset.ic !== (DOPT.hide ? '1' : '0')) { b.dataset.ic = DOPT.hide ? '1' : '0'; b.querySelector('svg').outerHTML = SV(want); } } });
}
function closeFly() { const f = $('#railFly'); if (f) uxOut(f); }
function openFly(id, btn, hv) {
  const old = $('#railFly'); if (old) { const same = old.dataset.g === id; if (same) { if (!hv) uxOut(old); return; } old.remove(); }
  const gr = TOOL_GROUPS.find(x => x.id === id); if (!gr) return;
  const f = document.createElement('div'); f.id = 'railFly'; f.className = 'rail-fly'; f.dataset.g = id;
  if (id === 'emoji') { // rejilla de emojis: recientes, sugeridos para trading y el selector completo
    const rec = (state.emo && state.emo.r) || [], cur = curEmo(), cell = c => `<button type="button" class="emo-e${c === cur ? ' on' : ''}" data-remo="${c}" aria-label="${c}">${c}</button>`;
    f.classList.add('fly-emo');
    f.innerHTML = `<h4>Emojis ${starBtn('emoji')}</h4>` + (rec.length ? `<div class="fe-grid">${rec.map(cell).join('')}</div><i class="fe-sep"></i>` : '') + `<div class="fe-grid">${(window.CCTEmoji ? CCTEmoji.all()[0][1] : ['🚀']).map(cell).join('')}</div><button type="button" class="fe-all" data-remo="">Todos los emojis</button>`;
  } else f.innerHTML = `<h4>${esc(gr.name)}</h4>` + gr.tools.map(([k, t, d, ic]) => `<button data-rtool="${k}" title="${esc(d)}" class="${drawTool === k ? 'on' : ''}"><span class="ti">${SV(ic, 20)}</span><span class="tn">${esc(t)}</span>${starBtn(k)}</button>`).join('');
  document.body.appendChild(f);
  const r = btn.getBoundingClientRect(); f.style.left = (r.right + 6) + 'px'; f.style.top = Math.max(8, Math.min(innerHeight - f.offsetHeight - 8, r.top)) + 'px';
}
const CURSOR_IC = {Cruz: '<path d="M12 3v7M12 14v7M3 12h7M14 12h7"/>', Flecha: IC.cursor, Estrella: '<path d="M12 3c.6 4.6 1.4 5.4 6 6-4.6.6-5.4 1.4-6 6-.6-4.6-1.4-5.4-6-6 4.6-.6 5.4-1.4 6-6z"/><path d="M18.5 15.5l.5 1.5 1.5.5-1.5.5-.5 1.5-.5-1.5-1.5-.5 1.5-.5z"/>'};
CURSOR_IC['Órbita'] = '<circle cx="12" cy="12" r="1.4" fill="currentColor"/><ellipse cx="12" cy="12" rx="8.5" ry="3.2" transform="rotate(-24 12 12)"/><circle cx="19" cy="8.6" r="1.3" fill="currentColor"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2" opacity=".6"/>';
const CURSOR_TXT = {Cruz: ['Cruz', 'Retícula con líneas de precio y tiempo'], Flecha: ['Flecha', 'Puntero normal, sin líneas'], Estrella: ['Estrella', 'Estrella galáctica que deja estela al mantener presionado'], 'Órbita': ['Órbita', 'Anillo planetario con una lunita que gira; al presionar se enfoca y suelta una onda']};
/* El cursor que se ve: el que elegiste; si no elegiste ninguno, el del estilo (Espacial = Estrella, los demás = Cruz) */
const cursorPicked = () => !!(state.chartStyle && CURSOR_MODES.includes(state.chartStyle.cursor));
const effCursor = () => cursorPicked() ? state.chartStyle.cursor : (window.VXTheme && VXTheme.get() === 'espacial' ? 'Estrella' : 'Cruz');
window.CCT_cursorPicked = cursorPicked;
let curModeShown = '';
function syncCursorMode(m) { // aplica el tipo de cursor al gráfico (clases CSS + lienzo de la estrella) y al botón de la barra izquierda
  m = CURSOR_MODES.includes(m) ? m : 'Cruz'; if (m === curModeShown) return; curModeShown = m;
  try { window.CCTStarCursor && CCTStarCursor.setMode(m); } catch {}
  const b = document.querySelector('#toolRail [data-rail="cursor"]'); if (b) { const old = b.querySelector('svg'); if (old) old.outerHTML = SV(CURSOR_IC[m]); b.title = `Cursor: ${CURSOR_TXT[m][0]} (Esc)`; }
}
function setCursorMode(m) { if (!CURSOR_MODES.includes(m)) return; state.chartStyle = sanChartStyle(Object.assign({}, state.chartStyle || {}, {cursor: m})); save(); cancelTool(); curModeShown = ''; syncCursorMode(m); scheduleRender(); try { renderCustom(); } catch {} toast(`Cursor: ${CURSOR_TXT[m][0]}`); } // se guarda aunque sea «Cruz»: así en el estilo Espacial también puedes cambiar la estrella
function openCurFly(btn, hv) {
  const old = $('#railFly'); if (old) { const same = old.dataset.g === 'cursor'; if (same) { if (!hv) uxOut(old); return; } old.remove(); }
  const cur = effCursor(), f = document.createElement('div'); f.id = 'railFly'; f.className = 'rail-fly'; f.dataset.g = 'cursor';
  f.innerHTML = `<h4>Cursor</h4>` + CURSOR_MODES.map(k => `<button data-cur="${k}" title="${esc(CURSOR_TXT[k][1])}" class="${cur === k ? 'on' : ''}"><span class="ti">${SV(CURSOR_IC[k], 20)}</span><span class="tn">${esc(CURSOR_TXT[k][0])}<small class="cur-sub">${esc(CURSOR_TXT[k][1])}</small></span></button>`).join('');
  document.body.appendChild(f);
  const r = btn.getBoundingClientRect(); f.style.left = (r.right + 6) + 'px'; f.style.top = Math.max(8, Math.min(innerHeight - f.offsetHeight - 8, r.top)) + 'px';
}
function pickTool(k, chosen) {
  const gr = groupOf(k); if (!gr) return;
  if (k === 'rangevp' && !planOk('proInd')) { toast('El perfil de volumen se desbloquea con el plan Plus'); if (window.CCTPlans) CCTPlans.open('plus'); return; } // igual que el VPVR
  if (k === 'emoji' && !chosen && !matchMedia('(hover: hover) and (pointer: fine)').matches) { askEmo().then(c => { if (c) { setEmo(c); pickTool('emoji', true); } }); return; } // táctil: primero se elige (con ratón, la rejilla sale al pasar el cursor)
  railLast[gr.id] = k; try { localStorage.setItem(RAIL_KEY, JSON.stringify(railLast)); } catch {}
  if (DOPT.hide) { DOPT.hide = false; saveDopt(); render(); }
  startTool(k);
}
function cancelTool() { drawTool = ''; drawPaneKey = null; pending = null; pending2 = null; multi = []; preview = null; updateDrawUI(); scheduleRender(); }
/* ───────── Barra flotante permanente de herramientas favoritas (estilo TradingView) ─────────
   Muestra tus favoritas (★) siempre a mano sobre el gráfico: se mueve arrastrando el asa y con clic derecho se oculta;
   para mostrarla otra vez, clic derecho sobre el gráfico. Posición, visibilidad y favoritas se guardan en tu cuenta. Solo en computadora. */
function placeFavBar() {
  const bar = $('#favBar'), ar = $('#chartArea'); if (!bar || !ar) return;
  if (!deskMQ.matches) { placeFab(); return; } // celular: el botón estrella se mueve libremente y la barra se abre a su lado
  if (FB.x == null || FB.y == null) { bar.style.left = '50%'; bar.style.top = 'auto'; bar.style.bottom = '50px'; bar.style.transform = 'translateX(-50%)'; return; }
  const aw = ar.clientWidth, ah = ar.clientHeight, bw = bar.offsetWidth, bh = bar.offsetHeight;
  bar.style.transform = 'none'; bar.style.bottom = 'auto';
  bar.style.left = clamp(FB.x * Math.max(0, aw - bw), 0, Math.max(0, aw - bw)) + 'px'; bar.style.top = clamp(FB.y * Math.max(0, ah - bh), 0, Math.max(0, ah - bh)) + 'px';
}
const FAB = 44, FAB_GAP = 8;
// Celular: «fija» = estrella arriba del logo VORTEX que se despliega hacia arriba · «flotante» = la estrella va en la píldora que mueves a donde quieras.
// Se elige en Configuración › Personalización › Barra de herramientas favoritas (se guarda en tu cuenta).
const favStack = () => FB.mode !== 'flotante'; // celular (prueba): favoritos como estrella fija arriba del logo VORTEX que se despliega hacia arriba · false = vuelve a la estrella de la píldora
function placeFab() { // coloca el botón estrella (fracciones mx,my) y abre la barra al lado donde cabe
  const bar = $('#favBar'), fab = $('#favFab'), ar = $('#chartArea'); if (!bar || !ar) return;
  if (!fab && favStack()) { // celular · Fija: las favoritas salen en columna arriba de la cápsula vertical
    const tb = document.querySelector('#chartView .chart-toolbar'), ab = ar.getBoundingClientRect(), r = tb ? tb.getBoundingClientRect() : null, bw = bar.offsetWidth || 46, bh = bar.offsetHeight || 46;
    const cx = r ? r.left - ab.left + r.width / 2 : 22, top = r ? r.top - ab.top : ar.clientHeight - 80;
    bar.style.left = clamp(cx - bw / 2, 2, Math.max(2, ar.clientWidth - bw - 2)) + 'px'; bar.style.bottom = 'auto';
    bar.style.maxHeight = Math.max(80, top - 16) + 'px'; bar.style.top = Math.max(8, top - Math.min(bh, Math.max(80, top - 16)) - 8) + 'px';
    bar.style.transformOrigin = 'center bottom'; bar.style.setProperty('--fb-from', '0px'); return;
  }
  if (!fab) { // celular: la barra sale justo arriba de la píldora
    const pb = $('#favPillBtn'), ab = ar.getBoundingClientRect(), r = pb ? pb.getBoundingClientRect() : null, bw = bar.offsetWidth, bh = bar.offsetHeight || 44;
    const cx = r ? r.left + r.width / 2 - ab.left : 20, up = !r || (r.top - ab.top) > ar.clientHeight / 2;
    bar.style.left = clamp(cx - bw / 2, 8, Math.max(8, ar.clientWidth - bw - 8)) + 'px'; bar.style.bottom = 'auto';
    bar.style.top = clamp(r ? (up ? r.top - ab.top - bh - 8 : r.bottom - ab.top + 8) : ar.clientHeight - bh - 8, 8, Math.max(8, ar.clientHeight - bh - 8)) + 'px';
    bar.style.transformOrigin = up ? 'center bottom' : 'center top'; bar.style.setProperty('--fb-from', '0px'); return;
  }
  const aw = ar.clientWidth, ah = ar.clientHeight, mw = Math.max(0, aw - FAB), mh = Math.max(0, ah - FAB);
  const fx = FB.mx == null ? 10 : clamp(FB.mx * mw, 0, mw), fy = FB.my == null ? Math.max(0, ah - FAB - 84) : clamp(FB.my * mh, 0, mh);
  fab.style.left = fx + 'px'; fab.style.top = fy + 'px'; fab.style.bottom = 'auto';
  const bw = bar.offsetWidth, bh = bar.offsetHeight || 44; let bx, by = clamp(fy + (FAB - bh) / 2, 8, Math.max(8, ah - bh - 8)), origin = 'left center';
  if (fx + FAB + FAB_GAP + bw <= aw - 8) bx = fx + FAB + FAB_GAP;
  else if (fx - FAB_GAP - bw >= 8) { bx = fx - FAB_GAP - bw; origin = 'right center'; }
  else { bx = clamp(fx + FAB / 2 - bw / 2, 8, Math.max(8, aw - bw - 8)); by = fy > ah / 2 ? fy - bh - FAB_GAP : fy + FAB + FAB_GAP; origin = fy > ah / 2 ? 'center bottom' : 'center top'; }
  bar.style.left = bx + 'px'; bar.style.top = by + 'px'; bar.style.bottom = 'auto'; bar.style.transformOrigin = origin;
  bar.style.setProperty('--fb-from', origin.startsWith('right') ? '14px' : origin.startsWith('left') ? '-14px' : '0px');
}
let fbOpen = false; // celular: la barra va plegada tras un botón flotante con una estrella
function setFbOpen(v) { fbOpen = !!v; const pb = $('#favPillBtn'); if (pb) { pb.classList.toggle('on', fbOpen); pb.setAttribute('aria-expanded', String(fbOpen)); } const b = $('#favBar'), f = $('#favFab'); if (b) { b.classList.toggle('open', fbOpen); b.inert = !fbOpen; } if (f) { f.classList.toggle('open', fbOpen); f.setAttribute('aria-expanded', String(fbOpen)); } }
function wireFab(fab) { // mantener presionado = el botón se "agarra" y se puede mover · toque corto = abrir/cerrar
  let st = null;
  const arm = () => { if (!st || st.moved) return; st.armed = true; fab.classList.add('drag'); if (fbOpen) setFbOpen(false); navigator.vibrate?.(10); };
  fab.addEventListener('pointerdown', e => { if (e.button) return; const ar = $('#chartArea'), r = fab.getBoundingClientRect(), a = ar.getBoundingClientRect(); st = {x: e.clientX, y: e.clientY, ox: e.clientX - r.left, oy: e.clientY - r.top, a, armed: false, moved: false, id: e.pointerId, t: setTimeout(arm, 350)}; try { fab.setPointerCapture(e.pointerId); } catch {} });
  fab.addEventListener('pointermove', e => {
    if (!st || e.pointerId !== st.id) return;
    if (!st.armed) { if (Math.hypot(e.clientX - st.x, e.clientY - st.y) > 10) { clearTimeout(st.t); st.cancel = true; } return; } // se movió antes de tiempo: no es mantener presionado
    st.moved = true;
    const ar = $('#chartArea'), mw = ar.clientWidth - FAB, mh = ar.clientHeight - FAB;
    FB.mx = mw > 0 ? clamp((e.clientX - st.a.left - st.ox) / mw, 0, 1) : 0; FB.my = mh > 0 ? clamp((e.clientY - st.a.top - st.oy) / mh, 0, 1) : 0; placeFab();
  });
  const end = e => { if (!st || e.pointerId !== st.id) return; clearTimeout(st.t); const s0 = st; st = null; fab.classList.remove('drag'); try { fab.releasePointerCapture(e.pointerId); } catch {}
    if (s0.moved) syncUi(); else if (!s0.armed && !s0.cancel && e.type === 'pointerup') { setFbOpen(!fbOpen); placeFab(); } };
  fab.addEventListener('pointerup', end); fab.addEventListener('pointercancel', end);
  fab.addEventListener('contextmenu', e => e.preventDefault());
  fab.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFbOpen(!fbOpen); placeFab(); } });
}
function renderFavBar() {
  { const rail = $('#toolRail'); if (rail && rail.firstChild && rail.dataset.favbar !== (railFavOnBar() ? '1' : '0')) buildRail(); } // se activó/desactivó la barra: los favoritos pasan a la barra izquierda o salen de ella
  const ar = $('#chartArea'); if (!ar) return; let bar = $('#favBar'), fab = $('#favFab');
  const mob = !deskMQ.matches, on = !PANE && (FB.show || (mob && favStack()));
  window.__favMode = FB.mode || 'fija'; { const pb = $('#favPillBtn'); if (pb) pb.hidden = false; } // la estrella siempre vive en la cápsula
  if (!on) { if (bar) bar.remove(); if (fab) fab.remove(); return; }
  if (!bar) { bar = document.createElement('div'); bar.id = 'favBar'; bar.className = 'favbar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Herramientas favoritas'); ar.appendChild(bar); }
  if (fab && mob) { fab.remove(); fab = null; } // celular: la estrella vive en la cápsula (#favPillBtn)
  if (false) { fab = document.createElement('button'); fab.id = 'favFab'; fab.type = 'button'; fab.className = 'fav-fab'; fab.title = 'Herramientas favoritas'; fab.setAttribute('aria-label', 'Herramientas favoritas'); fab.setAttribute('aria-expanded', 'false'); fab.innerHTML = I('star', 22); ar.appendChild(fab); wireFab(fab); }
  if (!mob && fab) { fab.remove(); fab = null; }
  bar.classList.toggle('fb-mobile', mob); bar.classList.toggle('fb-stack', mob && favStack()); if (!(mob && favStack())) bar.style.maxHeight = '';
  /* Celular y tablet: si aún no tienes favoritas, la barra trae las herramientas básicas (antes salía vacía) y un botón para ver TODAS
     y marcar tus ★; cuando ya tienes favoritas salen ellas. El botón de la cápsula es un lápiz sin favoritas y una estrella con favoritas. */
  const favs0 = favTools(), basic = mob && !favs0.length, tools = basic ? MOB_BASIC.map(toolOf).filter(Boolean) : favs0;
  { const pb = $('#favPillBtn'); if (pb && pb.dataset.kind !== (basic ? 'draw' : 'fav')) { pb.dataset.kind = basic ? 'draw' : 'fav'; const sv = pb.querySelector('svg'); if (sv) sv.innerHTML = basic ? '<path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z"/><path d="m14.5 7.5 3 3"/>' : '<path d="M12 3.5 14.6 9l6 .7-4.5 4.1 1.2 5.9L12 16.8 6.7 19.7l1.2-5.9L3.4 9.7l6-.7z"/>'; const t = basic ? 'Herramientas de dibujo' : 'Herramientas favoritas'; pb.title = t; pb.setAttribute('aria-label', t); bar.setAttribute('aria-label', t); } }
  bar.innerHTML = (mob ? '' : '<span class="fb-grip" title="Arrastra para mover · clic derecho: ocultar" aria-label="Mover barra"><svg viewBox="0 0 10 16" width="10" height="16" aria-hidden="true"><g fill="currentColor"><circle cx="2.5" cy="3" r="1.2"/><circle cx="7.5" cy="3" r="1.2"/><circle cx="2.5" cy="8" r="1.2"/><circle cx="7.5" cy="8" r="1.2"/><circle cx="2.5" cy="13" r="1.2"/><circle cx="7.5" cy="13" r="1.2"/></g></svg></span>')
    + (tools.length ? tools.map(t => `<button type="button" class="fb-btn${drawTool === t[0] ? ' on' : ''}" data-fav-tool="${t[0]}" title="${esc(t[1])}" aria-label="${esc(t[1])}">${SV(t[3], 22)}</button>`).join('') : '<span class="fb-empty">Marca ★ en las herramientas para tenerlas aquí</span>')
    + (mob ? `<button type="button" class="fb-btn fb-all" data-fav-x="tools" title="${basic ? 'Todas las herramientas · marca ★ las que más uses para tenerlas aquí' : 'Todas las herramientas'}" aria-label="Todas las herramientas">${SV('<rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><path d="M16.75 13.5v6.5M13.5 16.75H20"/>', 20)}</button>` : '')
    ;
  if (mob) { setFbOpen(fbOpen); if (fab) fab.classList.toggle('active', !!drawTool); const pb = $('#favPillBtn'); if (pb) pb.classList.toggle('active', !!drawTool); placeFab(); } else { bar.classList.remove('open'); bar.inert = false; }
  placeFavBar();
}
function setFavBar(show) { FB.show = !!show; syncUi(); renderFavBar(); toast(FB.show ? 'Barra de favoritos visible' : 'Barra de favoritos oculta · clic derecho sobre el gráfico para mostrarla'); }
{
  const ar = $('#chartArea');
  ar.addEventListener('click', e => { const x = e.target.closest('[data-fav-x]'); if (x) { setFbOpen(false); const t = x.dataset.favX === 'undo' ? $('#undoDraw') : document.querySelector('.chart-toolbar [data-panel="tools"]'); if (t) t.click(); return; } const b = e.target.closest('[data-fav-tool]'); if (!b) return; const k = b.dataset.favTool; if (!deskMQ.matches) setFbOpen(false); if (drawTool === k) cancelTool(); else pickTool(k); });
  ar.addEventListener('pointerdown', e => { if (fbOpen && !deskMQ.matches && !e.target.closest('#favBar, #favFab')) setFbOpen(false); }, true); // tocar el gráfico pliega la barra
  ar.addEventListener('pointerdown', e => {
    if (e.button !== 0) return; const gr = e.target.closest('.fb-grip'); if (!gr) return; const bar = $('#favBar'); if (!bar) return; e.preventDefault();
    const r = ar.getBoundingClientRect(), br = bar.getBoundingClientRect(), ox = e.clientX - br.left, oy = e.clientY - br.top;
    const mv = ev => { const aw = ar.clientWidth - bar.offsetWidth, ah = ar.clientHeight - bar.offsetHeight; FB.x = aw > 0 ? clamp((ev.clientX - r.left - ox) / aw, 0, 1) : 0; FB.y = ah > 0 ? clamp((ev.clientY - r.top - oy) / ah, 0, 1) : 0; placeFavBar(); };
    const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); syncUi(); };
    addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  });
  ar.addEventListener('contextmenu', e => {
    { const fb = $('#favBar'), q = fb && fb.getBoundingClientRect(); if (!e.target.closest('#favBar') && !(q && e.clientX >= q.left && e.clientX <= q.right && e.clientY >= q.top && e.clientY <= q.bottom)) return; } e.preventDefault(); e.stopImmediatePropagation();
    document.querySelectorAll('.chart-ctx').forEach(x => x.remove());
    const m = document.createElement('div'); m.className = 'pop-menu chart-ctx';
    m.innerHTML = `<button data-a="hide">${I('eyeoff', 16)}<span>Ocultar barra de favoritos</span></button><button data-a="pos">${I('reset', 16)}<span>Volver a su lugar</span></button>`;
    document.body.appendChild(m); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, e.clientX)) + 'px'; m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, e.clientY)) + 'px';
    const close = () => { uxOut(m); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); }, away = ev => { if (!m.contains(ev.target)) close(); }, esc = ev => { if (ev.key === 'Escape') close(); };
    setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc, true); });
    m.onclick = ev => { const b = ev.target.closest('[data-a]'); if (!b) return; close(); if (b.dataset.a === 'hide') setFavBar(false); else { FB.x = FB.y = null; syncUi(); placeFavBar(); } };
  }, true);
  { let lp = null; // celular: mantener presionado el asa abre el mismo menú
    ar.addEventListener('pointerdown', e => { if (e.pointerType !== 'touch' || !e.target.closest('.fb-grip')) return; const x = e.clientX, y = e.clientY; clearTimeout(lp); lp = setTimeout(() => { lp = null; ar.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: x, clientY: y})); }, 600); });
    ['pointermove', 'pointerup', 'pointercancel'].forEach(t => addEventListener(t, () => { if (lp) { clearTimeout(lp); lp = null; } }));
  }
  window.addEventListener('resize', () => { renderFavBar(); });
  deskMQ.addEventListener && deskMQ.addEventListener('change', renderFavBar);
}
function clearAllDrawings() {
  if (!getDrawings().length) { toast('No hay dibujos en este gráfico'); return; }
  vxAsk({title: '¿Borrar todos los dibujos?', text: 'Se quitan de este gráfico. Ctrl+Z los recupera.', ok: 'Borrar todo', danger: true, always: true}).then(y => { if (y) { snapDraw(); setDrawings([]); selectedId = null; updateDrawUI(); render(); } });
}
const OPT_MSG = {magnet: ['Imán desactivado', 'Imán activado: se ajusta a máximos, mínimos y cierres'], stay: ['La herramienta se desactiva tras dibujar', 'Herramienta fija: sigue activa tras dibujar'], lock: ['Dibujos desbloqueados', 'Dibujos bloqueados: no se pueden seleccionar'], hide: ['Dibujos visibles', 'Dibujos ocultos']};
function toggleOpt(k) {
  if (k === 'clear') { clearAllDrawings(); return; }
  DOPT[k] = !DOPT[k]; saveDopt();
  if (k === 'lock' && DOPT.lock) { selectedId = null; updateDrawUI(); }
  if (k === 'hide' && DOPT.hide) { selectedId = null; updateDrawUI(); }
  syncRail(); render(); toast(OPT_MSG[k][DOPT[k] ? 1 : 0]);
}
(() => {
  const rail = $('#toolRail'); if (!rail) return;
  rail.addEventListener('click', e => {
    const fav = e.target.closest('[data-ftool]'); if (fav) { closeFly(); pickTool(fav.dataset.ftool); return; }
    const cav = e.target.closest('[data-fly]'), grp = e.target.closest('[data-group]'), opt = e.target.closest('[data-opt]');
    if (e.target.closest('[data-curfly]')) { openCurFly(e.target.closest('.rail-btn'), hoverOK()); return; } // con ratón el menú ya está abierto por el hover: el clic en la flechita no lo cierra
    if (cav) { openFly(cav.dataset.fly, cav.closest('.rail-btn'), hoverOK()); return; }
    closeFly();
    if (grp) { pickTool(grp.dataset.last); return; }
    if (opt && opt.dataset.opt === 'tree') { toggleObjTree(opt); return; }
    if (opt) { const k = opt.dataset.opt; if (k === 'clear' || k === 'hide') { const r = opt.getBoundingClientRect(); (k === 'clear' ? openClearMenu : openVisMenu)({left: r.right + 10, right: r.right, top: r.bottom, bottom: r.top - 8}); return; } toggleOpt(k); return; } // ojo y basura: menú con dibujos / indicadores
    if (e.target.closest('[data-rail="cursor"]')) cancelTool();
  });
  rail.addEventListener('contextmenu', e => { if (e.target.closest('[data-rail="cursor"]')) { e.preventDefault(); openCurFly(e.target.closest('.rail-btn')); return; } const grp = e.target.closest('[data-group]'); if (!grp) return; e.preventDefault(); openFly(grp.dataset.group, grp); });
  document.addEventListener('click', e => {
    const stf = e.target.closest('#railFly [data-star]'); if (stf) { e.stopPropagation(); toggleFav(stf.dataset.star); return; }
    const cu = e.target.closest('#railFly [data-cur]'); if (cu) { closeFly(); setCursorMode(cu.dataset.cur); return; }
    const em = e.target.closest('#railFly [data-remo]'); if (em) { const c = em.dataset.remo; closeFly(); if (c) { setEmo(c); pickTool('emoji', true); } else askEmo().then(x => { if (x) { setEmo(x); pickTool('emoji', true); } }); return; }
    const it = e.target.closest('#railFly [data-rtool]'); if (it) { const k = it.dataset.rtool; closeFly(); pickTool(k); return; }
    if (!e.target.closest('#railFly,#toolRail')) closeFly();
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeFly(); });
  window.addEventListener('resize', closeFly);
  /* PC con ratón: los menús de cada grupo de herramientas se despliegan con solo pasar el cursor por encima (sin clic).
     Se quedan abiertos mientras el cursor va del botón al menú y se cierran solos al salir. En el celular sigue igual (toque). */
  const hoverOK = () => window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;
  let flyOpenT = 0, flyCloseT = 0;
  const keepFly = () => clearTimeout(flyCloseT), dropFly = (ms = 240) => { clearTimeout(flyCloseT); flyCloseT = setTimeout(closeFly, ms); };
  rail.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || !hoverOK()) return;
    const b = e.target.closest('[data-group],[data-rail="cursor"]'); clearTimeout(flyOpenT);
    if (!b) { if ($('#railFly')) dropFly(); return; }
    keepFly(); const id = b.dataset.group || 'cursor', cur = $('#railFly'); if (cur && cur.dataset.g === id) return;
    flyOpenT = setTimeout(() => { if (!b.matches(':hover')) return; if (id === 'cursor') openCurFly(b, true); else openFly(id, b, true); }, cur ? 30 : 90); // si ya hay un menú abierto, el siguiente sale casi al instante
  });
  rail.addEventListener('pointerleave', e => { if (e.pointerType !== 'mouse') return; clearTimeout(flyOpenT); if ($('#railFly')) dropFly(); });
  document.addEventListener('pointerover', e => {
    if (e.pointerType !== 'mouse' || !hoverOK() || !$('#railFly')) return;
    if (e.target.closest('#railFly')) keepFly(); else if (!e.target.closest('#toolRail')) dropFly();
  });
})();

/* ───────── Árbol de objetos (barra izquierda, junto al imán/candado/ojo) ─────────
   Lista todo lo que hay en el gráfico, como en TradingView: dibujos (el de arriba es el que queda al frente) e indicadores.
   Arrastra una fila para pasarla adelante o atrás; botones para mandar un dibujo detrás de las velas, bloquear, ocultar o borrar.
   Los indicadores usan los mismos botones de la leyenda (ocultar, ajustes, quitar) y se reordenan igual que arrastrando su nombre. */
let objTreeOn = false, objTreeSig = '';
/* Lugar de las velas. Por defecto cada indicador va donde siempre (volumen, VPVR y liquidaciones detrás; lo demás delante). state.candleZ solo guarda lo que
   el usuario cambió, por pestaña. Los dibujos usan su «bk» de siempre. Fijadas hasta arriba o hasta abajo, también mandan sobre lo que se agregue después. */
const CZ_BACK = /^m:(volume|vpvr|liqmap)(?![a-z0-9])/i;
const czLock = () => (state.candleZ || {}).lock || '';
const czNat = id => CZ_BACK.test(id) ? -1 : 1;
const czFront = id => { const l = czLock(); return l === 'top' ? false : l === 'bot' ? true : ((state.candleZ || {})[id] || czNat(id)) > 0; }; // ¿el indicador va delante de las velas?
const czBk = d => { const l = czLock(); return l === 'top' ? true : l === 'bot' ? false : !!d.bk; }; // ¿el dibujo va detrás de las velas?
function czPut(inds, draws, quiet) { // inds: Map(id → true delante / false detrás) · draws: Map(id → true detrás / false delante)
  const z = {...(state.candleZ || {})};
  for (const [id, f] of inds) { const v = f ? 1 : -1; if (v === czNat(id) && id !== 'm:liqmap') delete z[id]; else z[id] = v; } // liquidaciones tiene partes delante y detrás: «detrás» se guarda para mandarlas todas
  state.candleZ = z;
  if ([...draws].some(([id, k]) => getDrawings().some(d => d.id === id && !!d.bk !== k))) setDrawings(getDrawings().map(d => { if (!draws.has(d.id) || !!d.bk === draws.get(d.id)) return d; const n = {...d}; if (draws.get(d.id)) n.bk = true; else delete n.bk; return n; }));
  else if (!quiet) save();
}
const czMain = () => otIndGroups().filter(r => r.grp === 'main');
const czAll = front => czPut(new Map(czMain().map(r => [r.pk, front])), new Map(getDrawings().map(d => [d.id, !front]))); // todo delante / todo detrás de las velas
const czPlace = () => !czMain().some(r => czFront(r.pk)) && !getDrawings().some(d => !czBk(d)) ? 'top' : !czMain().some(r => !czFront(r.pk)) && !getDrawings().some(czBk) ? 'bot' : 'mid';
const OT_IC = {candles: '<path d="M7 4v16M17 6v13"/><rect x="5" y="8" width="4" height="7" rx=".6" fill="currentColor"/><rect x="15" y="9" width="4" height="6" rx=".6"/>', top: '<path d="M5 4h14M12 20V9M7 13l5-5 5 5"/>', bottom: '<path d="M5 20h14M12 4v11M7 11l5 5 5-5"/>', grip: '<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01"/>', back: '<rect x="3" y="3" width="12" height="12" rx="2"/><path d="M9 21h10a2 2 0 0 0 2-2V9"/>', front: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>', gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/>', ind: '<path d="M3 17l5-6 4 3 6-8 3 4"/>', unlock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>'};
function otDrawName(d) { const t = toolOf(d.type), base = t ? t[1] : d.type === 'brush' ? 'Pincel' : 'Dibujo', lab = String(d.label || (d.type === 'text' || d.type === 'note' || d.type === 'callout' ? d.text || '' : '') || '').trim(); return lab ? `${base} · ${lab.slice(0, 22)}` : base; }
function otDrawIc(d) { const t = toolOf(d.type); return t ? t[3] : IC.brush || IC.trend; }
function otIndGroups() { // filas de indicadores en el orden en que salen en la leyenda, agrupadas por lugar (sobre el precio, panel arriba, panel abajo)
  const out = [], seen = new Set();
  for (const r of treeInds) {
    const a = r.act || {}, id = a.sid || a.key || '', k = a.t + ':' + id + ':' + (a.pane || ''); if (!a.t || seen.has(k)) continue; seen.add(k);
    const pk = a.mid || (a.t === 'std' ? a.key : a.t === 'pine' ? 'pine:' + a.sid : '');
    const grp = a.mid ? 'main' : paneLayout.top.some(q => q.key === pk) ? 'top' : paneLayout.bot.some(q => q.key === pk) ? 'bot' : '';
    out.push({text: r.text, act: a, id, dim: r.dim, pk, grp});
  }
  return out;
}
function objTreeHtml() {
  const all = otIndGroups(), rk = r => r.grp !== 'main' ? 2 : czFront(r.pk) ? 0 : 1, inds = [0, 1, 2].flatMap(k => all.filter(r => rk(r) === k)), nMain = inds.filter(r => r.grp === 'main').length; // lo que va delante de las velas, las velas y lo que va detrás
  const ds0 = getDrawings().slice().reverse(), dF = ds0.filter(d => !czBk(d)), dB = ds0.filter(czBk), ds = [...dF, ...dB], lk = czLock(), pl = czPlace();
  const b = (act, ic, t, on) => `<button type="button" class="ot-b${on ? ' on' : ''}" data-ot="${act}" title="${esc(t)}" aria-label="${esc(t)}">${SVX(ic, 15)}</button>`;
  const dRow = d => `<div class="ot-row${d.id === selectedId ? ' sel' : ''}${d.hide ? ' off' : ''}" data-otd="${esc(d.id)}" draggable="false"><span class="ot-grip" title="Arrastra para pasarlo adelante o atrás">${SVX(OT_IC.grip, 14)}</span><span class="ot-ic" style="color:${esc(d.col || 'var(--draw, #e9c36e)')}">${SVX(otDrawIc(d), 15)}</span><span class="ot-n">${esc(otDrawName(d))}</span>`
    + b('bk', czBk(d) ? OT_IC.back : OT_IC.front, czBk(d) ? 'Detrás de las velas · tocar para traerlo delante' : 'Delante de las velas · tocar para mandarlo detrás', czBk(d)) + b('lock', d.lock ? IC.lock : OT_IC.unlock, d.lock ? 'Desbloquear' : 'Bloquear', !!d.lock) + b('eye', d.hide ? IC.eyeoff : IC.eye, d.hide ? 'Mostrar' : 'Ocultar', false) + b('del', IC.trash, 'Borrar', false) + `</div>`;
  const vRow = `<div class="ot-row vel${lk ? ' fix' : ''}" data-otv>${lk ? '<span class="ot-grip ghost"></span>' : `<span class="ot-grip" title="Arrastra las velas para ponerlas delante o detrás de cada objeto">${SVX(OT_IC.grip, 14)}</span>`}<span class="ot-ic">${SVX(OT_IC.candles, 15)}</span><span class="ot-n">Velas</span>`
    + b('vtop', OT_IC.top, 'Velas hasta arriba de todo', pl === 'top') + b('vbot', OT_IC.bottom, 'Velas hasta abajo de todo', pl === 'bot') + b('vlock', lk ? IC.lock : OT_IC.unlock, lk ? 'Velas fijadas · tocar para soltarlas' : 'Fijar las velas en este lugar', !!lk) + `</div>`;
  const inD = dB.length > 0 && !inds.some(r => rk(r) === 0); // con dibujos detrás y ningún indicador delante, las velas van entre los dibujos
  const dRows = dF.map(dRow).join('') + (inD ? vRow : dB.length ? '<div class="ot-sub" data-ots>Detrás de las velas</div>' : '') + dB.map(dRow).join('');
  const gName = {main: 'Sobre el precio', top: 'Panel de arriba', bot: 'Paneles de abajo', '': 'Otros'};
  let iRows = '', lastG = null, vIn = inD;
  const putV = () => { if (!vIn) { vIn = true; iRows += vRow; } };
  if (!nMain && !inD) { iRows += `<div class="ot-sub">${gName.main}</div>`; putV(); }
  for (const r of inds) {
    if (rk(r) && nMain && r.grp !== 'main') putV();
    if (r.grp !== lastG) { lastG = r.grp; if (inds.filter(x => x.grp === r.grp).length) iRows += `<div class="ot-sub">${gName[r.grp] || ''}</div>`; }
    if (rk(r) === 1) putV();
    const d = `data-leg="${esc(r.act.t)}" data-id="${esc(r.id)}"`, many = r.grp && (r.grp === 'main' || inds.filter(x => x.grp === r.grp).length > 1);
    iRows += `<div class="ot-row ind${r.dim ? ' off' : ''}" data-oti="${esc(r.pk)}" data-otg="${esc(r.grp)}">${many ? `<span class="ot-grip" title="Arrastra para cambiar el orden">${SVX(OT_IC.grip, 14)}</span>` : '<span class="ot-grip ghost"></span>'}<span class="ot-ic">${SVX(OT_IC.ind, 15)}</span><span class="ot-n">${esc(r.text)}</span>`
      + `<button type="button" class="ot-b" ${d} data-do="set" title="Ajustes" aria-label="Ajustes">${SVX(OT_IC.gear, 15)}</button>${codeOk(r.act.t, r.id) ? `<button type="button" class="ot-b" ${d} data-do="code" title="Ver código" aria-label="Ver código">${SVX(IC_CODE, 15)}</button>` : ''}<button type="button" class="ot-b" ${d} data-do="eye" title="${r.dim ? 'Mostrar' : 'Ocultar'}" aria-label="${r.dim ? 'Mostrar' : 'Ocultar'}">${SVX(r.dim ? IC.eyeoff : IC.eye, 15)}</button><button type="button" class="ot-b" ${d} data-do="del" title="Quitar del gráfico" aria-label="Quitar del gráfico">${SVX(IC.trash, 15)}</button></div>`;
  }
  putV();
  return `<div class="ot-head"><b>Árbol de objetos</b><button type="button" class="ot-x" data-ot-close aria-label="Cerrar">✕</button></div>
    <div class="ot-scroll"><div class="ot-sec"><span>Dibujos</span><em>${ds.length}</em></div>${dRows || '<p class="ot-empty">Aún no hay dibujos en este gráfico.</p>'}
    <div class="ot-sec"><span>Indicadores</span><em>${inds.length}</em></div>${iRows}${inds.length ? '' : '<p class="ot-empty">No hay indicadores en el gráfico.</p>'}</div>
    <small class="ot-foot">Arriba = al frente. Arrastra las filas para ordenarlas.</small>`;
}
function objTreeSig2() { return getDrawings().map(d => d.id + (d.hide ? 'h' : '') + (d.lock ? 'l' : '') + (d.bk ? 'b' : '') + (d.col || '') + (d.label || d.text || '')).join(',') + '|' + selectedId + '|' + treeInds.map(r => r.text + (r.dim ? '~' : '')).join(',') + '|' + paneLayout.top.length + paneLayout.bot.length + '|' + JSON.stringify(state.candleZ || {}); }
function objTreeSync(force) { const el = document.getElementById('objTree'); if (!el) { objTreeOn = false; return; } if (el.dataset.drag) return; const sg = objTreeSig2(); if (!force && sg === objTreeSig) return; objTreeSig = sg; const sc = el.querySelector('.ot-scroll'), top = sc ? sc.scrollTop : 0; el.innerHTML = objTreeHtml(); const s2 = el.querySelector('.ot-scroll'); if (s2) s2.scrollTop = top; }
function placeObjTree(el, btn) { const r = (btn || document.querySelector('#toolRail [data-opt="tree"]') || {getBoundingClientRect: () => ({right: 52, bottom: innerHeight - 20})}).getBoundingClientRect(); el.style.left = Math.round(r.right + 8) + 'px'; el.style.bottom = Math.max(8, Math.round(innerHeight - r.bottom)) + 'px'; }
function closeObjTree() { const el = document.getElementById('objTree'); if (el) uxOut(el); objTreeOn = false; syncRail(); }
function toggleObjTree(btn) {
  if (document.getElementById('objTree')) { closeObjTree(); return; }
  const el = document.createElement('div'); el.id = 'objTree'; el.className = 'obj-tree rail-fly'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Árbol de objetos');
  document.body.appendChild(el); objTreeOn = true; objTreeSig = ''; legSig = ''; render(); objTreeSync(true); placeObjTree(el, btn); syncRail();
}
(() => {
  const ordD = ids => { const by = new Map(getDrawings().map(d => [d.id, d])); return ids.slice().reverse().map(id => by.get(id)).filter(Boolean); }; // la lista va del frente al fondo; el arreglo se dibuja del fondo al frente
  document.addEventListener('click', e => {
    const el = e.target.closest('#objTree'); if (!el) { if (objTreeOn && !e.target.closest('#toolRail,.sel-bar,#selPop,.cfg-overlay,.cfg-dlg,#legMenu,.pc-back,.pc-dlg') && !e.target.closest('#chartArea')) closeObjTree(); return; }
    if (e.target.closest('[data-ot-close]')) { closeObjTree(); return; }
    if (e.target.closest('[data-leg]')) { setTimeout(() => objTreeSync(true), 60); return; } // indicadores: lo hace el mismo manejador de la leyenda
    const vb = e.target.closest('[data-otv] [data-ot]');
    if (vb) {
      const k = vb.dataset.ot, lk = czLock(), rest = () => { const {lock, ...z} = state.candleZ || {}; state.candleZ = z; return lock; };
      if (k !== 'vlock' && lk) { toast('Las velas están fijadas: suéltalas con el candado para moverlas'); return; }
      snapDraw();
      if (k === 'vtop') { czAll(false); toast('Velas hasta arriba de todo'); }
      else if (k === 'vbot') { czAll(true); toast('Velas hasta abajo de todo'); }
      else if (lk) { rest(); if (lk === 'mid') save(); else czAll(lk === 'bot'); toast('Velas sueltas: ya las puedes mover'); } // al soltarlas se quedan donde estaban
      else { const p = czPlace(); state.candleZ = {...(state.candleZ || {}), lock: p}; save(); toast(p === 'top' ? 'Velas fijadas hasta arriba, también sobre lo que agregues' : p === 'bot' ? 'Velas fijadas hasta abajo, también con lo que agregues' : 'Velas fijadas en este lugar'); }
      render(); objTreeSync(true); return;
    }
    const row = e.target.closest('[data-otd]'); if (!row) return; const id = row.dataset.otd, d = getDrawings().find(x => x.id === id); if (!d) return;
    const bt = e.target.closest('[data-ot]');
    if (!bt) { selectedId = d.hide ? null : id; updateDrawUI(); render(); objTreeSync(true); return; }
    const k = bt.dataset.ot; if (k === 'bk' && /top|bot/.test(czLock())) { toast('Las velas están fijadas: suéltalas con el candado para cambiar esto'); return; } snapDraw();
    if (k === 'del') { setDrawings(getDrawings().filter(x => x.id !== id)); if (selectedId === id) selectedId = null; toast('Dibujo borrado · Ctrl+Z lo recupera'); }
    else { const key = k === 'eye' ? 'hide' : k; setDrawings(getDrawings().map(x => { if (x.id !== id) return x; const n = {...x}; if (n[key]) delete n[key]; else n[key] = true; return n; })); if (k === 'eye' && selectedId === id) selectedId = null; if (k === 'bk') toast(d.bk ? 'Dibujo delante de las velas' : 'Dibujo detrás de las velas'); }
    updateDrawUI(); render(); objTreeSync(true);
  });
  document.addEventListener('pointerdown', e => { // arrastrar filas para cambiar el orden (dibujos: adelante/atrás · indicadores: su lugar en la leyenda o en los paneles)
    const gp = e.target.closest('#objTree .ot-grip:not(.ghost)'); if (!gp || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = document.getElementById('objTree'), row = gp.closest('.ot-row'); if (!el || !row) return; e.preventDefault();
    const isV = row.hasAttribute('data-otv'), isD = row.hasAttribute('data-otd'), grp = row.dataset.otg;
    const sel = isV ? '[data-otd],[data-otv],[data-oti][data-otg="main"]' : isD ? '[data-otd],[data-ots],.ot-row.vel' : `[data-oti][data-otg="${CSS.escape(grp || '')}"]` + (grp === 'main' ? ',.ot-row.vel' : '');
    const velD = !!el.querySelector('[data-otv] ~ [data-otd]'); // ¿las velas están ahora entre los dibujos?
    const rows = [...el.querySelectorAll(sel)].filter(r => isV || !r.hasAttribute('data-otv') || (isD ? velD : !velD));
    if (rows.length < 2) return;
    el.dataset.drag = '1'; row.classList.add('drag'); const y0 = e.clientY; let moved = false;
    const mv = ev => { ev.preventDefault(); const dy = ev.clientY - y0; if (Math.abs(dy) > 3) moved = true; row.style.transform = `translateY(${dy}px)`;
      const mid = ev.clientY, sib = rows.filter(r => r !== row); let before = null; for (const r of sib) { const b = r.getBoundingClientRect(); if (mid < b.top + b.height / 2) { before = r; break; } }
      sib.forEach(r => r.classList.remove('drop-b', 'drop-a')); if (before) before.classList.add('drop-b'); else sib[sib.length - 1].classList.add('drop-a'); row._before = before; };
    const up = () => { document.removeEventListener('pointermove', mv, true); document.removeEventListener('pointerup', up, true); document.removeEventListener('pointercancel', up, true);
      delete el.dataset.drag; row.classList.remove('drag'); row.style.transform = ''; rows.forEach(r => r.classList.remove('drop-b', 'drop-a'));
      if (!moved) { objTreeSync(true); return; }
      const order = rows.filter(r => r !== row), at = row._before ? order.indexOf(row._before) : order.length; order.splice(at, 0, row);
      const cut = order.findIndex(r => r.hasAttribute('data-otv') || r.hasAttribute('data-ots')), cut0 = rows.findIndex(r => r.hasAttribute('data-otv') || r.hasAttribute('data-ots')), free = !/top|bot/.test(czLock());
      snapDraw();
      if (isV) { // solo cambian los objetos por los que pasaron las velas
        const now = rows.indexOf(row), to = order.indexOf(row), up2 = to < now, hop = up2 ? order.slice(to + 1, now + 1) : order.slice(now, to), id = r => r.dataset.oti;
        czPut(new Map(hop.filter(id).map(r => [id(r), !up2])), new Map(hop.filter(r => r.dataset.otd).map(r => [r.dataset.otd, up2]))); toast('Velas movidas');
      } else if (isD) { const ids = order.filter(r => r.dataset.otd).map(r => r.dataset.otd), a = order.indexOf(row) > cut; setDrawings(ordD(ids)); if (free && cut >= 0 && a !== (rows.indexOf(row) > cut0)) czPut(new Map(), new Map([[row.dataset.otd, a]])); toast('Orden de los dibujos actualizado'); }
      else { if (free && cut >= 0 && (order.indexOf(row) > cut) !== (rows.indexOf(row) > cut0)) czPut(new Map([[row.dataset.oti, order.indexOf(row) < cut]]), new Map(), true); /* se guarda junto con el orden: un solo paso de Deshacer */ const ks = order.filter(r => r.dataset.oti).map(r => r.dataset.oti); paneOrder = [...ks, ...paneOrder.filter(k => !ks.includes(k))].slice(0, 64); savePaneOrder(); legSig = ''; legStruct = ''; }
      render(); objTreeSync(true); };
    document.addEventListener('pointermove', mv, true); document.addEventListener('pointerup', up, true); document.addEventListener('pointercancel', up, true);
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && objTreeOn) closeObjTree(); });
  window.addEventListener('resize', () => { const el = document.getElementById('objTree'); if (el) placeObjTree(el); });
})();

function idxOfTime(t) {
  const n = candles.length; if (!n) return 0; const iv = IV_MS[state.interval];
  if (t <= candles[0].t) return (t - candles[0].t) / iv;
  if (t >= candles[n - 1].t) return n - 1 + (t - candles[n - 1].t) / iv;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (candles[m].t <= t) lo = m; else hi = m; }
  return lo + (t - candles[lo].t) / (candles[lo + 1].t - candles[lo].t);
}
function timeOfIdx(i) {
  const n = candles.length, iv = IV_MS[state.interval];
  if (i <= 0) return candles[0].t + i * iv;
  if (i >= n - 1) return candles[n - 1].t + (i - (n - 1)) * iv;
  const lo = Math.floor(i); return candles[lo].t + (i - lo) * (candles[lo + 1].t - candles[lo].t);
}
const X = i => geo.left + (i - geo.start + .5) * geo.step;
const IDX = x => (x - geo.left) / geo.step + geo.start - .5;
const Y = p => geo.plotTop + (geo.max - p) / (geo.max - geo.min) * geo.plotH;
const PRICE = y => geo.max - (y - geo.plotTop) / geo.plotH * (geo.max - geo.min);
/* ───────── Dibujar sobre los paneles (oscilador, RSI, MACD, scripts…) ─────────
   Un dibujo de panel guarda «pane» (la clave del panel) y sus puntos en los VALORES de ese panel (no en precio). Para medirlo, moverlo o
   pintarlo se cambia un momento la escala (geo) a la del panel: así funcionan TODAS las herramientas igual que en el gráfico de precio. */
const dPaneOf = k => k ? dPanes.find(q => q.key === k) || null : null;
const dPaneAt = pt => geo && pt.x >= geo.left && pt.x < geo.w - geo.right - 4 ? dPanes.find(q => pt.y >= q.top0 && pt.y < q.top0 + q.H) || null : null;
function withPane(k, fn) { const q = dPaneOf(k); if (!k || !q || !geo) return fn(null); const g0 = geo; geo = Object.assign({}, g0, {plotTop: q.top, plotH: q.h, min: q.mn, max: q.mx}); try { return fn(q); } finally { geo = g0; } }
const inPaneCtx = (d, fn) => d && d.pane ? (dPaneOf(d.pane) ? withPane(d.pane, fn) : null) : fn(null); // un dibujo de panel cuyo panel no está a la vista no se mide ni se toca
function snapPoint(pt) {
  if (drawPaneKey && dPaneOf(drawPaneKey) && !snapPoint._in) { snapPoint._in = true; try { return withPane(drawPaneKey, () => { const i = Math.round(IDX(pt.x)); return {t: timeOfIdx(i), p: PRICE(pt.y)}; }); } finally { snapPoint._in = false; } } // en un panel: el valor del panel (sin imán de velas)
  const i = Math.round(IDX(pt.x)); let p = PRICE(pt.y);
  const c = candles[i];
  if (c && DOPT.magnet) { let best = null, bd = 14; for (const v of [c.o, c.h, c.l, c.c]) { const dd = Math.abs(Y(v) - pt.y); if (dd < bd) { bd = dd; best = v; } } if (best != null) p = best; }
  return {t: timeOfIdx(i), p};
}
const px = a => ({x: X(idxOfTime(a.t)), y: Y(a.p)});
/* Geometría de las herramientas nuevas: Fibonacci (tiempo, abanico, círculos), horquilla, triángulo, elipse y patrones de varios puntos */
const ptsPx = d => (d.pts || []).map(px);
const farPt = (a, b, k = 1) => { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return {x: a.x + dx / L * 5000 * k, y: a.y + dy / L * 5000 * k}; };
function pitchRays(d) { // horquilla de Andrews: mediana desde A por el punto medio de B–C, y paralelas por B y C
  const A = px(d.a), B = px(d.b), C = px(d.c), M = {x: (B.x + C.x) / 2, y: (B.y + C.y) / 2}, dx = M.x - A.x, dy = M.y - A.y, L = Math.hypot(dx, dy) || 1;
  return [A, B, C].map(P => [P, {x: P.x + dx / L * 5000, y: P.y + dy / L * 5000}]);
}
function fanRays(d) { const A = px(d.a), B = px(d.b); return dLv(d).map(lv => [A, farPt(A, {x: B.x, y: A.y + (B.y - A.y) * lv})]); }
function fibCircle(d) { const A = px(d.a), B = px(d.b); return {m: {x: (A.x + B.x) / 2, y: (A.y + B.y) / 2}, R: Math.hypot(B.x - A.x, B.y - A.y) / 2}; }
const inTri = (p, a, b, c) => { const s = (p1, p2, p3) => (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y), d1 = s(p, a, b), d2 = s(p, b, c), d3 = s(p, c, a); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
const readableOn = hex => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex || ''); if (!m) return '#10151f'; const l = (.299 * parseInt(m[1], 16) + .587 * parseInt(m[2], 16) + .114 * parseInt(m[3], 16)) / 255; return l > .55 ? '#10151f' : '#ffffff'; };
const dExt = (d, p, q) => [dOpt(d, 'xl') ? farPt(q, p) : p, dOpt(d, 'xr') ? farPt(p, q) : q]; // extremos de una línea con «extender a la izquierda / derecha»
const dFibPrice = (d, lv) => dOpt(d, 'rv') ? d.a.p + (d.b.p - d.a.p) * lv : b_price(d, lv);
const dFibSpan = (d, p, q) => { const x1 = dOpt(d, 'xl') ? geo.left : Math.min(p.x, q.x); let x2 = dOpt(d, 'xr') ? geo.w - geo.right : Math.max(p.x, q.x); if (x2 - x1 < 60) x2 = x1 + 60; return {x1, x2}; };
const dDateTag = t => new Date(t).toLocaleString('es', {day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'});
/* VWAP anclado y perfil de rango fijo: se calculan con las velas cargadas y se guardan hasta que cambie la última vela */
const DCALC = new Map();
const candSig = () => { const n = candles.length, z = candles[n - 1]; return n ? [n, candles[0].t, z.t, z.h, z.l, z.c, z.v].join() : ''; };
function dCalc(d, key, fn) { const k = candSig() + '|' + key, c = DCALC.get(d.id); if (c && c.k === k) return c.v; const v = fn(); if (DCALC.size > 80) DCALC.clear(); DCALC.set(d.id, {k, v}); return v; }
const avwapOf = d => { const i = Math.round(idxOfTime(d.a.t)); return dCalc(d, 'w' + i, () => i < 0 || i >= candles.length ? null : CCTIndicators.anchoredVwap(candles, i)); }; // ancla fuera de lo cargado: no se dibuja (daría otro valor)
function rangeVpOf(d) {
  let i0 = Math.round(idxOfTime(d.a.t)), i1 = Math.round(idxOfTime(d.b.t)); if (i0 > i1) [i0, i1] = [i1, i0]; if (i0 < 0) return null;
  const rows = dOpt(d, 'rw'); return dCalc(d, [i0, i1, rows].join(), () => { const v = CCTIndicators.visibleRangeProfile(candles, i0, i1, {rows, valueArea: 70}); return v ? {...v, hi: Math.max(...v.rows.map(r => r.top)), lo: Math.min(...v.rows.map(r => r.bot))} : null; });
}
const curveCtl = (a, b, c) => ({x: 2 * c.x - (a.x + b.x) / 2, y: 2 * c.y - (a.y + b.y) / 2}); // la curva pasa por c
const curvePts = (a, b, c) => { const q = curveCtl(a, b, c); return Array.from({length: 25}, (_, i) => { const t = i / 24, u = 1 - t; return {x: u * u * a.x + 2 * u * t * q.x + t * t * b.x, y: u * u * a.y + 2 * u * t * q.y + t * t * b.y}; }); };
const fibChanLines = d => { const off = channelOff(d); return dLv(d).map(lv => dExt(d, px({t: d.a.t, p: d.a.p + off * lv}), px({t: d.b.t, p: d.b.p + off * lv}))); };
const signBox = d => { const A = px(d.a), up = d.type === 'signbuy', fs = d.ts || 12, h = fs + 10; g.font = dFont(d, fs); const w = g.measureText(d.text || '').width + 16, y = up ? A.y + 8 : A.y - 8 - h; return {A, up, fs, x: A.x - w / 2, y, w, h}; };
const numR = d => Math.max(9, (d.ts || 12) * .95), emoR = d => 15 * (dOpt(d, 'sz') || 1);
function handlesOf(d) {
  if (d.type === 'brush' || d.lock) return [];
  if (d.type === 'emoji') { const A = px(d.a), r = emoR(d) + 6; return [{key: 'z', x: A.x + r, y: A.y + r}]; } // esquina: cambia el tamaño (para moverlo se arrastra el emoji)
  if (d.type === 'avwap') { const w = avwapOf(d), A = px(d.a); return [{key: 'a', x: A.x, y: w && w.v[0] != null ? Y(w.v[0]) : A.y}]; }
  if (d.type === 'rangevp') { const v = rangeVpOf(d), A = px(d.a), B = px(d.b), y = v ? (Y(v.hi) + Y(v.lo)) / 2 : (A.y + B.y) / 2; return [{key: 'a', x: A.x, y}, {key: 'b', x: B.x, y}]; }
  if (d.pts && MULTI[d.type]) return d.pts.map((q, i) => ({key: 'p' + i, ...px(q)}));
  if (d.type === 'horizontal') return [{key: 'a', x: geo.left + geo.plotW / 2, y: Y(d.a.p)}];
  if (d.type === 'vertical') return [{key: 'a', x: X(idxOfTime(d.a.t)), y: geo.plotTop + geo.plotH / 2}];
  if (ONEPT.includes(d.type)) return [{key: 'a', ...px(d.a)}];
  const hs = [{key: 'a', ...px(d.a)}, {key: 'b', ...px(d.b)}];
  if (d.type === 'long' || d.type === 'short') { const q = posBox(d); hs.push({key: 's', x: (q.x1 + q.x2) / 2, y: q.yS}); } // asa del stop loss
  if (d.c) hs.push({key: 'c', ...px(d.c)});
  return hs;
}
/* Geometría de herramientas compuestas */
function channelOff(d) { // desplazamiento vertical (en precio) de la paralela que pasa por c
  const ia = idxOfTime(d.a.t), ib = idxOfTime(d.b.t), ic = idxOfTime(d.c.t), slope = ib === ia ? 0 : (d.b.p - d.a.p) / (ib - ia);
  return d.c.p - (d.a.p + slope * (ic - ia));
}
function posBox(d) { // Long/Short: entrada = a, objetivo = b, stop espejo a 2:1
  const A = px(d.a), B = px(d.b), x1 = Math.min(A.x, B.x); let x2 = Math.max(A.x, B.x); if (x2 - x1 < 40) x2 = x1 + 40;
  const stop = posStop(d), locked = (stop - d.a.p) * (d.b.p - d.a.p) >= 0; // locked: la caja inteligente ya subió el stop a la entrada o más (ganancia asegurada)
  return {x1, x2, entry: d.a.p, target: d.b.p, stop, yE: Y(d.a.p), yT: Y(d.b.p), yS: Y(stop), manual: Number.isFinite(d.sp), locked, s0: locked && d.sm && Number.isFinite(d.sm.s0) ? d.sm.s0 : stop};
}
function fmtDur(ms) { const m = Math.round(Math.abs(ms) / 6e4), d = Math.floor(m / 1440), h = Math.floor(m % 1440 / 60), mm = m % 60; return d ? `${d} d ${h} h` : h ? `${h} h ${mm} min` : `${mm} min`; }
function markerKind(d) { const c = candles[clamp(Math.round(idxOfTime(d.a.t)), 0, candles.length - 1)]; return c && Math.abs(d.a.p - c.h) <= Math.abs(d.a.p - c.l) ? 'high' : 'low'; }
function segDist(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
  const t = l2 ? clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
function gannRays(d) { const A = px(d.a), B = px(d.b); return dLv(d).map(lv => [A, farPt(A, {x: B.x, y: A.y + (B.y - A.y) * lv})]); }
function regLines(d) { // regresión lineal de los cierres entre dos velas, con bandas a ±2 desviaciones
  const n = candles.length; if (!n) return null; let i0 = clamp(Math.round(idxOfTime(d.a.t)), 0, n - 1), i1 = clamp(Math.round(idxOfTime(d.b.t)), 0, n - 1); if (i0 > i1) [i0, i1] = [i1, i0];
  const m = i1 - i0 + 1; if (m < 3) return null; let sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = i0; i <= i1; i++) { const x = i - i0, y = candles[i].c; sx += x; sy += y; sxx += x * x; sxy += x * y; }
  const k = (m * sxy - sx * sy) / (m * sxx - sx * sx || 1), c0 = (sy - k * sx) / m; let v = 0; for (let i = i0; i <= i1; i++) { const e = candles[i].c - (c0 + k * (i - i0)); v += e * e; }
  const sd = Math.sqrt(v / m), f = (i, o) => ({x: X(i), y: Y(c0 + k * (i - i0) + o)});
  const dv = dOpt(d, 'dv') || 2; return {sd, lines: [0, dv, -dv].map(o => [f(i0, o * sd), f(i1, o * sd)])};
}
function sinePts(d, rightX) { // onda: a es una cresta/valle y b la siguiente; se repite hacia la derecha
  const A = px(d.a), B = px(d.b), dx = B.x - A.x; if (Math.abs(dx) < 6) return []; const mid = (A.y + B.y) / 2, amp = (A.y - B.y) / 2, s = Math.sign(dx), P = [];
  for (let x = A.x, n = 0; n < 900 && x >= geo.left - 12 && x <= rightX + 12; x += 4 * s, n++) P.push({x, y: mid + amp * Math.cos(Math.PI * (x - A.x) / dx)});
  return P;
}
function distToDrawing(d, pt) {
  { const s = dOpt(d, 'sz'); if (s && s !== 1) { const A = px(d.a); pt = {x: A.x + (pt.x - A.x) / s, y: A.y + (pt.y - A.y) / s}; } } // iconos con tamaño propio
  if (d.type === 'emoji') { const A = px(d.a); return Math.max(0, Math.max(Math.abs(pt.x - A.x), Math.abs(pt.y - A.y)) - 14); }
  if (d.type === 'num') { const A = px(d.a); return Math.max(0, Math.hypot(pt.x - A.x, pt.y - A.y) - numR(d)); }
  if (d.type === 'signbuy' || d.type === 'signsell') { const q = signBox(d); return pt.x >= q.x && pt.x <= q.x + q.w && pt.y >= q.y && pt.y <= q.y + q.h ? 0 : Math.hypot(pt.x - q.A.x, pt.y - q.A.y); }
  if (d.type === 'avwap') { const w = avwapOf(d); if (!w) return 1e9; const k = clamp(Math.round(IDX(pt.x)) - w.i0, 0, w.v.length - 1); let m = 1e9; for (let i = Math.max(1, k - 2); i <= Math.min(w.v.length - 1, k + 2); i++) if (w.v[i - 1] != null && w.v[i] != null) m = Math.min(m, segDist(pt, {x: X(w.i0 + i - 1), y: Y(w.v[i - 1])}, {x: X(w.i0 + i), y: Y(w.v[i])})); return Math.min(m, w.v[0] != null ? Math.hypot(pt.x - X(w.i0), pt.y - Y(w.v[0])) : 1e9); }
  if (d.type === 'brush') { let m = 1e9, prev = null; for (const q of d.pts) { const c = {x: X(idxOfTime(q[0])), y: Y(q[1])}; m = Math.min(m, prev ? segDist(pt, prev, c) : Math.hypot(pt.x - c.x, pt.y - c.y)); prev = c; } return Math.max(0, m - (d.w || 3) / 2); }
  if (d.type === 'horizontal') return Math.abs(pt.y - Y(d.a.p));
  if (d.type === 'vertical') return Math.abs(pt.x - X(idxOfTime(d.a.t)));
  if (d.pts && MULTI[d.type]) { const P = ptsPx(d); let m = 1e9; for (let i = 1; i < P.length; i++) m = Math.min(m, segDist(pt, P[i - 1], P[i])); if (d.type === 'hs' && P.length > 4) m = Math.min(m, segDist(pt, P[2], P[4])); return P.length === 1 ? Math.hypot(pt.x - P[0].x, pt.y - P[0].y) : m; }
  if (d.type === 'hray') { const A = px(d.a); return pt.x < A.x - 4 ? 1e9 : Math.abs(pt.y - A.y); }
  if (d.type === 'crossline') { const A = px(d.a); return Math.min(Math.abs(pt.y - A.y), Math.abs(pt.x - A.x)); }
  if (d.type === 'arrowup' || d.type === 'arrowdown') { const A = px(d.a), s = d.type === 'arrowup' ? 1 : -1; return Math.abs(pt.x - A.x) <= 10 && (pt.y - A.y) * s >= -4 && (pt.y - A.y) * s <= 30 ? 0 : Math.hypot(pt.x - A.x, pt.y - A.y); }
  if (d.type === 'note') { const A = px(d.a), w = (d.text || '').length * 7 * (d.ts || 12) / 12 + 16; return pt.x >= A.x - 6 && pt.x <= A.x + w && pt.y >= A.y - 34 && pt.y <= A.y + 2 ? 0 : Math.hypot(pt.x - A.x, pt.y - A.y); }
  if (d.type === 'label') { const A = px(d.a); return pt.x >= A.x - 4 && pt.x <= A.x + 70 && Math.abs(pt.y - A.y) <= 10 ? 0 : Math.hypot(pt.x - A.x, pt.y - A.y); }
  if (['flag', 'check', 'xmark', 'star', 'arrowleft', 'arrowright'].includes(d.type)) {
    const A = px(d.a);
    if (d.type === 'flag') return Math.min(segDist(pt, A, {x: A.x, y: A.y - 26}), Math.max(0, Math.hypot(pt.x - A.x - 8, pt.y - A.y + 20) - 10));
    if (d.type === 'arrowleft' || d.type === 'arrowright') { const sx = d.type === 'arrowleft' ? 1 : -1, dx = (pt.x - A.x) * sx; return dx >= -2 && dx <= 36 && Math.abs(pt.y - A.y) <= 9 ? 0 : Math.hypot(pt.x - A.x, pt.y - A.y); }
    return Math.max(0, Math.hypot(pt.x - A.x, pt.y - A.y) - 9);
  }
  if (d.type === 'text' || d.type === 'marker') {
    const A = px(d.a);
    if (d.type === 'text' && pt.x >= A.x - 4 && pt.x <= A.x + (d.text || '').length * 7 * (d.ts || 12) / 12 + 10 && pt.y >= A.y - (d.ts || 12) - 4 && pt.y <= A.y + 4) return 0;
    return Math.hypot(pt.x - A.x, pt.y - A.y);
  }
  const a = px(d.a), b = px(d.b);
  if (d.type === 'trend' || d.type === 'arrow' || d.type === 'info' || d.type === 'angle') return segDist(pt, ...dExt(d, a, b));
  if (d.type === 'extended') return segDist(pt, farPt(a, b, -1), farPt(a, b, 1));
  if (d.type === 'regression') { const R = regLines(d); return R ? Math.min(...R.lines.map(([p, q]) => segDist(pt, p, q))) : segDist(pt, a, b); }
  if (d.type === 'cyclic') { if (pt.y < geo.plotTop || pt.y > geo.plotTop + geo.plotH) return 1e9; const i0 = idxOfTime(d.a.t), u = idxOfTime(d.b.t) - i0; if (!u) return 1e9; let m = 1e9; for (let k = 0; k < 200; k++) m = Math.min(m, Math.abs(pt.x - X(i0 + u * k))); return m; }
  if (d.type === 'sinewave') { const P = sinePts(d, geo.w - geo.right); let m = 1e9; for (let i = 1; i < P.length; i++) m = Math.min(m, segDist(pt, P[i - 1], P[i])); return P.length ? m : segDist(pt, a, b); }
  if (d.type === 'gannfan') return Math.min(...gannRays(d).map(([p, q]) => segDist(pt, p, q)));
  if (d.type === 'rangevp') { const v = planOk('proInd') ? rangeVpOf(d) : null; if (!v) return 1e9; const y1 = Y(v.hi), y2 = Y(v.lo), dx = Math.max(Math.min(a.x, b.x) - pt.x, 0, pt.x - Math.max(a.x, b.x)), dy = Math.max(y1 - pt.y, 0, pt.y - y2); return Math.hypot(dx, dy); }
  if (d.type === 'curve') { if (!d.c) return segDist(pt, a, b); const P = curvePts(a, b, px(d.c)); let m = 1e9; for (let i = 1; i < P.length; i++) m = Math.min(m, segDist(pt, P[i - 1], P[i])); return m; }
  if (d.type === 'fibchannel') return d.c ? Math.min(...fibChanLines(d).map(([p, q]) => segDist(pt, p, q)), segDist(pt, a, b)) : segDist(pt, a, b);
  if (d.type === 'pricenote') return pt.x >= b.x - 6 && pt.x <= b.x + 74 && Math.abs(pt.y - b.y) <= 12 ? 0 : segDist(pt, a, b);
  if (d.type === 'circle') { const r = Math.hypot(pt.x - a.x, pt.y - a.y), R = Math.hypot(b.x - a.x, b.y - a.y); return r <= R ? 0 : r - R; }
  if (d.type === 'callout') { const w = (d.text || '').length * 7 * (d.ts || 12) / 12 + 16; return pt.x >= b.x - w / 2 && pt.x <= b.x + w / 2 && pt.y >= b.y - 12 && pt.y <= b.y + 12 ? 0 : segDist(pt, a, b); }
  if (d.type === 'parallelogram') { if (!d.c) return segDist(pt, a, b); const c = px(d.c), e = {x: a.x + c.x - b.x, y: a.y + c.y - b.y}; return inTri(pt, a, b, c) || inTri(pt, a, c, e) ? 0 : Math.min(segDist(pt, a, b), segDist(pt, b, c), segDist(pt, c, e), segDist(pt, e, a)); }
  if (d.type === 'ellipse') { const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2, rx = Math.max(1, Math.abs(b.x - a.x) / 2), ry = Math.max(1, Math.abs(b.y - a.y) / 2), r = Math.hypot((pt.x - cx) / rx, (pt.y - cy) / ry); return r <= 1 ? 0 : (r - 1) * Math.min(rx, ry); }
  if (d.type === 'triangle') { if (!d.c) return segDist(pt, a, b); const c = px(d.c); return inTri(pt, a, b, c) ? 0 : Math.min(segDist(pt, a, b), segDist(pt, b, c), segDist(pt, c, a)); }
  if (d.type === 'pitchfork') { if (!d.c) return segDist(pt, a, b); return Math.min(...pitchRays(d).map(([p, q]) => segDist(pt, p, q))); }
  if (d.type === 'fibtime') { if (pt.y < geo.plotTop || pt.y > geo.plotTop + geo.plotH) return 1e9; const i0 = idxOfTime(d.a.t), u = idxOfTime(d.b.t) - i0; return Math.min(...dLv(d).map(nn => Math.abs(pt.x - X(i0 + u * nn)))); }
  if (d.type === 'fibfan') return Math.min(...fanRays(d).map(([p, q]) => segDist(pt, p, q)));
  if (d.type === 'fibcircle') { const {m, R} = fibCircle(d), r = Math.hypot(pt.x - m.x, pt.y - m.y); return Math.min(...dLv(d).map(lv => Math.abs(r - R * lv))); }
  if (d.type === 'ray') { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; return segDist(pt, a, {x: a.x + dx / L * 5000, y: a.y + dy / L * 5000}); }
  if (d.type === 'channel') {
    if (!d.c) return segDist(pt, a, b);
    const off = channelOff(d); return Math.min(segDist(pt, ...dExt(d, a, b)), segDist(pt, ...dExt(d, px({t: d.a.t, p: d.a.p + off}), px({t: d.b.t, p: d.b.p + off}))));
  }
  if (d.type === 'long' || d.type === 'short') {
    const q = posBox(d), y1 = Math.min(q.yT, q.yS), y2 = Math.max(q.yT, q.yS);
    return pt.x >= q.x1 && pt.x <= q.x2 && pt.y >= y1 && pt.y <= y2 ? 0 : Math.min(Math.abs(pt.y - q.yT), Math.abs(pt.y - q.yS), Math.abs(pt.y - q.yE)) + (pt.x < q.x1 ? q.x1 - pt.x : pt.x > q.x2 ? pt.x - q.x2 : 0);
  }
  if (d.type === 'fibext') {
    if (!d.c) return segDist(pt, a, b);
    const c = px(d.c), sp = dFibSpan(d, a, c); if (pt.x < sp.x1 - 10 || pt.x > sp.x2 + 10) return 1e9;
    return Math.min(...dLv(d).map(lv => Math.abs(pt.y - Y(d.c.p + (d.b.p - d.a.p) * lv))));
  }
  if (d.type === 'rect' || d.type === 'demand' || d.type === 'supply' || d.type === 'gannbox' || d.type === 'diamond' || d.type === 'measure' || d.type === 'pricerange' || d.type === 'daterange') {
    const x1 = Math.min(a.x, b.x), x2 = dOpt(d, 'xr') ? geo.w - geo.right : Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y);
    if (pt.x >= x1 && pt.x <= x2 && pt.y >= y1 && pt.y <= y2) return 0;
    return Math.min(segDist(pt, {x: x1, y: y1}, {x: x2, y: y1}), segDist(pt, {x: x2, y: y1}, {x: x2, y: y2}), segDist(pt, {x: x2, y: y2}, {x: x1, y: y2}), segDist(pt, {x: x1, y: y2}, {x: x1, y: y1}));
  }
  const sp = dFibSpan(d, a, b); if (pt.x < sp.x1 - 10 || pt.x > sp.x2 + 10) return 1e9;
  return Math.min(...dLv(d).map(lv => Math.abs(pt.y - Y(dFibPrice(d, lv)))), dOpt(d, 'tl') ? segDist(pt, a, b) : 1e9);
}
const b_price = (d, lv) => d.b.p - (d.b.p - d.a.p) * lv;
function hitTest(pt) { if (DOPT.lock || DOPT.hide) return null; const arr = getDrawings(); for (let i = arr.length - 1; i >= 0; i--) if (!arr[i].hide && (inPaneCtx(arr[i], () => distToDrawing(arr[i], pt)) ?? 1e9) < 13) return arr[i]; return null; }
function withLastStyle(d) { const st = (state.lastStyle || {})[tplKind(d)]; if (st) for (const [k, v] of Object.entries(st)) if (k !== 'k' && v != null && d[k] == null) d[k] = v; if (!d.col && TOOL_COL[d.type]) d.col = TOOL_COL[d.type]; if (state.smartAuto && isPos(d) && !d.sm) d.sm = smartNew(); return d; } // última configuración usada en esa herramienta
function commitDrawing(a, b, c) { const k = drawPaneKey; if (k && dPaneOf(k) && !commitDrawing._in) { commitDrawing._in = true; try { return withPane(k, () => commitDrawing(a, b, c)); } finally { commitDrawing._in = false; } }
  const one = ONEPT.includes(drawTool), three = THREEPT.includes(drawTool);
  if (!one) {
    const A = px(a), B = px(b); if (Math.hypot(A.x - B.x, A.y - B.y) < 8) { toast('Los puntos están muy cerca'); pending = null; preview = null; updateDrawUI(); scheduleRender(); return; }
    if (drawTool === 'long' && b.p <= a.p) { toast('Para Long, el objetivo debe quedar arriba de la entrada'); pending = null; preview = null; updateDrawUI(); scheduleRender(); return; }
    if (drawTool === 'short' && b.p >= a.p) { toast('Para Short, el objetivo debe quedar abajo de la entrada'); pending = null; preview = null; updateDrawUI(); scheduleRender(); return; }
  }
  if (three && !c) { pending2 = {a, b}; pending = null; preview = null; updateDrawUI(); scheduleRender(); return; }
  const d = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: drawTool, a, ...(one ? {} : {b}), ...(three ? {c} : {})};
  if (drawTool === 'text' || drawTool === 'note' || drawTool === 'callout') {
    const txt = (prompt(drawTool === 'note' ? 'Texto de la nota:' : 'Texto del dibujo:') || '').trim().slice(0, 80);
    if (!txt) { drawTool = ''; pending = null; preview = null; updateDrawUI(); render(); return; }
    d.text = txt;
  }
  if (drawTool === 'emoji') d.emo = curEmo(); else if (drawTool === 'num') d.text = nextNum(); else if (drawTool === 'signbuy') d.text = 'Compra'; else if (drawTool === 'signsell') d.text = 'Venta';
  if (drawPaneKey && dPaneOf(drawPaneKey)) d.pane = drawPaneKey; drawPaneKey = null; // dibujado sobre un panel
  withLastStyle(d); snapDraw(); setDrawings([...getDrawings(), d]);
  selectedId = DOPT.stay ? null : d.id; if (!DOPT.stay) drawTool = ''; pending = null; pending2 = null; preview = null; updateDrawUI(); render();
}

// Simplificación Ramer–Douglas–Peucker en píxeles: trazos livianos (el estado viaja entero a la cuenta) sin perder la forma
function rdp(P, eps) {
  if (P.length < 3) return P; const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1; const st = [[0, P.length - 1]];
  while (st.length) { const [i, j] = st.pop(); let m = 0, k = -1; for (let n = i + 1; n < j; n++) { const d = segDist(P[n], P[i], P[j]); if (d > m) { m = d; k = n; } } if (k >= 0 && m > eps) { keep[k] = 1; st.push([i, k], [k, j]); } }
  return P.filter((_, i) => keep[i]);
}
function commitMulti() {
  const M = MULTI[drawTool], pts = multi.slice(0, M.n), d = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: drawTool, a: pts[0], pts};
  if (drawPaneKey && dPaneOf(drawPaneKey)) d.pane = drawPaneKey; drawPaneKey = null;
  withLastStyle(d); snapDraw(); setDrawings([...getDrawings(), d]);
  selectedId = DOPT.stay ? null : d.id; if (!DOPT.stay) drawTool = ''; multi = []; pending = null; preview = null; updateDrawUI(); render();
}
const dBrushO = () => { const st = (state.lastStyle || {})[drawTool === 'highlighter' ? 'highlighter' : 'brush']; return st && st.o ? {o: st.o} : {}; }; // opacidad usada la última vez
/* Pincel fugaz: trazos para explicar. No se guardan; cada trazo se queda unos segundos y se desvanece, y al empezar otro el anterior se borra */
const GHOST = [], GHOST_HOLD = 4200, GHOST_FADE = 1100;
let ghostRaf = 0;
const MEAS_T0 = new Map(); // cuándo apareció cada medición (para la animación de entrada)
const ghostAlpha = (s, now) => { const a = s.out ? 1 - (now - s.out) / 260 : 1 - Math.max(0, now - s.t0 - GHOST_HOLD) / GHOST_FADE; return Math.max(0, Math.min(1, a)); };
function ghostTick() { if (ghostRaf) return; const step = () => { ghostRaf = 0; const now = performance.now(); for (let i = GHOST.length - 1; i >= 0; i--) if (ghostAlpha(GHOST[i], now) <= 0) GHOST.splice(i, 1); scheduleRender(); if (GHOST.length) ghostRaf = requestAnimationFrame(step); }; ghostRaf = requestAnimationFrame(step); }
function ghostClearPrev() { const now = performance.now(); GHOST.forEach(s => { if (!s.out) s.out = now; }); if (GHOST.length) ghostTick(); }
function drawGhost(pts, col, w, a) { // trazo con brillo suave (tipo puntero láser)
  if (a <= 0 || pts.length < 2) return; g.save(); g.globalAlpha = a; g.shadowColor = col; g.shadowBlur = 12; drawBrush({type: 'brush', pts, col, w}, false, col); g.shadowBlur = 0; g.globalAlpha = a * .9; drawBrush({type: 'brush', pts, col: 'rgba(255,255,255,.85)', w: Math.max(1, w * .35)}, false, '#fff'); g.restore();
}
function commitBrush(live, pk) {
  if (!live || live.length < 2 || !geo) return;
  if (pk && !commitBrush._in) { if (!dPaneOf(pk)) return; commitBrush._in = true; try { return withPane(pk, () => commitBrush(live, pk)); } finally { commitBrush._in = false; } } // pincel sobre un panel: mismos pasos con la escala del panel
  const P = live.map(q => ({x: X(idxOfTime(q[0])), y: Y(q[1]), q}));
  let eps = 1.1, out = rdp(P, eps); while (out.length > 300 && eps < 20) out = rdp(P, eps *= 1.5);
  if (out.length < 2) return;
  const pts = out.map(o => [Math.round(o.q[0]), +(+o.q[1].toPrecision(8))]);
  if (drawTool === 'ghost') { GHOST.push({pts, pane: pk || null, col: state.brush.c, w: state.brush.w + 1, t0: performance.now()}); ghostTick(); return; } // pincel fugaz: no se guarda, se desvanece solo
  const d = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), type: 'brush', pts, a: {t: pts[0][0], p: pts[0][1]}, col: state.brush.c, w: drawTool === 'highlighter' ? state.brush.w * 3 : state.brush.w, ...(drawTool === 'highlighter' ? {hl: true} : {}), ...(pk ? {pane: pk} : {}), ...dBrushO()};
  snapDraw(); setDrawings([...getDrawings(), d]); selectedId = d.id; updateDrawUI();
}

/* ───────── Render del gráfico ───────── */
let raf = 0;
/* ───────── Movimiento fluido: inercia al desplazar y zoom/ajuste suavizados ───────── */
const REDUCED = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
let glideRaf = 0, glideT = null, inertiaRaf = 0;
function stopMotion() { cancelAnimationFrame(glideRaf); cancelAnimationFrame(inertiaRaf); glideRaf = inertiaRaf = 0; glideT = null; }
const liteMode = () => document.documentElement.classList.contains('vx-lite'); // Modo ligero: sin cristal ni fondo animado. El gráfico se mueve igual de fluido (a la frecuencia de tu pantalla, hasta 120 Hz) en cualquier modo
function glide(t) { // t = {visible?, pan?}: se acerca al objetivo con suavizado exponencial
  if (t.pan === 0 && RP.on()) { delete t.pan; RP.follow(); } // en repetición, «volver a la última vela» = seguirla
  if (REDUCED) { if (t.visible != null) visible = t.visible; if (t.pan != null) pan = t.pan; render(); return; }
  cancelAnimationFrame(inertiaRaf); glideT = Object.assign(glideT || {}, t); if (glideRaf) return;
  let last = performance.now();
  const step = now => {
    const dt = Math.min(48, now - last); last = now; const k = 1 - Math.pow(.0009, dt / 1000); let done = true; const g = glideT;
    if (g.visible != null) { visible += (g.visible - visible) * k; if (Math.abs(g.visible - visible) < .05) visible = g.visible; else done = false; }
    if (g.pan != null) { pan += (g.pan - pan) * k; if (Math.abs(g.pan - pan) < .02) pan = g.pan; else done = false; }
    render(); if (done) { glideRaf = 0; glideT = null; } else glideRaf = requestAnimationFrame(step);
  };
  glideRaf = requestAnimationFrame(step);
}
function inertia(v) { // v en velas/ms; se frena con fricción
  if (REDUCED || Math.abs(v) < .004) return; cancelAnimationFrame(inertiaRaf); let last = performance.now();
  const step = now => { const dt = Math.min(48, now - last); last = now; pan += v * dt; v *= Math.pow(.0035, dt / 1000);
    render(); if (Math.abs(v) > .0015) inertiaRaf = requestAnimationFrame(step); else inertiaRaf = 0; };
  inertiaRaf = requestAnimationFrame(step);
}
/* Mientras te desplazas por cualquier lista o panel (Indicadores, noticias, Screener, ajustes…) o se abre una ventana, el gráfico de atrás sigue vivo
   pero se dibuja unas 5 veces por segundo: el movimiento de la lista va primero. Al soltar, vuelve al instante a su fluidez normal. */
let uiBusyTo = 0, uiDrawT = 0;
const uiBusy = () => performance.now() < uiBusyTo && !gest && !pinch, uiHold = ms => { uiBusyTo = Math.max(uiBusyTo, performance.now() + ms); };
document.addEventListener('scroll', e => { const t = e.target; if (t && t.nodeType === 1 && !(t.closest && t.closest('#chartArea'))) uiHold(160); }, {capture: true, passive: true});
function scheduleRender() {
  if (SG.on && !SG.fl) return; // el panel derecho se está moviendo: al terminar se dibuja una vez
  if (uiBusy()) { if (!uiDrawT && !raf) uiDrawT = setTimeout(() => { uiDrawT = 0; if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); }); }, 200); return; }
  if (!raf) raf = requestAnimationFrame(() => { raf = 0; render(); });
}
let g = null, DPX = 1, DPY = 1;
/* Autoescala suave: al hacer zoom o desplazar, el rango de precios entra y sale de golpe con cada vela y la escala «brincaba» en cada cuadro
   (las velas parecían parpadear). Ahora el rango se acerca al nuevo con una curva suave y muy rápida (~70 ms), igual que en las plataformas profesionales. */
const SMR = new Map(); // rangos suavizados por nombre: precio, volumen y cada panel (RSI, MACD, osciladores de Pine…)
function smoothRange(name, mn, mx) {
  const k = state.symbol + '|' + state.interval + '|' + (state.ctype || ''), now = performance.now(); let s = SMR.get(name);
  if (SG.on && s && s.k === k) return [s.min, s.max]; // la escala no cambia mientras el panel derecho se mueve
  if (REDUCED || !s || s.k !== k || !(s.max > s.min) || !(mx > mn)) { SMR.set(name, {k, min: mn, max: mx, t: now}); return [mn, mx]; }
  const r0 = mx - mn; if (Math.abs(s.max - s.min - r0) > r0 * 8 || s.max < mn - r0 * 4 || s.min > mx + r0 * 4) { SMR.set(name, {k, min: mn, max: mx, t: now}); return [mn, mx]; } // salto enorme (otra fuente, recarga): sin animación
  const dt = Math.max(1, Math.min(40, now - s.t)); s.t = now; const a = 1 - Math.exp(-dt / (RP.playing() ? 190 : now - SG.at < 700 ? 150 : 85)); // en repetición la escala acompaña con más calma
  s.min += (mn - s.min) * a; s.max += (mx - s.max) * a;
  const tol = r0 * .0006;
  if (Math.abs(s.min - mn) < tol && Math.abs(s.max - mx) < tol) { s.min = mn; s.max = mx; } else scheduleRender();
  return [s.min, s.max];
}
const autoSmooth = (mn, mx) => smoothRange('price', mn, mx);
/* Velas en píxeles reales: cuerpo y mecha alineados a la rejilla física de la pantalla (como TradingView), con grosores enteros y mecha centrada.
   Se agrupan por color en un solo trazo (Path2D): menos trabajo por cuadro y más fluido con cientos de velas. */
function candleBoxes(step) {
  const sp = step * DPX, wk = Math.max(1, Math.floor(DPX)); // mecha: 1 px de pantalla (2 en pantallas Retina/4K)
  let bw = Math.round(sp * .8); if (sp - bw < 1 && sp >= 3) bw = Math.floor(sp) - 1; // velas más juntas, pero siempre con un píxel de aire entre ellas
  bw = Math.max(1, Math.min(bw, Math.round(56 * DPX)));
  return {wk: Math.min(wk, bw), bw};
}
function setupCanvas() {
  const el = $('#priceCanvas'), b = el.getBoundingClientRect(), d = Math.min(devicePixelRatio || 1, 3);
  // tamaño real del diseño (sin animaciones): con getBoundingClientRect una animación de escala lo medía más chico y el gráfico «brincaba»
  const r = el.clientWidth && el.clientHeight ? {width: el.clientWidth, height: el.clientHeight} : b;
  const W = Math.round(r.width * d), H = Math.round(r.height * d);
  if (el.width !== W || el.height !== H) { el.width = W; el.height = H; }
  DPX = W / r.width || d; DPY = H / r.height || d; // escala exacta lienzo/CSS: con ella cada vela cae justo sobre los píxeles reales de la pantalla (nítida, sin bordes borrosos)
  g = el.getContext('2d', {alpha: true}); g.setTransform(DPX, 0, 0, DPY, 0, 0); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
  return {w: r.width, h: r.height};
}
function timeLabel(t, prev) { return CCTPrefs.axisLabel(t, prev, state.interval, PR); }
let legRows = [], legSig = '', legStruct = '', grips = [], gripDrag = false, treeInds = [], gripSel = '', gripSelT = 0;
/* Celular/tablet: el borde de un panel (para agrandarlo o achicarlo) primero se SELECCIONA con un toque y luego se arrastra.
   Antes, con rozarlo, el panel cambiaba de tamaño sin querer. Se suelta solo a los 5 s sin usarlo o al tocar otra parte del gráfico. */
function gripPick(key) { gripSel = key || ''; clearTimeout(gripSelT); if (gripSel) gripSelT = setTimeout(() => gripPick(''), 5000); const box = $('#legendBox'); if (box) box.querySelectorAll('.pane-grip').forEach(el => el.classList.toggle('sel', el.dataset.gk === gripSel)); }
function gripTap(pt) { const q = grips.find(g0 => Math.abs(g0.y - pt.y) <= 14 && (!geo || (pt.x >= geo.left && pt.x <= geo.w - geo.right))); if (q && q.key !== gripSel) { gripPick(q.key); try { navigator.vibrate && navigator.vibrate(8); } catch {} toast('Panel seleccionado · arrastra su borde para cambiar la altura'); return true; } if (gripSel) gripPick(''); return false; }
const paneMode = DEV; let paneH = {}, paneScale = 1.25;
let paneOrder = (() => { try { const o = JSON.parse(localStorage.getItem('cct_paneOrder_v1') || '[]'); return Array.isArray(o) ? o.filter(k => typeof k === 'string').slice(0, 64) : []; } catch { return []; } })(); // orden elegido por el usuario para los paneles (RSI, MACD…)
/* ───────── Expandir un panel (botón en su esquina de arriba a la derecha) ─────────
   Sale solo al pasar el ratón por un panel (en el celular/tablet, al tocarlo, unos segundos). Al darle clic ese panel ocupa todo el gráfico:
   el de precio solo (sin osciladores) o solo el oscilador/RSI/MACD/script elegido. Otro clic (o Esc) regresa todo como estaba. */
let paneMax = null, pmHover = null, pmHideT = 0;
const PM_IC = {max: '<path d="M14 4h6v6M10 20H4v-6M20 4l-6.5 6.5M4 20l6.5-6.5"/>', min: '<path d="M20 10h-6V4M4 14h6v6M14 10l6.5-6.5M10 14l-6.5 6.5"/>'};
const pmSvg = (w, ic) => `<svg viewBox="0 0 24 24" width="${w}" height="${w}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PM_IC[ic]}</svg>`;
const pmName = k => k === 'price' ? 'el gráfico de precio' : k === 'rsi' ? 'el RSI' : k.startsWith('pine:') ? 'este panel' : 'este indicador';
function pmWrap() { let w = $('#paneMaxWrap'); if (w) return w; const ca = $('#chartArea'); if (!ca) return null; w = document.createElement('div'); w.id = 'paneMaxWrap'; ca.appendChild(w);
  w.addEventListener('pointerdown', e => { if (e.target.closest('.pane-max-btn')) e.stopPropagation(); });
  w.addEventListener('click', e => { const b = e.target.closest('.pane-max-btn'); if (!b) return; e.stopPropagation(); setPaneMax(paneMax ? null : b.dataset.k); }); return w; }
function pmKeyAt(pt) { // qué panel está bajo el puntero: un panel de abajo/arriba (oscilador, RSI…) o el de precio
  if (!geo || pt.x < geo.left || pt.x > geo.w - 2 || pt.y > geo.h - geo.axisH) return null;
  const q = dPanes.find(z => pt.y >= z.top0 && pt.y < z.top0 + z.H); if (q) return {key: q.key};
  if (pt.y >= geo.plotTop && pt.y < geo.plotTop + geo.plotH + 40) return {key: 'price'};
  return null;
}
/* Un botón tenue en la esquina de arriba a la derecha de CADA panel (siempre a la vista, más visible al pasar el ratón o al tocar el panel) */
function pmPlace() {
  const w = pmWrap(), cv = $('#priceCanvas'); if (!w || !geo || !cv) return;
  const tg = paneMax ? [{key: paneMax, top: (dPanes.find(z => z.key === paneMax) || {top0: geo.plotTop}).top0}]
    : dPanes.length && legOpen ? [{key: 'price', top: geo.plotTop}, ...dPanes.filter(q => q.H >= 34).map(q => ({key: q.key, top: q.top0}))] : []; // solo con la leyenda de indicadores desplegada
  const have = new Map([...w.children].map(b => [b.dataset.k, b]));
  tg.forEach(t => {
    let b = have.get(t.key); have.delete(t.key);
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'pane-max-btn'; b.dataset.k = t.key; w.appendChild(b); }
    const ic = paneMax ? 'min' : 'max'; if (b.dataset.ic !== ic) { b.dataset.ic = ic; b.innerHTML = pmSvg(15, ic); b.classList.remove('pm-pop'); void b.offsetWidth; b.classList.add('pm-pop'); }
    const lx = Math.round(cv.offsetLeft + geo.w - geo.right - 34); let ty = Math.round(cv.offsetTop + t.top + 6);
    { const sh = $('#chartSymHead'); if (sh && sh.offsetParent && sh.offsetLeft + sh.offsetWidth > lx - 4 && ty < sh.offsetTop + sh.offsetHeight + 4 && ty + 26 > sh.offsetTop) ty = sh.offsetTop + sh.offsetHeight + 6; } // no tapar la caja del precio (celular)
    const L = lx + 'px', T = ty + 'px'; if (b.style.left !== L) b.style.left = L; if (b.style.top !== T) b.style.top = T;
    b.classList.toggle('on', !!paneMax); b.classList.toggle('hot', !!pmHover && pmHover.key === t.key);
    const tt = paneMax ? 'Restaurar todos los paneles (Esc)' : `Expandir ${pmName(t.key)}`; if (b.title !== tt) { b.title = tt; b.setAttribute('aria-label', tt); }
  });
  have.forEach(b => b.remove());
  const c = $('#paneMaxCtl'); if (c) { const on = !!paneMax, ic = on ? 'min' : 'max'; c.classList.toggle('on', on); if (c.dataset.ic !== ic) { c.dataset.ic = ic; c.innerHTML = pmSvg(14, ic); }
    c.title = on ? 'Restaurar todos los paneles (Esc)' : dPanes.length ? 'Expandir: solo el gráfico de precio' : 'Expandir panel (agrega un oscilador para usarlo)'; c.classList.toggle('dim', !on && !dPanes.length); c.hidden = !on && !legOpen; }
}
function syncPaneMax() { const ca = $('#chartArea'); if (ca) ca.classList.toggle('pane-maxed', !!paneMax); pmPlace(); }
function setPaneMax(k) {
  if ((k || null) === paneMax || setPaneMax.busy) return; const prev = paneMax;
  const cv = $('#priceCanvas'), ca = $('#chartArea');
  const apply = () => { paneMax = k || null; pmHover = null; if (ca) ca.classList.toggle('pane-maxed', !!paneMax); legSig = ''; legStruct = ''; render(); pmPlace();
    if (paneMax) toast(paneMax === 'price' ? 'Solo el gráfico de precio · Esc para regresar' : 'Panel expandido · Esc para regresar'); };
  // Animación tipo «zoom» sin parpadeo: 1) fotos del gráfico actual en una capa encima (se dejan pintar 2 cuadros mientras el gráfico real sigue igual);
  // 2) se cambia el diseño debajo; 3) el panel elegido crece (o se encoge) hasta su nuevo tamaño y la imagen nueva aparece con un fundido.
  const rectOf = key => { if (!geo) return null; if (key === 'price') { const t = Math.max(0, geo.plotTop), b = Math.min(geo.h - geo.axisH, geo.extraTop); return b - t > 10 ? {y: t, h: b - t} : null; } const q = dPanes.find(z => z.key === key); return q ? {y: q.top0, h: q.H} : null; };
  const fk = k || prev, r0 = cv && ca && !REDUCED ? rectOf(fk) : null;
  if (!r0) { apply(); return; }
  const dpr = cv.width / (cv.offsetWidth || 1), W = cv.offsetWidth, H = cv.offsetHeight;
  const shot = (y, h) => { const c = document.createElement('canvas'); c.width = cv.width; c.height = Math.max(1, Math.round(h * dpr)); c.getContext('2d').drawImage(cv, 0, Math.round(y * dpr), cv.width, c.height, 0, 0, cv.width, c.height); c.style.cssText = `position:absolute;left:0;top:${y}px;width:${W}px;height:${h}px;transform-origin:0 0`; return c; };
  let wrap; try { const o = $('#pmSnap'); if (o) o.remove(); wrap = document.createElement('div'); wrap.id = 'pmSnap'; Object.assign(wrap.style, {left: cv.offsetLeft + 'px', top: cv.offsetTop + 'px', width: W + 'px', height: H + 'px'});
    wrap.append(shot(0, H), shot(r0.y, r0.h)); cv.after(wrap); } catch { apply(); return; }
  setPaneMax.busy = true;
  requestAnimationFrame(() => requestAnimationFrame(() => {
    setPaneMax.busy = false;
    try {
      const [oldAll, strip] = wrap.children; wrap.style.background = getComputedStyle(document.body).getPropertyValue('--bg') || '#05070c';
      apply(); const r1 = rectOf(fk); if (!r1) { wrap.remove(); return; }
      const newAll = shot(0, H); newAll.style.opacity = '0'; wrap.insertBefore(newAll, strip);
      const D = 440, ease = 'cubic-bezier(.22,.8,.24,1)', sy = r1.h / r0.h, dy = r1.y - r0.y, grow = !!k;
      oldAll.animate([{opacity: 1}, {opacity: 0}], {duration: D * .45, easing: 'ease-out', fill: 'forwards'});
      strip.animate([{transform: 'none', opacity: 1}, {transform: `translateY(${dy}px) scaleY(${sy})`, opacity: 1, offset: .78}, {transform: `translateY(${dy}px) scaleY(${sy})`, opacity: 0}], {duration: D, easing: ease, fill: 'forwards'});
      newAll.animate(grow ? [{opacity: 0}, {opacity: 0, offset: .4}, {opacity: 1, offset: .82}, {opacity: 1}] : [{opacity: 0}, {opacity: 0, offset: .05}, {opacity: 1, offset: .6}, {opacity: 1}], {duration: D, easing: 'ease-out', fill: 'forwards'});
      setTimeout(() => wrap.animate([{opacity: 1}, {opacity: 0}], {duration: 90, fill: 'forwards'}).onfinish = () => wrap.remove(), D);
      setTimeout(() => wrap.remove(), D + 400);
    } catch { wrap.remove(); if (paneMax !== (k || null)) apply(); }
  }));
}
(() => {
  const ca = $('#chartArea'); if (!ca) return; let raf2 = 0, last = null;
  const ctl = $('#paneMaxCtl'); if (ctl) ctl.addEventListener('click', e => { e.stopPropagation(); if (paneMax) setPaneMax(null); else if (dPanes.length) setPaneMax('price'); else toast('Agrega un oscilador o RSI para expandir paneles'); });
  const at = e => { const r = $('#priceCanvas').getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
  const hot = h => { const k = h ? h.key : null; if ((pmHover && pmHover.key) === k) return; pmHover = h; pmPlace(); };
  ca.addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || e.buttons) return; last = e; if (raf2) return;
    raf2 = requestAnimationFrame(() => { raf2 = 0; if (last && geo) hot(pmKeyAt(at(last))); });
  }, {passive: true});
  ca.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hot(null); });
  ca.addEventListener('pointerdown', e => { // celular/tablet: al tocar un panel su botón se resalta unos segundos
    if (e.pointerType === 'mouse' || e.target.closest('.pane-max-btn') || !geo) return; const h = pmKeyAt(at(e)); if (!h) return;
    hot(h); clearTimeout(pmHideT); pmHideT = setTimeout(() => hot(null), 2600);
  }, {passive: true});
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && paneMax && !drawTool && !/input|textarea|select/i.test(e.target.tagName || '')) setPaneMax(null); });
})();
let paneLayout = {bot: [], top: [], main: [], mainBase: 0}, mainCount = 0; // paneles de abajo y de arriba tal como se dibujaron: [{key, h}], para poder arrastrarlos
const orderPanes = keys => { const ix = k => { const i = paneOrder.indexOf(k); return i < 0 ? 1e6 : i; }; return keys.map((k, i) => [k, i]).sort((a, b) => ix(a[0]) - ix(b[0]) || a[1] - b[1]).map(x => x[0]); };
const savePaneOrder = () => { try { localStorage.setItem('cct_paneOrder_v1', JSON.stringify(paneOrder)); } catch {} if (typeof syncUi === 'function') syncUi(); };
/* Rango vertical que dejaste en los paneles acotados (osciladores de Pine, RSI, estocástico): se guarda y se queda igual al cambiar de moneda, recargar o abrir en otro dispositivo */
const PANE_KEEP = k => /^pine:|^(rsi|stoch)$/.test(k);
let paneManSaved = (() => { try { const o = JSON.parse(localStorage.getItem('cct_paneMan_v1') || '{}'); return o && typeof o === 'object' ? o : {}; } catch { return {}; } })();
const paneManKeep = () => paneManSaved;
function savePaneMan(key) { if (!PANE_KEEP(key)) return; const pm = paneMan[key]; if (pm) paneManSaved[key] = [+pm.min.toPrecision(8), +pm.max.toPrecision(8)]; else delete paneManSaved[key]; try { localStorage.setItem('cct_paneMan_v1', JSON.stringify(paneManSaved)); } catch {} if (typeof syncUi === 'function') syncUi(); }
let paneRefH = 0; // alto disponible para gráfico + paneles
/* Las alturas se guardan en píxeles: un panel mide lo que le dejaste aunque cambie la ventana, aparezca una barra o agregues otro panel. Si no cabe se aprieta solo mientras tanto.
   Antes era una proporción del alto y por eso «al rato» salía más chico. Las guardadas así se convierten una vez, con la app ya acomodada. */
function paneToPx() { const ks = Object.keys(paneH).filter(k => paneH[k] > 0 && paneH[k] <= 1); if (!ks.length || paneRefH < 220 || gripDrag || document.hidden || paneMax) return; for (const k of ks) paneH[k] = Math.max(40, Math.round(paneH[k] * paneRefH)); savePaneH(); }
setTimeout(paneToPx, 6000);
function restorePaneSizes() { // la altura que dejaste en este aparato vale para todas las pestañas; lo guardado en la pestaña solo se usa si aún no hay ninguna
  if (gripDrag) return;
  const profile = state.ui.panes?.[paneMode], tab = !PANE && state.tabs.find(t => t.id === state.tab);
  const sizes = profile?.paneH ? profile : tab?.cfg?.pn?.byMode?.[paneMode] || profile;
  paneH = {...sizes?.paneH}; paneScale = sizes?.paneScale ?? 1.25;
}
function setPaneSizes(target, sizes) {
  const panes = target.ui.panes || {}, prev = panes[paneMode] || {};
  const heights = sizes.paneH || {}, scale = sizes.paneScale ?? 1.25, tab = PANE ? undefined : target.tab;
  if (prev.sizeTab === tab && prev.paneScale === scale && JSON.stringify(prev.paneH) === JSON.stringify(heights)) return;
  const sizeAt = Math.max(Date.now(), (prev.sizeAt || 0) + 1);
  target.ui = {...target.ui, panes: {...panes, [paneMode]: {...prev, paneH: {...heights}, paneScale: scale, sizeTab: tab, sizeAt}}};
}
function savePaneH() {
  setPaneSizes(state, {paneH, paneScale});
  const tab = !PANE && state.tabs.find(t => t.id === state.tab);
  if (tab) tab.cfg = {...tab.cfg, pn: snapshotPaneSizes(tab.cfg?.pn)};
  syncUi();
}
// Los dos campos antiguos eran compartidos. Se recuperan una vez, solo para la vista que los encontró.
if (!PANE && !Object.values(state.ui.panes || {}).some(p => p.paneH || p.paneScale) && (lsGet('cct_paneH_v1') || lsGet('cct_paneScale'))) {
  const legacy = sanPaneSizes({paneH: readLocal('cct_paneH_v1'), paneScale: Number(lsGet('cct_paneScale'))});
  state.ui.panes = {...state.ui.panes, [paneMode]: {...state.ui.panes?.[paneMode], ...legacy}};
  persistLocal(); try { localStorage.removeItem('cct_paneH_v1'); localStorage.removeItem('cct_paneScale'); } catch {}
}
restorePaneSizes();
function syncUi() { // vuelca las preferencias de interfaz al estado (que se guarda en el dispositivo y en la cuenta)
  const panes = {...state.ui.panes}; panes[paneMode] = {...panes[paneMode], order: paneOrder, man: paneManKeep(), ...(window.CCT_layGive && !PANE ? {lay: CCT_layGive()} : {})};
  state.ui = sanUi({panes, dopt: DOPT, favBar: FB, symMin: SYMMIN, favs: FAVS, myColors: MYCOL, pillFavs: window.CCT_pillFavs ? window.CCT_pillFavs() : (state.ui || {}).pillFavs, prefs: PR, icon: (window.CCTAppIcons && window.CCTAppIcons.selected) || (state.ui && state.ui.icon) || ''}); save();
}
function applyUi() { // al recibir el estado de la cuenta: aplica sus preferencias de interfaz en este dispositivo
  const u = state.ui || {};
  if (Array.isArray(u.myColors)) MYCOL = u.myColors.slice(0, 20);
  const pn = u.panes?.[paneMode] || {};
  restorePaneSizes();
  if (pn.lay && window.CCT_layTake) CCT_layTake(pn.lay);
  if (pn.man) { paneManSaved = {...pn.man}; try { localStorage.setItem('cct_paneMan_v1', JSON.stringify(paneManSaved)); } catch {} }
  if (Array.isArray(pn.order)) { paneOrder = pn.order.slice(0, 64); try { localStorage.setItem('cct_paneOrder_v1', JSON.stringify(paneOrder)); } catch {} }
  if (Array.isArray(u.pillFavs) && window.CCT_setPillFavs) window.CCT_setPillFavs(u.pillFavs);
  if (u.dopt) { Object.assign(DOPT, u.dopt); try { localStorage.setItem(DOPT_KEY, JSON.stringify(DOPT)); } catch {} }
  if (u.icon && window.CCTAppIcons && window.CCTAppIcons.selected !== u.icon) window.CCTAppIcons.apply(u.icon);
  if (Array.isArray(u.favs)) { FAVS = u.favs.slice(0, 24); try { localStorage.setItem(FAV_KEY, JSON.stringify(FAVS)); } catch {} if (typeof buildRail === 'function') buildRail(); }
  if (u.prefs) { PR = CCTPrefs.sanitize(u.prefs); if (typeof renderPrefs === 'function') renderPrefs(); }
  if (u.favBar) FB = Object.assign({show: true, x: null, y: null, mx: null, my: null, mode: 'fija'}, u.favBar);
  if (typeof u.symMin === 'boolean' && u.symMin !== SYMMIN) { SYMMIN = u.symMin; applySymMin(false); }
  if (typeof renderFavBar === 'function') renderFavBar();
}
window.addEventListener('cct-theme', () => { const id = window.CCTAppIcons && window.CCTAppIcons.selected; if (id && (state.ui || {}).icon !== id && typeof save === 'function') syncUi(); });
const LEG_FONT = '600 13px system-ui';
const legBtnH = () => (window.matchMedia && matchMedia('(max-width:760px)').matches ? 26 : 22);
const legStep = () => legBtnH() + 4; // separación vertical entre filas con botones
function legAt(text, x, y, act, dim) {
  const tw = g.measureText(text).width, pk = act.mid || (act.t === 'std' ? act.key : act.t === 'pine' ? 'pine:' + act.sid : ''), grp = act.mid ? (mainCount > 1 ? [0, 0] : null) : pk && [paneLayout.bot, paneLayout.top].find(L => L.some(q => q.key === pk)); // solo los nombres de paneles (con otro panel con quien cambiar de lugar) se pueden arrastrar
  legRows.push({x: x + tw + 8, y: y - Math.round(legBtnH() / 2 + 5), act, dim: !!dim, tw, hk: grp && grp.length > 1 ? pk : ''});
}
/* Leyenda de indicadores plegable: cerrada solo se ve «N indicadores»; abierta muestra nombres, valores y botones (ocultar, ajustes, eliminar) */
let legOpen = lsGet('cct_legOpen_v1') === '1', legN = 0;
function legLabel(text, x, y, act, dim) {
  legN++; treeInds.push({text: String(text), act, dim: !!dim}); if (!legOpen || y < 0 || y > g.canvas.clientHeight + 8) return; /* fuera de la vista (p. ej. con un panel expandido): sin fila */ const f = g.font; g.font = LEG_FONT;
  const css = getComputedStyle(document.documentElement), muted = css.getPropertyValue('--muted').trim().toLowerCase(), fg = css.getPropertyValue('--text').trim();
  if (fg) { // nombres más legibles: activos casi blancos (los que traen su propio color no se tocan) y ocultos atenuados pero claros
    if (dim) { g.fillStyle = muted; g.globalAlpha = .5; }
    else if (String(g.fillStyle).toLowerCase() === muted) g.fillStyle = fg;
  }
  legGlass(text, x, y, act); g.fillText(text, x, y); legAt(text, x, y, act, dim); g.font = f;
}
/* Cristal oscuro (liquid glass) detrás de cada fila de la leyenda abierta: cubre el nombre y sus botones para que no se pierdan con las velas.
   Se hace en el mismo lienzo: se desenfoca lo que hay detrás del recuadro y encima va un velo oscuro con borde fino y brillo arriba. */
const legW = new Map(), legKey = act => (act.t || '') + ':' + (act.sid || act.key || act.mid || '');
function legGlass(text, x, y, act) {
  const tw = g.measureText(text).width, bw = legW.get(legKey(act)) || 3 * (legBtnH() + 7), H = legBtnH() + 2, x0 = x - 7, w = tw + 8 + bw + 9, y0 = y - 5 - H / 2, r = H / 2;
  const cv = g.canvas, k = cv.width / (cv.clientWidth || cv.width) || 1, prev = g.fillStyle, pa = g.globalAlpha;
  g.save(); g.globalAlpha = 1; g.beginPath(); g.roundRect ? g.roundRect(x0, y0, w, H, r) : g.rect(x0, y0, w, H); g.clip();
  try { if ('filter' in g) { g.filter = 'blur(12px) saturate(1.2)'; const m = 14; g.drawImage(cv, Math.max(0, (x0 - m) * k), Math.max(0, (y0 - m) * k), (w + 2 * m) * k, (H + 2 * m) * k, x0 - m, y0 - m, w + 2 * m, H + 2 * m); g.filter = 'none'; } } catch (e) {}
  g.fillStyle = document.body.classList.contains('light') || document.documentElement.classList.contains('light') ? 'rgba(255,255,255,.62)' : 'rgba(14,18,28,.34)'; g.fillRect(x0, y0, w, H); // velo plano y translúcido (sin reflejo): estilo liquid glass minimalista
  g.restore(); g.save(); g.beginPath(); g.roundRect ? g.roundRect(x0 + .5, y0 + .5, w - 1, H - 1, r) : g.rect(x0 + .5, y0 + .5, w - 1, H - 1); g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 1; g.stroke(); g.restore();
  g.fillStyle = prev; g.globalAlpha = pa;
}
function syncLegToggle() {
  const b = $('#legToggle'); if (!b) return; b.hidden = !legN; if (!legN) return;
  // solo se escribe lo que cambió: reescribir el texto y los atributos en cada cuadro obligaba al navegador a recalcular la página entera (zoom trabado)
  const k = legN + '|' + legOpen; if (b._k === k) return; b._k = k;
  setTxt($('#legCount'), legN === 1 ? '1 indicador' : legN + ' indicadores');
  b.classList.toggle('open', legOpen); b.setAttribute('aria-expanded', legOpen ? 'true' : 'false');
  b.title = legOpen ? 'Ocultar las opciones de los indicadores' : 'Mostrar los indicadores y sus opciones (ocultar, ajustes, eliminar)';
}
/* Ver código: quién lo ofrece. Los Nova Nexus NUNCA (ni los del catálogo, ni el integrado, ni scripts tuyos con ese nombre): su código es privado.
   Tampoco los que no tienen Pine (librería abierta en JS, VPVR, figuras, liquidaciones…) ni los de un plan que no tienes. */
const IC_CODE = '<path d="m8.5 7.5-5 4.5 5 4.5M15.5 7.5l5 4.5-5 4.5"/>';
const codePriv = n => /nova\s*(nexus|lite|©)/i.test(String(n || ''));
function codeOk(t, id) {
  id = String(id || ''); if (!window.CCTCode) return false;
  if (t === 'std') { const k = baseOf(id); return !k.startsWith('nn') && !!window.CCTPineStd && CCTPineStd.has(k); }
  if (t !== 'pine' || /^cat:|^free:lib-/.test(id)) return false;
  if (PLUS_FREE.some(x => id === 'free:' + x) && !planOk('proInd')) return false;
  const s = scripts.find(x => x.id === id); return !!s && !isLib(s.code) && !codePriv(s.name) && !codePriv(codeTitle(s.code));
}
const codeTitle = c => (/(?:indicator|study|strategy)\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/.exec(c || '') || [])[1] || '';
function openCode(t, id) { if (!codeOk(t, id)) return; closeSheet(); CCTCode.open(t === 'std' ? 'std:' + id : id); }
document.addEventListener('click', e => { if (e.target.closest('[data-code-open]')) { closeSheet(); CCTCode.open(); return; } const b = e.target.closest('[data-code]'); if (b) openCode(b.dataset.codeT || 'pine', b.dataset.code); });
function setTxt(el, t) { if (el && el.textContent !== t) el.textContent = t; }
(() => { const b = $('#legToggle'); if (!b) return; b.insertAdjacentHTML('beforeend', SV(IC.chevron, 12));
  b.addEventListener('click', e => { e.stopPropagation(); legOpen = !legOpen; try { localStorage.setItem('cct_legOpen_v1', legOpen ? '1' : '0'); } catch {} legSig = ''; legStruct = ''; $('#legMenu')?.remove(); scheduleRender(); }); })();
function legMeasure() { const box = $('#legendBox'); if (!box) return; let ch = false; legRows.forEach((r, i) => { const el = box.children[grips.length + i]; if (!el) return; const w = el.offsetWidth, k = legKey(r.act); if (w && Math.abs((legW.get(k) || 0) - w) > 1) { legW.set(k, w); ch = true; } }); if (ch) scheduleRender(); }
function syncLegend() {
  const box = $('#legendBox'); if (!box || gripDrag) return;
  const gw = geo ? Math.max(40, geo.w - geo.left - geo.right + 2) : 100;
  const sig = gw + '#' + grips.map(q => [q.key, Math.round(q.y), q.h].join(':')).join(',') + '#' + legRows.map(r => [Math.round(r.x), Math.round(r.y), r.act.t, r.act.sid || r.act.key || '', r.dim ? 1 : 0, r.act.pane || '', r.hk || '', Math.round(r.tw)].join(':')).join('|');
  if (sig === legSig) return; legSig = sig;
  // misma estructura (solo se movieron/cambió el texto): se recolocan los elementos existentes en vez de recrearlos,
  // así un clic en curso no pierde su botón por un tick de precio en vivo
  const struct = grips.map(q => q.key + ':' + q.dir).join(',') + '#' + legRows.map(r => [r.act.t, r.act.sid || r.act.key || '', r.dim ? 1 : 0, r.act.pane || '', r.hk || ''].join(':')).join('|');
  if (struct === legStruct && box.children.length === grips.length + legRows.length) {
    grips.forEach((q, i) => { const el = box.children[i]; el.classList.toggle('sel', q.key === gripSel); el.style.top = (Math.round(q.y) - 10) + 'px'; el.style.left = (geo ? geo.left : 6) + 'px'; el.style.width = gw + 'px'; el.dataset.gh = q.h; });
    legRows.forEach((r, i) => { const el = box.children[grips.length + i]; el.style.left = Math.round(r.x) + 'px'; el.style.top = Math.round(r.y) + 'px'; const hd = el.querySelector('.leg-handle'); if (hd) { hd.style.left = '-' + Math.round(r.tw + 8) + 'px'; hd.style.width = Math.round(r.tw) + 'px'; } });
    return;
  }
  legStruct = struct; queueMicrotask(legMeasure);
  box.innerHTML = grips.map(q => `<div class="pane-grip${q.key === gripSel ? ' sel' : ''}" data-gk="${esc(q.key)}" data-gd="${q.dir}" data-gh="${q.h}" style="top:${Math.round(q.y) - 10}px;left:${geo ? geo.left : 6}px;width:${gw}px" title="Arrastra para cambiar la altura (doble toque: automática)"></div>`).join('') + legRows.map(r => { const a = r.act, id = a.sid || a.key || '', d = `data-leg="${a.t}" data-id="${esc(id)}"`;
    return `<div class="leg-row" style="left:${Math.round(r.x)}px;top:${Math.round(r.y)}px">${r.hk ? `<span class="leg-handle" data-hk="${esc(r.hk)}" title="Mantén pulsado el nombre y arrastra para subirlo o bajarlo" style="left:-${Math.round(r.tw + 8)}px;width:${Math.round(r.tw)}px"></span>` : ''}<button ${d} data-do="eye" title="${r.dim ? 'Mostrar' : 'Ocultar'}" aria-label="${r.dim ? 'Mostrar' : 'Ocultar'}">${SV(r.dim ? IC.eyeoff : IC.eye, 15)}</button><button ${d} data-do="set" title="Ajustes" aria-label="Ajustes">${SV(IC.gear, 15)}</button>${codeOk(a.t, id) ? `<button ${d} data-do="code" title="Ver código" aria-label="Ver código">${SV(IC_CODE, 15)}</button>` : ''}${a.t === 'pine' ? `<button ${d} data-do="move" title="Mover de panel" aria-label="Mover de panel">${SV(IC.swap, 15)}</button>` : ''}<button ${d} data-do="del" title="Eliminar del gráfico" aria-label="Eliminar">${SV(IC.close, 15)}</button></div>`; }).join('');
}
document.addEventListener('click', e => {
  const m = e.target.closest('[data-leg-pane]');
  if (m) { const p = state.pine.find(x => x.sid === m.dataset.id); if (p) { if (m.dataset.legPane) p.pane = m.dataset.legPane; else delete p.pane; save(); renderIndicators(); scheduleRender(); } $('#legMenu')?.remove(); return; }
  const b = e.target.closest('[data-leg]'); if (!b) { $('#legMenu')?.remove(); return; }
  const t = b.dataset.leg, id = b.dataset.id, act = b.dataset.do; $('#legMenu')?.remove();
  if (act === 'code') { openCode(t, id); return; }
  if (t === 'pine') {
    const p = state.pine.find(x => x.sid === id); if (!p) return;
    if (act === 'eye') { if (p.hide) delete p.hide; else p.hide = true; save(); scheduleRender(); }
    else if (act === 'set') { pineSetSid = id; openPineDialog(id); }
    else if (act === 'del') { state.pine = state.pine.filter(x => x !== p); delete pineRes[p.sid]; save(); renderIndicators(); countIndicators(); scheduleRender(); toast('Quitado del gráfico (sigue en Mis indicadores)'); }
    else if (act === 'move') {
      const r = pineRes[id], cur = p.pane || (r && r.meta && r.meta.overlay ? 'main' : 'bottom'), r0 = b.getBoundingClientRect();
      const mk = (v, tx) => `<button data-leg-pane="${v}" data-id="${esc(id)}" class="${cur === (v || (r && r.meta && r.meta.overlay ? 'main' : 'bottom')) ? 'cur' : ''}">${tx}</button>`;
      const el = document.createElement('div'); el.id = 'legMenu'; el.innerHTML = mk('main', 'Sobre el gráfico') + mk('top', 'Panel arriba') + mk('bottom', 'Panel abajo');
      el.style.cssText = `left:${Math.min(r0.left, innerWidth - 170)}px;top:${r0.bottom + 4}px`; document.body.appendChild(el);
    }
    return;
  }
  if (t === 'nova') { if (act === 'set') openNovaDialog(); else if (act === 'eye' || act === 'del') { novaToggleAll(false); novaAfter(); toast('Nova Nexus apagado: actívalo en Indicadores → Mis indicadores'); } return; }
  if (t === 'std') {
    if (act === 'set') { openStdDialog(id); return; }
    if (act === 'eye') { // el ojito solo oculta/muestra: el indicador sigue activo en Indicadores
      state.stdHide = state.stdHide || {}; if (state.stdHide[id]) delete state.stdHide[id]; else state.stdHide[id] = true;
      save(); legSig = ''; legStruct = ''; scheduleRender(); return;
    }
    if (isCopy(id)) removeCopy(id); else state.indicators[id] = false; if (state.stdHide) delete state.stdHide[id]; save(); renderIndicators(); countIndicators(); if (candles.length) { calcNova(); calcExtra(); } scheduleRender(); toast('Indicador apagado: puedes volver a activarlo en Indicadores');
  }
});
let cssCache = null;
function cssVars() {
  const k = document.documentElement.className + '|' + document.body.className;
  if (cssCache && cssCache.k === k) return cssCache;
  const c = getComputedStyle(document.body), v = n => c.getPropertyValue(n).trim();
  return (cssCache = {k, text: v('--muted'), line: v('--line'), bg: v('--bg'), draw: v('--draw') || '#e9c36e', fg: v('--text'), getPropertyValue: n => c.getPropertyValue(n)});
}
function render() { if (SG.on && !SG.fl && !SG.dr) return; /* el panel derecho se está moviendo */ if (raf) { cancelAnimationFrame(raf); raf = 0; } /* un solo dibujo por cuadro */ let mv = !!(glideRaf || inertiaRaf || RP.moving()); try { mv = mv || !!(gest || pinch); } catch {} if (mv && window.VXTheme && VXTheme.busy) VXTheme.busy(); /* mientras mueves el gráfico, el fondo animado espera */ syncUpDown(); renderCore(); syncLegend(); syncLegToggle(); pmPlace(); RP.onRender(); if (objTreeOn) objTreeSync(); if (candles.length && window.CCT_splashDone) CCT_splashDone(); } // ya hay velas: termina la animación de apertura
/* Reordenar paneles: mantén pulsado el NOMBRE de un indicador (RSI, MACD, un script en panel…) y arrástralo hacia arriba o abajo; al soltar queda guardado.
   Solo se mueve el nombre/panel elegido; los botones y el resto de la leyenda no cambian. */
(() => {
  const box = $('#legendBox'); if (!box) return;
  box.addEventListener('contextmenu', e => { if (e.target.closest('.leg-handle')) e.preventDefault(); });
  box.addEventListener('pointerdown', e => {
    const hd = e.target.closest('.leg-handle'); if (!hd || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const key = hd.dataset.hk, o = {x: e.clientX, y: e.clientY}; let active = false, changed = false, list = null, base = 0;
    const timer = setTimeout(() => {
      const L = paneLayout.bot.some(q => q.key === key) ? 'bot' : paneLayout.top.some(q => q.key === key) ? 'top' : paneLayout.main.some(q => q.key === key) ? 'main' : ''; if (!L) { cleanup(); return; }
      if (!geo) { cleanup(); return; }
      list = paneLayout[L].map(q => ({...q})); base = L === 'bot' ? geo.extraTop : L === 'main' ? paneLayout.mainBase : 6; // donde empieza la pila de paneles de abajo (o la de arriba)
      active = true; gripDrag = true; box.classList.add('dragging'); if (navigator.vibrate) try { navigator.vibrate(15); } catch {}
    }, 350);
    const move = ev => {
      if (!active) { if (Math.hypot(ev.clientX - o.x, ev.clientY - o.y) > 8) cleanup(); return; }
      ev.preventDefault();
      const y = ev.clientY - box.getBoundingClientRect().top, mids = () => { let t = base; return list.map(q => { const m = t + q.h / 2; t += q.h; return m; }); };
      let i = list.findIndex(q => q.key === key), moved = false;
      for (let guard = 0; guard < 24; guard++) {
        const m = mids();
        if (i > 0 && y < m[i - 1]) { [list[i - 1], list[i]] = [list[i], list[i - 1]]; i--; moved = true; }
        else if (i < list.length - 1 && y > m[i + 1]) { [list[i + 1], list[i]] = [list[i], list[i + 1]]; i++; moved = true; }
        else break;
      }
      if (moved) { changed = true; const ks = list.map(q => q.key); paneOrder = [...ks, ...paneOrder.filter(k => !ks.includes(k))].slice(0, 64); scheduleRender(); }
    };
    const end = () => { const was = active; cleanup(); if (was) { box.classList.remove('dragging'); gripDrag = false; if (changed) savePaneOrder(); legSig = ''; legStruct = ''; scheduleRender(); } };
    function cleanup() { clearTimeout(timer); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', end); if (active) { active = false; box.classList.remove('dragging'); gripDrag = false; } }
    window.addEventListener('pointermove', move, {passive: false}); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', end);
  });
})();
(() => {
  const box = $('#legendBox'); if (!box) return; let drag = null;
  box.addEventListener('pointerdown', e => {
    const el = e.target.closest('.pane-grip'); if (!el) return; e.preventDefault(); e.stopPropagation();
    if (e.pointerType !== 'mouse' && el.dataset.gk !== gripSel) { gripPick(el.dataset.gk); return; } // en pantalla táctil: el primer toque solo lo selecciona
    if (e.pointerType !== 'mouse') gripPick(el.dataset.gk); // mientras lo usas no se suelta
    drag = {el, heights: paneH, refH: paneRefH, moved: false, key: el.dataset.gk, dir: el.dataset.gd, h0: +el.dataset.gh, y0: e.clientY, top0: parseFloat(el.style.top), max: +el.dataset.gh + Math.max(0, (geo ? geo.plotH : 200) - 80)};
    gripDrag = true; box.classList.add('dragging'); el.classList.add('on'); try { el.setPointerCapture(e.pointerId); } catch {}
  });
  box.addEventListener('pointermove', e => {
    if (!drag || drag.heights !== paneH) return; let dy = e.clientY - drag.y0, nh = Math.round(drag.dir === 'up' ? drag.h0 - dy : drag.h0 + dy);
    nh = Math.max(36, Math.min(drag.max, nh)); dy = drag.dir === 'up' ? drag.h0 - nh : nh - drag.h0;
    if (!dy && !drag.moved) return;
    drag.moved = true; paneH[drag.key] = nh; drag.el.style.top = (drag.top0 + dy) + 'px'; scheduleRender();
  });
  const end = () => {
    if (!drag) return;
    if (drag.moved && drag.heights === paneH && drag.refH > 0) {
      for (const q of [...paneLayout.bot, ...paneLayout.top]) if (q.key !== drag.key && !(paneH[q.key] > 1)) paneH[q.key] = Math.round(q.h); // los demás paneles a la vista también se quedan como están
      paneH[drag.key] = Math.round(paneH[drag.key]); savePaneH();
    }
    drag.el.classList.remove('on'); drag = null; gripDrag = false; box.classList.remove('dragging'); legSig = ''; scheduleRender();
  };
  box.addEventListener('pointerup', end); box.addEventListener('pointercancel', end);
  box.addEventListener('dblclick', e => { const el = e.target.closest('.pane-grip'); if (!el) return; delete paneH[el.dataset.gk]; savePaneH(); legSig = ''; scheduleRender(); toast('Altura automática'); });
})();
function openStdDialog(key) {
  const meta = indicatorMeta.find(m => m[0] === key), schema = STD_SCHEMA[key], cTitle = isCopy(key) ? stdName(key) : '';
  if (!schema) { toast('Este indicador no tiene parámetros'); return; }
  const inputs = schema.map(([nm, title, type, def, mn, mx, opts]) => Object.assign({key: nm, title, type, def, min: mn, max: mx, value: sp(key, nm), group: type === 'color' || nm === 'width' || nm === 'dash' ? 'ESTILO' : 'PARÁMETROS'}, opts ? {options: opts} : {}));
  CCTSettings.open(liveCfg({title: cTitle || (meta ? meta[1] : key), tabs: ['in'], note: 'Parámetros del indicador. Las alertas con este indicador siguen usando los valores clásicos.', inputs, values: Object.fromEntries(inputs.map(i => [i.key, i.value])), plots: [], hlines: [], objects: [], shapes: [], onApply: res => {
    const q = {}; for (const i of inputs) { let v = res.inputs[i.key]; if (v === undefined) continue; if (i.type === 'string') { if (!i.options.includes(v) || v === i.def) continue; } else if (i.type !== 'color') { v = +v; if (!Number.isFinite(v)) continue; v = Math.max(i.min, Math.min(i.max, v)); if (i.type === 'int') v = Math.round(v); } if (v !== i.def) q[i.key] = v; }
    const sps = Object.assign({}, state.stdParams); if (Object.keys(q).length) sps[key] = q; else delete sps[key]; state.stdParams = sanStdParams(sps);
    save(); if (candles.length) recalc(); scheduleRender(); toast('Configuración aplicada');
  }}, () => jcopy(state.stdParams), s0 => { state.stdParams = s0; if (candles.length) recalc(); scheduleRender(); }));
}
function openChartStyle() {
  const cs = cstyle(); let bgDef = '#0b0f18'; try { if (!document.body.classList.contains('light')) throw 0; let n = $('#chartArea'); while (n) { const c = getComputedStyle(n).backgroundColor, m = /rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?/.exec(c); if (m && (m[4] === undefined || +m[4] > 0)) { bgDef = '#' + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join(''); break; } n = n.parentElement; } } catch { if (!document.body.classList.contains('light')) bgDef = CHART_DEF.bg; }
  const lineDef = '#1e2635', P = (key, title, type, def, group, extra) => Object.assign({key, title, type, def, value: state.chartStyle && state.chartStyle[key] !== undefined ? state.chartStyle[key] : def, group}, extra || {});
  const inputs = [
    P('bg', 'Color de fondo', 'color', bgDef, 'FONDO Y CUADRÍCULA'), P('gridH', 'Líneas horizontales', 'bool', true, 'FONDO Y CUADRÍCULA'), P('gridV', 'Líneas verticales', 'bool', true, 'FONDO Y CUADRÍCULA'), P('grid', 'Color de la cuadrícula', 'color', lineDef, 'FONDO Y CUADRÍCULA'),
    P('up', 'Vela alcista · cuerpo', 'color', cs.up || CHART_DEF.up, 'VELAS'), P('down', 'Vela bajista · cuerpo', 'color', cs.down || CHART_DEF.down, 'VELAS'), // por defecto: los colores que ya tienes (paleta de Personalización incluida)
    P('upBorder', 'Alcista · borde', 'color', cs.upBorder || cs.up, 'VELAS'), P('downBorder', 'Bajista · borde', 'color', cs.downBorder || cs.down, 'VELAS'),
    P('upWick', 'Alcista · mecha', 'color', cs.upWick || cs.up, 'VELAS'), P('downWick', 'Bajista · mecha', 'color', cs.downWick || cs.down, 'VELAS'),
    P('hollow', 'Velas alcistas huecas', 'bool', false, 'VELAS'),
    P('cursor', 'Tipo de cursor', 'string', 'Cruz', 'CURSOR', {options: CURSOR_MODES}), P('cross', 'Color del cursor (cruz)', 'color', document.body.classList.contains('light') ? '#0b1220' : '#edf3fc', 'CURSOR'), P('crossA', 'Opacidad del cursor (%)', 'int', 55, 'CURSOR', {min: 5, max: 100}), P('crossS', 'Estilo de línea', 'string', 'Guiones', 'CURSOR', {options: ['Guiones', 'Sólida', 'Puntos']}), P('crossW', 'Grosor (px)', 'int', 1, 'CURSOR', {min: 1, max: 4}),
    P('alertCol', 'Color de la línea', 'color', document.body.classList.contains('light') ? '#5b6678' : '#8a96a8', 'LÍNEA DE ALERTA'), P('alertA', 'Opacidad (%)', 'int', 28, 'LÍNEA DE ALERTA', {min: 5, max: 100}), P('alertS', 'Estilo de línea', 'string', 'Puntos', 'LÍNEA DE ALERTA', {options: ['Puntos', 'Guiones', 'Sólida']}), P('alertW', 'Grosor (px)', 'int', 1, 'LÍNEA DE ALERTA', {min: 1, max: 4}),
    ...[['pos', 'ENTRADA (tu posición)', 'Color (vacío = verde/rojo según el lado)', document.body.classList.contains('light') ? '#5b6678' : '#c3cad6'], ['tp', 'TAKE PROFIT', 'Color', CHART_DEF.tpCol], ['sl', 'STOP LOSS', 'Color', CHART_DEF.slCol], ['liq', 'LIQUIDACIÓN', 'Color', CHART_DEF.liqCol], ['ord', 'ÓRDENES PENDIENTES', 'Color', CHART_DEF.ordCol]].flatMap(([k, g, ct, cd]) => [
      P(k + 'Col', ct, 'color', cd, g), P(k + 'A', 'Opacidad (%)', 'int', CHART_DEF[k + 'A'], g, {min: 5, max: 100}), P(k + 'S', 'Estilo de línea', 'string', CHART_DEF[k + 'S'], g, {options: ['Sólida', 'Guiones', 'Puntos']}), P(k + 'W', 'Grosor (px)', 'int', CHART_DEF[k + 'W'], g, {min: 1, max: 5})]),
    {key: 'reset', title: 'Restablecer todo a los valores por defecto', type: 'bool', def: false, value: false, group: 'RESTABLECER'}];
  CCTSettings.open(liveCfg({title: 'Aspecto del gráfico', tabs: ['in'], note: 'Colores, cuadrícula, cursor, línea de las alertas y líneas de tus operaciones (entrada, TP, SL, liquidación y órdenes). Se guardan en este dispositivo y en tu cuenta de Google si iniciaste sesión.', inputs, values: Object.fromEntries(inputs.map(i => [i.key, i.value])), plots: [], hlines: [], objects: [], shapes: [], onApply: res => {
    const v = res.inputs, mine = new Set(inputs.map(i => i.key)), o = {};
    for (const [k, x] of Object.entries(state.chartStyle || {})) if (!mine.has(k)) o[k] = x; // lo que no está en esta ventana (la paleta de velas de Personalización, etc.) se conserva: antes al cambiar el fondo las velas volvían a los colores de la app
    if (!v.reset) for (const i of inputs) { if (i.key === 'reset') continue; const x = v[i.key]; if (x === undefined) continue; const dflt = i.key === 'bg' ? bgDef : i.key === 'grid' ? lineDef : (i.key === 'upBorder' ? (v.up || CHART_DEF.up) : i.key === 'downBorder' ? (v.down || CHART_DEF.down) : i.key === 'upWick' ? (v.up || CHART_DEF.up) : i.key === 'downWick' ? (v.down || CHART_DEF.down) : i.def); if (x !== dflt) o[i.key] = x; }
    state.chartStyle = sanChartStyle(o); save(); scheduleRender(); toast(v.reset ? 'Aspecto restablecido' : 'Aspecto aplicado');
  }}, () => jcopy(state.chartStyle), s0 => { state.chartStyle = s0; scheduleRender(); }));
}
function ctypeLabel() { const c = CTYPES.find(x => x[0] === state.ctype) || CTYPES[0]; return I(c[2], 16) + ' ' + c[1]; }
function syncCtypeBtn() { const b = $('#ctypeBtn'); if (b) b.innerHTML = ctypeLabel(); }
$('#ctypeBtn').onclick = e => {
  e.stopPropagation(); const old = $('#ctypeMenu'); if (old) { old.remove(); return; }
  const m = document.createElement('div'); m.id = 'ctypeMenu'; m.className = 'pop-menu';
  m.innerHTML = CTYPES.map(c => `<button data-ct="${c[0]}" class="${state.ctype === c[0] ? 'on' : ''}"><span>${I(c[2], 16)}</span>${c[1]}</button>`).join('');
  const b = e.currentTarget.getBoundingClientRect(); document.body.appendChild(m);
  m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, b.left)) + 'px'; m.style.top = Math.min(innerHeight - m.offsetHeight - 8, b.bottom + 6) + 'px';
  m.onclick = ev => { const k = ev.target.closest('[data-ct]'); if (!k) return; state.ctype = k.dataset.ct; save(); syncCtypeBtn(); render(); m.remove(); };
  setTimeout(() => document.addEventListener('click', function f() { m.remove(); document.removeEventListener('click', f); }), 0);
};
syncCtypeBtn();
let haCache = {n: 0, t: 0, c: 0, arr: null};
function haSeries() { // Heikin Ashi: velas suavizadas; se recalcula solo si cambian las velas
  const n = candles.length, l = candles[n - 1]; if (haCache.arr && haCache.n === n && haCache.t === candles[0].t && haCache.c === l.c && haCache.h === l.h && haCache.l === l.l) return haCache.arr;
  const a = new Array(n); let po = candles[0].o, pc = candles[0].c;
  for (let i = 0; i < n; i++) { const d = candles[i], c = (d.o + d.h + d.l + d.c) / 4, o = i ? (po + pc) / 2 : (d.o + d.c) / 2; a[i] = {t: d.t, o, c, h: Math.max(d.h, o, c), l: Math.min(d.l, o, c), v: d.v}; po = o; pc = c; }
  haCache = {n, t: candles[0].t, c: l.c, h: l.h, l: l.l, arr: a}; return a;
}
function barsH() { // PC: la franja de temporalidades y botones va encima del gráfico (cristal translúcido); el precio empieza debajo de ella
    const v = $('#chartView'), b = v && v.querySelector('.chart-bar'), tb = $('#chartTabs'), on = deskMQ.matches && !document.body.classList.contains('pane') && b && b.offsetParent !== null, hh = on ? b.offsetHeight + (tb && tb.offsetParent !== null ? tb.offsetHeight : 0) : 0; // también la franja de pestañas (cristal translúcido)
    if (v && v.style.getPropertyValue('--cbh') !== hh + 'px') v.style.setProperty('--cbh', hh + 'px'); return hh; }
function renderCore() {
  if (!chartOn()) return; RP.camera();
  const el = $('#priceCanvas'); if (!el.getBoundingClientRect().width) return;
  const {w, h} = setupCanvas();
  const css = cssVars(); // colores del tema (en caché: leerlos en cada cuadro forzaba a recalcular los estilos de toda la página)
  const text = css.text, line = css.line, bg = css.bg, drawCol = css.draw, fg = css.fg;
  syncNovaCols(); const CS = cstyle(), up = CS.up, down = CS.down;
  g.clearRect(0, 0, w, h); if (CS.bg) { g.fillStyle = CS.bg; g.fillRect(0, 0, w, h); }
  const gridCol = CS.grid || line; grips = []; paneHit = []; dPanes = []; { const sk = state.symbol + '|' + state.interval; if (paneMan._k !== sk) { paneMan = {_k: sk}; for (const [k, v] of Object.entries(paneManSaved)) paneMan[k] = {min: v[0], max: v[1]}; } }
  const n = candles.length; if (!n) { geo = null; return; }

  const pineKeyNow = `${state.symbol}|${state.interval}|${candles[0].t}`;
  legRows = []; legN = 0; treeInds = [];
  const prAll = activePine().filter(p => pineVisibleOn(p, state.interval)).map(p => ({p, r: pineStyled(pineRes[p.sid], p)})).filter(x => x.r && x.r.ok && x.r._key === pineKeyNow), pr = prAll.filter(x => !x.p.hide), pHid = prAll.filter(x => x.p.hide);
  const paneOf = x => x.p.pane || (x.r.meta.overlay ? 'main' : 'bottom'); // dónde se dibuja cada script: sobre el precio, en un panel arriba o en un panel abajo
  /* Al cambiar de moneda/temporalidad el script se recalcula (tarda un poco). Antes su panel (p. ej. el oscilador) desaparecía mientras tanto y volvía a aparecer:
     parecía que se cerraba y se abría, y los demás paneles se reacomodaban. Ahora su lugar y su altura se conservan con el panel vacío hasta que llega el resultado nuevo. */
  const pWait = activePine().filter(p => pineVisibleOn(p, state.interval) && !p.hide && !prAll.some(x => x.p === p)).map(p => ({p, r: pineStyled(pineRes[p.sid], p), stale: true})).filter(x => x.r && x.r.ok && x.r.meta && paneOf(x) !== 'main');
  const pOver = pr.filter(x => paneOf(x) === 'main'); let pSub = pr.concat(pWait).filter(x => paneOf(x) === 'bottom'), pTop = pr.concat(pWait).filter(x => paneOf(x) === 'top');
  const pFind = k => pSub.find(x => 'pine:' + x.p.sid === k) || pr.find(x => 'pine:' + x.p.sid === k);
  // Panel expandido (botón de la esquina): solo se dibuja ese panel ocupando todo el alto; «price» = solo el gráfico de precio
  let PMX = paneMax;
  if (PMX && PMX !== 'price') { const okK = PMX === 'rsi' ? stdOn('rsi') : PMX.startsWith('pine:') ? [...pSub, ...pTop].some(x => 'pine:' + x.p.sid === PMX) : (PANELS.includes(PMX) && stdOn(PMX) && !!ind[PMX]); if (!okK) { PMX = paneMax = null; queueMicrotask(syncPaneMax); } }
  const PMXsub = !!PMX && PMX !== 'price';
  if (PMX) { pSub = pSub.filter(x => 'pine:' + x.p.sid === PMX); pTop = pTop.filter(x => 'pine:' + x.p.sid === PMX); }
  const SH = symHeadH(); { const ca = document.getElementById('chartArea'); if (ca._sh !== SH) { ca._sh = SH; ca.style.setProperty('--sh', SH + 'px'); } } // la franja con el nombre y el precio de la moneda va arriba del gráfico
  const CBH = barsH();
  const left = 6, axisH = 22, top0 = 6 + CBH; let right = 64;
  if (!deskMQ.matches && candles.length) { // celular: la columna de precios solo tan ancha como sus números (poco margen)
    g.font = '10px system-ui'; const lc = candles[candles.length - 1].c; let mw = 0;
    for (const v of [lc, lc * 1.02, lc * .98]) mw = Math.max(mw, g.measureText(fmt(v)).width);
    right = Math.max(38, Math.min(64, Math.ceil(mw) + 11));
  }
  const psc = paneScale, hasTbl = prAll.some(x => x.r.tables && x.r.tables.length && !x.r.plots.length && !(x.r.shapes || []).length && !x.p.hide), rsiH0 = stdOn('rsi') && (!PMX || PMX === 'rsi') ? Math.round(Math.max(70, h * (hasTbl ? .1 : .16))) : 0, volH0 = 0; // el volumen ya no tiene panel propio: se dibuja sobre las velas, abajo del gráfico
  paneRefH = Math.max(1, h - axisH - top0); const PHX = {}; for (const [k, v] of Object.entries(paneH)) PHX[k] = v > 0 && v <= 1 ? Math.round(v * paneRefH) : v; // alturas guardadas como proporción → mismo tamaño relativo en cualquier ventana
  const cap = Math.max(40, h - axisH - 80 - top0); let rsiH = rsiH0 && PHX.rsi ? clamp(PHX.rsi, 40, cap) : rsiH0, volH = volH0 && PHX.vol ? clamp(PHX.vol, 36, cap) : volH0;
  const panelKeys = [...PANELS.filter(k => stdOn(k) && ind[k] && (!PMX || k === PMX)), ...pSub.map(x => 'pine:' + x.p.sid)];
  const isC = k => PHX[k] > 0;
  const tblOnly = x => !!(x && x.r && x.r.tables && x.r.tables.length && !x.r.plots.length && !(x.r.shapes || []).length);
  const tblW = panelKeys.length + pTop.length > 3 ? 2 : 4, wBot = panelKeys.map(k => k.startsWith('pine:') && tblOnly(pFind(k)) ? tblW : 1), wTop = pTop.map(x => tblOnly(x) ? tblW : 1), wSum = wBot.map((x, i) => isC(panelKeys[i]) ? 0 : x).concat(wTop.map((x, i) => isC('pine:' + pTop[i].p.sid) ? 0 : x)).reduce((a, b) => a + b, 0), nAuto = panelKeys.filter(k => !isC(k)).length + pTop.filter(x => !isC('pine:' + x.p.sid)).length, customSum = panelKeys.filter(isC).reduce((s2, k) => s2 + clamp(PHX[k], 40, cap), 0) + pTop.filter(x => isC('pine:' + x.p.sid)).reduce((s2, x) => s2 + clamp(PHX['pine:' + x.p.sid], 40, cap), 0);
  const panelBudget = Math.max(0, Math.min(h - axisH - (wSum > nAuto ? 120 : 170) - rsiH - volH - customSum, h * Math.min(.85, .6 + (psc - 1) * .25 + (wSum > nAuto ? .2 : 0)) - rsiH - volH - customSum));
  const unitH = wSum ? Math.max(56, Math.min(clamp(h * .16, 52, 110) * psc, panelBudget / wSum)) : 0; let hBot = wBot.map((x, i) => isC(panelKeys[i]) ? Math.round(clamp(PHX[panelKeys[i]], 40, cap)) : Math.round(Math.max(56, unitH * x))), hTop = wTop.map((x, i) => isC('pine:' + pTop[i].p.sid) ? Math.round(clamp(PHX['pine:' + pTop[i].p.sid], 40, cap)) : Math.round(Math.max(56, unitH * x)));
  { // todos los paneles (volumen, RSI, los de abajo y los de arriba) deben caber en el lienzo: si no, el último (p. ej. el oscilador) quedaba fuera de pantalla y parecía que no se había agregado
    const sum = a => a.reduce((x, y) => x + y, 0), minPlot = Math.max(110, Math.round(h * .3)), room = Math.max(0, h - axisH - top0 - minPlot), tot = rsiH + volH + sum(hBot) + sum(hTop);
    if (tot > room && tot > 0) {
      const cus = (rsiH && PHX.rsi ? rsiH : 0) + sum(hBot.filter((_, i) => isC(panelKeys[i]))) + sum(hTop.filter((_, i) => isC('pine:' + pTop[i].p.sid))), au = tot - cus; let over = tot - room;
      if (au > 0 && cus > 0) { // primero ceden los paneles automáticos; los que tú mediste solo si no hay de otra
        const nA = (rsiH && !PHX.rsi ? 1 : 0) + panelKeys.filter(k => !isC(k)).length + pTop.filter(x => !isC('pine:' + x.p.sid)).length, kA = Math.max(Math.min(1, 44 * nA / au), (au - over) / au), g = v => Math.round(v * kA);
        if (rsiH && !PHX.rsi) rsiH = g(rsiH); hBot = hBot.map((v, i) => isC(panelKeys[i]) ? v : g(v)); hTop = hTop.map((v, i) => isC('pine:' + pTop[i].p.sid) ? v : g(v)); over = rsiH + volH + sum(hBot) + sum(hTop) - room;
      }
      if (over > 1) {
      const k = room / (room + over), fl = (v, f) => v ? Math.max(f, Math.round(v * k)) : 0;
      let f = 36; const apply = () => { rsiH = fl(rsiH0 && rsiH, f); volH = fl(volH0 && volH, f); hBot = hBot.map(v => fl(v, f)); hTop = hTop.map(v => fl(v, f)); };
      const r0 = rsiH, v0 = volH, b0 = hBot.slice(), t0 = hTop.slice(); apply();
      if (rsiH + volH + sum(hBot) + sum(hTop) > Math.max(room, h - axisH - top0 - 80)) { f = 24; rsiH = r0; volH = v0; hBot = b0; hTop = t0; apply(); } // muchos paneles: se reduce el mínimo antes de dejar que alguno desaparezca
      }
    }
  }
  if (PMXsub) { const full = Math.max(60, h - axisH - top0); if (PMX === 'rsi') rsiH = full; else if (hBot.length) hBot = [full]; else if (hTop.length) hTop = [full]; } // el panel expandido ocupa todo el alto
  const offOf = arr => arr.map((_, i) => arr.slice(0, i).reduce((a, b) => a + b, 0)), oBot = offOf(hBot), oTop = offOf(hTop);
  const extraH = hBot.reduce((a, b) => a + b, 0), topH = hTop.reduce((a, b) => a + b, 0); let plotTop = top0 + topH;
  // Espacio a la derecha de la última vela para lo que un script Pine dibuja en barras «futuras» (p. ej. el perfil de volumen del Nova Nexus,
  // que se coloca varias decenas de barras después de la última vela). Se mide con lo que el script realmente genera, así que no se reserva nada si no hay nada ahí.
  const aheadBars = (() => {
    let m = 0; const N = n - 1, f = v => { if (Number.isFinite(v) && v > N && v < N + 400 && v - N > m) m = v - N; };
    for (const {p, r} of pOver) { const q = window.CCTOrbita ? CCTOrbita.ahead(p, r, w - left - right) : null; if (q != null) { f(N + q); continue; } for (const b of r.boxes || []) { f(b.l); f(b.r); } for (const l of r.lines || []) { f(l.x1); f(l.x2); } for (const l of r.labels || []) f(l.x); for (const pl of r.polylines || []) for (const q of pl.pts || []) f(q && q[0]); }
    return m;
  })();
  // Margen estable: guarda cuántas barras «futuras» dibuja cada script y, mientras el script aún se calcula (tarda unos segundos), reserva ese mismo margen
  // para que el gráfico no se encoja de golpe cuando llegue el resultado.
  const aheadEff = RP.on() ? RP.ahead(aheadBars) : (() => {
    let mem = {}; try { mem = JSON.parse(localStorage.getItem('cct_ahead') || '{}') || {}; } catch {}
    let m = aheadBars, dirty = false;
    for (const {p, r} of pOver) { let a = 0; const N = n - 1, f = v => { if (Number.isFinite(v) && v > N && v < N + 400 && v - N > a) a = v - N; }; for (const b of r.boxes || []) { f(b.l); f(b.r); } for (const l of r.lines || []) { f(l.x1); f(l.x2); } for (const l of r.labels || []) f(l.x); a = Math.round(a); if (mem[p.sid] !== a) { mem[p.sid] = a; dirty = true; } }
    for (const p of activePine()) if (pineVisibleOn(p, state.interval) && !p.hide && !prAll.some(x => x.p === p) && mem[p.sid] > m) m = mem[p.sid];
    if (dirty) { try { localStorage.setItem('cct_ahead', JSON.stringify(mem)); } catch {} }
    return RP.ahead(m);
  })();
  const plotW0 = w - left - right, count0 = clamp(visible, 15, VIS_MAX);
  const pineG = aheadEff ? clamp(Math.round(plotW0 * aheadEff / (count0 + aheadEff)) + 8, 0, Math.round(plotW0 * .5)) : 0;
  const vpOn = !!(state.indicators.nnVP && ind.vp), gutter = vpOn ? clamp(Math.round((w - left - right) * .4), 110, 300) : pineG; // margen derecho para el perfil
  const plotH = Math.max(80, h - axisH - rsiH - volH - extraH - plotTop), plotW = w - left - right - gutter;
  if (PMXsub) plotTop = h + 60; // panel expandido: el precio queda fuera de la vista (abajo) y el panel empieza arriba
  const count = clamp(visible, 15, VIS_MAX);
  pan = clamp(pan, -Math.floor(count * (RP.on() ? .96 : .85)), Math.max(0, n - Math.ceil(count * .3))); // hacia la izquierda: la última vela puede llegar casi al borde izquierdo (antes se quedaba a la mitad)
  const end = n - pan, start = end - count, step = plotW / count;
  snapBack(n, count);
  if (histNeed(start, count)) setTimeout(loadOlder, 0); // cerca del inicio de lo cargado: se piden las velas más viejas (bloques de 1000)
  // Al mover el gráfico hacia atrás, las últimas velas pasan al margen derecho (el que se reserva para el perfil de volumen): se siguen dibujando ahí, por debajo del perfil,
  // en vez de desaparecer (antes se cortaban justo donde empezaba el margen y parecía que un cuadro negro las tapaba).
  const lo = Math.max(0, Math.floor(start)), hi = Math.min(n, Math.ceil(end) + (gutter > 0 ? Math.ceil(gutter / step) + 1 : 0));
  if (hi <= lo) return;

  let min = Infinity, max = -Infinity;
  for (let i = lo; i < hi; i++) { if (candles[i].l < min) min = candles[i].l; if (candles[i].h > max) max = candles[i].h; }
  const pineOff = [];
  for (const {r} of pOver) { const c = CCTPineDraw.contrib(r, lo, hi, min, max); if (Number.isFinite(c.min)) { min = Math.min(min, c.min); max = Math.max(max, c.max); } pineOff.push(...c.off); }
  if (window.CCTOrbita && hi >= n) [min, max] = CCTOrbita.fit(pOver, min, max); // las zonas de Atlas que quedan cerca entran en la vista
  // cajas dibujadas en barras «futuras» (el perfil de volumen): su rango de precios entra en el autoajuste para que se vean todos los niveles y no solo los que caen en las velas visibles
  for (const {r} of pOver) for (const b of r.boxes || []) { if (Math.max(b.l, b.r) > n + .5 && Math.max(b.l, b.r) < n + 400 && Number.isFinite(b.t) && Number.isFinite(b.b) && b.t > min / 3 && b.t < max * 3 && b.b > min / 3 && b.b < max * 3) { min = Math.min(min, b.t, b.b); max = Math.max(max, b.t, b.b); } }
  const overlays = [];
  if (stdOn('ema20')) overlays.push([`EMA ${sp('ema20', 'len')}`, ind.ema20, sp('ema20', 'color'), false, 'ema20', lineSty('ema20')]);
  if (stdOn('ema50')) overlays.push([`EMA ${sp('ema50', 'len')}`, ind.ema50, sp('ema50', 'color'), false, 'ema50', lineSty('ema50')]);
  if (stdOn('sma200')) overlays.push([`SMA ${sp('sma200', 'len')}`, ind.sma200, sp('sma200', 'color'), false, 'sma200', lineSty('sma200')]);
  if (stdOn('wma20') && ind.wma20) overlays.push([`WMA ${sp('wma20', 'len')}`, ind.wma20, sp('wma20', 'color'), false, 'wma20', lineSty('wma20')]);
  if (stdOn('vwap') && ind.vwap) overlays.push(['VWAP', ind.vwap, sp('vwap', 'color'), false, 'vwap', lineSty('vwap')]);
  if (stdOn('supertrend') && ind.stUp) overlays.push(['Supertrend ↑', ind.stUp, sp('supertrend', 'up'), false, null, {w: sp('supertrend', 'width'), d: []}], ['Supertrend ↓', ind.stDn, sp('supertrend', 'down'), false, null, {w: sp('supertrend', 'width'), d: []}]);
  if (stdOn('donchian') && ind.donchian) { const c0 = sp('donchian', 'color'), ls = lineSty('donchian'); overlays.push(['Donchian', ind.donchian.up, c0, false, 'donchian', ls], ['Donchian inf', ind.donchian.lo, c0, false, null, ls], ['Donchian medio', ind.donchian.mid, c0, false, null, {w: 1, d: [4, 4]}]); }
  if (stdOn('keltner') && ind.keltner) { const c0 = sp('keltner', 'color'), ls = lineSty('keltner'); overlays.push(['Keltner', ind.keltner.up, c0, false, 'keltner', ls], ['Keltner inf', ind.keltner.lo, c0, false, null, ls], ['Keltner medio', ind.keltner.mid, c0, false, null, {w: 1, d: [4, 4]}]); }
  if (stdOn('ichimoku') && ind.ichimoku) { const w = sp('ichimoku', 'width'), I2 = ind.ichimoku; overlays.push(['Ichimoku', I2.tenkan, sp('ichimoku', 'cT'), false, 'ichimoku', {w, d: []}], ['Kijun', I2.kijun, sp('ichimoku', 'cK'), false, null, {w, d: []}], ['Chikou', I2.chikou, sp('ichimoku', 'cC'), false, null, {w: 1, d: []}], ['Senkou A', I2.spanA, sp('ichimoku', 'cUp').slice(0, 7), false, null, {w: 1, d: []}], ['Senkou B', I2.spanB, sp('ichimoku', 'cDn').slice(0, 7), false, null, {w: 1, d: []}]); }
  if (stdOn('bollinger')) overlays.push(['BB sup', ind.bbU, sp('bollinger', 'color'), false, 'bollinger', lineSty('bollinger')], ['BB inf', ind.bbL, sp('bollinger', 'color'), false, null, lineSty('bollinger')]);
  for (const k of Object.keys(state.indicators)) { if (!isCopy(k) || !stdOn(k) || !ind[k]) continue; // copias: EMA 2, SMA 2, Bollinger 2…
    if (baseOf(k) === 'bollinger') overlays.push([stdName(k), ind[k].up, sp(k, 'color'), false, k, lineSty(k)], [stdName(k) + ' inf', ind[k].lo, sp(k, 'color'), false, null, lineSty(k)]);
    else overlays.push([stdName(k), ind[k], sp(k, 'color'), false, k, lineSty(k)]); }
  for (const [, arr] of overlays) for (let i = lo; i < hi; i++) if (arr[i] != null) { if (arr[i] < min) min = arr[i]; if (arr[i] > max) max = arr[i]; }
  if (state.indicators.nnTrail && ind.trail) for (let i = lo; i < hi; i++) { const v = ind.trail.trail[i]; if (v != null) { if (v < min) min = v; if (v > max) max = v; } }
  const nn = ind.nn;
  if (nn && state.indicators.nnEma) for (let i = lo; i < hi; i++) { const a = nn.emaTop[i], b = nn.emaBot[i]; if (Number.isFinite(a) && a > max) max = a; if (Number.isFinite(b) && b < min) min = b; }
  if (stdOn('patterns') && ind.pat) for (const q of ind.pat.list) { for (const t of q.pts) if (t.i >= lo && t.i < hi) { if (t.p < min) min = t.p; if (t.p > max) max = t.p; } if (q.prz && q.pts.length && q.pts[q.pts.length - 1].i >= lo) { min = Math.min(min, q.prz.lo); max = Math.max(max, q.prz.hi); } }
  const range = Math.max(max - min, Math.abs(max) * 1e-5), pad = range * (stdOn('patterns') && ind.pat && ind.pat.list.length ? .15 : .08); min -= pad; max += pad; // con patrones, más aire arriba y abajo para las etiquetas
  if (priceMan) { min = priceMan.min; max = priceMan.max; SMR.delete('price'); } else { const sm = autoSmooth(min, max); min = sm[0]; max = sm[1]; }
  { const lb = document.querySelector('.chart-label'); if (lb) lb.style.top = (topH + 8) + 'px'; } // la leyenda del precio baja si hay paneles arriba
  // Orden de los paneles: los de abajo (RSI + resto) y los de arriba se apilan según lo que el usuario arrastró; sin orden guardado, queda el de siempre
  const hMap = {}; if (rsiH) hMap.rsi = rsiH; panelKeys.forEach((k, i) => { hMap[k] = hBot[i]; }); pTop.forEach((x, i) => { hMap['pine:' + x.p.sid] = hTop[i]; });
  const botOrd = orderPanes([...(rsiH ? ['rsi'] : []), ...panelKeys]), topOrd = orderPanes(pTop.map(x => 'pine:' + x.p.sid));
  const posOf = (ord, base) => { const m = {}; let yy = base; for (const k of ord) { m[k] = yy; yy += hMap[k]; } return m; };
  const botY = posOf(botOrd, PMXsub ? top0 : plotTop + plotH + volH), topY = posOf(topOrd, top0);
  paneLayout = {bot: botOrd.map(k => ({key: k, h: hMap[k]})), top: topOrd.map(k => ({key: k, h: hMap[k]}))};
  geo = {w, h, left, right, gutter, vpOn, axisH, plotTop, plotH, plotW, count, start, end, step, min, max, volTop: plotTop + plotH, rsiTop: rsiH ? botY.rsi : plotTop + plotH + volH, extraTop: plotTop + plotH + volH};
  { const bf = document.querySelector('.brand-fab'); if (bf && PMXsub) { bf.style.bottom = 'auto'; bf.style.top = (h - axisH - 48) + 'px'; } else if (bf && volH > 0) { bf.style.bottom = 'auto'; bf.style.top = Math.max(plotTop, plotTop + plotH + volH - 40) + 'px'; } else if (bf) { bf.style.bottom = 'auto'; bf.style.top = (plotTop + plotH - 42) + 'px'; } if (bf && bf.style.top !== lastBfTop) { lastBfTop = bf.style.top; if (window.CCT_pillPos) CCT_pillPos(); if (typeof fbOpen !== 'undefined' && fbOpen) placeFab(); } } // logo abajo a la izquierda, a la altura del panel de volumen

  // VPVR: perfil de volumen de las velas que se ven ahora mismo (índices cuyo centro cae dentro del área de precios); se recalcula en cada dibujo, así sigue al desplazar y al hacer zoom
  const vpvr = stdOn('vpvr') && window.CCTIndicators ? CCTIndicators.visibleRangeProfile(candles, Math.ceil(start - .5), Math.floor(end - .5 + (vpOn ? 0 : gutter) / step), {rows: sp('vpvr', 'rows'), valueArea: sp('vpvr', 'va')}) : null;
  if (volH) grips.push({key: 'vol', y: geo.volTop, dir: 'up', h: volH});
  if (rsiH) grips.push({key: 'rsi', y: geo.rsiTop, dir: 'up', h: rsiH});
  panelKeys.forEach((k, i) => grips.push({key: k, y: botY[k], dir: 'up', h: hBot[i]}));
  pTop.forEach((x, i) => grips.push({key: 'pine:' + x.p.sid, y: topY['pine:' + x.p.sid] + hTop[i], dir: 'down', h: hTop[i]}));
  if (PMX) grips.length = 0; // con un panel expandido no se cambian alturas
  // cuadrícula y escala de precios
  g.font = '10px system-ui'; g.textAlign = 'left'; g.lineWidth = 1 / DPY;
  const crispY = v => (Math.round(v * DPY) + .5) / DPY, crispX = v => (Math.round(v * DPX) + .5) / DPX;
  { const rg = max - min, raw = rg / Math.max(3, Math.round(plotH / 64)), p10 = Math.pow(10, Math.floor(Math.log10(raw || 1))), m = raw / p10, st = (m < 1.5 ? 1 : m < 2.25 ? 2 : m < 3.5 ? 2.5 : m < 7.5 ? 5 : 10) * p10;
    if (CS.gridH) { g.strokeStyle = gridCol; g.beginPath(); }
    const labs = [];
    for (let j = Math.ceil(min / st), jn = Math.floor(max / st); j <= jn && labs.length < 40; j++) { const v = j * st, yy = Y(v); if (yy < plotTop + 4 || yy > plotTop + plotH - 4) continue; if (CS.gridH) { const cy = crispY(yy); g.moveTo(left, cy); g.lineTo(w - right + 2, cy); } labs.push([v, yy]); }
    if (CS.gridH) g.stroke();
    g.fillStyle = text; for (const [v, yy] of labs) g.fillText(fmt(v), w - right + 6, yy + 3);
  }
  // eje de tiempo
  const stride = Math.max(1, Math.pow(2, Math.ceil(Math.log2(Math.max(1, 74 / step)))));
  g.fillStyle = text; g.textAlign = 'center';
  const tFade = clamp((step * stride - 74) / 38, 0, 1); // 0 = recién aparecen, 1 = ya visibles del todo
  for (let i = Math.ceil(lo / stride) * stride; i < hi; i += stride) {
    const xx = X(i); if (xx < left + 14 || xx > w - right - 14) continue;
    const al = i % (stride * 2) === 0 ? 1 : tFade; if (al <= .02) continue; g.globalAlpha = al;
    if (CS.gridV) { const cx = crispX(xx); g.strokeStyle = gridCol; g.beginPath(); g.moveTo(cx, top0 - CBH); g.lineTo(cx, plotTop + plotH + volH + rsiH + extraH); g.stroke(); }
    g.fillText(timeLabel(candles[i].t, i > 0 ? candles[i - 1].t : null), xx, h - 7);
  }
  g.globalAlpha = 1; g.textAlign = 'left';

  g.save(); g.beginPath(); { const ex = topH ? 0 : CBH; g.rect(left, plotTop - ex, plotW + 2 + (vpOn ? 0 : pineG), plotH + ex); } g.clip(); // sin paneles arriba, las velas también se ven bajo la franja de cristal
  // Nova Nexus · EMA Cloud (detrás de las velas)
  if (nn && state.indicators.nnEma) drawNovaCloud(nn, lo, hi, css);
  if (nn && nn.smc && state.indicators.nnOb) drawNovaOB(nn.smc);
  if (state.indicators.nnRev && ind.rev) drawNovaRev(ind.rev, lo, hi);
  if (state.indicators.nnSR && ind.sr) drawNovaSRBoxes(ind.sr, lo, hi);
  if (state.indicators.nnPiv && ind.piv) drawNovaPivots(ind.piv, lo, hi);
  if (state.indicators.nnLiq && ind.liq) drawNovaLiq(ind.liq, lo, hi, fg);
  if (vpOn) drawNovaVPZone(ind.vp);
  if (state.indicators.nnTrail && ind.trail) drawNovaTrailFill(ind.trail, lo, hi);
  drawAutoFibSide(); // Fibonacci automático con estilo «Lateral derecho»
  { // zonas anchas de Pine (POC, área de valor, sentimiento) DETRÁS de las velas; antes se dibujaban encima y las tapaban al acercarse al perfil
    const none = {plots: [], shapes: [], lines: [], labels: [], polylines: [], hlines: [], fills: [], bgcolors: [], barcolors: [], candles: [], linefills: [], tables: [], strategy: null};
    for (const {r} of pOver) CCTPineDraw.draw(g, Object.assign({}, r, none), {X, Y, lo, hi, left, right: left + plotW + (vpOn ? 0 : pineG), top: plotTop, bottom: plotTop + plotH, step, candles, overlay: true, pass: 'back'});
  }
  if (window.CCTOrbita && CCTOrbita.back) for (const x of pOver) CCTOrbita.back(g, x, {X, Y, lo, hi, left, right: left + plotW + (vpOn ? 0 : pineG), top: plotTop, bottom: plotTop + plotH, step, candles, tf: state.interval, light: document.body.classList.contains('light')}); // estela doble y bandas de reversión de Atlas, detrás de las velas
  function overLayers(front) { // capas que van sobre las velas; las que el usuario mandó detrás (árbol de objetos) se pintan en la primera pasada
  const on = id => czFront(id) === front;
  // medias y bandas
  if (on('m:bollinger') && stdOn('bollinger') && ind.bbU && sp('bollinger', 'fill') !== '#748bab00') fillBetween(ind.bbU, ind.bbL, lo, hi, sp('bollinger', 'fill'), 1);
  for (const k of copyKeys('bollinger')) if (on('m:' + k) && stdOn(k) && ind[k] && sp(k, 'fill') !== '#748bab00') fillBetween(ind[k].up, ind[k].lo, lo, hi, sp(k, 'fill'), 1);
  if (on('m:donchian') && stdOn('donchian') && ind.donchian && sp('donchian', 'fill') !== '#4dd0e100') fillBetween(ind.donchian.up, ind.donchian.lo, lo, hi, sp('donchian', 'fill'), 1);
  if (on('m:keltner') && stdOn('keltner') && ind.keltner && sp('keltner', 'fill') !== '#f5c56800') fillBetween(ind.keltner.up, ind.keltner.lo, lo, hi, sp('keltner', 'fill'), 1);
  if (on('m:ichimoku') && stdOn('ichimoku') && ind.ichimoku) { // nube: verde cuando Senkou A > Senkou B, roja cuando no
    const A = ind.ichimoku.spanA, B = ind.ichimoku.spanB, tU = [], bU = [], tD = [], bD = [];
    for (let i = 0; i < A.length; i++) { const a = A[i], b = B[i]; if (a == null || b == null) { tU[i] = bU[i] = tD[i] = bD[i] = null; continue; } if (a >= b) { tU[i] = a; bU[i] = b; tD[i] = bD[i] = null; } else { tD[i] = b; bD[i] = a; tU[i] = bU[i] = null; } }
    fillBetween(tU, bU, lo, hi, sp('ichimoku', 'cUp'), 1); fillBetween(tD, bD, lo, hi, sp('ichimoku', 'cDn'), 1);
  }
  let ovK = '';
  for (const [nm, arr, col, , ok, sty] of overlays) {
    ovK = ok || (/^Supertrend/.test(nm) ? 'supertrend' : ovK); if (!on('m:' + ovK)) continue; // las líneas sin clave son del mismo indicador que la anterior
    g.strokeStyle = col; g.lineWidth = sty ? sty.w : 1.4; g.setLineDash(sty ? sty.d : []); g.beginPath();
    let pen = false;
    for (let i = lo; i < hi; i++) { if (arr[i] == null) { pen = false; continue; } const xx = X(i), yy = Y(arr[i]); if (!pen) { g.moveTo(xx, yy); pen = true; } else g.lineTo(xx, yy); }
    g.stroke(); g.setLineDash([]);
  }
  if (on('m:psar') && stdOn('psar') && ind.psar) { const P = ind.psar, cu = sp('psar', 'up'), cd = sp('psar', 'down'), rr = clamp(step * .22, 1.3, 3); for (let i = lo; i < hi; i++) { if (P.v[i] == null) continue; g.fillStyle = P.dir[i] > 0 ? cu : cd; g.beginPath(); g.arc(X(i), Y(P.v[i]), rr, 0, 7); g.fill(); } }
  for (const {p: p0, r} of pOver) if (on('m:p:' + p0.sid)) CCTPineDraw.draw(g, window.CCTOrbita && CCTOrbita.is(p0) ? Object.assign({}, r, {tables: []}) : r, {X, Y, lo, hi, left, right: left + plotW + (vpOn ? 0 : pineG), top: plotTop, bottom: plotTop + plotH, step, candles, overlay: true, zoneBack: true});
  if (window.CCTOrbita) for (const x of pOver) if (on('m:p:' + x.p.sid)) CCTOrbita.draw(g, x, {X, Y, lo, hi, left, right: left + plotW + (vpOn ? 0 : pineG), top: plotTop, bottom: plotTop + plotH, step, candles, key: state.symbol, tf: state.interval, light: document.body.classList.contains('light')}); // mapa de Atlas (atlas.js)
  if (front) for (const {r, stale} of pSub.concat(pTop)) if (r.strategy && !stale) CCTPineDraw.drawTrades(g, r.strategy, {X, Y, lo, hi, candles}); // estrategias con panel propio: las operaciones se marcan igual sobre el precio
  if (on('m:nova') && state.indicators.nnTrail && ind.trail) drawNovaTrailLine(ind.trail, lo, hi);
  if (front !== (czLock() === 'top' || (state.candleZ || {})['m:liqmap'] === -1) && stdOn('liqmap') && ind.lm) drawLiqOver(ind.lm, lo, hi); // imanes y liquidaciones reales encima de las velas
  if (on('m:nova') && state.indicators.nnSR && ind.sr) drawNovaSRLabels(ind.sr, lo, hi);
  if (on('m:dchan') && stdOn('dchan') && ind.dch) drawChannels(ind.dch.list);
  if (on('m:patterns') && stdOn('patterns') && ind.pat) drawPatterns(ind.pat.list);
  // cruces EMA 20 / EMA 50
  if (front && stdOn('cross') && ind.cross) {
    g.font = 'bold 11px system-ui'; g.textAlign = 'center';
    for (let i = lo; i < hi; i++) {
      const k = ind.cross[i]; if (!k) continue;
      g.fillStyle = k > 0 ? '#089981' : '#f23645';
      g.fillText(k > 0 ? '▲' : '▼', X(i), k > 0 ? Y(candles[i].l) + 14 : Y(candles[i].h) - 6);
    }
    g.textAlign = 'left';
  }
  // Nova Nexus · señales y niveles TP/SL
  if (on('m:nova') && nn && (state.indicators.nnIa || state.indicators.nnTp)) drawNovaSignals(nn, lo, hi, n);
  if (on('m:nova') && nn && nn.smc && state.indicators.nnSmc) drawNovaStruct(nn.smc);
  }
  const zLiq = () => { if (stdOn('liqmap') && ind.lm) drawLiqMap(ind.lm, lo, hi); }, zVp = () => { if (vpvr) drawVPVR(vpvr); }; // detrás de las velas, como en TradingView, salvo que el usuario los pase delante en el árbol de objetos
  if (!czFront('m:liqmap')) zLiq(); if (!czFront('m:vpvr')) zVp();
  g.save(); overLayers(false); g.restore(); // indicadores que el usuario mandó detrás de las velas
  if (!DOPT.hide) for (const d of getDrawings()) if (czBk(d) && !d.pane) drawShape(d, d.id === selectedId, drawCol, text); // dibujos enviados «detrás de las velas» desde el árbol de objetos
  // velas
  const CB = candleBoxes(step), barW = CB.bw / DPX, limeBars = !!(state.indicators.nnLiq && state.indicators.nnLiqBars && ind.liq);
  const zVol = () => { if (!stdOn('volume') || !candles.length) return; // volumen en el mismo panel de las velas: barras al fondo (detrás de las velas), ocupan el ~18 % inferior
    const vBot = plotTop + plotH, vH = Math.round(plotH * .18); let maxV = 1;
    for (let i = lo; i < hi; i++) if (candles[i]) maxV = Math.max(maxV, candles[i].v);
    maxV = smoothRange('vol', 0, maxV)[1]; // la altura de las barras ya no salta cuando entra o sale una vela de mucho volumen
    for (let i = lo; i < hi; i++) { const d = candles[i]; if (!d) continue; g.fillStyle = d.c >= d.o ? (sp('volume', 'up') === '#089981aa' ? up + '55' : sp('volume', 'up')) : (sp('volume', 'down') === '#f23645aa' ? down + '55' : sp('volume', 'down')); const bh = Math.max(1, Math.min(vH * 1.2, d.v / maxV * vH)), x0 = Math.round(X(i) * DPX - CB.bw / 2) / DPX, yb = Math.round(vBot * DPY) / DPY, yt = Math.round((vBot - bh) * DPY) / DPY; g.fillRect(x0, Math.min(yt, yb - 1 / DPY), CB.bw / DPX, Math.max(1 / DPY, yb - yt)); }
  };
  if (!czFront('m:volume')) zVol();
  const pineBar = {};
  for (const {r} of pr) for (const e of r.barcolors) for (const [bar, ci] of e.pts) pineBar[bar + (e.offset || 0)] = r.palette[ci];
  const ct = state.ctype || 'candles';
  if (ct === 'line' || ct === 'area' || ct === 'step') { // líneas de cierre
    const lc = up; g.save(); g.lineWidth = 2; g.lineJoin = 'round'; g.strokeStyle = lc; g.beginPath(); let st0 = false, lx = 0, ly = 0;
    for (let i = lo; i < hi; i++) { const xx = X(i), yy = Y(candles[i].c); if (!st0) { g.moveTo(xx, yy); st0 = true; } else if (ct === 'step') { g.lineTo(xx, ly); g.lineTo(xx, yy); } else g.lineTo(xx, yy); lx = xx; ly = yy; }
    g.stroke();
    if (ct === 'area' && st0) { const gr = g.createLinearGradient(0, plotTop, 0, plotTop + plotH); gr.addColorStop(0, lc + '55'); gr.addColorStop(1, lc + '00'); g.lineTo(lx, plotTop + plotH); g.lineTo(X(lo), plotTop + plotH); g.closePath(); g.fillStyle = gr; g.fill(); }
    g.restore();
  } else {
    const src = ct === 'ha' ? haSeries() : candles, hollowT = ct === 'hollow' || CS.hollow;
    /* Velas viejas recién llegadas (al irte hacia atrás): aparecen con un desvanecido suave en vez de saltar de golpe */
    let fxA = 1, fxN = 0; if (histFx && !REDUCED) { const k = Math.min(1, (performance.now() - histFx.t0) / 650); fxA = 1 - Math.pow(1 - k, 3); fxN = histFx.n; if (k >= 1) histFx = null; else scheduleRender(); }
    const rf = RP.fade(), passes = rf && rf.n < hi ? [[lo, Math.max(lo, rf.n), 1], [Math.max(lo, rf.n), hi, rf.a]] : fxA < 1 && fxN > lo ? [[lo, Math.min(hi, fxN), fxA], [Math.max(lo, fxN), hi, 1]] : [[lo, hi, 1]];
    for (const [pLo, pHi, pA] of passes) { if (pHi <= pLo) continue;
    const cWk = new Map(), cBody = new Map(), cIn = new Map(), cHol = new Map(), cPath = (m, c) => { let p = m.get(c); if (!p) m.set(c, p = new Path2D()); return p; };
    for (let i = pLo; i < pHi; i++) {
      const d = src[i], xx = X(i), pc = pineBar[i], lcol = limeBars && candles[i].t > ind.liq.after, col = pc || (lcol ? '#00e676' : d.c >= d.o ? up : down), yo = Y(d.o), yc = Y(d.c);
      const isUp = d.c >= d.o, custom = !pc && !lcol, wk = custom ? (isUp ? CS.upWick : CS.downWick) || col : col, bd = custom ? (isUp ? CS.upBorder : CS.downBorder) || col : col;
      if (ct === 'bars' || ct === 'hlc') { // barras: palito con marca de apertura (izq.) y cierre (der.)
        const tk = Math.max(2, Math.min(7, barW / 2)); g.strokeStyle = col; g.lineWidth = Math.max(1, Math.min(2, barW / 5)); g.beginPath(); g.moveTo(xx, Y(d.h)); g.lineTo(xx, Y(d.l));
        if (ct === 'bars') { g.moveTo(xx - tk, yo); g.lineTo(xx, yo); } g.moveTo(xx, yc); g.lineTo(xx + tk, yc); g.stroke(); continue;
      }
      // en píxeles reales de la pantalla: x de la mecha, cuerpo centrado y alturas redondeadas
      const bx = Math.round(xx * DPX - CB.bw / 2), wx = bx + ((CB.bw - CB.wk) >> 1), yH = Math.round(Y(d.h) * DPY), yL = Math.round(Y(d.l) * DPY);
      let yT = Math.round(Math.min(yo, yc) * DPY), yB = Math.round(Math.max(yo, yc) * DPY); const minH = Math.max(1, Math.round(DPY)); if (yB - yT < minH) yB = yT + minH;
      cPath(cWk, wk).rect(wx, Math.min(yH, yT), CB.wk, Math.max(yL, yB) - Math.min(yH, yT));
      if (custom && hollowT && isUp) { const bb = Math.max(1, Math.floor(DPX)), p = cPath(cHol, bd); p.rect(bx, yT, CB.bw, yB - yT); if (CB.bw > bb * 2 && yB - yT > bb * 2) p.rect(bx + bb, yT + bb, CB.bw - bb * 2, yB - yT - bb * 2); }
      else if (custom && bd !== col && CB.bw > 2 * Math.max(1, Math.floor(DPX)) + 1 && yB - yT > 2) { const bb = Math.max(1, Math.floor(DPX)); cPath(cBody, bd).rect(bx, yT, CB.bw, yB - yT); cPath(cIn, col).rect(bx + bb, yT + bb, CB.bw - bb * 2, Math.max(0, yB - yT - bb * 2)); }
      else cPath(cBody, col).rect(bx, yT, CB.bw, yB - yT);
    }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = pA; // se pinta en píxeles físicos: bordes 100 % nítidos (HD/4K)
    for (const [c, p] of cWk) { g.fillStyle = c; g.fill(p); }
    for (const [c, p] of cBody) { g.fillStyle = c; g.fill(p); }
    for (const [c, p] of cIn) { g.fillStyle = c; g.fill(p); }
    for (const [c, p] of cHol) { g.fillStyle = c; g.fill(p, 'evenodd'); }
    g.restore();
    }
  }
  RP.draw(g, {X, Y, w: barW, up, down});
  if (window.CCTOrbita) CCTOrbita.sync(pOver.filter(x => CCTOrbita.is(x.p)), {right: Math.round(w - left - plotW - (vpOn ? 0 : pineG)), top: Math.round(plotTop), bottom: Math.round(h - plotTop - plotH), ctx: n ? {key: state.symbol, sym: symOf(state.symbol), tf: state.interval, t: candles[n - 1].t, candles} : null, leg: legOpen, unleg: () => { const b = $('#legToggle') || document.querySelector('.leg-toggle'); if (b && legOpen) b.click(); }}); // Órbita y Quásar: su lectura va en un panel aparte, no sobre las velas (orbita.js)
  if (czFront('m:liqmap')) zLiq(); if (czFront('m:vpvr')) zVp(); if (czFront('m:volume')) zVol();
  overLayers(true);
  // dibujos del usuario
  if (!DOPT.hide) for (const d of getDrawings()) if (!czBk(d) && !d.pane) drawShape(d, d.id === selectedId, drawCol, text);
  const paneDraw = !!(drawPaneKey && dPaneOf(drawPaneKey)); // si estás dibujando sobre un panel, la vista previa se pinta ahí (más abajo)
  const dPre = drawTool && !isBrushTool(drawTool) ? withLastStyle({id: '_', type: drawTool}) : {}, preCol = dPre.col || drawCol; // mientras se dibuja ya sale con el color, grosor y ajustes de la última vez
  const drawPreview = () => {
  if (pending2) drawShape({id: '_', type: 'trend', a: pending2.a, b: pending2.b, col: dPre.col, lw: dPre.lw, ds: dPre.ds}, false, drawCol, text);
  if (preview) drawShape({...dPre, a: preview.a, b: preview.b, c: preview.c}, false, drawCol, text);
  if (GHOST.length) { const now = performance.now(); GHOST.forEach(s => { if (!s.pane) drawGhost(s.pts, s.col, s.w, ghostAlpha(s, now)); }); }
  if (brushLive && brushLive.length > 1 && !brushPK && drawTool === 'ghost') drawGhost(brushLive, state.brush.c, state.brush.w + 1, 1);
  else if (brushLive && brushLive.length > 1 && !brushPK) drawBrush({type: 'brush', ...dBrushO(), pts: brushLive, col: state.brush.c, w: drawTool === 'highlighter' ? state.brush.w * 3 : state.brush.w, hl: drawTool === 'highlighter'}, false, drawCol);
  if (multi.length && MULTI[drawTool]) {
    const live = cross ? snapPoint(cross) : null, pts = multi.concat(live && multi.length < MULTI[drawTool].n ? [live] : []);
    drawShape({...dPre, a: pts[0], pts}, false, drawCol, text);
    g.fillStyle = preCol; for (const q of multi) { const P = px(q); g.beginPath(); g.arc(P.x, P.y, 5, 0, 7); g.fill(); }
  }
  if (pending) { const P = px(pending); g.fillStyle = preCol; g.beginPath(); g.arc(P.x, P.y, 5, 0, 7); g.fill(); }
  }; if (!paneDraw) drawPreview();
  g.restore();

  // asas de agarre: barra derecha (escala de precio) e inferior (escala de tiempo)
  g.fillStyle = priceMan ? '#548fff' : text; g.globalAlpha = priceMan ? .95 : .55;
  roundRect(w - 7, plotTop + plotH / 2 - 22, 4, 44, 2); g.fill();
  g.fillStyle = text; g.globalAlpha = .55; roundRect(left + plotW / 2 - 22, h - 6, 44, 4, 2); g.fill(); g.globalAlpha = 1;
  // Nova Bot Lab: operaciones del bot sobre el gráfico (flechas, entrada/salida, stop, take profit). Solo dibuja; no toca nada del gráfico.
  if (botMarks && botMarks.trades && botMarks.symbol === symOf(state.symbol) && botMarks.interval === state.interval) {
    const M = botMarks, lim = M.limitT == null ? Infinity : M.limitT, shw = M.show || {};
    g.save(); g.beginPath(); g.rect(left, plotTop, plotW, plotH); g.clip(); g.font = '10px system-ui'; g.textAlign = 'center';
    for (const t of M.trades) {
      if (t.entryT > lim) continue; const xi = X(idxOfTime(t.entryT)), exited = t.exitT <= lim, xe = X(idxOfTime(exited ? t.exitT : Math.min(lim, candles[n - 1].t)));
      if (xe < left - 40 || xi > w - right + 40) continue; const long = t.side === 'long', win = t.net > 0, col = win ? '#17c964' : '#f31260', yi = Y(t.entry), ye = Y(t.exit);
      if (shw.levels !== false) {
        g.setLineDash([4, 4]); g.lineWidth = 1; g.globalAlpha = .75;
        if (isFinite(t.sl) && t.sl != null) { g.strokeStyle = '#f31260'; g.beginPath(); g.moveTo(xi, Y(t.sl)); g.lineTo(xe, Y(t.sl)); g.stroke(); }
        if (isFinite(t.tp) && t.tp != null) { g.strokeStyle = '#17c964'; g.beginPath(); g.moveTo(xi, Y(t.tp)); g.lineTo(xe, Y(t.tp)); g.stroke(); }
        if (exited) { g.setLineDash([]); g.globalAlpha = .55; g.strokeStyle = col; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xi, yi); g.lineTo(xe, ye); g.stroke(); }
      }
      g.setLineDash([]); g.globalAlpha = 1;
      if (shw.arrows !== false) {
        g.fillStyle = long ? '#17c964' : '#f31260'; const s = 7, ay = long ? Y(candles[Math.max(0, Math.min(n - 1, Math.round(idxOfTime(t.entryT))))].l) + 12 : Y(candles[Math.max(0, Math.min(n - 1, Math.round(idxOfTime(t.entryT))))].h) - 12;
        g.beginPath(); if (long) { g.moveTo(xi, ay - s); g.lineTo(xi - s * .8, ay + s * .5); g.lineTo(xi + s * .8, ay + s * .5); } else { g.moveTo(xi, ay + s); g.lineTo(xi - s * .8, ay - s * .5); g.lineTo(xi + s * .8, ay - s * .5); } g.closePath(); g.fill();
        g.beginPath(); g.arc(xi, yi, 3, 0, 7); g.fill();
        if (exited) { g.fillStyle = col; g.beginPath(); g.arc(xe, ye, 3.5, 0, 7); g.fill(); g.fillStyle = col; g.fillText((t.net >= 0 ? '+' : '') + t.net.toFixed(2), xe, ye + (long === win ? -9 : 14)); }
      }
    }
    if (M.avoid && shw.avoid !== false) { g.globalAlpha = .08; g.fillStyle = '#ffb020'; for (const z of M.avoid) { const x1 = X(idxOfTime(z[0])), x2 = X(idxOfTime(z[1])); if (z[0] <= lim) g.fillRect(x1, plotTop, Math.max(2, x2 - x1), plotH); } g.globalAlpha = 1; }
    g.restore();
  }
  // Nova Bot Lab · «Convertir bot a señales» de bots con indicadores Nova o tuyos: cajitas COMPRA / VENTA (como IA Signals), entrada, SL y TP
  if (window.CCTBotSig && window.CCTBotSig.has()) window.CCTBotSig.need(symOf(state.symbol), state.interval);
  for (const L of botSigs) { if (L.symbol !== symOf(state.symbol) || L.interval !== state.interval || !L.trades || !L.trades.length) continue;
    g.save(); g.beginPath(); g.rect(left, plotTop, plotW, plotH); g.clip(); const small = geo.step < 5;
    for (const t of L.trades) {
      const ii = Math.round(idxOfTime(t.entryT)), xi = X(ii), ie = t.open ? n - 1 : Math.round(idxOfTime(t.exitT)), xe = t.open ? w - right : X(ie); if (xe < left - 60 || xi > w - right + 60 || ii < 0 || ii > n - 1) continue;
      const buy = t.side === 'long', c = candles[ii];
      g.lineWidth = 1; // niveles mientras la operación estuvo abierta
      for (const [p, k, lab] of [[t.entry, 'pos', ''], [t.sl, 'sl', 'SL'], [t.tp, 'tp', 'TP']]) { if (p == null || !isFinite(p)) continue; const yy = Y(p), ts = tlSty(k), col = ts.col || 'rgba(154,161,173,.7)'; g.strokeStyle = col; g.lineWidth = ts.w; g.setLineDash(ts.d); g.globalAlpha = (t.open ? 1 : .55) * Math.max(.3, ts.a); g.beginPath(); g.moveTo(xi, yy); g.lineTo(xe, yy); g.stroke();
        if (lab && t.open) { g.setLineDash([]); g.globalAlpha = 1; g.font = 'bold 9px system-ui'; const tw = 22; g.fillStyle = col; roundRect(xe - tw - 2, yy - 7, tw, 14, 3); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lab, xe - tw / 2 - 2, yy + .5); g.textBaseline = 'alphabetic'; } }
      g.setLineDash([]); g.globalAlpha = 1;
      const txt = buy ? 'COMPRA' : 'VENTA'; g.font = `bold ${small ? 8 : 9}px system-ui`; g.textAlign = 'center'; const tw = g.measureText(txt).width + 10, th = 15, ar = 5, col = buy ? '#20bf9f' : '#f06b79';
      let y = buy ? Y(c.l) + 6 : Y(c.h) - 6 - th; g.fillStyle = col; roundRect(xi - tw / 2, buy ? y + ar : y, tw, th, 4); g.fill(); g.beginPath();
      if (buy) { g.moveTo(xi - 4, y + ar); g.lineTo(xi + 4, y + ar); g.lineTo(xi, y); } else { g.moveTo(xi - 4, y + th); g.lineTo(xi + 4, y + th); g.lineTo(xi, y + th + ar); } g.fill();
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(txt, xi, (buy ? y + ar : y) + th / 2 + .5); g.textBaseline = 'alphabetic';
      if (!t.open && ie >= 0 && ie <= n - 1) { const ce = candles[ie], why = /take/i.test(t.why || '') ? 'TP' : /stop/i.test(t.why || '') ? 'SL' : 'Cierre', ec = why === 'TP' ? '#20bf9f' : why === 'SL' ? '#f06b79' : (t.net > 0 ? '#1a9e84' : '#6f7b8f'), rp = (t.exit / t.entry - 1) * 100 * (buy ? 1 : -1), lab = why + ' ' + (rp >= 0 ? '+' : '') + rp.toFixed(1) + '%'; g.font = 'bold 8px system-ui'; const ew = g.measureText(lab).width + 8, ey = buy ? Y(ce.h) - 18 : Y(ce.l) + 4;
        g.globalAlpha = .85; g.fillStyle = ec; roundRect(xe - ew / 2, ey, ew, 13, 3); g.fill(); g.globalAlpha = 1; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(lab, xe, ey + 7); g.textBaseline = 'alphabetic'; }
      g.textAlign = 'left';
    }
    g.restore(); }
  // alertas de precio activas: línea casi invisible en su nivel (aspecto en «Aspecto del gráfico»); seleccionada se resalta y se puede arrastrar
  { const CS = cstyle(), acol = CS.alertCol || text, dsh = {Puntos: [2, 5], Guiones: [7, 5], 'Sólida': []}[CS.alertS] || [2, 5], A = CS.alertA / 100, lastP = candles[n - 1].c;
    g.save();
    const ln = (p, al, wd, dash) => { const ay = Math.round(Y(p)) + .5; if (!(ay > plotTop && ay < plotTop + plotH)) return null; g.globalAlpha = al; g.strokeStyle = acol; g.lineWidth = wd; g.setLineDash(dash); g.beginPath(); g.moveTo(left, ay); g.lineTo(w - right, ay); g.stroke(); return ay; };
    const tag = (ay, txt, solid) => { g.setLineDash([]); g.globalAlpha = solid ? .95 : .8; g.fillStyle = acol; g.fillRect(w - right + 2, ay - 9, right - 3, 18); g.globalAlpha = 1; g.fillStyle = bg || '#0d1019'; g.font = '11px system-ui'; g.textAlign = 'left'; g.fillText(txt, w - right + 5, ay + 3.5); };
    for (const a of state.alerts) {
      if (a.kind === 'ind' || !a.on || a.symbol !== state.symbol) continue;
      const sel = a.id === selAlertId, live = alDrag && alDrag.id === a.id;
      const ay = ln(a.price, live ? Math.min(A, .18) : sel ? Math.min(1, A + .45) : A, CS.alertW + (sel ? 1 : 0), live ? [4, 5] : dsh);
      if (ay != null && sel && !live) { tag(ay, fmt(a.price), true); g.setLineDash([]); g.globalAlpha = .9; g.fillStyle = acol; g.beginPath(); g.arc(left + 16, ay, 4.5, 0, 7); g.fill(); g.globalAlpha = 1; }
      if (live && alDrag.p != null) { const ny = ln(alDrag.p, .95, CS.alertW + 1, [6, 4]); if (ny != null) { const dl = (alDrag.p - lastP) / lastP * 100; tag(ny, fmt(alDrag.p), true); g.setLineDash([]); g.font = '11px system-ui'; g.globalAlpha = .9; g.fillStyle = acol; g.textAlign = 'left'; g.fillText(`${dl >= 0 ? '+' : ''}${dl.toFixed(2)}%`, left + 28, ny - 5); } }
    }
    g.restore(); }
  // profundidad del libro de órdenes: barras horizontales pegadas a la escala de precio (verde = compras, rojo = ventas, ★ = muro)
  if (window.CCTBook && CCTBook.overlayOn() && !RP.on()) { const DL = CCTBook.levels(PRICE(plotTop + plotH), PRICE(plotTop), Math.max(20, Math.min(120, Math.round(plotH / 5)))); if (DL && DL.max > 0) {
    g.save(); const maxW = Math.min(170, plotW * .22), x1 = w - right - 2, bh = Math.max(1, Math.abs(Y(DL.lo) - Y(DL.lo + DL.step)) - 1);
    for (const b of DL.bins) { if (!b.v) continue; const yy = Y(b.p), bw = Math.max(1, b.v / DL.max * maxW); g.globalAlpha = b.wall ? .55 : .22; g.fillStyle = b.side > 0 ? up : down; g.fillRect(x1 - bw, yy - bh / 2, bw, bh);
      if (b.wall) { g.globalAlpha = .9; g.font = '600 10px system-ui'; g.textAlign = 'right'; g.fillStyle = b.side > 0 ? up : down; g.fillText('★ ' + dvBig(b.v), x1 - bw - 4, yy + 3.5); } }
    g.restore(); } }
  // tu posición real del exchange: entrada, TP, SL y liquidación (se arrastran para moverlas; × las cierra o quita)
  trHit = [];
  if (window.CCTTrade && !RP.on()) { const TL = CCTTrade.lines(state.symbol); if (TL.length) {
    g.save(); g.font = '600 11px system-ui'; const COL = {pos: null, tp: '#20bf9f', sl: '#f06b79', liq: '#f0b90b', ord: '#548fff'}, uFmt = v => (v >= 0 ? '+' : '−') + '$' + Math.abs(v).toFixed(2);
    for (const L of TL) {
      const dragNow = trDrag && trDrag.id === L.id && trDrag.kind === L.kind, price = dragNow && trDrag.p != null ? trDrag.p : L.price, yy = Math.round(Y(price)) + .5;
      if (!(yy > plotTop && yy < plotTop + plotH)) continue;
      const ts = tlSty(L.kind === 'pos' ? 'pos' : COL[L.kind] !== undefined ? L.kind : 'ord'), col = L.kind === 'pos' ? (ts.col || (L.side > 0 ? up : down)) : ts.col;
      g.globalAlpha = ts.a * (L.pend ? .67 : 1); g.strokeStyle = col; g.lineWidth = ts.w; g.setLineDash(ts.d);
      g.beginPath(); g.moveTo(left, yy); g.lineTo(w - right, yy); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      // etiqueta a la izquierda: texto · PnL · ×  (en posición también +TP / +SL)
      const parts = L.kind === 'pos' || L.kind === 'liq' ? [] : [{t: L.txt, k: 'lbl'}]; /* minimalista: la posición solo muestra PnL y botones; la liquidación solo su línea y el precio en la escala */ if (Number.isFinite(L.pnl)) parts.push({t: uFmt(L.pnl) + (L.sub ? ' ' + L.sub : ''), k: 'pnl', c: L.pnl >= 0 ? up : down});
      const cmp = !isDesktop(), key = L.id + '|' + L.kind, opened = trOpen === key;
      if (cmp) { // celular: una sola pastilla chica a la izquierda (PnL o TP/SL); al tocarla se despliegan +TP, +SL y ✕
        const pn = parts.find(q => q.k === 'pnl'); if (pn) { pn.k = 'more'; pn.t = uFmt(L.pnl); } else if (parts.length) parts[0].k = L.drag ? 'lbl' : 'more';
        if (!pn && L.x && parts[0] && L.drag) parts.push({t: '⋯', k: 'more'});
        if (opened) { if (L.addTp) parts.push({t: '+TP', k: 'addtp'}); if (L.addSl) parts.push({t: '+SL', k: 'addsl'}); if (L.x) parts.push({t: '✕', k: 'x'}); }
        g.font = '600 10px system-ui';
      } else { if (L.addTp) parts.push({t: '+TP', k: 'addtp'}); if (L.addSl) parts.push({t: '+SL', k: 'addsl'}); if (L.x) parts.push({t: '✕', k: 'x'}); }
      const pad = cmp ? 10 : 14, totW = parts.reduce((s0, q) => s0 + g.measureText(q.t).width + pad + 3, 0); let x0 = cmp ? left + 6 : Math.max(left + 8, w - right - 14 - totW); const hh = cmp ? 16 : 20, ty = yy - hh / 2; // PC: junto a la escala · celular: a la izquierda, chiquitas
      for (const pt of parts) {
        const tw = g.measureText(pt.t).width + pad, isBtn = pt.k !== 'lbl' && pt.k !== 'pnl';
        g.fillStyle = pt.k === 'lbl' ? col : isBtn ? (bg || '#0b0f18') : (bg || '#0b0f18'); g.globalAlpha = pt.k === 'lbl' ? .95 : .92; roundRect(x0, ty, tw, hh, 4); g.fill(); g.globalAlpha = 1;
        g.strokeStyle = col; g.lineWidth = 1; roundRect(x0 + .5, ty + .5, tw - 1, hh - 1, 4); g.stroke();
        g.fillStyle = pt.k === 'lbl' ? (L.kind === 'liq' ? '#1a1300' : '#fff') : pt.c || text; g.textAlign = 'left'; g.fillText(pt.t, x0 + pad / 2, yy + (cmp ? 3.5 : 4));
        if (pt.k !== 'pnl') trHit.push({x: x0, y: ty, w: tw, h: hh, id: L.id, kind: L.kind, act: pt.k === 'lbl' ? (L.drag ? 'drag' : 'sel') : pt.k});
        x0 += tw + 3;
      }
      g.font = '600 11px system-ui';
      g.fillStyle = col; g.fillRect(w - right + 2, yy - 9, right - 3, 18); g.fillStyle = L.kind === 'liq' ? '#1a1300' : '#fff'; g.font = '11px system-ui'; g.fillText(fmt(price), w - right + 5, yy + 3.5); g.font = '600 11px system-ui';
      if (L.drag) trHit.push({line: 1, yy, id: L.id, kind: L.kind});
    }
    g.restore();
  } }
  // etiqueta de último precio
  const lastC = candles[n - 1], ly = Y(lastC.c);
  if (ly > plotTop && ly < plotTop + plotH) {
    const col = lastC.c >= lastC.o ? up : down;
    g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(left, ly); g.lineTo(w - right + 2, ly); g.stroke(); g.setLineDash([]);
    /* UNA sola etiqueta de precio (la que se mueve en vivo). La cuenta atrás de la vela va DENTRO de la misma etiqueta, en una segunda línea
       más chica del mismo color (antes era una segunda cajita más oscura debajo y parecía otra etiqueta de precio que iba más lenta). */
    let cd = PR.cd === 'off' ? null : RP.on() ? RP.left(IV_MS[state.interval]) : candleCountdown(lastC); if (cd != null && isTrad(state.symbol) && !(cd > 0)) cd = null; // mercado cerrado: sin cuenta atrás en ceros
    const two = cd != null && ly + 22 < plotTop + plotH + 14, th = two ? 30 : 18, ty0 = ly - 9;
    g.fillStyle = col; if (g.roundRect) { g.beginPath(); g.roundRect(w - right + 2, ty0, right - 3, th, 3); g.fill(); } else g.fillRect(w - right + 2, ty0, right - 3, th);
    g.fillStyle = txtOn(col); g.fillText(fmt(lastC.c), w - right + 5, ly + 3.5);
    if (two) {
      const f0 = g.font; g.font = '9.5px system-ui'; let tx = fmtCountdown(cd, true); if (g.measureText(tx).width > right - 8) tx = fmtCountdown(cd, false);
      g.globalAlpha = .78; g.textAlign = 'left'; g.fillText(tx, w - right + 5, ly + 16.5); g.globalAlpha = 1; g.font = f0;
    }
  }
  // Gravedad Cero (sim.js): entradas, stops, objetivos, órdenes y marcas de la cuenta simulada; en la repetición, las de esa sesión
  if (window.CCTSim && CCTSim.on() && candles.length) trHit.push(...CCTSim.draw({X, Y, idx: idxOfTime, n, t0: candles[0].t, left, right: w - right, w, top: plotTop, h: plotH, up, down, text, bg, step: geo.step, sty: tlSty, ink: txtOn, drag: trDrag, cross: ptrs.size && cross && !trDrag ? null : cross, desk: isDesktop(), last: lastC.c, light: document.body.classList.contains('light')}));
  if (vpvr) drawVPVRTags(vpvr); // etiquetas de POC / VAH / VAL en la escala de precios
  try { drawSelTags(drawCol); } catch {} // niveles del dibujo seleccionado en la escala de precios
  // leyenda de indicadores
  let ly2 = plotTop + 54 + SH; g.font = '12px system-ui'; const LS = legStep();
  // Cada indicador conserva SIEMPRE su lugar en la leyenda: al ocultarlo con el ojito queda en la misma fila (atenuado, «oculto») y no salta al final.
  const dimRow = (tx, act) => { g.globalAlpha = .5; g.fillStyle = text; legLabel(tx, left + 8, ly2, act, true); g.globalAlpha = 1; ly2 += LS; };
  const isHid = k => !!(state.indicators[k] && state.stdHide && state.stdHide[k]);
  const ovBy = {}; for (const o of overlays) if (o[4]) ovBy[o[4]] = o;
  const SLOTS = ['ema20', 'ema50', 'sma200', 'wma20', 'vwap', 'bollinger', 'donchian', 'keltner', 'ichimoku', 'psar', 'volume', 'patterns', 'dchan', 'liqmap', 'vpvr'], PLAIN = {psar: 'Parabolic SAR', volume: 'Volumen', patterns: 'Patrones', dchan: 'Figuras dinámicas', liqmap: 'Liquidaciones', vpvr: 'VPVR'};
  const legItems = [], addLeg = (id, fn) => legItems.push({id, fn});
  for (const k of SLOTS.flatMap(b => [b, ...(COPYABLE[b] ? copyKeys(b) : [])])) {
    if (!state.indicators[k]) continue;
    const id = 'm:' + k; // el nombre de cada indicador de la leyenda se puede mover: se ordenan por lo que el usuario arrastró
    if (!isHid(k) && !ovBy[k] && !(PLAIN[k] && (k !== 'volume' || candles.length))) continue;
    addLeg(id, () => {
      if (isHid(k)) { dimRow(stdName(k), {t: 'std', key: k, mid: id}); return; }
      if (ovBy[k]) { const [name, , col] = ovBy[k]; g.fillStyle = col; legLabel(name.replace('BB sup', 'Bollinger'), left + 8, ly2, {t: 'std', key: k, mid: id}); ly2 += LS; }
      else if (PLAIN[k] && (k !== 'volume' || candles.length)) { g.fillStyle = text; legLabel(PLAIN[k], left + 8, ly2, {t: 'std', key: k, mid: id}); ly2 += LS; }
    });
  }
  for (const {p, r} of prAll) {
    if (paneOf({p, r}) !== 'main') continue;
    const id = 'm:p:' + p.sid;
    addLeg(id, () => {
      if (p.hide) { const tx = nnName(r.meta.title || r.meta.short || '').slice(0, 30); g.globalAlpha = .5; g.fillStyle = text; legLabel(tx, left + 8, ly2, {t: 'pine', sid: p.sid, pane: 'main', mid: id}, true); g.globalAlpha = 1; ly2 += LS; }
      else { g.fillStyle = text; const tx = nnName(r.meta.title || r.meta.short || '').slice(0, 32); legLabel(tx, left + 8, ly2, {t: 'pine', sid: p.sid, pane: 'main', mid: id}); ly2 += LS; }
    });
  }
  if (novaOn() && ind.nn) addLeg('m:nova', () => { const tx = 'Nova Nexus'; g.fillStyle = '#11cf77'; legLabel(tx, left + 8, ly2, {t: 'nova', mid: 'm:nova'}); ly2 += LS; });
  if (isHid('supertrend') || (stdOn('supertrend') && ind.stDir && ind.stDir[ind.stDir.length - 1] != null)) addLeg('m:supertrend', () => {
    if (isHid('supertrend')) dimRow(stdName('supertrend'), {t: 'std', key: 'supertrend', mid: 'm:supertrend'});
    else if (stdOn('supertrend') && ind.stDir) { const j = ind.stDir.length - 1, dv = ind.stDir[j]; if (dv != null) { g.fillStyle = dv < 0 ? '#089981' : '#f23645'; { const tx = 'Supertrend'; legLabel(tx, left + 8, ly2, {t: 'std', key: 'supertrend', mid: 'm:supertrend'}); } ly2 += LS; } }
  });
  { // se dibujan en el orden elegido; sin orden guardado queda el de siempre. paneLayout.main guarda el alto de cada fila para poder arrastrarlas
    const ids = orderPanes(legItems.map(x => x.id)), by = new Map(legItems.map(x => [x.id, x])), lay = [];
    mainCount = legItems.length; paneLayout.mainBase = ly2 - Math.round(LS * .75);
    for (const id of ids) { const t0 = ly2; by.get(id).fn(); if (ly2 > t0) lay.push({key: id, h: ly2 - t0}); }
    paneLayout.main = lay;
  }

  // volumen
  if (volH) {
    const top = geo.volTop + 4, height = volH - 8; let maxV = 1;
    for (let i = lo; i < hi; i++) maxV = Math.max(maxV, candles[i].v);
    maxV = smoothRange('volp', 0, maxV)[1];
    g.strokeStyle = line; g.beginPath(); g.moveTo(left, geo.volTop); g.lineTo(w - right + 2, geo.volTop); g.stroke();
    g.fillStyle = text; legLabel('VOL', left + 4, top + 16, {t: 'std', key: 'volume'});
    for (let i = lo; i < hi; i++) { const d = candles[i]; g.fillStyle = d.c >= d.o ? (sp('volume', 'up') === '#089981aa' ? up + 'aa' : sp('volume', 'up')) : (sp('volume', 'down') === '#f23645aa' ? down + 'aa' : sp('volume', 'down')); const bh = Math.max(1, Math.min(height, d.v / maxV * height)), x0 = Math.round(X(i) * DPX - CB.bw / 2) / DPX; g.fillRect(x0, top + height - bh, barW, bh); }
  }
  // RSI
  if (rsiH) {
    const top = geo.rsiTop + 4, height = rsiH - 12, rpm = paneMan.rsi, rMn = rpm ? rpm.min : 0, rMx = rpm ? rpm.max : 100, rY = v => top + (rMx - v) / (rMx - rMn) * height; // el RSI también se desplaza y se escala como los demás paneles
    paneHit.push({key: 'rsi', top0: geo.rsiTop, H: rsiH, mn: rMn, mx: rMx}); dPanes.push({key: 'rsi', top0: geo.rsiTop, H: rsiH, top, h: height, mn: rMn, mx: rMx});
    g.save(); g.beginPath(); g.rect(0, geo.rsiTop, w, rsiH); g.clip();
    g.strokeStyle = line; g.beginPath(); g.moveTo(left, geo.rsiTop); g.lineTo(w - right + 2, geo.rsiTop); g.stroke();
    const lastR = [...ind.rsi].reverse().find(x => x != null);
    { const tx = `RSI ${sp('rsi', 'len')}`; g.fillStyle = text; legLabel(tx, left + 4, top + 16, {t: 'std', key: 'rsi'}); }
    g.setLineDash([2, 3]);
    for (const r of [sp('rsi', 'os'), sp('rsi', 'ob')]) { const yy = rY(r); g.strokeStyle = line; g.beginPath(); g.moveTo(left, yy); g.lineTo(w - right, yy); g.stroke(); g.fillStyle = text; g.fillText(String(r), w - right + 6, yy + 3); }
    g.setLineDash([]);
    g.strokeStyle = sp('rsi', 'color'); g.lineWidth = sp('rsi', 'width'); g.beginPath(); let on = false;
    for (let i = lo; i < hi; i++) { const v = ind.rsi[i]; if (v == null) { on = false; continue; } const yy = rY(v); if (!on) { g.moveTo(X(i), yy); on = true; } else g.lineTo(X(i), yy); }
    g.stroke(); g.restore();
  }
  panelKeys.forEach((k, idx) => k.startsWith('pine:') ? drawPinePane(pFind(k), botY[k], hBot[idx], lo, hi, {left, w, right, line, text, step, plotW}) : drawSubPanel(k, botY[k], hBot[idx], lo, hi, {left, w, right, line, text}));
  pTop.forEach((x, idx) => drawPinePane(x, topY['pine:' + x.p.sid], hTop[idx], lo, hi, {left, w, right, line, text, step, plotW}));
  /* dibujos sobre los paneles (y la vista previa si estás dibujando en uno): cada uno con la escala y el recorte de su panel */
  if (dPanes.length) { const one = (q, fn) => { g.save(); g.beginPath(); g.rect(left, q.top0, plotW, q.H); g.clip(); try { fn(); } finally { g.restore(); } };
    if (!DOPT.hide) for (const d of getDrawings()) if (d.pane && !d.hide) inPaneCtx(d, q => one(q, () => drawShape(d, d.id === selectedId, drawCol, text)));
    if (paneDraw) withPane(drawPaneKey, q => one(q, drawPreview));
    if (GHOST.length) { const now = performance.now(); GHOST.forEach(s => { if (s.pane && dPaneOf(s.pane)) withPane(s.pane, q => one(q, () => drawGhost(s.pts, s.col, s.w, ghostAlpha(s, now)))); }); }
    if (brushPK && brushLive && brushLive.length > 1 && dPaneOf(brushPK) && drawTool === 'ghost') withPane(brushPK, q => one(q, () => drawGhost(brushLive, state.brush.c, state.brush.w + 1, 1)));
    else if (brushPK && brushLive && brushLive.length > 1 && dPaneOf(brushPK)) withPane(brushPK, q => one(q, () => drawBrush({type: 'brush', ...dBrushO(), pts: brushLive, col: state.brush.c, w: drawTool === 'highlighter' ? state.brush.w * 3 : state.brush.w, hl: drawTool === 'highlighter'}, false, drawCol))); } // trazo del pincel en curso sobre un panel
  if (pTop.length) { g.strokeStyle = line; g.lineWidth = .6; g.setLineDash([]); g.beginPath(); g.moveTo(left, plotTop); g.lineTo(w - right + 2, plotTop); g.stroke(); }
  if (vpOn) drawNovaVP(ind.vp, fg);
  if (state.indicators.nnLiq && ind.liq) drawNovaLiqTable(fg);
  if (nn && state.indicators.nnRules) drawNovaRules();
  if (nn && state.indicators.nnIa && nn.last) drawNovaScore(nn.last);
  // retícula (mantener pulsado)
  let shown = candles[hi - 1];
  syncCursorMode(CS.cursor);
  if (cross) {
    const fi = IDX(cross.x), i = clamp(Math.round(fi), 0, n - 1), c = candles[i]; shown = c;
    const free = fi > n - 1 + .5 || fi < -.5, cx = free ? clamp(cross.x, left, w - right) : X(i), cy = clamp(cross.y, plotTop, plotTop + plotH); // fuera de las velas (zona vacía a la derecha) la cruz sigue al puntero sin ajustarse a una vela
    g.strokeStyle = CS.cross || fg; g.globalAlpha = CS.crossA / 100; g.lineWidth = CS.crossW; g.setLineDash(CS.crossS === 'Sólida' ? [] : CS.crossS === 'Puntos' ? [1.5, 3] : [4, 4]);
    if (CS.cursor === 'Cruz' || !CS.cursor || drawTool) { g.beginPath(); g.moveTo(cx, top0); g.lineTo(cx, h - axisH); g.moveTo(left, cy); g.lineTo(w - right + 2, cy); g.stroke(); } // con Flecha o Estrella no hay líneas: solo las etiquetas de precio y hora
    g.setLineDash([]); g.globalAlpha = 1;
    g.fillStyle = CS.cross || fg; g.fillRect(w - right + 2, cy - 9, right - 3, 18); g.fillStyle = bg; g.fillText(fmt(PRICE(cy)), w - right + 5, cy + 3.5);
    const tl = CCTPrefs.full(free ? timeOfIdx(Math.round(fi)) : c.t, PR);
    const tw = g.measureText(tl).width + 12, tx = clamp(cx - tw / 2, left, w - right - tw);
    g.fillStyle = CS.cross || fg; g.fillRect(tx, h - axisH + 1, tw, 18); g.fillStyle = bg; g.fillText(tl, tx + 6, h - 8);
  }
  if (shown) {
    const chg = (shown.c - shown.o) / shown.o * 100;
    const sgAt = cross && nn && state.indicators.nnIa ? nn.bySignal[clamp(Math.round(IDX(cross.x)), 0, n - 1)] : null;
    { const oe = $('#ohlcText'), col = shown.c >= shown.o ? up : down; setTxt(oe, `O ${fmt(shown.o)}  H ${fmt(shown.h)}  L ${fmt(shown.l)}  C ${fmt(shown.c)}  ${pct(chg)}` + (sgAt ? `\n${NovaNexus.tooltip(sgAt)}` : '')); if (oe._c !== col) { oe._c = col; oe.style.color = col; } }
  }
  if (hist.busy && start < count * .6) { // aviso discreto mientras llegan (no tapa el gráfico)
    g.save(); g.font = '11px system-ui, sans-serif'; const tx = 'Cargando historial…', tw = g.measureText(tx).width, x0 = clamp(X(0) - tw - 16, left + 6, Math.max(left + 6, w - right - tw - 20)), y0 = plotTop + plotH / 2;
    g.globalAlpha = .55; g.fillStyle = text; g.fillText(tx, x0, y0); g.restore();
  }
}
/* ───────── Paneles inferiores: MACD · Estocástico · ATR · OBV ───────── */
const PANEL_DEF = { // paneles adicionales: etiqueta, series [valores, color], rango fijo, niveles de referencia y si es histograma
  adx: {label: () => `ADX ${sp('adx', 'len')}`, series: D => [[D.adx, sp('adx', 'cAdx')], [D.pdi, sp('adx', 'cP')], [D.mdi, sp('adx', 'cM')]], levels: () => [sp('adx', 'lvl')], range: [0, 100]},
  cci: {label: () => `CCI ${sp('cci', 'len')}`, series: D => [[D, sp('cci', 'color')]], levels: () => [-100, 0, 100]},
  willr: {label: () => `%R ${sp('willr', 'len')}`, series: D => [[D, sp('willr', 'color')]], levels: () => [-80, -20], range: [-100, 0]},
  mfi: {label: () => `MFI ${sp('mfi', 'len')}`, series: D => [[D, sp('mfi', 'color')]], levels: () => [20, 80], range: [0, 100]},
  roc: {label: () => `ROC ${sp('roc', 'len')}`, series: D => [[D, sp('roc', 'color')]], levels: () => [0]},
  stochrsi: {label: () => `Estoc. RSI ${sp('stochrsi', 'rl')} ${sp('stochrsi', 'sl')}`, series: D => [[D.k, sp('stochrsi', 'cK')], [D.d, sp('stochrsi', 'cD')]], levels: () => [20, 80], range: [0, 100]},
  ao: {label: () => 'AO', series: () => [], hist: true, levels: () => [0], hUp: () => sp('ao', 'hUp'), hDn: () => sp('ao', 'hDn')},
  cmf: {label: () => `CMF ${sp('cmf', 'len')}`, series: () => [], hist: true, levels: () => [0], hUp: () => sp('cmf', 'hUp'), hDn: () => sp('cmf', 'hDn')},
  oi: {label: () => `Interés abierto ${dvBig(dvLast(ind.oi))}`, series: D => [[D, sp('oi', 'color')]], levels: () => []},
  funding: {label: () => { const v = dvLast(ind.funding); return `Funding ${v == null ? '' : (v >= 0 ? '+' : '') + v.toFixed(4) + '%'}`; }, series: () => [], hist: true, levels: () => [0], hUp: () => sp('funding', 'hUp'), hDn: () => sp('funding', 'hDn')},
  lsr: {label: () => { const a = dvLast(ind.lsr && ind.lsr.acc), t = dvLast(ind.lsr && ind.lsr.top); return `Long/Short ${a == null ? '' : 'cuentas ' + a.toFixed(2)}${t == null ? '' : ' · top ' + t.toFixed(2)}`; }, series: D => [[D.acc, sp('lsr', 'cA')], [D.top, sp('lsr', 'cT')]], levels: () => [1]},
  taker: {label: () => { const v = dvLast(ind.taker); return `Delta agresivo ${v == null ? '' : (v >= 0 ? '+' : '−') + dvBig(Math.abs(v), true)}`; }, series: () => [], hist: true, levels: () => [0], hUp: () => sp('taker', 'hUp'), hDn: () => sp('taker', 'hDn')}
};
function drawSubPanel(key, top0, H, lo, hi, o) {
  const {left, w, right, line, text} = o, top = top0 + 4, height = H - 10, fmtV = v => v == null ? '—' : Math.abs(v) >= 1000 ? v.toLocaleString('en-US', {maximumFractionDigits: 0}) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(6);
  const D = ind[key]; if (!D) return; const PD = PANEL_DEF[key];
  const series = PD ? PD.series(D) : key === 'macd' ? [[D.line, sp('macd', 'cLine')], [D.signal, sp('macd', 'cSig')]] : key === 'stoch' ? [[D.k, sp('stoch', 'cK')], [D.d, sp('stoch', 'cD')]] : [[D, key === 'atr' ? sp('atr', 'color') : sp('obv', 'color')]];
  const hist = PD ? (PD.hist ? D : null) : key === 'macd' ? D.hist : null;
  let mn = Infinity, mx = -Infinity;
  const take = arr => { for (let i = lo; i < hi; i++) { const v = arr[i]; if (v != null) { if (v < mn) mn = v; if (v > mx) mx = v; } } };
  if (PD && PD.range) { mn = PD.range[0]; mx = PD.range[1]; } else if (key === 'stoch') { mn = 0; mx = 100; } else { series.forEach(([a]) => take(a)); if (hist) take(hist); }
  if (!Number.isFinite(mn) || !Number.isFinite(mx)) return;
  if (PD && PD.hist) { const m = Math.max(Math.abs(mn), Math.abs(mx)) || 1; mn = -m; mx = m; }
  if (key === 'macd') { const m = Math.max(Math.abs(mn), Math.abs(mx)) || 1; mn = -m; mx = m; } // el cero queda al centro
  if (mx === mn) { mx += 1; mn -= 1; }
  const pad = key === 'stoch' || (PD && PD.range) ? 0 : (mx - mn) * .08; mn -= pad; mx += pad;
  if (!paneMan[key]) [mn, mx] = smoothRange('p:' + key, mn, mx); // escala del panel suave al hacer zoom
  { const pm = paneMan[key]; if (pm) { mn = pm.min; mx = pm.max; } paneHit.push({key, top0, H, mn, mx}); dPanes.push({key, top0, H, top: top0 + 4, h: H - 10, mn, mx}); }
  const Yp = v => top + (mx - v) / (mx - mn) * height;
  g.save(); g.beginPath(); g.rect(left, top0, w - left, H); g.clip(); // incluye el eje derecho para que se vean los niveles y la escala
  g.strokeStyle = line; g.lineWidth = .6; g.setLineDash([]); g.beginPath(); g.moveTo(left, top0); g.lineTo(w - right + 2, top0); g.stroke();
  g.font = '10px system-ui';
  const last = a => { for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; };
  const label = PD ? PD.label() : {macd: `MACD ${sp('macd', 'fast')} ${sp('macd', 'slow')} ${sp('macd', 'sig')}`, stoch: `Estoc ${sp('stoch', 'k')} ${sp('stoch', 'ks')} ${sp('stoch', 'd')}`, atr: `ATR ${sp('atr', 'len')}`, obv: 'OBV'}[key];
  { const tx = label; g.fillStyle = text; legLabel(tx, left + 4, top + 16, {t: 'std', key}); }
  if (PD) {
    g.setLineDash([2, 3]); for (const r of PD.levels()) { const yy = Yp(r); if (yy < top - 2 || yy > top + height + 2) continue; g.strokeStyle = line; g.beginPath(); g.moveTo(left, yy); g.lineTo(w - right, yy); g.stroke(); g.fillStyle = text; g.fillText(String(r), w - right + 6, yy + 3); }
    g.setLineDash([]);
    if (PD.hist) { const y0 = Yp(0), bw = clamp(geo.step * .6, 1, 12); for (let i = lo; i < hi; i++) { const v = hist[i]; if (v == null) continue; const pv = i > 0 ? hist[i - 1] : null; g.globalAlpha = (v >= 0 ? (pv != null && v < pv) : (pv != null && v > pv)) ? .55 : .85; g.fillStyle = v >= 0 ? PD.hUp() : PD.hDn(); g.fillRect(X(i) - bw / 2, Math.min(y0, Yp(v)), bw, Math.max(1, Math.abs(Yp(v) - y0))); } g.globalAlpha = 1; }
    else { g.fillStyle = text; }
  } else if (key === 'stoch') {
    g.setLineDash([2, 3]);
    for (const r of [sp('stoch', 'lo'), sp('stoch', 'hi')]) { const yy = Yp(r); g.strokeStyle = line; g.beginPath(); g.moveTo(left, yy); g.lineTo(w - right, yy); g.stroke(); g.fillStyle = text; g.fillText(String(r), w - right + 6, yy + 3); }
    g.setLineDash([]);
  } else if (key === 'macd') {
    const y0 = Yp(0); g.setLineDash([2, 3]); g.strokeStyle = line; g.beginPath(); g.moveTo(left, y0); g.lineTo(w - right, y0); g.stroke(); g.setLineDash([]);
    const bw = clamp(geo.step * .6, 1, 12);
    for (let i = lo; i < hi; i++) { const v = hist[i]; if (v == null) continue; const pv = i > 0 ? hist[i - 1] : null; g.globalAlpha = (v >= 0 ? (pv != null && v < pv) : (pv != null && v > pv)) ? .55 : .85; g.fillStyle = v >= 0 ? sp('macd', 'hUp') : sp('macd', 'hDn'); g.fillRect(X(i) - bw / 2, Math.min(y0, Yp(v)), bw, Math.max(1, Math.abs(Yp(v) - y0))); }
    g.globalAlpha = 1;
  } else { g.fillStyle = text; g.fillText(fmtV(mx), w - right + 6, top + 9); g.fillText(fmtV(mn), w - right + 6, top + height); }
  g.lineWidth = sp(key, 'width') || 1.4;
  for (const [a, col] of series) {
    g.strokeStyle = col; g.beginPath(); let on = false;
    for (let i = lo; i < hi; i++) { const v = a[i]; if (v == null) { on = false; continue; } if (!on) { g.moveTo(X(i), Yp(v)); on = true; } else g.lineTo(X(i), Yp(v)); }
    g.stroke();
  }
  g.restore();
}
/* ───────── Nova Nexus: dibujo ───────── */
const NN_COL = {buy: '#11cf77', sell: '#d11645', range: '#9b59b6', sl: '#ff4444', tp1: '#11cf77', tp2: '#00aaff', tp3: '#ff9900'};
function drawNovaCloud(nn, lo, hi, css) {
  const light = document.body.classList.contains('light');
  const bullFill = light ? 'rgba(70,95,150,.16)' : 'rgba(140,155,185,.20)', bearFill = light ? 'rgba(110,110,125,.16)' : 'rgba(120,125,140,.20)';
  const edge = light ? 'rgba(30,40,60,.35)' : 'rgba(200,210,230,.30)';
  const cB = novaP('cloudBull'), cR = novaP('cloudBear'), cE = novaP('cloudEdge'), dB = novaDef('cloudBull'), dR = novaDef('cloudBear'), dE = novaDef('cloudEdge');
  // relleno por tramos del mismo color (alcista/bajista)
  let i = lo;
  while (i < hi) {
    if (!Number.isFinite(nn.emaTop[i])) { i++; continue; }
    const bull = nn.bull[i]; let j = i;
    while (j + 1 < hi && Number.isFinite(nn.emaTop[j + 1]) && nn.bull[j + 1] === bull) j++;
    const a = Math.max(lo, i - 1 >= lo && Number.isFinite(nn.emaTop[i - 1]) ? i - 1 : i);
    g.beginPath(); g.moveTo(X(a), Y(nn.emaTop[a]));
    for (let k = a + 1; k <= j; k++) g.lineTo(X(k), Y(nn.emaTop[k]));
    for (let k = j; k >= a; k--) g.lineTo(X(k), Y(nn.emaBot[k]));
    g.closePath(); g.fillStyle = bull ? (cB !== dB ? cB : bullFill) : (cR !== dR ? cR : bearFill); g.fill();
    i = j + 1;
  }
  g.strokeStyle = cE !== dE ? cE : edge; g.lineWidth = 1; g.setLineDash([]);
  for (const arr of [nn.emaTop, nn.emaBot]) {
    g.beginPath(); let on = false;
    for (let k = lo; k < hi; k++) { const v = arr[k]; if (!Number.isFinite(v)) { on = false; continue; } if (!on) { g.moveTo(X(k), Y(v)); on = true; } else g.lineTo(X(k), Y(v)); }
    g.stroke();
  }
}

/* ───────── Nova Nexus: Smooth Trail y Reversal Bands ───────── */
const TRAIL_COL = {bull: '#119c7e', bear: '#7c3cf3'}, REV_COL = {up: '#f23645', dn: '#089981'};
const hexArr = h => { const m = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(h || ''); return m ? [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), m[2] ? parseInt(m[2], 16) / 255 : 1] : [128, 128, 128, 1]; };
function syncNovaCols() { TRAIL_COL.bull = novaP('trailBull'); TRAIL_COL.bear = novaP('trailBear'); REV_COL.up = novaP('revUp'); REV_COL.dn = novaP('revDn'); SR_COL.sup = novaP('srSup'); SR_COL.res = novaP('srRes'); }
function vpPal(vp) { const o = {HVC: 'vpHvc', AVC: 'vpAvc', LVC: 'vpLvc', BLC: 'vpBlc', BRC: 'vpBrc'}, k = novaP('vpOp') / 100, m = new Map(), C = {}; for (const n in o) { const c = hexArr(novaP(o[n])); c[3] *= k; C[n] = c; m.set(vp.colors[n], c); } return {C, map: c => m.get(c) || c}; }
function fillBetween(top, bot, lo, hi, color, alpha) { // relleno entre dos series por tramos continuos
  g.fillStyle = color; g.globalAlpha = alpha;
  let i = lo;
  while (i < hi) {
    if (top[i] == null || bot[i] == null) { i++; continue; }
    let j = i; while (j + 1 < hi && top[j + 1] != null && bot[j + 1] != null) j++;
    g.beginPath(); g.moveTo(X(i), Y(top[i])); for (let k = i + 1; k <= j; k++) g.lineTo(X(k), Y(top[k])); for (let k = j; k >= i; k--) g.lineTo(X(k), Y(bot[k])); g.closePath(); g.fill();
    i = j + 1;
  }
  g.globalAlpha = 1;
}
/* Fibonacci automático · estilo «Lateral derecho»: lo dibuja el gráfico (el script solo da los ajustes). Líneas punteadas que salen del lado
   derecho y se detienen antes de la última vela; solo dice el nivel (sin precio) y resalta los niveles clave. Entradas del script por posición. */
const AFIB_DEF = ['150', 'Clásico', true, true, 'Un color por nivel', '#f5c568', 20, 28, false];
const AFIB_PAL = {0: '#9aa1ad', .236: '#f23645', .382: '#ff9800', .5: '#4caf50', .618: '#089981', .65: '#00bcd4', .786: '#2962ff', 1: '#9aa1ad', 1.272: '#7c4dff', 1.618: '#e040fb'};
function drawAutoFibSide() {
  const p = state.pine.find(x => x.sid === 'free:autofib' && x.on && !x.hide); if (!p || !planOk('proInd')) return;
  const inp = k => p.inputs && p.inputs[k] !== undefined ? p.inputs[k] : AFIB_DEF[k]; if (inp(1) !== 'Lateral derecho' || !candles.length) return;
  const n = candles.length, a = Math.max(0, n - Math.max(20, +inp(0) || 150)); let hi = -Infinity, lo = Infinity, hiI = a, loI = a;
  for (let i = a; i < n; i++) { if (candles[i].h > hi) { hi = candles[i].h; hiI = i; } if (candles[i].l < lo) { lo = candles[i].l; loI = i; } }
  if (!(hi > lo)) return; const up = loI < hiI, L = [0, .236, .382, .5, .618, .65, .786, 1].concat(inp(8) === true || inp(8) === 'true' ? [1.272, 1.618] : []);
  const xr = geo.left + geo.plotW - 4, lastX = X(n - 1) + geo.step / 2 + (+inp(7) || 0), pctW = Math.max(3, Math.min(70, +inp(6) || 20)), xl = Math.max(geo.left + 4, lastX, xr - geo.plotW * pctW / 100), x0 = xr - xl < 30 ? xr - 30 : xl; // ancho en % del gráfico (como el perfil de volumen), sin llegar a las velas
  const mono = inp(4) === 'Monocromático', mc = String(inp(5) || '#f5c568').slice(0, 7);
  g.save(); g.font = '10px system-ui'; g.textAlign = 'right';
  for (const f of L) {
    const pr = up ? hi - (hi - lo) * f : lo + (hi - lo) * f, y = Y(pr); if (!(y > geo.plotTop - 2 && y < geo.plotTop + geo.plotH + 2)) continue;
    const key = f === .5 || f === .618 || f === .65 || f === .786 || f === 1.618, c = mono ? mc : (key ? fibVivid(AFIB_PAL[f]) : AFIB_PAL[f]) || mc;
    g.setLineDash(key ? [5, 3] : [3, 4]); g.strokeStyle = c; g.globalAlpha = key ? 1 : .42; g.lineWidth = f === .618 ? 1.3 : 1; // líneas delgadas: los niveles clave solo con el color más vivo
    g.beginPath(); g.moveTo(x0, y); g.lineTo(xr, y); g.stroke();
    const t = String(f); g.font = key ? 'bold 11px system-ui' : '10px system-ui'; const tw = g.measureText(t).width;
    if (tw + 10 > xr - x0) { g.globalAlpha = 1; g.fillStyle = 'rgba(8,11,18,.78)'; roundRect(xr - tw - 7, y - 16, tw + 7, 14, 4); g.fill(); }
    g.fillStyle = c; g.globalAlpha = key ? 1 : .6; g.fillText(t, xr - 3, y - 5);
  }
  g.restore(); g.setLineDash([]); g.textAlign = 'left';
}
function drawNovaRev(r, lo, hi) { // bandas 6-7 (suave) y 7-8 (fuerte), como los fill del Pine
  const ro = novaP('revOp') / 100;
  fillBetween(r.up[0], r.up[1], lo, hi, REV_COL.up, Math.min(1, .2 * ro)); fillBetween(r.up[1], r.up[2], lo, hi, REV_COL.up, Math.min(1, .5 * ro));
  fillBetween(r.dn[2], r.dn[1], lo, hi, REV_COL.dn, Math.min(1, .5 * ro)); fillBetween(r.dn[1], r.dn[0], lo, hi, REV_COL.dn, Math.min(1, .2 * ro));
}
function drawNovaTrailFill(t, lo, hi) {
  let i = lo;
  while (i < hi) {
    if (t.trail[i] == null || t.basis[i] == null) { i++; continue; }
    const bull = t.trend[i] === 1; let j = i; while (j + 1 < hi && t.trail[j + 1] != null && t.basis[j + 1] != null && (t.trend[j + 1] === 1) === bull) j++;
    const a = i > lo && t.trail[i - 1] != null ? i - 1 : i; // une con la barra anterior para no dejar huecos
    g.fillStyle = bull ? TRAIL_COL.bull : TRAIL_COL.bear; g.globalAlpha = .1;
    g.beginPath(); g.moveTo(X(a), Y(t.trail[a])); for (let k = a + 1; k <= j; k++) g.lineTo(X(k), Y(t.trail[k])); for (let k = j; k >= a; k--) g.lineTo(X(k), Y(t.basis[k])); g.closePath(); g.fill();
    g.globalAlpha = 1; i = j + 1;
  }
}
function drawNovaTrailLine(t, lo, hi) { // cada tramo toma el color de la tendencia de su barra final
  g.lineWidth = 1.4; g.setLineDash([]);
  for (let i = Math.max(lo, 1); i < hi; i++) {
    if (t.trail[i] == null || t.trail[i - 1] == null) continue;
    g.strokeStyle = t.trend[i] === 1 ? TRAIL_COL.bull : TRAIL_COL.bear;
    g.beginPath(); g.moveTo(X(i - 1), Y(t.trail[i - 1])); g.lineTo(X(i), Y(t.trail[i])); g.stroke();
  }
}

/* ───────── Nova Nexus: Volume Profile ───────── */
const rgbaOf = (c, a = c[3]) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${+a.toFixed(3)})`;
function fmtVolPine(v) { // aproxima format.volume: 1.23K · 4.5M · 2B
  const a = Math.abs(v), sg = v < 0 ? '-' : '', t = x => String(+x.toFixed(2));
  return sg + (a >= 1e12 ? t(a / 1e12) + 'T' : a >= 1e9 ? t(a / 1e9) + 'B' : a >= 1e6 ? t(a / 1e6) + 'M' : a >= 1e3 ? t(a / 1e3) + 'K' : t(a));
}
/* ───────── Patrones ─────────
   Dibuja lo que detecta patterns.js: la línea que une los puntos con sus etiquetas (X-A-B-C-D, 1-2-3, 0-5, A-B-C), las diagonales y rellenos de los armónicos, la zona de reversión (PRZ)
   de la D que se está formando, la línea de cuello, las líneas de triángulos y cuñas, y el objetivo / stop. El panel de arriba a la derecha dice qué patrón es y en qué estado está. */
/* Figuras dinámicas (channels.js): cuáles mostrar según el ⚙ (por defecto todas) */
const DCHAN_TYPES = {chUp: 'fChUp', chDn: 'fChDn', range: 'fRange', triA: 'fTriA', triD: 'fTriD', triS: 'fTriS', penU: 'fPenU', penD: 'fPenD', flagU: 'fFlagU', flagD: 'fFlagD', wedU: 'fWedU', wedD: 'fWedD', exp: 'fExp'};
function dchanTypes() { const t = {}; for (const [k, p] of Object.entries(DCHAN_TYPES)) t[k] = sp('dchan', p) !== 'No'; return t; }
function drawChannels(list) { // líneas punteadas discretas de las figuras vigentes, con un relleno suave, el mástil de banderas/banderines y el nombre
  if (!list || !list.length) return;
  const P = k => sp('dchan', k), xl = geo.left, dash = DASHES[P('dash')] || [1.5, 3], mid = P('mid') === 'Sí', ext = P('ext'), fill = P('fill') !== 'No', lab = P('labels') !== 'No';
  g.save(); g.beginPath(); g.rect(xl, geo.plotTop, geo.plotW, geo.plotH); g.clip(); g.lineCap = 'round';
  for (const q of list) {
    const col = q.bias > 0 ? P('cUp') : q.bias < 0 ? P('cDn') : P('cFlat'), span = Math.max(1, q.i2 - q.i1);
    const iEnd = q.apex != null ? Math.min(q.i2 + ext, q.apex) : q.i2 + ext; // los triángulos y cuñas solo se extienden hasta su vértice
    const at = (a, i) => a.p1 + (a.p2 - a.p1) / span * (i - q.i1), x1 = X(q.i1), x2 = X(iEnd);
    const ln = (a, w, d, al) => { g.globalAlpha = al; g.strokeStyle = col; g.lineWidth = w; g.setLineDash(d); g.beginPath(); g.moveTo(x1, Y(a.p1)); g.lineTo(x2, Y(at(a, iEnd))); g.stroke(); };
    const w = P('width') * (1 - q.k * .15);
    if (fill) { g.globalAlpha = .07; g.fillStyle = col; g.beginPath(); g.moveTo(x1, Y(q.up.p1)); g.lineTo(x2, Y(at(q.up, iEnd))); g.lineTo(x2, Y(at(q.lo, iEnd))); g.lineTo(x1, Y(q.lo.p1)); g.closePath(); g.fill(); }
    ln(q.up, w, dash, 1); ln(q.lo, w, dash, 1); if (mid) ln(q.mid, Math.max(.8, w * .8), [1, 5], .6);
    if (q.pole) { g.globalAlpha = .75; g.strokeStyle = col; g.lineWidth = Math.max(1, w); g.setLineDash([]); g.beginPath(); g.moveTo(X(q.pole.i0), Y(q.pole.p0)); g.lineTo(X(q.pole.i1), Y(q.pole.p1)); g.stroke(); }
    if (lab && q.name) { // nombre de la figura, pequeño y discreto, encima (alcistas) o debajo (bajistas) de la figura
      const iL = Math.min(q.i2, iEnd), lx = Math.min(X(iL), xl + geo.plotW - 6), top = q.bias >= 0;
      g.setLineDash([]); g.globalAlpha = .95; g.font = '600 10px Inter,system-ui,sans-serif'; g.textAlign = 'right'; g.textBaseline = top ? 'bottom' : 'top';
      const ly = top ? Y(at(q.up, iL)) - 4 : Y(at(q.lo, iL)) + 4, tw = g.measureText(q.name).width;
      g.fillStyle = state.light ? 'rgba(255,255,255,.7)' : 'rgba(5,7,12,.55)'; g.fillRect(lx - tw - 4, top ? ly - 13 : ly - 1, tw + 8, 14);
      g.fillStyle = col.length === 9 ? col.slice(0, 7) : col; g.fillText(q.name, lx, ly);
    }
  }
  g.setLineDash([]); g.globalAlpha = 1; g.restore();
}
const PAT_STATE = {forming: 'en formación', confirmed: 'confirmado', complete: 'completo'};
/* Cada tipo de patrón con su propio tono de verde (alcista) o de rojo (bajista), a partir de los colores elegidos en sus ajustes,
   para distinguir de un vistazo cuál es cuál (armónico, 1-2-3, ABC, doble techo/suelo, HCH, triángulo/cuña/canal, Elliott). */
const PAT_TONES = {harm: [0, 0], p123: [-12, 15], abc: [12, -10], dbl: [-6, -19], hs: [16, 9], tri: [-16, -3], ell: [6, 25]};
function patTone(base, kind, k) {
  const m = /^#?([0-9a-f]{6})$/i.exec(base || ''); if (!m) return base; const v = parseInt(m[1], 16), r = (v >> 16 & 255) / 255, gg = (v >> 8 & 255) / 255, b = (v & 255) / 255;
  const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b); let h = 0, sat = 0, l = (mx + mn) / 2;
  if (mx !== mn) { const d = mx - mn; sat = l > .5 ? d / (2 - mx - mn) : d / (mx + mn); h = mx === r ? (gg - b) / d + (gg < b ? 6 : 0) : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4; h *= 60; }
  const [dh, dl] = PAT_TONES[kind] || [0, 0], extra = (k || 0) % 3 * 7; // si hay varios del mismo tipo, cada uno un poco distinto
  h = (h + dh + 360) % 360; l = Math.max(.3, Math.min(.78, l + (dl + extra) / 100)); sat = Math.max(.45, sat);
  const f = n => { const kk = (n + h / 30) % 12, a = sat * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(kk - 3, 9 - kk, 1)))).toString(16).padStart(2, '0'); };
  return '#' + f(0) + f(8) + f(4);
}
function drawPatterns(list) {
  if (!list.length) return;
  const P = k => sp('patterns', k), labelsOn = P('labels') === 'Sí', przOn = P('prz') === 'Sí', n = candles.length, xr = geo.left + geo.plotW, xl = geo.left;
  const clX = x => clamp(x, xl + 4, xr - 4), line = (x1, y1, x2, y2, col, w, dash) => { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]); };
  const tag = (txt, x, y, col, up) => { g.font = '10px system-ui'; const w = g.measureText(txt).width + 10, bx = clamp(x - w / 2, xl + 2, xr - w - 2), by = up ? y - 20 : y + 4; g.fillStyle = 'rgba(8,12,22,.82)'; roundRect(bx, by, w, 16, 5); g.fill(); g.strokeStyle = col; g.lineWidth = 1; g.stroke(); g.fillStyle = col; g.textAlign = 'left'; g.fillText(txt, bx + 5, by + 11.5); };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  const seen = {}, cache = new Map(), colOf = p => { const base = p.dir > 0 ? P('cBull') : p.dir < 0 ? P('cBear') : '#9aa7bd'; if (!p.dir) return base; if (cache.has(p)) return cache.get(p); const k = seen[p.kind + p.dir] = (seen[p.kind + p.dir] || 0) + 1, c = patTone(base, p.kind, k - 1); cache.set(p, c); return c; };
  for (const p of list) {
    const col = colOf(p), pts = p.pts.map(q => ({x: X(q.i), y: Y(q.p), q}));
    if (p.kind === 'harm' && pts.length >= 4) { // rellenos XAB y BCD (o ABC y BCD) y diagonales
      const tri = (a, b, c) => { g.fillStyle = col + '22'; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.lineTo(c.x, c.y); g.closePath(); g.fill(); };
      if (pts.length === 5) { tri(pts[0], pts[1], pts[2]); tri(pts[2], pts[3], pts[4]); line(pts[0].x, pts[0].y, pts[2].x, pts[2].y, col + '99', 1, [4, 3]); line(pts[1].x, pts[1].y, pts[3].x, pts[3].y, col + '99', 1, [4, 3]); line(pts[2].x, pts[2].y, pts[4].x, pts[4].y, col + '99', 1, [4, 3]); line(pts[0].x, pts[0].y, pts[4].x, pts[4].y, col + '99', 1, [2, 4]); }
      else if (pts.length === 4 && p.status !== 'forming' || (pts.length === 4 && p.name.startsWith('ABCD'))) { tri(pts[0], pts[1], pts[2]); tri(pts[1], pts[2], pts[3]); }
      else if (pts.length === 4) { tri(pts[0], pts[1], pts[2]); line(pts[0].x, pts[0].y, pts[2].x, pts[2].y, col + '99', 1, [4, 3]); line(pts[1].x, pts[1].y, pts[3].x, pts[3].y, col + '99', 1, [4, 3]); }
    }
    if (pts.length > 1) { g.strokeStyle = col; g.lineWidth = 2; g.setLineDash(p.status === 'forming' && p.kind !== 'harm' ? [] : []); g.beginPath(); pts.forEach((o, k) => k ? g.lineTo(o.x, o.y) : g.moveTo(o.x, o.y)); g.stroke(); }
    for (const l of p.lines || []) line(X(l.i1), Y(l.p1), X(l.i2), Y(l.p2), col, 1.6, []);
    if (p.neck) line(X(p.neck.i1), Y(p.neck.p1), X(p.neck.i2), Y(p.neck.p2), col, 1.4, [6, 4]);
    const lp = pts[pts.length - 1] || {x: X(n - 1), y: Y(p.lines && p.lines[0] ? p.lines[0].p2 : candles[n - 1].c), q: {hi: true}};
    if (przOn && p.prz) { // zona de reversión donde se espera la D
      const x0 = X(p.pts[p.pts.length - 1].i), x1 = Math.min(xr, Math.max(X(n - 1), x0) + Math.max(geo.step * 16, 70)), y0 = Y(p.prz.hi), y1 = Y(p.prz.lo);
      g.fillStyle = col + '30'; g.fillRect(x0, y0, x1 - x0, y1 - y0); g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([4, 3]); g.strokeRect(x0, y0, x1 - x0, y1 - y0); g.setLineDash([]);
      line(lp.x, lp.y, x0 + (x1 - x0) * .55, (y0 + y1) / 2, col, 1.2, [2, 4]); g.fillStyle = col; g.font = 'bold 10px system-ui'; g.textAlign = 'left'; g.fillText('PRZ · D', x0 + 4, y0 - 4);
    }
    if (przOn && Number.isFinite(p.target)) { const x0 = pts.length ? lp.x : xl, x1 = Math.min(xr, Math.max(X(n - 1), x0) + Math.max(geo.step * 14, 60)); line(x0, Y(p.target), x1, Y(p.target), col, 1, [5, 4]); g.fillStyle = col; g.font = '10px system-ui'; g.textAlign = 'right'; g.fillText((p.kind === 'ell' ? 'Onda 5 ≈ ' : 'Objetivo ') + fmt(p.target), clX(x1), Y(p.target) - 3); }
    if (przOn && Number.isFinite(p.stop)) { const x0 = pts.length ? pts[0].x : xl, x1 = Math.min(xr, Math.max(X(n - 1), lp.x) + Math.max(geo.step * 14, 60)); line(x0, Y(p.stop), x1, Y(p.stop), '#9aa7bd', 1, [2, 4]); g.fillStyle = '#9aa7bd'; g.font = '10px system-ui'; g.textAlign = 'right'; g.fillText('Stop ' + fmt(p.stop), clX(x1), Y(p.stop) - 3); }
    if (labelsOn) for (const o of pts) { if (!o.q.t) continue; g.fillStyle = col; g.beginPath(); g.arc(o.x, o.y, 3, 0, 7); g.fill(); g.font = 'bold 11px system-ui'; g.textAlign = 'center'; g.fillText(o.q.t, o.x, o.q.hi ? o.y - 8 : o.y + 17); }
    tag(`${p.name} · ${PAT_STATE[p.status]} ${Math.round(p.score)} %`, lp.x, lp.y, col, !!(lp.q && lp.q.hi));
  }
  if (P('panel') === 'Sí') { // panel: qué patrones hay ahora
    g.font = '11px system-ui'; const rows = list.map(p => ({col: colOf(p), txt: `${p.name} — ${PAT_STATE[p.status]}`})), w = Math.max(...rows.map(r => g.measureText(r.txt).width)) + 30, h = rows.length * 17 + 12, x = xr - w - 8, y = geo.plotTop + 8;
    g.fillStyle = 'rgba(8,12,22,.78)'; roundRect(x, y, w, h, 7); g.fill(); g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 1; g.stroke(); g.textAlign = 'left';
    rows.forEach((r, k) => { g.fillStyle = r.col; g.beginPath(); g.arc(x + 12, y + 14 + k * 17, 4, 0, 7); g.fill(); g.fillStyle = '#dfe7f5'; g.fillText(r.txt, x + 22, y + 18 + k * 17); });
  }
  g.restore(); g.textAlign = 'left';
}
/* ───────── VPVR · perfil de volumen de rango visible ─────────
   Histograma horizontal pegado al borde derecho (o izquierdo) del área de precios, detrás de las velas. Cada fila es un tramo de precio y su largo es el volumen negociado ahí
   por las velas visibles. Arriba/Abajo: comprador (cierre ≥ apertura) junto al borde y vendedor a continuación; Total: una sola barra; Delta: |compra − venta| con el color del lado ganador.
   Las filas dentro del área de valor se ven más intensas. Línea roja = POC; líneas punteadas = VAH / VAL. */
/* ───────── Heatmap de liquidaciones estimadas (estilo CoinGlass) ─────────
   Cada celda (vela × tramo de precio) se pinta según cuántas liquidaciones se estiman ahí; la escala va de morado oscuro (poco) a amarillo (mucho). Se dibuja detrás de las velas. */
const LIQ_RAMP = ['#2b0a5e', '#3a1590', '#3b2fb5', '#2a5fd1', '#1f94b8', '#26b97f', '#7ad24a', '#d6e035', '#ffe81a'];
function liqLv(v, m, gain) { return Math.min(LIQ_RAMP.length - 1, Math.floor(Math.pow(Math.min(1.3, v / m.ref * gain), .75) * (LIQ_RAMP.length - 1) * .85)); }
function drawLiqMap(m, lo, hi) {
  const P = k => sp('liqmap', k), gain = P('gain') / 100, a = P('alpha') / 100, n = Math.min(hi, m.n), top = geo.plotTop, bot = geo.plotTop + geo.plotH;
  const r0 = Math.max(0, Math.floor((geo.min - m.pMin) / m.step)), r1 = Math.min(m.rows - 1, Math.ceil((geo.max - m.pMin) / m.step));
  const rEdge = geo.left + geo.plotW + (geo.vpOn ? 0 : geo.gutter), live = n >= m.n && m.cur, xLive = X(m.n - .5); // zona a la derecha de la última vela: liquidaciones vivas AHORA
  g.save(); g.beginPath(); g.rect(geo.left, top, rEdge - geo.left, geo.plotH); g.clip(); g.globalAlpha = a;
  const x0 = i => Math.max(geo.left, X(i - .5));
  for (let r = r0; r <= r1; r++) {
    const d = m.data[r], yt = Math.max(top, Y(m.pMin + (r + 1) * m.step)), yb = Math.min(bot, Y(m.pMin + r * m.step)), hgt = yb - yt + .6; if (hgt <= 0) continue;
    let runLv = -1, runStart = 0;
    for (let i = Math.max(0, lo); i <= n; i++) {
      const lv = i < n ? liqLv(d[i], m, gain) : -1;
      if (lv !== runLv) { if (runLv > 0) { g.fillStyle = LIQ_RAMP[runLv]; const xs = x0(runStart); g.fillRect(xs, yt, X(i - .5) - xs + .5, hgt); } runLv = lv; runStart = i; }
    }
    if (live && xLive < rEdge) { const lv = liqLv(m.cur[r], m, gain); if (lv > 0) { g.fillStyle = LIQ_RAMP[lv]; g.fillRect(Math.max(geo.left, xLive), yt, rEdge - Math.max(geo.left, xLive), hgt); } }
  }
  g.restore();
  if (live && P('prof') !== 'No') { // perfil: cuánto se liquidaría en cada precio si el mercado llega ahí (rojo = largos, verde = cortos)
    let mx = 0; for (let r = r0; r <= r1; r++) mx = Math.max(mx, m.cur[r]); if (!(mx > 0)) return;
    const W = Math.min(64, (rEdge - geo.left) * .12), xr = geo.left + geo.plotW - 2;
    g.save(); g.beginPath(); g.rect(geo.left, top, geo.plotW, geo.plotH); g.clip();
    for (let r = r0; r <= r1; r++) {
      const v = m.cur[r]; if (!(v > mx * .02)) continue; const yt = Y(m.pMin + (r + 1) * m.step), yb = Y(m.pMin + r * m.step), h = Math.max(1, yb - yt - (yb - yt > 3 ? 1 : 0)), w = v / mx * W, fl = m.curL[r] / v;
      g.fillStyle = 'rgba(242,54,69,.55)'; g.fillRect(xr - w, yt, w * fl, h); g.fillStyle = 'rgba(8,153,129,.6)'; g.fillRect(xr - w + w * fl, yt, w * (1 - fl), h);
    }
    g.restore();
  }
}
/* Encima de las velas: las zonas más fuertes («imanes») y las liquidaciones reales que van pasando (Binance Futures, en vivo) */
function liqShort(v) { const a = Math.abs(v); return a >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (v / 1e3).toFixed(1) + 'K' : v.toFixed(0); }
function drawLiqOver(m, lo, hi) {
  const P = k => sp('liqmap', k), n = candles.length, last = candles[n - 1]; if (!last) return;
  const rEdge = geo.left + geo.plotW, top = geo.plotTop, bot = geo.plotTop + geo.plotH;
  g.save(); g.beginPath(); g.rect(geo.left, top, geo.plotW, geo.plotH); g.clip(); g.font = '600 10px system-ui'; g.textBaseline = 'middle';
  if (P('marks') !== 'No' && hi >= n && window.CCTIndicators && CCTIndicators.liqClusters) {
    const pad = (geo.max - geo.min) * .03, C = CCTIndicators.liqClusters(m, last.c, 2, geo.min + pad, geo.max - pad), xs = Math.max(geo.left, X(n - 1));
    for (const q of [...C.up, ...C.dn]) {
      const y = Y(q.p); if (y < top + 6 || y > bot - 6) continue; const col = q.side === 'long' ? '#ff6b81' : '#2ee6a8';
      g.strokeStyle = col; g.globalAlpha = .55; g.lineWidth = 1; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(xs, y); g.lineTo(rEdge, y); g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
      const txt = `Liq. ${q.side === 'long' ? 'largos' : 'cortos'} ${fmt(q.p)} · ${((q.p / last.c - 1) * 100).toFixed(1)}%`, tw = g.measureText(txt).width + 12, tx = Math.max(geo.left + 4, rEdge - tw - (P('prof') !== 'No' ? Math.min(70, geo.plotW * .12) + 6 : 6));
      g.fillStyle = 'rgba(9,12,20,.72)'; g.beginPath(); g.roundRect ? g.roundRect(tx, y - 8, tw, 16, 8) : g.rect(tx, y - 8, tw, 16); g.fill(); g.fillStyle = col; g.textAlign = 'left'; g.fillText(txt, tx + 6, y + .5);
    }
  }
  const ev = P('real') !== 'No' && window.CCTLiqLive ? CCTLiqLive.events(m.fs) : [];
  if (ev.length) { // burbujas: rojo = largos liquidados (venta forzada), verde = cortos liquidados
    const iv = IV_MS[state.interval] || 6e4, t0 = candles[Math.max(0, lo)].t, t1 = candles[Math.min(n, hi) - 1].t + iv;
    for (const e of ev) {
      if (e.t < t0 || e.t > t1) continue; let i = Math.min(n - 1, Math.max(0, Math.floor((e.t - candles[0].t) / iv))); while (i > 0 && candles[i].t > e.t) i--; while (i < n - 1 && candles[i + 1].t <= e.t) i++;
      const x = X(i - .5 + Math.min(1, (e.t - candles[i].t) / iv)), y = Y(e.p), r = Math.max(2.5, Math.min(18, Math.sqrt(e.usd) / 28)); if (y < top || y > bot) continue;
      g.globalAlpha = .78; g.fillStyle = e.long ? '#ff4d6d' : '#19d3a2'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      g.globalAlpha = .9; g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1; g.stroke(); g.globalAlpha = 1;
      if (r >= 10) { g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '700 9px system-ui'; g.fillText(liqShort(e.usd), x, y + .5); g.font = '600 10px system-ui'; }
    }
  }
  { // resumen chiquito abajo a la izquierda: de dónde sale el mapa y lo liquidado de verdad en la última hora
    const s1 = window.CCTLiqLive ? CCTLiqLive.sum(m.fs, 36e5) : null, parts = [m.src === 'oi' ? 'Mapa con interés abierto real' : 'Mapa estimado con volumen'];
    if (s1 && (s1.l || s1.s)) parts.push(`Liquidado 1 h: largos $${liqShort(s1.l)} · cortos $${liqShort(s1.s)}`);
    const txt = parts.join('  ·  '); g.textAlign = 'left'; const tw = g.measureText(txt).width + 14, y = bot - 14, x = Math.max(geo.left + 8, rEdge - tw - 8);
    g.fillStyle = 'rgba(9,12,20,.55)'; g.beginPath(); g.roundRect ? g.roundRect(x, y - 8, tw, 16, 8) : g.rect(x, y - 8, tw, 16); g.fill(); g.fillStyle = 'rgba(220,226,240,.78)'; g.fillText(txt, x + 7, y + .5);
  }
  g.restore();
}
function drawVPVR(vp) {
  const P = k => sp('vpvr', k), mode = P('mode'), toRight = P('place') === 'Derecha', maxW = Math.max(10, (geo.plotW + (geo.vpOn ? 0 : geo.gutter)) * P('wpct') / 100);
  const rEdge = geo.left + geo.plotW + (geo.vpOn ? 0 : geo.gutter), xE = toRight ? rEdge : geo.left, sc = mode === 'Delta' ? vp.maxDelta : vp.maxVol, cu = hexArr(P('cUp')), cd = hexArr(P('cDn'));
  const bar = (off, len, c, k, y, h) => { if (len < .3) return; g.fillStyle = rgbaOf(c, c[3] * k); g.fillRect(toRight ? xE - off - len : xE + off, y, len, h); };
  g.save(); g.setLineDash([]);
  if (sc > 0) for (const r of vp.rows) {
    const yT = Y(r.top), yB = Y(r.bot), h = yB - yT; if (yB < geo.plotTop || yT > geo.plotTop + geo.plotH) continue;
    const gap = h > 4 ? 1 : 0, y = yT + gap / 2, hh = Math.max(1, h - gap), k = r.inVA ? .68 : .34;
    if (mode === 'Arriba/Abajo') { const lu = r.up / sc * maxW, ld = r.dn / sc * maxW; bar(0, lu, cu, k, y, hh); bar(lu, ld, cd, k, y, hh); }
    else if (mode === 'Total') bar(0, r.vol / sc * maxW, cu, k, y, hh);
    else bar(0, Math.abs(r.delta) / sc * maxW, r.delta >= 0 ? cu : cd, k, y, hh);
  }
  const xa = geo.left, xb = rEdge, lab = (txt, y, col) => { g.font = '10px system-ui'; g.fillStyle = col; g.textAlign = toRight ? 'left' : 'right'; g.fillText(txt, toRight ? xa + 4 : xb - 4, y - 3); };
  const hl = (p, col, w, dash, txt) => { const y = Y(p); if (y < geo.plotTop - 1 || y > geo.plotTop + geo.plotH + 1) return; g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash); g.beginPath(); g.moveTo(xa, y); g.lineTo(xb, y); g.stroke(); lab(txt, y, col); };
  if (P('vaOn') === 'Sí') { const cv = P('cVa'); hl(vp.vah, cv, 1, [4, 3], 'VAH'); hl(vp.val, cv, 1, [4, 3], 'VAL'); }
  if (P('pocOn') === 'Sí') hl(vp.pocPrice, P('cPoc'), 1.5, [], 'POC');
  g.restore(); g.textAlign = 'left';
}
/* Niveles del dibujo seleccionado en la columna de precios (como TradingView): cada punto de la herramienta se marca
   con un recuadro de su color; Long/Short marca entrada, take profit y stop; también mientras se está dibujando. */
function drawLevels(d) {
  if (!d || d.hide) return [];
  const col = d.col || '', L = [], add = (p, c, k) => { if (Number.isFinite(+p) && +p > 0) L.push({p: +p, c: c || col, k}); };
  if (d.type === 'long' || d.type === 'short') { const q = posBox(d); const G = d.gc || '#089981', R = d.rc || '#f23645', lg = d.type === 'long'; add(q.target, lg ? G : R, 'tp'); add(q.entry, '#5d6b82', 'in'); add(q.stop, lg ? R : G, 'sl'); return L; }
  if (d.type === 'brush' && Array.isArray(d.pts) && d.pts.length) { let lo = Infinity, hi = -Infinity; for (const q of d.pts) { const v = Array.isArray(q) ? +q[1] : q && +q.p; if (Number.isFinite(v)) { if (v < lo) lo = v; if (v > hi) hi = v; } } add(hi, col); if (lo !== hi) add(lo, col); return L; }
  if (d.type === 'vertical' || d.type === 'emoji') return L;
  if (d.type === 'avwap') { const w = avwapOf(d); if (w) add(w.v[w.v.length - 1], col); return L; }
  if (d.type === 'rangevp') { const v = planOk('proInd') && d.b ? rangeVpOf(d) : null; if (v) { add(v.pocPrice, col); add(v.vah, col); add(v.val, col); } return L; }
  if (d.pts && Array.isArray(d.pts) && MULTI[d.type]) { for (const q of d.pts) if (q) add(q.p, col); return L; }
  for (const q of [d.a, d.b, d.c]) if (q) add(q.p, col);
  if (d.type === 'channel' && d.a && d.b && d.c) { try { const off = channelOff(d); add(d.a.p + off, col); add(d.b.p + off, col); } catch {} }
  return L;
}
function drawSelTags(fallCol) {
  if (DOPT.hide || drawPaneKey) return;
  const d = selectedId ? getDrawings().find(x => x.id === selectedId) : null; if (d && d.pane) return; // los niveles de un dibujo de panel no son precios: no van en la escala de precios
  let lv = drawLevels(d);
  if (!lv.length && (preview || pending)) { const dP = drawTool ? withLastStyle({id: '_', type: drawTool}) : {}; lv = preview ? drawLevels({...dP, ...preview, type: drawTool || 'trend'}) : drawLevels({type: 'label', a: pending, col: dP.col}); }
  if (!lv.length) return;
  const x = geo.w - geo.right + 2, wT = geo.right - 3, top = geo.plotTop, bot = geo.plotTop + geo.plotH, seen = new Set();
  const lum = c => { const m = /^#?([\da-f]{6})/i.exec(String(c)); if (!m) return 0; const n = parseInt(m[1], 16); return (.299 * (n >> 16) + .587 * (n >> 8 & 255) + .114 * (n & 255)) / 255; };
  g.save();
  if (lv.length > 1) { const ys = lv.map(q => Y(q.p)), y1 = Math.max(top, Math.min(...ys)), y2 = Math.min(bot, Math.max(...ys)); if (y2 > y1) { g.globalAlpha = .14; g.fillStyle = lv[0].c || fallCol; g.fillRect(x, y1, wT, y2 - y1); g.globalAlpha = 1; } } // franja entre el nivel más alto y el más bajo
  g.font = '11px system-ui'; g.textAlign = 'left';
  for (const q of lv) {
    const y = Math.round(Y(q.p)), key = fmt(q.p); if (y < top || y > bot || seen.has(key)) continue; seen.add(key);
    const c = q.c || fallCol; g.fillStyle = c; roundRect(x, y - 9, wT, 18, 3); g.fill();
    g.fillStyle = lum(c) > .62 ? '#10151f' : '#fff'; g.fillText(key, x + 3, y + 3.5);
  }
  g.restore();
}
function drawVPVRTags(vp) {
  const P = k => sp('vpvr', k), x = geo.w - geo.right + 2, wTag = geo.right - 3, tag = (p, col) => { const y = Y(p); if (y < geo.plotTop || y > geo.plotTop + geo.plotH) return; g.fillStyle = col; g.fillRect(x, y - 8, wTag, 16); g.fillStyle = '#fff'; g.font = '10px system-ui'; g.textAlign = 'left'; g.fillText(fmt(p), x + 3, y + 3.5); };
  g.save();
  if (P('vaOn') === 'Sí') { tag(vp.vah, P('cVa')); tag(vp.val, P('cVa')); }
  if (P('pocOn') === 'Sí') tag(vp.pocPrice, P('cPoc'));
  g.restore();
}
function drawNovaVPZone(vp) { // zona del POC (Last(Zone)): caja y línea punteada sobre las velas del perfil
  const C = vpPal(vp).C, x1 = X(vp.from), x2 = X(vp.to), yT = Y(vp.pocTop), yB = Y(vp.pocBot), yc = Y(vp.pocPrice);
  g.fillStyle = rgbaOf(C.HVC, .27); g.fillRect(x1, yT, x2 - x1, yB - yT);
  g.strokeStyle = rgbaOf(C.HVC); g.lineWidth = 1; g.setLineDash([]); g.strokeRect(x1, yT, x2 - x1, yB - yT);
  g.setLineDash([1, 3]); g.beginPath(); g.moveTo(x1, yc); g.lineTo(x2, yc); g.stroke(); g.setLineDash([]);
}
function drawNovaVP(vp, fg) {
  const pal = vpPal(vp); // columnas del perfil: sentimiento | precios | volumen, en el margen derecho (mismo orden que el Pine)
  const G = geo.gutter, x0 = geo.left + geo.plotW, small = geo.w < 480;
  const Wp = clamp(Math.round(G * .30), 38, 56), R = G - Wp - 8, Ws = Math.round(R * .42), Wv = R - Ws;
  const sb = x0 + 4 + Ws, pc = sb + 1, vb = pc + Wp; // base del sentimiento (crece a la izquierda), columna de precios, base del volumen (crece a la derecha)
  g.save(); g.beginPath(); g.rect(x0, geo.plotTop, G, geo.plotH); g.clip();
  g.font = `${small ? 8 : 9}px system-ui`; g.textBaseline = 'alphabetic';
  const fits = (txt, wMax) => g.measureText(txt).width + 6 <= wMax;
  const pctTxt = v => `(${+v.toFixed(2)}%)`;
  for (const r of vp.rows) {
    const yT = Y(r.bot + vp.step * .9), yB = Y(r.bot + vp.step * .1), h = yB - yT;
    if (yB < geo.plotTop || yT > geo.plotTop + geo.plotH) continue;
    const ty = yT + h / 2 + 3, tall = h >= 8;
    // columna de precios
    g.fillStyle = 'rgba(41,98,255,.063)'; g.fillRect(pc, yT, Wp, h); g.strokeStyle = 'rgba(41,98,255,.5)'; g.lineWidth = 1; g.strokeRect(pc, yT, Wp, h);
    if (tall) { g.fillStyle = fg; g.textAlign = 'center'; g.fillText(fmt(r.center), pc + Wp / 2, ty); }
    // volumen (hacia la derecha)
    const wv = r.lpm * Wv;
    if (wv >= .5) {
      g.fillStyle = rgbaOf(pal.map(r.vcol)); g.fillRect(vb, yT, wv, h); g.strokeStyle = rgbaOf(pal.map(r.vcol)); g.strokeRect(vb, yT, wv, h);
      if (tall) { const full = `${fmtVolPine(r.quote)} USDT ${pctTxt(r.pct)}`, txt = fits(full, wv) ? full : fits(pctTxt(r.pct), wv) ? pctTxt(r.pct) : ''; if (txt) { g.fillStyle = fg; g.textAlign = 'left'; g.fillText(txt, vb + 3, ty); } }
    }
    // sentimiento (hacia la izquierda)
    const ws = r.dpm * Ws;
    if (r.scol && ws >= .5) {
      g.fillStyle = rgbaOf(pal.map(r.scol)); g.fillRect(sb - ws, yT, ws, h); g.strokeStyle = rgbaOf(pal.map(r.scol)); g.strokeRect(sb - ws, yT, ws, h);
      if (tall) { const full = `${fmtVolPine(r.bbp)} ${pctTxt(r.bpct)}`, txt = fits(full, ws) ? full : fits(pctTxt(r.bpct), ws) ? pctTxt(r.bpct) : ''; if (txt) { g.fillStyle = fg; g.textAlign = 'right'; g.fillText(txt, sb - 3, ty); } }
    }
  }
  g.restore(); g.textAlign = 'left';
}

/* ───────── Nova Nexus: Liquidaciones ───────── */
const LIQ_RGB = {up: '34,171,148', dn: '247,82,95'}, LIQ_ALPHA = {5: .10, 10: .20, 25: .30, 50: .40, 100: .50}; // transparencias 90/80/70/60/50 del Pine
function drawNovaLiq(liq, lo, hi, fg) {
  // fondo tenue en las velas anteriores a la fecha de inicio (bgcolor del Pine con chart.fg_color al 95 % de transparencia)
  g.fillStyle = fg; g.globalAlpha = .05;
  for (let i = lo; i < hi; i++) if (candles[i].t <= liq.after) g.fillRect(X(i) - geo.step / 2, geo.plotTop, geo.step, geo.plotH);
  g.globalAlpha = 1; g.lineWidth = 3; g.setLineDash([]); g.lineCap = 'butt';
  for (const L of liq.levels) for (const l of L.lines) {
    if (l.x2 < lo - 1 || l.x1 > hi + 1) continue;
    const y = Y(l.y); if (y < geo.plotTop - 4 || y > geo.plotTop + geo.plotH + 4) continue;
    g.strokeStyle = `rgba(${LIQ_RGB[l.side]},${LIQ_ALPHA[L.lev]})`;
    g.beginPath(); g.moveTo(X(l.x1), y); g.lineTo(X(l.x2), y); g.stroke();
  }
}
function drawNovaLiqTable(fg) { // tabla "Active Liquidation Levels" (centro-derecha); los cinco apalancamientos van activos por defecto
  const rows = [5, 10, 25, 50, 100], small = geo.w < 480, lh = small ? 14 : 17, w = small ? 96 : 118, hdr = lh * 2 + 4, h = hdr + rows.length * lh + 6;
  const x = geo.left + geo.plotW - w - 4, y = geo.plotTop + (geo.plotH - h) / 2;
  g.save(); g.fillStyle = 'rgba(0,0,0,.35)'; roundRect(x, y, w, h, 4); g.fill();
  g.font = `${small ? 8 : 10}px system-ui`; g.textAlign = 'left'; g.fillStyle = fg; g.globalAlpha = .5;
  g.fillText('Active', x + 6, y + lh - 3); g.fillText('Liquidation Levels', x + 6, y + lh * 2 - 3); g.globalAlpha = 1;
  rows.forEach((r, k) => { const yy = y + hdr + (k + 1) * lh - 3; g.fillStyle = fg; g.fillText(r + 'X', x + 6, yy); g.fillStyle = '#00e676'; g.fillText('⬤', x + w - (small ? 20 : 24), yy); });
  g.restore();
}

/* ───────── Nova Nexus: Pivots ───────── */
const PIV_COL = {miss_pl: 'rgba(38,166,153,.46)', miss_ph: 'rgba(239,83,80,.47)', ghost_pl: 'rgba(38,166,153,.5)', ghost_ph: 'rgba(239,83,80,.5)', proj_h: 'rgba(239,83,80,.5)', proj_l: 'rgba(38,166,153,.5)'};
function drawNovaPivots(pv, lo, hi) {
  for (const l of pv.lines) {
    if (Math.max(l.x1, l.x2) < lo - 1 || Math.min(l.x1, l.x2) > hi + 1) continue;
    g.strokeStyle = PIV_COL[l.col]; g.lineWidth = l.width; g.setLineDash(l.dash ? [5, 4] : []);
    g.beginPath(); g.moveTo(X(l.x1), Y(l.y1)); g.lineTo(X(l.x2), Y(l.y2)); g.stroke();
  }
  g.setLineDash([]);
}

/* ───────── Nova Nexus: Soporte y Resistencia ───────── */
const SR_COL = {sup: '#ff5252', res: '#089981'};
function drawNovaSRBoxes(sr, lo, hi) {
  g.lineWidth = 1;
  for (const b of sr.boxes) {
    if (b.right < lo - 1 || b.left > hi + 1) continue;
    const x1 = X(b.left), x2 = X(b.right), yT = Y(b.top), yB = Y(b.bot), h = Math.max(1, yB - yT);
    g.fillStyle = SR_COL[b.kind]; g.globalAlpha = Math.min(1, .1 * novaP('srOp') / 100); g.fillRect(x1, yT, x2 - x1, h); g.globalAlpha = 1;
    g.strokeStyle = SR_COL[b.kind]; g.setLineDash([1, 3]); g.strokeRect(x1, yT, x2 - x1, h); g.setLineDash([]);
  }
}
function drawNovaSRLabels(sr, lo, hi) { // Break / Potential Retest / Retest, con el ancla como en los estilos de label del Pine
  g.font = '9px system-ui'; g.textAlign = 'left';
  for (const l of sr.labels) {
    if (l.i < lo || l.i >= hi) continue;
    const col = SR_COL[l.side], x = X(l.i), y = Y(l.price), w = g.measureText(l.text).width + 8, hh = 14;
    // Break: a la izquierda del punto (soporte abajo, resistencia arriba) · Retest: a la derecha (resistencia abajo, soporte arriba)
    const left = l.kind === 'brk', below = l.kind === 'brk' ? l.side === 'sup' : l.side === 'res';
    const bx = left ? x - w : x, by = below ? y : y - hh;
    g.fillStyle = col; g.globalAlpha = .5; roundRect(bx, by, w, hh, 3); g.fill(); g.globalAlpha = 1;
    g.fillStyle = col; g.fillText(l.text, bx + 4, by + 10);
  }
}

/* ───────── Nova Nexus: SMC (estructura + Order Blocks) ───────── */
const SMC_COL = {up: '#089981', dn: '#f23645'};
function tIdx(t) { // tiempo (ms) → índice fraccionario de vela (extrapola con el paso de la última vela)
  const n = candles.length; if (!n || !Number.isFinite(t)) return NaN;
  if (t >= candles[n - 1].t) { const st = n > 1 ? candles[n - 1].t - candles[n - 2].t : 1; return n - 1 + (t - candles[n - 1].t) / st; }
  let a = 0, b = n - 1; while (a < b) { const m = (a + b) >> 1; if (candles[m].t < t) a = m + 1; else b = m; }
  return a;
}
function drawNovaOB(sm) {
  const xr = geo.w - geo.right, light = document.body.classList.contains('light');
  g.font = '9px system-ui';
  for (const side of ['bull', 'bear']) {
    const col = SMC_COL[side === 'bull' ? 'up' : 'dn'], arr = sm.obs[side], mt = sm.metrics[side];
    arr.forEach((ob, k) => {
      const x1 = Math.max(geo.left, X(tIdx(ob.loc))), yT = Y(ob.top), yB = Y(ob.btm), h = yB - yT, mid = (yT + yB) / 2;
      if (x1 >= xr || !Number.isFinite(x1)) return;
      g.globalAlpha = .10; g.fillStyle = col; g.fillRect(x1, yT, xr - x1, h);
      g.globalAlpha = .5; // actividad: compras (arriba) y ventas (abajo) proporcionales a las barras acumuladas
      const xb = Math.min(xr, Math.max(x1, X(tIdx(ob.xlocbl)))), xs = Math.min(xr, Math.max(x1, X(Number.isFinite(ob.xlocbr) ? tIdx(ob.xlocbr) : tIdx(ob.loc))));
      g.fillStyle = SMC_COL.up; g.fillRect(x1, yT, xb - x1, h / 2);
      g.fillStyle = SMC_COL.dn; g.fillRect(x1, mid, xs - x1, h / 2);
      g.globalAlpha = 1; g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([]); g.strokeRect(x1, yT, xr - x1, h);
      g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x1, mid); g.lineTo(xr, mid); g.stroke(); g.setLineDash([]);
      const txt = mt[k] + '%'; g.fillStyle = light ? '#222' : '#e8edf5'; g.textAlign = 'right'; g.fillText(txt, xr - 4, Math.max(yT + 10, mid - 3)); g.textAlign = 'left';
    });
  }
  g.globalAlpha = 1;
}
function drawNovaStruct(sm) {
  const xr = geo.w - geo.right; g.font = 'bold 9px system-ui'; g.textAlign = 'center';
  for (const side of ['bull', 'bear']) for (const l of sm[side]) {
    if (!l || !Number.isFinite(l.x1)) continue;
    const i1 = tIdx(l.x1), i2 = tIdx(l.x2); if (i2 < geo.start - 1 || i1 > geo.end + 1 || i2 - i1 < 0.01) continue;
    const xa = X(i1), xb = X(i2), y = Y(l.y), col = SMC_COL[l.col];
    g.strokeStyle = col; g.lineWidth = 1; g.setLineDash(l.style === 'solid' ? [] : l.style === 'dotted' ? [1, 3] : [5, 4]);
    g.beginPath(); g.moveTo(Math.max(geo.left, xa), y); g.lineTo(Math.min(xr, xb), y); g.stroke(); g.setLineDash([]);
    if (l.style === 'dashed') continue; // los niveles aún no rotos no llevan etiqueta
    const xm = Math.min(xr - 14, Math.max(geo.left + 14, (xa + xb) / 2)), up = l.col === 'up';
    g.fillStyle = col; g.textBaseline = 'alphabetic'; g.fillText(l.txt, xm, up ? y - 3 : y + 10);
  }
  g.textAlign = 'left';
}
function roundRect(x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function drawNovaSignals(nn, lo, hi, n) {
  const I = state.indicators, small = geo.step < 5;
  if (I.nnIa) {
    g.font = `bold ${small ? 8 : 9}px system-ui`; g.textAlign = 'center';
    for (const sg of nn.signals) {
      if (sg.i < lo || sg.i >= hi) continue;
      const c = candles[sg.i], x = X(sg.i), buy = sg.side === 'buy';
      const col = sg.div ? NN_COL[sg.side] : sg.range ? NN_COL.range : NN_COL[sg.side];
      const tw = Math.max(18, g.measureText(sg.label).width + 10), th = 15, ar = 5;
      const gap = 12; let y = buy ? Y(c.l) + gap : Y(c.h) - gap - th; // etiqueta: debajo del mínimo (BUY) o encima del máximo (SELL), con aire respecto a la vela (antes 6 px, casi encima)
      g.fillStyle = col; roundRect(x - tw / 2, buy ? y + ar : y, tw, th, 4); g.fill();
      g.beginPath(); // flecha
      if (buy) { g.moveTo(x - 4, y + ar); g.lineTo(x + 4, y + ar); g.lineTo(x, y); } else { g.moveTo(x - 4, y + th); g.lineTo(x + 4, y + th); g.lineTo(x, y + th + ar); }
      g.fill();
      g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(sg.label, x, (buy ? y + ar : y) + th / 2 + .5); g.textBaseline = 'alphabetic';
    }
    g.textAlign = 'left';
  }
  const sg = nn.last;
  if (I.nnTp && sg) { // solo la última señal conserva sus niveles (igual que el script original)
    const x1 = X(sg.i), x2 = Math.min(X(sg.i + 40), geo.w - geo.right), lv = [['entry', sg.price, 'rgba(150,150,150,.6)', [4, 3], ''], ['sl', sg.sl, NN_COL.sl, [], 'SL'], ['tp1', sg.tp1, NN_COL.tp1, [4, 3], 'TP1'], ['tp2', sg.tp2, NN_COL.tp2, [4, 3], 'TP2'], ['tp3', sg.tp3, NN_COL.tp3, [4, 3], 'TP3']];
    g.font = 'bold 8px system-ui';
    for (const [, price, col, dash, name] of lv) {
      const y = Y(price); g.strokeStyle = col; g.lineWidth = 1; g.setLineDash(dash);
      g.beginPath(); g.moveTo(Math.max(geo.left, x1), y); g.lineTo(x2, y); g.stroke(); g.setLineDash([]);
      if (name) { const tw = 26, lx = x2 - tw - 2; g.fillStyle = col; roundRect(lx, y - 7, tw, 14, 3); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(name, lx + tw / 2, y + 3); g.textAlign = 'left'; }
    }
  }
}
function drawNovaRules() {
  const txt = (novaP('rulesText') || NovaNexus.defaults.rulesText).split('\n'), x2 = geo.left + geo.plotW - 4, small = geo.w < 480, y0 = geo.plotTop + (small ? 58 : 44);
  g.font = `${small ? 8 : 10}px system-ui`; const lh = small ? 11 : 14, wText = Math.max(...txt.map(t => g.measureText(t).width)) + 14, w = Math.max(wText, 70), x = x2 - w;
  g.save(); g.globalAlpha = .92;
  g.fillStyle = '#4361cf'; g.fillRect(x, y0, w, small ? 16 : 20);
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(x, y0 + (small ? 16 : 20), w, txt.length * lh + 8);
  g.globalAlpha = 1; g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `bold ${small ? 9 : 12}px system-ui`; g.fillText('REGLAS', x + w / 2, y0 + (small ? 12 : 14));
  g.textAlign = 'left'; g.font = `${small ? 8 : 10}px system-ui`;
  txt.forEach((t, i) => g.fillText(t, x + 6, y0 + (small ? 16 : 20) + 12 + i * lh));
  g.restore();
}
function drawNovaScore(sg) {
  const buy = sg.side === 'buy', col = NN_COL[buy ? 'buy' : 'sell'], txt = `${buy ? '▲ BUY' : '▼ SELL'}  ${sg.score} ${'★'.repeat(sg.score)}`;
  g.font = 'bold 10px system-ui'; const w = g.measureText(txt).width + 14, x = geo.left + geo.plotW - w - 4, y = geo.plotTop + geo.plotH - 20;
  g.fillStyle = 'rgba(0,0,0,.6)'; roundRect(x, y, w, 17, 4); g.fill(); g.fillStyle = col; g.textAlign = 'left'; g.fillText(txt, x + 7, y + 12);
}
/* Herramientas de la fase 2: rayo, vertical, canal, flecha, texto, medición, extensión Fib, marcador, Long/Short */
function arrowHead(from, to, size = 9) {
  const ang = Math.atan2(to.y - from.y, to.x - from.x);
  g.beginPath(); g.moveTo(to.x, to.y); g.lineTo(to.x - size * Math.cos(ang - .45), to.y - size * Math.sin(ang - .45)); g.lineTo(to.x - size * Math.cos(ang + .45), to.y - size * Math.sin(ang + .45)); g.closePath(); g.fill();
}
function tag(txt, x, y, fill, align = 'left', tc = '#fff', fs = 10) { // etiqueta con fondo
  g.font = `bold ${fs}px system-ui`; const w = g.measureText(txt).width + 10; let x0 = align === 'right' ? x - w : x;
  const rx = geo.left + geo.plotW; x0 = Math.max(geo.left, Math.min(x0, rx - w)); // dentro del área del gráfico
  g.fillStyle = fill; roundRect(x0, y - 9, w, 17, 3); g.fill(); g.fillStyle = tc; g.textAlign = 'left'; g.fillText(txt, x0 + 5, y + 3.5);
}
function dStat(d, a, b) { // «mostrar precio, % y velas» de las líneas
  if (!dOpt(d, 'st') || !d.b) return; const dp = d.b.p - d.a.p, bars = Math.round(idxOfTime(d.b.t) - idxOfTime(d.a.t));
  tag(`${dp >= 0 ? '+' : ''}${fmt(dp)} (${pct(dp / d.a.p * 100)}) · ${Math.abs(bars)} velas`, b.x + 8, b.y + (b.y < a.y ? -14 : 14), '#5b6b83');
}
/* Niveles de Fibonacci que más importan en el trading (0.5, 0.618, 0.65, 0.786 y 1.618): conservan su color, pero solo su LÍNEA
   se ve más viva y un poco más gruesa. Los demás niveles y todos los fondos quedan igual, tenues. */
const FIB_KEY = lv => { const k = Math.round(lv * 1000) / 1000; return k === .618 ? {w: 2, n: 'proporción áurea'} : k === 1.618 ? {w: 1.8, n: 'extensión áurea'} : k === .5 ? {w: 1.6, n: 'medio'} : k === .786 ? {w: 1.6, n: 'retroceso profundo'} : k === .65 ? {w: 1.4, n: 'zona dorada'} : null; };
const fibVivid = c => { const m = /^#([0-9a-f]{6})/i.exec(c || ''); if (!m) return c; const v = parseInt(m[1], 16), ch = [v >> 16 & 255, v >> 8 & 255, v & 255], mx = Math.max(...ch), mn = Math.min(...ch), avg = (mx + mn) / 2; return '#' + ch.map(x => Math.round(Math.max(0, Math.min(255, avg + (x - avg) * 1.35 + 10))).toString(16).padStart(2, '0')).join(''); }; // un poco más saturado y brillante
function dFibRows(d, L, priceOf, x1, x2, rightX, col, dim) { // niveles horizontales (retroceso y extensión): línea, etiqueta y fondo entre niveles
  const sl = dOpt(d, 'sl'), sv = dOpt(d, 'sv'), right = dOpt(d, 'lp') === 'r', fl = dOpt(d, 'fl'), fo = dOpt(d, 'fo') / 100, fc = dOpt(d, 'fc'); g.font = '10px system-ui'; g.lineWidth = 1;
  L.forEach((lv, k) => {
    const pr = priceOf(lv), yy = Y(pr), key = FIB_KEY(lv), c0 = dLvCol(d, lv, col), c = key ? fibVivid(c0) : c0;
    g.strokeStyle = c; g.fillStyle = c; g.globalAlpha = key ? 1 : Math.min(dim, .55); g.lineWidth = key ? key.w : 1; // los demás niveles: bajitos; los clave: vivos
    g.beginPath(); g.moveTo(x1, yy); g.lineTo(x2, yy); g.stroke(); g.lineWidth = 1;
    const tx = [sl ? String(lv) : '', sv ? `(${fmt(pr)})` : ''].filter(Boolean).join(' ');
    if (tx) { g.textAlign = right ? 'right' : 'left'; g.fillText(tx, right ? x2 - 4 : Math.min(x1 + 4, rightX - 90), yy - 3); g.textAlign = 'left'; } g.globalAlpha = 1;
    if (fl && k < L.length - 1) { const y2 = Y(priceOf(L[k + 1])); g.globalAlpha = fo; g.fillStyle = fc || dLvCol(d, L[k + 1], col); g.fillRect(x1, Math.min(yy, y2), x2 - x1, Math.abs(y2 - yy)); g.globalAlpha = 1; }
  });
  g.strokeStyle = col; g.fillStyle = col;
}
const dFont = (d, px0) => `${dOpt(d, 'it') ? 'italic ' : ''}${dOpt(d, 'bo') ? 'bold ' : ''}${px0}px system-ui`;
function drawShapeExtra(d, a, b, rightX, col) {
  const t = d.type; g.setLineDash([]); g.globalAlpha = 1; g.textAlign = 'left';
  if (t === 'vertical') { g.beginPath(); g.moveTo(a.x, geo.plotTop); g.lineTo(a.x, geo.h - geo.axisH); g.stroke(); if (dOpt(d, 'dl')) tag(dDateTag(d.a.t), a.x + 6, geo.h - geo.axisH - 12, col, 'left', readableOn(col)); }
  else if (t === 'ray') { const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x + dx / L * 5000, a.y + dy / L * 5000); g.stroke(); dStat(d, a, b); }
  else if (t === 'arrow') { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.fillStyle = col; const hs = dOpt(d, 'hs') || 11; arrowHead(a, b, hs); if (dOpt(d, 'a2')) arrowHead(b, a, hs); }
  else if (t === 'text') {
    const fs = d.ts || 12, txt = d.text || ''; g.font = dFont(d, fs);
    if (dOpt(d, 'bg') || dOpt(d, 'br')) { const w = g.measureText(txt).width + 12, h = fs + 10, bx = a.x - 6, by = a.y - fs - 3; if (dOpt(d, 'bg')) { g.fillStyle = dOpt(d, 'bc'); roundRect(bx, by, w, h, 4); g.fill(); } if (dOpt(d, 'br')) { g.lineWidth = 1; roundRect(bx, by, w, h, 4); g.stroke(); } }
    g.fillStyle = col; g.fillText(txt, a.x, a.y);
  }
  else if (t === 'marker') {
    const hi = markerKind(d) === 'high'; g.font = 'bold 11px system-ui'; g.fillStyle = col; g.textAlign = 'center';
    g.fillText(hi ? '▼' : '▲', a.x, hi ? a.y - 3 : a.y + 12); g.font = 'bold 10px system-ui'; if (dOpt(d, 'vp')) g.fillText(fmt(d.a.p), a.x, hi ? a.y - 15 : a.y + 24); g.textAlign = 'left';
  }
  else if (t === 'channel') {
    const [p1, q1] = dExt(d, a, b); g.beginPath(); g.moveTo(p1.x, p1.y); g.lineTo(q1.x, q1.y); g.stroke();
    if (!d.c) return;
    const off = channelOff(d), [p2, q2] = dExt(d, px({t: d.a.t, p: d.a.p + off}), px({t: d.b.t, p: d.b.p + off}));
    g.beginPath(); g.moveTo(p2.x, p2.y); g.lineTo(q2.x, q2.y); g.stroke();
    if (dOpt(d, 'ml')) { g.setLineDash([5, 4]); g.beginPath(); g.moveTo((p1.x + p2.x) / 2, (p1.y + p2.y) / 2); g.lineTo((q1.x + q2.x) / 2, (q1.y + q2.y) / 2); g.stroke(); g.setLineDash([]); }
    if (dOpt(d, 'fl')) { g.globalAlpha = dOpt(d, 'fo') / 100; g.fillStyle = dOpt(d, 'fc') || col; g.beginPath(); g.moveTo(p1.x, p1.y); g.lineTo(q1.x, q1.y); g.lineTo(q2.x, q2.y); g.lineTo(p2.x, p2.y); g.closePath(); g.fill(); g.globalAlpha = 1; g.fillStyle = col; }
  }
  else if (t === 'measure') { // Medir: caja con flechas de precio y tiempo + tarjeta de cristal (precio, %, velas, tiempo, volumen) que aparece con animación
    const dp = d.b.p - d.a.p, up = dp >= 0, mc = up ? dOpt(d, 'uc') : dOpt(d, 'dc'), i1 = idxOfTime(d.a.t), i2 = idxOfTime(d.b.t), bars = Math.round(i2 - i1);
    const x1 = Math.min(a.x, b.x), y1 = Math.min(a.y, b.y), w = Math.abs(b.x - a.x), h = Math.abs(b.y - a.y), cx = x1 + w / 2, cy = y1 + h / 2;
    const now = performance.now(); let t0 = d.id === '_' ? 0 : MEAS_T0.get(d.id); if (t0 === undefined) { t0 = now; MEAS_T0.set(d.id, now); }
    const k = t0 ? Math.min(1, (now - t0) / 420) : 1, e = 1 - Math.pow(1 - k, 3); if (k < 1) requestAnimationFrame(scheduleRender);
    g.save();
    if (dOpt(d, 'fl')) { const fo = dOpt(d, 'fo') / 100, gr = g.createLinearGradient(0, up ? y1 : y1 + h, 0, up ? y1 + h : y1); gr.addColorStop(0, mc); gr.addColorStop(1, 'transparent');
      g.globalAlpha = Math.min(.5, fo * 1.6) * e; g.fillStyle = gr; g.fillRect(x1, y1, w, h); g.globalAlpha = fo * .55 * e; g.fillStyle = mc; g.fillRect(x1, y1, w, h); }
    g.globalAlpha = .55; g.strokeStyle = mc; g.lineWidth = 1; g.setLineDash([3, 4]); g.strokeRect(x1 + .5, y1 + .5, w, h); g.setLineDash([]);
    g.globalAlpha = 1; g.lineWidth = 1.6; g.strokeStyle = mc; g.fillStyle = mc;
    if (h > 6) { g.beginPath(); g.moveTo(cx, a.y); g.lineTo(cx, b.y); g.stroke(); arrowHead({x: cx, y: a.y}, {x: cx, y: b.y}, 7); }
    if (w > 6) { g.beginPath(); g.moveTo(a.x, cy); g.lineTo(b.x, cy); g.stroke(); arrowHead({x: a.x, y: cy}, {x: b.x, y: cy}, 7); }
    [a, b].forEach(p => { g.beginPath(); g.arc(p.x, p.y, 3, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = mc; g.stroke(); });
    let vol = 0; { const lo = Math.max(0, Math.floor(Math.min(i1, i2))), hi = Math.min(candles.length - 1, Math.ceil(Math.max(i1, i2))); for (let i = lo; i <= hi; i++) vol += (candles[i] && candles[i].v) || 0; }
    const main = dOpt(d, 'vp') ? `${dp >= 0 ? '+' : '−'}${fmt(Math.abs(dp))}` : '', pc = dOpt(d, 'vp') ? pct(dp / d.a.p * 100) : '';
    const rows = dOpt(d, 'vb') ? [[`${Math.abs(bars)} ${Math.abs(bars) === 1 ? 'vela' : 'velas'}`, fmtDur(d.b.t - d.a.t)], ...(vol > 0 ? [['Volumen', fmtVolPine(vol)]] : [])] : [];
    if (main || rows.length) {
      const fBig = '600 13px system-ui', fPc = '700 11px system-ui', fSm = '500 10.5px system-ui', pad = 10;
      g.font = fBig; const mw = main ? g.measureText(main).width : 0; g.font = fPc; const pw = pc ? g.measureText(pc).width + 14 : 0; g.font = fSm;
      const rw = rows.length ? Math.max(...rows.map(r => g.measureText(r[0]).width + g.measureText(r[1]).width + 18)) : 0;
      const tw = Math.max(mw + (pw ? pw + 8 : 0), rw) + pad * 2, th = (main ? 24 : 6) + rows.length * 16 + 6;
      const tx = clamp(cx - tw / 2, geo.left + 2, rightX - tw - 2), ty0 = up ? y1 - th - 10 : y1 + h + 10, ty = clamp(ty0, geo.plotTop + 2, geo.plotTop + geo.plotH - th - 2);
      const sc = .9 + .1 * e; g.translate(tx + tw / 2, ty + th / 2); g.scale(sc, sc); g.translate(-(tx + tw / 2), -(ty + th / 2)); g.globalAlpha = e;
      g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 18; g.shadowOffsetY = 6; g.fillStyle = 'rgba(12,16,26,.78)'; roundRect(tx, ty, tw, th, 11); g.fill(); g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
      const sh = g.createLinearGradient(0, ty, 0, ty + th); sh.addColorStop(0, 'rgba(255,255,255,.07)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = sh; roundRect(tx, ty, tw, th, 11); g.fill();
      g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.12)'; roundRect(tx + .5, ty + .5, tw - 1, th - 1, 11); g.stroke();
      g.fillStyle = mc; roundRect(tx + 4, ty + 7, 2.5, th - 14, 1.5); g.fill(); // acento de color (sube / baja)
      let yy = ty + 6; g.textBaseline = 'middle'; g.textAlign = 'left';
      if (main) { g.font = fBig; g.fillStyle = '#f4f7fb'; g.fillText(main, tx + pad + 2, yy + 9);
        if (pc) { g.font = fPc; const px0 = tx + pad + 2 + mw + 8; g.globalAlpha = e * .22; g.fillStyle = mc; roundRect(px0, yy + 1, pw, 16, 8); g.fill(); g.globalAlpha = e; g.fillStyle = mc; g.fillText(pc, px0 + 7, yy + 9.5); }
        yy += 22; }
      g.font = fSm; rows.forEach(r => { g.fillStyle = 'rgba(214,222,235,.62)'; g.fillText(r[0], tx + pad + 2, yy + 8); g.fillStyle = '#e8edf5'; g.textAlign = 'right'; g.fillText(r[1], tx + tw - pad, yy + 8); g.textAlign = 'left'; yy += 16; });
      g.textBaseline = 'alphabetic';
    }
    g.restore();
  }
  else if (t === 'fibext') {
    const tl = dOpt(d, 'tl'); g.setLineDash([4, 4]); g.lineWidth = 1;
    if (tl || !d.c) { g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); }
    if (!d.c) { g.setLineDash([]); return; }
    const c = px(d.c); if (tl) { g.beginPath(); g.moveTo(b.x, b.y); g.lineTo(c.x, c.y); g.stroke(); } g.setLineDash([]);
    const sp = dFibSpan(d, a, c); dFibRows(d, dLv(d), lv => d.c.p + (d.b.p - d.a.p) * lv, sp.x1, sp.x2, rightX, col, .8);
  }
  else if (t === 'long' || t === 'short') {
    const q = posBox(d), lg = t === 'long', gc = d.gc || '#089981', rc = d.rc || '#f23645', w = q.x2 - q.x1, lw = d.lw || 1.2, ds = d.ds === 'dash' ? [7, 5] : d.ds === 'dot' ? [1.5, 4] : [];
    g.globalAlpha = dOpt(d, 'zo') / 100; g.fillStyle = gc; g.fillRect(q.x1, Math.min(q.yE, q.yT), w, Math.abs(q.yT - q.yE));
    if (!q.locked) { g.fillStyle = rc; g.fillRect(q.x1, Math.min(q.yE, q.yS), w, Math.abs(q.yS - q.yE)); } g.globalAlpha = 1;
    g.lineWidth = lw; g.setLineDash(ds); if (dOpt(d, 'bd')) { g.strokeStyle = gc; g.strokeRect(q.x1, Math.min(q.yE, q.yT), w, Math.abs(q.yT - q.yE));
      if (!q.locked) { g.strokeStyle = rc; g.strokeRect(q.x1, Math.min(q.yE, q.yS), w, Math.abs(q.yS - q.yE)); } }
    if (q.locked) { g.save(); g.strokeStyle = rc; g.lineWidth = 1.4; g.setLineDash([5, 4]); g.beginPath(); g.moveTo(q.x1, q.yS); g.lineTo(q.x2, q.yS); g.stroke(); g.restore(); } // stop asegurado dentro de la zona de ganancia
    g.strokeStyle = dOpt(d, 'ec'); g.beginPath(); g.moveTo(q.x1, q.yE); g.lineTo(q.x2, q.yE); g.stroke(); g.setLineDash([]);
    const pc = v => dOpt(d, 'pc') ? ` (${pct((v - q.entry) / q.entry * 100)})` : '', tc = d.tc || '#fff', fs = d.ts ? Math.max(9, d.ts - 3) : 10;
    if (!d.nt) tag(d.label ? d.label : `${lg ? 'Long' : 'Short'} · R:R ${(Math.abs(q.target - q.entry) / (Math.abs(q.entry - q.s0) || 1)).toFixed(2)}`, q.x1, q.yE, '#5b6b83', 'left', tc, fs);
    if (!d.no) tag(`Objetivo ${fmt(q.target)}${pc(q.target)}`, q.x1, q.yT + (q.yT < q.yE ? -11 : 11), gc, 'left', tc, fs);
    if (!d.ns) tag(`${q.locked ? 'Stop asegurado' : 'Stop'} ${fmt(q.stop)}${pc(q.stop)}`, q.x1, q.yS + (q.locked ? 11 * (q.yT < q.yE ? 1 : -1) : (q.yS < q.yE ? -11 : 11)), rc, 'left', tc, fs);
    if (d.sm && d.sm.on) { const m = d.sm, R0 = Math.abs(q.entry - (m.s0 || q.stop)) || 1, last = candles.length ? candles[candles.length - 1].c : q.entry, cur = (last - q.entry) * (lg ? 1 : -1) / R0, lock = (q.stop - q.entry) * (lg ? 1 : -1) / R0;
      const txt = m.phase === 'wait' ? 'Inteligente · esperando la entrada' : m.phase === 'out' ? (m.res === 'tp' ? 'Inteligente · objetivo alcanzado' : m.res === 'sl' ? 'Inteligente · salió en el stop (1R)' : m.res === 'be' ? 'Inteligente · salió en la entrada' : `Inteligente · cerró asegurando ${lock.toFixed(1)}R`)
        : `Inteligente · ${cur >= 0 ? '+' : ''}${cur.toFixed(2)}R${lock >= -.01 ? (lock > .2 ? ` · aseguras ${lock.toFixed(1)}R` : ' · stop en la entrada') : ''}`;
      tag(txt, q.x2 + 6, q.yE, m.phase === 'out' ? (m.res === 'tp' || m.res === 'trail' ? gc : m.res === 'sl' ? rc : '#5b6b83') : 'rgba(84,143,255,.85)', 'left', '#fff', Math.max(9, fs - 1)); }
    const RK = state.risk || {}, cap = riskCap(); // tamaño de posición según tu riesgo (calculadora)
    if (RK.show !== false && cap > 0 && window.CCTRisk && !d.nr) { const r = CCTRisk.calc({capital: cap, riskPct: RK.pct, entry: q.entry, stop: q.stop, target: q.target, leverage: d.lv || RK.lev, feePct: RK.fee});
      if (r.ok) tag(`Tamaño ${fmtQty(r.qty)} (${usd(r.notional)}) · x${r.lev} · arriesgas ${usd(r.loss)}${r.warn.length && /liquidar/.test(r.warn[0]) ? ' · ⚠ liquidación antes del stop' : ''}`, q.x1, q.yE + (q.yS > q.yE ? 13 : -13), '#2a3446', 'left', tc, Math.max(9, fs - 1)); }
  }
}
function drawShapeNew(d, a, b, rightX, col, selected) {
  const t = d.type; g.setLineDash([]); g.globalAlpha = 1; g.textAlign = 'left';
  const lw = selected ? 2.2 : 1.5; g.lineWidth = lw; g.strokeStyle = col; g.fillStyle = col;
  const poly = (P, close) => { g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); if (close) g.closePath(); };
  const seg = (p, q) => { g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); };
  const F = CCTDrawCfg.has(d, 'fl') ? (dOpt(d, 'fl') ? {a: dOpt(d, 'fo') / 100, c: dOpt(d, 'fc')} : null) : undefined; // fondo configurable de esta herramienta (undefined = no aplica)
  const fillA = (al, fn) => { if (F === null) return; const pf = g.fillStyle; g.globalAlpha = F ? F.a : al; if (F && F.c) g.fillStyle = F.c; fn(); g.globalAlpha = 1; g.fillStyle = pf; };
  const bd = () => { if (dOpt(d, 'bd') !== false) g.stroke(); };
  const dash = fn => { g.setLineDash([5, 4]); g.lineWidth = 1; fn(); g.setLineDash([]); g.lineWidth = lw; };
  const lab = (txt, x, y) => { g.font = 'bold 11px system-ui'; g.fillStyle = col; g.textAlign = 'center'; g.fillText(txt, x, y); g.textAlign = 'left'; };
  const M = MULTI[t];
  if (M) {
    const P = ptsPx(d); if (!P.length) return;
    const fillIdx = idx => { if (idx.every(i => P[i])) { poly(idx.map(i => P[i]), true); fillA(.12, () => g.fill()); } };
    const dseg = (i, j) => { if (P[i] && P[j]) dash(() => seg(P[i], P[j])); };
    if (t === 'xabcd') { fillIdx([0, 1, 2]); fillIdx([2, 3, 4]); }
    if (t === 'trianglep') { fillIdx([0, 2, 3, 1]); if (P[2]) seg(P[0], P[2]); if (P[3]) seg(P[1], P[3]); dseg(0, 1); dseg(1, 2); dseg(2, 3); }
    else { poly(P); g.stroke(); }
    if (t === 'path') { if (dOpt(d, 'ar') && P.length > 1) arrowHead(P[P.length - 2], P[P.length - 1], 11); return; }
    if (t === 'doublep' && P[2] && dOpt(d, 'nk')) { const x2 = P[4] ? Math.max(P[4].x, P[2].x) : P[P.length - 1].x; dash(() => seg({x: P[0].x, y: P[2].y}, {x: x2, y: P[2].y})); }
    if (t === 'xabcd') { dseg(0, 2); dseg(1, 3); dseg(2, 4); dseg(0, 4); }
    if (t === 'abcd' && dOpt(d, 'gl')) { dseg(0, 2); dseg(1, 3); }
    if (t === 'hs' && P[4] && dOpt(d, 'nk')) dash(() => seg(P[2], farPt(P[2], P[4])));
    g.fillStyle = col; P.forEach(p => { g.beginPath(); g.arc(p.x, p.y, 2.6, 0, 7); g.fill(); });
    if (dOpt(d, 'lb') !== false) (M.labels || []).forEach((tx, i) => { const p = P[i]; if (!p || !tx) return; const up = (!P[i - 1] || P[i - 1].y > p.y) && (!P[i + 1] || P[i + 1].y > p.y); lab(tx, p.x, up ? p.y - 8 : p.y + 17); });
    return;
  }
  const bars = b && d.b ? Math.round(idxOfTime(d.b.t) - idxOfTime(d.a.t)) : 0;
  if (t === 'hray') { seg(a, {x: rightX, y: a.y}); if (dOpt(d, 'pt')) { g.beginPath(); g.arc(a.x, a.y, 3, 0, 7); g.fill(); } if (dOpt(d, 'pl')) tag(fmt(d.a.p), rightX - 2, a.y - 11, col, 'right', readableOn(col)); }
  else if (t === 'crossline') { seg({x: geo.left, y: a.y}, {x: rightX, y: a.y}); seg({x: a.x, y: geo.plotTop}, {x: a.x, y: geo.h - geo.axisH}); if (dOpt(d, 'pl')) tag(fmt(d.a.p), rightX - 2, a.y - 11, col, 'right', readableOn(col)); if (dOpt(d, 'dl')) tag(dDateTag(d.a.t), a.x + 6, geo.h - geo.axisH - 12, col, 'left', readableOn(col)); }
  else if (t === 'extended') { seg(farPt(a, b, -1), farPt(a, b, 1)); dStat(d, a, b); }
  else if (t === 'info') {
    seg(a, b); const dp = d.b.p - d.a.p, parts = [dOpt(d, 'vp') ? `${dp >= 0 ? '+' : ''}${fmt(dp)} (${pct(dp / d.a.p * 100)})` : '', dOpt(d, 'vb') ? `${Math.abs(bars)} velas` : '', dOpt(d, 'vt') ? fmtDur(d.b.t - d.a.t) : ''].filter(Boolean);
    if (parts.length) tag(parts.join(' · '), b.x + 8, b.y + (b.y < a.y ? -14 : 14), '#5b6b83');
  }
  else if (t === 'angle') {
    seg(a, b); if (dOpt(d, 'gl')) dash(() => seg(a, {x: b.x, y: a.y}));
    const sx = b.x >= a.x ? 1 : -1, ang = Math.atan2(a.y - b.y, Math.abs(b.x - a.x)), deg = ang * 180 / Math.PI;
    g.beginPath(); if (sx === 1) g.arc(a.x, a.y, 26, 0, -ang, ang > 0); else g.arc(a.x, a.y, 26, Math.PI, Math.PI + ang, ang < 0); g.lineWidth = 1; g.stroke(); g.lineWidth = lw;
    if (dOpt(d, 'sa')) tag(deg.toFixed(1) + '°', a.x + sx * 34, a.y - 12, '#5b6b83', sx === 1 ? 'left' : 'right');
  }
  else if (t === 'pricerange') {
    const x1 = Math.min(a.x, b.x), w = Math.max(60, Math.abs(b.x - a.x)), mx = x1 + w / 2, dp = d.b.p - d.a.p, mc = dp >= 0 ? dOpt(d, 'uc') : dOpt(d, 'dc');
    g.fillStyle = mc; g.strokeStyle = mc; fillA(.12, () => g.fillRect(x1, Math.min(a.y, b.y), w, Math.abs(b.y - a.y)));
    seg({x: x1, y: a.y}, {x: x1 + w, y: a.y}); seg({x: x1, y: b.y}, {x: x1 + w, y: b.y}); seg({x: mx, y: a.y}, {x: mx, y: b.y}); arrowHead({x: mx, y: a.y}, {x: mx, y: b.y}, 8);
    if (dOpt(d, 'vp')) tag(`${dp >= 0 ? '+' : ''}${fmt(dp)} (${pct(dp / d.a.p * 100)})`, mx + 8, (a.y + b.y) / 2, mc, 'left', readableOn(mc));
  }
  else if (t === 'daterange') {
    const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = geo.plotTop, y2 = geo.h - geo.axisH, ym = (a.y + b.y) / 2, mc = d.col || '#548fff';
    g.fillStyle = mc; g.strokeStyle = mc; fillA(.08, () => g.fillRect(x1, y1, x2 - x1, y2 - y1));
    seg({x: x1, y: y1}, {x: x1, y: y2}); seg({x: x2, y: y1}, {x: x2, y: y2}); seg({x: a.x, y: ym}, {x: b.x, y: ym}); arrowHead({x: a.x, y: ym}, {x: b.x, y: ym}, 8);
    if (dOpt(d, 'vb')) tag(`${Math.abs(bars)} velas · ${fmtDur(d.b.t - d.a.t)}`, (x1 + x2) / 2 - 40, ym - 14, mc, 'left', readableOn(mc));
  }
  else if (t === 'demand' || t === 'supply') {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = (dOpt(d, 'xr') ? rightX : Math.max(a.x, b.x)) - x, h = Math.abs(b.y - a.y);
    fillA(.16, () => g.fillRect(x, y, w, h)); if (dOpt(d, 'bd')) { g.lineWidth = 1; seg({x, y}, {x: x + w, y}); seg({x, y: y + h}, {x: x + w, y: y + h}); g.lineWidth = lw; }
    if (dOpt(d, 'ml')) dash(() => seg({x, y: y + h / 2}, {x: x + w, y: y + h / 2}));
    if (dOpt(d, 'lb')) { g.font = '600 11px system-ui'; g.fillStyle = col; g.fillText(t === 'demand' ? 'Demanda' : 'Oferta', Math.max(x, geo.left) + 6, h >= 20 ? y + 14 : t === 'demand' ? y + h + 13 : y - 5); }
  }
  else if (t === 'avwap') {
    const w = avwapOf(d); if (!w) return; const i0 = Math.max(0, Math.floor(IDX(geo.left)) - w.i0), i1 = Math.min(w.v.length - 1, Math.ceil(IDX(rightX)) - w.i0);
    const line = k => { g.beginPath(); let on = false; for (let i = i0; i <= i1; i++) { if (w.v[i] == null) continue; const x = X(w.i0 + i), y = Y(w.v[i] + k * w.sd[i]); if (on) g.lineTo(x, y); else { g.moveTo(x, y); on = true; } } g.stroke(); };
    g.lineJoin = 'round'; line(0); g.globalAlpha = .6; for (const k of [1, 2]) if (dOpt(d, 'b' + k)) dash(() => { line(k); line(-k); }); g.globalAlpha = 1; g.lineJoin = 'miter';
    if (w.v[0] != null) { g.beginPath(); g.arc(X(w.i0), Y(w.v[0]), 3.2, 0, 7); g.fill(); }
    const z = w.v.length - 1; if (dOpt(d, 'lb') && w.v[z] != null) tag(`VWAP ${fmt(w.v[z])}`, X(w.i0 + z) + 8, Y(w.v[z]), col, 'left', readableOn(col));
  }
  else if (t === 'rangevp') {
    if (!planOk('proInd')) return; const v = rangeVpOf(d); if (!v) { dash(() => seg(a, b)); return; }
    const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), W = x2 - x1, y1 = Y(v.hi), y2 = Y(v.lo), mw = W * dOpt(d, 'wp') / 100, R = dOpt(d, 'sd') === 'r';
    fillA(.05, () => g.fillRect(x1, y1, W, y2 - y1));
    for (const r of v.rows) { const yt = Y(r.top), h = Math.max(1, Y(r.bot) - yt - 1), up = r.up / v.maxVol * mw, dn = r.dn / v.maxVol * mw; g.globalAlpha = r.inVA ? .7 : .34; g.fillStyle = dOpt(d, 'uc'); g.fillRect(R ? x2 - up : x1, yt, up, h); g.fillStyle = dOpt(d, 'dc'); g.fillRect(R ? x2 - up - dn : x1 + up, yt, dn, h); }
    g.globalAlpha = 1; g.fillStyle = col; const xe = dOpt(d, 'xr') ? rightX : x2, hl = (p, n) => { const y = Y(p); seg({x: x1, y}, {x: xe, y}); if (dOpt(d, 'lb')) { g.font = '10px system-ui'; g.textAlign = 'right'; g.fillText(n, xe - 3, y - 3); g.textAlign = 'left'; } };
    if (dOpt(d, 'pc')) hl(v.pocPrice, 'POC'); if (dOpt(d, 'va')) dash(() => { hl(v.vah, 'VAH'); hl(v.val, 'VAL'); });
    g.globalAlpha = .45; dash(() => { seg({x: x1, y: y1}, {x: x1, y: y2}); seg({x: x2, y: y1}, {x: x2, y: y2}); }); g.globalAlpha = 1;
  }
  else if (t === 'fibchannel') {
    if (!d.c) { seg(a, b); return; }
    const LV = dLv(d), Q = fibChanLines(d); if (F) for (let i = 1; i < Q.length; i++) { const pf = g.fillStyle; g.fillStyle = dLvCol(d, LV[i], F.c || col); g.globalAlpha = F.a; poly([Q[i - 1][0], Q[i - 1][1], Q[i][1], Q[i][0]], true); g.fill(); g.globalAlpha = 1; g.fillStyle = pf; }
    g.font = '10px system-ui'; Q.forEach(([p, q], i) => { const c = dLvCol(d, LV[i], col), one = LV[i] === 0 || LV[i] === 1; g.strokeStyle = c; g.lineWidth = one ? lw : 1; g.globalAlpha = one ? 1 : .8; seg(p, q); g.globalAlpha = 1; if (dOpt(d, 'sl')) { const l = px({t: d.a.t, p: d.a.p + channelOff(d) * LV[i]}); g.fillStyle = c; g.textAlign = 'right'; g.fillText(String(LV[i]), Math.min(l.x, b.x) - 5, (l.x <= b.x ? l.y : px({t: d.b.t, p: d.b.p + channelOff(d) * LV[i]}).y) + 3); g.textAlign = 'left'; } });
    g.lineWidth = lw; g.strokeStyle = col; g.fillStyle = col;
  }
  else if (t === 'curve') { if (!d.c) { seg(a, b); return; } const c = px(d.c), q = curveCtl(a, b, c); g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(q.x, q.y, b.x, b.y); g.stroke(); if (dOpt(d, 'ar')) arrowHead(q, b, 11); }
  else if (t === 'pricenote') { seg(a, b); if (dOpt(d, 'pt')) { g.beginPath(); g.arc(a.x, a.y, 3, 0, 7); g.fill(); } tag(fmt(d.a.p), b.x, b.y, col, 'left', readableOn(col), 11); }
  else if (t === 'signbuy' || t === 'signsell') {
    const q = signBox(d), e = q.up ? q.y : q.y + q.h, s = q.up ? 1 : -1; g.beginPath(); g.moveTo(a.x, a.y + 2 * s); g.lineTo(a.x + 6, e + s); g.lineTo(a.x - 6, e + s); g.closePath(); g.fill(); roundRect(q.x, q.y, q.w, q.h, 5); g.fill();
    if (dOpt(d, 'br')) { g.strokeStyle = readableOn(col); g.lineWidth = 1; g.stroke(); g.strokeStyle = col; g.lineWidth = lw; }
    g.font = dFont(d, q.fs); g.fillStyle = d.tc || readableOn(col); g.textAlign = 'center'; g.fillText(d.text || '', a.x, q.y + q.h / 2 + q.fs * .36); g.textAlign = 'left';
  }
  else if (t === 'num') {
    const r = numR(d), tx = String(d.text || '').slice(0, 3); g.beginPath(); g.arc(a.x, a.y, r, 0, 7); if (dOpt(d, 'ol')) { g.lineWidth = 2; g.stroke(); g.lineWidth = lw; } else g.fill();
    g.font = `bold ${(d.ts || 12) * (tx.length > 2 ? .75 : 1)}px system-ui`; g.fillStyle = d.tc || (dOpt(d, 'ol') ? col : readableOn(col)); g.textAlign = 'center'; g.fillText(tx, a.x, a.y + (d.ts || 12) * .36); g.textAlign = 'left';
  }
  else if (t === 'emoji') {
    const tb = g.textBaseline; g.font = `26px ${EMO_FONT}`; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(d.emo || '🚀', a.x, a.y + 1.5); g.textBaseline = tb; g.textAlign = 'left'; g.fillStyle = col;
    if (selected) { const k = 15 + 6 / (dOpt(d, 'sz') || 1); g.globalAlpha = .55; g.lineWidth = 1 / (dOpt(d, 'sz') || 1); g.setLineDash([4, 3]); g.strokeRect(a.x - k, a.y - k, 2 * k, 2 * k); g.setLineDash([]); g.globalAlpha = 1; g.lineWidth = lw; }
  }
  else if (t === 'ellipse') {
    g.beginPath(); g.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.max(1, Math.abs(b.x - a.x) / 2), Math.max(1, Math.abs(b.y - a.y) / 2), 0, 0, Math.PI * 2); fillA(.12, () => g.fill()); bd();
  }
  else if (t === 'triangle') {
    if (!d.c) seg(a, b); else { poly([a, b, px(d.c)], true); fillA(.12, () => g.fill()); bd(); }
  }
  else if (t === 'pitchfork') {
    if (!d.c) { seg(a, b); return; }
    const R = pitchRays(d); poly([R[1][0], R[1][1], R[2][1], R[2][0]], true); fillA(.08, () => g.fill());
    R.forEach(([p, q], k) => { g.lineWidth = k === 0 ? lw : 1.2; seg(p, q); }); g.lineWidth = lw; dash(() => seg(R[1][0], R[2][0]));
    if (dOpt(d, 'ml')) { const M = {x: (R[1][0].x + R[2][0].x) / 2, y: (R[1][0].y + R[2][0].y) / 2}; [1, 2].forEach(k => { const s0 = {x: (M.x + R[k][0].x) / 2, y: (M.y + R[k][0].y) / 2}; dash(() => seg(s0, {x: s0.x + R[k][1].x - R[k][0].x, y: s0.y + R[k][1].y - R[k][0].y})); }); }
  }
  else if (t === 'fibtime') {
    const i0 = idxOfTime(d.a.t), u = idxOfTime(d.b.t) - i0, sl = dOpt(d, 'sl'); if (dOpt(d, 'tl')) dash(() => seg(a, b)); g.font = '10px system-ui';
    dLv(d).forEach(nn => { const x = X(i0 + u * nn); if (x < geo.left - 1 || x > rightX) return; const c = dLvCol(d, nn, col); g.globalAlpha = nn <= 1 ? 1 : .7; g.lineWidth = 1; g.strokeStyle = c; seg({x, y: geo.plotTop}, {x, y: geo.h - geo.axisH}); g.globalAlpha = 1; if (sl) { g.fillStyle = c; g.fillText(String(nn), x + 3, geo.plotTop + 11); } }); g.lineWidth = lw; g.strokeStyle = col; g.fillStyle = col;
  }
  else if (t === 'fibfan') {
    g.font = '10px system-ui'; const FL = dLv(d), sl = dOpt(d, 'sl');
    fanRays(d).forEach(([p, q], k) => { const lv = FL[k], c = dLvCol(d, lv, col); g.globalAlpha = lv === 1 ? 1 : .8; g.lineWidth = lv === 1 ? lw : 1; g.strokeStyle = c; seg(p, q); g.globalAlpha = 1; if (sl) { g.fillStyle = c; g.fillText(String(lv), b.x + 4, a.y + (b.y - a.y) * lv + 3); } }); g.lineWidth = lw; g.strokeStyle = col; g.fillStyle = col;
  }
  else if (t === 'fibcircle') {
    const {m, R} = fibCircle(d), sl = dOpt(d, 'sl'); if (dOpt(d, 'tl')) dash(() => seg(a, b)); g.font = '10px system-ui';
    dLv(d).forEach(lv => { const c = dLvCol(d, lv, col); g.globalAlpha = lv === 1 ? 1 : .75; g.lineWidth = 1; g.strokeStyle = c; g.beginPath(); g.arc(m.x, m.y, R * lv, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; if (sl) { g.fillStyle = c; g.fillText(String(lv), m.x + 3, m.y - R * lv - 2); } }); g.lineWidth = lw; g.strokeStyle = col; g.fillStyle = col;
  }
  else if (t === 'regression') {
    const R = regLines(d); if (!R) { seg(a, b); return; }
    const [m, u, l] = R.lines; poly([u[0], u[1], l[1], l[0]], true); fillA(.08, () => g.fill());
    g.lineWidth = lw; seg(m[0], m[1]); dash(() => { seg(u[0], u[1]); seg(l[0], l[1]); });
    if (dOpt(d, 'lb')) { const dv = dOpt(d, 'dv'); g.font = '10px system-ui'; g.fillStyle = col; g.fillText(`+${dv}σ`, Math.max(u[1].x, l[1].x) + 6, u[1].y + 3); g.fillText(`-${dv}σ`, Math.max(u[1].x, l[1].x) + 6, l[1].y + 3); }
  }
  else if (t === 'cyclic') {
    const i0 = idxOfTime(d.a.t), u = idxOfTime(d.b.t) - i0, nb = dOpt(d, 'nb'); if (dOpt(d, 'gl')) dash(() => seg(a, b)); if (!u) return; g.font = '10px system-ui';
    for (let k = 0; k < 200; k++) { const x = X(i0 + u * k); if (x > rightX) break; if (x < geo.left) continue; g.globalAlpha = .75; g.lineWidth = 1; seg({x, y: geo.plotTop}, {x, y: geo.h - geo.axisH}); g.globalAlpha = 1; if (nb) g.fillText(String(k + 1), x + 3, geo.plotTop + 11); }
    g.lineWidth = lw;
  }
  else if (t === 'sinewave') { const P = sinePts(d, rightX); if (P.length > 1) { poly(P); g.stroke(); } if (dOpt(d, 'gl')) dash(() => seg(a, b)); }
  else if (t === 'gannfan') {
    g.font = '10px system-ui'; const GL = dLv(d), sl = dOpt(d, 'sl');
    gannRays(d).forEach(([p, q], k) => { const one = GL[k] === 1, c = dLvCol(d, GL[k], col); g.globalAlpha = one ? 1 : .75; g.lineWidth = one ? lw : 1; g.strokeStyle = c; seg(p, q); g.globalAlpha = 1; g.fillStyle = c; const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1, tx = Math.min(rightX - 26, p.x + dx / L * Math.min(L, 200)), ty = p.y + dy / L * Math.min(L, 200); if (sl && tx > p.x + 20) g.fillText(CCTDrawCfg.levelLabel(d, GL[k]), tx, ty - 3); });
    g.lineWidth = lw; g.strokeStyle = col; g.fillStyle = col;
  }
  else if (t === 'gannbox') {
    const x1 = Math.min(a.x, b.x), x2 = Math.max(a.x, b.x), y1 = Math.min(a.y, b.y), y2 = Math.max(a.y, b.y), w = x2 - x1, h = y2 - y1;
    fillA(.07, () => g.fillRect(x1, y1, w, h)); g.strokeRect(x1, y1, w, h); g.lineWidth = 1;
    dLv(d).forEach(f => { g.globalAlpha = f === .5 ? .8 : .45; seg({x: x1, y: y1 + h * f}, {x: x2, y: y1 + h * f}); seg({x: x1 + w * f, y: y1}, {x: x1 + w * f, y: y2}); });
    if (dOpt(d, 'dg')) { g.globalAlpha = .8; seg({x: x1, y: y1}, {x: x2, y: y2}); seg({x: x2, y: y1}, {x: x1, y: y2}); } g.globalAlpha = 1; g.lineWidth = lw;
  }
  else if (t === 'circle') { g.beginPath(); g.arc(a.x, a.y, Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)), 0, Math.PI * 2); fillA(.12, () => g.fill()); bd(); }
  else if (t === 'diamond') { const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2; poly([{x: cx, y: Math.min(a.y, b.y)}, {x: Math.max(a.x, b.x), y: cy}, {x: cx, y: Math.max(a.y, b.y)}, {x: Math.min(a.x, b.x), y: cy}], true); fillA(.12, () => g.fill()); bd(); }
  else if (t === 'parallelogram') { if (!d.c) seg(a, b); else { const c = px(d.c); poly([a, b, c, {x: a.x + c.x - b.x, y: a.y + c.y - b.y}], true); fillA(.12, () => g.fill()); bd(); } }
  else if (t === 'callout') {
    g.font = dFont(d, d.ts || 12); const txt = d.text || '', w = g.measureText(txt).width + 16;
    seg(a, b); if (dOpt(d, 'pt')) { g.beginPath(); g.arc(a.x, a.y, 3, 0, 7); g.fill(); }
    g.fillStyle = col; fillA(.95, () => { roundRect(b.x - w / 2, b.y - 12, w, 24, 5); g.fill(); }); if (dOpt(d, 'br')) { g.strokeStyle = d.tc || readableOn(col); g.lineWidth = 1; roundRect(b.x - w / 2, b.y - 12, w, 24, 5); g.stroke(); g.strokeStyle = col; g.lineWidth = lw; } g.fillStyle = d.tc || readableOn(col); g.textAlign = 'center'; g.fillText(txt, b.x, b.y + 4); g.textAlign = 'left';
  }
  else if (t === 'flag') { seg(a, {x: a.x, y: a.y - 26}); poly([{x: a.x, y: a.y - 26}, {x: a.x + 17, y: a.y - 20}, {x: a.x, y: a.y - 13}], true); g.fill(); g.beginPath(); g.arc(a.x, a.y, 2.5, 0, 7); g.fill(); }
  else if (t === 'check') { g.lineWidth = 3.2; g.lineCap = 'round'; g.lineJoin = 'round'; poly([{x: a.x - 8, y: a.y}, {x: a.x - 2.5, y: a.y + 6}, {x: a.x + 8, y: a.y - 7}]); g.stroke(); g.lineCap = 'butt'; g.lineJoin = 'miter'; g.lineWidth = lw; }
  else if (t === 'xmark') { g.lineWidth = 3.2; g.lineCap = 'round'; seg({x: a.x - 7, y: a.y - 7}, {x: a.x + 7, y: a.y + 7}); seg({x: a.x + 7, y: a.y - 7}, {x: a.x - 7, y: a.y + 7}); g.lineCap = 'butt'; g.lineWidth = lw; }
  else if (t === 'star') { const P = []; for (let i = 0; i < 10; i++) { const r = i % 2 ? 4.8 : 11, an = -Math.PI / 2 + i * Math.PI / 5; P.push({x: a.x + Math.cos(an) * r, y: a.y + Math.sin(an) * r}); } poly(P, true); if (!dOpt(d, 'ol')) g.fill(); g.lineJoin = 'round'; g.stroke(); g.lineJoin = 'miter'; }
  else if (t === 'arrowleft' || t === 'arrowright') { const sx = t === 'arrowleft' ? 1 : -1; poly([a, {x: a.x + 13 * sx, y: a.y - 9}, {x: a.x + 13 * sx, y: a.y - 3.5}, {x: a.x + 36 * sx, y: a.y - 3.5}, {x: a.x + 36 * sx, y: a.y + 3.5}, {x: a.x + 13 * sx, y: a.y + 3.5}, {x: a.x + 13 * sx, y: a.y + 9}], true); g.fill(); }
  else if (t === 'note') {
    g.font = dFont(d, d.ts || 12); const txt = d.text || '', w = g.measureText(txt).width + 14, h = 24, bx = a.x - 6, by = a.y - h - 9;
    g.fillStyle = col; fillA(.95, () => { roundRect(bx, by, w, h, 5); g.fill(); }); if (dOpt(d, 'br')) { g.strokeStyle = d.tc || readableOn(col); g.lineWidth = 1; roundRect(bx, by, w, h, 5); g.stroke(); g.strokeStyle = col; g.lineWidth = lw; }
    g.beginPath(); g.moveTo(a.x - 2, by + h - 1); g.lineTo(a.x + 7, by + h - 1); g.lineTo(a.x, a.y); g.closePath(); g.fill();
    g.fillStyle = d.tc || readableOn(col); g.fillText(txt, bx + 7, by + 16);
  }
  else if (t === 'label') {
    g.font = 'bold 11px system-ui'; const txt = fmt(d.a.p), w = g.measureText(txt).width + 12, bx = a.x + 10;
    g.beginPath(); g.arc(a.x, a.y, 3, 0, 7); g.fill(); seg(a, {x: bx, y: a.y});
    g.fillStyle = col; roundRect(bx, a.y - 9, w, 18, 4); g.fill(); g.fillStyle = readableOn(col); g.fillText(txt, bx + 6, a.y + 4);
  }
  else if (t === 'arrowup' || t === 'arrowdown') {
    const s = t === 'arrowup' ? 1 : -1; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(a.x - 9, a.y + 14 * s); g.lineTo(a.x - 3.5, a.y + 14 * s); g.lineTo(a.x - 3.5, a.y + 28 * s); g.lineTo(a.x + 3.5, a.y + 28 * s); g.lineTo(a.x + 3.5, a.y + 14 * s); g.lineTo(a.x + 9, a.y + 14 * s); g.closePath(); g.fill();
  }
}
function drawBrush(d, selected, col) {
  const P = d.pts.map(q => ({x: X(idxOfTime(q[0])), y: Y(q[1])})); if (P.length < 2) return;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  const trace = () => { g.beginPath(); g.moveTo(P[0].x, P[0].y); for (let i = 1; i < P.length - 1; i++) g.quadraticCurveTo(P[i].x, P[i].y, (P[i].x + P[i + 1].x) / 2, (P[i].y + P[i + 1].y) / 2); g.lineTo(P[P.length - 1].x, P[P.length - 1].y); };
  if (selected) { g.strokeStyle = '#fff'; g.globalAlpha = .35; g.lineWidth = d.w + 6; trace(); g.stroke(); g.globalAlpha = 1; }
  g.strokeStyle = d.col || col; g.lineWidth = d.w || 3; g.globalAlpha = (dOpt(d, 'op') || (d.hl ? 35 : 100)) / 100; trace(); g.stroke(); g.restore();
}
/* Estilo propio del dibujo (grosor y estilo de línea): se aplica a cada trazo que hace el dibujo sin tocar cada herramienta */
function styleWrap(d) {
  const f = d.lw ? d.lw / 1.5 : 1, ds = d.ds; if (f === 1 && !ds) return () => {};
  const proto = CanvasRenderingContext2D.prototype, S = proto.stroke, R = proto.strokeRect;
  const wrap = fn => function (...a) {
    const w = g.lineWidth, ld = g.getLineDash(), cap = g.lineCap; g.lineWidth = w * f;
    if (ds && !ld.length) { const u = Math.max(1, g.lineWidth); g.setLineDash(ds === 'dash' ? [u * 4.5, u * 3] : [u * .1, u * 2.8]); if (ds === 'dot') g.lineCap = 'round'; }
    fn.apply(g, a); g.lineWidth = w; g.setLineDash(ld); g.lineCap = cap;
  };
  g.stroke = wrap(S); g.strokeRect = wrap(R);
  return () => { delete g.stroke; delete g.strokeRect; };
}
function drawLabel(d, a, b, col) { // texto que el usuario añade a un dibujo
  if (!d.label || SB_TEXT.has(d.type)) return;
  const sz = d.ts || 12, c = d.tc || col; let x, y, al = 'left';
  if (d.type === 'horizontal') { x = geo.left + 8; y = a.y - 6; }
  else if (d.type === 'vertical') { x = a.x + 6; y = geo.plotTop + 16; }
  else if (b) { x = (a.x + b.x) / 2; y = (a.y + b.y) / 2 - 8; al = 'center'; }
  else { x = a.x + 10; y = a.y - 10; }
  g.save(); g.font = `bold ${sz}px system-ui`; g.textAlign = al; g.lineJoin = 'round'; g.lineWidth = 3; g.strokeStyle = 'rgba(9,14,25,.85)'; g.strokeText(d.label, x, y); g.fillStyle = c; g.fillText(d.label, x, y); g.restore();
}
function drawShape(d, selected, col, textCol) {
  if (d.hide) return;
  if (d.type === 'brush') { drawBrush(d, selected, col); return; }
  if (d.col) col = d.col;
  if (d.type === 'text' && d.tc) col = d.tc;
  const unwrap = styleWrap(d);
  const a = d.type === 'horizontal' ? {x: 0, y: Y(d.a.p)} : px(d.a), b = d.b ? px(d.b) : null;
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = selected ? 2.2 : 1.5; g.setLineDash([]);
  const rightX = geo.w - geo.right;
  if (d.type === 'horizontal') {
    g.beginPath(); g.moveTo(geo.left, a.y); g.lineTo(rightX, a.y); g.stroke();
    if (dOpt(d, 'pl')) { g.font = '10px system-ui'; g.fillRect(rightX + 2, a.y - 9, geo.right - 3, 18); g.fillStyle = '#10151f'; g.fillText(fmt(d.a.p), rightX + 5, a.y + 3.5); }
  } else if (d.type === 'trend') {
    const [p, q] = dExt(d, a, b); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
    if (dOpt(d, 'ar')) arrowHead(a, b, 11);
    dStat(d, a, b);
  } else if (d.type === 'rect') {
    const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y), w = (dOpt(d, 'xr') ? rightX : Math.max(a.x, b.x)) - x, h = Math.abs(b.y - a.y);
    if (dOpt(d, 'fl')) { g.globalAlpha = dOpt(d, 'fo') / 100; g.fillStyle = dOpt(d, 'fc') || col; g.fillRect(x, y, w, h); g.globalAlpha = 1; g.fillStyle = col; }
    if (dOpt(d, 'bd')) g.strokeRect(x, y, w, h);
    if (dOpt(d, 'ml')) { g.setLineDash([5, 4]); g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke(); g.setLineDash([]); }
  } else if (d.type === 'fib') {
    const sp = dFibSpan(d, a, b); dFibRows(d, dLv(d), lv => dFibPrice(d, lv), sp.x1, sp.x2, rightX, col, .75);
    if (dOpt(d, 'tl')) { g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.setLineDash([]); }
  }
  const sz = dOpt(d, 'sz'), scaled = !!sz && sz !== 1; if (scaled) { g.save(); g.translate(a.x, a.y); g.scale(sz, sz); g.translate(-a.x, -a.y); } // iconos y marcas con tamaño propio
  drawShapeExtra(d, a, b, rightX, col);
  drawShapeNew(d, a, b, rightX, col, selected);
  if (scaled) g.restore();
  unwrap(); drawLabel(d, a, b, col);
  if (selected) for (const hnd of handlesOf(d)) { g.fillStyle = '#fff'; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(hnd.x, hnd.y, 7, 0, 7); g.fill(); g.stroke(); }
}

/* ───────── Gestos: pan, pellizco, retícula, dibujo ───────── */
const area = $('#chartArea'), ptrs = new Map();
let gest = null, pinch = null, lastTap = null, brushLive = null, brushPK = null, alHinted = false; // brushPK: panel (oscilador, RSI…) donde se está pintando con el pincel
const local = e => { const r = $('#priceCanvas').getBoundingClientRect(); return {x: e.clientX - r.left, y: e.clientY - r.top}; };
area.addEventListener('pointerdown', e => { stopMotion();
  if (e.target.closest('.chart-controls,.draw-hint,.leg-row,.pbar,.pbar-pop,.pbar-hidden,.leg-toggle,.favbar,.fav-fab,.brand-fab,.wl-add-fab,.al-confirm')) return;
  if (alConfirm) closeAlConfirm(true);
  try { area.setPointerCapture(e.pointerId); } catch {} ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (!geo) return;
  if (ptrs.size === 2) { startPinch(); return; }
  if (ptrs.size > 2) return;
  const pt = local(e);
  gest = {id: e.pointerId, x0: e.clientX, y0: e.clientY, pan0: pan, moved: false, mode: 'pending', start: null, handle: null, timer: 0};
  const paneAx = pt.x >= geo.w - geo.right - 4 ? paneHit.find(q => pt.y >= q.top0 && pt.y < q.top0 + q.H) : null;
  { const ip = !paneAx && pt.x < geo.w - geo.right - 4 ? paneHit.find(q => pt.y >= q.top0 && pt.y < q.top0 + q.H) : null; if (ip) gest.inPane = {key: ip.key, min0: ip.mn, max0: ip.mx, H: Math.max(30, ip.H - 10)}; } // dedo dentro de un panel (oscilador, RSI…): al arrastrar también se desplaza en vertical
  const onPriceAxis = !paneAx && pt.x >= geo.w - geo.right - 4 && pt.y <= geo.plotTop + geo.plotH + 8, onTimeAxis = pt.y >= geo.h - 34 && pt.x < geo.w - geo.right;
  if (paneAx) { gest.mode = 'scaleP'; gest.pane = {key: paneAx.key, min0: paneAx.mn, max0: paneAx.mx}; cross = null; } // barra derecha de un panel (oscilador, RSI…): arrastrar = agrandar/achicar su escala
  else if (onPriceAxis || onTimeAxis) { // arrastrar la barra derecha = escala de precio · barra inferior = escala de tiempo
    gest.mode = onPriceAxis ? 'scaleY' : 'scaleX'; gest.min0 = geo.min; gest.max0 = geo.max; gest.vis0 = visible; gest.pan1 = pan; cross = null;
  } else if (isBrushTool(drawTool) && (pt.y < geo.plotTop || pt.y > geo.plotTop + geo.plotH || pt.x < geo.left || pt.x > geo.left + geo.plotW)) { // fuera del precio: dentro de un panel (oscilador, RSI, MACD…) también se pinta
    const dp = dPaneAt(pt); if (!dp) { gest.mode = 'ignore'; toast('El pincel dibuja sobre el gráfico o sobre un panel'); }
    else { if (drawTool === 'ghost') ghostClearPrev(); gest.mode = 'brush'; brushPK = dp.key; selectedId = null; brushLive = withPane(dp.key, () => [[timeOfIdx(IDX(pt.x)), PRICE(pt.y)]]); gest.lx = pt.x; gest.ly = pt.y; updateDrawUI(); scheduleRender(); } }
  else if (isBrushTool(drawTool)) { if (drawTool === 'ghost') ghostClearPrev(); gest.mode = 'brush'; brushPK = null; selectedId = null; brushLive = [[timeOfIdx(IDX(pt.x)), PRICE(pt.y)]]; gest.lx = pt.x; gest.ly = pt.y; updateDrawUI(); scheduleRender(); }
  else if (drawTool) { if (!pending && !pending2 && !multi.length) { const dp = PRICE_ONLY.has(drawTool) ? null : dPaneAt(pt); drawPaneKey = dp ? dp.key : null; } gest.start = snapPoint(pt); } // tocar dentro de un panel = dibujar sobre ese panel
  else if (selectedId && gest.mode === 'pending') {
    const d = getDrawings().find(x => x.id === selectedId);
    const hnd = d && inPaneCtx(d, () => handlesOf(d).find(hh => Math.hypot(hh.x - pt.x, hh.y - pt.y) < 24));
    if (hnd) { gest.mode = 'handle'; gest.handle = hnd.key; gest.dpk = d.pane || null; }
    else if (d && !d.lock && !DOPT.lock && !DOPT.hide && !d.hide && (inPaneCtx(d, () => distToDrawing(d, pt)) ?? 1e9) < 18) { gest.dpk = d.pane || null; inPaneCtx(d, () => startDMove(d, pt)); }
  }
  if (gest.mode === 'pending' && !drawTool && !PANE && trHit.length) { // botones y líneas de las operaciones
    const b = trHit.find(q => !q.line && pt.x >= q.x && pt.x <= q.x + q.w && pt.y >= q.y && pt.y <= q.y + q.h);
    if (b && b.act !== 'drag' && b.act !== 'sel') { gest.mode = 'trbtn'; gest.tr = b; clearTimeout(gest.timer); }
    else { const tol = e.pointerType === 'mouse' ? 6 : 14, ln = b ? trHit.find(q => q.line && q.id === b.id && q.kind === b.kind) : trHit.filter(q => q.line).sort((u, v) => Math.abs(u.yy - pt.y) - Math.abs(v.yy - pt.y)).find(q => Math.abs(q.yy - pt.y) <= tol);
      if (ln) { gest.mode = 'trmove'; gest.tr = {id: ln.id, kind: ln.kind, dy: pt.y - ln.yy, sim: ln.sim}; } }
  }
  if (gest.mode === 'pending' && !drawTool && !PANE && selAlertId) { const al = alertHit(pt, e); if (al && al.id === selAlertId) { gest.mode = 'almove'; gest.al = {id: al.id}; gest.snapY = pt.y - Y(al.price); } } // línea de alerta seleccionada: arrastrarla cambia su precio
  if (gest.mode === 'pending' && !drawTool)
    gest.timer = setTimeout(() => { if (gest && !gest.moved && gest.mode === 'pending') { gest.mode = 'cross'; cross = pt; navigator.vibrate?.(8); scheduleRender(); } }, 380);
});
function alertHit(pt, e) { // alerta de precio activa del símbolo actual cuya línea está bajo el dedo/cursor
  if (PANE || !geo || !(pt.x >= geo.left && pt.x <= geo.w - geo.right) || pt.y < geo.plotTop || pt.y > geo.plotTop + geo.plotH) return null;
  const tol = e && e.pointerType === 'mouse' ? 7 : 16; let best = null, bd = tol;
  for (const a of state.alerts) { if (a.kind === 'ind' || !a.on || a.symbol !== state.symbol) continue; const d = Math.abs(Y(a.price) - pt.y); if (d <= bd) { bd = d; best = a; } }
  return best;
}
function closeAlConfirm(cancel) { if (!alConfirm) return; alConfirm.el.remove(); document.removeEventListener('keydown', alConfirm.key, true); alConfirm = null; if (cancel) { alDrag = null; scheduleRender(); } }
function askMoveAlert(id, p) { // pide confirmación antes de cambiar el precio de la alerta
  const a = state.alerts.find(x => x.id === id); closeAlConfirm(); if (!a || !geo) { alDrag = null; scheduleRender(); return; }
  p = +p.toPrecision(8); alDrag = {id, p};
  const box = document.createElement('div'); box.className = 'al-confirm'; box.setAttribute('role', 'dialog');
  box.innerHTML = `<div class="alc-t">¿Mover la alerta aquí?</div><div class="alc-p"><s>${fmt(a.price)}</s><span>→</span><b>${fmt(p)}</b></div><div class="alc-b"><button type="button" data-k="no">Cancelar</button><button type="button" data-k="ok" class="ok">Mover</button></div>`;
  const cr = $('#priceCanvas').getBoundingClientRect(), ar = area.getBoundingClientRect(), ny = Y(p) + cr.top - ar.top, top = ny > ar.height * .55 ? ny - 104 : ny + 16;
  box.style.top = Math.max(8, Math.min(ar.height - 120, top)) + 'px';
  area.appendChild(box);
  const key = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); closeAlConfirm(true); } else if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); ok(); } };
  const ok = () => {
    const al = state.alerts.find(x => x.id === id), cur = curPrice(al && al.symbol); if (!al) return closeAlConfirm(true);
    if (Number.isFinite(cur) && p === cur) { toast('El precio ya está en ese nivel'); return closeAlConfirm(true); }
    if (Number.isFinite(cur) && al.cond === 'up' && p < cur) { toast('Es una alerta de cruce ascendente: debe quedar sobre el precio actual'); return closeAlConfirm(true); }
    if (Number.isFinite(cur) && al.cond === 'down' && p > cur) { toast('Es una alerta de cruce descendente: debe quedar bajo el precio actual'); return closeAlConfirm(true); }
    al.price = p; if (Number.isFinite(cur)) al.dir = p > cur ? 'up' : 'down'; al.wait = false; if (!al.wait) delete al.wait;
    closeAlConfirm(); alDrag = null; save(); renderAlerts(); scheduleRender(); toast('Alerta movida a ' + fmt(p));
  };
  box.onclick = ev => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.k === 'ok') ok(); else closeAlConfirm(true); };
  document.addEventListener('keydown', key, true); alConfirm = {el: box, key};
}
function startDMove(d, pt) {
  gest.mode = 'dmove'; gest.dm = {id: d.id, orig: JSON.parse(JSON.stringify(d)), i0: IDX(pt.x), p0: PRICE(pt.y), snap: false};
}
function applyDMove(d, pt) {
  const m = gest.dm, o = m.orig, di = IDX(pt.x) - m.i0, dp = PRICE(pt.y) - m.p0;
  const mv = q => Array.isArray(q) ? [Math.round(timeOfIdx(idxOfTime(q[0]) + di)), q[1] + dp] : {t: Math.round(timeOfIdx(idxOfTime(q.t) + di)), p: q.p + dp};
  const mt = q => Array.isArray(q) ? [Math.round(timeOfIdx(idxOfTime(q[0]) + di)), q[1]] : {...q, t: Math.round(timeOfIdx(idxOfTime(q.t) + di))};
  const mp = q => Array.isArray(q) ? [q[0], q[1] + dp] : {...q, p: q.p + dp};
  const f = o.type === 'horizontal' ? mp : o.type === 'vertical' ? mt : mv;
  for (const k of ['a', 'b', 'c']) if (o[k]) d[k] = f(o[k]);
  if (o.pts) { d.pts = o.pts.map(f); if (MULTI[o.type] || o.type === 'brush') d.a = o.type === 'brush' ? {t: d.pts[0][0], p: d.pts[0][1]} : d.pts[0]; }
  if (Number.isFinite(o.sp)) d.sp = o.sp + dp;
}
area.addEventListener('pointermove', e => {
  if (!ptrs.has(e.pointerId)) return;
  ptrs.set(e.pointerId, {x: e.clientX, y: e.clientY});
  if (pinch && ptrs.size >= 2) { doPinch(); return; }
  if (!gest || e.pointerId !== gest.id || !geo) return;
  const pt = local(e);
  if (!gest.moved && Math.hypot(e.clientX - gest.x0, e.clientY - gest.y0) > 8) { gest.moved = true; clearTimeout(gest.timer); if (gest.mode === 'pending' && !drawTool) { gest.mode = 'pan'; if (RP.on()) { gest.pan0 = pan; gest.x0 = e.clientX; } } }
  if (gest.mode === 'ignore') return;
  if (gest.mode === 'brush') { // los eventos agrupados del navegador dan trazos más suaves en pantallas táctiles de alta frecuencia
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    const addPts = () => { for (const ev of (evs.length ? evs : [e])) { const q = local(ev); q.x = clamp(q.x, geo.left, geo.left + geo.plotW); q.y = clamp(q.y, geo.plotTop, geo.plotTop + geo.plotH); if (Math.hypot(q.x - gest.lx, q.y - gest.ly) < 2.5 || brushLive.length >= 1500) continue; gest.lx = q.x; gest.ly = q.y; brushLive.push([timeOfIdx(IDX(q.x)), PRICE(q.y)]); } };
    if (brushPK) { if (dPaneOf(brushPK)) withPane(brushPK, addPts); } else addPts(); // en un panel: con la escala del panel
    scheduleRender(); return;
  }
  if (gest.mode === 'cross') { cross = pt; scheduleRender(); }
  else if (gest.mode === 'trmove') { if (!gest.moved) return; trDrag = {id: gest.tr.id, kind: gest.tr.kind, sim: gest.tr.sim, p: clamp(PRICE(pt.y - gest.tr.dy), 1e-12, 1e15)}; scheduleRender(); }
  else if (gest.mode === 'almove') { if (!gest.moved) return; alDrag = {id: gest.al.id, p: clamp(PRICE(pt.y - (gest.snapY || 0)), 1e-12, 1e15)}; gest.al.p = alDrag.p; scheduleRender(); }
  else if (gest.mode === 'dmove') {
    if (!gest.moved) return; const d = getDrawings().find(x => x.id === gest.dm.id); if (!d) return;
    if (!gest.dm.snap) { gest.dm.snap = true; histMark(); } // deshacer vuelve a la posición anterior (el historial guarda cómo estaba antes de moverlo)
    inPaneCtx(d, () => applyDMove(d, pt)); updateDrawUI(); scheduleRender();
  }
  else if (gest.mode === 'handle') {
    const arr = getDrawings(), d = arr.find(x => x.id === selectedId); if (!d) return;
    const s = d.pane ? inPaneCtx(d, () => { const i = Math.round(IDX(pt.x)); return {t: timeOfIdx(i), p: PRICE(pt.y)}; }) : snapPoint(pt); if (!s) return;
    if (gest.handle === 'z') { const A = d.pane ? inPaneCtx(d, () => px(d.a)) : px(d.a), v = clamp(Math.max(pt.x - A.x, pt.y - A.y) - 6, 9, 120) / 15; d.o = CCTDrawCfg.set(d, 'sz', Math.round(v * 20) / 20) || undefined; if (!d.o) delete d.o; }
    else if (gest.handle === 's' && (d.type === 'long' || d.type === 'short')) { const dir = Math.sign(d.b.p - d.a.p) || 1, p = dir > 0 ? Math.min(s.p, d.a.p - 1e-9 * Math.abs(d.a.p)) : Math.max(s.p, d.a.p + 1e-9 * Math.abs(d.a.p)); d.sp = p; }
    else if (d.type === 'horizontal') d.a = {t: d.a.t, p: s.p}; else if (d.type === 'vertical') d.a = {t: s.t, p: d.a.p}; else if (/^p\d+$/.test(gest.handle) && d.pts) { d.pts[+gest.handle.slice(1)] = s; d.a = d.pts[0]; } else d[gest.handle] = s;
    scheduleRender();
  }
  else if (gest.mode === 'scaleY') { // arriba = agrandar · abajo = achicar
    const f = clamp(Math.exp(-(e.clientY - gest.y0) / 160), .05, 25), c = (gest.min0 + gest.max0) / 2, half = (gest.max0 - gest.min0) / 2 / f;
    priceMan = {min: c - half, max: c + half}; updateAutoBtn(); scheduleRender();
  }
  else if (gest.mode === 'scaleP') { // arriba = agrandar · abajo = achicar
    const q = gest.pane, f = clamp(Math.exp(-(e.clientY - gest.y0) / 140), .1, 20), c = (q.min0 + q.max0) / 2, half = (q.max0 - q.min0) / 2 / f;
    paneMan[q.key] = {min: c - half, max: c + half}; scheduleRender();
  }
  else if (gest.mode === 'scaleX') { // derecha = más grande · izquierda = más chico
    const f = clamp(Math.exp((e.clientX - gest.x0) / 180), .1, 12); visible = clamp(gest.vis0 / f, 15, VIS_MAX); scheduleRender();
  }
  else if (gest.mode === 'pan') {
    if (gest.inPane) { const q = gest.inPane, dyPx = e.clientY - gest.y0, dxPx = e.clientX - gest.x0; if (gest.paneMoved || (Math.abs(dyPx) > 8 && Math.abs(dyPx) >= Math.abs(dxPx) * .6) || Math.abs(dyPx) > 36) { const dy = dyPx / q.H * (q.max0 - q.min0); paneMan[q.key] = {min: q.min0 + dy, max: q.max0 + dy}; gest.paneMoved = q.key; } } // dentro de un oscilador: arriba/abajo mueve su rango y a los lados se desplaza el gráfico, igual que en las velas (todos los osciladores)
    const p0 = pan; pan = gest.pan0 + (e.clientX - gest.x0) / geo.step; const tn = performance.now(); if (gest.tl) { const dt = tn - gest.tl; if (dt > 0) gest.vel = .6 * (gest.vel || 0) + .4 * ((pan - p0) / dt); } gest.tl = tn;
    if (priceMan && !gest.inPane) { if (gest.pm0 == null) gest.pm0 = {min: priceMan.min, max: priceMan.max}; const dy = (e.clientY - gest.y0) / geo.plotH * (gest.pm0.max - gest.pm0.min); priceMan = {min: gest.pm0.min + dy, max: gest.pm0.max + dy}; } // con escala manual también se mueve en vertical
    scheduleRender();
  }
  else if (drawTool && gest.moved && !ONEPT.includes(drawTool) && !MULTI[drawTool]) { preview = pending2 ? {a: pending2.a, b: pending2.b, c: snapPoint(pt)} : {a: gest.start, b: snapPoint(pt)}; scheduleRender(); }
});
function endPointer(e, cancelled) {
  const had = ptrs.delete(e.pointerId);
  if (pinch) { if (ptrs.size < 2) pinch = null; if (!ptrs.size) gest = null; return; }
  if (!had || !gest || e.pointerId !== gest.id) return;
  const gs = gest; gest = null; clearTimeout(gs.timer);
  if (RP.picking() && !cancelled && !gs.moved && gs.mode !== 'ignore') { cross = null; RP.pickAt(local(e).x); return; } // un toque elige dónde empieza la repetición; arrastrar sigue moviendo el gráfico
  if (gs.mode === 'ignore') return;
  if (!cancelled && e.pointerType !== 'mouse' && gs.mode === 'pending' && !gs.moved && !drawTool && gripTap(local(e))) return; // toque en el borde de un panel: lo selecciona
  if (gs.mode === 'brush') { const live = brushLive, pk = brushPK; brushLive = null; brushPK = null; if (!cancelled) commitBrush(live, pk); scheduleRender(); return; }
  if (cancelled) { cross = null; preview = null; scheduleRender(); return; }
  if (gs.mode === 'cross') { cross = null; scheduleRender(); return; }
  if (gs.mode === 'trbtn' && gs.tr.sim) { const q = gs.tr; if (!gs.moved) { const k = 'gz|' + q.id + '|' + q.kind; if (q.act === 'more') trOpen = trOpen === k ? '' : k; else { trOpen = ''; CCTSim.act(q.id, q.kind, q.act); } scheduleRender(); } return; } // simulador
  if (gs.mode === 'trbtn') { const q = gs.tr; if (!gs.moved && window.CCTTrade) { if (q.act === 'more') { const k = q.id + '|' + q.kind; trOpen = trOpen === k ? '' : k; scheduleRender(); return; } trOpen = ''; if (q.act === 'x') CCTTrade.xLine(q.id, q.kind); else if (q.act === 'addtp') CCTTrade.addTpSl(q.id, 'tp'); else if (q.act === 'addsl') CCTTrade.addTpSl(q.id, 'sl'); } return; }
  if (gs.mode === 'trmove') { const d = trDrag; trDrag = null; if (d && d.sim) { if (gs.moved && d.p != null) CCTSim.move(d.id, d.kind, d.p); scheduleRender(); return; } if (gs.moved && d && d.p != null && window.CCTTrade) CCTTrade.moveLine(d.id, d.kind, d.p); else scheduleRender(); return; }
  if (gs.mode === 'almove') { if (gs.moved && gs.al.p != null) askMoveAlert(gs.al.id, gs.al.p); else { alDrag = null; scheduleRender(); } return; }
  if (gs.mode === 'handle') { save(); render(); return; }
  if (gs.mode === 'dmove') { if (gs.moved) { save(); updateDrawUI(); render(); return; } selectedId = gs.picked ? gs.dm.id : ((x => x ? inPaneCtx(x, () => distToDrawing(x, local(e))) ?? 1e9 : 1e9)(getDrawings().find(x => x.id === gs.dm.id)) < 13 ? selectedId : null); updateDrawUI(); render(); return; }
  if (gs.paneMoved) savePaneMan(gs.paneMoved);
  if (gs.mode === 'scaleP') { if (gs.moved) savePaneMan(gs.pane.key); if (!gs.moved) { const now = Date.now(); if (now - lastAxisTap < 320) { lastAxisTap = 0; delete paneMan[gs.pane.key]; savePaneMan(gs.pane.key); render(); } else lastAxisTap = now; } return; } // doble toque = escala automática
  if (gs.mode === 'scaleY' || gs.mode === 'scaleX') {
    if (!gs.moved) { const now = Date.now(); if (now - lastAxisTap < 320) { lastAxisTap = 0; if (gs.mode === 'scaleY') { priceMan = null; updateAutoBtn(); } else visible = defaultVisible(); render(); } else lastAxisTap = now; }
    return;
  }
  if (gs.mode === 'pan') { if (!cancelled && gs.vel && performance.now() - (gs.tl || 0) < 90) inertia(gs.vel); return; }
  if (!geo) return;
  const pt = local(e);
  if (drawTool && MULTI[drawTool]) {
    const q = snapPoint(pt), last = multi[multi.length - 1];
    if (last) { const A = px(last), B = px(q); if (Math.hypot(A.x - B.x, A.y - B.y) < (pathReady() ? 14 : 8)) { if (pathReady()) commitMulti(); return; } }
    multi.push(q); if (multi.length >= MULTI[drawTool].n) commitMulti(); else { updateDrawUI(); scheduleRender(); }
    return;
  }
  if (drawTool) {
    if (pending2) { const {a, b} = pending2; pending2 = null; preview = null; commitDrawing(a, b, snapPoint(pt)); return; }
    if (ONEPT.includes(drawTool)) { commitDrawing(snapPoint(pt)); return; }
    if (gs.moved && !pending) { preview = null; commitDrawing(gs.start, snapPoint(pt)); return; }
    if (!pending) { pending = gs.start; updateDrawUI(); scheduleRender(); return; }
    const a = pending; pending = null; commitDrawing(a, snapPoint(pt)); return;
  }
  // toque simple: doble toque ajusta; un toque selecciona/deselecciona un dibujo
  const now = Date.now();
  if (lastTap && now - lastTap.t < 300 && Math.hypot(pt.x - lastTap.x, pt.y - lastTap.y) < 24) { lastTap = null; const ah = hitTest(pt) ? null : alertHit(pt, e); if (ah) { selAlertId = ah.id; openAlertDialog({edit: ah}); render(); return; } fit(); return; } // doble toque sobre una alerta = editarla
  lastTap = {t: now, x: pt.x, y: pt.y};
  const hit = hitTest(pt), ah = hit ? null : alertHit(pt, e);
  if (ah) { const first = selAlertId !== ah.id; selAlertId = ah.id; selectedId = null; updateDrawUI(); render(); if (first && !alHinted) { alHinted = true; toast('Arrastra la línea para mover la alerta · doble clic para editarla'); } return; }
  selAlertId = null; selectedId = hit ? hit.id : null; updateDrawUI(); render();
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && selAlertId && !alConfirm && !document.querySelector('.cfg-overlay')) { selAlertId = null; scheduleRender(); } });
area.addEventListener('pointerup', e => endPointer(e, false));
area.addEventListener('pointercancel', e => endPointer(e, true));
/* ───────── Clic derecho mantenido: zoom libre y fluido (como en OpenMarket) ─────────
   Clic derecho normal = el menú de siempre. Si lo MANTIENES presionado (o lo arrastras), aparece una mira en ese punto y unas esquinas:
   a la derecha/izquierda acercas o alejas las velas, arriba/abajo estiras o encoges el precio, siempre alrededor del punto donde presionaste.
   El zoom sigue al ratón con suavizado (a la frecuencia de la pantalla); en modo Ligero va directo. */
let rz = null, rzSkipMenu = 0, rzRaf = 0;
const RZ_SKIP = '.chart-controls,.draw-hint,.leg-row,.pbar,.pbar-pop,.pbar-hidden,.leg-toggle,.favbar,.fav-fab,.brand-fab,.wl-add-fab,.al-confirm,.chart-label,button';
function rzOverlay() {
  let o = document.getElementById('rzOv'); if (o) return o;
  o = document.createElement('div'); o.id = 'rzOv'; o.className = 'rz-ov'; o.setAttribute('aria-hidden', 'true');
  o.innerHTML = '<i class="rz-c tl"></i><i class="rz-c tr"></i><i class="rz-c bl"></i><i class="rz-c br"></i><svg class="rz-a" viewBox="0 0 24 24" width="26" height="26"><path d="M12 1Q12.9 11.1 23 12Q12.9 12.9 12 23Q11.1 12.9 1 12Q11.1 11.1 12 1Z" fill="currentColor"/></svg><svg class="rz-p" viewBox="0 0 24 24" width="15" height="15"><path d="M12 4v16M4 12h16" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  document.body.appendChild(o); return o;
}
function rzPaint() {
  if (!rz || !geo) return; const o = rzOverlay(), r = $('#priceCanvas').getBoundingClientRect(), fxE = rz.vis0 / visible, fy = rz.yUsed ? rz.fy : 1;
  const L = geo.left, T = geo.plotTop, W = geo.plotW, H = geo.plotH, m = 10;
  let x1 = rz.ax - (rz.ax - L) * fxE, x2 = x1 + W * fxE, y1 = rz.ay - (rz.ay - T) * fy, y2 = y1 + H * fy; // dónde queda la vista que tenías al presionar
  x1 = Math.max(L + m, x1); x2 = Math.min(L + W - m, x2); y1 = Math.max(T + m, y1); y2 = Math.min(T + H - m, y2);
  o.style.left = r.left + 'px'; o.style.top = r.top + 'px'; o.style.width = r.width + 'px'; o.style.height = r.height + 'px';
  o.style.setProperty('--x1', x1 + 'px'); o.style.setProperty('--x2', x2 + 'px'); o.style.setProperty('--y1', y1 + 'px'); o.style.setProperty('--y2', y2 + 'px');
  o.style.setProperty('--ax', rz.ax + 'px'); o.style.setProperty('--ay', rz.ay + 'px'); o.style.setProperty('--px', rz.cx + 'px'); o.style.setProperty('--py', rz.cy + 'px');
}
function rzApply() {
  const n = candles.length; if (!n || !geo) return;
  const V = clamp(rz.vis0 / rz.fx, 15, VIS_MAX), step = geo.plotW / V, start = rz.iA + .5 - (rz.ax - geo.left) / step;
  visible = V; pan = n - (start + V);
  if (rz.yUsed) { const range = (rz.pr0.max - rz.pr0.min) / rz.fy, u = (rz.ay - geo.plotTop) / geo.plotH, max = rz.pA + u * range; priceMan = {min: max - range, max}; updateAutoBtn(); }
  render(); rzPaint();
}
function rzLoop() {
  cancelAnimationFrame(rzRaf); let last = performance.now();
  const step = now => { if (!rz) { rzRaf = 0; return; } const dt = Math.min(48, now - last); last = now;
    const k = REDUCED ? 1 : 1 - Math.pow(.00002, dt / 1000);
    rz.fx += (rz.tx - rz.fx) * k; rz.fy += (rz.ty - rz.fy) * k; rzApply();
    const settled = Math.abs(rz.tx - rz.fx) < 1e-4 && Math.abs(rz.ty - rz.fy) < 1e-4;
    if (rz.done && settled) { rzEnd(true); return; } rzRaf = requestAnimationFrame(step); };
  rzRaf = requestAnimationFrame(step);
}
function rzStart() {
  if (!rz || rz.on) return; rz.on = true; clearTimeout(rz.timer); cross = null; area.classList.add('rz-on');
  const o = rzOverlay(); rzPaint(); requestAnimationFrame(() => o.classList.add('show')); if (navigator.vibrate) try { navigator.vibrate(8); } catch {}
  rzLoop();
}
function rzEnd(finished) {
  cancelAnimationFrame(rzRaf); rzRaf = 0; area.classList.remove('rz-on');
  const o = document.getElementById('rzOv'); if (o) { o.classList.remove('show'); setTimeout(() => { if (!rz) o.remove(); }, 260); }
  rz = null; if (finished) scheduleRender();
}
area.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || e.button !== 2 || !geo || !candles.length || e.target.closest(RZ_SKIP)) return;
  const pt = local(e); if (pt.x < geo.left || pt.x > geo.left + geo.plotW || pt.y < geo.plotTop || pt.y > geo.plotTop + geo.plotH) return;
  e.stopImmediatePropagation(); stopMotion(); if (rz) rzEnd(false);
  try { area.setPointerCapture(e.pointerId); } catch {}
  rz = {id: e.pointerId, x0: e.clientX, y0: e.clientY, ax: pt.x, ay: pt.y, cx: pt.x, cy: pt.y, on: false, done: false, vis0: visible, iA: IDX(pt.x), pA: PRICE(pt.y), pr0: {min: geo.min, max: geo.max}, fx: 1, fy: 1, tx: 1, ty: 1, yUsed: false, menu: null};
  rz.timer = setTimeout(rzStart, 230);
}, true);
area.addEventListener('pointermove', e => {
  if (!rz || e.pointerId !== rz.id) return; e.stopImmediatePropagation();
  const dx = e.clientX - rz.x0, dy = e.clientY - rz.y0, pt = local(e); rz.cx = pt.x; rz.cy = pt.y;
  if (!rz.on) { if (Math.hypot(dx, dy) > 5) rzStart(); else return; }
  rz.tx = clamp(Math.exp(dx / 190), .04, 26); if (Math.abs(dy) > 4) rz.yUsed = true; rz.ty = clamp(Math.exp(-dy / 190), .05, 25);
  rzPaint();
}, true);
const rzUp = e => {
  if (!rz || e.pointerId !== rz.id) return; e.stopImmediatePropagation(); clearTimeout(rz.timer); try { area.releasePointerCapture(e.pointerId); } catch {}
  if (rz.on) { rzSkipMenu = performance.now() + 450; rz.done = true; if (!rzRaf) rzEnd(true); return; }
  const mn = rz.menu; rz = null;
  if (mn) { const t = document.elementFromPoint(mn.x, mn.y) || area; t.dispatchEvent(new MouseEvent('contextmenu', {bubbles: true, cancelable: true, clientX: mn.x, clientY: mn.y, button: 2})); } // Linux/Mac: el menú se pidió al presionar; sale al soltar si no hubo zoom
};
area.addEventListener('pointerup', rzUp, true); area.addEventListener('pointercancel', rzUp, true);
area.addEventListener('contextmenu', e => {
  if (rz) { e.preventDefault(); e.stopImmediatePropagation(); if (!rz.on) rz.menu = {x: e.clientX, y: e.clientY}; return; }
  if (performance.now() < rzSkipMenu) { e.preventDefault(); e.stopImmediatePropagation(); } // Windows: el menú llega al soltar; tras un zoom no sale
}, true);
function startPinch() {
  if (gest) clearTimeout(gest.timer); gest = null; cross = null; preview = null; brushLive = null; brushPK = null;
  const [a, b] = [...ptrs.values()], r = $('#priceCanvas').getBoundingClientRect(), cx = (a.x + b.x) / 2 - r.left;
  pinch = {d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, v0: visible, idx: IDX(cx)};
}
function doPinch() {
  const [a, b] = [...ptrs.values()], r = $('#priceCanvas').getBoundingClientRect(), cx = (a.x + b.x) / 2 - r.left;
  const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
  visible = clamp(pinch.v0 * pinch.d0 / d, 15, VIS_MAX);
  const step = geo.plotW / visible, start = pinch.idx + .5 - (cx - geo.left) / step;
  pan = candles.length - (start + visible); scheduleRender();
}
area.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || !geo) return;
  if (ptrs.has(e.pointerId)) { if (cross && gest && gest.mode !== 'cross') { cross = null; scheduleRender(); } return; }
  cross = local(e); { const ah = !drawTool && alertHit(cross, e), th = !drawTool && window.CCTSim && CCTSim.on() && trHit.filter(q => q.sim), tb = th && th.find(q => !q.line && cross.x >= q.x && cross.x <= q.x + q.w && cross.y >= q.y && cross.y <= q.y + q.h), tl = th && !tb && th.find(q => q.line && Math.abs(q.yy - cross.y) <= 6 && cross.x < geo.w - geo.right), cu = tb ? (tb.act === 'drag' ? 'ns-resize' : tb.act === 'sel' ? '' : 'pointer') : tl ? 'ns-resize' : ah ? (ah.id === selAlertId ? 'ns-resize' : 'pointer') : ''; if (area.style.cursor !== cu) area.style.cursor = cu; }
  scheduleRender();
});
area.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ptrs.size && cross) { cross = null; scheduleRender(); } });
area.addEventListener('wheel', e => { // zoom proporcional al giro: la rueda del ratón da el mismo paso de siempre y el trackpad (muchos pasos pequeños) ya no salta ni se acelera
  e.preventDefault(); cancelAnimationFrame(inertiaRaf); const base = glideT && glideT.visible != null ? glideT.visible : visible;
  const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1), f = Math.exp(clamp(px, -240, 240) * (e.ctrlKey ? .01 : .00113)); // ctrlKey = pellizco en el trackpad
  glide({visible: clamp(base * f, 15, VIS_MAX)}); }, {passive: false});
function fit() { priceMan = null; updateAutoBtn(); glide({visible: defaultVisible(), pan: 0}); }
function updateAutoBtn() { const b = $('#autoScale'); if (b) b.hidden = !priceMan; }
$('#autoScale').onclick = () => { priceMan = null; updateAutoBtn(); render(); };
$('#zoomIn').onclick = () => glide({visible: clamp((glideT && glideT.visible != null ? glideT.visible : visible) / 1.3, 15, VIS_MAX)});
$('#zoomOut').onclick = () => glide({visible: clamp((glideT && glideT.visible != null ? glideT.visible : visible) * 1.3, 15, VIS_MAX)});

/* Clic derecho sobre el gráfico (como en TradingView): Restablecer gráfico = vuelve el zoom, el desplazamiento y la escala de precio a su tamaño original (las alturas de los paneles se quedan como las dejaste) */
function resetChart() {
  priceMan = null; paneMan = {_k: state.symbol + '|' + state.interval}; paneManSaved = {}; try { localStorage.removeItem('cct_paneMan_v1'); } catch {} // las alturas de los paneles se respetan: restablecer no las toca
  updateAutoBtn(); legSig = ''; glide({visible: defaultVisible(), pan: 0}); scheduleRender(); toast('Gráfico restablecido');
}
/* ───────── Diseños: guardar la configuración completa del gráfico (indicadores, colores, orden, fondo, tamaños…) y aplicarla en cualquier gráfico ─────────
   Los diseños viajan en el estado de la cuenta (state.designs). Los gráficos extra (iframes) leen la lista del gráfico principal y le piden los cambios por postMessage. */
function snapshotPaneSizes(previous) {
  const byMode = {...previous?.byMode};
  for (const [mode, profile] of Object.entries(state.ui.panes || {})) {
    if (profile.sizeTab === state.tab && profile.paneH) byMode[mode] = sanPaneSizes(profile);
  }
  byMode[paneMode] = {...byMode[paneMode], paneH: {...paneH}, paneScale};
  return {byMode, order: [...paneOrder]};
}
const designSnap = previous => ({indicators: {...state.indicators}, stdParams: structuredClone(state.stdParams || {}), stdHide: {...(state.stdHide || {})}, candleZ: {...(state.candleZ || {})}, pine: structuredClone(state.pine || []), chartStyle: {...(state.chartStyle || {})}, ctype: state.ctype, novaParams: structuredClone(state.novaParams || {}), novaSaved: state.novaSaved ? {...state.novaSaved} : null, pn: snapshotPaneSizes(previous)});
const designsStoreKey = () => uid ? `cct_mobile_v1_${uid}` : 'cct_mobile_v1';
const designsList = () => PANE ? sanDesigns(readLocal(designsStoreKey()).designs) : (state.designs || []);
function applyDesign(d, fromTab = false) {
  const sn = d.snap || {}, next = {...state}; for (const k of DESIGN_KEYS) if (k !== 'pn' && sn[k] !== undefined) next[k] = structuredClone(sn[k]);
  if (sn.candleZ === undefined && sn.indicators) next.candleZ = {}; // guardada antes de que existiera: las velas en su lugar de siempre
  if (sn.pn) {
    const panes = state.ui.panes || {}, pn = sn.pn;
    // Una pestaña antigua no indica en qué pantalla se guardó. Si ya existen ambas vistas, manda la medida propia.
    const legacy = !fromTab || (panes[paneMode] && !DEVS.some(k => k !== paneMode && panes[k]));
    const sizes = pn.byMode ? pn.byMode[paneMode] : legacy ? pn : null;
    next.ui = {...state.ui, panes: {...panes, [paneMode]: {...panes[paneMode], order: pn.order}}};
    if (sizes && !(fromTab && panes[paneMode]?.paneH)) setPaneSizes(next, sizes); // cambiar de pestaña no toca tus alturas; una plantilla sí trae las suyas
  }
  applyState(next, true); syncUi(); // syncUi vuelca los tamaños y guarda (cuenta incluida)
  priceMan = null; legSig = ''; pineKey = ''; if (candles.length) { calcNova(); calcExtra(); } schedulePine(); scheduleRender();
}
function designsOp(m) { // en el gráfico principal: cambia la lista y guarda; en un gráfico extra: se lo pide al principal
  if (PANE) { try { parent.postMessage({cct: 'designs', ...m}, location.origin); } catch {} return; }
  let l = (state.designs || []).slice();
  if (m.op === 'add') l.push({id: 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: String(m.name || 'Plantilla').slice(0, 40), t: Date.now(), snap: m.snap});
  else if (m.op === 'del') l = l.filter(x => x.id !== m.id);
  else if (m.op === 'ren') l = l.map(x => x.id === m.id ? {...x, name: String(m.name || x.name).slice(0, 40)} : x);
  else if (m.op === 'upd') l = l.map(x => x.id === m.id ? {...x, t: Date.now(), snap: m.snap} : x);
  state.designs = sanDesigns(l); save(); persistLocal(); if (document.querySelector('.dz-back')) renderDesigns();
}
/* Código de los indicadores Nova Nexus PRO: ya no viaja en los archivos públicos de la página. Se descarga de tu cuenta (Firestore, colección «pro»)
   solo si tu cuenta tiene el plan Infinity; las reglas de Firestore lo niegan a cualquier otra. Vive solo en memoria (no se guarda en el dispositivo). */
function applyProCode(map) {
  let n = 0; for (const c of window.CCTCatalog || []) if (c.tier === 'pro' && !c.code && typeof map[c.id] === 'string' && map[c.id]) { c.code = map[c.id]; n++; }
  if (!n) return; scripts = withCatalog(scripts.filter(x => !x.builtin)); pineKey = ''; renderScripts(); renderIndicators(); countIndicators(); if (candles.length) schedulePine(); scheduleRender();
  if (!PANE) document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({cct: 'proCode', map}, location.origin); } catch {} });
}
function proMap() { const m = {}; for (const c of window.CCTCatalog || []) if (c.tier === 'pro' && c.code) m[c.id] = c.code; return m; }
async function loadProCode() {
  if (PANE || !db || !fbUser) return; const ids = (window.CCTCatalog || []).filter(c => c.tier === 'pro' && !c.code).map(c => c.id); if (!ids.length) return;
  const map = {}; for (const id of ids) { try { const sn = await db.collection('pro').doc(id).get(); if (sn.exists) map[id] = sn.data().code; } catch { return; } } // sin permiso = la cuenta no es Infinity
  applyProCode(map);
}
function proForget() { let n = 0; for (const c of window.CCTCatalog || []) if (c.tier === 'pro' && c.code) { c.code = ''; n++; } if (n) { scripts = withCatalog(scripts.filter(x => !x.builtin)); pineKey = ''; renderScripts(); renderIndicators(); scheduleRender(); } }
if (PANE) { window.addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.cct === 'proCode' && e.data.map) applyProCode(e.data.map); }); try { parent.postMessage({cct: 'proReq'}, location.origin); } catch {} }
else window.addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.cct === 'proReq') { const m = proMap(); if (Object.keys(m).length && e.source) try { e.source.postMessage({cct: 'proCode', map: m}, location.origin); } catch {} } });
window.CCT_proReload = () => loadProCode();
if (PANE) window.addEventListener('message', e => { if (e.origin === location.origin && e.data && e.data.cct === 'refresh') { closeWS(); loadCandles(true); fetchTicker(); } });
if (PANE) window.addEventListener('message', e => { // el principal configura este gráfico: plantilla (indicadores) y moneda
  if (e.origin !== location.origin || !e.data || e.data.cct !== 'paneSetup') return; const d = e.data;
  if (d.snap && typeof d.snap === 'object') { try { applyDesign({snap: d.snap}); } catch {} }
  if (typeof d.sym === 'string' && /^\^?[A-Za-z0-9_.:=&-]{1,40}(@[a-z]{2,12})?$/.test(d.sym) && d.sym !== state.symbol) { state.symbol = d.sym; save(); clearTransient(); closeWS(); candles = []; ind = {}; updateChartHeader(); loadCandles(); }
});
if (!PANE) window.addEventListener('message', e => { const m = e.data; if (e.origin !== location.origin || !m || m.cct !== 'designs' || !['add', 'del', 'ren', 'upd'].includes(m.op)) return; designsOp({op: m.op, id: typeof m.id === 'string' ? m.id : '', name: m.name, snap: m.snap}); });
function renderDesigns() {
  const box = document.querySelector('.dz-box .dz-list'); if (!box) return; const list = designsList();
  const cnt = d => Object.entries((d.snap || {}).indicators || {}).filter(([, v]) => v).length + ((d.snap || {}).pine || []).filter(p => p.on !== false).length;
  box.innerHTML = list.length ? list.map(d => `<div class="dz-row" data-id="${esc(d.id)}"><button class="dz-apply" data-a="apply" title="Aplicar esta plantilla al gráfico"><span class="dz-sw" style="background:${esc((d.snap.chartStyle || {}).bg || CHART_DEF.bg)}"><i style="background:${esc((d.snap.chartStyle || {}).up || CHART_DEF.up)}"></i><i style="background:${esc((d.snap.chartStyle || {}).down || CHART_DEF.down)}"></i></span><span class="dz-nm"><b>${esc(d.name)}</b><small>${cnt(d)} indicadores${d.t ? ' · ' + new Date(d.t).toLocaleDateString() : ''}</small></span></button><button class="dz-ic" data-a="upd" title="Actualizar con el gráfico actual">${SV('<path d="M4 12a8 8 0 0 1 14-5.3M20 4v4.5h-4.5M20 12a8 8 0 0 1-14 5.3M4 20v-4.5h4.5"/>', 16)}</button><button class="dz-ic" data-a="ren" title="Cambiar nombre">${SV('<path d="M4 20h4L19 9l-4-4L4 16z"/>', 16)}</button><button class="dz-ic dz-del" data-a="del" title="Borrar">${SV('<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>', 16)}</button></div>`).join('') : '<p class="dz-empty">Aún no tienes plantillas. Deja el gráfico como te gusta (fondo, indicadores, colores, orden) y toca «Guardar plantilla actual».</p>';
}
function openDesigns() {
  document.querySelectorAll('.dz-back').forEach(x => x.remove());
  const back = document.createElement('div'); back.className = 'dz-back';
  back.innerHTML = `<div class="dz-box" role="dialog" aria-label="Plantillas"><div class="dz-head"><b>Plantillas</b><button class="dz-x" data-a="close" aria-label="Cerrar">✕</button></div><p class="dz-note">Cada plantilla guarda todo el gráfico: fondo, colores, indicadores y sus ajustes, orden y tamaño de paneles. Tócala para aplicarla a este gráfico${PANE ? '' : ' (también a los que abras al lado)'}. Se guardan en tu cuenta.</p><div class="dz-list"></div><button class="dz-save" data-a="save">${SV('<path d="M12 5v14M5 12h14"/>', 16)}<span>Guardar plantilla actual</span></button></div>`;
  document.body.appendChild(back); renderDesigns();
  const close = () => { back.remove(); document.removeEventListener('keydown', esc2, true); }, esc2 = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esc2, true);
  const refresh = () => setTimeout(renderDesigns, PANE ? 300 : 0);
  back.addEventListener('click', e => {
    if (e.target === back) return close();
    const b = e.target.closest('[data-a]'); if (!b) return; const a = b.dataset.a, row = b.closest('.dz-row'), id = row && row.dataset.id, d = id && designsList().find(x => x.id === id);
    if (a === 'close') close();
    else if (a === 'save') { const n = (prompt('Nombre de la plantilla:', 'Plantilla ' + (designsList().length + 1)) || '').trim().slice(0, 40); if (!n) return; designsOp({op: 'add', name: n, snap: designSnap()}); refresh(); toast('Plantilla guardada'); }
    else if (a === 'apply' && d) { applyDesign(d); close(); toast('Plantilla aplicada: ' + d.name); }
    else if (a === 'upd' && d) { if (!confirm(`¿Reemplazar «${d.name}» con el gráfico actual?`)) return; designsOp({op: 'upd', id, snap: designSnap(d.snap.pn)}); refresh(); toast('Plantilla actualizada'); }
    else if (a === 'ren' && d) { const n = (prompt('Nombre de la plantilla:', d.name) || '').trim(); if (!n) return; designsOp({op: 'ren', id, name: n}); refresh(); }
    else if (a === 'del' && d) { vxAsk({title: '¿Borrar esta plantilla?', text: `«${d.name}»`, ok: 'Borrar', danger: true, always: true}).then(y => { if (y) { designsOp({op: 'del', id}); refresh(); } }); }
  });
}
{ const b = $('#designsBtn'); if (b) b.onclick = openDesigns; }
function copyText(txt, msg) {
  const ok = () => toast(msg || 'Copiado'), old = () => { const t = document.createElement('textarea'); t.value = txt; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); ok(); } catch { toast('No se pudo copiar'); } t.remove(); };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(ok, old); else old();
}
function alertAtPrice(price) { // abre el diálogo de alerta con el activo y el precio del clic ya puestos
  if (!(price > 0)) { toast('No se pudo leer el precio de ese punto'); return; }
  openAlertDialog({symbol: state.symbol, price});
}
area.addEventListener('contextmenu', e => {
  if (e.target.closest('.chart-label, .leg-row, button, .pop-menu, .favbar')) return;
  e.preventDefault(); document.querySelectorAll('.chart-ctx').forEach(x => x.remove());
  let ctxPrice = NaN; try { const q = local(e); if (geo && q.y >= 0) ctxPrice = +PRICE(q.y).toPrecision(8); } catch {}
  const m = document.createElement('div'); m.className = 'pop-menu chart-ctx';
  window.__ctxPrice = ctxPrice; const simCtx = !PANE && !!(window.CCTSim && CCTSim.on()); // con el simulador encendido, comprar/vender desde aquí es simulado
  m.innerHTML = `<button data-a="reset">${SV('<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4.5h4.5"/>', 16)}<span>Restablecer gráfico</span></button><button data-a="copyp">${SV('<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>', 16)}<span>Copiar precio ${fmt(ctxPrice)}</span></button>${PANE ? '' : `<button data-a="alertp">${SV('<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>', 16)}<span>Añadir alerta en ${fmt(ctxPrice)}</span></button>`}<i class="ctx-sep"></i>` // lo que más se usa, arriba
    + (window.CCTTrade && ctxPrice > 0 && !(RP.on() && !(window.CCTSim && CCTSim.on())) ? `<button data-a="trbuy" class="ctx-buy">${SV('<path d="M12 19V5M6 11l6-6 6 6"/>', 16)}<span>Comprar en ${fmt(ctxPrice)}${simCtx ? '<small class="ctx-sim">simulado</small>' : ''}</span></button><button data-a="trsell" class="ctx-sell">${SV('<path d="M12 5v14M6 13l6 6 6-6"/>', 16)}<span>Vender en ${fmt(ctxPrice)}${simCtx ? '<small class="ctx-sim">simulado</small>' : ''}</span></button>` : '') + `<button data-a="auto">${SV('<path d="M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4"/>', 16)}<span>Escala de precio automática</span></button><i class="ctx-sep"></i><button data-a="risk">${SV('<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 11h2M12 11h2M16 11v6M8 14h2M12 14h2M8 17h2M12 17h2"/>', 16)}<span>Calculadora de riesgo</span></button><button data-a="style">${SV('<circle cx="12" cy="12" r="9"/><circle cx="8.5" cy="10" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="7.5" r="1.2" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.2" fill="currentColor" stroke="none"/><path d="M12 21c-1.5 0-2-1.2-1.4-2.3.6-1.1.3-2.2-1-2.2H8"/>', 16)}<span>Aspecto del gráfico…</span></button>${!PANE ? `<button data-a="favbar">${I('star', 16)}<span>${FB.show ? 'Ocultar' : 'Mostrar'} barra de favoritos</span></button>` : ''}`;
  document.body.appendChild(m); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, e.clientX)) + 'px'; m.style.top = Math.max(8, Math.min(innerHeight - m.offsetHeight - 8, e.clientY)) + 'px';
  const close = () => { uxOut(m); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); }, away = ev => { if (!m.contains(ev.target)) close(); }, esc = ev => { if (ev.key === 'Escape') close(); };
  setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc, true); });
  m.onclick = ev => { const b = ev.target.closest('[data-a]'); if (!b) return; close(); if (b.dataset.a === 'trbuy' || b.dataset.a === 'trsell') { (simCtx ? CCTSim : CCTTrade).at(b.dataset.a === 'trbuy' ? 1 : -1, window.__ctxPrice); return; } if (b.dataset.a === 'risk') { const sel = curDraw(); openRisk(isPos(sel) ? sel : null, window.__ctxPrice); } else if (b.dataset.a === 'reset') resetChart(); else if (b.dataset.a === 'style') openChartStyle(); else if (b.dataset.a === 'copyp') copyText(String(ctxPrice), 'Precio copiado: ' + fmt(ctxPrice)); else if (b.dataset.a === 'alertp') alertAtPrice(ctxPrice); else if (b.dataset.a === 'favbar') setFavBar(!FB.show); else { priceMan = null; updateAutoBtn(); scheduleRender(); } };
});
function syncFullscreenLabel() {} // los botones Expandir y Ajustar ya no existen (se hace con el doble toque y el botón A)
const setPaneScale = v => { paneScale = Math.max(.6, Math.min(3, Math.round(v * 100) / 100)); savePaneH(); scheduleRender(); toast(`Altura de paneles ${Math.round(paneScale * 100)}%`); };

if (window.ResizeObserver) new ResizeObserver(() => { if (performance.now() - Math.max(gzAt, SG.at) > 160) scheduleRender(); /* al abrir el simulador ya se dibujó con su tamaño nuevo */ if (!deskMQ.matches && typeof placeFab === 'function') placeFab(); }).observe(area);
window.addEventListener('resize', scheduleRender);

/* ───────── Barra de progreso de la cuenta ─────────
   Una barra sencilla: la mitad es tu capital inicial; si ganas sube y se queda verde, si pierdes se vacía y pasa de verde a amarillo, naranja y rojo.
   El saldo lo escribes tú o llega solo desde tu exchange conectado (equity que lee Nexus Lens) mientras «Actualizar automático» esté activo. */
function acctInfo() {
  const A = state.acct || {}, ok = A.start > 0 && Number.isFinite(A.cur) && (A.cur > 0 || A.start > 0);
  if (!ok) return {ok: false, pct: 0, color: '', ratio: null, text: '—', tip: 'Saldo de la cuenta · toca para configurarlo'};
  const r = A.cur / A.start, hue = Math.round(clamp(r, 0, 1) * 120), fill = r <= 0.03 ? 6 : clamp(r / 2 * 100, 3, 100), ch = (r - 1) * 100;
  const usd = n => '$' + n.toLocaleString('en-US', {maximumFractionDigits: 2});
  return {ok: true, pct: fill, color: `hsl(${hue},${r >= 1 ? 62 : 78}%,${r >= 1 ? 46 : 50}%)`, ratio: r, text: (ch >= 0 ? '+' : '') + Math.round(ch) + '%', tip: `${usd(A.cur)} de ${usd(A.start)} · ${(ch >= 0 ? '+' : '') + ch.toFixed(1)}%`};
}
function renderAcct() {
  const i = acctInfo();
  for (const root of document.querySelectorAll('[data-acct-bar]')) {
    const f = root.querySelector('.ab-fill'), v = root.querySelector('.ab-val');
    root.classList.toggle('empty', !i.ok); root.classList.toggle('broke', i.ok && i.ratio <= 0.03);
    if (f) { f.style.setProperty('--ab-p', i.pct + '%'); f.style.background = i.color || 'transparent'; }
    if (v) { v.textContent = i.text; v.style.color = i.color || ''; }
    if (root.classList.contains('rr-btn')) root.dataset.tip = i.tip; else if (root.id === 'stAcct') root.title = i.tip;
  }
  const sub = $('#acctSub'); if (sub) sub.textContent = i.ok ? i.tip : 'Sin configurar. Pon tu capital inicial y tu saldo actual';
}
function openAcctDialog(anchor) {
  document.querySelectorAll('.acct-pop').forEach(x => x.remove());
  const A = state.acct || {}, m = document.createElement('div'); m.className = 'acct-pop';
  const I0 = acctInfo();
  m.innerHTML = `<b>Saldo de la cuenta</b><div class="ac-bar${I0.ok ? '' : ' empty'}" data-acct-bar><span class="st-track"><span class="ab-fill" style="--ab-p:${I0.pct}%;background:${I0.color || 'transparent'}"></span></span><span class="ab-val" style="color:${I0.color || ''}">${I0.text.replace(/[<&>]/g, '')}</span></div><small>${(I0.ok ? I0.tip : 'Sin configurar todavía.').replace(/[<&>]/g, '')} La mitad de la barra es tu capital inicial. Si ganas sube y se pone verde; si pierdes se vacía y pasa a amarillo, naranja y rojo. Úsala para cuidar tu stop loss.</small>
    <label>Capital inicial (USD)<input id="acStart" inputmode="decimal" value="${A.start || ''}" placeholder="1000"></label>
    <label>Saldo actual (USD)<input id="acCur" inputmode="decimal" value="${A.start ? A.cur : ''}" placeholder="1000"></label>
    <label class="ac-chk"><input id="acAuto" type="checkbox" ${A.auto !== false ? 'checked' : ''}><span>Actualizar automático desde tu exchange conectado (Nexus Lens)</span></label>
    <div class="ac-btns"><button class="small-button" data-ac="clear" type="button">Quitar</button><button class="small-button" data-ac="close" type="button">Cancelar</button><button class="primary" data-ac="ok" type="button">Guardar</button></div>`;
  document.body.appendChild(m);
  // desde el widget de Saldo (abajo del gráfico) el menú sale de ahí mismo, hacia arriba; desde Configuración o la barra derecha, donde estaba
  if (anchor && anchor.id === 'stAcct' && anchor.getClientRects().length) { const r = anchor.getBoundingClientRect(); m.classList.add('from-anchor'); m.style.right = 'auto'; m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px'; m.style.bottom = (innerHeight - r.top + 10) + 'px'; }
  const num = v => { const n = parseFloat(String(v).replace(/[^0-9.,-]/g, '').replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : NaN; };
  const close = () => { uxOut(m); document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', esc, true); }, away = e => { if (!m.contains(e.target) && !e.target.closest('[data-acct-open]')) close(); }, esc = e => { if (e.key === 'Escape') close(); };
  setTimeout(() => { document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', esc, true); const f = $('#acStart'); if (f) f.focus(); });
  m.onclick = e => {
    const b = e.target.closest('[data-ac]'); if (!b) return;
    if (b.dataset.ac === 'close') return close();
    if (b.dataset.ac === 'clear') { state.acct = {start: 0, cur: 0, auto: true}; save(); renderAcct(); return close(); }
    const st = num($('#acStart').value); let cu = num($('#acCur').value);
    if (!(st > 0)) { toast('Escribe tu capital inicial en dólares'); return; }
    if (!Number.isFinite(cu)) cu = st;
    state.acct = sanAcct({start: st, cur: cu, auto: $('#acAuto').checked, ex: $('#acAuto').checked ? 'yes' : 'no'}); save(); renderAcct(); close(); toast('Barra de la cuenta actualizada');
  };
}
document.addEventListener('click', e => { const a = e.target.closest('[data-acct-open]'); if (a) { e.preventDefault(); openAcctDialog(a); } });
window.addEventListener('message', e => { // Nexus Lens (lens.js) avisa el equity de tu exchange conectado
  if (e.origin !== location.origin || !e.data || e.data.cct !== 'equity') return;
  const v = +e.data.value; if (!Number.isFinite(v) || v < 0 || !state.acct || state.acct.auto === false || state.acct.ex !== 'yes') return;
  const A = state.acct; if (A.cur === Math.round(v * 100) / 100 && A.start > 0) return;
  state.acct = sanAcct({start: A.start > 0 ? A.start : v, cur: v, auto: true}); save(); renderAcct();
});
renderAcct();

/* ───────── Configuración: preferencias, notificaciones y acerca de ───────── */
function setPref(k, v, sub) { // guarda una preferencia, la manda a la cuenta y repinta lo que depende de ella
  const n = JSON.parse(JSON.stringify(PR)); if (sub) n.n[k] = v; else n[k] = v; PR = CCTPrefs.sanitize(n);
  syncUi(); renderPrefs(); try { renderCustom(); } catch {} try { render(); renderWatch(); updateChartHeader(); renderAlerts(); renderMoveAlerts(); } catch {}
  if (sub && k === 'discord') { try { window.CCTBotLabSave && CCTBotLabSave(); } catch {} try { window.CCTPushSync && CCTPushSync(); } catch {} } // el cambio llega al servidor y a los bots enseguida
}
function renderPrefs() {
  const pb = $('#prefsBox'), nb = $('#notifBox'), ab = $('#aboutBox'); if (!pb || !nb || !ab) return; alTabCount();
  const seg = (k, cur, opts) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button type="button" data-pk="${k}" data-v="${v}" aria-pressed="${String(cur) === String(v)}">${t}</button>`).join('')}</div>`;
  const row = (t, sm, ctl) => `<div class="pref-row"><div class="pref-l"><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</div><div class="pref-c">${ctl}</div></div>`;
  const sw = (id, on, t, sm) => row(t, sm, `<button type="button" class="toggle${on ? ' on' : ''}" data-sw="${id}" role="switch" aria-checked="${!!on}" aria-label="${t}"></button>`);
  const t0 = Date.UTC(2026, 10, 4, 15, 5), ex = `${CCTPrefs.full(t0, PR)} · ${CCTPrefs.formatPrice(67890.1234, PR)}`;
  pb.innerHTML = `<div class="pref-list">`
    + row('Zona horaria', 'Para la hora del gráfico', `<select class="pref-sel" data-pk="tz" aria-label="Zona horaria">${CCTPrefs.TZ.map(([v, t]) => `<option value="${v}" ${PR.tz === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`)
    + row('Hora', '', seg('clock', PR.clock, [['24', '24 h'], ['12', '12 h']]))
    + row('Fecha', '', seg('date', PR.date, [['dmy', 'D/M'], ['mdy', 'M/D'], ['iso', 'ISO']]))
    + row('Decimales', 'En precios', seg('dec', PR.dec, [['auto', 'Auto'], [0, '0'], [2, '2'], [4, '4'], [6, '6'], [8, '8']]))
    + row('Separadores', '', seg('sep', PR.sep, [['en', '1,234.5'], ['es', '1.234,5'], ['sp', '1 234,5'], ['none', '1234.5']]))
    + row('Símbolo', 'Delante del precio', seg('sym', PR.sym, [['', 'Ninguno'], ['$', '$'], ['US$', 'US$']]))
    + `<div class="pref-ex" aria-live="polite">${esc(ex)}</div></div>`;
  const soundOn = PR.sound !== 'off', ico = (c, d) => `<span class="sg-ic" style="--c:${c}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg></span>`;
  const irow = (ic, t, sm, ctl, cls) => `<div class="pref-row${cls ? ' ' + cls : ''}">${ic}<div class="pref-l"><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</div><div class="pref-c">${ctl}</div></div>`;
  const tg = (id, on, t) => `<button type="button" class="toggle${on ? ' on' : ''}" data-sw="${id}" role="switch" aria-checked="${!!on}" aria-label="${t}"></button>`;
  const tg2 = (id, on, t) => `<button type="button" class="toggle${on ? ' on' : ''}" data-sw2="${id}" role="switch" aria-checked="${!!on}" aria-label="${t}"></button>`; // preferencias «on/off» de primer nivel
  const mOn = window.VortexPush ? VortexPush.master : soundOn, M = state.moveAlerts || {on: true, pct: 2}, S = state.scrPush || {};
  const near = MOVE_LEVELS.reduce((a, l) => Math.abs(l[0] - M.pct) < Math.abs(a[0] - M.pct) ? l : a), sub = 'pref-sub';
  /* Avisos, en tres pasos que se despliegan: 1) activar (arriba, push.js) → 2) qué te avisamos → 3) dónde (VORTEX o Discord).
     Cada tipo de aviso se enciende UNA vez aquí; en Discord solo se filtra cuáles de esos van también para allá. */
  const D0 = (() => { try { return (window.CCT_discordStore && CCT_discordStore.get()) || {}; } catch { return {}; } })(), dOn = D0.on || {}, dc = !!PR.n.discord, appOn = PR.n.app !== false;
  const step = (n, t, sm) => `<div class="nt-step"><span class="nt-num">${n}</span><div><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</div></div>`;
  const KINDS = [['price', 'Alertas de precio', PR.n.price !== false], ['ind', 'Alertas de indicador', PR.n.ind !== false], ['move', 'Movimientos bruscos', !!M.on], ['bots', 'Mis bots', PR.n.bots !== false]];
  const dcKinds = KINDS.filter(k => k[2]);
  const qq = PR.quiet || {on: false, from: '23:00', to: '07:00'};
  nb.innerHTML = !mOn ? `<div class="nt-closed"><p>Enciende <b>Activar notificaciones</b> y aquí se despliegan las opciones: qué quieres que te avisemos y dónde (en VORTEX o en Discord).</p>${dc ? '<small>Discord sigue recibiendo tus avisos aunque este dispositivo tenga las notificaciones apagadas.</small>' : ''}</div>`
    : `<div class="nt-reveal">`
    + step(1, 'Qué te avisamos', 'Elige una sola vez qué avisos quieres recibir')
    + `<div class="pref-list">`
    + irow(ico('#548fff', '<path d="M4 17l5-5 4 3 7-8"/><path d="M15 7h5v5"/>'), 'Alertas de precio', 'Cuando el precio toca tu nivel', tg('price', PR.n.price !== false, 'Alertas de precio'))
    + irow(ico('#b07cff', '<path d="M5 4v16M5 14c3-6 6 2 9-4s4-2 5-3"/>'), 'Alertas de indicador', 'Señales de tus indicadores al cerrar la vela', tg('ind', PR.n.ind !== false, 'Alertas de indicador'))
    + irow(ico('#f5b942', '<path d="M3 17l6-6 4 4 8-8"/><circle cx="21" cy="7" r="1.6" fill="currentColor"/><path d="M3 21h18"/>'), 'Mis trades abiertos', 'Ganancia, pérdida, TP, SL y liquidación de tus posiciones', tg('trade', PR.n.trade !== false, 'Mis trades abiertos'))
    + (PR.n.trade !== false ? irow('<span class="sg-ic pref-ind" aria-hidden="true"></span>', 'Avisar cada', 'Escalón de ganancia o pérdida (ROE)', `<select id="tradeStep" class="pref-sel" aria-label="Avisar cada">${(window.CCTTradeWatch ? CCTTradeWatch.STEPS : [10]).map(v => `<option value="${v}" ${(window.CCTTradeWatch ? CCTTradeWatch.step() : 10) === v ? 'selected' : ''}>±${v} %</option>`).join('')}</select>`, sub + ' nt-in') : '')
    + irow(ico('#548fff', '<path d="M12 3 5 6v5.5c0 4.4 3 7.7 7 9.5 4-1.8 7-5.1 7-9.5V6z"/><path d="M9 12.5l2 2 4-4.5"/>'), 'Caja inteligente', 'Cuándo mover el stop o el objetivo de tus cajas Long/Short y de tu posición real', tg('smart', PR.n.smart !== false, 'Caja inteligente'))
    + (PR.n.smart !== false ? irow('<span class="sg-ic pref-ind" aria-hidden="true"></span>', 'Mover el stop en mi exchange solo', window.CCTExchange && CCTExchange.connected() ? (CCTExchange.canTrade() ? 'VORTEX mueve el stop loss de tu posición real por ti' : 'Necesita «Permitir operar en vivo» en tu exchange conectado; si no, solo te avisa') : 'Conecta tu exchange (con permiso de operar); si no, solo te avisa', tg('smartEx', !!PR.n.smartEx, 'Mover el stop en mi exchange'), sub + ' nt-in') : '')
    + irow(ico('#7c87ff', '<rect x="5" y="8" width="14" height="11" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/>'), 'Mis bots', 'Cuando un bot de Nova Bot Lab compra, vende o cierra', tg('bots', PR.n.bots !== false, 'Mis bots'))
    + irow(ico('#f06b79', '<path d="M3 12h4l2-6 4 12 2-6h6"/>'), 'Movimientos bruscos', 'Sube o cae fuerte en minutos · BTC, ETH, BNB, XRP y SOL', tg('move', !!M.on, 'Movimientos bruscos'))
    + (M.on ? irow('<span class="sg-ic pref-ind" aria-hidden="true"></span>', 'Sensibilidad', `También avisa si pasa ±${(M.pct * 2.5).toFixed(M.pct * 2.5 % 1 ? 1 : 0)} % en 1 hora`, `<select id="moveLvl" class="pref-sel" aria-label="Sensibilidad">${MOVE_LEVELS.map(l => `<option value="${l[0]}" ${l[0] === near[0] ? 'selected' : ''}>${l[1]}</option>`).join('')}</select>`, sub + ' nt-in') : '')
    + irow(ico('#c084fc', '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7.5"/>'), 'Grandes oportunidades', 'Nexus Pixel revisa el Screener, lo confirma con IA y te avisa', tg('radar', !!(window.CCTRadar && CCTRadar.on()), 'Grandes oportunidades'))
    + irow(ico('#20bf9f', '<path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M7 15l3-4 3 2 4-5"/>'), 'Señales del Screener', 'LONG, SHORT y RANGO del top 50', tg('scr', !!S.on, 'Señales del Screener'))
    + (S.on ? `<div class="pref-row pref-sub nt-in"><span class="sg-ic pref-ind" aria-hidden="true"></span><div class="pref-l"><b>Temporalidades</b><small>Al empezar cada hora y cada 4 horas</small></div><div class="pref-c nt-chips"><button type="button" class="nt-chip${S.h1 !== false ? ' on' : ''}" data-sw="scrH1" aria-pressed="${S.h1 !== false}">1h</button><button type="button" class="nt-chip${S.h4 !== false ? ' on' : ''}" data-sw="scrH4" aria-pressed="${S.h4 !== false}">4h</button></div></div>` : '')
    + `</div>`
    + step(2, 'Sonido', 'Cómo suenan tus avisos')
    + `<div class="pref-list">`
    + irow(ico('#f5a623', '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>'), 'Tono', '', `<select class="pref-sel" data-pk="tone" aria-label="Tono">${CCTPrefs.TONES.map(([v, t]) => `<option value="${v}" ${PR.tone === v ? 'selected' : ''}>${t}</option>`).join('')}</select><button type="button" class="pref-play" data-play aria-label="Probar sonido" title="Probar sonido"><svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg></button>`)
    + irow(ico('#38bdf8', '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>'), 'Volumen', `${PR.vol || 70} %`, `<input type="range" class="nt-range" id="ntVol" min="5" max="100" step="5" value="${PR.vol || 70}" aria-label="Volumen de los avisos">`)
    + irow(ico('#9aa7ba', '<rect x="7" y="3.5" width="10" height="17" rx="2.5"/><path d="M3.5 9v6M20.5 9v6"/>'), 'Vibración', 'En el celular', tg2('vib', PR.vib !== 'off', 'Vibración'))
    + irow(ico('#a98bff', '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'), 'Horario sin sonido', qq.on ? `De ${qq.from} a ${qq.to}: te avisamos en silencio` : 'Silencia los avisos de noche', tg2('quiet', qq.on, 'Horario sin sonido'))
    + (qq.on ? `<div class="pref-row pref-sub nt-in"><span class="sg-ic pref-ind" aria-hidden="true"></span><div class="pref-l"><b>Desde / hasta</b></div><div class="pref-c"><input type="time" class="nt-time" id="qFrom" value="${qq.from}" aria-label="Desde"><span class="nt-to">a</span><input type="time" class="nt-time" id="qTo" value="${qq.to}" aria-label="Hasta"></div></div>` : '')
    + `</div>`
    + step(3, 'Dónde te avisamos', 'Lo que elegiste arriba llega aquí')
    + `<div class="nt-dest">`
    + `<button type="button" class="nt-card${appOn ? ' on' : ''}" data-sw="app" aria-pressed="${appOn}"><span class="nt-card-ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19 12 4l7 15"/><path d="M8.2 12.6c2.4-1.1 5.2-1.1 7.6 0"/><path d="M18.6 3.4l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z" fill="currentColor"/></svg></span><b>VORTEX</b><small>Notificación, sonido y mensaje en la app</small><i class="nt-check" aria-hidden="true"></i></button>`
    + `<button type="button" class="nt-card dc${dc ? ' on' : ''}" data-sw="discord" aria-pressed="${dc}"><span class="nt-card-ic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 8.5c2.5-1 5.5-1 8 0M7.5 16c3 1.2 6 1.2 9 0"/><path d="M8.5 6 6 6.6C4.6 9.3 4 12 4.3 15.7 6 17 7.6 17.7 9 18l1-1.7M15.5 6l2.5.6c1.4 2.7 2 5.4 1.7 9.1-1.7 1.3-3.3 2-4.7 2.3l-1-1.7"/><circle cx="9.5" cy="12.5" r="1"/><circle cx="14.5" cy="12.5" r="1"/></svg></span><b>Discord</b><small>${D0.url ? 'A tu canal conectado' : 'Al canal #vortex'}</small><i class="nt-check" aria-hidden="true"></i></button>`
    + `</div>`
    + (dc ? `<div class="pref-list nt-dc nt-in"><div class="pref-row"><div class="pref-l"><b>Enviar a Discord solo…</b><small>${dcKinds.length ? 'Toca para elegir cuáles de tus avisos van también a Discord' : 'Enciende arriba algún aviso para enviarlo a Discord'}</small></div></div>`
        + (dcKinds.length ? `<div class="nt-chips nt-dc-chips">${dcKinds.map(([k, n]) => `<button type="button" class="nt-chip${dOn[k] !== false ? ' on' : ''}" data-dc="${k}" aria-pressed="${dOn[k] !== false}">${n}</button>`).join('')}</div>` : '')
        + `<div class="pref-row"><div class="pref-l"><b>${D0.url ? 'Tu canal de Discord' : 'Tu propio canal'}</b><small>${D0.url ? 'Conectado · cámbialo o prueba el envío' : 'Opcional: recibe tus avisos en un canal tuyo'}</small></div><div class="pref-c"><button type="button" class="pref-btn" id="alDiscord2">${D0.url ? 'Administrar' : 'Conectar'}</button></div></div>`
        + (D0.url ? `<div class="pref-row"><div class="pref-l"><b>Señales del Screener ahora</b><small>Mándalas a tu canal en este momento</small></div><div class="pref-c"><button type="button" class="pref-btn" id="dcNow1">1h</button><button type="button" class="pref-btn" id="dcNow4">4h</button></div></div>` : '')
        + `</div>` : '')
    + (!appOn && !dc ? `<p class="small-note nt-warn">Elige al menos un lugar: así como está no te llegará ningún aviso.</p>` : '')
    + `</div>`;
  const cl = window.CCT_CHANGELOG || [], cur = cl[0] || {v: '—', d: ''};
  ab.innerHTML = `<div class="about-card"><img data-app-icon class="about-ic" width="52" height="52" alt=""><div class="about-t"><svg class="brand-word wm-sm" viewBox="0 -1 160 45" role="img" aria-label="VORTEX"><g transform="rotate(-7 80 22)" fill="none" stroke-linecap="round"><path class="ring-back" d="M8 22A72 9 0 0 1 152 22"/></g><text x="80" y="29" text-anchor="middle">VORTEX</text><g transform="rotate(-7 80 22)" fill="none" stroke-linecap="round"><path class="ring-gap" d="M152 22A72 9 0 0 1 8 22"/><path class="ring-front" d="M152 22A72 9 0 0 1 8 22"/></g><path class="ring-star" d="M80 .6l1.55 3.75 3.75 1.55-3.75 1.55L80 11.2l-1.55-3.75-3.75-1.55 3.75-1.55z"/></svg><small>Powered by Nova Nexus</small><span class="about-v">Versión ${esc(cur.v)} <span id="buildNo"></span></span></div></div>`
    + instBtnHtml()
    + `<button type="button" class="about-inst" id="aboutTour" data-vx-tour><span class="ai-ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M10 8.5v7l5.5-3.5z" fill="currentColor" stroke="none"/></svg></span><span class="ai-t"><b>Ver recorrido</b><small>La guía interactiva de todas las funciones de VORTEX</small></span></button>`
    + `<div class="sg-label">Novedades</div><div class="cl-list">${cl.map((r, i) => `<details class="cl-ver"${i === 0 ? ' open' : ''}><summary><span class="cl-v">${esc(r.v)}</span><span class="cl-h"><b>${esc(r.t || 'Versión ' + r.v)}</b><small>${esc(r.d)}</small></span>${i === 0 ? '<span class="cl-new">Nuevo</span>' : ''}<svg class="cl-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><ul>${r.items.map(it => `<li>${esc(it)}</li>`).join('')}</ul>${r.demo ? `<button type="button" class="pref-btn cl-demo" data-nov="${esc(r.demo)}">Ver la demostración</button>` : ''}</details>`).join('')}</div>`;
  if (window.CCTAppIcons) try { CCTAppIcons.apply(CCTAppIcons.selected); } catch {}
  if (window.caches && caches.keys) caches.keys().then(k => { const m = k.map(x => /^cct-shell-v(\d+)$/.exec(x)).filter(Boolean).map(x => +x[1]).sort((a, b) => b - a)[0]; const e = $('#buildNo'); if (e && m) e.textContent = '· compilación ' + m; }).catch(() => {});
}
{
  const onClick = e => {
    const b = e.target.closest('[data-pk]'); if (b && b.tagName === 'BUTTON') { const v = b.dataset.v; setPref(b.dataset.pk, /^\d+$/.test(v) ? +v : v); return; }
    const w2 = e.target.closest('[data-sw2]');
    if (w2) { const k = w2.dataset.sw2; if (k === 'quiet') setPref('quiet', {...(PR.quiet || {}), on: !(PR.quiet && PR.quiet.on)}); else setPref(k, PR[k] === 'off' ? 'on' : 'off'); if (k === 'wake') wakeSync(); if (k === 'tabPx') tabTitle(); if (k === 'conn') connPaint(); return; }
    const w = e.target.closest('[data-sw]');
    if (w) { const k = w.dataset.sw; if (k === 'sound') { setPref('sound', PR.sound === 'off' ? 'on' : 'off'); return; } if (k === 'radar') { if (window.CCTRadar) { CCTRadar.setOn(!CCTRadar.on()); toast(CCTRadar.on() ? 'Radar encendido: Nexus Pixel te avisará de las grandes oportunidades' : 'Radar apagado'); } renderPrefs(); } else if (k === 'move') { const on = !(state.moveAlerts || {}).on; state.moveAlerts = sanMoveAlerts({...state.moveAlerts, on}); save(); renderPrefs(); renderMoveAlerts(); if (window.VortexPush) VortexPush.sync(true); } else if (k === 'scr' || k === 'scrH1' || k === 'scrH4') { const S = {...(state.scrPush || {})}; if (k === 'scr') S.on = !S.on; else if (k === 'scrH1') S.h1 = S.h1 === false; else S.h4 = S.h4 === false; state.scrPush = sanScrPush(S); save(); renderPrefs(); renderScrPush(); if (window.VortexPush) VortexPush.sync(true); } else if (k === 'smartEx' && !PR.n.smartEx) { const X = window.CCTExchange, can = !!(X && X.connected() && X.canTrade());
        smartModal('Mover tu stop loss automáticamente', `<p>Con esto, <b>VORTEX mueve por ti el stop loss</b> de tu posición real en tu exchange cuando tu caja inteligente lo indique:</p><ul><li>Lo sube a tu <b>entrada</b> cuando vas ganando 1 vez lo que arriesgas, para que ya no pierdas.</li><li>Lo va subiendo <b>detrás del precio</b> para asegurar ganancia.</li><li>Solo lo mueve <b>a tu favor</b>, nunca en contra, y siempre pone el nuevo antes de quitar el anterior.</li></ul><p>Te ayuda a no correr en pérdidas y a no regresar ganancias. Te avisamos cada vez que lo mueva.</p>${can ? '' : '<p class="sm-modal-w">Tu exchange todavía no tiene «Permitir operar en vivo»: mientras, solo te avisaremos qué mover.</p>'}<p class="sm-modal-n">Lo mueve mientras VORTEX está abierta; con la app cerrada te llega el aviso para que lo muevas tú.</p>`, 'Activar', () => { setPref('smartEx', true, true); renderPrefs(); toast('Listo: VORTEX moverá tu stop loss por ti'); }); return; }
      else { setPref(k, !PR.n[k], true); if (k === 'trade' && window.CCTTradeWatch) { CCTTradeWatch.refresh(); renderWatch(); } if (window.VortexPush) VortexPush.sync(true); }; return; }
    if (e.target.closest('[data-play]')) { const t = $('#notifBox select[data-pk=tone]'); alertBeep(true, t && t.value); return; }
    if (e.target.closest('[data-news]')) openNews();
  };
  const onChange = e => { if (e.target.id === 'ntVol') { setPref('vol', +e.target.value); alertBeep(true); return; } if (e.target.id === 'qFrom' || e.target.id === 'qTo') { const v = e.target.value; if (/^\d\d:\d\d$/.test(v)) setPref('quiet', {...(PR.quiet || {}), [e.target.id === 'qFrom' ? 'from' : 'to']: v}); return; } if (e.target.id === 'tradeStep') { if (window.CCTTradeWatch) CCTTradeWatch.setStep(+e.target.value); return; } if (e.target.id === 'moveLvl') { state.moveAlerts = sanMoveAlerts({...state.moveAlerts, pct: +e.target.value}); save(); renderPrefs(); if (window.VortexPush) VortexPush.sync(true); return; } const s = e.target.closest('select[data-pk]'); if (s) { setPref(s.dataset.pk, s.value); if (s.dataset.pk === 'tone') alertBeep(true, s.value); } };
  for (const r of [$('#settingsView'), $('#customView'), $('#notifView')]) { r.addEventListener('click', onClick); r.addEventListener('change', onChange); }
  { const nv = $('#notifView'); if (nv) nv.addEventListener('input', e => { if (e.target.id === 'ntVol') { const sm = e.target.closest('.pref-row') && e.target.closest('.pref-row').querySelector('.pref-l small'); if (sm) sm.textContent = e.target.value + ' %'; } }); }
  // Hora, fecha y formato: se despliega dentro de Personalización › Apariencia (mismo estilo que el resto de la app)
  const fb = $('#cuFmt'), fp = $('#prefsBox');
  if (fb && fp) fb.addEventListener('click', () => { const open = fp.hidden; fp.hidden = !open; fb.setAttribute('aria-expanded', String(open)); if (open) renderPrefs(); });
}
/* ───────── Personalización de la aplicación: tema, aspecto del gráfico, barra de favoritos e íconos de la app (los íconos los dibuja pwa.js en #appInstall) ───────── */
function renderCustom() {
  const box = $('#customBox'); if (!box) return;
  const ic = (c, d) => `<span class="sg-ic" style="--c:${c}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg></span>`;
  const chev = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const sec = (t, sm) => `<div class="cu-sec"><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</div>`;
  const row = (icn, t, sm, ctl, cls, attrs) => `<div class="pref-row${cls ? ' ' + cls : ''}"${attrs || ''}>${icn}<div class="pref-l"><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</div>${ctl ? `<div class="pref-c">${ctl}</div>` : ''}</div>`;
  const sw2 = (k, on, t) => `<button type="button" class="toggle${on ? ' on' : ''}" data-sw2="${k}" role="switch" aria-checked="${!!on}" aria-label="${t}"></button>`;
  const vx = window.VXTheme ? VXTheme.get() : 'clasico', lite = !!(window.VXTheme && VXTheme.lite()), desk = isDesktop();
  const VXN = {clasico: 'Clásico · el estilo de siempre', minimal: 'Minimal · limpio y plano', espacial: 'Espacial · galaxia y estrellas'};
  box.innerHTML = ``
    /* 1 · Estilo y tema */
    + sec('Estilo y tema', 'Cómo se ve VORTEX')
    + `<div class="pref-list cu-list">`
    + `<div class="pref-row vx-pick-row" id="cuStyle">${ic('#a9b4ff', '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M3.5 9.5h17M9 9.5v10"/>')}<div class="pref-l"><b>Estilo de la app</b><small id="cuStyleEx">${VXN[vx]}</small></div></div>`
    + `<div class="stc-row" role="radiogroup" aria-label="Estilo de la app">`
    + `<button type="button" class="stc cl${vx === 'clasico' ? ' on' : ''}" data-vx-pick="clasico" role="radio" aria-checked="${vx === 'clasico'}"><span class="stc-s"><i></i>Aa</span><b>Clásico</b><em class="stc-ck" aria-hidden="true"></em></button>`
    + `<button type="button" class="stc mi${vx === 'minimal' ? ' on' : ''}" data-vx-pick="minimal" role="radio" aria-checked="${vx === 'minimal'}"><span class="stc-s">aa<u></u></span><b>minimal</b><em class="stc-ck" aria-hidden="true"></em></button>`
    + `<button type="button" class="stc sp${vx === 'espacial' ? ' on' : ''}" data-vx-pick="espacial" role="radio" aria-checked="${vx === 'espacial'}"><span class="stc-stars" aria-hidden="true"></span><span class="stc-s"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="5" y="6" width="14" height="11" rx="3"/><path d="M8.5 11h7" stroke-width="2.4" stroke-linecap="round"/><path d="M12 3v3M3 11.5h2M19 11.5h2"/></svg></span><b>ESPACIAL</b><em class="stc-ck" aria-hidden="true"></em></button>`
    + `</div>`
    + row(ic('#f5a623', state.light ? '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>' : '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>'), 'Tema claro', state.light ? 'Activo · apágalo para el tema oscuro' : 'Ahora usas el tema oscuro', `<button type="button" class="toggle${state.light ? ' on' : ''}" data-cu="theme" role="switch" aria-checked="${!!state.light}" aria-label="Tema claro"></button>`)
    + `<div class="pref-row vx-pick-row" id="cuPerf">${ic('#20bf9f', '<path d="M4.5 16.5a8 8 0 1 1 15 0"/><path d="m12 13.5 4-4.5"/><circle cx="12" cy="14" r="1.3"/>')}<div class="pref-l"><b>Rendimiento</b><small id="cuPerfEx">${lite ? 'Ligero · sin cristal ni fondo animado, igual de fluido (hasta 120 Hz)' : 'Completo · cristal, fondo animado y todo a la frecuencia de tu pantalla (hasta 120 Hz)'}</small></div><div class="vx-seg" data-perf role="group" aria-label="Rendimiento de la app"><button type="button" data-vx-perf="full" class="${lite ? '' : 'on'}" aria-pressed="${!lite}">Completo</button><button type="button" data-vx-perf="lite" class="${lite ? 'on' : ''}" aria-pressed="${lite}">Ligero</button></div></div>`
    + `</div>`
    /* 2 · Gráfico */
    + sec('Gráfico', 'Colores y aspecto')
    + `<div class="pref-list cu-list">`
    + (() => { const curP = (state.chartStyle || {}).pal || 'clasico', lt = state.light, man = !!((state.chartStyle || {}).up || (state.chartStyle || {}).down);
        return `<div class="pref-row updn-row">${ic('#20bf9f', '<path d="M4 17l5-6 4 3 7-8"/><path d="M15 6h5v5"/>')}<div class="pref-l"><b>Colores del mercado</b><small>Subida y bajada en velas, volumen y porcentajes de toda la app.${man ? ' Tienes colores propios en Aspecto del gráfico; elegir una paleta los reemplaza.' : ''}</small></div></div>`
          + `<div class="updn-grid" role="radiogroup" aria-label="Colores del mercado">${Object.entries(UPDN).map(([k, P]) => `<button type="button" class="updn${!man && curP === k ? ' on' : ''}" data-cu="updn" data-v="${k}" role="radio" aria-checked="${!man && curP === k}"><span class="updn-c"><svg viewBox="0 0 30 18" width="30" height="18" aria-hidden="true"><rect x="3" y="6" width="5" height="8" rx="1" fill="${lt ? P.upL : P.up}"/><path d="M5.5 3v3M5.5 14v2" stroke="${lt ? P.upL : P.up}" stroke-width="1.3"/><rect x="12" y="4" width="5" height="9" rx="1" fill="${lt ? P.downL : P.down}"/><path d="M14.5 1.5v2.5M14.5 13v3" stroke="${lt ? P.downL : P.down}" stroke-width="1.3"/><rect x="21" y="3" width="5" height="10" rx="1" fill="${lt ? P.upL : P.up}"/><path d="M23.5 1v2M23.5 13v3" stroke="${lt ? P.upL : P.up}" stroke-width="1.3"/></svg></span><small>${esc(P.n)}</small></button>`).join('')}</div>`; })()
    + `<button type="button" class="pref-row pref-link" data-cu="style">${ic('#548fff', '<path d="M6 20V10M12 20V4M18 20v-7"/>')}<div class="pref-l"><b>Aspecto del gráfico</b><small>Velas, fondo, cuadrícula, color del cursor, alertas y líneas de tus operaciones</small></div><div class="pref-c">${chev}</div></button>`
    + `</div>`
    /* 3 · Herramientas */
    + sec('Herramientas', 'Tus favoritas siempre a la mano')
    + `<div class="pref-list cu-list">`
    + row(ic('#f6d27a', '<path d="M12 3.5 14.6 9l6 .7-4.5 4.1 1.2 5.9L12 16.8 6.7 19.7l1.2-5.9L3.4 9.7l6-.7z"/>'), 'Barra de herramientas favoritas', 'Tus herramientas de dibujo con estrella', `<button type="button" class="toggle${FB.show ? ' on' : ''}" data-cu="fav" role="switch" aria-checked="${!!FB.show}" aria-label="Barra de herramientas favoritas"></button>`)
    + (desk ? '' : `<div class="pref-row fb-mode-row"><span class="sg-ic" style="--c:transparent"></span><div class="pref-l"><b>Cápsula del gráfico</b><small>${FB.mode === 'flotante' ? 'Flotante: la mueves a donde quieras' : 'Fija: en vertical arriba del logo VORTEX'}</small></div><div class="pref-c"><div class="seg-mini" role="radiogroup" aria-label="Estilo de la cápsula">${[['fija', 'Fija'], ['flotante', 'Flotante']].map(([v, n]) => `<button type="button" role="radio" aria-checked="${(FB.mode || 'fija') === v}" class="${(FB.mode || 'fija') === v ? 'on' : ''}" data-cu="favmode" data-v="${v}">${n}</button>`).join('')}</div></div></div>`)
    + `</div>`
    + `</div>`;
  renderGenPrefs();
}
/* Preferencias de uso en Configuración (antes en Personalización): cursor, cuenta atrás, aviso de conexión, confirmar, pantalla y pestaña */
document.addEventListener('click', e => { const b = e.target.closest('#setPrefs'); if (!b) return; const w = $('#prefWrap'); if (!w) return; w.hidden = !w.hidden; b.setAttribute('aria-expanded', String(!w.hidden)); if (!w.hidden) { renderGenPrefs(); setTimeout(() => w.scrollIntoView({block: 'nearest', behavior: 'smooth'}), 30); } }); // Preferencias: dentro de su botón, no todo desplegado
/* Botón «Instalar aplicación en PC / en celular» debajo de Acerca de: detecta el dispositivo; si ya está instalada, no sale */
let instEv = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); instEv = e; const b = $('#aboutInstall'); if (b) b.hidden = false; });
addEventListener('appinstalled', () => { instEv = null; const b = $('#aboutInstall'); if (b) b.hidden = true; });
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const phoneLike = () => matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 900;
function instBtnHtml() {
  if (isStandalone()) return '';
  const m = phoneLike(), ic = m ? '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>' : '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>';
  return `<button type="button" class="about-inst" id="aboutInstall"><span class="ai-ic"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ic}</svg></span><span class="ai-t"><b>Instalar aplicación en ${m ? 'celular' : 'PC'}</b><small>${m ? 'Ábrela desde tu pantalla de inicio, a pantalla completa' : 'En su propia ventana, desde el escritorio o la barra de tareas'}</small></span><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></button>`;
}
document.addEventListener('click', async e => {
  if (!e.target.closest('#aboutInstall')) return;
  if (instEv) { const ev = instEv; instEv = null; try { await ev.prompt(); const r = await ev.userChoice; toast(r.outcome === 'accepted' ? 'Instalando VORTEX…' : 'Instalación cancelada'); } catch { toast('Usa el menú del navegador › Instalar aplicación'); } return; }
  const m = phoneLike();
  vxAsk({title: `Instalar en ${m ? 'celular' : 'PC'}`, text: isIOS() ? 'En Safari toca Compartir (el cuadro con la flecha) › «Añadir a pantalla de inicio» › Añadir.' : m ? 'En Chrome abre el menú ⋮ › «Instalar aplicación» (o «Añadir a pantalla de inicio»).' : 'En Chrome o Edge toca el ícono de instalar en la barra de direcciones (la pantalla con flecha) o abre el menú ⋮ › «Instalar VORTEX».', ok: 'Entendido', always: true});
});
function renderGenPrefs() {
  const box = $('#genPrefBox'); if (!box) return;
  const ic = (c, d) => `<span class="sg-ic" style="--c:${c}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg></span>`;
  const row = (icn, t, sm, ctl, cls) => `<div class="pref-row${cls ? ' ' + cls : ''}">${icn}<div class="pref-l"><b>${t}</b>${sm ? `<small>${sm}</small>` : ''}</div>${ctl ? `<div class="pref-c">${ctl}</div>` : ''}</div>`;
  const sw2 = (k, on, t) => `<button type="button" class="toggle${on ? ' on' : ''}" data-sw2="${k}" role="switch" aria-checked="${!!on}" aria-label="${t}"></button>`;
  const vx = window.VXTheme ? VXTheme.get() : 'clasico', desk = isDesktop(), cur = effCursor();
  box.innerHTML = `<div class="pref-list cu-list gen-list">`
    + row(ic('#9fb4ff', '<path d="M12 3c.6 4.6 1.4 5.4 6 6-4.6.6-5.4 1.4-6 6-.6-4.6-1.4-5.4-6-6 4.6-.6 5.4-1.4 6-6z"/>'), 'Cursor', `${CURSOR_TXT[cur][0]}${!cursorPicked() && vx === 'espacial' ? ' (el del estilo Espacial)' : ''} · ${CURSOR_TXT[cur][1]}`, '', 'cur-row')
    + `<div class="cur-grid" role="radiogroup" aria-label="Cursor">${CURSOR_MODES.map(k => `<button type="button" class="cur-opt${cur === k ? ' on' : ''}" data-cur-pick="${k}" role="radio" aria-checked="${cur === k}" title="${esc(CURSOR_TXT[k][1])}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${CURSOR_IC[k]}</svg>${esc(CURSOR_TXT[k][0])}</button>`).join('')}</div>`
    + row(ic('#f6d27a', '<circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.5 1.5M10 3h4"/>'), 'Cuenta atrás de la vela', 'Dentro de la etiqueta del precio', sw2('cd', PR.cd !== 'off', 'Cuenta atrás de la vela'))
    + row(ic('#20bf9f', '<path d="M5 12.5a10 10 0 0 1 14 0M8 15.5a5.5 5.5 0 0 1 8 0"/><circle cx="12" cy="18.5" r="1.2" fill="currentColor"/>'), 'Aviso de conexión', 'Naranja al conectar, verde en vivo, rojo sin conexión', sw2('conn', PR.conn !== 'off', 'Aviso de conexión'))
    + row(ic('#f06b79', '<path d="M4 7h16M4 7v10a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7M9 11h6"/>'), 'Confirmar antes de borrar', 'Pregunta antes de borrar alertas', sw2('conf', PR.conf !== 'off', 'Confirmar antes de borrar'))
    + ('wakeLock' in navigator ? row(ic('#f5b942', '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2"/>'), 'Pantalla siempre encendida', 'Con el gráfico abierto no se apaga ni se bloquea', sw2('wake', PR.wake === 'on', 'Pantalla siempre encendida')) : '')
    + (desk ? row(ic('#548fff', '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M3.5 9h17M7 7h.01"/>'), 'Precio en la pestaña', 'El precio en vivo en el título de la ventana', sw2('tabPx', PR.tabPx === 'on', 'Precio en la pestaña')) : '')
    + `</div>`;
}
/* ───────── Ajustes nuevos: pantalla encendida y precio en la pestaña ───────── */
let wakeLk = null;
async function wakeSync() {
  const want = PR.wake === 'on' && !document.hidden && chartOn();
  try { if (want && !wakeLk && navigator.wakeLock) { wakeLk = await navigator.wakeLock.request('screen'); wakeLk.addEventListener('release', () => { wakeLk = null; }); } else if (!want && wakeLk) { await wakeLk.release(); wakeLk = null; } } catch { wakeLk = null; }
}
document.addEventListener('visibilitychange', () => wakeSync());
const TITLE0 = document.title; let tabT = 0;
function tabTitle() {
  clearTimeout(tabT); if (PR.tabPx !== 'on' || !isDesktop()) { document.title = TITLE0; return; }
  const n = candles.length; if (n) { const c = candles[n - 1].c, o = n > 1 ? candles[n - 1].o : c; document.title = `${fmt(c)} ${c >= o ? '▲' : '▼'} ${symOf(state.symbol).replace(/USDT$/, '')} · VORTEX`; }
  tabT = setTimeout(tabTitle, 1000);
}
setTimeout(() => { wakeSync(); tabTitle(); renderGenPrefs(); }, 0);
document.addEventListener('click', e => { const cp = e.target.closest('[data-cur-pick]'); if (cp) setCursorMode(cp.dataset.curPick); }); // cursor (en Configuración › Preferencias)
{
  const cv = $('#customView');
  if (cv) cv.addEventListener('click', e => {
    if (e.target.closest('[data-vx-pick],[data-vx-perf]')) { setTimeout(renderCustom, 30); return; }
    const b = e.target.closest('[data-cu]'); if (!b) return; const k = b.dataset.cu;
    if (k === 'theme') { state.light = !state.light; save(); theme(); renderCustom(); }
    else if (k === 'style') openChartStyle();
    else if (k === 'updn') { setUpDown(b.dataset.v); renderCustom(); }
    else if (k === 'fav') { setFavBar(!FB.show); renderCustom(); }
    else if (k === 'favmode') { const v = b.dataset.v === 'flotante' ? 'flotante' : 'fija'; if (FB.mode !== v) { FB.mode = v; if (v === 'fija') FB.show = true; setFbOpen(false); syncUi(); renderFavBar(); if (window.CCT_pillPos) CCT_pillPos(); toast(v === 'fija' ? 'Fija: la cápsula queda en vertical arriba del logo VORTEX' : 'Flotante: la cápsula vuelve a moverse a donde quieras'); } renderCustom(); }
  });
}
/* ───────── Sesiones de las bolsas: barra de estado abajo a la derecha del gráfico; al pasar el cursor (o tocar) sale la ventana con Nueva York, Londres, Tokio… ───────── */
{
  const btn = $('#ssBtn'), txt = $('#ssTxt'), dots = $('#ssDots'), clk = $('#ssClock'); let pop = null, lastMin = -1;
  const p2 = n => String(n).padStart(2, '0'), hm = t => { const q = CCTPrefs.parts(t, PR.tz); return `${p2(q.h)}:${p2(q.mi)}`; };
  const tzLabel = () => { if (PR.tz === 'UTC') return 'UTC'; try { const z = PR.tz === 'auto' ? undefined : PR.tz, o = new Intl.DateTimeFormat('es', {timeZone: z, timeZoneName: 'short'}).formatToParts(new Date()).find(x => x.type === 'timeZoneName'); return o ? o.value : ''; } catch { return ''; } };
  const dayStart = now => { if (PR.tz === 'auto') { const d = new Date(now); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); } const f = CCTSessions.fields(now, PR.tz); return CCTSessions.zonedToUtc(f.y, f.mo, f.d, 0, 0, PR.tz); };
  function paintBar() {
    const now = Date.now(), all = CCTSessions.all(now), hd = CCTSessions.headline(now);
    dots.innerHTML = all.map(x => `<i class="${x.open ? 'on' : ''}" style="--c:${x.m.color}"></i>`).join('');
    txt.textContent = hd ? (hd.kind === 'close' ? `${hd.m.short} cierra ${CCTSessions.dur(hd.until - now)}` : `${hd.m.short} abre en ${CCTSessions.dur(hd.until - now)}`) : '—';
  }
  function tick() {
    const q = CCTPrefs.parts(Date.now(), PR.tz), d = new Date(), s = PR.tz === 'auto' ? d.getSeconds() : d.getUTCSeconds();
    clk.textContent = `${tzLabel()} ${PR.clock === '12' ? `${q.h % 12 || 12}:${p2(q.mi)}:${p2(s)} ${q.h < 12 ? 'a. m.' : 'p. m.'}` : `${p2(q.h)}:${p2(q.mi)}:${p2(s)}`}`;
    if (q.mi !== lastMin) { lastMin = q.mi; paintBar(); if (pop) paintPop(); }
  }
  function paintPop() {
    const now = Date.now(), ds = dayStart(now), DAY = 864e5, pos = t => Math.max(0, Math.min(100, (t - ds) / DAY * 100));
    const rows = CCTSessions.all(now).map(x => {
      const iv = CCTSessions.intervals(x.m, now), j = iv.findIndex(v => v[1] > now), c = iv[j], n = x.m.parts.length;
      let range = '—'; if (c) { const f = iv[j - c[2]], l = iv[j - c[2] + n - 1]; if (f && l) range = `${hm(f[0])} - ${hm(l[1])}`; }
      const segs = iv.filter(v => v[1] > ds && v[0] < ds + DAY).map(v => `<span class="ss-seg" style="left:${pos(v[0])}%;width:${Math.max(1, pos(v[1]) - pos(v[0]))}%"></span>`).join('');
      const st = x.open ? `Abierta · cierra en ${CCTSessions.dur(x.until - now)}` : (x.until ? `Cerrada · abre en ${CCTSessions.dur(x.until - now)}` : 'Cerrada');
      return `<div class="ss-row${x.open ? ' open' : ''}" style="--c:${x.m.color}"><div class="ss-n"><i></i><div><b>${esc(x.m.name)}</b><small>${st}</small></div></div><div class="ss-track">${segs}<span class="ss-now" style="left:${pos(now)}%"></span></div><div class="ss-r">${range}</div></div>`;
    }).join('');
    pop.innerHTML = `<div class="ss-ax"><span style="left:0">00:00</span><span style="left:25%">06:00</span><span style="left:50%">12:00</span><span style="left:75%">18:00</span></div>${rows}<p class="ss-note">Horario regular de cada bolsa (sin feriados), en ${esc(PR.tz === 'auto' ? 'la hora de tu dispositivo' : tzLabel())}.</p>`;
    place();
  }
  function place() { if (!pop) return; const r = btn.getBoundingClientRect(); pop.style.right = Math.max(8, innerWidth - r.right - 4) + 'px'; pop.style.bottom = (innerHeight - r.top + 8) + 'px'; }
  const show = () => { if (pop) return; pop = document.createElement('div'); pop.className = 'ss-pop'; pop.setAttribute('role', 'tooltip'); document.body.appendChild(pop); paintPop(); btn.setAttribute('aria-expanded', 'true'); };
  const hide = () => { if (pop) { pop.remove(); pop = null; btn.setAttribute('aria-expanded', 'false'); } };
  let hv = 0;
  btn.addEventListener('mouseenter', () => { clearTimeout(hv); show(); }); btn.addEventListener('mouseleave', () => { hv = setTimeout(hide, 150); });
  btn.addEventListener('focus', show); btn.addEventListener('blur', hide);
  btn.addEventListener('click', e => { e.stopPropagation(); pop ? hide() : show(); }); // celular: un toque abre y otro cierra
  document.addEventListener('pointerdown', e => { if (pop && !e.target.closest('#ssBtn, .ss-pop')) hide(); }, true);
  window.addEventListener('resize', place);
  tick(); setInterval(tick, 1000);
}

function openNews() {
  document.querySelectorAll('.news-pop').forEach(x => x.remove());
  const cl = window.CCT_CHANGELOG || [], m = document.createElement('div'); m.className = 'acct-pop news-pop';
  m.innerHTML = `<b>Novedades</b>${cl.map(r => `<div class="nw-ver"><span>Versión ${esc(r.v)}</span><small>${esc(r.d)}</small></div><ul>${r.items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('')}<div class="acct-act"><button class="small-button" type="button" data-close>Cerrar</button></div>`;
  document.body.appendChild(m); m.querySelector('[data-close]').onclick = () => m.remove();
}
renderPrefs();

/* ───────── Tema, exportar e importar ───────── */
window.addEventListener('cct-theme', () => { try { updnKey = ''; syncUpDown(); if (typeof render === 'function' && candles) render(); } catch {} });
function theme() { if (typeof pushPaneTheme === 'function') pushPaneTheme(); document.body.classList.toggle('light', !!state.light); document.documentElement.style.colorScheme = state.light ? 'light' : 'dark'; render(); }
const srcBtn = $('#sourceSetting');
function paintSource() { paintChartEx(); if (srcBtn) srcBtn.textContent = SOURCES[state.source] || 'Binance Spot'; const sl = $('#srcLabel'); if (sl) sl.textContent = (SOURCES[dataSrc || srcOf(state.symbol)] || 'Binance Spot').toUpperCase() + ' ▾'; }
function setSource(k) { if (!SOURCES[k]) return; state.source = k; save(); paintSource(); closeWS(); candles = []; ind = {}; loadCandles(); }
function pickSource(anchor) { // menú para elegir la fuente de velas (Binance Spot/Futuros, Bybit, OKX, Coinbase)
  const old = document.querySelector('.src-menu'); if (old) { old.remove(); return; }
  const m = document.createElement('div'); m.className = 'src-menu';
  m.innerHTML = Object.entries(SOURCES).map(([k, v]) => `<button data-src="${k}" class="${k === state.source ? 'on' : ''}">${v}</button>`).join('') + '<small>Si la fuente no tiene el par o la temporalidad, se usa Binance Spot.</small>';
  document.body.appendChild(m); const r = anchor.getBoundingClientRect(); m.style.top = Math.max(8, Math.min(innerHeight - 280, r.bottom + 6)) + 'px'; m.style.left = Math.max(8, Math.min(innerWidth - 230, r.left)) + 'px';
  const close = () => { uxOut(m); document.removeEventListener('pointerdown', away, true); }, away = e => { if (!m.contains(e.target) && e.target !== anchor) close(); };
  setTimeout(() => document.addEventListener('pointerdown', away, true));
  m.onclick = e => { const b2 = e.target.closest('[data-src]'); if (b2) { close(); setSource(b2.dataset.src); } };
}
paintSource(); window.__paintSource = paintSource;
{ const sl = $('#srcLabel'); if (sl) sl.addEventListener('click', e => { e.stopPropagation(); e.preventDefault(); openSheet(); }); } // el exchange se elige al buscar el activo
document.querySelectorAll('.theme-sw').forEach(b => b.onclick = () => { state.light = !state.light; save(); theme(); renderCustom(); });
$('#exportData').onclick = () => {
  const blob = new Blob([JSON.stringify(state, null, 2)], {type: 'application/json'}), url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'vortex-config.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 500);
};
$('#importFile').onchange = async e => {
  try {
    const data = JSON.parse(await e.target.files[0].text());
    if (!Array.isArray(data.symbols) || typeof data.symbol !== 'string') throw Error();
    applyState(data); save(); toast('Configuración importada');
  } catch { toast('Archivo de configuración inválido'); }
  e.target.value = '';
};
document.addEventListener('keydown', e => {
  const tg = e.target, typing = tg && (tg.tagName === 'INPUT' || tg.tagName === 'TEXTAREA' || tg.isContentEditable), mod = e.ctrlKey || e.metaKey;
  if (!typing && mod && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); e.shiftKey ? redoDrawing() : undoDrawing(); return; }
  if (!typing && mod && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); redoDrawing(); return; }
  if (!typing && selectedId && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); deleteSelected(); return; }
  if (e.key !== 'Escape') return;
  if (selectedId) { selectedId = null; updateDrawUI(); render(); }
  closeSheet(); if (drawTool) { drawTool = ''; pending = null; pending2 = null; multi = []; preview = null; updateDrawUI(); }
  document.body.classList.remove('expanded'); syncFullscreenLabel(); requestAnimationFrame(render);
});



/* ───────── Mis scripts (Pine): guardado local + cuenta ───────── */
const SCRIPTS_KEY = 'cct_scripts_v1', SCRIPTS_MAX = 3 * 1024 * 1024, SCRIPTS_DOC_MAX = 990000;
/* Los scripts se guardan comprimidos (gzip + base64, prefijo «gz1:») cuando son grandes: el código Pine se reduce 5-8 veces y así caben muchos más en tu cuenta (1 documento de máx. 1 MB) */
async function packStr(raw) {
  if (raw.length < 200000 || typeof CompressionStream === 'undefined') return raw;
  try { const buf = await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(), u = new Uint8Array(buf); let b = ''; for (let i = 0; i < u.length; i += 0x8000) b += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return 'gz1:' + btoa(b); } catch { return raw; }
}
async function unpackStr(str) {
  if (typeof str !== 'string' || !str.startsWith('gz1:')) return str;
  const bin = atob(str.slice(4)), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
}
const scriptsKey = () => uid ? `${SCRIPTS_KEY}_${uid}` : SCRIPTS_KEY;
const readScripts = () => { const o = readLocal(scriptsKey()); if (typeof o.gz === 'string') { unpackStr(o.gz).then(raw => { try { const arr = JSON.parse(raw); if (Array.isArray(arr) && !scripts.some(x => !x.builtin)) { scripts = withCatalog(arr); renderScripts(); } } catch {} }).catch(() => {}); return []; } return Array.isArray(o.items) ? o.items : []; };
const catalogScripts = () => (window.CCTCatalog || []).filter(c => c.code).map(c => ({id: 'cat:' + c.id, name: c.name, code: c.code, size: 0, lines: c.code.split('\n').length, addedAt: 0, builtin: true}))
  .concat((window.CCTFree || []).map(f => ({id: 'free:' + f.id, name: f.name, code: f.code || '', size: 0, lines: f.code ? f.code.split('\n').length : 0, addedAt: 0, builtin: true, free: true, lazy: !!f.lazy})));
/* Indicadores de código abierto (free-ind-oss.js): solo se descarga el código del que activas (oss/<id>.txt), así la app no carga ~1 MB de más al abrir */
const ossCache = {}, isLib = code => /^\/\/@vlib\s/.test(code || ''); // «//@vlib <id>» = indicador de la librería abierta (oss/lib)
const ossLoad = s => { if (!s || !s.lazy || s.code) return Promise.resolve(); const id = String(s.id).slice(5); if (id.startsWith('lib-')) { s.code = '//@vlib ' + id.slice(4); s.lines = 1; return Promise.resolve(); } return ossCache[id] || (ossCache[id] = fetch(`oss/${encodeURIComponent(id)}.txt`, {cache: 'default'}).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); }).then(t => { s.code = t; s.lines = t.split('\n').length; const f = (window.CCTFree || []).find(q => q.id === id); if (f) f.code = t; }).catch(() => { delete ossCache[id]; })); };
const withCatalog = arr => catalogScripts().concat((Array.isArray(arr) ? arr : []).filter(x => x && !x.builtin && !String(x.id).startsWith('cat:')));
const userScripts = () => scripts.filter(x => !x.builtin && !x.temp); // los de prueba del Laboratorio IA (temp) no se guardan
let scripts = withCatalog(readScripts()), scriptsRemote = '', scriptsTimer = 0;
const scriptsBytes = arr => arr.reduce((a, x) => a + (x.size || 0), 0);
const scrBaseKey = () => uid ? 'cct_scripts_base_v1_' + uid : null; // scripts cambiados aquí y aún sin subir: con qué se comparan al volver
const scrParse = str => { try { const a = JSON.parse(str); return Array.isArray(a) ? a : null; } catch { return null; } };
const scrBase = () => { const a = scrParse(scriptsRemote); return a ? CCTSync.scripts.sig(a) : null; };
function saveScripts() { try { const k = scrBaseKey(); if (k && lsGet(k) == null) localStorage.setItem(k, JSON.stringify(scrBase())); } catch {} saveScriptsLocal(); pushScripts(); }
function saveScriptsLocal() {
  const raw = JSON.stringify(userScripts());
  try { localStorage.setItem(scriptsKey(), JSON.stringify({items: userScripts()})); }
  catch { packStr(raw).then(p => { try { localStorage.setItem(scriptsKey(), JSON.stringify(p.startsWith('gz1:') ? {gz: p} : {items: userScripts()})); } catch { toast('No se pudo guardar en este dispositivo (almacenamiento lleno)'); } }); }
}
function pushScripts() {
  if (!uid || !db || !fbUser || window.__vxAcctSwitch) return;
  clearTimeout(scriptsTimer); scriptsTimer = setTimeout(scriptsPushNow, 1200);
}
let scrPushing = null; // una subida a la vez
function scriptsPushNow() { return scrPushing = (scrPushing || Promise.resolve()).then(scriptsPushOne); }
async function scriptsPushOne() { // se mezcla con lo que haya en la cuenta: dos aparatos que agregan un script a la vez conservan los dos
  if (!uid || !db || !fbUser || window.__vxAcctSwitch) return; clearTimeout(scriptsTimer);
  const mine = uid, sent = userScripts().map(x => ({...x})), b = scrBase(), ref = db.doc(`users/${mine}/data/scripts`); if (JSON.stringify(sent) === scriptsRemote) { scrClean(); return; }
  try {
    const got = await db.runTransaction(async tx => {
      const sn = await tx.get(ref), d = sn.exists ? sn.data() : null, R = d && d.items ? scrParse(await unpackStr(d.items)) : []; if (!R) throw Error('ilegible');
      const str = JSON.stringify(CCTSync.scripts.merge(b, sent, R)), packed = await packStr(str); if (packed.length > SCRIPTS_DOC_MAX) throw Object.assign(Error('lleno'), {full: true});
      tx.set(ref, {items: packed, updatedAt: firebase.firestore.FieldValue.serverTimestamp()}); return str;
    });
    if (uid === mine) scriptsTake(got, CCTSync.scripts.sig(sent));
  } catch (e) { if (uid === mine) toast(e && e.full ? 'Tus scripts ya no caben en la cuenta: borra alguno que no uses' : 'No se pudieron guardar los scripts en tu cuenta. Siguen en este dispositivo'); }
}
const scrClean = () => { try { const k = scrBaseKey(); if (k) localStorage.removeItem(k); } catch {} };
function scriptsTake(str, b) { // llega lo de la cuenta: b = con qué se compara lo de aquí
  const R = scrParse(str); if (!R) return; const L = userScripts(), out = CCTSync.scripts.merge(b, L, R), os = JSON.stringify(out); scriptsRemote = str;
  if (os !== JSON.stringify(L)) { scripts = withCatalog(out).concat(scripts.filter(x => x.temp)); saveScriptsLocal(); renderScripts(); refreshPineAfterSync(); }
  if (CCTSync.eq(CCTSync.scripts.sig(out), CCTSync.scripts.sig(R))) scrClean(); else { try { localStorage.setItem(scrBaseKey(), JSON.stringify(scrBase())); } catch {} pushScripts(); }
}
function convertPine(code, name) { // convertidor profesional (pasos + corrección con IA); sin él, se guarda directo
  if (window.CCTConvert) { if (!candles.length) { toast('Abre un gráfico y espera a que carguen las velas'); return; } window.CCTConvert.open(code, name); }
  else addScript(code, name);
}
window.CCT_toast = t => toast(t);
window.CCT_botNotify = (title, body, tag) => { if (PR.n.bots === false) return; extSend('bots', String(title).replace(/^VORTEX · /, ''), body); appAlert(title.replace(/^VORTEX · /, '') + ' · ' + body, title, body, tag, {vib: [120, 60, 120], noSys: !!(window.VortexPush && VortexPush.on)}); }; // avisos de tus bots de Nova Bot Lab
function addScript(code, fallbackName, quiet) {
  code = String(code || '').replace(/\r\n?/g, '\n');
  if (!code.trim()) { toast('El script está vacío'); return false; }
  const same = scripts.find(x => x.code === code); if (same) { if (!quiet) toast('Ese script ya estaba guardado'); return same.id; }
  const size = new Blob([code]).size;
  if (scriptsBytes(userScripts()) + size > SCRIPTS_MAX) { toast('Se pasa del límite de 3 MB de scripts por cuenta: borra alguno que no uses'); return false; }
  const m = code.match(/indicator\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/) || code.match(/strategy\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/);
  const sid = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  scripts.push({id: sid, name: (m ? m[1] : fallbackName || 'Script').slice(0, 80), code, size, lines: code.split('\n').length, addedAt: Date.now()});
  saveScripts(); renderScripts(); toast('Script guardado'); const ns = scripts.find(x => x.id === sid); if (ns) setTimeout(() => genPrev(ns), 300); return sid;
}
function migrateCatalog() { // copias antiguas (pegadas a mano) de los scripts incluidos: pasan a la versión integrada, sin tocar sus ajustes
  const cat = scripts.filter(x => x.builtin); let changed = false;
  for (const p of state.pine.slice()) { const s = scripts.find(x => x.id === p.sid && !x.builtin), c = s && cat.find(x => x.code === s.code); if (!c) continue;
    if (state.pine.some(q => q.sid === c.id)) state.pine = state.pine.filter(q => q !== p); else p.sid = c.id; changed = true; }
  const dup = scripts.filter(x => !x.builtin && cat.some(c => c.code === x.code) && !state.pine.some(p => p.sid === x.id));
  if (dup.length) { scripts = scripts.filter(x => !dup.includes(x)); changed = true; }
  if (changed) { save(); saveScripts(); }
}
function renderScripts() {
  migrateCatalog();
  const mine = userScripts();
  $('#scriptList').innerHTML = mine.length ? mine.map(x => `<div class="setting-row script-row"><div><b>${esc(nnName(x.name))}</b><small>${x.lines} líneas · ${Math.max(1, Math.round(x.size / 1024))} KB · guardado</small></div><div class="script-btns"><button class="small-button" data-pine-add="${x.id}">Al gráfico</button>${codeOk('pine', x.id) ? `<button class="small-button" data-code="${x.id}">Código</button>` : ''}<button class="small-button danger" data-del-script="${x.id}" aria-label="Eliminar">✕</button></div></div>`).join('')
    : '<div class="setting-row"><div><b>Sin scripts guardados</b><small>Importa un archivo .pine o pega el código.</small></div></div>';
  renderIndicators(); pineKey = ''; schedulePine();
}
$('#scriptList').addEventListener('click', e => {
  const d = e.target.closest('[data-del-script]');
  if (d) { const x = scripts.find(y => y.id === d.dataset.delScript); if (x) vxAsk({title: '¿Eliminar este script?', text: `«${x.name}»`, ok: 'Eliminar', danger: true, always: true}).then(y => { if (!y) return; scripts = scripts.filter(y2 => y2.id !== x.id); state.pine = state.pine.filter(q => q.sid !== x.id); delete pineRes[x.id]; save(); saveScripts(); renderScripts(); scheduleRender(); }); }
});
/* ───────── Nova Nexus: un solo indicador con todos sus módulos ───────── */
const NOVA_GROUPS = [
  ['Señales', ['nnIa', 'nnTp', 'nnRules']],
  ['Tendencia y bandas', ['nnEma', 'nnTrail', 'nnRev']],
  ['Estructura y niveles', ['nnSmc', 'nnOb', 'nnPiv', 'nnSR']],
  ['Liquidez y volumen', ['nnLiq', 'nnLiqBars', 'nnVP']]
], NOVA_DEFAULT = ['nnIa', 'nnEma', 'nnTp'];
const novaTitle = k => (indicatorMeta.find(m => m[0] === k) || [])[1].replace('Nova Nexus · ', '');
const novaDesc = k => (indicatorMeta.find(m => m[0] === k) || [])[2];
function novaPreviewSvg() {
  let c = '', tag = (x, y, t, f) => `<rect x="${x}" y="${y}" width="${t.length * 5.6 + 8}" height="12" rx="3" fill="${f}"/><text x="${x + 4}" y="${y + 9}" font-size="8" font-weight="700" fill="#fff">${t}</text>`;
  const cs = []; let v = 78; for (let i = 0; i < 26; i++) { const o = v, d = Math.sin(i / 3.1) * 5 - 1.2 + (i % 3) * .8, cl = o - d; v = cl; cs.push([o, cl, Math.max(o, cl) + 2 + (i % 4), Math.min(o, cl) - 2 - (i % 3)]); }
  const X = i => 14 + i * 9.6;
  const top = cs.map((k, i) => `${X(i)},${(k[0] + k[1]) / 2 + 9}`).join(' '), bot = cs.slice().reverse().map((k, i) => `${X(cs.length - 1 - i)},${(k[0] + k[1]) / 2 + 17}`).join(' ');
  c += `<polygon points="${top} ${bot}" fill="#8a97b3" opacity=".22"/>`;
  c += `<rect x="150" y="26" width="86" height="14" fill="#ff5252" opacity=".18"/><rect x="150" y="26" width="86" height="14" fill="none" stroke="#ff5252" stroke-width=".8" opacity=".6"/>`;
  c += `<rect x="40" y="84" width="70" height="12" fill="#26a69a" opacity=".18"/>`;
  [18, 50, 66].forEach((y, i) => c += `<line x1="14" x2="262" y1="${y}" y2="${y}" stroke="#22ab94" stroke-width=".9" opacity="${.55 - i * .12}"/>`);
  c += `<polyline points="${cs.map((k, i) => `${X(i)},${k[1] + 17}`).join(' ')}" fill="none" stroke="#119c7e" stroke-width="1.6"/>`;
  cs.forEach((k, i) => { const up = k[1] <= k[0], col = up ? '#089981' : '#f23645'; c += `<line x1="${X(i)}" x2="${X(i)}" y1="${k[2]}" y2="${k[3]}" stroke="${col}" stroke-width="1"/><rect x="${X(i) - 2.8}" y="${Math.min(k[0], k[1])}" width="5.6" height="${Math.max(1.5, Math.abs(k[0] - k[1]))}" fill="${col}"/>`; });
  c += tag(34, 100, 'BUY 4★', '#11cf77') + tag(150, 8, 'SELL 3★', '#d11645');
  c += `<line x1="196" x2="262" y1="92" y2="92" stroke="#ff4444" stroke-dasharray="3 2"/><line x1="196" x2="262" y1="60" y2="60" stroke="#11cf77" stroke-dasharray="3 2"/><line x1="196" x2="262" y1="48" y2="48" stroke="#00aaff" stroke-dasharray="3 2"/>`;
  [[12, 40], [22, 30], [32, 52], [42, 44], [52, 24], [62, 36], [72, 16]].forEach(([y, w], i) => c += `<rect x="${316 - w}" y="${y + 6}" width="${w}" height="7" fill="${i === 4 ? '#ffeb3b' : '#8294a8'}" opacity="${i === 4 ? .85 : .45}"/>`);
  return `<svg class="nova-prev" viewBox="0 0 320 120" role="img" aria-label="Vista previa de lo que dibuja Nova Nexus: velas, nube EMA, señales BUY/SELL, niveles TP/SL, soporte y resistencia, liquidaciones y perfil de volumen"><rect width="320" height="120" rx="10" fill="#0d1421"/>${c}</svg>`;
}
function novaCard() {
  const on = novaOn(), act = NN_KEYS.filter(k => state.indicators[k]).length;
  return `<div class="nova-card ${on ? 'on' : ''}" data-feat="novaNexus">${novaPreviewSvg()}<div class="nova-body"><div><b>Nova Nexus</b><small>${on ? `${act} de ${NN_KEYS.length} módulos activos` : 'Apagado'} · señales IA, nube EMA, SMC, liquidaciones, perfil de volumen y más</small></div><div class="script-btns"><button class="small-button" data-nova-set="1">${I('gear', 14)} Configurar</button><button class="toggle ${on ? 'on' : ''}" data-nova-tog="1" aria-pressed="${on}" aria-label="Activar Nova Nexus"></button></div></div></div>`;
}
function novaToggleAll(on) {
  if (on) { const sv = state.novaSaved; for (const k of NN_KEYS) state.indicators[k] = sv ? !!sv[k] : NOVA_DEFAULT.includes(k); if (!novaOn()) NOVA_DEFAULT.forEach(k => state.indicators[k] = true); state.novaSaved = null; }
  else { state.novaSaved = Object.fromEntries(NN_KEYS.map(k => [k, !!state.indicators[k]])); for (const k of NN_KEYS) state.indicators[k] = false; }
}
function novaAfter() { save(); renderIndicators(); countIndicators(); if (candles.length) { calcNova(); calcExtra(); } if (['indicators', 'novaSet'].includes(sheetMode) && $('#sheet').classList.contains('open')) renderSheet(); scheduleRender(); }
function renderNovaSettings(list) {
  const on = novaOn(), row = k => { const dis = k === 'nnLiqBars' && !state.indicators.nnLiq; return `<div class="setting-row ${dis ? 'dim' : ''}"><div><b>${novaTitle(k)}</b><small>${novaDesc(k)}</small></div><button class="toggle ${state.indicators[k] ? 'on' : ''}" data-ind="${k}" aria-label="${novaTitle(k)}" aria-pressed="${!!state.indicators[k]}"></button></div>`; };
  list.innerHTML = `${novaPreviewSvg()}<div class="setting-row"><div><b>Nova Nexus</b><small>Un solo indicador: elige abajo qué módulos se dibujan. Los parámetros de cada módulo usan los valores por defecto del Pine.</small></div><button class="toggle ${on ? 'on' : ''}" data-nova-tog="1" aria-pressed="${on}" aria-label="Activar Nova Nexus"></button></div>`
    + `<div class="pine-actions"><button class="small-button" data-nova-all="1">Activar todos</button><button class="small-button" data-nova-all="0">Desactivar todos</button></div>`
    + NOVA_GROUPS.map(([t, ks]) => `<div class="pine-head"><b>${t}</b></div>${ks.map(row).join('')}`).join('');
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-nova-set],[data-nova-tog],[data-nova-all]'); if (!t) return;
  if (t.dataset.novaSet) { openNovaDialog(); return; }
  if (t.dataset.novaTog) { novaToggleAll(!novaOn()); novaAfter(); return; }
  if (t.dataset.novaAll !== undefined) { if (t.dataset.novaAll === '1') { for (const k of NN_KEYS) state.indicators[k] = k !== 'nnLiqBars'; } else for (const k of NN_KEYS) state.indicators[k] = false; state.novaSaved = null; novaAfter(); }
});
/* ───────── Scripts de Pine en el gráfico (intérprete propio: pine.js; dibujo: pine-draw.js) ───────── */
const activePine = () => state.pine.filter(p => p.on && scripts.some(s => s.id === p.sid) && !(proSid(p.sid) && !planOk('novaNexus')) && !(PLUS_FREE.some(id => p.sid === 'free:' + id) && !planOk('proInd'))); // los Nova Nexus PRO solo se calculan con el plan que los incluye (no se borran de tu configuración)
/* Nombres de tus indicadores Nova: siempre «Nova Nexus© - Nombre» (Personal, IA Signals, Oscilador, Señales, Screener, LITE…) */
function nnName(t) {
  t = String(t || '').trim().replace(/^cr[iy]pto\s*-?\s*cham[aá]n\s*[·:\-–—|]*\s*(?=nova|nexus)/i, ''); // «CriptoChaman - Nova Nexus©» → «Nova Nexus©»
  if (!/^\s*(nova|nexus)/i.test(t)) return t;
  let r = t.replace(/^\s*nova\s*nexus\s*(©|\(c\))?/i, '').replace(/^\s*nova\b\s*(©)?/i, '').replace(/^[\s·:\-–—|]+/, '').trim();
  r = r.replace(/\s*\[.*$/, '').replace(/\s+v?\d+(\.\d+)*\s*$/i, '').replace(/\s+\d+\s*cryptos?$/i, '').trim();
  if (/^oscillat/i.test(r)) r = 'Oscilador';
  else if (/^se[ñn]ales\s*i?a\b|^signals?\b/i.test(r)) r = 'Señales';
  else if (/^i?a\s*signals?/i.test(r)) r = 'IA Signals';
  else if (/^screener/i.test(r)) r = 'Screener';
  else if (/^lite\b/i.test(r)) r = 'LITE';
  else r = r.replace(/\s+v\d+.*$/i, '');
  return r ? 'Nova Nexus© - ' + r : 'Nova Nexus©';
}
const pineName = sid => { const s = scripts.find(x => x.id === sid); return s ? nnName(s.name) : 'Script'; };
function pineInline(code, opts) { // (los de la librería abierta devuelven una promesa: quien la recibe la espera)
  if (isLib(code)) return import('./oss/lib/run.js').then(R => R.run(code, opts.cs || candles, opts)).catch(e => ({ok: false, error: {msg: String(e && e.message || e), line: 0}}));
  try { return window.CCTPine ? CCTPine.run(code, opts.cs || candles, opts) : {ok: false, error: {msg: 'El motor de Pine no está disponible', line: 0}}; }
  catch (e) { return {ok: false, error: {msg: String(e && e.message || e), line: 0}}; }
}
const pineWorkers = [], pineQueue = [], PINE_POOL = Math.max(2, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
function pineDispatch() {
  while (pineQueue.length) {
    let w = pineWorkers.find(x => !x.job);
    if (!w && pineWorkers.length < PINE_POOL) { w = {job: null, wk: null}; pineWorkers.push(w); }
    if (!w) return;
    const j = pineQueue.shift();
    try {
      if (!w.wk) {
        w.wk = new Worker('pine.js');
        w.wk.onmessage = e => { const cur = w.job; if (cur && cur.id === e.data.id) { clearTimeout(cur.t); w.job = null; cur.ok(e.data.result); pineDispatch(); } };
        w.wk.onerror = () => { pineNoWorker = true; try { w.wk.terminate(); } catch {} w.wk = null; const cur = w.job; w.job = null; if (cur) { clearTimeout(cur.t); cur.ok(pineInline(cur.code, cur.opts)); } pineDispatch(); };
      }
      j.id = ++pineSeq; w.job = j;
      j.t = setTimeout(() => { try { w.wk.terminate(); } catch {} w.wk = null; w.job = null; j.ok({ok: false, error: {msg: 'El script tardó demasiado y se detuvo (límite de tiempo en este dispositivo)', line: 0}}); pineDispatch(); }, 45000);
      const o2 = Object.assign({}, j.opts); delete o2.cs; w.wk.postMessage({id: j.id, code: j.code, candles: j.opts.cs || candles, opts: o2});
    } catch { pineNoWorker = true; w.job = null; j.ok(pineInline(j.code, j.opts)); }
  }
}
function pineRunRaw(code, opts) { // Workers aislados (un grupo pequeño: un script pesado no bloquea a los demás), con tiempo límite por script
  opts = Object.assign({}, opts); // exchange del activo: syminfo.tickerid y request.security sin prefijo usan el mismo exchange del gráfico
  if (String(opts.symbol || '').includes('@')) { opts.symKey = opts.symbol; opts.exch = srcOf(opts.symbol); opts.symbol = symOf(opts.symbol); }
  else if (!opts.exch && opts.symbol && opts.symbol === symOf(state.symbol)) { opts.symKey = state.symbol; opts.exch = srcOf(state.symbol); }
  if (typeof Worker === 'undefined' || pineNoWorker) return Promise.resolve(pineInline(code, opts));
  return new Promise(ok => { pineQueue.push({code, opts, ok}); pineDispatch(); });
}
// request.security: la app descarga las velas de Binance que pide el script y repite la corrida una vez
const pineSecCache = new Map();
async function pineSecCandles(sym, itv) {
  const key = sym + '|' + itv, hit = pineSecCache.get(key); if (hit && Date.now() - hit.at < 30000) return hit.data;
  let data = [];
  if (sym.endsWith('@yh')) { // bolsa, índices, divisas y materias primas (NASDAQ:AAPL, TVC:DXY, CBOE:VIX…) desde el servidor de VORTEX
    try { const tf = /^x(\d+)$/.test(itv) ? (+itv.slice(1) >= 1440 ? '1d' : '1h') : itv, r = await fetch(`https://vortex-push.soobroon.workers.dev/yh?s=${encodeURIComponent(sym.slice(0, -3))}&tf=${encodeURIComponent(tf)}`); if (r.ok) { const j = await r.json(); data = Array.isArray(j.cs) ? j.cs : []; } } catch {}
    pineSecCache.set(key, {at: Date.now(), data}); return data;
  }
  if (sym.includes('@')) { try { data = await CCTMarkets.klinesAny(sym, itv, 1000, {closedOnly: false}); } catch {} pineSecCache.set(key, {at: Date.now(), data}); return data; } // otro exchange (BINGX:…, BYBIT:…): sus propias velas
  try {
    if (/^x\d+$/.test(itv)) { // temporalidad sin velas propias en Binance (3 h, 2 D, 45 min…): se juntan velas de la mayor temporalidad que la divide
      const M = +itv.slice(1), base = [[10080, '1w'], [4320, '3d'], [1440, '1d'], [720, '12h'], [480, '8h'], [360, '6h'], [240, '4h'], [120, '2h'], [60, '1h'], [30, '30m'], [15, '15m'], [5, '5m'], [3, '3m'], [1, '1m']].find(([b]) => b <= M && M % b === 0);
      const raw = await getJSON(`${API}/klines?symbol=${sym}&interval=${base[1]}&limit=1000`), out = [], span = M * 6e4;
      for (const d of raw) { const t = Math.floor(d[0] / span) * span, last = out[out.length - 1], c = {t, o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]}; if (last && last.t === t) { last.h = Math.max(last.h, c.h); last.l = Math.min(last.l, c.l); last.c = c.c; last.v += c.v; } else out.push(c); }
      data = out; pineSecCache.set(key, {at: Date.now(), data}); return data;
    }
    const agg = itv === '3M' ? 'q' : itv === '12M' ? 'y' : null, raw = await getJSON(`${API}/klines?symbol=${sym}&interval=${agg ? '1M' : itv}&limit=1000`);
    let cs = raw.map(d => ({t: d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]}));
    if (agg) { const out = [], bucket = t => { const d = new Date(t); return agg === 'y' ? d.getUTCFullYear() : d.getUTCFullYear() * 4 + Math.floor(d.getUTCMonth() / 3); }; for (const c of cs) { const b = bucket(c.t), last = out[out.length - 1]; if (last && last.b === b) { last.h = Math.max(last.h, c.h); last.l = Math.min(last.l, c.l); last.c = c.c; last.v += c.v; } else out.push({b, t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v}); } cs = out.map(({b, ...r}) => r); }
    data = cs;
  } catch {}
  pineSecCache.set(key, {at: Date.now(), data}); return data;
}
async function pineRunFull(code, opts) {
  let res = await pineRunRaw(code, opts);
  if (res && res.ok && res.needs && res.needs.length) {
    const sec = Object.assign({}, opts.sec);
    const need = res.needs.slice(0, 40);
    for (let i = 0; i < need.length; i += 8) await Promise.all(need.slice(i, i + 8).map(async n => { const x = await pineSecCandles(n.symbol, n.interval), k = x.length; sec[n.symbol + '|' + n.interval] = opts.soloCerradas && k > 1 && 2 * x[k - 1].t - x[k - 2].t > Date.now() ? x.slice(0, -1) : x; })); // soloCerradas: sin la vela mayor que sigue abierta
    res = await pineRunRaw(code, Object.assign({}, opts, {sec, timeLimitMs: need.length > 6 ? 26000 : opts.timeLimitMs}));
  }
  return res;
}
const codeDraft = new Map();
/* Lo que Atlas necesita de la app (atlas.js y atlas-radar.js) */
window.CCT_atlasHost = {inputs: () => (state.pine.find(x => x.sid === 'cat:nova-atlas') || {}).inputs || {}, main: !PANE, img: b => symIcon(b), list: () => state.symbols.slice(), uid: () => (fbUser && fbUser.uid) || '',
  can: () => !!((scripts.find(x => x.id === 'cat:nova-atlas') || {}).code),
  async doc(id) { if (PANE || !db || !fbUser) return null; const sn = await db.collection('pro').doc(id).get(); return sn.exists ? sn.data() : null; },
  async candles(key, tf) { const ms = {'1h': 36e5, '4h': 144e5}[tf]; return (await fetchKlinesAny(key, tf, undefined, 1000)).cs.filter(c => c.t + ms <= Date.now()); }, // solo velas cerradas
  redraw: () => scheduleRender(),
  openCfg(group) { openPineDialog('cat:nova-atlas'); if (group && window.CCTAtlasCfg) CCTAtlasCfg.go(group); }, // Ajustes de Atlas, ya en esa sección
  setInputs(o, quiet) { const p = state.pine.find(x => x.sid === 'cat:nova-atlas'); if (!p) return; const n = Object.assign({}, p.inputs); let calc = false; for (const k of Object.keys(o)) { if (o[k] === undefined) delete n[k]; else n[k] = o[k]; if (!/^vx_/.test(k)) calc = true; } p.inputs = n; clearTimeout(this._st); if (quiet) this._st = setTimeout(save, 400); else save(); if (calc) { pineKey = ''; schedulePine(); } scheduleRender(); }, // vx_*: solo dibujo, no se recalcula el indicador. quiet: mientras arrastras, se guarda al soltar
  visDialog: () => openPineDialog('cat:nova-atlas', ['vi']),
  risk: () => Object.assign(sanRisk(state.risk), {cap: riskCap()}), openRisk: pl => CCT_aiHost.risk(pl), toast: m => toast(m),
  async plan(key) { // zonas del plan A+ (siempre 4h) y velas de 1h para confirmarlas; el código es privado y se lee con la cuenta
    const u = this.uid(); if (!u || !this.can()) return null; if (this._pu !== u) { this._pu = u; this._pc = this.doc('nova-plan').then(x => (x && x.code) || '').catch(() => { this._pu = ''; return ''; }); } const code = await this._pc; if (!code) return null;
    const [a, h1] = await Promise.all([this.calc(key, '4h'), this.candles(key, '1h')]); if (!a) return null; const r = await pineRunFull(code, {cs: a.cs, interval: '4h', symbol: key.includes('@') ? key : symOf(key), inputs: {}, name: 'Atlas', timeLimitMs: 20000, soloCerradas: true}); if (!r || !r.ok) return null;
    const z = {t: a.cs.map(c => c.t), up: a.d.up, dn: a.d.dn}; for (const p of r.plots) z[p.title] = p.values; return {z, h1, a}; },
  async calc(key, tf) { // corre Atlas sobre otra moneda o temporalidad, solo con velas cerradas
    const code = (scripts.find(x => x.id === 'cat:nova-atlas') || {}).code, ms = {'1h': 36e5, '4h': 144e5}[tf]; if (!code || !ms) return null;
    const cs = (await fetchKlinesAny(key, tf, undefined, 1000)).cs.filter(c => c.t + ms <= Date.now()); if (cs.length < 260) return null;
    const r = await pineRunFull(code, {cs, interval: tf, symbol: key.includes('@') ? key : symOf(key), inputs: {}, name: 'Atlas', timeLimitMs: 20000, soloCerradas: true}); return r && r.ok && r.tables && r.tables.length ? {d: CCTAtlasCore.read(r), cs} : null; },
  open(key, tf) { if (INTERVALS.includes(tf)) state.interval = tf; const p = state.pine.find(x => x.sid === 'cat:nova-atlas'); if (p) p.on = true; else if (state.pine.length < 12) state.pine.unshift({sid: 'cat:nova-atlas', on: true, inputs: {}}); wlAdd(key); renderFrames(); renderIndicators(); countIndicators(); pineKey = ''; schedulePine(); selectSymbol(key); }};
const pineSig = sid => { const r = pineRes[sid]; return !r ? '' : r.ok ? 'ok' + (r.warnings || []).filter(w => w.level === 'unsupported').length : 'e' + (r.error ? r.error.line + ':' + r.error.msg : ''); };
async function pineRunOne(p) {
  if (pineBusy[p.sid]) { pineDirty[p.sid] = true; return; }
  const sc0 = scripts.find(x => x.id === p.sid); if (sc0 && sc0.lazy && !sc0.code) await ossLoad(sc0);
  const code = codeDraft.get(p.sid) || (sc0 || {}).code; if (!code || !candles.length) return; // lo que estás escribiendo en el editor se ve en vivo sin guardarlo
  const key = `${state.symbol}|${state.interval}|${candles[0].t}`, N0 = candles.length, win = pineWindow(p.sid, N0), cs = win < N0 ? candles.slice(N0 - win) : null; pineBusy[p.sid] = true;
  let res = await pineRunFull(code, {cs: cs || undefined, inputs: p.inputs, interval: state.interval, symbol: symOf(state.symbol), name: pineName(p.sid), timeLimitMs: pineHeavy.has(p.sid) ? 40000 : 12000}); // un script pesado se recalcula con más tiempo
  if (res && res.ok && res.stats && res.stats.bars > 0) pineRate[p.sid] = res.stats.ms / res.stats.bars;
  if (cs && res && res.ok) res = pineShift(res, N0 - win); // con mucha historia: el script corrió sobre las últimas velas y se acomoda en su lugar del gráfico
  pineBusy[p.sid] = false;
  { const t0 = +key.split('|').pop(); if (res && res.ok && candles.length && candles[0].t !== t0 && key === `${state.symbol}|${state.interval}|${t0}`) { const j = Math.round(idxOfTime(t0)); if (j > 0 && candles[j] && candles[j].t === t0) { res = pineShift(res, j); res._key = `${state.symbol}|${state.interval}|${candles[0].t}`; } else res._key = key; } else res._key = key; } // llegaron velas viejas mientras corría: se acomoda igual
  if ((codeDraft.get(p.sid) || (sc0 || {}).code) !== code) { pineDirty[p.sid] = false; pineKey = ''; schedulePine(); return; } // el código cambió mientras corría
  if (res) { res._n = N0; if (RP.on() && N0 > candles.length) { res._key = ''; pineDirty[p.sid] = true; } } // se calculó con velas que en la repetición aún no existen
  const sg0 = pineSig(p.sid); pineRes[p.sid] = res;
  if (!res.ok && /tard/.test((res.error && res.error.msg) || '') && !pineRetried.has(p.sid)) { pineRetried.add(p.sid); pineHeavy.add(p.sid); setTimeout(() => { pineKey = ''; schedulePine(); }, 3000); } else if (res.ok) pineRetried.delete(p.sid); if (res.stats) pineLastMs = Math.max(pineLastMs * .5, res.stats.ms); // los scripts pesados se recalculan con menos frecuencia
  if (pineDirty[p.sid]) { pineDirty[p.sid] = false; pineKey = ''; schedulePine(); }
  if (sg0 !== pineSig(p.sid)) { renderIndicators(); ibRefresh(); } // la lista solo cambia si el indicador pasó de «calculando» a funcionando, o a error (no con cada precio)
  scheduleRender();
}
// Estilo y visibilidad elegidos en la ventana de configuración (no obligan a recalcular el script)
function pineVisibleOn(p, iv) {
  const v = p.vis; if (!v) return true; const m = /^(\d+)([mhdwM])$/.exec(iv); if (!m) return true;
  const o = v[m[2]]; if (!o) return true; if (o.on === false) return false;
  const n = +m[1]; return !((o.min != null && n < o.min) || (o.max != null && n > o.max));
}
function pineStyled(res, p) {
  if (!res || !res.ok || !p.style || !Object.keys(p.style).length) return res;
  const sig = JSON.stringify(p.style); if (res._stSig === sig) return res._st;
  const st = p.style, pal = res.palette.slice(), idxOf = c => { const k = CCTSettings.hexOf(c.color), a = ((c.op != null ? c.op : k.op) / 100).toFixed(3), col = `rgba(${parseInt(k.hex.slice(1, 3), 16)},${parseInt(k.hex.slice(3, 5), 16)},${parseInt(k.hex.slice(5, 7), 16)},${a})`; let i = pal.indexOf(col); if (i < 0) { pal.push(col); i = pal.length - 1; } return i; };
  const out = Object.assign({}, res, {palette: pal});
  out.plots = res.plots.map((pl, i) => { const o = (st.plots || {})[pl.id !== undefined ? pl.id : i]; if (!o) return pl; const q = Object.assign({}, pl); if (o.on === false) q.hidden = true; if (o.lw) q.lw = o.lw; if (o.type) q.style = o.type; if (o.dash) q.dash = o.dash; if (o.color) { const ci = idxOf(o); if (pl.cc !== undefined) q.cc = ci; else q.ci = pl.ci.map(x => x === null ? null : ci); } return q; });
  out.hlines = res.hlines.map((h, i) => { const o = (st.hlines || {})[i]; if (!o) return h; const q = Object.assign({}, h); if (o.on === false) q.hidden = true; if (o.lw) q.lw = o.lw; if (o.dash) q.style = o.dash; if (o.color) q.ci = idxOf(o); return q; });
  out.candles = (res.candles || []).map((k, i) => { const o = (st.plots || {})['c' + i]; return o && o.on === false ? Object.assign({}, k, {hidden: true}) : k; });
  for (const k of ['labels', 'lines', 'boxes', 'tables', 'polylines', 'linefills', 'bgcolors', 'barcolors']) if (st.objs && st.objs[k] && st.objs[k].on === false) out[k] = [];
  if (st.shapes) out.shapes = res.shapes.map((s2, i) => { const o = st.shapes[i]; if (!o) return s2; if (o.on === false) return null; const q = Object.assign({}, s2); if (o.size) q.size = o.size; if (o.color || o.tcolor) { const ci = o.color ? idxOf(o) : null, ti = o.tcolor ? idxOf({color: o.tcolor, op: 100}) : null; q.pts = s2.pts.map(pt => { const r = pt.slice(); if (ci !== null) r[2] = ci; if (ti !== null && r.length > 3) r[3] = ti; return r; }); } return q; }).filter(Boolean);
  out.fills = res.fills.map((f, i) => { const o = (st.fills || {})[i]; if (!o) return f; const q = Object.assign({}, f); if (o.on === false) q.hidden = true; if (o.color) { delete q.ci; q.cc = idxOf(o); } return q; });
  const G = st.general && st.general.g; if (G) { if (typeof G.prec === 'number') out._prec = G.prec; if (G.vals === false) out._noVals = true; } res._stSig = sig; res._st = out; return out;
}
function pineDialogData(p, r) {
  const colorOf = ci => ci === null || ci === undefined || ci < 0 ? null : r.palette[ci];
  const toHex = c => { const m = /rgba?\((\d+),(\d+),(\d+)(?:,([\d.]+))?/.exec(c || ''); return m ? '#' + [m[1], m[2], m[3]].map(x => (+x).toString(16).padStart(2, '0')).join('') + (m[4] !== undefined && +m[4] < 1 ? Math.round(+m[4] * 255).toString(16).padStart(2, '0') : '') : '#2962ff'; };
  const plots = r.plots.map((pl, i) => { const u = pl.cc !== undefined ? [pl.cc] : [...new Set((pl.ci || []).filter(x => x !== null))]; return {key: pl.id !== undefined ? pl.id : i, title: pl.title, color: toHex(colorOf(u[0])), dynamic: u.length > 1, lw: pl.lw || 2, canWidth: true, type: /^(line|stepline|histogram|columns|area|areabr|circles|cross|linebr|steplinebr|stepline_diamond)$/.test(pl.style) ? pl.style : 'line', dash: 'solid'}; })
    .concat((r.candles || []).map((k, i) => ({key: 'c' + i, title: k.title, color: toHex(colorOf(k.ci.find(x => x !== null && x !== undefined))), dynamic: true, lw: 1, canWidth: false})));
  const objects = [['labels', 'Etiquetas'], ['lines', 'Líneas'], ['boxes', 'Cajas'], ['polylines', 'Polilíneas'], ['linefills', 'Rellenos entre líneas'], ['tables', 'Tablas'], ['bgcolors', 'Fondo coloreado (bgcolor)'], ['barcolors', 'Velas coloreadas (barcolor)']].map(([key, label]) => ({key, label, count: key === 'bgcolors' || key === 'barcolors' ? (r[key] || []).filter(e => e.pts && e.pts.length).length : (r[key] || []).length}));
  return {title: pineName(p.sid), inputs: window.CCTAtlas && String(p.sid).startsWith('cat:nova-atlas') ? CCTAtlas.mix(r.inputs) : r.inputs, values: p.inputs || {}, plots, hlines: r.hlines.map((h, i) => ({key: i, title: h.title, price: h.price, color: toHex(colorOf(h.ci)), lw: h.lw || 1, dash: h.style || 'dashed'})), fills: r.fills.map((f, i) => ({key: i, title: 'Relleno ' + (i + 1), color: toHex(colorOf(f.cc !== undefined ? f.cc : (f.ci || []).find(x => x !== null && x !== undefined))), dynamic: f.cc === undefined})), objects, shapes: r.shapes.map((s2, i) => ({key: i, title: s2.title, kind: s2.kind, color: toHex(colorOf((s2.pts[0] || [])[2])), tcolor: toHex(colorOf((s2.pts[0] || [])[3])), size: s2.size || 'auto'})), style: p.style || {}, vis: p.vis || {}};
}
function openPineDialog(sid, tabs) {
  const cur = () => state.pine.find(x => x.sid === sid), p0 = cur(), r = pineRes[sid]; // cur: siempre el de ahora. La sincronización y Deshacer reemplazan la lista; con el de cuando se abrió, los cambios se perdían
  if (!p0) return; if (sid === 'cat:nova-atlas' && !tabs && window.CCTAtlasCfg && r && r.ok) { CCTAtlasCfg.open(r.inputs); return; }
  if (!r || !r.ok) { toast(r ? 'Error del script: ' + ((r.error && r.error.msg) || 'desconocido') + (r.error && r.error.line ? ' (línea ' + r.error.line + ')' : '') : 'Espera a que termine de calcularse'); return; }
  CCTSettings.open(liveCfg(Object.assign(pineDialogData(p0, r), tabs ? {tabs} : {}, {onApply: res => {
    const p = cur(); if (!p) return; const inChanged = JSON.stringify(res.inputs) !== JSON.stringify(p.inputs || {});
    p.inputs = res.inputs; p.style = res.style; p.vis = res.vis; if (!Object.keys(p.style).length) delete p.style; if (!Object.keys(p.vis).length) delete p.vis;
    save(); if (inChanged) { pineKey = ''; schedulePine(); } renderIndicators(); scheduleRender(); toast('Configuración aplicada');
  }}), () => ({inputs: jcopy(p0.inputs), style: jcopy(p0.style), vis: jcopy(p0.vis)}),
  s0 => { const p = cur(); if (!p) return; const inCh = JSON.stringify(s0.inputs || {}) !== JSON.stringify(p.inputs || {}); for (const k of ['inputs', 'style', 'vis']) { if (s0[k] === undefined) delete p[k]; else p[k] = s0[k]; } if (inCh) { pineKey = ''; schedulePine(); } renderIndicators(); scheduleRender(); }));
}
/* ───────── Imagen de referencia de cada script que subes (se genera sola, en este dispositivo) ───────── */
const PREV_KEY = 'cct_prev_v1', prevBusy = new Set();
let prevStore = (() => { try { return JSON.parse(localStorage.getItem(PREV_KEY)) || {}; } catch { return {}; } })();
const codeHash = c => { let h = 5381; for (let i = 0; i < c.length; i++) h = ((h << 5) + h + c.charCodeAt(i)) | 0; return c.length + ':' + h; };
function scriptPrev(x) { const e = prevStore[x.id]; if (e && e.h === codeHash(x.code)) return e.u; genPrev(x); return null; }
async function genPrev(x) {
  if (prevBusy.has(x.id) || !window.CCTPinePreview || !window.CCTPine) return; prevBusy.add(x.id);
  const h = codeHash(x.code); let u = '';
  try {
    const cs = CCTPinePreview.sampleCandles(), res = await pineRunRaw(x.code, {interval: '60', symbol: 'BTCUSDT', name: x.name, timeLimitMs: 9000, cs});
    u = res && res.ok ? CCTPinePreview.render(res, cs, {title: x.name}) : 'err';
  } catch { u = 'err'; }
  prevBusy.delete(x.id); prevStore[x.id] = {h, u};
  try { localStorage.setItem(PREV_KEY, JSON.stringify(prevStore)); } catch { for (const k of Object.keys(prevStore)) if (k !== x.id) delete prevStore[k]; try { localStorage.setItem(PREV_KEY, JSON.stringify(prevStore)); } catch {} }
  if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh();
  renderIndicators();
}
const prevImg = x => { if (x.id === 'cat:nova-lite') return novaLitePreviewSvg().replace('class="nova-prev"', 'class="pine-prev nl-prev"'); const u = scriptPrev(x); return u && u !== 'err' ? `<img class="pine-prev" alt="Imagen de ${esc(x.name)}" src="${u}">` : `<div class="pine-prev ph">${u === 'err' ? 'Sin imagen: el script no se pudo calcular' : 'Generando imagen…'}</div>`; };
window.__cctScripts = {addScript, store: () => prevStore}; // expuesto para pruebas
window.__cctHist = {state: () => ({n: candles.length, first: candles.length ? candles[0].t : 0, last: candles.length ? candles[candles.length - 1].t : 0, pan, visible, done: hist.done, busy: hist.busy, mid: geo && candles.length ? candles[clamp(Math.round((geo.start + geo.end) / 2), 0, candles.length - 1)].t : 0, gaps: (() => { let g = 0, iv = IV_MS[state.interval]; for (let i = 1; i < candles.length; i++) if (candles[i].t - candles[i - 1].t !== iv) g++; return g; })()}), refresh: () => loadCandles(true)}; // historial (pruebas)
const pineRetried = new Set(), pineHeavy = new Set(); // scripts que necesitan más de 12 s
function schedulePine() {
  if (!candles.length || !activePine().length) return;
  const key = `${state.symbol}|${state.interval}|${candles[0].t}|${candles.length}`, wait = RP.on() ? Math.max(0, Math.max(key !== pineKey ? 220 : 1500, 3 * pineLastMs) - (Date.now() - pineLast)) : key !== pineKey ? 0 : Math.max(0, Math.max(1500, 6 * pineLastMs) - (Date.now() - pineLast));
  clearTimeout(pineTimer);
  pineTimer = setTimeout(() => { pineKey = key; pineLast = Date.now(); activePine().forEach(pineRunOne); }, wait);
}

/* ───────── Catálogo: indicadores Pine listos para añadir ───────── */
const CAT_SYMS = 'BTC ETH BNB SOL XRP DOGE ADA AVAX LINK DOT TRX LTC BCH ATOM UNI NEAR APT ARB OP FIL INJ SUI SEI TIA RUNE AAVE MKR ALGO XLM HBAR ETC SAND MANA GALA IMX PEPE SHIB WLD FET RNDR'.split(' ').map(x => 'BINANCE:' + x + 'USDT');
/* Vista previa de Nova LITE · Smart Money Concepts: estructura (HH/HL, BOS, CHoCH), order blocks, FVG, barrida de liquidez y premium/descuento */
function novaLitePreviewSvg() {
  const W = 320, X = i => 18 + i * 10.6, F = 'font-family="Inter,system-ui,sans-serif"';
  // la historia: baja con mínimos más bajos → barre la liquidez → CHoCH → mínimo más alto → BOS → retroceso al FVG / order block → máximo más alto
  const path = [66, 72, 70, 80, 95, 84, 74, 64, 70, 78, 86, 76, 66, 56, 48, 44, 50, 56, 60, 52, 44, 38, 34, 30, 34, 28, 24];
  let c = '', v = 60; const cs = path.map((t, i) => { const o = v, cl = t; v = cl; return [o, cl, Math.min(o, cl) - 3 - (i % 3), Math.max(o, cl) + 3 + ((i + 1) % 3)]; });
  const tag = (x, y, t, f) => `<rect x="${x}" y="${y}" width="${t.length * 5.4 + 9}" height="12" rx="3.5" fill="${f}"/><text x="${x + 4.5}" y="${y + 8.8}" font-size="7.6" font-weight="800" fill="#fff" ${F}>${t}</text>`;
  c += `<rect x="10" y="8" width="${W - 20}" height="30" rx="4" fill="#f23645" opacity=".07"/><rect x="10" y="82" width="${W - 20}" height="30" rx="4" fill="#089981" opacity=".08"/>`;
  c += `<text x="16" y="18" font-size="6.8" fill="#f2364599" font-weight="800" letter-spacing=".6" ${F}>PREMIUM</text><text x="${W - 14}" y="108" font-size="6.8" fill="#08998199" text-anchor="end" font-weight="800" letter-spacing=".6" ${F}>DESCUENTO</text>`;
  c += `<line x1="10" x2="${W - 10}" y1="60" y2="60" stroke="#8796ab" stroke-dasharray="2 4" opacity=".35"/>`;
  c += `<rect x="${X(10) - 5}" y="80" width="${X(26) - X(10) + 10}" height="10" fill="#089981" opacity=".22"/><rect x="${X(10) - 5}" y="80" width="${X(26) - X(10) + 10}" height="10" fill="none" stroke="#14b88f" stroke-width=".8" opacity=".75"/>` + tag(X(13), 92, 'OB +', '#0b8f72');
  c += `<rect x="${X(14) - 5}" y="50" width="${X(26) - X(14) + 10}" height="9" fill="#ffd54f" opacity=".17"/>` + tag(X(23), 38.5, 'FVG', '#a8861a');
  c += `<line x1="${X(1)}" x2="${X(4) + 6}" y1="98.5" y2="98.5" stroke="#c792ea" stroke-width="1" stroke-dasharray="1.5 2.2"/><text x="${X(0) - 4}" y="107" font-size="6.6" fill="#d7a8f5" font-weight="700" ${F}>$$$ barrida</text>`;
  c += `<line x1="${X(1)}" x2="${X(8)}" y1="66" y2="66" stroke="#ffb74d" stroke-width="1.1" stroke-dasharray="4 2"/><text x="${X(2)}" y="63" font-size="7.4" font-weight="800" fill="#ffb74d" ${F}>CHoCH</text>`;
  c += `<line x1="${X(7)}" x2="${X(13)}" y1="61" y2="61" stroke="#8ab4ff" stroke-width="1.1" stroke-dasharray="4 2"/><text x="${X(9)}" y="58" font-size="7.4" font-weight="800" fill="#8ab4ff" ${F}>BOS</text>`;
  cs.forEach((k, i) => { const up = k[1] <= k[0], col = up ? '#12b886' : '#f23645'; c += `<line x1="${X(i)}" x2="${X(i)}" y1="${k[2]}" y2="${k[3]}" stroke="${col}" stroke-width="1.1"/><rect x="${X(i) - 3.2}" y="${Math.min(k[0], k[1])}" width="6.4" height="${Math.max(1.6, Math.abs(k[0] - k[1]))}" rx=".8" fill="${col}"/>`; });
  [[4, 'LL', 1], [7, 'LH', 0], [10, 'HL', 1], [15, 'HH', 0], [18, 'HL', 1], [26, 'HH', 0]].forEach(([i, t, lo]) => { const k = cs[i]; c += `<text x="${X(i)}" y="${lo ? k[3] + 9 : k[2] - 4}" font-size="7" font-weight="800" fill="${lo ? '#4cd6b0' : '#ff8a95'}" text-anchor="middle" ${F}>${t}</text>`; });
  return `<svg class="nova-prev" viewBox="0 0 ${W} 120" role="img" aria-label="Vista previa de Nova LITE: estructura de mercado (LL, HL, HH), CHoCH, BOS, order block, FVG, barrida de liquidez y zonas premium y descuento"><defs><linearGradient id="nlBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1421"/><stop offset="1" stop-color="#111b2e"/></linearGradient></defs><rect width="${W}" height="120" rx="10" fill="url(#nlBg)"/>${c}</svg>`;
}
function catPreviewSvg(id) {
  if (id === 'nova-nexus') return novaPreviewSvg();
  if (id === 'nova-lite') return novaLitePreviewSvg(); // ilustración propia, con el mismo estilo que Nova Nexus
  const bg = '<rect width="300" height="130" fill="#0b0e14"/>';
  if (id === 'nova-osc') {
    let a = '', b = '', f = ''; const n = 40, X = i => 8 + i * 7.1;
    const flux = i => 65 - Math.sin(i / 4.2) * 30 - Math.cos(i / 9) * 10, mom = i => 65 - Math.sin((i - 3) / 4.2) * 24 - Math.cos(i / 9) * 8;
    for (let i = 0; i < n; i++) { a += `${i ? 'L' : 'M'}${X(i).toFixed(1)},${flux(i).toFixed(1)}`; b += `${i ? 'L' : 'M'}${X(i).toFixed(1)},${mom(i).toFixed(1)}`; }
    f = `${a}L${X(n - 1)},65L${X(0)},65Z`;
    return `<svg class="nova-prev" viewBox="0 0 300 130" xmlns="http://www.w3.org/2000/svg">${bg}<line x1="0" x2="300" y1="30" y2="30" stroke="#444" stroke-dasharray="3 3"/><line x1="0" x2="300" y1="100" y2="100" stroke="#444" stroke-dasharray="3 3"/><line x1="0" x2="300" y1="65" y2="65" stroke="#333"/><path d="${f}" fill="rgba(0,230,118,.22)"/><path d="${a}" fill="none" stroke="#00e676" stroke-width="1.6"/><path d="${b}" fill="none" stroke="#ff9800" stroke-width="1.2"/><circle cx="${X(10)}" cy="${flux(10)}" r="3" fill="#ff2d55"/><circle cx="${X(29)}" cy="${flux(29)}" r="3" fill="#00e676"/><rect x="0" y="120" width="300" height="10" fill="#1c1c3d"/><rect x="${X(20)}" y="120" width="60" height="10" fill="#00e676" opacity=".7"/><text x="8" y="12" font-size="9" fill="#a5a5ff" font-weight="700">Nova Oscillator · Flux + Momentum</text></svg>`;
  }
  if (id === 'nova-atlas') { // territorio, zonas y dos escenarios con su probabilidad
    let cs = ''; const n = 30, X = i => 10 + i * 5.4, ser = i => i < 15 ? 62 + Math.sin(i * .9) * 16 : 62 + Math.sin(i * .75) * 17, y = v => 118 - v, U = '#35d39a', D = '#ff6370';
    for (let i = 0; i < n; i++) { const o = ser(i), c = ser(i + 1), col = c >= o ? U : D; cs += `<line x1="${X(i)}" x2="${X(i)}" y1="${y(Math.max(o, c) + 3)}" y2="${y(Math.min(o, c) - 3)}" stroke="${col}"/><rect x="${X(i) - 1.8}" y="${y(Math.max(o, c))}" width="3.6" height="${Math.max(2, Math.abs(c - o))}" fill="${col}"/>`; }
    const xe = X(n - 1) + 4, ye = y(ser(n)), chip = (cx, cy, t, c) => `<rect x="${cx}" y="${cy - 8}" width="34" height="16" rx="8" fill="${c}"/><text x="${cx + 17}" y="${cy + 3.5}" font-size="9" font-weight="700" fill="#08110d" text-anchor="middle">${t}</text>`;
    return `<svg class="nova-prev" viewBox="0 0 300 130" xmlns="http://www.w3.org/2000/svg">${bg}<rect x="10" y="33" width="${X(n - 1) - 6}" height="46" fill="#8c9dbd" opacity=".08"/><rect x="10" y="33" width="${X(n - 1) - 6}" height="46" fill="none" stroke="#8c9dbd" stroke-opacity=".4" stroke-dasharray="3 4"/><rect x="60" y="28" width="236" height="8" fill="${D}" opacity=".22"/><rect x="60" y="76" width="236" height="8" fill="${U}" opacity=".22"/>${cs}<path d="M${xe},${ye}C${xe + 40},${ye} ${xe + 40},32 ${xe + 92},32" fill="none" stroke="${U}" stroke-width="3" stroke-linecap="round"/><path d="M${xe},${ye}C${xe + 40},${ye} ${xe + 40},80 ${xe + 92},80" fill="none" stroke="${D}" stroke-width="1.8" stroke-linecap="round"/>${chip(xe + 44, 38, '64 %', U)}${chip(xe + 44, 76, '36 %', D)}<rect x="10" y="118" width="86" height="5" fill="#8c9dbd" opacity=".45"/><rect x="96" y="118" width="60" height="5" fill="${U}"/><rect x="156" y="118" width="140" height="5" fill="#8c9dbd" opacity=".45"/></svg>`;
  }
  if (id === 'nova-orbita') { // órbitas de cada movimiento y el dial
    const arc = (x0, y0, x1, y1, c, w) => `<path d="M${x0},${y0}C${x0},${(y0 + (y1 - y0) * .55).toFixed(1)} ${(x0 + (x1 - x0) * .45).toFixed(1)},${y1} ${x1},${y1}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`, U = '#11cf77', D = '#d11645';
    return `<svg class="nova-prev" viewBox="0 0 300 130" xmlns="http://www.w3.org/2000/svg">${bg}<g opacity=".6">${arc(12, 58, 48, 104, D, 1.4)}${arc(48, 104, 84, 54, U, 1.4)}${arc(84, 54, 112, 88, D, 1.4)}</g>${arc(112, 88, 176, 24, U, 2.6)}<circle cx="176" cy="24" r="4.5" fill="${U}"/><circle cx="118" cy="99" r="3.6" fill="${U}"/><circle cx="54" cy="116" r="2.6" fill="${U}" opacity=".6"/><circle cx="90" cy="42" r="2.6" fill="${D}" opacity=".6"/><g transform="translate(242 65)"><circle r="44" fill="none" stroke="#fff" stroke-opacity=".16" stroke-dasharray="1 5" stroke-linecap="round"/><circle r="33" fill="none" stroke="#fff" stroke-opacity=".09" stroke-width="5"/><circle r="33" fill="none" stroke="${U}" stroke-width="5" stroke-linecap="round" stroke-dasharray="149 208" transform="rotate(-90)"/><circle cx="38" cy="-22" r="4.5" fill="${U}"/><text y="1" font-size="13" font-weight="700" fill="${U}" text-anchor="middle">LONG</text><text y="14" font-size="9" fill="#8a94a6" text-anchor="middle">72</text></g></svg>`;
  }
  if (id === 'nova-quasar') { // una línea, velas apagadas en espera y la proyección
    let cs = ''; const n = 34, X = i => 10 + i * 5.6, ser = i => i < 12 ? 38 + Math.sin(i * 1.1) * 5 : 38 + (i - 12) * 2.4 + Math.sin(i / 1.7) * 5, y = v => 116 - v, U = '#19d3a2';
    for (let i = 0; i < n; i++) { const o = ser(i), c = ser(i + 1), col = i < 13 ? '#4a5262' : U; cs += `<line x1="${X(i)}" x2="${X(i)}" y1="${y(Math.max(o, c) + 3)}" y2="${y(Math.min(o, c) - 3)}" stroke="${col}"/><rect x="${X(i) - 1.8}" y="${y(Math.max(o, c))}" width="3.6" height="${Math.max(2, Math.abs(c - o))}" fill="${col}"/>`; }
    let ln = ''; for (let i = 13; i < n; i++) ln += `${i === 13 ? 'M' : 'L'}${X(i)},${y(16 + (i - 13) * 2.4)}`; const x0 = X(n - 1), y0 = y(ser(n)); let a = `M${x0},${y0}`, b = a; for (let k = 1; k <= 8; k++) { const d = 34 * Math.sqrt(k / 8); a += `L${x0 + k * 11},${y0 - d}`; b += `L${x0 + k * 11},${y0 + d}`; }
    return `<svg class="nova-prev" viewBox="0 0 300 130" xmlns="http://www.w3.org/2000/svg">${bg}<path d="${a}V${y0 + 34}${b.slice(1).split('L').slice(1).reverse().map(p => 'L' + p).join('')}Z" fill="${U}" opacity=".1"/><path d="${a}" fill="none" stroke="${U}" stroke-width="1.8"/><path d="${b}" fill="none" stroke="${U}" opacity=".4"/>${cs}<path d="${ln}" fill="none" stroke="${U}" stroke-width="6" opacity=".16"/><path d="${ln}" fill="none" stroke="${U}" stroke-width="2"/><circle cx="${X(13)}" cy="${y(20)}" r="3.4" fill="${U}"/></svg>`;
  }
  if (id === 'nova-sig') {
    let cs = '', px = 0; const n = 30, X = i => 10 + i * 6.4, yy = v => 112 - v;
    const ser = i => 48 + Math.sin(i / 3.2) * 20 + (i > 15 ? (i - 15) * 1.6 : 0);
    for (let i = 0; i < n; i++) { const o = ser(i), c = ser(i + 1), hi = Math.max(o, c) + 5, lo = Math.min(o, c) - 5, up = c >= o, col = up ? '#11cf77' : '#d11645'; cs += `<line x1="${X(i)}" x2="${X(i)}" y1="${yy(hi)}" y2="${yy(lo)}" stroke="${col}"/><rect x="${X(i) - 2.2}" y="${yy(Math.max(o, c))}" width="4.4" height="${Math.max(2, Math.abs(c - o))}" fill="${col}"/>`; }
    const ex = X(14), ey = yy(ser(15) - 6), tp = k => `<line x1="${ex}" x2="248" y1="${k[0]}" y2="${k[0]}" stroke="${k[1]}" stroke-dasharray="${k[2] ? '4 3' : ''}"/><rect x="248" y="${k[0] - 5}" width="22" height="10" rx="2" fill="${k[1]}" opacity=".85"/><text x="259" y="${k[0] + 3}" font-size="7" fill="#fff" text-anchor="middle" font-weight="700">${k[3]}</text>`;
    return `<svg class="nova-prev" viewBox="0 0 300 130" xmlns="http://www.w3.org/2000/svg">${bg}${cs}${tp([ey + 14, '#ff4444', 0, 'SL'])}${tp([ey - 16, '#11cf77', 1, 'TP1'])}${tp([ey - 30, '#00aaff', 1, 'TP2'])}${tp([ey - 46, '#ff9900', 1, 'TP3'])}<line x1="${ex}" x2="248" y1="${ey}" y2="${ey}" stroke="#8796ab" stroke-dasharray="3 3" opacity=".7"/><rect x="${ex - 17}" y="${ey + 6}" width="34" height="13" rx="3" fill="#11cf77"/><text x="${ex}" y="${ey + 15.5}" font-size="8" fill="#fff" text-anchor="middle" font-weight="700">▲ D+</text><rect x="${X(26) - 10}" y="${yy(ser(27) + 11) - 15}" width="20" height="12" rx="3" fill="#d11645"/><text x="${X(26)}" y="${yy(ser(27) + 11) - 6}" font-size="8" fill="#fff" text-anchor="middle" font-weight="700">▼</text><rect x="198" y="108" width="96" height="16" fill="#000" opacity=".6" stroke="#555"/><text x="204" y="119" font-size="8" fill="#11cf77" font-weight="700">BUY</text><text x="236" y="119" font-size="8" fill="#11cf77" font-weight="700">4/5 ****</text></svg>`;
  }
  let rows = ''; const names = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA'], sg = [1, 0, -1, 2, 0, -2, 1];
  names.forEach((nm, i) => { const y = 26 + i * 14, c = sg[i] > 0 ? '#00e676' : sg[i] < 0 ? '#ff2d55' : '#40405c', t = sg[i] > 0 ? 'LONG' : sg[i] < 0 ? 'SHORT' : '—'; rows += `<rect x="40" y="${y - 10}" width="220" height="13" fill="${i % 2 ? '#0c0c16' : '#13131f'}"/><text x="48" y="${y}" font-size="9" fill="#eaeaff" font-weight="700">${nm}</text><text x="130" y="${y}" font-size="9" fill="${c}" font-weight="700">${t}</text><text x="200" y="${y}" font-size="9" fill="#b366ff">${sg[i] ? Math.abs(sg[i]) + 2 + '/5' : ''}</text>`; });
  return `<svg class="nova-prev" viewBox="0 0 300 130" xmlns="http://www.w3.org/2000/svg">${bg}<rect x="39" y="5" width="222" height="120" fill="none" stroke="#8a6bff"/><rect x="40" y="6" width="220" height="13" fill="#1c1c3d"/><text x="48" y="16" font-size="9" fill="#a5a5ff" font-weight="700">SÍMBOLO</text><text x="130" y="16" font-size="9" fill="#a5a5ff" font-weight="700">SEÑAL</text><text x="200" y="16" font-size="9" fill="#a5a5ff" font-weight="700">SCORE</text>${rows}</svg>`;
}
const catPineOf = c => state.pine.find(p => p.sid === 'cat:' + c.id);
function catalogCards(list) {
  return (list || window.CCTCatalog || []).map(c => {
    const p = catPineOf(c);
    return `<div class="nova-card ${p && p.on ? 'on' : ''}">${catPreviewSvg(c.id)}<div class="nova-body"><div><b>${esc(nnName(c.name))} ${c.tier === 'pro' ? '<span class="prem-tag"><svg viewBox="0 0 24 24"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg>PRO</span>' : '<span class="free-tag">GRATIS</span>'}</b><small>${esc(c.desc)}</small>${p ? (pineRes[p.sid] ? (pineRes[p.sid].ok ? '' : `<small class="pine-err">Error${pineRes[p.sid].error.line ? ' · línea ' + pineRes[p.sid].error.line : ''}: ${esc(pineRes[p.sid].error.msg)}</small><button class="small-button" data-pine-retry="${p.sid}">↻ Reintentar</button>`) : '<small>Calculando…</small>') : ''}</div><div class="script-btns">${p ? `<button class="small-button" data-pine-set="${p.sid}">${I('gear', 14)} Configurar</button><button class="toggle ${p.on ? 'on' : ''}" data-pine-tog="${p.sid}" aria-pressed="${!!p.on}" aria-label="Activar ${esc(c.name)}"></button>` : `<button class="small-button" data-cat-add="${c.id}">＋ Añadir</button>`}</div></div></div>`;
  }).join('');
}
document.addEventListener('click', e => { const b = e.target.closest('[data-std-set]'); if (b) openStdDialog(b.dataset.stdSet); const r = e.target.closest('[data-pine-retry]'); if (r) { delete pineRes[r.dataset.pineRetry]; pineKey = ''; schedulePine(); renderIndicators(); if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh(); } });
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-cat-add]'); if (!b) return;
  const c = (window.CCTCatalog || []).find(x => x.id === b.dataset.catAdd); if (!c) return;
  if (!c.code) { if (fbUser) { toast('Cargando el indicador desde tu cuenta…'); loadProCode(); } else { toast('Inicia sesión con tu cuenta Infinity para usar este indicador'); if (window.CCT_signIn) CCT_signIn(); } return; }
  if (!state.pine.some(p => p.sid === 'cat:' + c.id && p.on) && pineFull()) return;
  const sid = 'cat:' + c.id;
  const inputs = {};
  if (c.id === 'nova-scr') { const r = await pineRunRaw(c.code, {interval: state.interval, symbol: symOf(state.symbol), timeLimitMs: 12000}); if (r && r.ok) r.inputs.filter(i => i.type === 'symbol').forEach((i, k) => { inputs[i.key] = CAT_SYMS[k] || ''; }); }
  if (!state.pine.some(p => p.sid === sid)) state.pine.push({sid, on: true, inputs});
  save(); renderIndicators(); countIndicators(); pineKey = ''; schedulePine(); toast(c.id === 'nova-scr' ? 'Añadido: calcula 40 símbolos, puede tardar unos segundos' : 'Añadido al gráfico');
  if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh();
});

function pineSection() {
  const rows = state.pine.map(p => {
    const s = scripts.find(x => x.id === p.sid); if (!s) return ''; if ((window.CCTCatalog || []).some(c => c.code === s.code)) return ''; const r = pineRes[p.sid]; let st;
    if (!p.on) st = 'Apagado'; else if (!r) st = 'Calculando…';
    else if (!r.ok) st = `<span class="pine-err">Error${r.error.line ? ' · línea ' + r.error.line : ''}: ${esc(r.error.msg)}</span>`;
    else { const u = r.warnings.filter(w => w.level === 'unsupported').length; st = `${r.plots.length} plot${r.plots.length === 1 ? '' : 's'} · ` + (u ? `<span class="pine-warn">${I('warn', 14)} ${u} aviso${u > 1 ? 's' : ''} de no soportado</span>` : r.warnings.length ? `${r.warnings.length} aviso${r.warnings.length > 1 ? 's' : ''}` : 'sin avisos') + (r.meta.overlay ? '' : ' · panel propio') + (r.strategy ? ` · <b class="${r.strategy.stats.net >= 0 ? 'positive' : 'negative'}">Estrategia ${r.strategy.stats.net >= 0 ? '+' : ''}${r.strategy.stats.netPct.toFixed(2)}% · ${r.strategy.tradesTotal} ops</b>` : ''); }
    return `<div class="setting-row pine-row">${prevImg(s)}<div><b>${esc(nnName(s.name))}</b><small>${st}</small>${r && r.ok ? `<select class="pane-sel" data-pine-pane="${p.sid}" aria-label="Panel"><option value="" ${!p.pane ? 'selected' : ''}>Panel: automático (${r.meta.overlay ? 'sobre el gráfico' : 'abajo'})</option><option value="main" ${p.pane === 'main' ? 'selected' : ''}>Panel: sobre el gráfico</option><option value="top" ${p.pane === 'top' ? 'selected' : ''}>Panel: arriba (propio)</option><option value="bottom" ${p.pane === 'bottom' ? 'selected' : ''}>Panel: abajo (propio)</option></select>` : ''}</div><div class="script-btns">${r && r.ok && r.strategy ? `<button class="small-button" data-pine-rep="${p.sid}" aria-label="Informe">${I('chart', 16)}</button>` : ''}<button class="small-button" data-pine-set="${p.sid}" aria-label="Ajustes">${I('gear', 16)}</button><button class="small-button danger" data-pine-del="${p.sid}" aria-label="Quitar">✕</button><button class="toggle ${p.on ? 'on' : ''}" data-pine-tog="${p.sid}" aria-pressed="${p.on}" aria-label="Activar"></button></div></div>`;
  }).join('');
  return `<div class="pine-head"><b>Scripts de Pine</b><small>Pega código de TradingView: se interpreta aquí y se dibuja en el gráfico</small></div>${rows}<div class="setting-row"><button class="primary" data-pine-new="1">＋ Pegar / convertir Pine</button></div>`;
}

/* ───────── Informe de estrategia (backtest) ───────── */
async function fetchKlinesPaged(sym, itv, count) { // hasta 10 000 velas, de 1000 en 1000 hacia atrás
  let out = [], end = null; count = Math.min(10000, count);
  while (out.length < count) {
    let raw; try { raw = await getJSON(`${API}/klines?symbol=${sym}&interval=${itv}&limit=1000${end ? '&endTime=' + end : ''}`); }
    catch (e) { if (out.length || !window.CCTMarkets) throw e; return (await CCTMarkets.klinesAny(sym, itv, Math.min(1000, count), {closedOnly: false})).slice(-count); }
    if (!raw.length) break; out = raw.map(d => ({t: d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5]})).concat(out); end = raw[0][0] - 1; if (raw.length < 1000) break;
  }
  return out.slice(-count);
}
function downloadText(name, text, mime = 'text/csv') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type: mime + ';charset=utf-8'})); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); }
function openStrategyReport(sid) {
  const r0 = pineRes[sid]; if (!r0 || !r0.ok || !r0.strategy) { toast('Esta estrategia aún no tiene resultados'); return; }
  let S = r0.strategy, rc = candles, rsym = state.symbol, ritv = state.interval, nBars = candles.length, busy = false;
  const money = v => v == null ? '—' : (v < 0 ? '−' : '') + Math.abs(v).toLocaleString('en-US', {maximumFractionDigits: 2}), pc = v => v == null || !Number.isFinite(v) ? '—' : v.toFixed(2) + '%', cls = v => v > 0 ? 'positive' : v < 0 ? 'negative' : '';
  const card = (l, v, c) => `<div class="rep-card"><small>${l}</small><b class="${c || ''}">${v}</b></div>`;
  const el = document.createElement('div'); el.className = 'cfg-overlay';
  el.innerHTML = `<div class="cfg-dlg" role="dialog" aria-modal="true" aria-label="Informe de estrategia"><div class="cfg-head"><strong>${esc(S.title || pineName(sid))}</strong><button class="cfg-x" aria-label="Cerrar">✕</button></div>
    <div class="rep-ctl"><select id="rpSym" aria-label="Activo">${[...new Set([state.symbol, ...state.symbols])].map(s => `<option value="${s}" ${s === rsym ? 'selected' : ''}>${esc(base(s))}</option>`).join('')}</select><select id="rpTf" aria-label="Temporalidad">${INTERVALS.map(t => `<option ${t === ritv ? 'selected' : ''}>${t}</option>`).join('')}</select><select id="rpN" aria-label="Historial">${[500, 1000, 3000, 5000, 10000].map(n => `<option value="${n}" ${n === 1000 ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="small-button" id="rpGo">Recalcular</button></div>
    <div class="cfg-tabs"><button data-rt="sum" class="on">Resumen</button><button data-rt="tr">Operaciones</button><button data-rt="par">Supuestos</button></div>
    <div class="cfg-body" id="repBody"></div><div class="cfg-foot"><button class="cfg-btn" data-act="csvT">${I('download', 14)} Operaciones</button><button class="cfg-btn" data-act="csvE">${I('download', 14)} Capital</button><span class="cfg-sp"></span><button class="cfg-btn cfg-ok" data-act="cancel">Cerrar</button></div></div>`;
  document.body.appendChild(el);
  const body = el.querySelector('#repBody'); let tab = 'sum';
  const drawEq = cv => {
    const eq = S.equity, n = eq.length, st = S.stats, w = cv.clientWidth || 320, h = 150, dpr = window.devicePixelRatio || 1; cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const vals = eq.filter(v => v != null); if (vals.length < 2) return; let mn = Math.min(...vals, st.init), mx = Math.max(...vals, st.init); if (mx === mn) { mx += 1; mn -= 1; }
    const X = i => 4 + i / (n - 1) * (w - 8), Y = v => h - 8 - (v - mn) / (mx - mn) * (h - 16), css = getComputedStyle(document.body);
    g.strokeStyle = css.getPropertyValue('--line') || '#263244'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(0, Y(st.init)); g.lineTo(w, Y(st.init)); g.stroke(); g.setLineDash([]);
    g.strokeStyle = vals[vals.length - 1] >= st.init ? '#26a69a' : '#ef5350'; g.lineWidth = 2; g.beginPath(); let started = false; eq.forEach((v, i) => { if (v == null) return; if (!started) { g.moveTo(X(i), Y(v)); started = true; } else g.lineTo(X(i), Y(v)); }); g.stroke();
  };
  const show = () => {
    const st = S.stats, cur = S.currency || 'USDT'; el.querySelectorAll('.cfg-tabs button').forEach(b => b.classList.toggle('on', b.dataset.rt === tab));
    const span = rc.length ? `${new Date(rc[0].t).toLocaleDateString()} → ${new Date(rc[rc.length - 1].t).toLocaleDateString()} · ${rc.length} velas · ${base(rsym)} ${ritv}` : '';
    if (tab === 'sum') {
      body.innerHTML = `<p class="cfg-note">${span}</p><canvas id="repEq" style="width:100%;height:150px;display:block;margin-bottom:12px"></canvas><div class="rep-grid">`
        + card('Beneficio neto', `${money(st.net)} ${cur}<br><small>${pc(st.netPct)}</small>`, cls(st.net)) + card('Capital final', money(st.equity), cls(st.equity - st.init)) + card('Operaciones cerradas', st.trades) + card('% ganadoras', st.winRate == null ? '—' : pc(st.winRate))
        + card('Factor de beneficio', st.profitFactor == null ? '—' : st.profitFactor === Infinity ? '∞' : st.profitFactor.toFixed(2)) + card('Reducción máx. (drawdown)', `${money(st.maxDD)}<br><small>${pc(st.maxDDpct)}</small>`, 'negative')
        + card('Ganancia media', money(st.avgWin), 'positive') + card('Pérdida media', money(st.avgLoss), 'negative') + card('Mayor ganancia', money(st.largestWin), 'positive') + card('Mayor pérdida', money(st.largestLoss), 'negative')
        + card('Largos / Cortos', `${st.longs} / ${st.shorts}`) + card('Comisiones', money(st.commission)) + card('Abiertas ahora', `${st.openTrades}<br><small>${money(st.openProfit)}</small>`, cls(st.openProfit)) + card('Comprar y mantener', pc(st.buyHoldPct), cls(st.buyHoldPct)) + `</div>`;
      drawEq(body.querySelector('#repEq'));
    } else if (tab === 'tr') {
      const rows = S.open.map(t => [...t, 1]).concat([...S.trades].reverse().map(t => [...t, 0])).slice(0, 300);
      const dt = i => { const c = rc[i]; return c ? new Date(c.t).toLocaleDateString() : ''; };
      body.innerHTML = rows.length ? `<p class="cfg-note">Mostrando ${rows.length} de ${S.tradesTotal + S.open.length} (más recientes primero). Descarga el CSV para ver todas.</p><div class="rep-tbl"><table><thead><tr><th>#</th><th>Lado</th><th>Entrada</th><th>Salida</th><th>Cant.</th><th>Resultado</th></tr></thead><tbody>${rows.map(t => `<tr><td>${esc(t[0])}</td><td>${t[1] === 1 ? 'Largo' : 'Corto'}</td><td>${fmt(t[3])}<small>${dt(t[4])}</small></td><td>${t[9] ? '<i>abierta</i>' : fmt(t[5]) + `<small>${dt(t[6])} · ${esc(t[8])}</small>`}</td><td>${(+t[2].toFixed(6))}</td><td class="${cls(t[7])}">${money(t[7])}</td></tr>`).join('')}</tbody></table></div>` : '<p class="cfg-empty">La estrategia no hizo operaciones en estas velas.</p>';
    } else {
      const P = S.params, qt = {fixed: 'contratos fijos', cash: 'efectivo fijo', percent_of_equity: '% del capital'}[P.qtyType];
      body.innerHTML = `<div class="rep-note"><p><b>Capital inicial:</b> ${money(st.init)} ${cur} · <b>Tamaño:</b> ${P.qtyVal} (${qt}) · <b>Pyramiding:</b> ${P.pyramiding} · <b>Comisión:</b> ${P.commVal} (${P.commType}) · <b>Deslizamiento:</b> ${P.slippage} ticks · <b>Ejecución:</b> ${P.onClose ? 'al cierre de la vela' : 'en la apertura de la vela siguiente'}</p>
      <p>Cómo se simula: las órdenes de mercado se ejecutan en la apertura de la vela siguiente (nunca con datos futuros); límites y stops dentro de la vela siguiendo la ruta O→H→L→C (o O→L→H→C si el mínimo está más cerca de la apertura); trailing stop aproximado. No se simulan margen, liquidaciones, calc_on_every_tick ni datos intravela. Los resultados son reproducibles: mismo script, mismos datos y mismos ajustes dan el mismo informe. Es un backtest histórico: <b>no garantiza resultados futuros ni coincide exactamente con TradingView</b>. Solo análisis; no se ejecutan órdenes reales.</p></div>`;
    }
  };
  const csvEsc = v => { const s = String(v == null ? '' : v); return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const iso = i => rc[i] ? new Date(rc[i].t).toISOString() : '';
  el.addEventListener('click', async e => {
    if (e.target === el || e.target.closest('.cfg-x') || e.target.closest('[data-act=cancel]')) { el.remove(); return; }
    const b = e.target.closest('[data-rt]'); if (b) { tab = b.dataset.rt; show(); return; }
    const nm = `${base(rsym)}_${ritv}_${(pineName(sid) || 'estrategia').replace(/[^\w-]+/g, '_')}`;
    if (e.target.closest('[data-act=csvT]')) {
      const head = ['n', 'entrada_id', 'lado', 'cantidad', 'entrada_fecha_utc', 'entrada_precio', 'salida_fecha_utc', 'salida_precio', 'resultado', 'salida_motivo'];
      const rows = S.trades.map((t, i) => [S.tradesTotal - S.trades.length + i + 1, t[0], t[1] === 1 ? 'largo' : 'corto', t[2], iso(t[4]), t[3], iso(t[6]), t[5], t[7], t[8]]).concat(S.open.map(t => ['', t[0], t[1] === 1 ? 'largo' : 'corto', t[2], iso(t[4]), t[3], '', '', t[7], 'abierta']));
      downloadText(nm + '_operaciones.csv', [head, ...rows].map(r => r.map(csvEsc).join(',')).join('\n')); return;
    }
    if (e.target.closest('[data-act=csvE]')) { downloadText(nm + '_capital.csv', ['fecha_utc,capital', ...S.equity.map((v, i) => v == null ? null : `${iso(i)},${v}`).filter(Boolean)].join('\n')); return; }
    if (e.target.closest('#rpGo')) {
      if (busy) return; busy = true; const go = el.querySelector('#rpGo'); go.textContent = 'Calculando…'; go.disabled = true;
      try {
        const sym = el.querySelector('#rpSym').value, itv = el.querySelector('#rpTf').value, n = +el.querySelector('#rpN').value;
        const cs = await fetchKlinesPaged(sym, itv, n); if (cs.length < 30) throw new Error('Pocas velas disponibles');
        const s = scripts.find(x => x.id === sid), p = state.pine.find(x => x.sid === sid);
        if (s.lazy && !s.code) await ossLoad(s);
        const res = await pineRunFull(s.code, {inputs: (p && p.inputs) || {}, interval: itv, symbol: sym, name: s.name, cs, timeLimitMs: 25000});
        if (!res || !res.ok) throw new Error(res && res.error ? res.error.msg : 'Error al calcular');
        if (!res.strategy) throw new Error('El script no produjo un backtest');
        S = res.strategy; rc = cs; rsym = sym; ritv = itv; show(); if (!res.complete) toast('Aviso: hay partes del script sin soporte; el resultado puede diferir');
      } catch (err) { toast('No se pudo recalcular: ' + (err.message || err)); }
      busy = false; go.textContent = 'Recalcular'; go.disabled = false;
    }
  });
  show();
}
function pineMsgHtml(res, code) {
  if (!res.ok) { const src = (code || '').split('\n')[res.error.line - 1]; return `<div class="pine-box err"><b>No se pudo interpretar</b><div>${res.error.line ? 'Línea ' + res.error.line + ': ' : ''}${esc(res.error.msg)}</div>${src ? `<pre>${esc(src.trim().slice(0, 160))}</pre>` : ''}</div>`; }
  const un = res.warnings.filter(w => w.level === 'unsupported'), fx = res.warnings.filter(w => w.level === 'fix'), rest = res.warnings.filter(w => w.level !== 'unsupported' && w.level !== 'fix');
  const li = w => `<li>${w.line ? 'Línea ' + w.line + ' · ' : ''}${esc(w.msg)}</li>`;
  return `<div class="pine-box ${res.complete ? 'ok' : 'warn'}"><b>${res.complete ? '✓ Interpretado: no se detectó nada sin soporte' : I('warn', 14) + ' Interpretado con partes SIN soporte: el resultado puede diferir de TradingView'}</b>`
    + `<div>${res.plots.length + (res.candles || []).length} plot(s) · ${res.shapes.length} forma(s) · ${res.labels.length + res.lines.length + res.boxes.length + (res.polylines || []).length + (res.tables || []).length + (res.linefills || []).length} objeto(s) · ${res.stats.ms} ms</div>`
    + (fx.length ? `<div class="pine-fix"><b>${I('wrench', 14)} Reparado automáticamente (${fx.length})</b><ul class="info">${fx.map(li).join('')}</ul></div>` : '') + (un.length ? `<ul>${un.map(li).join('')}</ul>` : '') + (rest.length ? `<ul class="info">${rest.map(li).join('')}</ul>` : '') + '</div>';
}
const PINE_EXAMPLE = `//@version=5
indicator("Cruce de EMAs (ejemplo)", overlay=true)
fast = input.int(9, "EMA rápida", minval=1)
slow = input.int(21, "EMA lenta", minval=1)
emaF = ta.ema(close, fast)
emaS = ta.ema(close, slow)
plot(emaF, "Rápida", color.aqua, 2)
plot(emaS, "Lenta", color.orange, 2)
up = ta.crossover(emaF, emaS)
dn = ta.crossunder(emaF, emaS)
plotshape(up, "Compra", shape.triangleup, location.belowbar, color.lime, size=size.small)
plotshape(dn, "Venta", shape.triangledown, location.abovebar, color.red, size=size.small)
bgcolor(emaF > emaS ? color.new(color.green, 92) : color.new(color.red, 92))
`;
function renderPineEditor(list) {
  list.innerHTML = `<input id="pineName" class="paste-name" placeholder="Nombre (opcional)" autocomplete="off"><textarea id="pineCode" placeholder="Pega aquí tu código de Pine Script (v5 o anterior)…" spellcheck="false" autocapitalize="off"></textarea>
    <div class="pine-actions"><button class="primary" id="pineRun">Añadir al gráfico</button><button class="small-button" id="pineExample">Ejemplo</button><button class="small-button" id="pineFile">Abrir archivo</button></div>
    <div id="pineMsg"></div>
    <p class="small-note">Es un intérprete propio, no TradingView: soporta una parte de Pine (indicadores, ta.*, plot/plotshape/bgcolor/fill/hline, label/line/box, input.*, arrays, funciones). Lo que no soporta se avisa con su línea; no se omite en silencio. Solo análisis: no se ejecutan órdenes.</p>`;
  $('#pineName').value = pineDraft.name; $('#pineCode').value = pineDraft.code;
  $('#pineCode').oninput = () => { pineDraft.code = $('#pineCode').value; }; $('#pineName').oninput = () => { pineDraft.name = $('#pineName').value; };
  $('#pineExample').onclick = () => { pineDraft.code = PINE_EXAMPLE; $('#pineCode').value = PINE_EXAMPLE; };
  $('#pineFile').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = '.pine,.txt,text/plain'; i.onchange = async () => { const f = i.files[0]; if (!f) return; if (f.size > SCRIPTS_MAX) { toast('Archivo demasiado grande (máx. 3 MB)'); return; } pineDraft.code = await f.text(); if (!pineDraft.name) pineDraft.name = f.name.replace(/\.[^.]+$/, ''); renderPineEditor(list); }; i.click(); };
  $('#pineRun').onclick = async () => {
    const code = $('#pineCode').value, msg = $('#pineMsg'), btn = $('#pineRun');
    if (!code.trim()) { msg.innerHTML = '<div class="pine-box err">Pega primero el código.</div>'; return; }
    if (!candles.length) { msg.innerHTML = '<div class="pine-box err">Abre un gráfico y espera a que carguen las velas.</div>'; return; }
    if (window.CCTConvert) { closeSheet(); convertPine(code, pineDraft.name.trim() || 'Script de Pine'); pineDraft.code = ''; pineDraft.name = ''; return; }
    if (activePine().length >= PINE_MAX) { msg.innerHTML = `<div class="pine-box err">Máximo ${PINE_MAX} scripts activos a la vez. Apaga o quita alguno.</div>`; return; }
    btn.disabled = true; btn.textContent = 'Interpretando…';
    const key = `${state.symbol}|${state.interval}|${candles[0].t}`;
    const res = await pineRunFull(code, {interval: state.interval, symbol: symOf(state.symbol), name: pineDraft.name || 'Script', timeLimitMs: 12000});
    btn.disabled = false; btn.textContent = 'Añadir al gráfico';
    msg.innerHTML = pineMsgHtml(res, code);
    if (!res.ok) return;
    const sid = addScript(code, pineDraft.name.trim() || 'Script de Pine'); if (!sid) return;
    res._key = key; pineRes[sid] = res;
    const ex = state.pine.find(p => p.sid === sid); if (ex && ex.on) {} else if (pineFull()) { renderScripts(); toast('Se guardó en Mis indicadores (sin ponerlo en el gráfico)'); return; } else if (ex) ex.on = true; else state.pine.push({sid, on: true, inputs: {}});
    save(); renderIndicators(); countIndicators(); scheduleRender(); toast('Script añadido al gráfico');
    if (res.complete && !res.warnings.length) closeSheet();
  };
}
function renderPineSettings(list) {
  const p = state.pine.find(x => x.sid === pineSetSid), s = scripts.find(x => x.id === pineSetSid), r = pineRes[pineSetSid];
  if (!p || !s) { list.innerHTML = ''; return; }
  const inputs = r && r.ok ? r.inputs : [];
  const ctl = i => {
    const v = i.value, id = 'pin_' + i.key;
    if (i.options && i.options.length) return `<select id="${id}" data-k="${i.key}" data-t="${i.type}">${i.options.map(o => `<option value="${esc(o)}" ${String(o) === String(v) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    if (i.type === 'bool') return `<button class="toggle ${v ? 'on' : ''}" id="${id}" data-k="${i.key}" data-t="bool" data-on="${v ? 1 : 0}" aria-pressed="${!!v}"></button>`;
    if (i.type === 'color') return `<input type="color" id="${id}" data-k="${i.key}" data-t="color" value="${esc(String(v).slice(0, 7))}">`;
    if (i.type === 'int' || i.type === 'float') return `<input type="number" id="${id}" data-k="${i.key}" data-t="${i.type}" value="${esc(v)}" ${i.min != null ? `min="${i.min}"` : ''} ${i.max != null ? `max="${i.max}"` : ''} step="${i.step || (i.type === 'int' ? 1 : 'any')}">`;
    return `<input type="text" id="${id}" data-k="${i.key}" data-t="${i.type}" value="${esc(v)}">`;
  };
  list.innerHTML = `<p class="small-note"><b>${esc(s.name)}</b> · ${s.lines} líneas</p>${r ? pineMsgHtml(r, s.code) : '<p class="small-note">Calculando…</p>'}`
    + (inputs.length ? `<div class="pine-head"><b>Parámetros</b></div>` + inputs.map(i => `<div class="setting-row pine-in"><label for="pin_${i.key}"><b>${esc(i.title)}</b>${i.group ? `<small>${esc(i.group)}</small>` : ''}</label>${ctl(i)}</div>`).join('') + `<div class="pine-actions"><button class="primary" id="pineApply">Aplicar</button><button class="small-button" id="pineReset">Restablecer</button></div>` : '')
    + (codeOk('pine', pineSetSid) ? `<div class="pine-actions"><button class="small-button" data-code="${esc(pineSetSid)}">Ver código</button></div>` : '');
  $$('#sheetList .toggle[data-k]').forEach(b => b.onclick = () => { const on = b.dataset.on !== '1'; b.dataset.on = on ? 1 : 0; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const ap = $('#pineApply'); if (ap) ap.onclick = () => {
    const o = {}; $$('#sheetList [data-k]').forEach(el => { const t = el.dataset.t; o[el.dataset.k] = t === 'bool' ? el.dataset.on === '1' : (t === 'int' || t === 'float' || t === 'time') ? (el.value === '' ? null : +el.value) : el.value; });
    p.inputs = o; save(); pineKey = ''; schedulePine(); toast('Parámetros aplicados'); closeSheet();
  };
  const rs = $('#pineReset'); if (rs) rs.onclick = () => { p.inputs = {}; save(); pineKey = ''; schedulePine(); toast('Parámetros restablecidos'); closeSheet(); };
}
document.addEventListener('click', e => {
  const t = e.target.closest('[data-pine-new],[data-pine-set],[data-pine-del],[data-pine-tog],[data-pine-add],[data-pine-rep]'); if (!t) return;
  const d = t.dataset;
  if (d.pineRep) { openStrategyReport(d.pineRep); return; }
  if (d.pineNew) { openSheet('pine'); return; }
  if (d.pineSet) { pineSetSid = d.pineSet; openPineDialog(d.pineSet); return; }
  if (d.pineAdd) {
    if (state.pine.some(p => p.sid === d.pineAdd)) { toast('Ya está en el gráfico'); return; }
    if (pineFull()) return;
    state.pine.push({sid: d.pineAdd, on: true, inputs: {}}); save(); renderIndicators(); pineKey = ''; schedulePine(); toast('Añadido al gráfico: revisa Indicadores'); return;
  }
  const p = state.pine.find(x => x.sid === (d.pineDel || d.pineTog)); if (!p) return;
  if (d.pineDel) { state.pine = state.pine.filter(x => x !== p); delete pineRes[p.sid]; }
  else { if (!p.on && pineFull()) return; p.on = !p.on; if (p.on) { pineKey = ''; schedulePine(); } }
  save(); renderIndicators(); if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh(); scheduleRender();
});
function drawPinePane(x, top0, H, lo, hi, o) {
  if (!x) return; const {left, w, right, line, text, step, plotW} = o, r = x.r, top = top0 + 4, height = H - 10;
  const rg = CCTPineDraw.range(r, lo, hi); let mn = rg ? rg.min : 0, mx = rg ? rg.max : 1;
  if (mx === mn) { mx += 1; mn -= 1; } let pad = (mx - mn) * .08; mn -= pad; mx += pad;
  const pkey = 'pine:' + x.p.sid, pm = paneMan[pkey];
  if (x.stale) { // resultado de la moneda anterior: el panel conserva su lugar y altura, vacío (solo su nombre) hasta que termine el cálculo de la moneda nueva
    if (pm) { mn = pm.min; mx = pm.max; }
    paneHit.push({key: pkey, top0, H, mn, mx}); dPanes.push({key: pkey, top0, H, top, h: height, mn, mx});
    g.save(); g.strokeStyle = line; g.lineWidth = .6; g.setLineDash([]); g.beginPath(); g.moveTo(left, top0); g.lineTo(w - right + 2, top0); g.stroke();
    g.font = '10px system-ui'; g.fillStyle = text; g.textAlign = 'left'; legLabel(nnName(r.meta.title || r.meta.short || '').slice(0, 30), left + 4, top + 16, {t: 'pine', sid: x.p.sid, pane: x.p.pane || 'bottom'}); g.restore();
    return;
  }
  if (pm) { mn = pm.min; mx = pm.max; pad = 0; } else [mn, mx] = smoothRange('p:' + pkey, mn, mx);
  paneHit.push({key: pkey, top0, H, mn, mx}); dPanes.push({key: pkey, top0, H, top: top0 + 4, h: H - 10, mn, mx});
  const Yp = v => top + (mx - v) / (mx - mn) * height;
  g.save(); g.beginPath(); g.rect(left, top0, w - left, H); g.clip();
  g.strokeStyle = line; g.lineWidth = .6; g.setLineDash([]); g.beginPath(); g.moveTo(left, top0); g.lineTo(w - right + 2, top0); g.stroke();
  g.font = '10px system-ui'; g.fillStyle = text; g.textAlign = 'left';
  { const tx = nnName(r.meta.title || r.meta.short || '').slice(0, 30); legLabel(tx, left + 4, top + 16, {t: 'pine', sid: x.p.sid, pane: x.p.pane || 'bottom'}); }
  g.fillText(CCTPineDraw.fmtV(mx - pad), w - right + 6, top + 9); g.fillText(CCTPineDraw.fmtV(mn + pad), w - right + 6, top + height);
  const pr = w - right; // el panel usa todo el ancho hasta el eje (incluye el margen derecho del gráfico): si no, al desplazarse quedaba un cuadro vacío que tapaba las últimas velas
  g.beginPath(); g.rect(left, top0, pr - left + 2, H); g.clip();
  CCTPineDraw.draw(g, r, {X, Y: Yp, lo, hi, left, right: pr, top: top0 + 2, bottom: top0 + H - 2, step, candles, overlay: false});
  g.restore();
}

$('#pasteScript').onclick = () => openSheet('paste');
$('#scriptFile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  if (f.size > SCRIPTS_MAX) { toast('El archivo es demasiado grande (máx. 3 MB)'); return; }
  convertPine(await f.text(), f.name.replace(/\.[^.]+$/, ''));
};

/* ───────── Aplicar estado completo (importar / nube) ───────── */
function applyState(data, soft = false) {
  const sameChart = soft && data.symbol === state.symbol && data.interval === state.interval;
  // Cambio remoto (nube) sobre el mismo gráfico: no se toca nada mientras el dedo está sobre el gráfico y, si no cambió nada, no se hace nada.
  // Antes cada aviso de la nube borraba la escala de precio manual (y el trazo en curso) y el gráfico «saltaba» de vuelta a la escala automática.
  if (sameChart && (gest || pinch || gripDrag)) {
    const resizing = gripDrag;
    clearTimeout(applyState.t);
    applyState.t = setTimeout(() => applyState(resizing ? withNewerPaneSizes(data, state) : data, soft), 350);
    return;
  }
  const next = merge(withLocalLayout(data));
  if (sameChart && JSON.stringify(next) === JSON.stringify(state)) return;
  const prevSource = state.source; state = next; listSig = listSigOf(state); kBase(); applyUi(); if (typeof renderTabs === 'function') renderTabs(); if (data.ui === undefined) syncUi(); if (window.__paintSource) window.__paintSource();
  if (sameChart) updateDrawUI(); else clearTransient(); // mismo gráfico: se conserva la escala manual, la retícula y lo que se esté dibujando
  if (typeof applyLayout === 'function') applyLayout(); syncCtypeBtn(); theme(); renderIndicators(); countIndicators(); renderFrames(); renderWatch(); paintWlBtn(); updateChartHeader(); renderAcct(); renderMoveAlerts();
  if (!sameChart || prevSource !== state.source) { closeWS(); candles = []; ind = {}; loadCandles(); }
  if (window.CCTSettings && CCTSettings.sync) CCTSettings.sync(); // la vista previa abierta se vuelve a poner sobre lo que llegó
  if (window.CCTPlans && state.plan) CCTPlans.importSaved(state.plan); if (window.CCTPlans && CCTPlans.fitSoon) CCTPlans.fitSoon(); // lo que llegue de otro dispositivo también se ajusta a tu plan
}

/* ───────── Cuenta de Google + guardado en la nube (Firebase Auth + Firestore) ───────── */
function loadScript(src) { return new Promise((ok, fail) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = () => fail(Error('No se pudo cargar ' + src)); document.head.appendChild(el); }); }
/* ───────── Derivados en vivo: chips junto al precio, ventana con el detalle y paneles (interés abierto, funding, long/short, delta) ───────── */
const DV_CRYPTO = new Set(['binance', 'binancef', 'bybit', 'bybitf', 'okx', 'okxf', 'coinbase', 'bingx', 'bingxf', 'kucoin', 'gate', 'mexc', 'bitget', 'htx', 'kraken']);
function dvSym() { // símbolo de futuros perpetuos de Binance para el activo del gráfico (los datos de Binance sirven de referencia para cualquier exchange)
  if (!window.CCTDerivs || !DV_CRYPTO.has(srcOf(state.symbol))) return null;
  const [b, q] = splitSym(state.symbol); if (!b || !['USDT', 'USDC', 'USD', 'FDUSD', ''].includes(q || '')) return null;
  const fs = String(b).replace(/[^A-Z0-9]/gi, '').toUpperCase() + 'USDT'; return CCTDerivs.unsupported(fs) ? null : fs;
}
function dvLast(a) { if (!a) return null; for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return a[i]; return null; }
function dvBig(v, plain) { if (v == null || !Number.isFinite(v)) return ''; const a = Math.abs(v), u = plain ? '' : '$'; return a >= 1e9 ? u + (v / 1e9).toFixed(2) + ' mil M' : a >= 1e6 ? u + (v / 1e6).toFixed(2) + ' M' : a >= 1e3 ? u + (v / 1e3).toFixed(1) + ' K' : u + v.toFixed(2); }
const DV_PANES = ['oi', 'funding', 'lsr', 'taker'];
function dvCalc() {
  const fs = dvSym(), iv = IV_MS[state.interval] || 36e5, I = state.indicators;
  for (const k of DV_PANES) ind[k] = null;
  if (!fs || !candles.length || RP.on()) return;
  const want = DV_PANES.filter(k => I[k]);
  for (const k of want) ind[k] = CCTDerivs.series(fs, iv, k, candles);
  if (want.length) CCTDerivs.loadSeries(fs, iv, want);
}
let dvTimer = 0, dvTickT = 0, dvFs = '';
function dvPriceChg24() { const n = candles.length, iv = IV_MS[state.interval] || 36e5; if (!n) return NaN; const k = Math.min(n - 1, Math.round(864e5 / iv)); return k > 0 ? (candles[n - 1].c / candles[n - 1 - k].c - 1) * 100 : NaN; }
function dvCountdown(t) { const ms = t - Date.now(); if (!(ms > 0)) return '—'; const h = Math.floor(ms / 36e5), m = Math.floor(ms % 36e5 / 6e4), sc = Math.floor(ms % 6e4 / 1e3); return `${h}:${String(m).padStart(2, '0')}:${String(sc).padStart(2, '0')}`; }
function dvRender() {
  const head = $('#chartSymHead'); if (!head) return;
  let box = $('#dvChips'); const fs = dvSym(), on = !!state.indicators.derivs && !RP.on() && isDesktop(); // en el celular no: ocupa mucho espacio del gráfico
  if (!on || !fs) { if (box) { box.remove(); scheduleRender(); } return; }
  if (!box) { box = document.createElement('button'); box.type = 'button'; box.id = 'dvChips'; box.className = 'dv-chips'; box.title = 'Derivados en vivo · toca para ver el detalle'; head.appendChild(box); box.addEventListener('pointerdown', e => e.stopPropagation()); box.addEventListener('click', e => { e.stopPropagation(); dvOpen(); }); }
  const S = CCTDerivs.summary(fs);
  if (!S) { box.innerHTML = '<span class="dv-c dim">Derivados…</span>'; return; }
  const fc = S.fund >= 0 ? 'up' : 'dn', oc = !Number.isFinite(S.oiChg) ? '' : S.oiChg >= 0 ? 'up' : 'dn';
  const before = box.offsetHeight;
  box.innerHTML = `<span class="dv-c"><i>Funding</i><b class="${Number.isFinite(S.fund) ? fc : ''}">${Number.isFinite(S.fund) ? (S.fund >= 0 ? '+' : '') + S.fund.toFixed(4) + '%' : '—'}</b><em data-dv-cd>${dvCountdown(S.next)}</em></span>`
    + `<span class="dv-c"><i>Int. abierto</i><b>${Number.isFinite(S.oiUsd) ? dvBig(S.oiUsd) : '—'}</b>${Number.isFinite(S.oiChg) ? `<em class="${oc}">${S.oiChg >= 0 ? '+' : ''}${S.oiChg.toFixed(1)}%</em>` : ''}</span>`
    + (Number.isFinite(S.ls) ? `<span class="dv-c"><i>Long/Short</i><b>${S.ls.toFixed(2)}</b><em>${S.longPct.toFixed(0)}% L</em></span>` : '');
  if (box.offsetHeight !== before) scheduleRender(); // si la franja cambió de alto, la leyenda se acomoda
}
async function dvRefresh(force) {
  const fs = dvSym(); if (!fs) { dvRender(); return; }
  if (fs !== dvFs) { dvFs = fs; dvRender(); }
  if (!state.indicators.derivs && !DV_PANES.some(k => state.indicators[k])) return;
  if (document.hidden || !chartOn()) return;
  const S = CCTDerivs.summary(fs); if (force || !S || Date.now() - S.at > 25e3) await CCTDerivs.loadSummary(fs);
  dvRender(); const p = $('#dvPop'); if (p) dvFill(p);
}
function dvClose() { const p = $('#dvPop'); if (p) p.remove(); document.removeEventListener('pointerdown', dvAway, true); }
function dvAway(e) { if (!e.target.closest('#dvPop, #dvChips')) dvClose(); }
function dvOpen() {
  if ($('#dvPop')) { dvClose(); return; }
  const p = document.createElement('div'); p.id = 'dvPop'; p.className = 'dv-pop'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Derivados en vivo');
  $('#chartArea').appendChild(p); dvFill(p); if (!CCTDerivs.summary(dvSym() || '')) dvRefresh(true); p.addEventListener('pointerdown', e => e.stopPropagation()); p.addEventListener('wheel', e => e.stopPropagation(), {passive: true});
  const hb = $('#chartSymHead').getBoundingClientRect(), ab = $('#chartArea').getBoundingClientRect(); p.style.top = (hb.bottom - ab.top + 6) + 'px'; p.style.left = Math.max(6, hb.left - ab.left) + 'px';
  p.addEventListener('click', e => { if (e.target.closest('[data-dv-x]')) dvClose(); if (e.target.closest('[data-ind]')) setTimeout(() => { dvFill(p); dvRefresh(); }, 30); });
  setTimeout(() => document.addEventListener('pointerdown', dvAway, true));
}
function dvFill(p) {
  const fs = dvSym(), S = fs && CCTDerivs.summary(fs), pct = (v, d = 2) => Number.isFinite(v) ? (v >= 0 ? '+' : '') + v.toFixed(d) + '%' : '—', cls = v => !Number.isFinite(v) ? '' : v >= 0 ? 'up' : 'dn';
  const row = (k, v, sub) => `<div class="dv-row"><span>${k}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const tg = (k, t) => `<button type="button" class="dv-tg ${state.indicators[k] ? 'on' : ''}" data-ind="${k}">${state.indicators[k] ? '✓ ' : '+ '}${t}</button>`;
  p.innerHTML = `<div class="dv-hd"><div><b>Derivados en vivo</b><small>${esc(fs || '')} · perpetuo de Binance</small></div><button type="button" class="dv-x" data-dv-x aria-label="Cerrar">✕</button></div>`
    + (S ? `<div class="dv-grid">`
      + row('Funding actual', `<span class="${cls(S.fund)}">${pct(S.fund, 4)}</span>`, `Anualizado ${pct(S.fund * 3 * 365, 1)}`)
      + row('Próximo cobro', `<span data-dv-cd>${dvCountdown(S.next)}</span>`, S.fund >= 0 ? 'Pagan los largos' : 'Pagan los cortos')
      + row('Interés abierto', dvBig(S.oiUsd), `${dvBig(S.oi, true)} contratos · 24 h <span class="${cls(S.oiChg)}">${pct(S.oiChg, 1)}</span>`)
      + row('Long/Short (cuentas)', Number.isFinite(S.ls) ? S.ls.toFixed(2) : '—', Number.isFinite(S.longPct) ? `${S.longPct.toFixed(1)}% en largo · ${(100 - S.longPct).toFixed(1)}% en corto` : '')
      + row('Precio mark', fmt(S.mark), `Índice ${fmt(S.idx)}`)
      + row('Prima (basis)', `<span class="${cls(S.basis)}">${pct(S.basis, 3)}</span>`, S.basis >= 0 ? 'Futuros por encima del spot' : 'Futuros por debajo del spot')
      + `</div>${(() => { const r = CCTDerivs.reading(S, dvPriceChg24()); return r ? `<p class="dv-read">${esc(r)}</p>` : ''; })()}`
      : `<p class="dv-read">${fs ? 'Cargando datos de futuros…' : 'Este activo no tiene futuros perpetuos en Binance.'}</p>`)
    + `<div class="dv-sub">Ver en el gráfico</div><div class="dv-tgs">${tg('oi', 'Interés abierto')}${tg('funding', 'Funding')}${tg('lsr', 'Long/Short')}${tg('taker', 'Delta agresivo')}</div>`
    + `<p class="dv-note">Datos públicos de Binance Futuros. Lectura educativa, no es una recomendación.</p>`;
}
setInterval(() => { document.querySelectorAll('[data-dv-cd]').forEach(el => { const S = dvFs && CCTDerivs.summary(dvFs); if (S) el.textContent = dvCountdown(S.next); }); }, 1000);
if (window.CCTDerivs) {
  CCTDerivs.on(() => { clearTimeout(dvTickT); dvTickT = setTimeout(() => { if (candles.length && DV_PANES.some(k => state.indicators[k])) { dvCalc(); scheduleRender(); } if (candles.length && state.indicators.liqmap && !RP.on() && !isTrad(state.symbol) && window.CCTIndicators && planOk('liq')) { ind.lm = liqCalc(CCTIndicators, IV_MS[state.interval]); scheduleRender(); } dvRender(); }, 60); });
  dvTimer = setInterval(() => dvRefresh(), 30e3);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) dvRefresh(); });
}
if (window.CCTMap) CCTMap.bind({open: s => { if (s !== state.symbol) selectSymbol(s); else switchView('chartView'); }, cur: () => state.symbol, has: s => !!tickers[s], toast});
if (window.CCTBook) {
  CCTBook.bind({sym: () => state.symbol, src: () => srcOf(state.symbol), split: s => splitSym(s), fmt, render: scheduleRender, toast, base: s => base(s)});
  const bb = $('#bookBtn'); if (bb) bb.addEventListener('click', () => CCTBook.toggle());
}
/* Gravedad Cero · simulador de trading (sim.js + sim-engine.js): aquí solo se conecta con el gráfico y los precios */
if (window.CCTSim) CCTSim.bind({
  pane: PANE, sym: () => state.symbol, tf: () => state.interval, iv: () => IV_MS[state.interval] || 36e5, desk: isDesktop, trad: isTrad, base: s => base(s), badge: coinBadge, fmt: (v, s) => fmt(v, s), toast, ask: vxAsk, render: scheduleRender,
  now: () => { gzAt = performance.now(); render(); gzAt = performance.now(); }, calm: () => { gzCalm = performance.now(); }, ready: () => !!geo && candles.length > 0 && chartOn(), hits: q => { trHit = trHit.filter(x => !x.sim).concat(q); },
  price: s => { if (s === state.symbol && candles.length && !RP.on()) return candles[candles.length - 1].c; return +curPrice(s); },
  klines: async (s, tf, n) => (await fetchKlinesAny(s, tf, undefined, n)).cs,
  tradable: s => { if (srcOf(s) === 'dom' || /\.D$/.test(baseOnly(s))) return 'Este índice no se puede operar'; if (isTrad(s)) { const x = CCTTrad.info(symOf(s)); return (x.cat === 'forex' && !/\/USD$/.test(x.label)) || (x.cat === 'stock' && /\.[A-Z]{1,3}$/.test(symOf(s))) ? 'No cotiza en dólares' : ''; } return /^(USDT|USDC|FDUSD|USD)$/.test(quoteOf(s) || 'USDT') ? '' : 'Solo pares en dólares'; },
  when: t => CCTPrefs.full(t, PR), gut: () => (geo ? geo.right : 0), opened: () => trOpen, view: () => { if (currentView !== 'chartView') switchView('chartView'); },
  colors: () => { const c = cstyle(), u = String(c.up || '#089981').slice(0, 7), d = String(c.down || '#f23645').slice(0, 7); return {up: u, down: d, upT: txtOn(u), downT: txtOn(d)}; },
  other: () => { if (window.CCTTrade && CCTTrade.isOpen()) CCTTrade.toggle(false); }, live: () => !!(window.CCTTrade && CCTTrade.live()), goLive: () => { CCTSim.close(); CCTTrade.toggle(true); }, go: s => { if (s !== state.symbol) selectSymbol(s); else if (currentView !== 'chartView') switchView('chartView'); },
  jump: (s, a, b) => { const see = n => { if (state.symbol !== s || !candles.length) { if (n > 0) setTimeout(() => see(n - 1), 300); return; } if (a < candles[0].t) { toast('Esa operación es más vieja que las velas cargadas. Prueba una temporalidad mayor'); return; } const i = (idxOfTime(a) + idxOfTime(Math.min(b, Date.now()))) / 2, w = Math.max(visible, (idxOfTime(b) - idxOfTime(a)) * 1.6); visible = clamp(w, 15, VIS_MAX); RP.fly(Math.max(0, candles.length - i - visible * .55), 620); }; if (s !== state.symbol) selectSymbol(s); else if (currentView !== 'chartView') switchView('chartView'); see(20); }
});
if (window.CCTTrade) {
  CCTTrade.bind({sym: () => state.symbol, price: s => { const v = s === state.symbol && candles.length && !RP.on() ? candles[candles.length - 1].c : curPrice(s); return +v; }, fmt, render: scheduleRender, toast, base: s => base(s), go: s => { if (s !== state.symbol) selectSymbol(s); }});
  const tb = $('#tradeBtn'); if (tb) tb.addEventListener('click', () => { if (CCTTrade.live()) { if (window.CCTSim) CCTSim.close(); CCTTrade.toggle(); } else if (window.CCTSim) CCTSim.open(); }); // con tu exchange y «Permitir operar en vivo»: orden real; si no, el simulador
  { const mb = $('#moreBtn'); if (tb && mb) mb.addEventListener('click', () => { tb.hidden = !isDesktop() && !CCTTrade.live(); }, true); } // celular y tablet: sin exchange basta con «Simulador"
  window.CCT_trHit = () => { const r = $('#priceCanvas').getBoundingClientRect(); return trHit.map(q => Object.assign({}, q, {px: r.left, py: r.top})); }; // para pruebas
}
/* Puente para exchange.js: documentos privados de tu cuenta (Firestore) y separador de pares */
window.CCT_split = s => splitSym(s);
window.CCTCloudPriv = {uid: () => uid || '', ready: () => !!(uid && db && fbUser), token: async force => { try { return fbUser ? await fbUser.getIdToken(!!force) : ''; } catch { return ''; } }, // token de sesión: el servidor lo verifica (nunca cree un uid suelto)
 get: async n => { const sn = await db.doc(`users/${uid}/data/${n}`).get(); return sn.exists ? sn.data() : null; }, set: (n, o) => db.doc(`users/${uid}/data/${n}`).set(o),
 watch: (n, f, bad) => db.doc(`users/${uid}/data/${n}`).onSnapshot(sn => { if (!(sn.metadata && sn.metadata.hasPendingWrites)) f(sn.exists ? sn.data() : null); }, bad || (() => {})), // cambios hechos en tus otros dispositivos, en vivo
 create: (n, o) => { const r = db.doc(`users/${uid}/data/${n}`); return db.runTransaction(async tx => { const sn = await tx.get(r); if (sn.exists) return sn.data(); tx.set(r, o); return o; }); }, // solo si aún no existe (la llave de tu bóveda se crea una sola vez)
 pres: async since => (await db.collection('presence').where('at', '>', new Date(since)).orderBy('at', 'desc').limit(400).get()).docs.map(d => { const x = d.data(); return {...x, id: d.id, at: x.at && x.at.toMillis ? x.at.toMillis() : 0, first: x.first && x.first.toMillis ? x.first.toMillis() : 0}; })}; // dispositivos en línea (solo el creador: reglas «presence»)
function exSub() { const x = window.CCTExchange && CCTExchange.info(), s = x && CCTExchange.snap(); $$('[data-ex-sub]').forEach(el => { el.textContent = x ? `${x.name} conectado · ${s && s.err ? 'revisa la conexión' : Number.isFinite(s && s.equity) ? 'saldo $' + s.equity.toLocaleString('es-MX', {maximumFractionDigits: 2}) : 'leyendo saldo…'}` : 'Conecta BingX, Binance, Bybit o cualquier otro'; }); }
/* Saldo de la cuenta desde el exchange: al conectar tu exchange se pregunta UNA vez si quieres que su saldo llene la barra de la cuenta
   (widget de abajo del gráfico). Si dices que sí, se actualiza solo; si no, la barra queda como la tengas. */
let exAskShown = false;
function askExBalance(v) {
  if (exAskShown || document.querySelector('.ex-ask')) return; exAskShown = true;
  const x = CCTExchange.info(), m = document.createElement('div'); m.className = 'acct-pop ex-ask'; m.setAttribute('role', 'dialog');
  m.innerHTML = `<b>¿Usar el saldo de ${esc(x ? x.name : 'tu exchange')}?</b><small>La barra de saldo de abajo del gráfico se llenará sola con tu saldo real ($${v.toLocaleString('en-US', {maximumFractionDigits: 2})}) y se irá actualizando. Puedes cambiarlo cuando quieras tocando la barra.</small><div class="ac-btns"><button class="small-button" data-exa="no" type="button">Ahora no</button><button class="primary" data-exa="yes" type="button">Sí, activarlo</button></div>`;
  document.body.appendChild(m);
  const an = $('#stAcct'); if (an && an.getClientRects().length) { const r = an.getBoundingClientRect(); m.classList.add('from-anchor'); m.style.right = 'auto'; m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px'; m.style.bottom = (innerHeight - r.top + 10) + 'px'; }
  m.onclick = e => { const b = e.target.closest('[data-exa]'); if (!b) return; const A = state.acct || {};
    if (b.dataset.exa === 'yes') { const q = Math.round(v * 100) / 100, B = state.acct || {}; state.acct = sanAcct({start: B.start > 0 ? B.start : q, cur: q, auto: true, ex: 'yes'}); toast('Listo: la barra de saldo usa tu exchange'); } // tu capital inicial se conserva si ya lo tenías
    else state.acct = sanAcct({...A, auto: false, ex: 'no'});
    save(); renderAcct(); uxOut(m); };
}
if (window.CCTExchange) CCTExchange.onChange(s => { exSub(); if (acctMenu) paintAcctMenu(); if (!(Number.isFinite(s.equity) && s.equity >= 0 && !s.err) || !CCTExchange.connected()) return;
  if (!fbUser || !lastRemote) return; // espera a que llegue lo guardado en TU cuenta (si no, se preguntaba de nuevo y se perdía tu capital inicial)
  const v = Math.round(s.equity * 100) / 100, A = state.acct || {};
  if (A.ex === 'no' || (A.ex !== 'yes' && A.auto === false)) return;
  if (A.ex !== 'yes') { if (A.start > 0 && A.auto !== false) { state.acct = sanAcct({...A, cur: v, ex: 'yes'}); save(); if (typeof renderAcct === 'function') renderAcct(); return; } askExBalance(v); return; } // ya la tenías configurada (con tu capital inicial): se respeta sin preguntar; solo se pregunta a quien nunca la configuró
  if (A.cur !== v || !(A.start > 0)) { state.acct = sanAcct({start: A.start > 0 ? A.start : v, cur: v, auto: true, ex: 'yes'}); save(); if (typeof renderAcct === 'function') renderAcct(); } }); // el saldo real de tu exchange alimenta la barra de saldo de la cuenta
function renderAccount() {
  document.body.classList.toggle('signed-in', !!fbUser); // Exchange, Tu IA y demás opciones de cuenta solo con la sesión iniciada
  exSub(); if (fbUser && window.CCTExchange) CCTExchange.cloudSync(uid); if (fbUser && window.CCTRadar && renderAccount.rUid !== uid) { renderAccount.rUid = uid; CCTRadar.cloudLoad(); }
  const box = $('#accountBox'), top = $('#accountBtn');
  if (window.CCTPlans) CCTPlans.setUser(fbUser);
  queueMicrotask(() => { const r = $('#rrAccount'); if (!r) return; r.hidden = top.hidden; const t = fbUser ? 'Cuenta' : 'Iniciar sesión'; r.dataset.tip = t; r.setAttribute('aria-label', t); r.classList.toggle('on-acc', !!fbUser); });
  if (!cloudEnabled) {
    top.hidden = true;
    box.innerHTML = `<div class="setting-row"><div><b>Cuenta de Google</b><small>No configurada. Tus datos se guardan solo en este dispositivo. Quien administra la app debe completar <code>firebase-config.js</code>.</small></div><span class="pill">Desactivada</span></div>`;
    return;
  }
  if (fbUser) { // la tarjeta de la cuenta y «Cerrar sesión» viven en el botón de la cuenta (foto), no en Configuración
    top.hidden = false; top.innerHTML = fbUser.photoURL ? `<img src="${esc(fbUser.photoURL)}" alt="" referrerpolicy="no-referrer">` : I('user', 18); top.title = 'Cuenta';
    box.innerHTML = `<button type="button" class="prof-card" id="profBtn" aria-label="Tu perfil">${fbUser.photoURL ? `<img class="prof-av" src="${esc(fbUser.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="prof-av">${I('user', 22)}</span>`}<span class="prof-t"><b>${esc(fbUser.displayName || 'Tu perfil')}</b><small>${esc(fbUser.email || '')}</small></span><span class="prof-tag" data-plan-tag></span></button>`;
    { const pb = $('#profBtn'); if (pb) pb.onclick = () => toggleAcctMenu(pb); } if (window.CCTPlans && CCTPlans.badge) CCTPlans.badge();
    queueMicrotask(() => { const r = $('#rrAccount'); if (r) r.innerHTML = fbUser.photoURL ? `<img class="rr-avatar" src="${esc(fbUser.photoURL)}" alt="" referrerpolicy="no-referrer">` : RR_USER; });
    if (acctMenu) paintAcctMenu();
  } else {
    top.hidden = false; top.textContent = 'Iniciar sesión'; top.title = 'Iniciar sesión con Google';
    box.innerHTML = `<div class="prof-card off"><span class="prof-av">${I('user', 22)}</span><span class="prof-t"><b>Sin sesión</b><small>Usas VORTEX como invitado</small></span><span class="prof-tag" data-plan-tag></span></div><div class="setting-row"><div><b>Guarda todo en tu cuenta</b><small>${esc(syncStatus) || 'Inicia sesión con Google para conservar tu seguimiento, indicadores y dibujos en cualquier dispositivo.'}</small></div></div><button class="google-btn" id="signInBtn"><span class="g">G</span> Iniciar sesión con Google</button>`;
    $('#signInBtn').onclick = signIn; if (window.CCTPlans && CCTPlans.badge) CCTPlans.badge();
    queueMicrotask(() => { const r = $('#rrAccount'); if (r) r.innerHTML = RR_USER; });
    closeAcctMenu();
  }
}
const RR_USER = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.7-5.4 7-5.4s6.2 1.8 7 5.4"/></svg>';
/* Menú de la cuenta: se abre desde la foto (barra derecha en PC, arriba en el celular) con tu nombre, correo, plan y «Cerrar sesión» */
let acctMenu = null, acctAnchor = null;
/* Tu plan en el perfil: solo la etiqueta. «Mejorar plan» sale si aún puedes subir; con Infinity ya no hay botón de planes
   (solo «Administrar suscripción» si lo pagas con tarjeta, para cancelar o cambiar la tarjeta). */
function planRows() {
  const P = window.CCTPlans; if (!P) return '';
  const dev = P.owner && !P.preview, k = P.preview || (P.real ? P.real() : P.current()), t = P.TIERS[k] || P.TIERS.free, paid = P.paid ? P.paid() : 'free';
  const tag = `<em class="am-plan pl-badge ${dev ? 'dev' : t.c}">${dev ? 'Desarrollador' : esc(t.n)}</em>`, crown = SV('<path d="M3 8.5 7.5 12 12 5l4.5 7L21 8.5 19 18H5z"/>', 17);
  if (dev) return `<button type="button" class="am-it" data-plans-open>${crown}<span>Tu plan</span>${tag}</button>`;
  let h = `<div class="am-it am-static" role="note">${crown}<span>Tu plan</span>${tag}</div>`;
  if (k !== 'infinity') h += `<button type="button" class="am-it am-up" data-plans-open>${SV('<path d="M12 19V5M5 12l7-7 7 7"/>', 17)}<span>${k === 'free' ? 'Ver planes' : 'Mejorar a Infinity'}</span></button>`;
  else if (paid !== 'free') h += `<button type="button" class="am-it" data-plans-open>${SV('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18"/>', 17)}<span>Administrar suscripción</span></button>`;
  return h;
}
function paintAcctMenu() {
  if (!acctMenu || !fbUser) return;
  const plan = window.CCTPlans ? CCTPlans.TIERS[CCTPlans.real ? CCTPlans.real() : CCTPlans.current()] : null;
  acctMenu.innerHTML = `<div class="am-head">${fbUser.photoURL ? `<img class="am-av" src="${esc(fbUser.photoURL)}" alt="" referrerpolicy="no-referrer">` : `<span class="am-av">${I('user', 26)}</span>`}<div class="am-t"><b>${esc(fbUser.displayName || 'Cuenta de Google')}</b><small>${esc(fbUser.email || '')}</small></div></div>
    <div class="am-sync">${I('check', 14)}<span>${esc(syncStatus || 'Todo se guarda en tu cuenta')}</span></div>
    <button type="button" class="am-it" data-ex-open>${SV('<path d="M7 7h11l-3-3M17 17H6l3 3"/>', 17)}<span>${window.CCTExchange && CCTExchange.connected() ? esc(CCTExchange.info().name) : 'Conectar exchange'}</span>${window.CCTExchange && CCTExchange.connected() ? '<em class="am-plan am-ok">Conectado</em>' : ''}</button>
    ${plan ? planRows() : ''}
    <button type="button" class="am-it danger" id="signOutBtn">${I('power', 17)}<span>Cerrar sesión</span></button>`;
  acctMenu.querySelector('#signOutBtn').onclick = () => { closeAcctMenu(); signOut(); };
  placeAcctMenu();
}
function placeAcctMenu() {
  if (!acctMenu || !acctAnchor) return; const r = acctAnchor.getBoundingClientRect(), w = acctMenu.offsetWidth, h = acctMenu.offsetHeight;
  let x = r.left < innerWidth / 2 ? r.right + 10 : r.left - w - 10, y = r.top; // PC: al lado del botón; celular: debajo
  if (r.top < 80) { x = r.right - w; y = r.bottom + 8; }
  else if (r.bottom > innerHeight - 110) { x = r.left + r.width / 2 - w / 2; y = r.top - h - 12; } // botón abajo (dock de la tablet): el menú sale hacia arriba
  acctMenu.style.left = Math.max(8, Math.min(x, innerWidth - w - 8)) + 'px'; acctMenu.style.top = Math.max(8, Math.min(y, innerHeight - h - 8)) + 'px';
}
function closeAcctMenu() { if (!acctMenu) return; acctMenu.remove(); acctMenu = null; document.removeEventListener('pointerdown', acctAway, true); document.removeEventListener('keydown', acctKey, true); }
const acctAway = e => { if (acctMenu && !acctMenu.contains(e.target) && !(acctAnchor && acctAnchor.contains(e.target))) closeAcctMenu(); }, acctKey = e => { if (e.key === 'Escape') closeAcctMenu(); };
function toggleAcctMenu(anchor) {
  if (acctMenu) { closeAcctMenu(); return; }
  acctAnchor = anchor; acctMenu = document.createElement('div'); acctMenu.className = 'acct-menu'; acctMenu.setAttribute('role', 'menu'); acctMenu.setAttribute('aria-label', 'Tu cuenta');
  document.body.appendChild(acctMenu); paintAcctMenu();
  acctMenu.addEventListener('click', e => { if (e.target.closest('[data-plans-open], [data-ex-open]')) closeAcctMenu(); });
  setTimeout(() => { document.addEventListener('pointerdown', acctAway, true); document.addEventListener('keydown', acctKey, true); });
}
$('#accountBtn').onclick = () => { if (fbUser) toggleAcctMenu($('#accountBtn')); else signIn(); };
{ const r = $('#rrAccount'); if (r) r.onclick = () => { if (fbUser) toggleAcctMenu(r); else signIn(); }; }
window.CCT_acct = anchor => { if (fbUser) toggleAcctMenu(anchor); else signIn(); }; // cuenta desde otro botón (dock de la tablet)
window.CCT_view = () => currentView;
window.addEventListener('resize', () => placeAcctMenu());
/* iPad/iPhone con VORTEX instalada (y algunos navegadores): la ventana de Google inicia la sesión, pero la app no se entera
   hasta cerrarla y abrirla (la sesión ya quedó guardada en el dispositivo). Mientras inicias sesión se revisa esa sesión guardada
   y, en cuanto aparece, la app se vuelve a abrir sola ya con tu cuenta. */
function fbSavedUser() {
  return new Promise(res => { try { const r = indexedDB.open('firebaseLocalStorageDb'); r.onupgradeneeded = () => { try { r.transaction.abort(); } catch {} res(false); };
    r.onsuccess = () => { const db0 = r.result; try { if (!db0.objectStoreNames.contains('firebaseLocalStorage')) { db0.close(); return res(false); }
      const q = db0.transaction('firebaseLocalStorage', 'readonly').objectStore('firebaseLocalStorage').getAll(); q.onsuccess = () => { db0.close(); res((q.result || []).some(x => /^firebase:authUser:/.test(String(x && x.fbase_key || '')) && x.value && x.value.uid)); }; q.onerror = () => { db0.close(); res(false); }; } catch { try { db0.close(); } catch {} res(false); } };
    r.onerror = () => res(false); } catch { res(false); } });
}
let signWatch = 0;
function watchSignIn() {
  clearInterval(signWatch); const t0 = Date.now();
  const tick = async () => {
    if (fbUser || Date.now() - t0 > 180000) { clearInterval(signWatch); return; }
    if (auth && auth.currentUser) { clearInterval(signWatch); onUser(auth.currentUser); return; } // la sesión ya está en la app pero no avisó
    if (await fbSavedUser()) { clearInterval(signWatch); toast('Sesión iniciada · abriendo tu cuenta…'); try { if (document.getElementById('vxSplash')) sessionStorage.setItem('vx_splash_resume', String(Date.now())); } catch {} setTimeout(() => location.reload(), 300); }
  };
  signWatch = setInterval(tick, 1200);
  const back = () => { if (document.visibilityState === 'visible') setTimeout(tick, 400); }; document.addEventListener('visibilitychange', back); addEventListener('focus', back);
  setTimeout(() => { document.removeEventListener('visibilitychange', back); removeEventListener('focus', back); }, 180000);
}
async function signIn() {
  if (!auth) { toast('El servicio de cuentas no está disponible'); return; }
  const provider = new firebase.auth.GoogleAuthProvider(); provider.setCustomParameters({prompt: 'select_account'});
  watchSignIn();
  try { const r = await auth.signInWithPopup(provider); if (r && r.user) setTimeout(() => { if (!fbUser && auth.currentUser) onUser(auth.currentUser); }, 1500); } // si onAuthStateChanged tarda, se entra con la cuenta que regresó la ventana
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment'].includes(e.code)) { auth.signInWithRedirect(provider); return; }
    if (!['auth/popup-closed-by-user', 'auth/cancelled-popup-request'].includes(e.code)) toast('No se pudo iniciar sesión: ' + (e.code || e.message));
  }
}
async function signOut() { if (!auth) return; clearTimeout(pushTimer); try { await cloudPushNow(); } catch {} auth.signOut(); }
/* Borrar tu cuenta de VORTEX y TODOS tus datos (derecho a borrar): documentos de tu cuenta, registro de avisos del celular, llave de la bóveda
   de este dispositivo y la cuenta de inicio de sesión. Lo del servidor que no se puede borrar desde la app (plan pagado) se queda sin datos personales. */
async function deleteMyAccount() {
  if (!auth || !fbUser || !db) throw new Error('Inicia sesión primero');
  const me = fbUser, u = me.uid, docs = ['cct_mobile', 'scripts', 'botlab', 'claudio', 'exchanges', 'radar', 'radar_srv', 'journal', 'lens_notes', 'vigia', 'ownai', 'prefs', 'screeners', 'sala', 'sala_props'];
  try { await me.getIdToken(true); } catch {}
  window.__vxAcctSwitch = true; clearTimeout(pushTimer); // nada más se sube a la nube
  try { if (window.CCTExchange && CCTExchange.forget) await CCTExchange.forget(); } catch {}
  try { if (window.VortexPush && VortexPush.on) await VortexPush.disable(); } catch {}
  for (const d of docs) { try { await db.doc(`users/${u}/data/${d}`).delete(); } catch {} }
  try { if (window.CCTVault) await CCTVault.forget(u); } catch {}
  try { wipeDevice(); localStorage.removeItem(`cct_mobile_v1_${u}`); localStorage.removeItem(`cct_sync_base_v1_${u}`); localStorage.removeItem(`cct_scripts_base_v1_${u}`); localStorage.removeItem(`${SCRIPTS_KEY}_${u}`); localStorage.removeItem(`cct_botlab_v1_${u}`); } catch {}
  try { await me.delete(); } catch (e) { // Google pide haber iniciado sesión hace poco: se vuelve a confirmar con tu cuenta y se intenta otra vez
    if (e && e.code === 'auth/requires-recent-login') { await me.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider()); await me.delete(); } else throw e; }
  try { localStorage.removeItem(ACCT_KEY); localStorage.removeItem(LASTUID); } catch {}
  location.reload();
}
window.CCT_deleteAccount = () => deleteMyAccount();
/* ¿La cuenta tiene bots vivos (no archivados) o agentes? El servidor solo revisa esas cuentas (índice «act»): con muchos usuarios ahorra miles de lecturas al día */
function botAct(str) { try { const o = JSON.parse(str); return !!((Array.isArray(o.bots) && o.bots.some(b => b && b.status !== 'archived')) || (o.claudio && o.claudio.cfg && o.claudio.cfg.enabled)); } catch { return true; } } // antes de salir se sube lo último que cambiaste (el envío tiene 1 s de espera)
/* Bienvenida: al abrir VORTEX sin sesión aparece una ventana SOLO para iniciar sesión con Google (sin planes: esos salen al tocar algo premium o desde el perfil).
   Si la cierras sigues usando el gráfico con el plan Gratis. Sale una vez cada vez que abres la app. */
function showWelcome(force) { // force: al tocar algo que necesita tu cuenta (sale aunque ya la hayas cerrado antes)
  if (PANE || fbUser || !cloudEnabled || document.querySelector('.vw-ov')) return;
  try { if (sessionStorage.getItem('cct_welcome') && !force) return; sessionStorage.setItem('cct_welcome', '1'); } catch {}
  const ov = document.createElement('div'); ov.className = 'vw-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Bienvenido a VORTEX');
  ov.innerHTML = `<div class="vw-box"><canvas class="vw-fx" aria-hidden="true"></canvas><button type="button" class="vw-x" data-wl="close" aria-label="Cerrar y seguir gratis">✕</button>
    <img class="vw-logo" src="icons/vortex-mark.png" alt="VORTEX">
    <h2>Bienvenido a VORTEX</h2><p>Inicia sesión con Google para guardar tu gráfico, tus dibujos e indicadores en todos tus dispositivos. Es gratis.</p>
    <button type="button" class="google-btn vw-go" data-wl="login"><span class="g">G</span> Iniciar sesión con Google</button>
    <div class="vw-alt"><button type="button" data-wl="close">Seguir sin iniciar sesión</button></div></div>`;
  document.body.appendChild(ov); requestAnimationFrame(() => ov.classList.add('open'));
  // fondo de estrellas que se mueven despacio
  const cv = ov.querySelector('.vw-fx'), g = cv.getContext('2d'); let raf = 0, stars = null;
  const draw = t => { const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (cv.width !== Math.round(r.width * d)) { cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); stars = Array.from({length: 90}, () => ({x: Math.random(), y: Math.random(), r: Math.random() * 1.2 + .3, v: Math.random() * .012 + .003, p: Math.random() * 6})); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r.width, r.height);
    for (const s of stars) { s.x -= s.v / 60; if (s.x < 0) s.x = 1; g.fillStyle = `rgba(255,255,255,${.25 + .45 * (.5 + .5 * Math.sin(t / 700 + s.p))})`; g.beginPath(); g.arc(s.x * r.width, s.y * r.height, s.r, 0, 7); g.fill(); }
    if (ov.isConnected) raf = requestAnimationFrame(draw); };
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) raf = requestAnimationFrame(draw);
  const close = () => { cancelAnimationFrame(raf); ov.classList.remove('open'); setTimeout(() => ov.remove(), 220); document.removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') { close(); toast('Usando VORTEX sin sesión'); } };
  document.addEventListener('keydown', key);
  ov.addEventListener('click', e => { const b = e.target.closest('[data-wl]'); if (e.target === ov || (b && b.dataset.wl === 'close')) { close(); toast('Usando VORTEX sin sesión'); return; } if (!b) return;
    if (b.dataset.wl === 'login') { close(); signIn(); } else if (b.dataset.wl === 'plans') { close(); if (window.CCTPlans) CCTPlans.open(); } });
}
window.CCT_signIn = () => signIn(); window.CCT_showWelcome = showWelcome;
window.CCT_planSave = p => { if (PANE || !fbUser) return; state.plan = p; save(); }; // el plan verificado viaja en tu cuenta a tus otros dispositivos
var planSeen = '';
window.CCT_planChanged = t => { try { kickPremium(); } catch {} if (t === planSeen) return; const first = !planSeen; planSeen = t; if (first) return; // al cambiar de plan se recalcula lo que depende de él (liquidaciones, indicadores Nova Nexus)
  try { pineKey = ''; renderIndicators(); countIndicators(); if (candles.length) { calcExtra(); schedulePine(); } scheduleRender(); loadProCode(); } catch {} };
/* Tu plan bajó (terminó la prueba de 7 días, el pago o BingX): se apaga TODO lo que ya no incluye y queda solo lo de tu plan.
   Nada se borra: los indicadores, alertas y bots siguen en tus listas, apagados. Lo llama plans.js con el plan ya confirmado por el servidor. */
window.CCT_planFit = () => {
  if (PANE || cfgLive) return 0; const before = JSON.stringify([state.indicators, state.pine.map(p => p.on), state.alerts.map(a => a.on), state.layout, (state.scrPush || {}).on]), I_ = state.indicators;
  if (!planOk('liq')) I_.liqmap = false; if (!planOk('proInd')) { PLUS_IND.forEach(k => { I_[k] = false; }); }
  const premPine = p => (proSid(p.sid) && !planOk('novaNexus')) || (PLUS_FREE.some(id => p.sid === 'free:' + id) && !planOk('proInd'));
  for (const p of state.pine) if (p.on && premPine(p)) p.on = false;
  if (!planOk('novaNexus')) for (const k of NN_KEYS) I_[k] = false;
  const lim = indLimit(), stdKeys = () => Object.keys(I_).filter(k => I_[k] && !k.startsWith('nn') && k !== 'derivs' && k !== 'volume'); // se quedan los primeros; se apagan los últimos hasta caber en tu plan
  for (const p of activePine().reverse()) { if (indCount() <= lim) break; p.on = false; }
  for (const k of stdKeys().reverse()) { if (indCount() <= lim) break; if (isCopy(k)) removeCopy(k); else I_[k] = false; }
  if (!planOk('novaNexus')) for (const a of state.alerts) if (a.on && a.kind === 'ind' && (a.src === 'nova' || (a.src === 'pine' && proSid(a.sid)))) a.on = false;
  { const t = window.CCTPlans ? CCTPlans.current() : 'free'; let left = AL_LIMIT[t] != null ? AL_LIMIT[t] : 3; for (const a of state.alerts) if (a.on && --left < 0) a.on = false; } // las más nuevas primero
  if (!planOk('screener') && state.scrPush && state.scrPush.on) state.scrPush = sanScrPush({...state.scrPush, on: false});
  const oneChart = !planOk('layouts') && state.layout !== '1'; if (oneChart) { state.layout = layoutNow = '1'; try { localStorage.setItem(LAY_KEY, '1'); } catch {} }
  try { kickPremium(); } catch {}
  if (JSON.stringify([state.indicators, state.pine.map(p => p.on), state.alerts.map(a => a.on), state.layout, (state.scrPush || {}).on]) === before) return 0;
  save(); if (oneChart) applyLayout(); pineKey = ''; renderIndicators(); countIndicators(); renderAlerts(); if (sheetMode === 'indicators' && $('#sheet').classList.contains('open')) ibRefresh();
  if (candles.length) { calcExtra(); schedulePine(); } scheduleRender(); try { if (window.VortexPush) VortexPush.sync(true); } catch {}
  toast('Se apagó lo que no incluye tu plan ' + (window.CCTPlans && CCTPlans.current() === 'plus' ? 'Plus' : 'Gratis')); return 1;
};
function planOk(f) { return !window.CCTPlans || CCTPlans.can(f); }
function proSid(sid) { return typeof sid === 'string' && sid.startsWith('cat:') && (window.CCTCatalog || []).some(c => 'cat:' + c.id === sid && c.tier === 'pro'); }
/* Cambio de cuenta (iniciar o cerrar sesión): Nova Bot Lab, los agentes y los avisos del celular se vuelven a cargar con la cuenta nueva.
   Así nada de una cuenta (bots, notificaciones) se queda en otra ni con la sesión cerrada. */
function acctChanged() {
  window.CCT_authReady = true;
  try { document.dispatchEvent(new CustomEvent('vx:account', {detail: (fbUser && fbUser.uid) || ''})); } catch {}
  setTimeout(() => { try { kickPremium(); } catch {} try { if (window.CCTPushSync) CCTPushSync(); } catch {} }, 0);
}
/* ───────── Cada cuenta, su VORTEX ─────────
   Lo que se guarda en el dispositivo (ajustes, tema, Nexus Pixel, cuenta demo, Tu IA, filtros, plantillas, seguimiento sin sesión…) es de UNA cuenta.
   Al entrar con otra cuenta o al cerrar sesión, este dispositivo se limpia y la app se vuelve a abrir: la cuenta nueva ve SOLO lo suyo
   (de su nube) o VORTEX nuevo si es su primera vez, y sin sesión se ve VORTEX nuevo con lo gratis. Lo de cada cuenta sigue guardado en su nube.
   Se conserva solo lo del aparato: icono instalado, registro de avisos, cachés públicas (noticias, macro) y el recorrido de bienvenida. */
const ACCT_KEY = 'cct_dev_acct';
const KEEP_DEV = new Set([ACCT_KEY, 'cct_last_uid', 'cct_push_v1', 'cct_sw_reload', 'cct_price_loc', 'cct_news_v1', 'cct_news_seen', 'cct_news_hi', 'cct_news_route', 'cct_macro_v1', 'vortex_tour_done', 'vx-perf', 'vx_dev_id', 'vx_dev_ok']);
const devKeyOfAccount = k => /_[A-Za-z0-9]{20,40}$/.test(k); // cct_mobile_v1_<uid>, cct_scripts_v1_<uid>, cct_botlab_v1_<uid>: ya son de esa cuenta (se quedan como su copia local)
function wipeDevice() {
  const out = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && /^(cct_|vx[-_.]|px[-_])/.test(k) && !KEEP_DEV.has(k) && !devKeyOfAccount(k)) out.push(k); } } catch {}
  for (const k of out) try { localStorage.removeItem(k); } catch {}
  try { localStorage.removeItem('cct_prefs_at'); localStorage.removeItem('cct_prefs_uid'); } catch {} // al final: que nada se marque como «cambio nuevo» para subirlo a la cuenta nueva
  return out.length;
}
function acctGuard(user) { // true = se limpia y se vuelve a abrir la app (no seguir)
  if (PANE) return false;
  const now = user ? user.uid : '-'; let prev = null; try { prev = localStorage.getItem(ACCT_KEY); } catch {}
  if (prev === now) return false;
  if (prev === null && user) { try { localStorage.setItem(ACCT_KEY, now); } catch {} return false; } // dispositivo que ya usabas con tu cuenta: no se toca
  if (prev === null) { // primera vez con esta versión y sin sesión: si no hay nada guardado (visitante nuevo) no hace falta volver a abrir
    const any = (window.__vxKeys0 || []).some(k => k && /^(cct_|vx[-_.]|px[-_])/.test(k) && !KEEP_DEV.has(k) && !devKeyOfAccount(k)); // lo que había ANTES de abrir (no lo que la app acaba de escribir)
    if (!any) { try { localStorage.setItem(ACCT_KEY, now); } catch {} return false; }
  }
  window.__vxAcctSwitch = true; // nada de lo que hay en memoria se guarda ni se sube a la cuenta nueva
  try { document.dispatchEvent(new CustomEvent('vx:account', {detail: user ? user.uid : ''})); } catch {}
  wipeDevice(); try { localStorage.setItem(ACCT_KEY, now); if (user) localStorage.setItem(LASTUID, user.uid); else localStorage.removeItem(LASTUID); } catch {}
  let again = false; try { const [pa, pt] = String(sessionStorage.getItem('cct_acct_rl') || '').split('|'); again = pa === now && Date.now() - (+pt || 0) < 15000; sessionStorage.setItem('cct_acct_rl', now + '|' + Date.now()); } catch {} // solo es «ciclo» si se repite en segundos
  if (again) { window.__vxAcctSwitch = false; return false; } // por si el navegador no deja recargar: no entrar en un ciclo
  try { sessionStorage.removeItem('cct_welcome'); if (document.getElementById('vxSplash')) sessionStorage.setItem('vx_splash_resume', String(Date.now())); } catch {} // la animación de apertura sigue donde iba
  location.reload(); return true;
}
async function onUser(user) {
  if (acctGuard(user)) return;
  if (unsubCloud) { unsubCloud(); unsubCloud = null; }
  if (unsubScripts) { unsubScripts(); unsubScripts = null; }
  clearTimeout(pushTimer); fbUser = user;
  if (!user) {
    try { localStorage.removeItem(LASTUID); } catch {}
    if (uid) { uid = null; stateUid = null; lastRemote = ''; scriptsRemote = ''; applyState(readLocal(STORE)); scripts = withCatalog(readScripts()); renderScripts(); } // vuelve al estado local sin sesión; los datos de la cuenta no se quedan visibles
    proForget(); if (window.CCTExchange && CCTExchange.forget) CCTExchange.forget(); if (window.CCTOwnAI) CCTOwnAI.forget(); try { localStorage.removeItem('cct_lens_cache_v2'); } catch {} syncStatus = ''; renderAccount(); acctChanged(); showWelcome(); return;
  }
  const firstLogin = !uid; uid = user.uid; acctChanged(); try { localStorage.setItem(LASTUID, uid); } catch {} setTimeout(loadProCode, 0);
  if (firstLogin && !isDesktop() && !PANE) switchView('chartView'); // recién iniciaste sesión: directo al gráfico
  const saved = stateUid === uid ? bootSaved || syncReady : !!lsGet(storeKey()); syncReady = false; syncPend = null;
  if (stateUid !== uid && lsGet(storeKey())) { try { applyState(readLocal(storeKey())); } catch {} } // cambios de esta cuenta guardados aquí que aún no subieron (no el estado de «sin sesión»)
  stateUid = uid;
  const anonScripts = (readLocal(SCRIPTS_KEY).items || []).filter(x => x && typeof x.id === 'string'); // scripts guardados antes de iniciar sesión
  scripts = withCatalog(readScripts()); scriptsRemote = ''; renderScripts();
  syncStatus = 'Sincronizando…'; renderAccount();
  const ref = db.doc(CLOUD_DOC(uid));
  try {
    const snap = await ref.get();
    const pendingLocal = saved && !!lsGet(dirtyKey()) && !!(syncBaseLoad() || bootDirty || UH.act); // sin copia en común, lo que la app guarda sola al abrir no cuenta como cambio tuyo (revivía dibujos ya borrados)
    const rdata = snap.exists ? snap.data() : null, rstr = rdata ? await readRemote(rdata) : '';
    let rstate = null; try { rstate = rstr ? JSON.parse(rstr) : null; } catch {}
    if (rdata && (rdata.state || rdata.stateZ) && !rstate) throw Error('ilegible'); // si no se pudo leer lo de la cuenta, jamás se escribe encima
    if (fbUser !== user) return;
    if (rstate) { // con cambios sin subir: se mezclan contra la última copia en común; sin cambios: manda la cuenta
      remoteRev = revOf(rstate, rdata); lastRemote = rstr; syncBase = pendingLocal ? syncBaseLoad() : CCTSync.base(syncNorm(state)); syncReady = true;
      syncTake(rstate, syncBase, pendingLocal);
    } else { syncBase = null; syncReady = true; state.rev = Math.max(Date.now(), +state.rev || 0); persistLocal(); await cloudPushNow(true); } // primera vez en esta cuenta: se sube lo que ya había en este dispositivo
    syncFails = 0; let snapSeq = 0;
    unsubCloud = ref.onSnapshot(async sn => { // cambios hechos desde otro dispositivo
      if (sn.metadata.hasPendingWrites || !sn.exists) return;
      { const f = sn.data().force; if (f && f.by !== DEV_ID && +f.at > forceSeen && Math.abs(Date.now() - f.at) < 300000) { forceSeen = +f.at; setTimeout(() => forceSync(true), 50); } } // otro dispositivo apretó el botón VORTEX: este también guarda y se actualiza
      const seq = ++snapSeq, data = sn.data(), str = await readRemote(data); if (seq !== snapSeq || !str || str === lastRemote || uid !== user.uid) return;
      let st; try { st = JSON.parse(str); } catch { return; }
      const rr = revOf(st, data); if (rr < remoteRev) return; // eco viejo de algo que ya tengo
      remoteRev = rr; lastRemote = str; syncQueue(st);
    }, () => {});
    const sref = db.doc(`users/${uid}/data/scripts`), ssnap = await sref.get();
    const sstr = ssnap.exists && ssnap.data().items ? await unpackStr(ssnap.data().items) : '';
    if (sstr) { const d = lsGet(scrBaseKey()); let b = null; if (d != null) { try { b = JSON.parse(d); } catch {} } scriptsTake(sstr, d == null ? CCTSync.scripts.sig(userScripts()) : b); } // sin cambios pendientes aquí: manda la cuenta
    else { // la cuenta aún no tiene scripts: se suben los de este dispositivo (los de la cuenta local + los guardados antes de iniciar sesión)
      const have = new Set(scripts.map(x => x.id)); for (const x of anonScripts) if (!have.has(x.id)) scripts.push(x);
      if (userScripts().length) { saveScriptsLocal(); await scriptsPushNow(); renderScripts(); }
    }
    unsubScripts = sref.onSnapshot(async sn => { // scripts cambiados desde otro dispositivo
      if (sn.metadata.hasPendingWrites || !sn.exists) return;
      let str = sn.data().items; if (!str) return; try { str = await unpackStr(str); } catch { return; } if (str === scriptsRemote) return;
      scriptsTake(str, scrBase());
    }, () => {});
    refreshPineAfterSync();
    syncStatus = 'Guardado en tu cuenta · ' + syncSummary();
  } catch (e) {
    const hint = ['permission-denied', 'failed-precondition', 'unavailable', 'not-found'].includes(e.code) ? ' Revisa en Firebase Console que Firestore esté creado y que las reglas de firestore.rules estén publicadas.' : '';
    syncStatus = 'No se pudo sincronizar (' + (e.code || 'error') + '). Tus datos siguen guardados en este dispositivo.' + hint;
    if (!syncReady && uid === user.uid) setTimeout(() => { if (fbUser === user && !syncReady) onUser(user); }, Math.min(3e5, 15000 * 2 ** syncFails++)); // sin conexión al abrir: se vuelve a intentar
  }
  renderAccount();
}
const syncSummary = () => `${state.pine.length} script${state.pine.length === 1 ? '' : 's'} en el gráfico · ${scripts.length} guardado${scripts.length === 1 ? '' : 's'} · ${state.alerts.length} alerta${state.alerts.length === 1 ? '' : 's'}`;
function refreshPineAfterSync() { renderIndicators(); countIndicators(); renderAlerts(); pineKey = ''; for (const k of Object.keys(pineRes)) if (!scripts.some(s => s.id === k)) delete pineRes[k]; schedulePine(); scheduleRender(); }
/* ───────── Sincronización con la nube: versiones (rev), mezcla y compresión ─────────
   Cada cambio lleva un número de versión (rev). Un cambio de la nube solo se aplica si es MÁS NUEVO que lo que hay aquí; así un eco viejo
   ya no deshace lo último que hiciste (antes borraba dibujos y monedas recién añadidos). Si dos dispositivos cambian a la vez, se mezclan
   pieza por pieza contra la última copia en común (sync-core.js) en lugar de pisarse. La pestaña abierta es de cada aparato. Si el estado es muy grande se comprime. */
const revOf = (st, data) => { const r = st && +st.rev; if (r > 0) return r; try { const u = data && data.updatedAt; return u && u.toMillis ? u.toMillis() : 0; } catch { return 0; } };
async function gz(str) { const bs = await new Response(new Blob([str]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer(); let b = ''; const u = new Uint8Array(bs); for (let i = 0; i < u.length; i += 8192) b += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(b); }
async function gunz(b64) { const bin = atob(b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
async function readRemote(data) { // → cadena JSON del estado guardado en la nube (con tus secretos ya descifrados, solo en memoria)
  let s = ''; if (data && data.stateZ) { try { s = await gunz(data.stateZ); } catch { return ''; } } else s = (data && data.state) || '';
  if (s && window.CCTVault) { try { s = await CCTVault.openState(s); } catch {} }
  return s;
}
async function packState(str) { // → campos del documento (comprime si el estado se acerca al tope de 1 MiB)
  if (window.CCTVault) { try { str = await CCTVault.sealState(str); } catch {} } // webhooks y tokens viajan y se guardan CIFRADOS con la llave de tu cuenta (vault.js)
  if (str.length > 600000 && typeof CompressionStream === 'function') { try { return {state: '', stateZ: await gz(str)}; } catch {} }
  return {state: str, stateZ: ''};
}
// Una escritura de otra vista puede tener una revisión global más reciente y medidas antiguas.
function mergePaneProfiles(preferred, other) {
  let result = preferred;
  for (const mode of DEVS) {
    const saved = other?.[mode], current = preferred?.[mode];
    if (!saved || (!saved.paneH && !saved.paneScale)) continue;
    if ((current?.paneH || current?.paneScale) && (current.sizeAt || 0) >= (saved.sizeAt || 0)) continue;
    if (result === preferred) result = {...preferred};
    result[mode] = {...current, ...sanPaneSizes(saved)};
  }
  return result;
}
function withNewerPaneSizes(preferred, other) {
  let result = preferred;
  const panes = mergePaneProfiles(preferred.ui?.panes, other.ui?.panes);
  if (panes !== preferred.ui?.panes) result = {...result, ui: {...preferred.ui, panes}};
  if (Array.isArray(preferred.tabs) && Array.isArray(other.tabs)) {
    for (const [i, tab] of preferred.tabs.entries()) {
      const pn = tab?.cfg?.pn, saved = other.tabs.find(t => t?.id === tab?.id)?.cfg?.pn;
      const byMode = mergePaneProfiles(pn?.byMode, saved?.byMode);
      if (byMode === pn?.byMode) continue;
      if (result.tabs === preferred.tabs) result = {...result, tabs: preferred.tabs.slice()};
      result.tabs[i] = {...tab, cfg: {...tab.cfg, pn: {...pn, byMode}}};
    }
  }
  return result;
}
function reconcile(b, local, remote) { // b = huella de la última copia en común (null si no se conoce)
  return withNewerPaneSizes(withNewerPaneSizes(CCTSync.merge(b, local, remote), remote), local);
}
const CLOUD_MAX = 950000; // Firestore limita cada documento a 1 MiB
let syncBase = null, syncReady = false, syncPend = null, syncPendT = 0, syncFails = 0, pushing = null;
const syncNorm = o => merge(JSON.parse(JSON.stringify(o))); // misma limpieza en los dos lados: si no, parecería que algo cambió
const syncBaseKey = () => uid ? 'cct_sync_base_v1_' + uid : null;
function syncBaseSave() { // la base y el estado guardados aquí llevan la misma marca (sb): si no coinciden (dos ventanas abiertas), la base no se usa y nada se da por borrado
  state.sb = Date.now().toString(36) + Math.random().toString(36).slice(2, 6); const k = syncBaseKey();
  try { localStorage.setItem(k, JSON.stringify({id: state.sb, b: syncBase})); } catch { try { localStorage.removeItem(k); } catch {} }
  persistLocal();
}
function syncBaseLoad() { const o = readLocal(syncBaseKey()); return o && o.b && o.id && o.id === state.sb ? o.b : null; }
const syncBusy = () => !!(gest || pinch || gripDrag || document.querySelector('.wl-dragging')); // con el dedo en el gráfico no se toca nada
function syncQueue(remote, b) { // b = con qué comparar lo de aquí (si no se dice, la base actual)
  syncPend = {remote, b: b || (syncPend && syncPend.b)}; clearTimeout(syncPendT);
  const run = () => { if (!syncPend || window.__vxAcctSwitch) return; if (syncBusy()) { syncPendT = setTimeout(run, 250); return; } const p = syncPend; syncPend = null; try { syncTake(p.remote, p.b || syncBase, true); } catch (e) { console.warn('sync', e); } };
  run(); // se mezcla al soltar, con lo que acabas de dibujar ya incluido
}
function syncTake(remote, b, mine) { // aplica lo de la cuenta aquí; mine = puede haber cambios de este aparato sin subir
  const L = syncNorm(state), R = syncNorm(remote), sl = CCTSync.base(L), dirty = mine && !(b && CCTSync.eq(sl, b)), live = () => JSON.stringify(CCTSync.LIVE.map(k => state[k])), was = live();
  const out = reconcile(dirty ? b : 'igual', L, R); syncBase = CCTSync.base(R);
  if (dirty) out.rev = Math.max(out.rev, (+R.rev || 0) + 1);
  if (selectedId && !Object.values(out.drawings || {}).some(a => a.some(d => d.id === selectedId))) selectedId = null;
  applyState(out, true); syncBaseSave(); if (live() !== was) refreshPineAfterSync(); else { renderAlerts(); scheduleRender(); }
  histRebase(); histBtns(); // lo que llegó de otro aparato no es un paso tuyo de Deshacer
  if (CCTSync.eq(CCTSync.base(syncNorm(state)), syncBase)) { try { localStorage.removeItem(dirtyKey()); } catch {} } else { try { localStorage.setItem(dirtyKey(), String(Date.now())); } catch {} cloudPush(); }
}
function cloudPushNow(force) { // una subida a la vez: si ya hay una en curso, esta va después con lo más nuevo
  const p = (pushing || Promise.resolve()).then(() => cloudPushOne(force)); pushing = p; p.finally(() => { if (pushing === p) pushing = null; }); return p;
}
async function cloudPushOne(force) {
  if (!uid || !db || !fbUser || !syncReady || window.__vxAcctSwitch) return;
  if (syncPend) { cloudPush(); return; } // primero se acomoda lo que ya llegó
  if (navigator.onLine === false) { syncStatus = 'Sin conexión: guardado en este dispositivo, se subirá al volver.'; renderAccount(); return; }
  const L = syncNorm(state), sl = CCTSync.base(L), b = syncBase;
  if (!force && b && CCTSync.eq(sl, b)) { try { localStorage.removeItem(dirtyKey()); } catch {} return; } // nada nuevo (cambiar de pestaña abierta es solo de este aparato)
  const mine = uid, ref = db.doc(CLOUD_DOC(mine));
  try {
    const res = await db.runTransaction(async tx => { // se lee lo que hay en la cuenta y se mezcla: nunca se escribe encima a ciegas
      const sn = await tx.get(ref), data = sn.exists ? sn.data() : null; let R = null, rr = 0, rs = '';
      if (data && (data.state || data.stateZ)) { rs = await readRemote(data); try { R = syncNorm(JSON.parse(rs)); } catch { throw Error('ilegible'); } rr = revOf(R, data); }
      const out = R ? reconcile(b, L, R) : L;
      if (R && CCTSync.eq(CCTSync.base(syncNorm(out)), CCTSync.base(R))) return {st: R, str: rs, rev: rr}; // la cuenta ya lo tiene
      out.rev = Math.max(Date.now(), +L.rev || 0, rr + 1); delete out.sb; const str = JSON.stringify(out), body = await packState(str);
      if ((body.state || body.stateZ).length > CLOUD_MAX) throw Object.assign(Error('grande'), {big: str.length});
      tx.set(ref, {...body, updatedAt: firebase.firestore.FieldValue.serverTimestamp()}); return {st: out, str, rev: out.rev};
    });
    if (uid !== mine) return;
    if (res.rev >= remoteRev) { lastRemote = res.str; remoteRev = res.rev; syncQueue(res.st, sl); } // lo que cambiaste mientras se subía se conserva
    syncStatus = 'Guardado en tu cuenta · ' + syncSummary();
  } catch (e) {
    if (uid !== mine) return;
    if (e && e.big) { syncStatus = 'Tu configuración es demasiado grande para la nube (' + Math.round(e.big / 1024) + ' KB). Borra algunos trazos del pincel: siguen guardados en este dispositivo.'; if (!cloudPushNow.warned) { cloudPushNow.warned = 1; toast('Tu configuración es muy grande para sincronizar; borra trazos del pincel'); } }
    else { syncStatus = 'No se pudo guardar en la nube. Se reintentará al próximo cambio.'; setTimeout(() => { if (uid === mine) cloudPush(); }, 15000); }
  }
  renderAccount();
}
function cloudPush() {
  if (!uid || !db || !fbUser) return;
  clearTimeout(pushTimer); pushTimer = setTimeout(cloudPushNow, 1200);
}
window.addEventListener('online', () => { cloudPush(); if (lsGet(scrBaseKey() || '') != null) pushScripts(); }); // volvió la conexión: sube lo pendiente
// al cerrar o mandar la pestaña a segundo plano (móvil) se sube de inmediato lo pendiente, sin esperar el retardo
/* Botón del logo VORTEX: guarda TODO ahora mismo (gráficos, ajustes, lista, indicadores, scripts, alertas) en este dispositivo y en la cuenta,
   baja lo más nuevo de la cuenta y vuelve a cargar velas, precios y conexión en vivo (útil si el celular se quedó trabado). El guardado automático sigue igual. */
let forceBusy = false, forceSeen = 0; const DEV_ID = Math.random().toString(36).slice(2, 10);
async function forceSync(remote) { // remote = lo pidió otro dispositivo con el botón VORTEX
  if (remote !== true) remote = false;
  if (forceBusy) return; forceBusy = true; const t0 = Date.now();
  const btns = $$('#forceSync'); btns.forEach(b => b.classList.add('syncing')); toast(remote ? 'Otro dispositivo pidió guardar y actualizar…' : 'Guardando y actualizando en todos tus dispositivos…');
  let msg = '';
  try {
    try { syncUi(); } catch {}
    save(); saveScriptsLocal();
    clearTimeout(pushTimer); clearTimeout(scriptsTimer);
    const online = navigator.onLine !== false;
    if (uid && db && fbUser) {
      if (!online) msg = 'Sin conexión: guardado en este dispositivo, se subirá a tu cuenta al volver';
      else {
        await cloudPushNow(true); // sube (y mezcla con lo más nuevo de la cuenta si otro dispositivo guardó algo)
        const sref = db.doc(`users/${uid}/data/scripts`);
        if (JSON.stringify(userScripts()) !== scriptsRemote) await scriptsPushNow(); // scripts nuevos o borrados aquí
        else { const sn = await sref.get({source: 'server'}), str = sn.exists && sn.data().items ? await unpackStr(sn.data().items) : ''; if (str && str !== scriptsRemote) scriptsTake(str, scrBase()); } // sin cambios locales: se baja lo de la cuenta
        const okCloud = !/^No se pudo/.test(syncStatus);
        if (okCloud && !remote) { try { forceSeen = Date.now(); await db.doc(CLOUD_DOC(uid)).set({force: {at: forceSeen, by: DEV_ID}}, {merge: true}); } catch {} } // señal: los demás dispositivos abiertos guardan lo suyo (se mezcla, no se pisa) y se actualizan
        msg = !okCloud ? 'No se pudo guardar en la nube; sigue guardado en este dispositivo' : remote ? 'Guardado y actualizado (lo pidió otro dispositivo) ✓' : 'Guardado y actualizado en todos tus dispositivos abiertos ✓';
      }
    } else msg = 'Guardado en este dispositivo. Inicia sesión para guardarlo también en tu cuenta';
    pineKey = ''; try { applyUi(); } catch {}
    renderWatch(); renderIndicators(); countIndicators(); renderAlerts(); renderAccount();
    if (online) { // actualiza el gráfico de verdad: corta el tiempo real (puede haberse quedado colgado), baja las velas más recientes y reconecta
      closeWS(); const hang = setTimeout(() => { if (fetchCtl) fetchCtl.abort(); }, 12000);
      const [cr] = await Promise.allSettled([loadCandles(true), fetchTicker(), loadSparks()]); clearTimeout(hang);
      if (!(cr.status === 'fulfilled' && cr.value)) { connectWS(); if (candles.length) msg = 'Guardado, pero no se pudo actualizar el gráfico: revisa tu conexión'; }
      document.querySelectorAll('iframe').forEach(f => { try { f.contentWindow.postMessage({cct: 'refresh'}, location.origin); } catch {} }); // los gráficos de al lado también
    }
    schedulePine(); scheduleRender(); updateChartHeader();
  } catch (e) { msg = 'No se pudo completar: ' + (e && (e.code || e.message) || 'error'); }
  const left = 1800 - (Date.now() - t0); if (left > 0) await new Promise(r => setTimeout(r, left)); // la animación se ve completa aunque el guardado sea rápido
  btns.forEach(b => { b.classList.remove('syncing'); b.classList.add('done'); setTimeout(() => b.classList.remove('done'), 900); }); forceBusy = false; toast(msg || 'Listo');
}
// saveScriptsLocal está definida arriba (guarda comprimido si no cabe)
document.addEventListener('click', e => { if (e.target.closest('#forceSync')) forceSync(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') { clearTimeout(pushTimer); cloudPushNow(); } });
window.addEventListener('pagehide', () => { clearTimeout(pushTimer); cloudPushNow(); });
async function initCloud() {
  if (PANE) return;
  renderAccount();
  if (!cloudEnabled) { acctChanged(); return; } // sin servicio de cuentas: invitado (plan Gratis)
  try {
    const B = 'vendor/firebase/'; // Firebase 10.12.2 servido desde VORTEX (copia exacta del paquete oficial): no depende de un CDN externo con acceso a tu sesión
    await loadScript(B + 'firebase-app-compat.js');
    await Promise.all([loadScript(B + 'firebase-auth-compat.js'), loadScript(B + 'firebase-firestore-compat.js')]);
    firebase.initializeApp(CFG);
    /* App Check (reCAPTCHA Enterprise / Fraud Defense, gratis hasta 10 000 comprobaciones al mes): con la llave puesta en firebase-config.js, solo la app VORTEX de verdad puede usar la base
       de datos (un programa o una copia de la página no). Se activa en Firebase Console › App Check (ver INSTALL.md › Seguridad). */
    if (CFG.appCheckSiteKey) { try { await loadScript(B + 'firebase-app-check-compat.js'); firebase.appCheck().activate(new firebase.appCheck.ReCaptchaEnterpriseProvider(CFG.appCheckSiteKey), true); } catch (e) { console.warn('App Check', e && e.message); } }
    auth = firebase.auth(); db = firebase.firestore();
    auth.getRedirectResult().catch(e => toast('No se pudo iniciar sesión: ' + (e.code || e.message)));
    auth.onAuthStateChanged(onUser);
  } catch { syncStatus = 'No se pudo contactar con el servicio de cuentas.'; renderAccount(); acctChanged(); }
}

/* ───────── Ancho de los paneles laterales (solo escritorio): arrastrar, doble clic para ocultar ───────── */
(function layoutSplit() {
  const main = document.querySelector('main'), KEY = 'cct_layout_v1', LIM = {wl: [230, 520, 270], side: [260, 680, 310], code: [340, 980, 520]}; // wl (columna izquierda) ya no se redimensiona: ahora es la barra de dibujo
  let L = {}; try { L = JSON.parse(lsGet(KEY) || '{}') || {}; } catch {}
  const wide = () => window.innerWidth, K = () => document.body.dataset.side === 'codeView' ? 'code' : 'side'; // K: qué ancho se usa (el editor de código guarda el suyo)
  const nar = () => document.documentElement.classList.contains('vx-nar'); let ov = false; // PC con la ventana angosta: el panel se abre encima del gráfico al tocar su icono (no cambia lo que tienes guardado)
  const apply = () => {
    sideStop(); const N = nar(); document.body.classList.toggle('side-float', N);
    const mx = k => Math.min(LIM[k][1], Math.max(LIM[k][0], wide() * (k === 'wl' ? .4 : k === 'code' ? .62 : .45)));
    main.style.removeProperty('--wl-w'); document.body.classList.remove('wl-off');
    for (const [k, v] of [['side', '--side-w']]) {
      const q = K(), v0 = L[q] || (q === 'code' ? Math.max(LIM.code[2], wide() * .34) : 0), off = N ? !ov : L[k + 'Off'], w = v0 ? Math.min(mx(q), Math.max(LIM[q][0], v0)) : null;
      document.body.classList.toggle(k + '-off', !!off);
      if (N) { main.style.setProperty(v, '0px'); main.style.setProperty('--float-w', Math.round(Math.min(w || (q === 'code' ? 520 : 340), wide() - 70)) + 'px'); } else if (off) main.style.setProperty(v, '0px'); else if (w) main.style.setProperty(v, w + 'px'); else main.style.removeProperty(v);
    }
    const sl = document.getElementById('splitL'), sr = document.getElementById('splitR');
    sl.classList.toggle('collapsed', !!L.wlOff); sr.classList.toggle('collapsed', !!L.sideOff);
    document.getElementById('splitLBtn').textContent = L.wlOff ? '›' : '‹'; document.getElementById('splitRBtn').textContent = L.sideOff ? '‹' : '›';
    scheduleRender();
  };
  const glide = () => { const N = nar(), op = N ? ov : !L.sideOff; if (N && !op) sideGlide(() => false, {float: true, end: () => apply()}); else sideGlide(() => { apply(); return op; }, {float: N, open: op}); }; // con movimiento
  const store = () => { try { localStorage.setItem(KEY, JSON.stringify(L)); } catch {} if (isDesktop()) syncUi(); }; // en este aparato y en tu cuenta (PC, tablet y celular por separado)
  window.CCT_layGive = () => ({side: L.side, code: L.code, sideOff: !!L.sideOff});
  window.CCT_layTake = q => { const n = {...L, side: q.side, code: q.code, sideOff: !!q.sideOff}; if (JSON.stringify([n.side, n.code, n.sideOff]) === JSON.stringify([L.side, L.code, !!L.sideOff])) return; L = n; try { localStorage.setItem(KEY, JSON.stringify(L)); } catch {} apply(); };
  if (state.ui.panes?.[paneMode]?.lay) { const q = state.ui.panes[paneMode].lay; L = {...L, side: q.side, code: q.code, sideOff: !!q.sideOff}; }
  const curW = k => { const el = document.getElementById(k === 'wl' ? 'watchView' : (document.body.dataset.side || 'watchView')); return Math.round(el.getBoundingClientRect().width) || LIM[k][2]; };
  const bind = (id, k) => {
    const el = document.getElementById(id);
    el.addEventListener('pointerdown', e => {
      if (e.target.closest('.split-btn') || !isDesktop()) return; e.preventDefault();
      const x0 = e.clientX, w0 = L[k + 'Off'] ? 0 : curW(k); el.setPointerCapture(e.pointerId); el.classList.add('drag');
      const mv = ev => { const d = ev.clientX - x0, w = k === 'wl' ? w0 + d : w0 - d, was = !!L[k + 'Off']; if (w < 90) { L[k + 'Off'] = true; } else { const q = k === 'side' ? K() : k; L[k + 'Off'] = false; L[q] = Math.round(Math.min(LIM[q][1], Math.max(LIM[q][0], w))); } if (was !== L[k + 'Off']) glide(); else if (!SG.on) apply(); };
      const up = () => { el.classList.remove('drag'); el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); store(); if (SG.on) { const f = () => SG.on ? setTimeout(f, 60) : apply(); f(); } };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    });
    const toggle = () => { L[k + 'Off'] = !L[k + 'Off']; store(); glide(); };
    el.addEventListener('dblclick', e => { if (!e.target.closest('.split-btn')) toggle(); });
    el.querySelector('.split-btn').addEventListener('click', toggle);
  };
  bind('splitR', 'side');
  let lastK = 'side'; window.CCT_sideApply = () => { if (K() !== lastK) { lastK = K(); if (nar()) apply(); else glide(); } };
  window.CCT_sideShow = () => { if (nar()) { ov = true; glide(); return; } if (L.sideOff) { L.sideOff = false; store(); glide(); } }; // botones fuera de la barra derecha (Discord, abajo) también muestran el panel
  // al cambiar de panel derecho (indicadores / alertas / ajustes) se mantiene el ancho; si estaba oculto, se muestra al elegir una pestaña
  document.querySelectorAll('.right-rail [data-side]').forEach(b => b.addEventListener('click', () => { if (nar()) { const o0 = ov; ov = !(ov && prevSide === b.dataset.side); if (o0 && ov) apply(); else glide(); return; } if (L.sideOff) L.sideOff = false; else if (prevSide === b.dataset.side) L.sideOff = true; else return; store(); glide(); })); // si estaba oculto se muestra; tocar el icono del panel abierto lo oculta
  window.addEventListener('resize', () => { if (isDesktop()) apply(); });
  apply();
})();

/* Barra de herramientas del gráfico (PC): si no cabe, se desliza con la rueda y sus orillas se desvanecen donde hay más botones */
(function () {
  const tb = document.querySelector('.chart-bar .chart-toolbar'); if (!tb || DEV !== 'pc') return;
  const cut = () => { const m = tb.scrollWidth - tb.clientWidth, x = tb.scrollLeft; tb.classList.toggle('cut-l', m > 2 && x > 2); tb.classList.toggle('cut-r', m > 2 && x < m - 2); };
  tb.addEventListener('scroll', cut, {passive: true}); if (window.ResizeObserver) new ResizeObserver(cut).observe(tb); setTimeout(cut, 1200);
  tb.addEventListener('wheel', e => { if (tb.scrollWidth <= tb.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return; e.preventDefault(); tb.scrollLeft += e.deltaY; }, {passive: false});
})();

/* ───────── Arranque ───────── */
renderFrames(); renderIndicators(); countIndicators(); renderWatch(); updateChartHeader(); buildRail(); updateDrawUI(); renderFavBar(); applySymMin(false); renderTabs(); theme(); syncFullscreenLabel(); renderScripts(); renderAlerts();
if (isDesktop()) onLayoutChange();
fetchTicker(); loadCandles(); initCloud(); if (!PANE) refreshPop();

/* Solo para pruebas automáticas: se activa añadiendo ?cct_debug=1 a la dirección */
if (/[?&]cct_debug=1/.test(location.search)) window.CCT_DEBUG = {addScript, userScripts, selectSymbol, applyKline, syncNorm, applyState, save, setDrawings, pickTool, get FB() { return FB; }, get FAVS() { return FAVS; }, get state() { return state; }, get drawTool() { return drawTool; }, get geo() { return geo; }, toggleFav, handlesOf, cancelTool, select: id => { selectedId = id; updateDrawUI(); render(); }, get view() { return {pan, visible}; }, getDrawings, hitTest, groupOf, TOOL_GROUPS, ONEPT, THREEPT, MULTI, DOPT, addCopy, isCopy, stdName, sp, calcExtra, scheduleRender, sanStdParams, newTab, switchTab, closeSheet, get ind() { return ind; }, setState: o => { state = o; }, setIbCat: c => { ibCat = c; }};

/* ───────── Puente para el Screener (screener.js) ───────── */
window.CCT_switchView = id => switchView(id);
window.CCT_tzInfo = () => ({tz: PR.tz, clock: PR.clock}); // la zona horaria y el formato de hora elegidos (los usa la barra de eventos económicos)
window.CCT_connStore = {get: () => state.conn || sanConn(null), set: patch => { state.conn = sanConn(Object.assign({}, state.conn, patch)); save(); return state.conn; }};
window.CCT_renderPrefs = () => { try { renderPrefs(); } catch {} };
window.CCT_discordStore = {get: () => state.discord, set: patch => { state.discord = sanDiscord({...state.discord, ...patch, on: {...(state.discord || {}).on, ...(patch.on || {})}, sent: {...(state.discord || {}).sent, ...(patch.sent || {})}}); save(); return state.discord; }};
/* Radar de Nexus Pixel (radar.js): cómo te avisa */
window.CCT_radarHost = {notify(title, body, tag) { extSend('radar', title, body); appAlert(title, 'VORTEX · ' + title, body, tag, {vib: [200, 100, 200, 100, 300]}); }, discord: () => !!(PR.n.discord && alDiscordReady())};
window.CCT_host = {
  interval: () => state.interval,
  async top(n) { try { if (!popAll.length) await loadPopTickers(); } catch {} return popAll.slice(0, n).map(t => ({symbol: t.symbol, price: +t.lastPrice, chg: +t.priceChangePercent})); },
  mine() { return state.symbols.map(k => ({symbol: k, name: meta(k)[0], price: +tickers[k]?.lastPrice || 0, chg: +tickers[k]?.priceChangePercent || 0})); }, // lista de Mi seguimiento (cada una con su exchange)
  async klines(sym, itv) { // 1000 velas: más historia = EMA 200 y RMA convergen como en TradingView
    return (await fetchKlinesAny(sym, itv, undefined, 1000)).cs;
  },
  openSignal(sym, itv) { // abre el gráfico de la moneda con Nova Nexus activo para ver la señal
    if (INTERVALS.includes(itv)) state.interval = itv;
    const p = state.pine.find(x => x.sid === 'cat:nova-nexus'); if (p) p.on = true; else if (state.pine.length < 12) state.pine.unshift({sid: 'cat:nova-nexus', on: true, inputs: {}});
    wlAdd(sym);
    renderFrames(); renderIndicators(); countIndicators(); pineKey = ''; schedulePine(); selectSymbol(sym);
  },
  /* Screener propio (screener.js, scr-maker.js): qué indicadores se pueden elegir, correrlos en otra moneda y abrir el gráfico con ellos */
  inds() {
    const on = new Set(state.pine.filter(p => p.on).map(p => p.sid)), lock = sid => proSid(sid) && !planOk('novaNexus') || PLUS_FREE.some(id => sid === 'free:' + id) && !planOk('proInd'), out = [];
    for (const x of userScripts()) if (x.code) out.push({sid: x.id, name: x.name, g: 'mine', on: on.has(x.id)});
    for (const c of window.CCTCatalog || []) out.push({sid: 'cat:' + c.id, name: nnName(c.name), g: 'nova', on: on.has('cat:' + c.id), lock: lock('cat:' + c.id)});
    for (const f of window.CCTFree || []) out.push({sid: 'free:' + f.id, name: f.name, g: f.oss ? 'com' : 'free', by: f.oss ? f.oss.author : '', on: on.has('free:' + f.id), lock: lock('free:' + f.id), sg: /se[ñn]al|compra|venta|buy|sell/i.test(f.name + ' ' + f.desc + ' ' + (f.kw || ''))});
    return out;
  },
  indInputs(sid) { const p = state.pine.find(x => x.sid === sid); return p && p.inputs ? JSON.parse(JSON.stringify(p.inputs)) : {}; },
  async runInd(sid, inputs, key, itv, cs, ms) {
    if (proSid(sid) && !planOk('novaNexus')) throw new Error('Ese indicador es del plan Infinity');
    const s = scripts.find(x => x.id === sid); if (!s) throw new Error(proSid(sid) ? 'El indicador todavía se está cargando desde tu cuenta. Intenta en unos segundos' : 'Ese indicador ya no está en tu cuenta');
    if (s.lazy && !s.code) await ossLoad(s); if (!s.code) throw new Error('No se pudo cargar el indicador');
    return pineRunFull(s.code, {cs, inputs, interval: itv, symbol: String(key).includes('@') ? key : symOf(key), name: s.name, timeLimitMs: ms || 20000, alertCap: 30000, logLabels: true});
  },
  openMine(sym, itv, sid) { // abre la moneda; si el screener usa un indicador, lo enciende para ver su señal
    if (INTERVALS.includes(itv)) state.interval = itv;
    if (sid) { const p = state.pine.find(x => x.sid === sid); if (p) { p.on = true; delete p.hide; } else if (scripts.some(x => x.id === sid) && !pineFull()) state.pine.unshift({sid, on: true, inputs: {}}); }
    wlAdd(sym); renderFrames(); renderIndicators(); countIndicators(); pineKey = ''; schedulePine(); selectSymbol(sym);
  },
  toast: m => toast(m)
};
/* ───────── Nova Bot Lab: ganchos mínimos (historial de velas, guardado en la cuenta y marcadores en el gráfico) ───────── */
window.CCT_bot = {
  key: () => 'cct_botlab_v1' + (uid ? '_' + uid : ''),
  cloud: () => (uid && db && fbUser) ? {get: async () => { const sn = await db.doc(`users/${uid}/data/botlab`).get(); return sn.exists ? await unpackStr(sn.data().items || null) : null; }, set: async str => { const u0 = uid, act = botAct(str), it = str.length > 850000 ? await packStr(str) : str; /* si aun así no cupiera, va comprimido */ if (u0 !== uid) return; return db.doc(`users/${uid}/data/botlab`).set({items: it, act, updatedAt: firebase.firestore.FieldValue.serverTimestamp()}); }, server: async () => { const sn = await db.doc(`users/${uid}/data/botlab_server`).get(); if (!sn.exists) return null; const d = sn.data(); return {results: d.results || null, paper: d.paper || null}; }, live: async () => { const sn = await db.doc(`users/${uid}/data/botlab_live`).get(); return sn.exists ? JSON.parse(await unpackStr(sn.data().items)) : null; }, uni: async id => { const sn = await db.doc(`users/${uid}/data/botlab_server_${id}`).get(); return sn.exists ? JSON.parse(await unpackStr(sn.data().items)) : null; }} : null, // uni: simulación de un bot del Screener (la escribe el servidor)
  felipe: () => (uid && db && fbUser) ? {server: async () => { const sn = await db.doc(`users/${uid}/data/felipe_server`).get(); if (!sn.exists) return null; const d = sn.data(); let s = null; try { s = d.s ? JSON.parse(d.s) : null; } catch {} return {s, summary: d.summary || null, at: d.updatedAt && d.updatedAt.toMillis ? d.updatedAt.toMillis() : null}; }} : null, // Felipe: sesión que escribe el servidor (scripts/claudio-run.js)
  claudia: () => (uid && db && fbUser) ? {server: async () => { const sn = await db.doc(`users/${uid}/data/claudia_server`).get(); if (!sn.exists) return null; const d = sn.data(); let s = null; try { s = d.s ? JSON.parse(d.s) : null; } catch {} return {s, summary: d.summary || null, at: d.updatedAt && d.updatedAt.toMillis ? d.updatedAt.toMillis() : null}; }} : null, // Claudia 5 minutos: sesión que escribe el servidor (scripts/claudio-run.js)
  claudio: () => (uid && db && fbUser) ? {cfg: async () => { const sn = await db.doc(`users/${uid}/data/claudio`).get(); return sn.exists ? sn.data() : null; }, setCfg: o => db.doc(`users/${uid}/data/claudio`).set(Object.assign({}, o, {updatedAt: firebase.firestore.FieldValue.serverTimestamp()}), {merge: true}), server: async () => { const sn = await db.doc(`users/${uid}/data/claudio_server`).get(); if (!sn.exists) return null; const d = sn.data(); let s = null; try { s = d.s ? JSON.parse(d.s) : null; } catch {} return {s, summary: d.summary || null, at: d.updatedAt && d.updatedAt.toMillis ? d.updatedAt.toMillis() : null}; }} : null, // Claudio: config (la escribe la app) y sesión (la escribe el servidor)
  chart: () => ({symbol: symOf(state.symbol), interval: state.interval, n: candles.length, from: candles.length ? candles[0].t : null, to: candles.length ? candles[candles.length - 1].t : null}),
  seek(t) { if (!candles.length) return; pan = Math.max(0, Math.round(candles.length - 1 - idxOfTime(t) + visible * .25)); scheduleRender(); },
  async history(sym, itv, count) { // velas CERRADAS de Binance Spot, paginadas hacia atrás (máx. 6000)
    const want = Math.min(6000, Math.max(100, count | 0)), out = []; let end = Date.now();
    while (out.length < want) {
      let raw; try { raw = await getJSON(`${API}/klines?symbol=${encodeURIComponent(sym)}&interval=${itv}&limit=1000&endTime=${end}`); }
      catch (e) { if (out.length || !window.CCTMarkets) throw e; return (await CCTMarkets.klinesAny(sym, itv, Math.min(1000, want))).slice(-want); } // Binance no responde: velas de VORTEX u otro exchange
      if (!raw.length) break;
      out.unshift(...raw.map(d => ({t: d[0], o: +d[1], h: +d[2], l: +d[3], c: +d[4], v: +d[5], ct: d[6]}))); end = raw[0][0] - 1; if (raw.length < 1000) break;
    }
    return out.filter(c => c.ct < Date.now()).slice(-want).map(({ct, ...c}) => c); // se descarta la vela en formación
  },
  marks(m) { botMarks = m; scheduleRender(); },
  sigs(list) { botSigs = list || []; scheduleRender(); }, // señales de bots (cajitas COMPRA / VENTA con SL y TP)
  open(sym, itv, t) { // muestra el gráfico del bot (y centra la operación si está en las velas cargadas)
    const go = () => { if (t && candles.length) { const i = idxOfTime(t); pan = Math.max(0, Math.round(candles.length - 1 - i - visible / 2)); } scheduleRender(); };
    if (symOf(state.symbol) !== sym || state.interval !== itv) { if (INTERVALS.includes(itv)) state.interval = itv; renderFrames(); selectSymbol(sym); setTimeout(go, 1800); setTimeout(go, 3500); } else { switchView('chartView'); setTimeout(go, 150); }
  },
  scripts: () => scripts.filter(x => x.code && !x.temp && !isLib(x.code)).map(x => ({id: x.id, name: x.name, lines: x.lines, own: !x.builtin})).sort((a, b) => b.own - a.own), // indicadores Pine del usuario (solo lectura)
  async runPine(sid, sym, itv, cs) { // ejecuta un indicador del usuario sobre las velas dadas (no toca el gráfico ni sus indicadores)
    const x = scripts.find(y => y.id === sid); if (!x) return {ok: false, error: {msg: 'No encuentro ese indicador'}}; const inst = state.pine.find(p => p.sid === sid);
    return pineRunFull(x.code, {cs, inputs: inst && inst.inputs, interval: itv, symbol: sym, name: x.name, timeLimitMs: 30000, alertCap: 30000, logLabels: true});
  },
  toast: m => toast(m)
};
/* ───────── Trades a Discord (modo desarrollador, trade-cast.js): captura del gráfico con los niveles del trade ───────── */
window.CCT_tradeHost = {
  cur: () => ({key: state.symbol, base: baseOnly(state.symbol), tf: state.interval, n: candles.length}),
  candles: () => candles.slice(-300),
  async klines(key, tf, n) { const r = await fetchKlinesAny(key, tf, null, n || 200); return r.cs; },
  levels: k => { const b = CCTTradeWatch.stripBase(baseOnly(k)), out = []; for (const [kk, arr] of Object.entries(state.drawings || {})) { if (CCTTradeWatch.stripBase(baseOnly(kk.split('~')[0])) !== b || !Array.isArray(arr)) continue; for (const d of arr) if (d && (d.type === 'horizontal' || d.type === 'hray') && d.a && +d.a.p > 0) out.push(+d.a.p); } return out; }, // tus soportes y resistencias dibujados
  base: k => baseOnly(k), sym: k => symOf(k), fmt: p => fmt(p), pair: k => pairLbl(k), tf: () => state.interval,
  /* captura del gráfico abierto (velas, indicadores, dibujos) con líneas de entrada / SL / TP; null si no hay gráfico */
  shot(marks, maxW) {
    if (!candles.length) return null;
    const cv = $('#priceCanvas'), view = $('#chartView'), prev = currentView; if (!cv || !view) return null;
    const hidden = !cv.getBoundingClientRect().width, css = view.style.cssText, wasActive = view.classList.contains('active');
    try {
      if (hidden) { view.classList.add('active'); view.style.cssText = css + `;position:fixed!important;left:-10000px!important;top:0!important;width:${Math.max(900, innerWidth)}px!important;height:${Math.max(560, innerHeight - 130)}px!important;visibility:visible!important;pointer-events:none!important`; }
      currentView = 'chartView'; renderCore();
      const cssW = cv.getBoundingClientRect().width; if (!cv.width || !cssW) return null;
      const k = Math.min(1, (maxW || 1280) / cv.width), w = Math.round(cv.width * k), h = Math.round(cv.height * k), dpr = cv.width / cssW, o = document.createElement('canvas'); o.width = w; o.height = h;
      const g2 = o.getContext('2d'), bg = getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#0b0e11'; g2.fillStyle = bg; g2.fillRect(0, 0, w, h); g2.drawImage(cv, 0, 0, w, h); { const gl = $('#gzLayer'); if (gl && gl.width) g2.drawImage(gl, 0, 0, w, h); }
      for (const m of marks || []) { if (!(m.p > 0)) continue; const out = m.p > geo.max ? '▲ ' : m.p < geo.min ? '▼ ' : '', y = (out ? (m.p > geo.max ? geo.plotTop + 14 : geo.plotTop + geo.plotH - 14) : Y(m.p)) * dpr * k; // fuera de la vista: etiqueta en el borde con flecha
        g2.save(); g2.strokeStyle = m.c; g2.lineWidth = Math.max(1.5, 2 * k * dpr / 2); g2.setLineDash(m.dash ? [8, 6] : []); if (!out) { g2.beginPath(); g2.moveTo(0, y); g2.lineTo(w, y); g2.stroke(); } g2.setLineDash([]);
        const tx = `${out}${m.t} ${fmt(m.p)}`, fs = Math.round(Math.max(12, 13 * dpr * k)); g2.font = `700 ${fs}px Inter, system-ui, sans-serif`; const tw = g2.measureText(tx).width + 14; g2.fillStyle = m.c; g2.beginPath(); g2.roundRect ? g2.roundRect(10, y - fs * .85, tw, fs * 1.7, 6) : g2.rect(10, y - fs * .85, tw, fs * 1.7); g2.fill(); g2.fillStyle = '#fff'; g2.textBaseline = 'middle'; g2.fillText(tx, 17, y + 1); g2.restore(); }
      return o;
    } catch { return null; }
    finally { currentView = prev; if (hidden) { view.style.cssText = css; if (!wasActive) view.classList.remove('active'); } }
  },
  get: () => state.tcast || {}, set: patch => { state.tcast = sanTcast({...(state.tcast || {}), ...patch}); save(); },
  discordUrl: () => (state.discord || {}).url || '',
  uid: () => (window.CCTPlans && CCTPlans.user && CCTPlans.user.uid) || '',
  owner: () => !!(window.CCTPlans && CCTPlans.owner),
  toast: m => toast(m)
};
/* ───────── Ganchos para la pestaña IA (solo lectura del gráfico + motor Pine existente; no cambian nada más) ───────── */
/* ───────── Puente del Chat de trading (ai-chat.js): velas de cualquier temporalidad, dibujar planes, alertas, riesgo y calendario ───────── */
window.CCT_aiHost = {
  key: () => state.symbol, tf: () => state.interval, base: k => baseOnly(k || state.symbol).replace(/^1000+/, '').toUpperCase(), pair: k => pairLbl(k || state.symbol), fmt: v => fmt(v), toast: m => toast(m),
  ready: () => candles.length >= 60, live: () => candles.slice(),
  async candles(key, tf, n) { if (key === state.symbol && tf === state.interval && candles.length >= Math.min(n || 300, 300) && !RP.on()) return candles.slice(); return (await fetchKlinesAny(key, tf, undefined, n || 1000)).cs; },
  async history(key, tf, n) { const [b, q] = splitSym(key); if (!/^USD[TC]$/.test(q || '')) return (await fetchKlinesAny(key, tf, undefined, 1000)).cs; return window.CCT_bot.history(b + q, tf, n); }, // la historia larga sale de Binance Spot
  nova: cs => NovaNexus.compute(cs, {smc: false, emaLen: novaP('emaLen'), emaMult: novaP('emaMult')}), // tu nube, con tu periodo
  mtfC: {},
  async mtf(key) { // 1h, 4h y diario con tus ajustes; se guarda 2 min
    const c = this.mtfC[key]; if (c && Date.now() - c.at < 12e4) return c.p;
    const p = Promise.all(['1h', '4h', '1d'].map(async tf => { try { const cs = await this.candles(key, tf, 500); return [tf, CCTAITrade.readTf(cs, this.nova(cs), tf)]; } catch { return [tf, null]; } })).then(a => Object.fromEntries(a));
    this.mtfC[key] = {at: Date.now(), p}; p.then(r => { if (!Object.values(r).some(Boolean)) delete this.mtfC[key]; }); return p;
  },
  async nextEvent() { const r = await fetch((window.CCT_DATA ? CCT_DATA('calendar-data.json') : 'calendar-data.json') + '?_=' + Math.floor(Date.now() / 3e5), {cache: 'no-store'}); if (!r.ok) throw Error('calendario'); const j = await r.json(), now = Date.now(); if (!Array.isArray(j.events) || !j.events.some(e => e.t > now - 2 * 864e5)) throw Error('calendario viejo');
    const e = j.events.filter(x => x.t > now && /high|alto/i.test(x.impact || '') && ['USD', 'ALL'].includes(x.country)).sort((a, b) => a.t - b.t)[0]; return e ? {ms: e.t - now, t: e.t, name: e.title} : null; },
  async lensHist(b) { const L = window.CCTLens; if (!L || !L.ensure) return null; await Promise.race([L.ensure(), new Promise(r => setTimeout(r, 6000))]); const M = L.metrics(), p = M && M.pairs.find(x => x.sym.replace(/^1000+/, '').toUpperCase() === b); return M ? (p ? {n: p.n, wr: p.wr, pnl: p.pnl} : {n: 0, wr: 0, pnl: 0}) : null; },
  liq() { if (!ind.lm || !window.CCTIndicators || !CCTIndicators.liqClusters || !candles.length) return []; const C = CCTIndicators.liqClusters(ind.lm, candles[candles.length - 1].c, 3); return [...C.up, ...C.dn].map(q => ({p: q.p, why: `zona de liquidaciones de ${q.side === 'long' ? 'largos' : 'cortos'}`})); },
  async open(key, tf) { // abre esa moneda y espera sus velas
    if (state.symbol === key && (!tf || state.interval === tf) && candles.length >= 60) return true;
    if (tf && INTERVALS.includes(tf) && state.interval !== tf) { state.interval = tf; save(); renderFrames(); clearTransient(); if (state.symbol === key) loadCandles(); } if (state.symbol !== key) selectSymbol(key);
    for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 200)); if (state.symbol === key && candles.length >= 60) return true; } return false;
  },
  async draw(pl, key, tf, watch) { // plan → caja Long/Short; watch: con la caja inteligente vigilando (también con la app cerrada)
    if (!(await this.open(key, tf))) return null; const n = candles.length, L = candles[n - 1], iv = n > 1 ? L.t - candles[n - 2].t : 36e5;
    const same = getDrawings().find(d => isPos(d) && d.type === (pl.side > 0 ? 'long' : 'short') && Math.abs(d.a.p - pl.e) < Math.abs(pl.e - pl.s) * .02 && Math.abs(d.b.p - pl.t) < Math.abs(pl.e - pl.s) * .02), smOn = watch ? {...smartNew(), be: false, trail: false, s0: pl.s, ...(pl.now ? {phase: 'live', ext: pl.e} : {})} : null;
    snapDraw(); let id;
    if (same) { id = same.id; setDrawings(getDrawings().map(d => d.id === id ? {...d, hide: undefined, ...(smOn ? {sp: pl.s, sm: smOn} : {})} : d)); }
    else { id = newDrawId(); setDrawings([...getDrawings(), {id, type: pl.side > 0 ? 'long' : 'short', a: {t: L.t, p: pl.e}, b: {t: L.t + iv * 24, p: pl.t}, sp: pl.s, ...(pl.lev > 0 ? {lv: Math.min(5, Math.max(1, Math.round(pl.lev)))} : {}), ...(smOn ? {sm: smOn} : {})}]); }
    selectedId = null; stopMotion(); pan = Math.min(pan, -Math.min(30, Math.round(visible * .28))); /* deja lugar a la derecha para que la caja se vea completa */ updateDrawUI(); render(); if (watch) { smartTick(true); if (window.VortexPush) setTimeout(() => VortexPush.sync(true), 300); }
    return {id, push: !!(window.VortexPush && VortexPush.on), off: PR.n.smart === false};
  },
  show: () => { if (!isDesktop()) switchView('chartView'); },
  alert: (key, price, note, last) => window.CCT_pixel.addAlert({symbol: key, price, dir: price >= last ? 'up' : 'down', note, last}),
  risk: pl => openRisk({type: pl.side > 0 ? 'long' : 'short', a: {t: 0, p: pl.e}, b: {t: 1, p: pl.t}, sp: pl.s}, null, true),
  boxes() { const out = []; for (const [dk, arr] of Object.entries(state.drawings || {})) for (const d of arr || []) if (isPos(d)) out.push({b: this.base(dk.split('~')[0]), side: d.type === 'long' ? 1 : -1, e: d.a.p, s: posStop(d), t: d.b.p, at: d.a.t, src: 'caja'}); return out; }
};
window.CCT_ai = {
  capture(maxW) { // captura JPEG del gráfico tal como se ve (velas, indicadores, dibujos, alertas); null si no hay velas
    if (!candles.length) return null;
    const cv = $('#priceCanvas'), view = $('#chartView'), prev = currentView; if (!cv || !view) return null;
    /* En el celular el gráfico vive en otra pestaña (oculto) y el sistema puede borrar su imagen al salir de la app: antes salía en negro.
       Ahora se vuelve a dibujar en ese momento, fuera de la pantalla, con el tamaño del celular, y se captura. */
    const hidden = !cv.getBoundingClientRect().width, css = view.style.cssText, wasActive = view.classList.contains('active');
    try {
      if (hidden) { view.classList.add('active'); view.style.cssText = css + `;position:fixed!important;left:-10000px!important;top:0!important;width:${Math.max(320, innerWidth)}px!important;height:${Math.max(460, innerHeight - 130)}px!important;visibility:visible!important;pointer-events:none!important;z-index:-1`; }
      currentView = 'chartView'; renderCore();
      if (!cv.width || !cv.height || !cv.getBoundingClientRect().width) return null;
      const k = Math.min(1, (maxW || 1100) / cv.width, (maxW || 1100) * 1.1 / cv.height), w = Math.round(cv.width * k), h = Math.round(cv.height * k), o = document.createElement('canvas'); o.width = w; o.height = h;
      const g2 = o.getContext('2d'), bg = getComputedStyle(document.body).getPropertyValue('--bg').trim() || '#0b0e11'; g2.fillStyle = bg; g2.fillRect(0, 0, w, h); g2.drawImage(cv, 0, 0, w, h); { const gl = $('#gzLayer'); if (gl && gl.width) g2.drawImage(gl, 0, 0, w, h); }
      return {url: o.toDataURL('image/jpeg', .82), w, h, symbol: symOf(state.symbol), interval: state.interval, at: Date.now()};
    } catch { return null; }
    finally { currentView = prev; if (hidden) { view.style.cssText = css; if (!wasActive) view.classList.remove('active'); } }
  },
  candles: () => candles.slice(),
  async run(code, name, ms) { if (!candles.length) return {ok: false, error: {msg: 'Abre un gráfico y espera a que carguen las velas.'}}; return pineRunFull(code, {interval: state.interval, symbol: symOf(state.symbol), name: name || 'Indicador IA', timeLimitMs: ms || 12000}); },
  msg: (res, code) => pineMsgHtml(res, code),
  list: () => scripts.filter(x => x.ai).map(x => ({id: x.id, name: x.name, code: x.code, temp: !!x.temp, on: state.pine.some(p => p.sid === x.id && p.on)})),
  tryOnChart(code, name, res, replaceId) { // pone el indicador en el gráfico sin guardarlo (temp); reemplaza la prueba anterior
    if (replaceId) this.remove(replaceId, true);
    if (pineFull()) return null;
    const m = code.match(/indicator\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/), sid = 'ai' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
    scripts.push({id: sid, name: (m ? m[1] : name || 'Indicador IA').slice(0, 80), code, size: new Blob([code]).size, lines: code.split('\n').length, addedAt: Date.now(), temp: true, ai: true});
    if (res && res.ok && candles.length) { res._key = `${state.symbol}|${state.interval}|${candles[0].t}`; pineRes[sid] = res; }
    state.pine.push({sid, on: true, inputs: {}}); save(); renderIndicators(); countIndicators(); pineKey = ''; schedulePine(); scheduleRender(); return sid;
  },
  keep(sid) { const x = scripts.find(y => y.id === sid); if (!x) return false; if (scriptsBytes(scripts.filter(y => !y.temp)) + x.size > SCRIPTS_MAX) { toast('Se pasa del límite de scripts por cuenta'); return false; } x.temp = false; saveScripts(); renderScripts(); toast('Indicador guardado'); return true; },
  remove(sid, quiet) { scripts = scripts.filter(y => y.id !== sid); state.pine = state.pine.filter(q => q.sid !== sid); delete pineRes[sid]; save(); if (!quiet) { saveScripts(); renderScripts(); } else renderIndicators(); countIndicators(); scheduleRender(); },
  update(sid, code, res) { // cambia el código de un indicador ya puesto en el gráfico (se ve en vivo); si estaba guardado, se guarda el cambio
    const x = scripts.find(y => y.id === sid); if (!x) return false; const m = code.match(/indicator\s*\(\s*(?:title\s*=\s*)?["']([^"']+)["']/);
    x.code = code; x.size = new Blob([code]).size; x.lines = code.split('\n').length; if (m) x.name = m[1].slice(0, 80);
    if (res && res.ok && candles.length) { res._key = `${state.symbol}|${state.interval}|${candles[0].t}`; pineRes[sid] = res; } else delete pineRes[sid];
    if (!x.temp) saveScripts(); { const q = state.pine.find(p => p.sid === sid); if (!(q && q.on) && !pineFull()) { if (q) q.on = true; else state.pine.push({sid, on: true, inputs: {}}); } }
    save(); renderIndicators(); countIndicators(); if (!x.temp) renderScripts(); pineKey = ''; schedulePine(); scheduleRender(); return true;
  },
  saveConverted(code, name, res, onChart, replaceId) { // lo usa el convertidor: guarda en «Mis indicadores» (cuenta + imagen) y, si funciona, lo pone en el gráfico
    let sid; const old = replaceId && scripts.find(y => y.id === replaceId && !y.builtin);
    if (old) { old.code = code; old.size = new Blob([code]).size; old.lines = code.split('\n').length; old.temp = false; sid = old.id; delete prevStore[sid]; saveScripts(); renderScripts(); setTimeout(() => genPrev(old), 300); }
    else sid = addScript(code, name, true); if (!sid) return null;
    const x = scripts.find(y => y.id === sid); if (x && name && x.name !== name && !/indicator\s*\(/.test(code)) x.name = name;
    if (onChart) {
      if (res && res.ok && candles.length) { res._key = `${state.symbol}|${state.interval}|${candles[0].t}`; pineRes[sid] = res; }
      const ex = state.pine.find(p => p.sid === sid); if (ex && ex.on) {} else if (!pineFull()) { if (ex) ex.on = true; else state.pine.push({sid, on: true, inputs: {}}); }
      save(); renderIndicators(); countIndicators(); pineKey = ''; schedulePine(); scheduleRender();
    }
    return sid;
  },
  toggle(sid, on) { const p = state.pine.find(q => q.sid === sid); if (on && !(p && p.on) && pineFull()) return false; if (p) p.on = on; else if (on) state.pine.push({sid, on: true, inputs: {}}); save(); renderIndicators(); countIndicators(); pineKey = ''; schedulePine(); scheduleRender(); },
  res: sid => pineRes[sid] || null
};
/* ───────── Puente del editor de código (pine-editor.js) ───────── */
window.CCT_codeHost = {
  ok: ref => /^std:/.test(ref) ? codeOk('std', ref.slice(4)) : codeOk('pine', ref), priv: codePriv, title: codeTitle,
  ready: () => candles.length > 0, example: PINE_EXAMPLE, maxBytes: SCRIPTS_MAX,
  async load(ref) { // {title, code, mine, on, credit}: nunca entrega un Nova Nexus
    if (!this.ok(ref)) return null;
    if (/^std:/.test(ref)) { const k = ref.slice(4), b = baseOf(k), v = Object.fromEntries((STD_SCHEMA[k] || STD_SCHEMA[b] || []).map(q => [q[0], sp(k, q[0])])); if (b === 'cross') { v.a = sp('ema20', 'len'); v.b = sp('ema50', 'len'); } const m = indicatorMeta.find(q => q[0] === b); return {title: isCopy(k) ? stdName(k) : m ? m[1] : b, code: CCTPineStd.code(b, v), mine: false, on: !!state.indicators[k]}; }
    const s = scripts.find(x => x.id === ref); if (s.lazy && !s.code) await ossLoad(s); if (!s.code || isLib(s.code) || codePriv(codeTitle(s.code))) return null;
    const f = s.free ? (window.CCTFree || []).find(q => 'free:' + q.id === ref) : null, o = f && f.oss;
    return {title: nnName(s.name), code: s.code, mine: !s.builtin, temp: !!s.temp, on: state.pine.some(p => p.sid === ref && p.on), credit: o ? [f.name, o.author, o.license, o.url].filter(Boolean).join(' · ') : ''};
  },
  list() { // lo que se puede abrir: en el gráfico y en «Mis indicadores»
    const on = []; for (const k of Object.keys(state.indicators)) if (state.indicators[k] && codeOk('std', k)) { const m = indicatorMeta.find(q => q[0] === baseOf(k)); on.push({ref: 'std:' + k, title: isCopy(k) ? stdName(k) : m ? m[1] : k}); }
    for (const p of state.pine) if (p.on && codeOk('pine', p.sid)) on.push({ref: p.sid, title: pineName(p.sid)});
    return {on, mine: userScripts().filter(x => codeOk('pine', x.id)).map(x => ({ref: x.id, title: nnName(x.name)}))};
  },
  async run(code, name) { if (!candles.length) return null; return pineRunFull(code, {interval: state.interval, symbol: symOf(state.symbol), name: name || 'Editor', timeLimitMs: 12000}); },
  preview(sid, code, res) { // enseña el borrador en el gráfico; code = null: vuelve a lo guardado
    if (code == null) codeDraft.delete(sid); else codeDraft.set(sid, code);
    const p = state.pine.find(q => q.sid === sid), has = p && Object.keys(p.inputs || {}).length; // con ajustes propios se recalcula con ellos
    if (code != null && res && res.ok && !has && candles.length) { res._key = `${state.symbol}|${state.interval}|${candles[0].t}`; pineRes[sid] = res; scheduleRender(); } else if (p && p.on) pineRunOne(p); legStruct = ''; legSig = '';
  },
  shown: sid => state.pine.some(p => p.sid === sid && p.on), exists: sid => scripts.some(x => x.id === sid && !x.builtin),
  place(code, res, from) { // script nuevo, todavía sin guardar, en el gráfico; si sale de otro indicador (from), ocupa su lugar
    if (from) this.hide(from); if (pineFull()) return null;
    const sid = 'ed' + Date.now().toString(36) + Math.random().toString(36).slice(2, 4);
    scripts.push({id: sid, name: (codeTitle(code) || 'Indicador').slice(0, 80), code, size: new Blob([code]).size, lines: code.split('\n').length, addedAt: Date.now(), temp: true});
    if (res && res.ok && candles.length) { res._key = `${state.symbol}|${state.interval}|${candles[0].t}`; pineRes[sid] = res; }
    state.pine.push({sid, on: true, inputs: {}}); save(); renderIndicators(); countIndicators(); pineKey = ''; schedulePine(); scheduleRender(); return sid;
  },
  hide(ref) { if (/^std:/.test(ref)) { const k = ref.slice(4); if (isCopy(k)) removeCopy(k); else state.indicators[k] = false; if (candles.length) calcExtra(); } else { const p = state.pine.find(q => q.sid === ref); if (p) p.on = false; } save(); renderIndicators(); countIndicators(); scheduleRender(); },
  toggle: (sid, on) => window.CCT_ai.toggle(sid, on) !== false,
  save(sid, code) { // sid = null: script nuevo que no está en el gráfico. Devuelve el id o null si no cabe
    const size = new Blob([code]).size; let x = sid && scripts.find(y => y.id === sid && !y.builtin);
    if (scriptsBytes(userScripts().filter(y => y !== x)) + size > SCRIPTS_MAX) { toast('Se pasa del límite de 3 MB de scripts por cuenta: borra alguno que no uses'); return null; }
    if (!x) { x = {id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), addedAt: Date.now()}; scripts.push(x); }
    codeDraft.delete(x.id); delete x.temp; x.code = code; x.size = size; x.lines = code.split('\n').length; x.name = (codeTitle(code) || x.name || 'Script').slice(0, 80);
    save(); saveScripts(); renderScripts(); countIndicators(); if (sheetMode === 'indicators') ibRefresh(); setTimeout(() => genPrev(x), 300); return x.id;
  },
  drop(sid) { window.CCT_ai.remove(sid, true); codeDraft.delete(sid); },
  settings: sid => { pineSetSid = sid; openPineDialog(sid); }, toast: t => toast(t)
};
/* ───────── Instantánea del mercado para el «Brief del día» de la IA (las 25 monedas con más volumen en Binance Spot) ───────── */
window.CCT_getMarketSnapshot = async function (n) {
  try { if (!popAll.length) await loadPopTickers(); } catch {}
  return popAll.slice(0, n || 25).map(t => ({symbol: base(t.symbol), price: +t.lastPrice, chg24h: +t.priceChangePercent, volUsd: +t.quoteVolume}));
};
/* ───────── Contexto para la IA: lo que el usuario ve en el gráfico ───────── */
/* ───────── Puente para NEXUS PIXEL (pixel.js): leer las velas en pantalla, convertir tiempo/precio a píxeles y dibujar en el gráfico ───────── */
window.CCT_pixel = {
  ready: () => !!(geo && candles.length && chartOn()),
  visible() { if (!geo || !candles.length) return []; const a = Math.max(0, Math.floor(geo.start)), b = Math.min(candles.length - 1, Math.ceil(geo.end)); return candles.slice(a, b + 1); },
  offset() { const cv = $('#priceCanvas'), ar = $('#chartArea'); if (!cv || !ar) return {x: 0, y: 0}; const r1 = cv.getBoundingClientRect(), r2 = ar.getBoundingClientRect(); return {x: r1.left - r2.left, y: r1.top - r2.top}; },
  toScreen(pt) { if (!geo) return null; const o = this.offset(), q = px(pt); return {x: q.x + o.x, y: q.y + o.y}; }, // en píxeles de #chartArea
  plot() { if (!geo) return null; const o = this.offset(); return {left: geo.left + o.x, top: geo.plotTop + o.y, w: geo.plotW, h: geo.plotH, right: geo.w - geo.right + o.x}; },
  add(ds) { if (!ds || !ds.length) return 0; snapDraw(); setDrawings([...getDrawings(), ...ds.map(d => ({...d, id: newDrawId(), pix: 1}))]); updateDrawUI(); render(); return ds.length; },
  list: () => getDrawings().map((d, i) => ({id: d.id, type: d.type, label: d.label || d.text || '', col: d.col || '', lw: d.lw || 0, ds: d.ds || '', pix: !!d.pix, grp: d.grp || '', p: [d.a, d.b, d.c].filter(Boolean).map(q => q.p), pts: [d.a, d.b, d.c].filter(Boolean).map(q => ({t: q.t, p: q.p})), order: i, ...(d.type === 'long' || d.type === 'short' ? {stop: Number.isFinite(d.sp) && (d.sp - d.a.p) * (d.b.p - d.a.p) < 0 ? d.sp : d.a.p - (d.b.p - d.a.p) / (dOpt(d, 'rr') || 2)} : {}), ...(d.hide ? {hide: true} : {})})), // dibujos del gráfico actual (para que Pixel los edite)
  patch(ids, f) { const set = new Set(ids); if (!set.size) return 0; snapDraw(); let n = 0; setDrawings(getDrawings().map(d => { if (!set.has(d.id)) return d; n++; const o = {...d}; if (f.col) o.col = f.col; if (f.lw) o.lw = f.lw; if (f.ds !== undefined) { if (f.ds) o.ds = f.ds; else delete o.ds; } if (Number.isFinite(f.price) && d.type === 'horizontal') o.a = {...d.a, p: f.price}; if (f.label !== undefined) o.label = f.label; return o; })); updateDrawUI(); render(); return n; },
  remove(ids) { const set = new Set(ids), a = getDrawings(), keep = a.filter(d => !set.has(d.id)); if (keep.length === a.length) return 0; snapDraw(); setDrawings(keep); selectedId = null; updateDrawUI(); render(); return a.length - keep.length; },
    clearMine() { const a = getDrawings(), keep = a.filter(d => !d.pix); if (keep.length === a.length) return 0; snapDraw(); setDrawings(keep); selectedId = null; updateDrawUI(); render(); return a.length - keep.length; },
  candles: () => candles.slice(-600).map(c => ({t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v})), exchange: () => exName(state.symbol), // Nexus Pixel lee todas las velas cargadas (no solo las de la pantalla)
  symbol: () => symOf(state.symbol), interval: () => state.interval, last: () => candles.length ? candles[candles.length - 1].c : null, fmt: v => fmt(v),
  onChart: () => chartOn(),
  /* Pixel en TODA la app: en qué sección estás, ir a otra, buscar herramientas, abrir monedas y crear alertas */
  view: () => currentView, desktop: () => isDesktop(), side: () => document.body.dataset.side || 'watchView',
  go(v) { if (isDesktop()) { if (v === 'chartView') return; const b = document.querySelector(`.right-rail [data-side="${v}"]`); if (b) b.click(); else setSide(v); } else { const b = document.querySelector(`.bottom-nav [data-view="${v}"]`); if (b) b.click(); else switchView(v); } },
  tools: () => TOOL_GROUPS.flatMap(gr => gr.tools.map(t => ({k: t[0], t: t[1], d: t[2], g: gr.name, gid: gr.id}))),
  pickTool: k => { switchView('chartView'); pickTool(k); },
  openSymbol(sym, itv) { if (itv && INTERVALS.includes(itv)) { state.interval = itv; renderFrames(); } if (wlAdd(sym)) { save(); renderWatch(); } selectSymbol(sym); },
  async price(sym) { let p = curPrice(sym); if (!Number.isFinite(p)) { try { p = +(await getJSON(`${API}/ticker/price?symbol=${sym}`)).price; } catch {} } return Number.isFinite(p) ? p : null; },
  current: () => symOf(state.symbol), symbols: () => state.symbols.slice(),
  addAlert(f) { // misma lógica que el diálogo de crear alerta
    const a = {id: 'al' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), symbol: f.symbol, on: true, created: Date.now(), firedAt: 0, firedPrice: null, price: f.price, dir: f.dir, note: String(f.note || '').slice(0, 140), notify: ['app', 'discord', 'both'].includes(f.notify) ? f.notify : 'app'};
    if (f.cond === 'up' || f.cond === 'down') a.cond = f.cond; if (f.repeat === 'every') a.repeat = 'every'; if (f.exp > Date.now()) a.exp = f.exp;
    if (!sanAlert(a)) return null; if (!alRoom()) return null; state.alerts.unshift(a); alertPrice[f.symbol] = f.last; save(); renderAlerts(); scheduleRender(); try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch {} return a;
  },
  removeAlert(id) { const n = state.alerts.length; state.alerts = state.alerts.filter(a => a.id !== id); if (state.alerts.length !== n) { save(); renderAlerts(); scheduleRender(); return true; } return false; },
  alerts: () => state.alerts.map(a => ({symbol: a.symbol, price: a.price, dir: a.dir, cond: a.cond, on: a.on, kind: a.kind, label: a.label, note: a.note})),
    cfg: () => sanPixel(state.pixel), opts: PIX_OPT, intervals: () => INTERVALS.slice(),
  /* Lo que Pixel puede CAMBIAR en la app cuando se lo pides (pixel-cmd.js entiende la frase; aquí se aplica) */
  setTf(v) { if (!INTERVALS.includes(v)) return false; if (state.interval !== v) { state.interval = v; save(); renderFrames(); clearTransient(); loadCandles(); } return true; },
  symKey(b) { b = String(b || '').toUpperCase(); if (b === 'USDT.D') return state.symbols.find(k => /USDT\.D|USDTD/.test(k)) || null; return state.symbols.find(k => k === b + 'USDT' || k.startsWith(b + 'USDT@')) || (/^[A-Z0-9]{2,12}$/.test(b) ? b + 'USDT' : null); },
  indName: k => stdName(k),
  setInd(k, on, len) {
    if (!indicatorMeta.some(m => m[0] === k)) return 'no';
    if (on && PLUS_IND.includes(k) && !planOk('proInd')) return 'plan'; if (on && !state.indicators[k] && k !== 'derivs' && k !== 'volume' && !indRoom()) return 'plan'; if (on && k === 'liqmap' && !planOk('liq')) return 'plan';
    state.indicators[k] = !!on; if (state.stdHide) delete state.stdHide[k];
    if (on && len && STD_SCHEMA[k] && STD_SCHEMA[k].some(x => x[0] === 'len')) state.stdParams = sanStdParams(Object.assign({}, state.stdParams, {[k]: Object.assign({}, (state.stdParams || {})[k], {len})}));
    save(); renderIndicators(); countIndicators(); if (candles.length) { recalc(); calcNova(); calcExtra(); } if (/^(derivs|oi|funding|lsr|taker)$/.test(k)) dvRefresh(true); scheduleRender(); return 'ok';
  },
  look(key, v) { // colores del gráfico: velas, fondo, cuadrícula y cursor
    const o = Object.assign({}, state.chartStyle || {});
    if (key === 'grid' && typeof v === 'boolean') { o.gridH = v; o.gridV = v; }
    else if (['up', 'down', 'bg', 'grid', 'cross'].includes(key) && /^#[0-9a-f]{6}$/i.test(v)) { o[key] = v; if (key === 'up') { delete o.upBorder; delete o.upWick; } if (key === 'down') { delete o.downBorder; delete o.downWick; } }
    else return false;
    state.chartStyle = sanChartStyle(o); save(); scheduleRender(); try { renderCustom(); } catch {} return true;
  },
  setCtype(v) { if (!CTYPES.some(c => c[0] === v)) return false; state.ctype = v; save(); syncCtypeBtn(); render(); return CTYPES.find(c => c[0] === v)[1]; },
  setCursor: m => { if (!CURSOR_MODES.includes(m)) return false; setCursorMode(m); return true; },
  setTheme(light) { if (!!state.light !== !!light) { state.light = !!light; save(); theme(); try { renderCustom(); } catch {} } return true; },
  setAppStyle: v => { if (window.VXTheme) { VXTheme.set(v); try { renderCustom(); } catch {} return true; } return false; },
  fit: () => { try { resetChart(); return true; } catch { return false; } },
  undo: () => { const b = $('#undoDraw'); if (b) { b.click(); return true; } return false; },
  setCfg(c) { state.pixel = sanPixel(Object.assign({}, c, {at: Date.now()})); save(); try { window.dispatchEvent(new CustomEvent('cct-pixel-cfg', {detail: state.pixel})); } catch {} return state.pixel; }
};
/* Lo que Nexus Pixel (y la IA) ven además de las velas: derivados (funding, interés abierto, long/short), zonas de liquidación
   y tus cajas inteligentes. Texto corto; vacío si no hay datos. */
window.CCT_marketExtra = function () {
  const L = [];
  try { const fs = dvSym(), S = fs && window.CCTDerivs && CCTDerivs.summary(fs); if (S) { const p = (v, d = 3) => Number.isFinite(v) ? (v >= 0 ? '+' : '') + v.toFixed(d) + '%' : '—';
    L.push(`DERIVADOS (Binance Futures, ${fs}): funding ${p(S.fund, 4)} cada 8 h · interés abierto ${dvBig(S.oiUsd)} (${p(S.oiChg, 2)} en 24 h)${Number.isFinite(S.ls) ? ` · ratio long/short de cuentas ${S.ls.toFixed(2)} (${S.longPct.toFixed(0)}% en largo)` : ''}${Number.isFinite(S.basis) ? ` · prima mark/índice ${p(S.basis, 3)}` : ''}`);
    const r = CCTDerivs.reading(S, dvPriceChg24()); if (r) L.push('LECTURA DE DERIVADOS: ' + r); } } catch {}
  try { if (ind.lm && window.CCTIndicators && CCTIndicators.liqClusters && candles.length) { const px = candles[candles.length - 1].c, C = CCTIndicators.liqClusters(ind.lm, px, 3), f = q => `${fmt(q.p)} (${((q.p / px - 1) * 100).toFixed(2)}%, ${q.side === 'long' ? 'largos' : 'cortos'})`;
    L.push(`ZONAS DE LIQUIDACIÓN (imanes del mapa de calor): arriba ${C.up.map(f).join(', ') || '—'}; abajo ${C.dn.map(f).join(', ') || '—'}`);
    const s1 = window.CCTLiqLive && CCTLiqLive.sum(ind.lm.fs, 36e5); if (s1 && (s1.l || s1.s)) L.push(`LIQUIDADO DE VERDAD en la última hora: largos $${liqShort(s1.l)} · cortos $${liqShort(s1.s)}`); } } catch {}
  try { const bx = getDrawings().filter(d => isPos(d) && d.sm && d.sm.on); for (const d of bx.slice(0, 3)) { const m = d.sm; L.push(`CAJA INTELIGENTE ${d.type.toUpperCase()}: entrada ${fmt(d.a.p)}, stop ${fmt(posStop(d))}, objetivo ${fmt(d.b.p)} · ${m.phase === 'wait' ? 'esperando la entrada' : m.phase === 'live' ? 'activa' : 'terminada (' + (m.res || '') + ')'}`); } } catch {}
  return L.join('\n');
};
window.CCT_getAIContext = function () {
  const n = candles.length; if (n < 30) return null;
  const lastV = a => { if (!a) return null; for (let i = a.length - 1; i >= 0; i--) if (a[i] != null && Number.isFinite(a[i])) return a[i]; return null; };
  const active = Object.keys(state.indicators).filter(k => state.indicators[k] && !(state.stdHide && state.stdHide[k]) && !(PLUS_IND.includes(k) && !planOk('proInd'))), values = {}; // solo lo que se VE en el gráfico (lo oculto con el ojito no cuenta)
  const RN = x => x == null || !Number.isFinite(+x) ? null : +(+x).toPrecision(Math.abs(+x) >= 1000 ? 6 : 4); // números cortos para la IA (sin 73.43352000000003)
  if (ind.vwap) values.vwap = lastV(ind.vwap);
  if (ind.stDir) { const d = lastV(ind.stDir); if (d != null) values.supertrend = -d; } // en Supertrend, -1 = alcista
  if (ind.trail && ind.trail.trend) { const t = ind.trail.trend[n - 1]; if (t) values.trailTrend = t; }
  if (ind.stoch) values.stochK = lastV(ind.stoch.k);
  if (ind.obv) values.obvSlope = ind.obv[n - 1] - ind.obv[Math.max(0, n - 21)];
  const zones = {sup: [], res: []};
  if (ind.sr && ind.sr.boxes) for (const b of ind.sr.boxes) { if (b.deleted) continue; (b.kind === 'sup' ? zones.sup : zones.res).push({top: Math.max(b.top, b.bot), bot: Math.min(b.top, b.bot)}); }
  zones.sup = zones.sup.slice(-3); zones.res = zones.res.slice(-3);
  const vp = ind.vp ? {poc: ind.vp.pocPrice, lo: ind.vp.lo, hi: ind.vp.hi} : null;
  const pine = activePine().filter(p => !p.hide).map(p => { const r = pineRes[p.sid], sc = scripts.find(x => x.id === p.sid); if (!r || !r.ok) return null;
    const plots = (r.plots || []).slice(0, 8).map(pl => ({title: String(pl.title || '').slice(0, 30), value: RN(lastV(pl.values))}));
    const table = []; for (const t of (r.tables || []).slice(0, 3)) { const rows = {}; for (const c of t.cells || []) { if (c.text == null || String(c.text).trim() === '') continue; (rows[c.r] = rows[c.r] || []).push(String(c.text).replace(/\s+/g, ' ').trim().slice(0, 40)); } Object.keys(rows).sort((a, b) => a - b).slice(0, 14).forEach(k => table.push(rows[k].join(': '))); }
    return {name: String((sc && sc.name) || (r.meta && r.meta.title) || 'Script').slice(0, 40), plots, table};
  }).filter(Boolean).slice(0, 6);
  let nova = null; // lectura de Nova Nexus (nube EMA, oscilador, flujo, ADX, señal IA, SMC) calculada siempre, aunque los módulos no estén encendidos
  try {
    if (window.NovaNexus && n >= 60 && activePine().some(p => !p.hide && /^cat:nova-(nexus|sig)$/.test(p.sid))) { // solo si tienes Nova Nexus visible en el gráfico
      const NP = novaP, r = NovaNexus.compute(candles, {smc: true, emaLen: NP('emaLen'), emaMult: NP('emaMult'), minScore: NP('minScore'), cooldown: NP('cooldown'), cdBoth: NP('cdBoth'), slMult: NP('slMult'), tp1Mult: NP('tp1'), tp2Mult: NP('tp2'), tp3Mult: NP('tp3'), tpBars: NP('tpBars'), smcOpts: {mslen: NP('smcLen'), window: NP('smcWindow'), swingLimit: NP('smcSwing'), sweep: NP('smcSweep'), oblast: NP('obLast'), obmiti: NP('obMiti')}}), i = n - 1, sg = r.last;
      nova = {base: RN(lastV(r.emaBase)), top: RN(lastV(r.emaTop)), bot: RN(lastV(r.emaBot)), osc: RN(lastV(r.osc)), sig: null, flux: RN(lastV(r.flux)), adx: RN(lastV(r.adx)), ema200: RN(lastV(r.ema200)), smcTrend: r.smc ? r.smc.trend : 0,
        last: sg ? {side: sg.side, score: sg.score, div: !!sg.div, ago: i - sg.i, price: sg.price, sl: sg.sl, tp1: sg.tp1, tp2: sg.tp2, tp3: sg.tp3} : null};
      if (r.osc && n >= 4) { const a = r.osc.slice(-3).filter(Number.isFinite); if (a.length === 3) nova.sig = a[0] / 3 + a[1] / 3 + a[2] / 3; } // media de 3 del oscilador = línea de señal
    }
  } catch (e) { nova = null; }
  /* Lecturas de TODOS los indicadores activos (EMA, SMA, Bollinger, RSI, MACD, Estocástico, ADX, Ichimoku…): la IA las usa para comentar
     cada uno con su valor, pendiente, posición del precio y último cruce (antes solo recibía unos cuantos y no veía la EMA, por ejemplo). */
  const lecturas = {}; let visible = null, dibujos = [];
  try {
    const px = candles[n - 1].c, R = RN;
    const at = (a, k) => { const i = a.length - 1 - k; return i >= 0 ? a[i] : null; };
    const lastCross = (a, b, look = 60) => { for (let i = a.length - 1, m = Math.max(1, a.length - look); i >= m; i--) { const x0 = a[i - 1], y0 = typeof b === 'function' ? b(i - 1) : b[i - 1], x1 = a[i], y1 = typeof b === 'function' ? b(i) : b[i]; if ([x0, y0, x1, y1].every(Number.isFinite) && Math.sign(x0 - y0) !== Math.sign(x1 - y1)) return {hace_velas: a.length - 1 - i, tipo: x1 > y1 ? 'cruzó hacia ARRIBA' : 'cruzó hacia ABAJO'}; } return null; };
    const serie = a => { if (!Array.isArray(a) || !a.length || !a.some(Number.isFinite)) return null; const v = at(a, 0); if (!Number.isFinite(v)) return null; const v5 = at(a, 5), vis = a.slice(-120).filter(Number.isFinite);
      const o = {ultimo: R(v), hace_1: R(at(a, 1)), hace_5: R(v5), hace_20: R(at(a, 20)), pendiente: Number.isFinite(v5) ? (v > v5 * 1.0005 ? 'sube' : v < v5 * .9995 ? 'baja' : 'plana') : null, max_120: R(Math.max(...vis)), min_120: R(Math.min(...vis))};
      if (v > 0 && px / v > .5 && px / v < 2) { o.precio_vs_linea = (px >= v ? 'precio ARRIBA ' : 'precio ABAJO ') + Math.abs((px / v - 1) * 100).toFixed(2) + '%'; const cr = lastCross(candles.map(k => k.c), a); if (cr) o.ultimo_cruce_del_precio = cr; }
      return o; };
    const objeto = ob => { const out = {}, arrs = Object.entries(ob).filter(([, v]) => Array.isArray(v) && v.some(Number.isFinite)); for (const [k, v] of arrs.slice(0, 6)) { const sr = serie(v); if (sr) out[k] = sr; } if (arrs.length >= 2) { const cr = lastCross(arrs[0][1], arrs[1][1]); if (cr) out['cruce_' + arrs[0][0] + '_vs_' + arrs[1][0]] = cr; } return Object.keys(out).length ? out : null; };
    const SRC = {ema20: ind.ema20, ema50: ind.ema50, sma200: ind.sma200, wma20: ind.wma20, bollinger: ind.bbU ? {superior: ind.bbU, media: ind.bbU.map((u, i) => u == null || ind.bbL[i] == null ? null : (u + ind.bbL[i]) / 2), inferior: ind.bbL} : null, vwap: ind.vwap, supertrend: ind.stDir ? {linea: ind.stDir.map((d, i) => d < 0 ? ind.stUp && ind.stUp[i] : ind.stDn && ind.stDn[i])} : null, rsi: ind.rsi,
      macd: ind.macd, stoch: ind.stoch, atr: ind.atr, obv: ind.obv, adx: ind.adx, cci: ind.cci, willr: ind.willr, mfi: ind.mfi, roc: ind.roc, stochrsi: ind.stochrsi, ao: ind.ao, cmf: ind.cmf, donchian: ind.donchian, keltner: ind.keltner, ichimoku: ind.ichimoku, psar: ind.psar};
    for (const k of active) {
      const v = SRC[k]; let r = null; if (!v) continue;
      r = Array.isArray(v) ? (typeof v[0] === 'object' && v[0] && !Array.isArray(v[0]) ? null : serie(v)) : typeof v === 'object' ? objeto(v) : null;
      if (k === 'rsi' && r) r.zona = r.ultimo >= 70 ? 'SOBRECOMPRA (≥70)' : r.ultimo <= 30 ? 'SOBREVENTA (≤30)' : 'neutral (30-70)';
      if (k === 'bollinger' && r && r.superior && r.inferior) { const u = r.superior.ultimo, l = r.inferior.ultimo; r.posicion_precio_en_bandas_pct = R((px - l) / ((u - l) || 1) * 100); r.ancho_pct = R((u - l) / px * 100); }
      if (k === 'supertrend' && ind.stDir) r = Object.assign(r || {}, {tendencia: ind.stDir[n - 1] < 0 ? 'ALCISTA' : 'BAJISTA'});
      if (r) lecturas[(typeof stdName === 'function' ? stdName(k) : k) + (state.stdHide && state.stdHide[k] ? ' (oculto)' : '')] = r;
    }
    if (active.includes('ema20') && active.includes('ema50') && ind.ema20 && ind.ema50) { const cr = lastCross(ind.ema20, ind.ema50, 200); lecturas['Cruce ' + stdName('ema20') + ' / ' + stdName('ema50')] = {rapida_sobre_lenta: ind.ema20[n - 1] > ind.ema50[n - 1], ultimo_cruce: cr}; }
    if (active.includes('volume')) { const vs = candles.slice(-21, -1).map(k => k.v), avg = vs.reduce((a, b) => a + b, 0) / (vs.length || 1); lecturas['Volumen'] = {ultima_vela: R(candles[n - 1].v), promedio_20: R(avg), relacion: R(candles[n - 1].v / (avg || 1))}; }
    if (geo) { const a = Math.max(0, Math.floor(geo.start)), b = Math.min(n - 1, Math.ceil(geo.end)), cs = candles.slice(a, b + 1); if (cs.length) visible = {velas_en_pantalla: cs.length, desde: new Date(cs[0].t).toISOString(), maximo: R(Math.max(...cs.map(k => k.h))), minimo: R(Math.min(...cs.map(k => k.l))), cambio_pct: R((cs[cs.length - 1].c / cs[0].o - 1) * 100)}; }
    dibujos = getDrawings().filter(d => !d.hide).slice(-20).map(d => ({tipo: d.type, etiqueta: d.label || d.text || undefined, precios: [d.a, d.b, d.c].filter(Boolean).map(q => R(q.p)), de_nexus_pixel: d.pix ? true : undefined}));
  } catch (e) {}
  const tk = tickers[state.symbol];
  return {lecturas, visible, dibujos, nova, symbol: symOf(state.symbol), exchange: exName(state.symbol), interval: state.interval, candles: candles.slice(-400).map(c => ({t: c.t, o: c.o, h: c.h, l: c.l, c: c.c, v: c.v})), change24h: tk ? Number(tk.priceChangePercent) : null, active, values, zones, vp, pine};
};
/* ───────── Divisiones: de 1 a 5 gráficos ─────────
   Cada gráfico extra es la misma app dentro de un iframe (con su propio activo, temporalidad e indicadores). 3, 4 y 5 gráficos solo en pantallas anchas. */
const LR = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1.6"/>`;
const LAYOUTS = [
  ['1', 'Un gráfico', LR(4, 5, 16, 14)],
  ['2v', 'Dos · lado a lado', LR(3.5, 5, 7.5, 14) + LR(13, 5, 7.5, 14)],
  ['2h', 'Dos · arriba y abajo', LR(4, 3.5, 16, 7.5) + LR(4, 13, 16, 7.5)],
  ['3', 'Tres · uno grande y dos', LR(3.5, 4.5, 9, 15) + LR(14.5, 4.5, 6, 6.8) + LR(14.5, 12.7, 6, 6.8)],
  ['4', 'Cuatro · cuadrícula', LR(3.5, 3.5, 8, 8) + LR(12.5, 3.5, 8, 8) + LR(3.5, 12.5, 8, 8) + LR(12.5, 12.5, 8, 8)],
  ['5', 'Cinco · dos arriba y tres abajo', LR(3, 3.5, 8.6, 8) + LR(12.4, 3.5, 8.6, 8) + LR(3, 12.5, 5.4, 8) + LR(9.3, 12.5, 5.4, 8) + LR(15.6, 12.5, 5.4, 8)]
];
/* 6 a 10 gráficos: cuadrícula de 2 filas; con 7 y 9 el principal ocupa las dos filas */
const BIG_GRID = {'6': [3, false], '7': [4, true], '8': [4, false], '9': [5, true], '10': [5, false]};
function bigAreas(n) { const [cols, big] = BIG_GRID[n], names = ['chart'].concat(Array.from({length: +n - 1}, (_, i) => i ? 'pane' + (i + 2) : 'pane')), r1 = names.slice(0, cols), r2 = big ? ['chart'].concat(names.slice(cols, cols * 2 - 1)) : names.slice(cols, cols * 2); return [r1, r2, cols]; }
for (const n of Object.keys(BIG_GRID)) { const [r1, r2, cols] = bigAreas(n), w = 17 / cols - .8; let ic = ''; r1.forEach((a, i) => { ic += LR(3.5 + i * (w + .8), 3.5, w, a === 'chart' && BIG_GRID[n][1] ? 16.2 : 7.6); }); r2.forEach((a, i) => { if (a !== 'chart') ic += LR(3.5 + i * (w + .8), 12.1, w, 7.6); }); LAYOUTS.push([n, `${({'6': 'Seis', '7': 'Siete', '8': 'Ocho', '9': 'Nueve', '10': 'Diez'})[n]} gráficos`, ic]); }
function bigLayoutCss() { // reglas de la cuadrícula para 6–10 gráficos (se generan una vez)
  if ($('#layBigCss')) return; let css = '@media(min-width:1024px){';
  for (const n of Object.keys(BIG_GRID)) { const [r1, r2, cols] = bigAreas(n), q = r => '"' + ['watch'].concat(r).join(' ') + ' side"', qe = r => '"' + ['watch'].concat(r).join(' ') + '"';
    css += `body.split-${n} .pane-fr,body.split-${n} #pane2{display:block;border-left:1px solid var(--line);border-top:1px solid var(--line)}body.split-${n} #chartView{min-height:0}`
      + `body.split-${n} main{grid-template-columns:var(--wl-w) repeat(${cols},minmax(0,1fr)) var(--side-w);grid-template-rows:minmax(0,1fr) minmax(0,1fr);grid-template-areas:${q(r1)} ${q(r2)}}`
      + `body.split-${n}.expanded main{grid-template-columns:var(--wl-w) repeat(${cols},minmax(0,1fr));grid-template-areas:${qe(r1)} ${qe(r2)}}`; }
  css += '}' + Array.from({length: 5}, (_, i) => `#pane${i + 6}{grid-area:pane${i + 6}}`).join('');
  const st = document.createElement('style'); st.id = 'layBigCss'; st.textContent = css; document.head.appendChild(st);
}
const LAY_PANES = {'1': 0, '2v': 1, '2h': 1, '3': 2, '4': 3, '5': 4, '6': 5, '7': 6, '8': 7, '9': 8, '10': 9}, LAY_ICON = id => SV((LAYOUTS.find(l => l[0] === id) || LAYOUTS[0])[2], 16);
const effLayout = () => state.layout !== '1' && DEV !== 'pc' && innerWidth < 1024 ? '2h' : state.layout; // en pantalla angosta solo caben uno arriba y otro abajo
function paneSrc(n, want) {
  const order = ['ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'BTCUSDT', 'DOGEUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'SUIUSDT'];
  const sym = want || order.filter(x => x !== state.symbol)[n - 2] || 'BTCUSDT';
  return `index.html?pane=${n}&sym=${encodeURIComponent(sym)}&light=${state.light ? 1 : 0}`;
}
function applyLayout() {
  if (PANE) return;
  const eff = effLayout(), need = LAY_PANES[eff] || 0;
  document.body.dataset.lay = eff;
  document.body.classList.toggle('split', eff !== '1'); document.body.classList.toggle('split-v', eff === '2v'); document.body.classList.toggle('split-h', eff === '2h');
  bigLayoutCss();
  for (const k of ['3', '4', '5', '6', '7', '8', '9', '10']) document.body.classList.toggle('split-' + k, eff === k);
  for (let n = 2; n <= 10; n++) {
    let fr = $('#pane' + n);
    if (n - 1 > need) { if (fr) fr.remove(); continue; }
    if (!fr) { const su = paneSetupFor(n); fr = document.createElement('iframe'); fr.id = 'pane' + n; fr.className = 'pane-fr'; fr.title = 'Gráfico ' + n; fr.src = paneSrc(n, su && su.sym); fr.allow = 'fullscreen'; if (su) fr.addEventListener('load', () => setTimeout(() => paneSend(n, su), 400), {once: true}); $('main').appendChild(fr); }
  }
  const b = $('#layoutBtn'); if (b) b.innerHTML = LAY_ICON(state.layout) + ' Diseño';
  requestAnimationFrame(() => { render(); window.dispatchEvent(new Event('resize')); });
}
/* ───────── Asistente al elegir varios gráficos: 1) la moneda de cada gráfico 2) su plantilla ─────────
   Los gráficos nuevos abren con los indicadores del principal; luego eliges por gráfico: como el principal, una de tus plantillas o desde cero. */
const paneSetups = {};
const paneSetupFor = n => { const su = paneSetups[n]; delete paneSetups[n]; return su; };
function paneSend(n, su) { const fr = $('#pane' + n); if (!fr || !fr.contentWindow) return; try { fr.contentWindow.postMessage({cct: 'paneSetup', sym: su.sym || '', snap: su.snap || null}, location.origin); } catch {} }
const paneSymOf = n => { try { return (JSON.parse(localStorage.getItem('cct_pane' + n + '_v1') || '{}') || {}).symbol || ''; } catch { return ''; } };
const blankSnap = () => { const sn = tabSnap(); sn.indicators = Object.fromEntries(Object.keys(sn.indicators || {}).map(k => [k, false])); sn.stdHide = {}; sn.candleZ = {}; sn.pine = []; return sn; };
function paneWizard(ly) {
  const N = (LAY_PANES[ly] || 0) + 1, had = new Set(); for (let n = 2; n <= 10; n++) if ($('#pane' + n)) had.add(n);
  const order = ['ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT', 'BTCUSDT', 'DOGEUSDT', 'ADAUSDT', 'LINKUSDT', 'AVAXUSDT', 'SUIUSDT'].filter(x => x !== state.symbol);
  const pool = [...new Set([...state.symbols, ...(state.wlists || []).flatMap(l => l.symbols || []), ...order, state.symbol])];
  const pick = {}; let k2 = 0; for (let n = 2; n <= N; n++) pick[n] = (had.has(n) && paneSymOf(n)) || order[k2++] || 'BTCUSDT';
  const back = document.createElement('div'); back.className = 'pw-back'; document.body.appendChild(back);
  const close = () => uxOut(back, 160), name = k => esc(pairLbl(k)) + (srcOf(k) !== 'binance' ? ` · ${esc(exName(k))}` : '');
  const opts = cur => [...new Set([cur, ...pool])].map(k => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${name(k)}</option>`).join('') + '<option value="__other">Otra moneda…</option>';
  const step1 = () => {
    back.innerHTML = `<div class="pw-dlg" role="dialog" aria-label="Varios gráficos"><div class="pw-head"><span class="pw-lay">${LAY_ICON(ly)}</span><div><b>${N} gráficos</b><small>Paso 1 de 2 · Elige la moneda de cada gráfico</small></div><button type="button" class="pw-x" aria-label="Cerrar">✕</button></div>
      <div class="pw-body"><div class="pw-row main"><span class="pw-n">1</span><div class="pw-l"><b>${name(state.symbol)}</b><small>Gráfico principal · ${esc(state.interval)}</small></div></div>
      ${Array.from({length: N - 1}, (_, i) => { const n = i + 2; return `<div class="pw-row"><span class="pw-n">${n}</span><div class="pw-l"><select class="pw-sel" data-pn="${n}">${opts(pick[n])}</select><input class="pw-other" data-po="${n}" placeholder="Escribe el par (ej. PEPEUSDT)" hidden></div>${had.has(n) ? '<em class="pw-tag">ya abierto</em>' : '<em class="pw-tag new">nuevo</em>'}</div>`; }).join('')}</div>
      <div class="pw-foot"><button type="button" class="pw-btn" data-pw="cancel">Cancelar</button><button type="button" class="pw-btn pri" data-pw="next">Abrir gráficos</button></div></div>`;
  };
  const step2 = () => {
    const ds = designsList(), sel = n => `<select class="pw-sel" data-pt="${n}"><option value="keep">${had.has(n) ? 'Dejar como está' : 'Como el gráfico principal'}</option>${had.has(n) ? '<option value="main">Como el gráfico principal</option>' : ''}${ds.map(d => `<option value="d:${esc(d.id)}">Plantilla: ${esc(d.name)}</option>`).join('')}<option value="blank">Gráfico desde cero</option></select>`;
    back.innerHTML = `<div class="pw-dlg" role="dialog" aria-label="Plantillas de los gráficos"><div class="pw-head"><span class="pw-lay">${LAY_ICON(ly)}</span><div><b>Plantilla de cada gráfico</b><small>Paso 2 de 2 · Se aplica al momento; puedes cambiarla después en Plantillas</small></div><button type="button" class="pw-x" aria-label="Cerrar">✕</button></div>
      <div class="pw-body"><div class="pw-all"><span>Para todos:</span><select class="pw-sel" data-pt="all"><option value="">—</option><option value="main">Como el gráfico principal</option>${ds.map(d => `<option value="d:${esc(d.id)}">Plantilla: ${esc(d.name)}</option>`).join('')}<option value="blank">Gráfico desde cero</option></select></div>
      ${Array.from({length: N - 1}, (_, i) => { const n = i + 2; return `<div class="pw-row"><span class="pw-n">${n}</span><div class="pw-l"><b>${name(pick[n])}</b>${sel(n)}</div></div>`; }).join('')}</div>
      <div class="pw-foot"><button type="button" class="pw-btn pri" data-pw="done">Listo</button></div></div>`;
  };
  const snapOf = v => v === 'main' ? tabSnap() : v === 'blank' ? blankSnap() : v.startsWith('d:') ? ((designsList().find(d => d.id === v.slice(2)) || {}).snap || null) : null;
  step1();
  back.addEventListener('change', e => {
    const s1 = e.target.closest('[data-pn]'); if (s1) { const n = +s1.dataset.pn, o = back.querySelector(`[data-po="${n}"]`); if (s1.value === '__other') { o.hidden = false; o.focus(); } else { o.hidden = true; pick[n] = s1.value; } return; }
    const s2 = e.target.closest('[data-pt]'); if (!s2) return;
    if (s2.dataset.pt === 'all') { if (!s2.value) return; back.querySelectorAll('[data-pt]:not([data-pt="all"])').forEach(x => { x.value = [...x.options].some(o => o.value === s2.value) ? s2.value : 'keep'; x.dispatchEvent(new Event('change', {bubbles: true})); }); return; }
    const n = +s2.dataset.pt, v = s2.value, sn = v === 'keep' ? (had.has(n) ? null : tabSnap()) : snapOf(v); if (sn) paneSend(n, {snap: sn});
  });
  back.addEventListener('click', e => {
    if (e.target === back || e.target.closest('.pw-x,[data-pw="cancel"],[data-pw="done"]')) { close(); return; }
    if (e.target.closest('[data-pw="next"]')) {
      for (let n = 2; n <= N; n++) { const o = back.querySelector(`[data-po="${n}"]`); if (o && !o.hidden) { const v = o.value.trim().toUpperCase().replace(/[^A-Z0-9_.:@/-]/g, '').replace('/', ''); if (!v) { o.focus(); return; } pick[n] = /USDT|USDC|USD|BTC|ETH$/.test(v) ? v : v + 'USDT'; } }
      const main = tabSnap();
      for (let n = 2; n <= N; n++) { if (had.has(n)) { if (pick[n] !== paneSymOf(n)) paneSend(n, {sym: pick[n]}); } else paneSetups[n] = {sym: pick[n], snap: main}; }
      state.layout = layoutNow = ly; try { localStorage.setItem(LAY_KEY, state.layout); } catch {} save(); applyLayout(); step2();
    }
  });
}
function pushPaneTheme() { document.querySelectorAll('.pane-fr').forEach(fr => { if (fr.contentWindow) { try { fr.contentWindow.postMessage({cct: 'light', light: !!state.light}, location.origin); } catch {} } }); }
if (PANE) {
  window.addEventListener('message', e => { if (e.origin !== location.origin || !e.data || e.data.cct !== 'light') return; state.light = !!e.data.light; theme(); });
  switchView('chartView');
} else {
  if (uid && !isDesktop()) switchView('chartView'); // con la sesión iniciada, la app siempre abre en el gráfico (sin sesión sale la ventana para iniciar sesión)
  $('#layoutBtn').onclick = e => {
    e.stopPropagation(); const old = $('#layoutMenu'); if (old) { old.remove(); return; }
    const m = document.createElement('div'); m.id = 'layoutMenu'; m.className = 'pop-menu';
    m.innerHTML = LAYOUTS.filter(l => !(l[0] === '2v' && vxW() < 700) && !(['3', '4', '5', '6', '7', '8', '9', '10'].includes(l[0]) && vxW() < 1024)).map(l => `<button data-ly="${l[0]}" class="${state.layout === l[0] ? 'on' : ''}"><span>${LAY_ICON(l[0])}</span>${l[1]}</button>`).join('');
    const r = e.currentTarget.getBoundingClientRect(); document.body.appendChild(m);
    m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.left)) + 'px'; m.style.top = Math.min(innerHeight - m.offsetHeight - 8, r.bottom + 6) + 'px';
    m.onclick = ev => { const k = ev.target.closest('[data-ly]'); if (!k) return; m.remove(); const ly = k.dataset.ly; if (ly === '1') { state.layout = layoutNow = ly; try { localStorage.setItem(LAY_KEY, state.layout); } catch {} save(); applyLayout(); return; } paneWizard(ly); };
    setTimeout(() => document.addEventListener('click', function f() { m.remove(); document.removeEventListener('click', f); }), 0);
  };
  window.addEventListener('resize', () => { if (document.body.dataset.lay !== effLayout()) applyLayout(); });
  layoutNow = state.layout; applyLayout();
}
setInterval(fetchTicker, 30000);
setInterval(() => { if (!document.hidden && !PANE) refreshPop(); }, 120000);
setInterval(() => checkAlertsPoll(), 10000); // sigue revisando con la app minimizada (el navegador lo hace más lento, pero a tiempo)
setInterval(movePoll, 15000); setTimeout(movePoll, 3000);
setInterval(() => { if (chartOn() && !wsOpen && candles.length && !document.hidden) loadCandles(true); }, 20000);
})();
