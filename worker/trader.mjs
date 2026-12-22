// VORTEX · ejecutor de bots en BingX (Cloudflare Worker «vortex-trader»). Lo publica .github/workflows/deploy-trader-worker.yml.
// Es el único lugar donde se guardan llaves con permiso de operar, y por eso tiene sus propios límites, sin fiarse de quien lo llama:
//  · Solo la cuenta del creador (OWNER_UID) puede configurarlo. La app entra con su sesión de Google; el Motor firma cada petición (HMAC, 60 s de vigencia).
//  · Las llaves se rechazan si tienen permiso de RETIRO. Se guardan selladas (AES-256-GCM) y nunca se devuelven ni se escriben en registros.
//  · Toda entrada lleva stop loss. Si BingX no confirma el stop, la posición se cierra en ese momento.
//  · Topes propios: 5x, 2.5 % de riesgo por operación, capital por bot, 40 entradas al día y pérdida máxima (al llegar se apaga solo).
//  · Nunca toca posiciones que no abrió él: si ya hay una en esa moneda, no entra.
//  · Botón de apagado: apaga y cierra lo que abrieron los bots, sin pasar por el Motor.
// Un solo Durable Object por cuenta ordena todo en fila: dos órdenes nunca se cruzan.
import {verifyIdToken} from './fbauth.mjs';
const enc = new TextEncoder(), dec = new TextDecoder(), HOST = {real: 'https://open-api.bingx.com', demo: 'https://open-api-vst.bingx.com'}, CUR = {real: 'USDT', demo: 'VST'};
const MAX_LEV = 5, MAX_RISK = 2.5, MAX_DAY = 40, DAY = 864e5, fin = Number.isFinite;
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''), b64 = u => btoa(String.fromCharCode(...new Uint8Array(u))), unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
export async function hmac(key, text) { const k = await crypto.subtle.importKey('raw', enc.encode(key), {name: 'HMAC', hash: 'SHA-256'}, false, ['sign']); return hex(await crypto.subtle.sign('HMAC', k, enc.encode(text))); }
const same = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
/* Firma de BingX: parámetros en orden alfabético SIN codificar; en la dirección van codificados */
export async function signed(secret, params, now) { const p = Object.assign({}, params, {timestamp: now, recvWindow: 8000}), ks = Object.keys(p).filter(k => p[k] != null).sort(), raw = ks.map(k => k + '=' + p[k]).join('&'); return ks.map(k => k + '=' + encodeURIComponent(p[k])).join('&') + '&signature=' + await hmac(secret, raw); }
export const parseBig = t => JSON.parse(t.replace(/"(orderId|positionId|orderID|positionID)"\s*:\s*(\d{15,})/g, '"$1":"$2"')); // los números de orden no caben en un número de JavaScript
const dash = s => String(s).replace(/USDT$/, '-USDT'), okSym = s => /^[A-Z0-9]{2,20}USDT$/.test(s);
class XErr extends Error { constructor(m, code) { super(m); this.code = code; } }

