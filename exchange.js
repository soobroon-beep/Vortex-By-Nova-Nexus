/* VORTEX · Tu exchange conectado (una sola vez para toda la app).
   Eliges tu exchange de la lista (todos los que soporta CCXT: BingX, Binance, Bybit, OKX, Bitget, KuCoin, Gate, MEXC…), pegas tu API Key una vez
   y la usan el saldo de la cuenta, Operar desde el gráfico (si permites operar en vivo) y Nexus Lens (cualquier exchange de la lista).
   La firma de cada consulta se calcula EN TU DISPOSITIVO con CCXT; el Worker «vortex-exchange» solo la reenvía (los exchanges bloquean CORS).
   Las claves se guardan en este dispositivo y, si iniciaste sesión, en tu cuenta (documento privado que solo tú puedes leer). */
(function (root) {
  'use strict';
  const CCXT_URL = 'https://cdn.jsdelivr.net/npm/ccxt@4.5.92/dist/ccxt.browser.min.js', CCXT_SRI = 'sha384-2qLEK13w5drVOXd88x7GvW3NQtGJ20u3FIIOTHGxuqPbrPnzO9s/Nkdy04r6mYio'; // huella del archivo oficial: si el CDN lo cambiara, el navegador NO lo ejecuta (tus claves pasan por aquí)
  const PROXY = 'https://vortex-exchange.soobroon.workers.dev/?';
  const LS = 'cct_exchange_v1', DOC = 'exchanges';
  const FEATURED = [['bingx', 'BingX'], ['binance', 'Binance'], ['bybit', 'Bybit'], ['okx', 'OKX'], ['bitget', 'Bitget'], ['kucoin', 'KuCoin'], ['gate', 'Gate'], ['mexc', 'MEXC'], ['htx', 'HTX'], ['kraken', 'Kraken'], ['coinbase', 'Coinbase'], ['bitmart', 'BitMart'], ['cryptocom', 'Crypto.com'], ['bitfinex', 'Bitfinex'], ['phemex', 'Phemex'], ['hyperliquid', 'Hyperliquid'], ['woo', 'WOO X'], ['deribit', 'Deribit'], ['blofin', 'BloFin'], ['lbank', 'LBank']];
  const NAME = Object.fromEntries(FEATURED);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const toast = m => { if (root.CCT_toast) root.CCT_toast(m); };
  const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const load = () => { try { const o = JSON.parse(localStorage.getItem(LS) || 'null'); return o && o.id && o.apiKey ? o : null; } catch { return null; } }; // (solo la forma vieja sin cifrar; la cifrada se abre en unlockLocal)
  /* ───────── Claves protegidas ─────────
     · En este dispositivo: cifradas con AES-256 con una llave que el navegador guarda como NO exportable (nadie puede sacarla,
       solo usarla aquí). En el almacenamiento ya no queda tu Secret en texto plano.
     · En tu cuenta: cifradas por el servidor de VORTEX (bóveda atada a tu sesión de Google). Firestore ya no guarda la clave legible. */
  const VAULT_SRV = 'https://vortex-push.soobroon.workers.dev';
  let lkP = null;
  function localKey() {
    if (lkP) return lkP;
    lkP = new Promise((res, rej) => {
      if (!root.indexedDB || !root.crypto || !crypto.subtle) return rej(new Error('sin IndexedDB'));
      const rq = indexedDB.open('vortex_vault', 1); rq.onupgradeneeded = e => e.target.result.createObjectStore('k');
      rq.onerror = () => rej(rq.error);
      rq.onsuccess = e => {
        const db = e.target.result, get = db.transaction('k').objectStore('k').get('aes');
        get.onerror = () => rej(get.error);
        get.onsuccess = async () => {
          if (get.result) return res(get.result);
          try { const k = await crypto.subtle.generateKey({name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt']); const tx = db.transaction('k', 'readwrite'); tx.objectStore('k').put(k, 'aes'); tx.oncomplete = () => res(k); tx.onerror = () => rej(tx.error); } catch (err) { rej(err); }
        };
      };
    });
    lkP.catch(() => { lkP = null; }); return lkP;
  }
  const b64 = u8 => btoa(String.fromCharCode(...new Uint8Array(u8))), unb64 = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  async function encLocal(o) { const k = await localKey(), iv = crypto.getRandomValues(new Uint8Array(12)), ct = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, k, new TextEncoder().encode(JSON.stringify(o))); return {v: 'enc1', iv: b64(iv), ct: b64(ct)}; }
  async function decLocal(o) { const k = await localKey(), pt = await crypto.subtle.decrypt({name: 'AES-GCM', iv: unb64(o.iv)}, k, unb64(o.ct)); return JSON.parse(new TextDecoder().decode(pt)); }
  async function vault(path, body) {
    const C = root.CCTCloudPriv, idToken = C && C.token ? await C.token() : ''; if (!idToken) throw new Error('sin sesión');
    const r = await fetch(VAULT_SRV + path, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(Object.assign({idToken}, body))}), j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) throw new Error(j.error || ('HTTP ' + r.status)); return j;
  }
  /* El exchange es POR CUENTA: lo guardado en este dispositivo lleva el uid de su dueño y solo se usa cuando esa cuenta inicia sesión
     (antes, al entrar con otra cuenta de Google en el mismo navegador, aparecía el exchange y el saldo de la cuenta anterior). */
  let pend = load(), cfg = null, ex = null, ccxtP = null, snap = {equity: NaN, free: NaN, positions: [], orders: [], at: 0, err: ''}, subs = [], pollT = 0, busy = false, busyAt = 0, soonT = 0, soonAt = 0, cloudUid = '';
  let storeSeq = 0;
  const storeLocal = () => { // cifrado; si el navegador no deja (modo privado muy estricto), se guarda como antes para no perder la conexión
    const my = ++storeSeq, c = cfg;
    if (!c) { try { localStorage.removeItem(LS); } catch {} return; }
    encLocal(c).then(box => { if (my === storeSeq) localStorage.setItem(LS, JSON.stringify(box)); }).catch(() => { try { if (my === storeSeq) localStorage.setItem(LS, JSON.stringify(c)); } catch {} });
  };
  const nameOf = id => NAME[id] || (ex && ex.id === id && ex.name) || (root.ccxt && root.ccxt[id] && (root.ccxt[id].prototype && root.ccxt[id].prototype.name)) || (id.charAt(0).toUpperCase() + id.slice(1));

  function loadCcxt() {
    if (root.ccxt) return Promise.resolve(root.ccxt);
    if (ccxtP) return ccxtP;
    ccxtP = new Promise((res, rej) => { const s = document.createElement('script'); s.src = CCXT_URL; s.integrity = CCXT_SRI; s.crossOrigin = 'anonymous'; s.referrerPolicy = 'no-referrer'; s.async = true; s.onload = () => root.ccxt ? res(root.ccxt) : rej(new Error('CCXT no cargó')); s.onerror = () => { ccxtP = null; rej(new Error('No se pudo descargar el conector de exchanges (¿sin internet o bloqueador?)')); }; document.head.appendChild(s); });
    return ccxtP;
  }
  async function make(c) {
    const X = await loadCcxt(); if (!X[c.id]) throw new Error('Exchange no disponible: ' + c.id);
    const e = new X[c.id]({apiKey: c.apiKey, secret: c.secret, password: c.password || undefined, uid: c.uid || undefined, enableRateLimit: true, options: {defaultType: c.market === 'spot' ? 'spot' : 'swap', adjustForTimeDifference: true}});
    e.proxyUrl = PROXY; return e;
  }
  const emit = () => { for (const f of subs) try { f(snap, cfg); } catch {} };
  const num = v => { v = +v; return Number.isFinite(v) ? v : NaN; };

  /* Saldo, posiciones y órdenes abiertas (para el saldo de la cuenta y el panel Operar en modo real) */
  async function refresh() {
    if (!cfg || (busy && Date.now() - busyAt < 30000)) return snap; busy = true; busyAt = Date.now(); const my = busyAt; // si una lectura se colgó más de 30 s, ya no bloquea las siguientes
    try { const r = await Promise.race([read(), new Promise((_, no) => setTimeout(() => no(new Error('El exchange tardó demasiado en responder')), 25000))]); if (busyAt === my) snap = r; }
    catch (e) { snap = Object.assign({}, snap, {err: errText(e), at: Date.now()}); }
    finally { if (busyAt === my) busy = false; }
    emit(); return snap;
  }
  async function read() {
    {
      if (!ex) ex = await make(cfg);
      const bal = await ex.fetchBalance(), q = ['USDT', 'USDC', 'USD'].find(k => bal.total && Number.isFinite(+bal.total[k]) && +bal.total[k] > 0) || 'USDT';
      let positions = [], orders = [];
      let posErr = '';
      if (cfg.market !== 'spot' && ex.has.fetchPositions) { // posiciones abiertas (si una forma falla, se intenta otra y se muestra el motivo)
        const live = p => Math.abs(num(p.contracts)) > 0 || Math.abs(num(p.info && (p.info.positionAmt || p.info.availableAmt || p.info.size || p.info.pos))) > 0;
        for (const args of [[], [undefined, {type: 'swap'}], [undefined, {subType: 'linear'}]]) { try { positions = (await ex.fetchPositions(...args)).filter(live); posErr = ''; break; } catch (e) { posErr = errText(e); } }
      }
      if (ex.has.fetchOpenOrders) { try { orders = await ex.fetchOpenOrders(); } catch (e) { try { orders = await ex.fetchOpenOrders(undefined, undefined, undefined, {type: cfg.market === 'spot' ? 'spot' : 'swap'}); } catch {} } }
      if (cfg.market !== 'spot' && ex.has.fetchOpenOrders) { try { const tr = await ex.fetchOpenOrders(undefined, undefined, undefined, {stop: true, trigger: true}); for (const o of tr || []) if (!orders.some(x => x.id === o.id)) orders.push(o); } catch {} } // órdenes condicionales (TP/SL)
      if (mexcP()) { try { orders = orders.concat(await mexcTpSl()); } catch {} } // en MEXC el TP/SL de una posición vive en otra lista
      const upnl = positions.reduce((a, p) => a + (num(p.unrealizedPnl) || 0), 0), info = bal.info || {}, bxEq = num(info.data && info.data.balance && info.data.balance.equity);
      return {equity: Number.isFinite(bxEq) ? bxEq : num(bal.total && bal.total[q]) + (cfg.market !== 'spot' ? upnl : 0), free: num(bal.free && bal.free[q]), quote: q, positions, orders, posErr, at: Date.now(), err: ''};
    }
  }
  /* CCXT mete la dirección completa en el mensaje («…?positionSide=BOTH&signature=…»): se quita antes de interpretarlo, o un simple
     tiempo agotado se confunde con «clave rechazada» o con «modo de cobertura». El tipo se lee en e.name: el nombre de la clase viene minificado. */
  const kindOf = e => String((e && e.name) || ''), msgOf = e => String(e && e.message || e).replace(/https?:\/\/\S+/g, '');
  /* Sin respuesta clara (tiempo agotado, red caída, respuesta cortada): la orden PUDO haber entrado. Nunca se vuelve a mandar sola. */
  const unsure = e => !/RateLimitExceeded|DDoSProtection|InvalidNonce/.test(kindOf(e)) && /^(RequestTimeout|NetworkError|ExchangeNotAvailable|OnMaintenance|BadResponse|NullResponse|OperationFailed|TypeError|AbortError)$/.test(kindOf(e)) || /timed out|failed to fetch|fetch failed|networkerror|load failed/i.test(msgOf(e));
  /* El mensaje exacto del exchange (código + texto) para saber qué arreglar */
  function rawOf(e) { const m = msgOf(e); const j = m.match(/\{.*\}/); if (j) { try { const o = JSON.parse(j[0]); const c = o.code ?? o.retCode ?? o.ret_code, t = o.msg ?? o.retMsg ?? o.message ?? o.ret_msg; if (c != null || t) return `${c != null ? 'código ' + c + ': ' : ''}${t || ''}`.slice(0, 160); } catch {} } return m.replace(/^[a-z]+ /, '').slice(0, 160); }
  function tradeErr(e) { // al operar: la lectura ya funcionó, así que casi siempre es un permiso de la API
    if (unsure(e)) return 'El exchange no contestó a tiempo y la orden PUDO haber entrado. Revisa tus posiciones y órdenes antes de mandarla otra vez.';
    const m = msgOf(e), raw = rawOf(e), auth = /AuthenticationError|PermissionDenied|Invalid API|-2015|-2014|permission|10005|50120|40014/i.test(kindOf(e) + ' ' + m);
    if (!auth) return errText(e) + (raw && !errText(e).includes(raw) ? ` (${raw})` : '');
    const tip = {binance: cfg.market === 'spot' ? 'En Binance › Gestión de API, edita la clave y activa «Habilitar trading spot y de margen».' : 'En Binance › Gestión de API, edita la clave y activa «Habilitar futuros» (tu cuenta de Futuros debe estar abierta ANTES de crear la clave; si es más vieja, crea una nueva).', bybit: 'En Bybit › API, dale permiso de «Contratos/Órdenes» (o Spot) a la clave.', bingx: /created without the permission|100004/i.test(raw) ? 'BingX no deja agregar ese permiso a una clave que ya existe: crea una API Key NUEVA en BingX › Gestión de API marcando «Trading de futuros perpetuos» (sin retiros) y pégala en Conectar exchange.' : 'En BingX › Gestión de API, activa «Trading de futuros perpetuos» (o Spot).', okx: 'En OKX › API, dale permiso «Trade» a la clave.', bitget: 'En Bitget › API, activa el permiso de trading de Futuros/Spot.'}[cfg.id] || 'En tu exchange, dale permiso de trading (Futuros o Spot) a la API Key.';
    return `Tu API Key lee bien pero ${nameOf(cfg.id)} no la deja operar. ${tip} (${raw})`;
  }
  function errText(e) {
    const m = msgOf(e);
    if (/RequestTimeout/.test(kindOf(e)) || /timed out/i.test(m)) return 'El exchange tardó demasiado en responder. Se vuelve a intentar solo.';
    if (/AuthenticationError|Invalid API|signature|apikey|api-key|API key|40001|10001|-2015|-2014/i.test(kindOf(e) + ' ' + m)) return 'El exchange rechazó tu API Key: revisa la clave, el secret (y passphrase si tu exchange la pide) y los permisos.';
    if (/451|restricted location|not available in your region|CloudFront/i.test(m)) return 'El exchange bloquea la región del servidor puente. Prueba más tarde o con otro exchange.';
    if (/Failed to fetch|fetch failed|NetworkError/i.test(kindOf(e) + ' ' + m)) return 'Sin conexión con el puente de exchanges. Si es la primera vez, puede que aún se esté publicando.';
    return m.replace(/^[a-z]+ /, '').slice(0, 220);
  }
  /* Lectura periódica: cada 8 s si tienes posiciones u órdenes abiertas (para que al cerrarse se quiten sus líneas enseguida) y cada 60 s si no */
  function startPoll() {
    clearTimeout(pollT); if (!cfg) return;
    const loop = async () => { if (!cfg) return; if (document.visibilityState === 'visible') await refresh(); const live = (snap.positions || []).length || (snap.orders || []).length; pollT = setTimeout(loop, live ? 8000 : 60000); };
    pollT = setTimeout(loop, 400);
  }
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cfg) refreshSoon(); });
  /* Lectura extra pronto (se junta si se pide varias veces): al tocar el precio un TP, SL o la liquidación, o justo después de operar */
  function refreshSoon(ms = 600) { if (!cfg) return; const at = Date.now() + ms; if (soonT && soonAt <= at) return; clearTimeout(soonT); soonAt = at; soonT = setTimeout(() => { soonT = 0; refresh(); }, ms); }
  const burst = () => { refreshSoon(800); setTimeout(() => refreshSoon(0), 3000); setTimeout(() => refreshSoon(0), 8000); }; // el exchange tarda unos segundos en reflejar el cierre

  /* ───────── Operar en vivo (solo si lo permitiste al conectar) ───────── */
  const pair = s => { const sp = root.CCT_split ? root.CCT_split(s) : [String(s).replace(/USDT$/, ''), 'USDT']; return [sp[0], sp[1] || 'USDT']; };
  async function symOf(s) {
    if (!ex) ex = await make(cfg); await ex.loadMarkets();
    const [b, q] = pair(s), cands = cfg.market === 'spot' ? [`${b}/${q}`] : [`${b}/${q}:${q}`, `${b}/USDT:USDT`, `1000${b}/${q}:${q}`];
    const m = cands.find(k => ex.markets[k]); if (!m) throw new Error(`${b}/${q} no existe en ${nameOf(cfg.id)} (${cfg.market === 'spot' ? 'spot' : 'perpetuos'})`); return m;
  }
  const hedgeErr = e => !unsure(e) && /pos(ition)? ?side|position ?idx|unilateral|hedge|dual|one-way|oneway|mode/i.test(msgOf(e));
  /* Manda una orden UNA vez. Solo se repite (con el lado de la posición) si el exchange la RECHAZÓ por estar en modo de cobertura */
  async function send(m, type, side, amount, price, p, long) {
    try { return await ex.createOrder(m, type, side, amount, price, p); }
    catch (e) {
      if (unsure(e)) burst(); if (cfg.market === 'spot' || cfg.id === 'mexc' || !hedgeErr(e)) throw new Error(tradeErr(e));
      // Con «hedged», CCXT pone el lado de la posición de cada exchange a partir de reduceOnly. Quitarle reduceOnly a un cierre lo convierte en ABRIR la posición contraria (Bybit, OKX, Bitget, KuCoin)
      const q = Object.assign({}, p, {hedged: true});
      return await ex.createOrder(m, type, side, amount, price, q).catch(e2 => { if (unsure(e2)) burst(); throw new Error(tradeErr(e2)); });
    }
  }
  /* De monedas del gráfico a lo que espera el exchange. Dos ajustes (los dos cambian el tamaño real de la orden):
     · «1000PEPE» en el exchange contra PEPE en el gráfico: mil veces menos cantidad y precios mil veces mayores.
     · Contratos: OKX, KuCoin, Gate, MEXC, HTX… piden CONTRATOS (1 contrato de BTC en OKX = 0.01 BTC), no monedas. */
  const packOf = b => { const x = /^(1000+)(?=[A-Z])/.exec(String(b || '').toUpperCase()); return x ? +x[1] : 1; };
  function units(mk, chartBase, qty) { const k = packOf(mk && mk.base) / packOf(chartBase), cs = mk && mk.contract && +mk.contractSize > 0 ? +mk.contractSize : 1; return {k, cs, amount: qty / k / cs}; }
  /* Apalancamiento: se pone ANTES de la orden. BingX y MEXC piden además el lado; sin él fallaba en silencio y la orden salía con el que tuvieras puesto. */
  async function putLev(m, lev, long) {
    if (cfg.market === 'spot' || !lev || !ex.has.setLeverage) return true;
    const L = cfg.id === 'bingx' ? [{side: 'BOTH'}, {side: long ? 'LONG' : 'SHORT'}] : cfg.id === 'mexc' ? [{openType: 2, positionType: long ? 1 : 2}] : [{}];
    for (const q of L) { try { await ex.setLeverage(lev, m, q); return true; } catch (e) { if (/not modified|110043|no need to change|same leverage/i.test(msgOf(e))) return true; } }
    return false;
  }
  /* ¿Cómo acepta este exchange el stop? (dato de CCXT, revisado con lo que de verdad se manda en tests/reales)
     · joined: va dentro de la misma orden. · Si no (Binance, Gate, MEXC…), se manda aparte en cuanto la entrada queda hecha.
     Antes se mandaba siempre dentro: en esos exchanges la orden salía con un campo que no existe, es decir, sin stop. */
  const JOINED = /^(okx|bingx|bitget|kucoin|kucoinfutures|bybit|phemex|blofin|weex)$/;
  const feat = (m, k) => { try { return ex.featureValue ? ex.featureValue(m, 'createOrder', k) : undefined; } catch { return undefined; } };
  const joined = m => cfg.market !== 'spot' && (JOINED.test(cfg.id) || !!feat(m, 'attachedStopLossTakeProfit'));
  function closeAt(m, kind, p) { // orden que cierra al tocar un precio; null = desde VORTEX no se puede
    if (cfg.id === 'mexc') return null; // MEXC ignora stopLossPrice en un cierre y CERRABA la posición al instante: allá se usa su TP/SL de posición (mexcSet)
    const k = kind === 'tp' ? 'takeProfitPrice' : 'stopLossPrice', has = feat(m, k); return has || (has === undefined && !ex.featureValue) ? {reduceOnly: true, [k]: p} : null;
  }
  /* MEXC (futuros): el TP/SL va en campos propios de la entrada (order/create) y, con la posición abierta, en stoporder/*. Una orden condicional suelta caduca a las 24 h o 7 días; estas no. */
  const mexcP = () => cfg && cfg.id === 'mexc' && cfg.market !== 'spot';
  async function mexcTpSl() {
    const r = await ex.contractPrivateGetStoporderOpenOrders({}), out = [];
    for (const it of (r && r.data) || []) { if (+it.isFinished === 1 || (it.state != null && +it.state !== 1)) continue; const mk = ex.safeMarket(it.symbol, undefined, undefined, 'swap');
      for (const [k, v] of [['sl', +it.stopLossPrice], ['tp', +it.takeProfitPrice]]) if (v > 0) out.push({id: it.id + '-' + k, symbol: mk.symbol, side: +it.positionType === 1 ? 'sell' : 'buy', type: k === 'tp' ? 'take_profit' : 'stop_loss', triggerPrice: v, amount: +it.vol || 0, status: 'open', reduceOnly: true, info: {vxPlan: String(it.id), vxPos: String(it.positionId || ''), vxSym: it.symbol}}); }
    return out;
  }
  const mexcDo = async f => { try { return await f(); } catch (e) { if (unsure(e)) burst(); throw new Error(tradeErr(e)); } };
  const mexcPut = (pid, vol, lv) => mexcDo(() => ex.contractPrivatePostStoporderPlace(Object.assign({positionId: pid, vol, lossTrend: 1, profitTrend: 1}, lv.sl > 0 ? {stopLossPrice: lv.sl, stopLossType: 0} : {}, lv.tp > 0 ? {takeProfitPrice: lv.tp, takeProfitType: 0} : {})));
  async function mexcSet(pos, kind, p, vol) {
    const pr = protections(pos), me = pr[kind], ot = pr[kind === 'tp' ? 'sl' : 'tp'], plan = x => x && x.o.info && x.o.info.vxPlan, id = plan(me) || plan(ot), lv = {[kind]: p}, pid = (pos.info && pos.info.positionId) || pos.id;
    if (id) { if (plan(ot) === id) lv[kind === 'tp' ? 'sl' : 'tp'] = ot.price; return mexcDo(() => ex.contractPrivatePostStoporderChangePlanPrice(Object.assign({stopPlanOrderId: id}, lv.sl > 0 ? {stopLossPrice: lv.sl} : {}, lv.tp > 0 ? {takeProfitPrice: lv.tp} : {}))); }
    if (!pid) throw new Error(`MEXC no dijo cuál es tu posición: pon el ${kind.toUpperCase()} en MEXC`); return mexcPut(pid, vol, lv);
  }
  async function mexcCancel(o) { // si el TP y el SL van en la misma orden, se vuelve a poner el que no quitaste
    const i = o.info, otro = (snap.orders || []).find(x => x !== o && x.id !== o.id && x.info && x.info.vxPlan === i.vxPlan); await mexcDo(() => ex.contractPrivatePostStoporderCancel([{symbol: i.vxSym, stopPlanOrderId: i.vxPlan}])); if (!otro) return;
    const k = otro.type === 'take_profit' ? 'tp' : 'sl'; try { await mexcPut(i.vxPos, otro.amount, {[k]: otro.triggerPrice}); } catch (e) { burst(); throw new Error(`Se quitó, pero MEXC también quitó tu ${k.toUpperCase()} y no dejó volver a ponerlo: ponlo ya. (${e.message})`); }
  }
  /* Quitar una orden: las que esperan un precio se cancelan por otra vía en casi todos los exchanges */
  async function kill(o) { if (o.info && o.info.vxPlan) return mexcCancel(o); if (!(trig(o) > 0)) return ex.cancelOrder(o.id, o.symbol); try { return await ex.cancelOrder(o.id, o.symbol, {stop: true, trigger: true}); } catch (e) { try { return await ex.cancelOrder(o.id, o.symbol); } catch { throw e; } } }
  const nap = ms => new Promise(r => setTimeout(r, ms));
  async function protect(m, side, amount, tp, sl, long) { // stop y objetivo aparte: primero el stop, que es el que protege
    const other = side === 'buy' ? 'sell' : 'buy', put = async (kind, p) => { for (let i = 0; ; i++) { try { return await send(m, 'market', other, amount, undefined, closeAt(m, kind, p), long); } catch (e) { if (i > 1 || /PUDO haber/.test(e.message)) throw e; await nap(700); } } };
    if (sl > 0) { try { await put('sl', sl); } catch (e) { burst(); throw Object.assign(new Error(`La orden ENTRÓ pero el STOP no quedó puesto: ponlo ya desde el gráfico o en ${nameOf(cfg.id)}. (${e.message})`), {entered: true}); } }
    if (tp > 0) { try { await put('tp', tp); } catch (e) { burst(); throw Object.assign(new Error(`La orden ENTRÓ${sl > 0 ? ' con su stop' : ''}, pero el TP no quedó puesto. (${e.message})`), {entered: true}); } }
  }
  async function order(o) { // o: {sym, side: 1|-1, type: market|limit|stop, qty, price, lev, tp, sl}
    if (!canTrade()) throw new Error('Activa «Permitir operar en vivo» en tu exchange conectado');
    const m = await symOf(o.sym), long = o.side > 0, side = long ? 'buy' : 'sell', mk = ex.markets[m] || {}; if (mk.inverse) throw new Error('Los contratos con margen en moneda no se operan desde VORTEX');
    const u = units(mk, pair(o.sym)[0], o.qty), P = v => +ex.priceToPrecision(m, v * u.k); let amount = 0; try { amount = +ex.amountToPrecision(m, u.amount); } catch {}
    if (!(amount > 0)) throw new Error('El tamaño es menor que el mínimo del exchange');
    if (!await putLev(m, o.lev, long) && !(root.confirm && root.confirm(`${nameOf(cfg.id)} no dejó cambiar el apalancamiento a ${o.lev}x.\nLa orden saldría con el apalancamiento que ya tienes puesto en tu exchange para ${mk.base || o.sym}.\n\n¿Enviarla de todos modos?`))) throw new Error(`Orden no enviada: ${nameOf(cfg.id)} no dejó poner ${o.lev}x. Cámbialo en tu exchange y vuelve a intentar.`);
    const p = {}, tp = o.tp > 0 ? P(o.tp) : 0, sl = o.sl > 0 ? P(o.sl) : 0, mx = mexcP() && o.type !== 'stop', inside = mx || joined(m), apart = !inside && !!(tp || sl);
    if (mx) { p.leverage = Math.round(+o.lev) || 1; if (tp) Object.assign(p, {takeProfitPrice: tp, profitTrend: 1}); if (sl) Object.assign(p, {stopLossPrice: sl, lossTrend: 1}); }
    else if (inside) { if (tp) p.takeProfit = {triggerPrice: tp}; if (sl) p.stopLoss = {triggerPrice: sl}; }
    else if (apart) { // no va dentro: aparte solo se puede si la entrada es inmediata (a mercado) y el exchange deja
      const can = cfg.market !== 'spot' && o.type !== 'limit' && o.type !== 'stop' && (!sl || closeAt(m, 'sl', sl)) && (!tp || closeAt(m, 'tp', tp)), what = sl && tp ? 'el stop ni el objetivo' : sl ? 'el stop' : 'el objetivo';
      if (!can) { if (!(root.confirm && root.confirm(`${nameOf(cfg.id)} no deja poner ${what} junto con esta orden${cfg.market === 'spot' ? ' de spot' : o.type === 'limit' || o.type === 'stop' ? ' pendiente (se pone cuando ya entró)' : ''}.\n\nSaldría SIN ${sl ? 'STOP' : 'OBJETIVO'}.\n\n¿Enviarla así?`))) throw new Error(`Orden no enviada: ${nameOf(cfg.id)} no deja poner ${what} con ella.`); o = Object.assign({}, o, {bare: true}); }
    }
    const type = o.type === 'limit' ? 'limit' : 'market', price = o.type === 'limit' ? P(o.price) : undefined;
    if (/^kucoin/.test(cfg.id) && cfg.market !== 'spot') p.leverage = Math.round(+o.lev) || 1; // KuCoin lo toma de la orden: sin él salía siempre en 1x
    if (o.type === 'stop') {
      p.triggerPrice = P(o.price); if (/^(bybit|mexc|kucoin|kucoinfutures)$/.test(cfg.id) && cfg.market !== 'spot') p.triggerDirection = long ? 'ascending' : 'descending'; // sin la dirección, MEXC la disparaba al instante y los otros la rechazan
      if (mexcP()) Object.assign(p, {leverage: Math.round(+o.lev) || 1, executeCycle: 2}); // en MEXC esta espera dura 7 días (por defecto eran 24 h)
    }
    const r = await send(m, type, side, amount, price, p, long);
    if (apart && !o.bare) await protect(m, side, amount, tp, sl, long);
    burst(); return r;
  }
  /* Donde el stop y el objetivo son órdenes sueltas (Binance, Gate, HTX…), al cerrar toda la posición se quedaban esperando y podían cerrar la siguiente. Se quitan solo cuando el exchange confirma que ya no hay posición. */
  async function tidy(pos) { const L = Object.values(protections(pos)).filter(Boolean); if (!L.length) return; await nap(4000); try { await refresh(); } catch { return; } if (snap.err || snap.posErr || (snap.positions || []).some(x => x.symbol === pos.symbol)) return; for (const x of L) if ((snap.orders || []).some(o => o.id === x.id)) { try { await kill(x.o); } catch {} } }
  async function closePosition(pos, frac = 1) {
    if (!canTrade()) throw new Error('Activa «Permitir operar en vivo»');
    if (!ex) ex = await make(cfg); await ex.loadMarkets();
    const long = String(pos.side).toLowerCase() === 'long', amount = +ex.amountToPrecision(pos.symbol, Math.abs(num(pos.contracts)) * frac), side = long ? 'sell' : 'buy';
    await send(pos.symbol, 'market', side, amount, undefined, {reduceOnly: true}, long);
    if (frac >= 1 && !joined(pos.symbol) && !mexcP()) tidy(pos);
    burst();
  }
  /* TP y SL de una posición real: se leen de sus órdenes condicionales y se cambian desde el gráfico */
  const trig = o => num(o.triggerPrice || o.stopPrice || o.takeProfitPrice || o.stopLossPrice || (o.info && (o.info.stopPrice || o.info.triggerPrice)));
  const baseOf = s => String(s || '').split(/[/:]/)[0].replace(/^1000/, '');
  /* ¿Esta posición real va en este gráfico? Solo en el MISMO exchange y la MISMA moneda (base y cotización) donde la abriste:
     una posición de BingX Perpetuos sale en «HYPE-USDT@bingxf», no en HYPE de Binance ni de Bybit (antes salía en cualquier HYPE).
     Si el exchange no tiene gráfico de perpetuos en VORTEX, se acepta su gráfico normal. */
  const famOf = id => String(id || '').toLowerCase().replace(/^huobi$/, 'htx').replace(/^gateio$/, 'gate').replace(/(usdm|coinm|futures|f)$/, '');
  function onChart(p, key) {
    if (!p || !cfg || !key) return false; const M = root.CCTMarkets; if (!M) return false;
    const src = M.srcOf(key), sym = M.norm(M.symOf(key)), q = M.splitQ(sym); if (!q || src === 'dom' || src === 'yh') return false;
    if (famOf(src) !== famOf(cfg.id)) return false;
    const perpSrc = famOf(cfg.id) + 'f', hasPerp = !!(M.EXCH && M.EXCH[perpSrc]), spot = cfg.market === 'spot';
    if (spot ? M.isPerp(src) : (hasPerp ? src !== perpSrc : M.isPerp(src))) return false;
    const ps = String(p.symbol || ''), pb = baseOf(ps).replace(/^1000+/, '').toUpperCase(), pq = (ps.split('/')[1] || 'USDT').split(':')[0].toUpperCase();
    const cb = q[0].replace(/^1000+/, '').toUpperCase(), cq = q[1] === 'USD' ? 'USDT' : q[1];
    return pb === cb && (pq === cq || (pq === 'USD' && cq === 'USDT'));
  }
  function protections(pos) {
    const long = String(pos.side).toLowerCase() === 'long', e = num(pos.entryPrice), out = {tp: null, sl: null};
    for (const o of snap.orders || []) {
      if (o.symbol !== pos.symbol) continue; const t = trig(o); if (!(t > 0)) continue; const closes = (o.side === 'sell') === long; if (!closes) continue;
      const k = /take|profit/i.test(String(o.type) + JSON.stringify(o.info || {}).slice(0, 300)) ? 'tp' : /stop|loss/i.test(String(o.type)) && !/take/i.test(String(o.type)) ? 'sl' : ((t > e) === long ? 'tp' : 'sl');
      if (!out[k]) out[k] = {id: o.id, price: t, o};
    }
    return out;
  }
  async function setTpSl(pos, kind, price) {
    if (!canTrade()) throw new Error('Activa «Permitir operar en vivo» en tu exchange conectado');
    if (!ex) ex = await make(cfg); await ex.loadMarkets();
    const long = String(pos.side).toLowerCase() === 'long', prev = protections(pos)[kind], amount = +ex.amountToPrecision(pos.symbol, Math.abs(num(pos.contracts))), p = +ex.priceToPrecision(pos.symbol, price), side = long ? 'sell' : 'buy';
    const mark = num(pos.markPrice); if (mark > 0 && ((kind === 'tp') === long ? p <= mark : p >= mark)) throw new Error(kind === 'tp' ? 'El TP ya quedaría del otro lado del precio: se cerraría al instante' : 'El SL ya quedaría del otro lado del precio: se cerraría al instante');
    if (mexcP()) { await mexcSet(pos, kind, p, amount); return burst(); }
    const q = closeAt(pos.symbol, kind, p); if (!q) throw new Error(`${nameOf(cfg.id)} no deja poner el ${kind.toUpperCase()} desde VORTEX: ponlo en tu exchange`);
    await send(pos.symbol, 'market', side, amount, undefined, q, long);
    if (prev) { try { await kill(prev.o); } catch {} } // se quita el anterior DESPUÉS de poner el nuevo (nunca queda sin protección)
    burst();
  }
  async function removeTpSl(pos, kind) { const prev = protections(pos)[kind]; if (prev) await cancel(prev.o); }
  async function cancel(o) { if (!ex) ex = await make(cfg); try { await kill(o); } catch (e) { throw /^Error$/.test(kindOf(e)) ? e : new Error(tradeErr(e)); } burst(); }
  const canTrade = () => !!(cfg && cfg.trade);

  /* ───────── Guardado: dispositivo + cuenta ───────── */
  async function cloudSave() { // en tu cuenta solo va la caja cifrada por el servidor (nunca la clave legible)
    const C = root.CCTCloudPriv; if (!C || !C.ready()) return false;
    try {
      if (!cfg) { await C.set(DOC, {cfg: '', box: '', at: Date.now()}); return true; }
      const {box} = await vault('/vault/seal', {data: JSON.stringify(cfg)});
      await C.set(DOC, {box, v: 2, at: cfg.at || Date.now()}); return true;
    } catch { return false; }
  }
  async function cloudSync(uid) { // al iniciar sesión: se usa el exchange de ESA cuenta (el de su nube o el de este dispositivo si es suyo)
    const C = root.CCTCloudPriv; if (!C || !C.ready() || !uid || cloudUid === uid) return; cloudUid = uid;
    if (cfg && cfg.uid !== uid) forget(), cloudUid = uid; // venía de otra cuenta
    try {
      await unlocked;
      const d = await C.get(DOC); if (cloudUid !== uid) return; let rc = null, legacy = false;
      if (d && d.box) { try { rc = JSON.parse((await vault('/vault/open', {box: d.box})).data); } catch { rc = null; } }
      else if (d && d.cfg) { try { rc = JSON.parse(d.cfg); legacy = true; } catch {} }
      if (cloudUid !== uid) return;
      if (!(rc && rc.id && rc.apiKey)) rc = null; else rc.uid = uid;
      let loc = pend && pend.id && pend.apiKey ? pend : null;
      if (loc && loc.uid !== uid && !(rc && !loc.uid && rc.apiKey === loc.apiKey)) loc = null; // lo del dispositivo es de otra cuenta (o sin dueño y no coincide con la nube): no se usa
      const pick = rc && (!loc || (rc.at || 0) >= (loc.at || 0)) ? rc : loc;
      if (!pick) { if (pend && pend.uid !== uid) { pend = null; try { localStorage.removeItem(LS); } catch {} } if (cfg) forget(), cloudUid = uid; return; }
      const same = cfg && cfg.id === pick.id && cfg.apiKey === pick.apiKey;
      cfg = Object.assign({}, pick, {uid}); pend = cfg; storeLocal(); ex = null;
      if (!same) { lensLink(); toast(`${nameOf(cfg.id)} conectado desde tu cuenta`); }
      startPoll(); setTimeout(checkPerms, 1500); emit(); paint();
      if (legacy || pick === loc && (!rc || (loc.at || 0) > (rc.at || 0))) cloudSave();
    } catch {}
  }
  /* Nexus Lens ya es parte de VORTEX (lens.js): lee este mismo exchange con history() y onChange(); no hace falta copiarle la clave */
  function lensLink() { try { root.dispatchEvent(new CustomEvent('vx-exchange-changed')); } catch {} }

  /* ───────── Historial de operaciones cerradas (Nexus Lens) ─────────
     Cada exchange lo entrega distinto; aquí se normaliza a una sola forma:
     {id, sym (base: BTC), pair (símbolo del exchange), side: 'long'|'short'|'', pnl (realizado, USDT), ts (cierre), tOpen, entry, exit, qty, notional, lev, fee}.
     BingX: órdenes cerradas con su ganancia (y, si no trae, los ingresos REALIZED_PNL). Binance: ingresos REALIZED_PNL + lado de tus fills recientes.
     Bybit, OKX, Bitget, MEXC, Gate, KuCoin, BloFin…: historial de posiciones de CCXT. Cualquier otro: tus fills con PnL realizado. */
  const symBase = s => String(s || '').split(/[/:]/)[0].replace(/[-_]?(USDT|USDC|BUSD|USD)$/i, '').replace(/^1000+/, '') || '?';
  const tsNum = v => { const n = +v; return Number.isFinite(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : 0; };
  async function history(o) {
    o = o || {}; if (!cfg) throw new Error('Conecta tu exchange para ver tu historial');
    if (!ex) ex = await make(cfg);
    const days = Math.min(Math.max(+o.days || 90, 7), 365), since = Date.now() - days * 864e5;
    if (cfg.market === 'spot') return {trades: [], spot: true, src: 'spot', days};
    let out = [], src = '', last = null;
    const tryIt = async (name, fn) => { if (out.length) return; try { const r = await fn(); if (r && r.length) { out = r; src = name; } } catch (e) { last = e; } };
    if (cfg.id === 'bingx') await tryIt('bingx', () => histBingx(since));
    if (/^binance/.test(cfg.id)) await tryIt('binance', () => histBinance(since));
    if (ex.has.fetchPositionsHistory) await tryIt('positions', () => histPositions(since));
    if (ex.has.fetchMyTrades) await tryIt('fills', () => histFills(since));
    if (!out.length && last) throw new Error(errText(last));
    const seen = new Set(), trades = [];
    for (const t of out) { if (!t || !Number.isFinite(t.pnl) || !t.pnl || !t.ts || t.ts < since) continue; const k = t.id || `${t.sym}|${t.ts}|${t.pnl.toFixed(6)}`; if (seen.has(k)) continue; seen.add(k); trades.push(t); }
    trades.sort((a, b) => a.ts - b.ts);
    return {trades, src, days};
  }
  async function histBingx(since) {
    const now = Date.now(), chunk = 30 * 864e5, orders = []; let err = null;
    for (let end = now; end > since; end -= chunk) {
      try { const r = await ex.swapV2PrivateGetTradeAllOrders({startTime: Math.max(since, end - chunk), endTime: end, limit: 1000}); orders.push(...((r && r.data && r.data.orders) || [])); } catch (e) { err = err || e; }
    }
    const lv = v => { const n = parseFloat(String(v || '').replace(/x/i, '')); return Number.isFinite(n) ? n : NaN; };
    let t = orders.filter(x => (x.status === 'FILLED' || x.status === 2 || x.status === 'PARTIALLY_FILLED') && num(x.profit)).map(x => {
      const ps = String(x.positionSide || '').toUpperCase(), sd = String(x.side || '').toUpperCase(), q = Math.abs(num(x.executedQty || x.origQty)), px = num(x.avgPrice || x.price);
      return {id: 'bx' + x.orderId, sym: symBase(x.symbol), pair: x.symbol, side: ps === 'LONG' ? 'long' : ps === 'SHORT' ? 'short' : sd === 'SELL' ? 'long' : 'short', pnl: num(x.profit), ts: tsNum(x.updateTime || x.time), tOpen: 0, entry: NaN, exit: px, qty: q, notional: q * px, lev: lv(x.leverage), fee: Math.abs(num(x.commission)) || 0};
    });
    if (!t.length) { // sin «profit» en las órdenes: ingresos de PnL realizado
      try {
        const r = await ex.swapV2PrivateGetUserIncome({incomeType: 'REALIZED_PNL', startTime: since, endTime: now, limit: 1000}), inc = (r && r.data) || [];
        t = inc.map(i => ({id: 'bxi' + (i.tranId || i.tradeId || (i.symbol + i.time)), sym: symBase(i.symbol), pair: i.symbol, side: '', pnl: num(i.income), ts: tsNum(i.time), tOpen: 0, entry: NaN, exit: NaN, qty: NaN, notional: NaN, lev: NaN, fee: 0}));
      } catch (e) { err = err || e; }
    }
    if (!t.length && err) throw err; return t;
  }
  async function histBinance(since) {
    const inc = await ex.fapiPrivateGetIncome({incomeType: 'REALIZED_PNL', startTime: since, limit: 1000}) || [];
    const fills = {}; // lado y precio de tus fills recientes (Binance da 7 días por símbolo)
    try {
      await ex.loadMarkets(); const syms = [...new Set(inc.map(i => i.symbol))].slice(-12);
      for (const id of syms) { const m = Object.values(ex.markets).find(k => k.id === id && k.swap); if (!m) continue; try { for (const f of await ex.fetchMyTrades(m.symbol, undefined, 500)) fills[f.id] = f; } catch {} }
    } catch {}
    const grp = []; // varios fills de una misma orden = una operación
    for (const i of inc.slice().sort((a, b) => a.time - b.time)) {
      const f = fills[i.tradeId], g = grp[grp.length - 1], oid = f && f.order;
      if (g && g.pair === i.symbol && ((oid && g.oid === oid) || Math.abs(tsNum(i.time) - g.ts) < 2500)) { g.pnl += num(i.income); g.ts = tsNum(i.time); if (f) { g.qty = (g.qty || 0) + num(f.amount); } continue; }
      const ps = f && String(f.info && f.info.positionSide || '').toUpperCase();
      grp.push({id: 'bn' + (oid || i.tradeId || i.tranId), oid, sym: symBase(i.symbol), pair: i.symbol, side: !f ? '' : ps === 'LONG' ? 'long' : ps === 'SHORT' ? 'short' : f.side === 'sell' ? 'long' : 'short', pnl: num(i.income), ts: tsNum(i.time), tOpen: 0, entry: NaN, exit: f ? num(f.price) : NaN, qty: f ? num(f.amount) : NaN, notional: NaN, lev: NaN, fee: f && f.fee ? Math.abs(num(f.fee.cost)) || 0 : 0});
    }
    for (const g of grp) { g.notional = g.qty * g.exit; delete g.oid; }
    return grp;
  }
  async function histPositions(since) {
    const all = [], step = cfg.id === 'bybit' ? 7 * 864e5 : 0; // Bybit solo deja pedir 7 días por consulta
    if (step) { let err = null; for (let end = Date.now(); end > since; end -= step) { try { all.push(...await ex.fetchPositionsHistory(undefined, Math.max(since, end - step), 100, {until: end})); } catch (e) { err = err || e; } } if (!all.length && err) throw err; }
    else all.push(...await ex.fetchPositionsHistory(undefined, since, 100));
    return all.map(p => {
      const I = p.info || {}, pnl = [p.realizedPnl, I.closedPnl, I.realizedPnl, I.pnl, I.netProfit, I.achievedProfits, I.realisedPnl].map(num).find(Number.isFinite);
      const exit = [I.avgExitPrice, I.closeAvgPx, I.closeAvgPrice, I.closePrice, I.closeAvgPrice, p.lastPrice].map(num).find(v => v > 0);
      const q = Math.abs(num(p.contracts)) * (num(p.contractSize) || 1);
      return {id: 'ph' + (I.positionId || I.posId || I.orderId || I.id || '') + (p.lastUpdateTimestamp || p.timestamp || ''), sym: symBase(p.symbol), pair: p.symbol, side: p.side === 'short' ? 'short' : p.side === 'long' ? 'long' : '', pnl, ts: p.lastUpdateTimestamp || p.timestamp || 0, tOpen: p.lastUpdateTimestamp ? p.timestamp || 0 : 0, entry: num(p.entryPrice), exit: exit || NaN, qty: q, notional: Math.abs(num(p.notional)) || q * (exit || num(p.entryPrice)), lev: num(p.leverage), fee: 0};
    });
  }
  async function histFills(since) {
    const f = await ex.fetchMyTrades(undefined, since, 1000), grp = {};
    for (const t of f) {
      const I = t.info || {}, pnl = [I.realizedPnl, I.realisedPnl, I.closedPnl, I.pnl, I.profit, I.closedProfit].map(num).find(v => Number.isFinite(v) && v !== 0); if (pnl === undefined) continue;
      const k = t.order || t.id, g = grp[k] || (grp[k] = {id: 'tr' + k, sym: symBase(t.symbol), pair: t.symbol, side: t.side === 'sell' ? 'long' : 'short', pnl: 0, ts: 0, tOpen: 0, entry: NaN, exit: num(t.price), qty: 0, notional: 0, lev: NaN, fee: 0});
      g.pnl += pnl; g.ts = Math.max(g.ts, t.timestamp || 0); g.qty += Math.abs(num(t.amount)) || 0; g.notional += Math.abs(num(t.cost)) || 0; g.fee += t.fee ? Math.abs(num(t.fee.cost)) || 0 : 0;
    }
    return Object.values(grp);
  }

  /* Permisos reales de la clave (Binance los informa): para avisar ANTES de intentar operar */
  let perms = null;
  async function checkPerms() {
    perms = null; if (!cfg || cfg.id !== 'binance') return null;
    try { if (!ex) ex = await make(cfg); const r = await ex.sapiGetAccountApiRestrictions(); perms = {futures: !!r.enableFutures, spot: !!r.enableSpotAndMarginTrading, ip: !!r.ipRestrict}; } catch {}
    return perms;
  }
  const permWarn = () => { if (!perms || !cfg || !cfg.trade) return ''; const need = cfg.market === 'spot' ? perms.spot : perms.futures; if (need) return ''; return cfg.market === 'spot' ? 'Tu clave de Binance no tiene «Habilitar trading spot y de margen»: puede leer pero no operar.' : 'Tu clave de Binance no tiene «Habilitar futuros»: puede leer pero no operar. Edítala en Binance › Gestión de API (si tu cuenta de Futuros se abrió después de crear la clave, crea una nueva).' + (perms.ip ? '' : ' Si Binance te pide restringir por IP para activarlo, avísame: el puente no tiene una IP fija.'); };
  async function connect(c) {
    const C = root.CCTCloudPriv, uid = C && C.uid ? C.uid() : ''; if (!uid) throw new Error('Inicia sesión con Google para conectar tu exchange');
    const t = await make(c); t.checkRequiredCredentials();
    await t.fetchBalance(); // prueba real: si la clave no sirve, aquí falla
    cfg = Object.assign({}, c, {at: Date.now(), uid}); pend = cfg; cloudUid = uid; ex = t; storeLocal(); const cloud = await cloudSave(); lensLink(); startPoll(); await checkPerms();
    return cloud;
  }
  async function disconnect() { cfg = null; pend = null; ex = null; clearTimeout(pollT); snap = {equity: NaN, free: NaN, positions: [], orders: [], at: 0, err: ''}; storeLocal(); await cloudSave(); emit(); }

  /* ───────── Ventana: lista de exchanges → claves → conectado ───────── */
  let ov = null, step = 'list', pickId = '', q = '', all = null;
  const REQ = {apiKey: ['API Key', 'Tu clave pública'], secret: ['Secret Key', 'Tu clave secreta'], password: ['Passphrase', 'La frase que elegiste al crear la API'], uid: ['UID', 'Tu ID de usuario del exchange']};
  /* Logo de cada exchange: el de CCXT; si no carga, el ícono de su sitio; si tampoco, sus iniciales */
  const logoCache = {}, SITE = {bingx: 'bingx.com', binance: 'binance.com', bybit: 'bybit.com', okx: 'okx.com', bitget: 'bitget.com', kucoin: 'kucoin.com', gate: 'gate.com', mexc: 'mexc.com', htx: 'htx.com', kraken: 'kraken.com', coinbase: 'coinbase.com', bitmart: 'bitmart.com', cryptocom: 'crypto.com', bitfinex: 'bitfinex.com', phemex: 'phemex.com', hyperliquid: 'hyperliquid.xyz', woo: 'woox.io', deribit: 'deribit.com', blofin: 'blofin.com', lbank: 'lbank.com', binanceus: 'binance.us', bitstamp: 'bitstamp.net', gemini: 'gemini.com', upbit: 'upbit.com', bithumb: 'bithumb.com', whitebit: 'whitebit.com', bitso: 'bitso.com', poloniex: 'poloniex.com', xt: 'xt.com', weex: 'weex.com', toobit: 'toobit.com', aster: 'asterdex.com', dydx: 'dydx.exchange', backpack: 'backpack.exchange'};
  function logoOf(id) {
    if (logoCache[id] !== undefined) return logoCache[id]; let u = null;
    if (SITE[id]) return (logoCache[id] = {logo: '', fav: `https://www.google.com/s2/favicons?domain=${SITE[id]}&sz=64`, alt: `https://icons.duckduckgo.com/ip3/${SITE[id]}.ico`}); // los populares: logo al instante, sin esperar a CCXT
    try { const X = root.ccxt; if (X && X[id]) { const d = X[id].prototype.describe(), w = d.urls || {}; let www = Array.isArray(w.www) ? w.www[0] : w.www; const host = www ? new URL(www).hostname : ''; u = {logo: typeof w.logo === 'string' ? w.logo : '', fav: host ? `https://www.google.com/s2/favicons?domain=${host}&sz=64` : ''}; } } catch {}
    if (root.ccxt) logoCache[id] = u; return u; // sin CCXT cargado aún no se guarda (se vuelve a intentar al pintar)
  }
  function lg(id, big) {
    const L = logoOf(id), ini = esc(nameOf(id).slice(0, 2)), src = L && (L.fav || L.logo);
    return `<span class="xc-lg${big ? ' big' : ''}${src ? ' img' : ''}">${src ? `<img src="${esc(src)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-alt="${esc(L.alt || (L.logo && L.fav ? L.logo : ''))}" data-ini="${ini}">` : ini}</span>`;
  }
  /* Logo que no carga: se prueba el otro y, si tampoco, se dejan las iniciales. Sin código «onerror» dentro del HTML
     (la política de seguridad de la página no deja correr código escrito dentro de etiquetas). */
  if (root.document) document.addEventListener('error', e => { const im = e.target; if (!im || im.tagName !== 'IMG' || !im.closest || !im.closest('.xc-lg')) return;
    if (im.dataset.alt) { im.src = im.dataset.alt; im.dataset.alt = ''; } else { const p = im.parentNode; if (p) p.classList.remove('img'); im.replaceWith(document.createTextNode(im.dataset.ini || '')); } }, true);
  function listHtml() {
    const ids = all || FEATURED.map(x => x[0]), qq = q.trim().toLowerCase(), feat = FEATURED.map(x => x[0]);
    const rows = ids.filter(id => !qq || id.includes(qq) || nameOf(id).toLowerCase().includes(qq)).sort((a, b) => { const ia = feat.indexOf(a), ib = feat.indexOf(b); return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || a.localeCompare(b); });
    return rows.map(id => `<button type="button" class="xc-it${cfg && cfg.id === id ? ' on' : ''}" data-xc-pick="${esc(id)}">${lg(id)}<span class="xc-nm">${esc(nameOf(id))}</span>${feat.includes(id) ? '<em>Popular</em>' : ''}${cfg && cfg.id === id ? '<i>Conectado</i>' : ''}</button>`).join('') || '<p class="xc-empty">No encontré ese exchange.</p>';
  }
  async function credsFor(id) { try { const X = await loadCcxt(), r = new X[id]().requiredCredentials || {}; return Object.keys(REQ).filter(k => r[k]); } catch { return ['apiKey', 'secret']; } }
  async function paint() {
    if (!ov || ov.hidden) return; const box = ov.querySelector('.xc-body');
    if (step === 'list') {
      box.innerHTML = `${cfg ? statusHtml() : ''}<label class="xc-search">${svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>', 16)}<input type="search" placeholder="Busca tu exchange" value="${esc(q)}" data-xc-q autocomplete="off"></label><div class="xc-list">${listHtml()}</div>${all ? `<p class="xc-note">${all.length} exchanges disponibles.</p>` : '<p class="xc-note">Cargando la lista completa…</p>'}`;
      if (!all) loadCcxt().then(X => { all = (Array.isArray(X.exchanges) ? X.exchanges.slice() : Object.keys(X.exchanges || {}).length ? Object.keys(X.exchanges) : Object.keys(X).filter(k => /^[a-z0-9]+$/.test(k) && typeof X[k] === 'function' && X[k].prototype && typeof X[k].prototype.describe === 'function')).filter(k => typeof X[k] === 'function'); if (ov && !ov.hidden && step === 'list') { const qi = ov.querySelector('[data-xc-q]'), hadF = qi && document.activeElement === qi; paint(); if (hadF) { const q2 = ov.querySelector('[data-xc-q]'); q2 && q2.focus(); } return; } const l = ov && ov.querySelector('.xc-list'); if (l) { l.innerHTML = listHtml(); const n = ov.querySelector('.xc-note'); if (n) n.textContent = all.length + ' exchanges disponibles.'; } }).catch(e => { const n = ov && ov.querySelector('.xc-note'); if (n) n.textContent = e.message; });
      return;
    }
    const id = pickId, same = cfg && cfg.id === id, need = await credsFor(id), mk = same ? cfg.market : 'swap';
    box.innerHTML = `<button type="button" class="xc-back" data-xc-back>${svg('<path d="m15 6-6 6 6 6"/>', 16)} Exchanges</button>
      <div class="xc-hd">${lg(id, true)}<div><b>${esc(nameOf(id))}</b><small>Crea una API en tu cuenta de ${esc(nameOf(id))} y pégala aquí. Nunca actives el permiso de <b>retiro</b>.</small></div></div>
      ${need.map(k => `<label class="xc-f"><span>${REQ[k][0]}</span><input type="${k === 'secret' || k === 'password' ? 'password' : 'text'}" data-xc-in="${k}" placeholder="${REQ[k][1]}" autocomplete="off" spellcheck="false" value="${same && cfg[k] ? esc(cfg[k]) : ''}"></label>`).join('')}
      <div class="xc-f"><span>Mercado</span><div class="seg" role="group"><button type="button" data-xc-mk="swap" aria-pressed="${mk !== 'spot'}">Futuros perpetuos</button><button type="button" data-xc-mk="spot" aria-pressed="${mk === 'spot'}">Spot</button></div></div>
      <div class="xc-trade"><div><b>Permitir operar en vivo</b><small>Operar desde el gráfico mandará órdenes reales con tu dinero (siempre te pide confirmar). Apagado = solo lectura: saldo, posiciones y Nexus Lens.</small></div><button type="button" class="toggle${same && cfg.trade ? ' on' : ''}" data-xc-trade role="switch" aria-checked="${!!(same && cfg.trade)}" aria-label="Permitir operar en vivo"></button></div>
      <p class="xc-err" data-xc-err hidden></p>
      <button type="button" class="primary xc-go" data-xc-go>${same ? 'Guardar cambios' : 'Conectar ' + esc(nameOf(id))}</button>
      <p class="xc-note">${root.CCTCloudPriv && root.CCTCloudPriv.ready() ? 'Se guarda en tu cuenta: no te la vuelve a pedir en otros dispositivos.' : 'Inicia sesión con Google para que se guarde en tu cuenta; si no, solo queda en este dispositivo.'} La firma se hace en tu dispositivo; tu Secret Key nunca pasa por nuestros servidores.</p>`;
    box.dataset.mk = mk;
  }
  function statusHtml() {
    const s = snap, eq = Number.isFinite(s.equity) ? s.equity.toLocaleString('es-MX', {style: 'currency', currency: 'USD'}) : '…';
    return `<div class="xc-cur">${lg(cfg.id)}<div class="xc-cur-t"><b>${esc(nameOf(cfg.id))} conectado</b><small>${s.err ? '⚠ ' + esc(s.err) : `Saldo ${eq} · ${cfg.market === 'spot' ? 'Spot' : 'Perpetuos'} · ${cfg.trade ? 'puede operar' : 'solo lectura'}`}</small>${permWarn() ? `<small class="xc-warn">⚠ ${esc(permWarn())}</small>` : ''}</div><button type="button" class="tr-mini" data-xc-pick="${esc(cfg.id)}">Editar</button><button type="button" class="tr-mini dn" data-xc-off>Desconectar</button></div><div class="sg-label">Cambiar de exchange</div>`;
  }
  function open() {
    // Conectar tu exchange es de TU cuenta: sin sesión iniciada no se abre (antes se podía conectar como invitado y la clave quedaba en el dispositivo)
    if (!(root.CCTPlans && root.CCTPlans.user)) { toast('Inicia sesión con Google para conectar tu exchange'); if (root.CCT_showWelcome) root.CCT_showWelcome(true); return; }
    if (!ov) {
      ov = document.createElement('div'); ov.className = 'xc-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Conectar exchange');
      ov.innerHTML = `<div class="xc-box"><div class="xc-top"><div><small>TU CUENTA</small><h2>Conectar exchange</h2></div><button type="button" class="xc-x" data-xc-close aria-label="Cerrar">✕</button></div><div class="xc-body"></div></div>`;
      ov.addEventListener('click', onClick); ov.addEventListener('input', e => { if (e.target.matches('[data-xc-q]')) { q = e.target.value; ov.querySelector('.xc-list').innerHTML = listHtml(); } });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov && !ov.hidden) close(); });
      document.body.appendChild(ov);
    }
    step = 'list'; q = ''; ov.hidden = false; paint(); if (cfg) refresh().then(() => { if (step === 'list') paint(); });
  }
  function close() { if (ov) ov.hidden = true; }
  async function onClick(e) {
    const t = e.target;
    if (t === ov || t.closest('[data-xc-close]')) return close();
    const pk = t.closest('[data-xc-pick]'); if (pk) { pickId = pk.dataset.xcPick; step = 'form'; return paint(); }
    if (t.closest('[data-xc-back]')) { step = 'list'; return paint(); }
    const mk = t.closest('[data-xc-mk]'); if (mk) { ov.querySelectorAll('[data-xc-mk]').forEach(b => b.setAttribute('aria-pressed', String(b === mk))); ov.querySelector('.xc-body').dataset.mk = mk.dataset.xcMk; return; }
    const tg = t.closest('[data-xc-trade]'); if (tg) { const on = !tg.classList.contains('on'); tg.classList.toggle('on', on); tg.setAttribute('aria-checked', String(on)); return; }
    if (t.closest('[data-xc-off]')) { if (!confirm(`¿Desconectar ${nameOf(cfg.id)}? Se borra la clave de este dispositivo y de tu cuenta.`)) return; await disconnect(); toast('Exchange desconectado'); return paint(); }
    const go = t.closest('[data-xc-go]'); if (go) {
      const body = ov.querySelector('.xc-body'), c = {id: pickId, market: body.dataset.mk === 'spot' ? 'spot' : 'swap', trade: !!ov.querySelector('[data-xc-trade].on')}, er = ov.querySelector('[data-xc-err]');
      ov.querySelectorAll('[data-xc-in]').forEach(i => { c[i.dataset.xcIn] = i.value.trim(); });
      if (!c.apiKey || !c.secret) { er.hidden = false; er.textContent = 'Pega tu API Key y tu Secret Key.'; return; }
      if (c.trade && !confirm('Vas a permitir que VORTEX mande órdenes REALES a tu exchange desde Operar.\nCada orden te pedirá confirmación. ¿Continuar?')) return;
      go.disabled = true; go.textContent = 'Comprobando…'; er.hidden = true;
      try { const cloud = await connect(c); toast(`${nameOf(c.id)} conectado${cloud ? ' y guardado en tu cuenta' : ''}`); step = 'list'; paint(); }
      catch (err) { er.hidden = false; er.textContent = errText(err); go.disabled = false; go.textContent = 'Reintentar'; }
    }
  }
  document.addEventListener('click', e => { if (e.target.closest('[data-ex-open]')) { e.preventDefault(); open(); } });
  /* Al abrir: la clave cifrada de este dispositivo se abre con la llave del navegador; la forma vieja (texto plano) se cifra en ese momento */
  const unlocked = (async () => {
    if (pend) return; // forma vieja sin cifrar: se decide en cloudSync
    let o = null; try { o = JSON.parse(localStorage.getItem(LS) || 'null'); } catch {}
    if (!o || o.v !== 'enc1') return;
    try { const c = await decLocal(o); if (c && c.id && c.apiKey) pend = c; } catch {}
  })();
  function forget() { // al cerrar sesión (o abrir sin sesión): ningún exchange queda activo ni visible
    cloudUid = ''; if (!cfg) return; cfg = null; ex = null; clearTimeout(pollT); snap = {equity: NaN, free: NaN, positions: [], orders: [], at: 0, err: ''}; lensLink(); emit();
  }

  root.CCTExchange = {forget, open, close, refresh, refreshSoon, order, closePosition, cancel, canTrade, cloudSync, connected: () => !!cfg, protections, setTpSl, removeTpSl, baseOf, onChart, permWarn: () => permWarn(), checkPerms, info: () => cfg ? {id: cfg.id, name: nameOf(cfg.id), market: cfg.market, trade: !!cfg.trade} : null, history, snap: () => snap, onChange: f => { subs.push(f); }, FEATURED};
})(typeof self !== 'undefined' ? self : this);