export class Trader {
  constructor(state, env) { this.st = state; this.s = state.storage; this.env = env; this.tail = Promise.resolve(); this.net = env.FETCH || ((u, o) => fetch(u, o)); this.now = env.NOW || (() => Date.now()); this.wait = env.WAIT || (ms => new Promise(r => setTimeout(r, ms))); }
  async fetch(req) { const p = new URL(req.url).pathname; let r; try { const b = await req.json(); r = {ok: true, ...(p === '/exec' ? await this.exec(b) : await this.app(b))}; } catch (e) { r = {ok: false, error: e instanceof XErr ? e.message : 'Falla interna del ejecutor', code: e.code}; } return new Response(JSON.stringify(r), {headers: {'content-type': 'application/json'}}); }
  lock(fn) { const p = this.tail.then(fn, fn); this.tail = p.then(() => {}, () => {}); return p; }
  async load() { return (await this.s.get('d')) || {bots: {}, own: {}, done: [], day: {k: 0, n: 0}, log: [], lev: {}}; }
  async put(d) { d.done = d.done.slice(-400); d.log = d.log.slice(-120); await this.s.put('d', d); if (Object.keys(d.own).length && this.s.setAlarm) await this.s.setAlarm(this.now() + 5 * 6e4); }
  note(d, text, bot) { d.log.push({t: this.now(), text: String(text).slice(0, 220), bot: bot || null}); }
  async aes() { const raw = await crypto.subtle.digest('SHA-256', enc.encode('seal:' + this.env.TRADER_SEAL)); return crypto.subtle.importKey('raw', raw, {name: 'AES-GCM'}, false, ['encrypt', 'decrypt']); }
  async keys() { if (this.k) return this.k; const b = await this.s.get('keys'); if (!b) return null; const pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(b.iv), additionalData: enc.encode('vortex-trader')}, await this.aes(), unb64(b.ct)); return (this.k = JSON.parse(dec.decode(pt))); }
  async api(mode, method, path, params, keys) {
    const k = keys || await this.keys(); if (!k) throw new XErr('Faltan las llaves de BingX', 'keys'); let err;
    for (let i = 0; i < (method === 'GET' ? 3 : 1); i++) { let r, t; try { r = await this.net(HOST[mode] + path + '?' + await signed(k.secret, params || {}, this.now()), {method, headers: {'X-BX-APIKEY': k.apiKey, 'X-SOURCE-KEY': 'BX-AI-SKILL'}}); t = await r.text(); } catch (e) { err = new XErr('BingX no respondió', 'net'); await this.wait(600); continue; }
      let j; try { j = parseBig(t); } catch { err = new XErr('BingX respondió algo ilegible (HTTP ' + r.status + ')', 'net'); await this.wait(600); continue; }
      if (j && j.code != null && +j.code !== 0) { const e = new XErr(this.say(+j.code, j.msg), +j.code); if (/^(100410|109429|100500|109500)$/.test(String(j.code)) && method === 'GET') { err = e; await this.wait(900 * (i + 1)); continue; } throw e; }
      if (r.status !== 200) throw new XErr('BingX respondió HTTP ' + r.status, 'net'); return j.data !== undefined ? j.data : j; }
    throw err;
  }
  say(c, m) { const T = {100413: 'La API Key no es correcta', 100419: 'Tu API Key solo permite otras direcciones IP: quítale la lista de IP o crea otra', 100421: 'La hora no coincide con la de BingX', 101204: 'No hay margen suficiente en la cuenta', 110424: 'No hay saldo suficiente', 100001: 'BingX rechazó la firma: revisa el Secret Key', 101415: 'BingX suspendió esta moneda'}; return (T[c] || String(m || 'BingX rechazó la orden').slice(0, 140)) + ` (${c})`; }

  /* ───── lo que pide la app (ya verificada su sesión) ───── */
  app(b) { return this.lock(async () => {
    const d = await this.load();
    if (b.op === 'status') return this.view(d);
    if (b.op === 'keys') {
      const k = {apiKey: String(b.apiKey || '').trim(), secret: String(b.secret || '').trim()}; if (!/^[\w-]{20,200}$/.test(k.apiKey) || !/^[\w-]{20,200}$/.test(k.secret)) throw new XErr('Copia completas la API Key y la Secret Key');
      if (Object.keys(d.own).length) throw new XErr('Hay posiciones abiertas por tus bots: apágalos antes de cambiar las llaves');
      const p = await this.api('real', 'GET', '/openApi/v1/account/apiPermissions', {}, k), L = (p.permissions || []).map(Number); if (!Array.isArray(p.permissions)) throw new XErr('BingX no dijo qué permisos tiene la llave: no se guardó');
      if (L.includes(5)) throw new XErr('Esta llave puede RETIRAR dinero. No la guardé: crea otra sin ese permiso'); if (L.includes(4)) throw new XErr('Esta llave puede transferir dinero. No la guardé: crea otra solo con lectura y futuros'); if (!L.includes(3)) throw new XErr('A esta llave le falta el permiso de operar futuros perpetuos');
      const iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv, additionalData: enc.encode('vortex-trader')}, await this.aes(), enc.encode(JSON.stringify(k))); await this.s.put('keys', {iv: b64(iv), ct: b64(ct), end: k.apiKey.slice(-4), at: this.now()}); this.k = k; d.lev = {}; this.note(d, 'Llaves de BingX guardadas (sin permiso de retiro).'); await this.put(d); return this.view(d);
    }
    if (b.op === 'delkeys') { if (Object.keys(d.own).length) throw new XErr('Apaga primero los bots: tienen posiciones abiertas'); await this.s.delete('keys'); this.k = null; d.bots = {}; this.note(d, 'Llaves borradas.'); await this.put(d); return this.view(d); }
    if (b.op === 'mode') {
      const id = String(b.bot || ''), c = b.cfg || {}; if (!/^[\w-]{3,40}$/.test(id)) throw new XErr('Bot inválido'); if (!['demo', 'real'].includes(c.mode)) throw new XErr('Modo inválido'); if (!(c.capital >= 10 && c.capital <= 1e5) || !(c.lev >= 1 && c.lev <= MAX_LEV) || !(c.maxLossPct >= 2 && c.maxLossPct <= 50)) throw new XErr('Revisa capital, apalancamiento y pérdida máxima');
      if (!await this.s.get('keys')) throw new XErr('Primero guarda tus llaves de BingX', 'keys'); if (Object.values(d.own).some(o => o.bot === id)) throw new XErr('El bot tiene posiciones abiertas: apágalo antes de cambiar su configuración'); if (c.mode === 'real' && b.confirm !== 'ACTIVAR') throw new XErr('Falta tu confirmación');
      const cur = CUR[c.mode], bal = await this.balance(c.mode), others = Object.entries(d.bots).filter(([k, x]) => k !== id && x.on && x.mode === c.mode).reduce((a, [, x]) => a + x.capital, 0); if (!(bal.equity >= c.capital + others)) throw new XErr(`En tu cuenta ${c.mode === 'demo' ? 'demo' : 'de futuros'} hay ${bal.equity.toFixed(2)} ${cur} y tus bots usarían ${(c.capital + others).toFixed(2)}`);
      d.bots[id] = {mode: c.mode, on: true, name: String(b.name || 'Bot').slice(0, 60), capital: +c.capital, lev: Math.floor(c.lev), maxLossPct: +c.maxLossPct, at: this.now(), pnl: 0, why: ''}; this.note(d, `${d.bots[id].name}: activado en ${c.mode === 'real' ? 'DINERO REAL' : 'demo'} con $${c.capital}.`, id); await this.put(d); return this.view(d);
    }
    if (b.op === 'kill') { const r = await this.kill(d, b.bot ? String(b.bot) : null, 'Lo apagaste tú'); await this.put(d); return Object.assign(this.view(d), {closed: r.closed, failed: r.failed}); }
    throw new XErr('Operación desconocida');
  }).then(async v => Object.assign(v, {hasKeys: await this.s.get('keys').then(k => k ? {end: k.end, at: k.at} : null)})); }
  view(d) { return {bots: d.bots, own: Object.values(d.own).map(o => ({bot: o.bot, sym: o.sym, side: o.side, qty: o.qty, px: o.px, sl: o.sl, t: o.t, mode: o.mode})), log: d.log.slice(-40), beat: d.beat || null}; }
  async balance(mode) { const L = await this.api(mode, 'GET', '/openApi/swap/v3/user/balance', {}), a = (Array.isArray(L) ? L : [L]).find(x => x && x.asset === CUR[mode]) || {}; return {equity: +a.equity || 0, free: +a.availableMargin || 0}; }
  async positions(mode, sym) { const L = await this.api(mode, 'GET', '/openApi/swap/v2/user/positions', {symbol: dash(sym)}); return (Array.isArray(L) ? L : []).filter(p => p.symbol === dash(sym) && Math.abs(+p.positionAmt) > 0); }
  async hedge(mode) { const h = this['h' + mode]; if (h && this.now() - h.at < 6e5) return h.v; const j = await this.api(mode, 'GET', '/openApi/swap/v1/positionSide/dual', {}), v = String(j.dualSidePosition) === 'true'; this['h' + mode] = {v, at: this.now()}; return v; }

  /* ───── lo que pide el Motor ───── */
  exec(b) { return this.lock(async () => {
    const d = await this.load(), out = []; d.beat = this.now();
    for (const a of (b.acts || []).slice(0, 60)) {
      const old = d.done.find(x => x[0] === a.id); if (old) { out.push(old[1]); continue; } // ya se hizo: se contesta lo mismo, no se repite
      let r; try { r = a.t === 'open' ? await this.open(d, b.bot, a) : a.t === 'close' ? await this.close(d, b.bot, a) : a.t === 'sl' ? await this.moveSl(d, b.bot, a) : {ok: false, err: 'acción desconocida'}; } catch (e) { r = {ok: false, err: e.message, retry: e.code === 'net'}; }
      r.id = a.id; out.push(r); if (!r.retry) d.done.push([a.id, r]); await this.put(d);
    }
    await this.guardLoss(d); await this.put(d); return {res: out, bots: {[b.bot]: d.bots[b.bot] || null}, own: Object.values(d.own).filter(o => o.bot === b.bot).map(o => o.sym)};
  }); }
  async open(d, bot, a) {
    const c = d.bots[bot], n = this.now(), px = +a.px, dir = a.side === 'long' ? 1 : -1; if (!c || !c.on) return {ok: false, err: 'el bot está apagado', off: true}; if (!okSym(a.sym) || !['long', 'short'].includes(a.side)) return {ok: false, err: 'moneda o lado inválido'};
    if (!(a.qty > 0) || !(px > 0)) return {ok: false, err: 'tamaño inválido'}; if (!(a.sl > 0) || (px - a.sl) * dir <= 0) return {ok: false, err: 'sin stop válido no se envía nada'}; if (a.tp != null && (a.tp - px) * dir <= 0) return {ok: false, err: 'el precio ya pasó el objetivo'};
    const usd = a.qty * px, used = Object.values(d.own).filter(o => o.bot === bot).reduce((s, o) => s + o.qty * o.px, 0), risk = Math.abs(px - a.sl) * a.qty; if (used + usd > c.capital * c.lev * 1.03) return {ok: false, err: 'pasaría el tope de capital del bot'}; if (risk > c.capital * MAX_RISK / 100) return {ok: false, err: 'arriesga más de lo permitido'};
    const k = Math.floor(n / DAY); if (d.day.k !== k) d.day = {k, n: 0}; if (d.day.n >= MAX_DAY) return {ok: false, err: `tope de ${MAX_DAY} entradas al día`};
    const ok = c.mode + ':' + a.sym; if (d.own[ok]) return {ok: false, err: 'otro de tus bots ya tiene una posición en esa moneda'}; if ((await this.positions(c.mode, a.sym)).length) return {ok: false, err: 'ya tienes una posición en esa moneda y no la toco'};
    const hd = await this.hedge(c.mode), ps = hd ? (dir > 0 ? 'LONG' : 'SHORT') : 'BOTH', S = {symbol: dash(a.sym)}, lk = ok + ':' + ps; if (d.lev[lk] !== c.lev) { try { await this.api(c.mode, 'POST', '/openApi/swap/v2/trade/marginType', Object.assign({marginType: 'ISOLATED'}, S)); } catch (e) { if (e.code === 'net') throw e; } await this.api(c.mode, 'POST', '/openApi/swap/v2/trade/leverage', Object.assign({side: ps, leverage: c.lev}, S)); d.lev[lk] = c.lev; }
    const cid = ('vx' + (await hmac('cid', bot + a.id)).slice(0, 30)), P = Object.assign({side: dir > 0 ? 'BUY' : 'SELL', positionSide: ps, type: 'MARKET', quantity: a.qty, clientOrderId: cid, stopLoss: JSON.stringify({type: 'STOP_MARKET', stopPrice: a.sl, workingType: 'MARK_PRICE'})}, S); if (a.tp) P.takeProfit = JSON.stringify({type: 'TAKE_PROFIT_MARKET', stopPrice: a.tp, workingType: 'MARK_PRICE'});
    d.day.n++; const o = d.own[ok] = {bot, sym: a.sym, side: a.side, qty: a.qty, px, sl: a.sl, tp: a.tp || null, t: n, mode: c.mode, cid, ps, sure: false}; await this.put(d); // se anota ANTES de enviarla: si algo se corta, el vigilante sabe que puede existir
    try { await this.api(c.mode, 'POST', '/openApi/swap/v2/trade/order', P); } catch (e) { if (e.code !== 'net') { delete d.own[ok]; return {ok: false, err: e.message}; } } // sin respuesta: se averigua abajo si entró
    let p = null; for (let i = 0; i < 4 && !p; i++) { await this.wait(500 + i * 500); p = (await this.positions(c.mode, a.sym))[0] || null; } if (!p) { let st = null; try { const q = await this.api(c.mode, 'GET', '/openApi/swap/v2/trade/order', Object.assign({clientOrderId: cid}, S)); st = (q.order || q).status; } catch {} if (/FILLED/.test(st || '')) { await this.clean(o); const z = await this.result(d, o); delete d.own[ok]; return {ok: false, err: 'entró y se cerró enseguida', gone: true, net: z.net}; } if (st) delete d.own[ok]; return {ok: false, err: 'BingX no confirmó la entrada' + (st ? ` (${st})` : '')}; }
    o.qty = Math.abs(+p.positionAmt); o.px = +p.avgPrice || px; o.sure = true; if (!await this.protected(o)) { try { await this.putSl(o, a.sl); } catch {} await this.wait(700); if (!await this.protected(o)) { const z = await this.flat(o); if (z) { await this.result(d, o); delete d.own[ok]; } this.note(d, `${a.sym}: BingX no aceptó el stop, cerré la posición.`, bot); return {ok: false, err: 'BingX no aceptó el stop: cerré la posición', gone: true}; } }
    this.note(d, `${c.mode === 'real' ? 'REAL' : 'Demo'} · ${a.side === 'long' ? 'compra' : 'venta'} ${a.sym} ${o.qty} a ${o.px}.`, bot); return {ok: true, px: o.px, qty: o.qty};
  }
  async stops(o) { const L = await this.api(o.mode, 'GET', '/openApi/swap/v2/trade/openOrders', {symbol: dash(o.sym)}), l = Array.isArray(L) ? L : L.orders || []; return l.filter(x => /^STOP/.test(x.type) && x.side === (o.side === 'long' ? 'SELL' : 'BUY')); }
  async protected(o) { return (await this.stops(o)).length > 0; }
  async putSl(o, sl) { await this.api(o.mode, 'POST', '/openApi/swap/v2/trade/order', {symbol: dash(o.sym), side: o.side === 'long' ? 'SELL' : 'BUY', positionSide: o.ps, type: 'STOP_MARKET', quantity: o.qty, stopPrice: sl, workingType: 'MARK_PRICE', closePosition: 'true'}); }
  async moveSl(d, bot, a) { const c = d.bots[bot], o = c && d.own[c.mode + ':' + a.sym]; if (!o || o.bot !== bot) return {ok: false, err: 'no hay posición', gone: true}; if (!(await this.positions(o.mode, a.sym)).length) return {ok: false, err: 'ya no hay posición', gone: true}; const old = await this.stops(o); await this.putSl(o, a.sl); for (const x of old) { try { await this.api(o.mode, 'DELETE', '/openApi/swap/v2/trade/order', {symbol: dash(o.sym), orderId: x.orderId}); } catch {} } o.sl = a.sl; return {ok: true}; } // primero el stop nuevo y luego se quita el anterior: nunca queda sin protección
  async flat(o) { // cierra a mercado SOLO la posición del bot
    for (let i = 0; i < 3; i++) { const p = (await this.positions(o.mode, o.sym)).find(x => o.ps === 'BOTH' || x.positionSide === o.ps); if (!p) return true; const P = {symbol: dash(o.sym), side: o.side === 'long' ? 'SELL' : 'BUY', positionSide: o.ps, type: 'MARKET', quantity: Math.min(o.qty || Infinity, Math.abs(+p.positionAmt))}; if (o.ps === 'BOTH') P.reduceOnly = 'true'; try { await this.api(o.mode, 'POST', '/openApi/swap/v2/trade/order', P); } catch (e) { if (i === 2) throw e; } await this.wait(900); }
    return !(await this.positions(o.mode, o.sym)).length;
  }
  async clean(o) { for (const x of await this.stops(o).catch(() => [])) { try { await this.api(o.mode, 'DELETE', '/openApi/swap/v2/trade/order', {symbol: dash(o.sym), orderId: x.orderId}); } catch {} } }
  async result(d, o) { // resultado real que reporta BingX (con comisiones y financiación)
    const n = this.now(); for (let i = 0; i < 3; i++) { try { const j = await this.api(o.mode, 'GET', '/openApi/swap/v1/trade/positionHistory', {symbol: dash(o.sym), startTs: o.t - 6e4, endTs: n + 6e4, pageSize: 20}), L = (j && j.positionHistory) || [], h = L.find(x => +x.openTime >= o.t - 6e4); if (h) { const net = +(h.netProfit != null ? h.netProfit : h.realisedProfit), r = {px: +h.avgClosePrice || null, net: fin(net) ? net : null}; if (r.net != null && d.bots[o.bot]) d.bots[o.bot].pnl += r.net; return r; } } catch {} await this.wait(900); }
    return {px: null, net: null};
  }
  async close(d, bot, a) { const c = d.bots[bot], key = c && c.mode + ':' + a.sym, o = c && d.own[key]; if (!o || o.bot !== bot) { const z = (d.ended || {})[bot + a.sym]; return {ok: true, gone: true, by: 'apagado', px: z ? z.px : null, net: z ? z.net : null}; } const had = (await this.positions(o.mode, a.sym)).length > 0; if (had && !await this.flat(o)) return {ok: false, err: 'BingX no cerró la posición', retry: true}; await this.clean(o); const r = await this.result(d, o); delete d.own[key]; this.note(d, `${o.mode === 'real' ? 'REAL' : 'Demo'} · cerró ${a.sym}${r.net != null ? ` (${r.net >= 0 ? '+' : ''}${r.net.toFixed(2)})` : ''}.`, bot); return {ok: true, by: had ? 'bot' : 'exchange', px: r.px, net: r.net}; }
  async guardLoss(d) { for (const [id, c] of Object.entries(d.bots)) if (c.on && c.pnl <= -c.capital * c.maxLossPct / 100) { await this.kill(d, id, `Llegó a su pérdida máxima (${c.pnl.toFixed(2)})`); } }
  async kill(d, bot, why) { const closed = [], failed = []; for (const [id, c] of Object.entries(d.bots)) if ((!bot || id === bot) && c.on) { c.on = false; c.why = why; this.note(d, `${c.name}: apagado. ${why}.`, id); } await this.put(d); // primero se apaga (nada nuevo entra) y después se cierra
    for (const [k, o] of Object.entries(d.own)) { if (bot && o.bot !== bot) continue; try { if (await this.flat(o)) { await this.clean(o); (d.ended = d.ended || {})[o.bot + o.sym] = await this.result(d, o); delete d.own[k]; closed.push(o.sym); } else failed.push(o.sym); } catch (e) { failed.push(o.sym); this.note(d, `${o.sym}: no se pudo cerrar (${e.message}). Ciérrala en BingX.`, o.bot); } } return {closed, failed}; }
  /* Vigilante cada 5 min mientras haya posiciones: que todas tengan stop; si se cerró sola en BingX, se queda para que el Motor la anote */
  alarm() { return this.lock(async () => { const d = await this.load(); for (const [k, o] of Object.entries(d.own)) { try { const on = (await this.positions(o.mode, o.sym)).length > 0; if (!o.sure) { if (on) { if (await this.flat(o)) { await this.clean(o); delete d.own[k]; this.note(d, `${o.sym}: una entrada dudosa apareció después; la cerré.`, o.bot); } } else if (this.now() - o.t > 10 * 6e4) delete d.own[k]; continue; } if (!on) { if (!d.bots[o.bot] || !d.bots[o.bot].on || this.now() - o.t > 3 * DAY) { await this.clean(o); (d.ended = d.ended || {})[o.bot + o.sym] = await this.result(d, o); delete d.own[k]; } continue; } if (!await this.protected(o)) { this.note(d, `${o.sym}: no tenía stop, lo puse otra vez.`, o.bot); try { await this.putSl(o, o.sl); } catch { if (await this.flat(o)) delete d.own[k]; } } } catch {} } await this.guardLoss(d); await this.put(d); }); }
}

const ORIGINS = 'https://vortex-nexus.pages.dev,https://dev.vortex-nexus.pages.dev'; const hits = new Map();
const often = (k, n) => { const t = Date.now(), h = (hits.get(k) || []).filter(x => t - x < 6e4); h.push(t); hits.set(k, h); if (hits.size > 2000) hits.clear(); return h.length > n; };
export async function handle(req, env, deps = {}) {
  const o = req.headers.get('origin') || '', okO = String(env.ALLOWED_ORIGIN || ORIGINS).split(',').includes(o), cors = {'access-control-allow-origin': okO ? o : 'null', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type', vary: 'origin', 'cache-control': 'no-store'}, json = (x, s = 200) => new Response(JSON.stringify(x), {status: s, headers: {...cors, 'content-type': 'application/json'}});
  if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors}); if (req.method !== 'POST') return json({ok: false, error: 'Solo POST'}, 405); if (!env.TRADER_KEY || !env.TRADER_SEAL || !env.OWNER_UID) return json({ok: false, error: 'El ejecutor aún no está configurado'}, 503);
  const path = new URL(req.url).pathname, raw = await req.text(); if (raw.length > 60000) return json({ok: false, error: 'Demasiado grande'}, 413); let b; try { b = JSON.parse(raw); } catch { return json({ok: false, error: 'Petición inválida'}, 400); }
  const T = env.TRADER.get(env.TRADER.idFromName(env.OWNER_UID)), go = async (fn, x) => { const r = await T.fetch('https://t/' + fn, {method: 'POST', body: JSON.stringify(x)}), j = await r.json(); return json(j, j.ok ? 200 : 400); };
  if (path === '/exec') { const ts = +req.headers.get('x-vx-ts'), sig = req.headers.get('x-vx-sig') || ''; if (!(Math.abs(Date.now() - ts) < 6e4) || !same(sig, await hmac(env.TRADER_KEY, ts + '.' + raw)) || b.uid !== env.OWNER_UID) return json({ok: false, error: 'No autorizado'}, 401); return go('exec', b); }
  if (path === '/app') { if (!okO) return json({ok: false, error: 'Origen no permitido'}, 403); if (often(req.headers.get('cf-connecting-ip') || 'x', 40)) return json({ok: false, error: 'Demasiadas peticiones; espera un minuto'}, 429); const who = await (deps.verify || verifyIdToken)(b.idToken); if (!who) return json({ok: false, error: 'Inicia sesión otra vez'}, 401); if (who.uid !== env.OWNER_UID) return json({ok: false, error: 'La ejecución automática todavía no está abierta para esta cuenta', closed: true}, 403); delete b.idToken; return go('app', b); }
  return json({ok: false, error: 'No existe'}, 404);
}
export default {fetch: (req, env) => handle(req, env)};
