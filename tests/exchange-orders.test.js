// Órdenes reales (exchange.js) contra un exchange FALSO: tamaño, apalancamiento, tiempos agotados y mensajes. Nada sale a la red.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path');
const SRC = fs.readFileSync(process.env.EXCHANGE_JS || path.join(__dirname, '..', 'exchange.js'), 'utf8').replace("(typeof self !== 'undefined' ? self : this)", '(window)').replace('root.CCTExchange = {forget', 'root.__vxConnect = connect; root.CCTExchange = {forget'); // connect solo se asoma en la prueba
const err = (name, m) => Object.assign(new Error(m), {name});
const mkt = (symbol, contractSize, step = 1e-8, o) => { const [b, r] = symbol.split('/'); return Object.assign({symbol, base: b, quote: r.split(':')[0], swap: r.includes(':'), contract: r.includes(':'), contractSize, step}, o); };
/* Conecta el exchange falso como lo haría la app (con sesión) y devuelve lo que se le mandó */
async function load(id, markets, over, market = 'swap', yes = true, has = {}) {
  const sent = [], lev = [], asked = [], M = Object.fromEntries(markets.map(m => [m.symbol, m]));
  class Fake {
    constructor() { this.has = {setLeverage: true, fetchPositions: false, fetchOpenOrders: false, ...has}; this.markets = M; }
    checkRequiredCredentials() {} async fetchBalance() { return {total: {USDT: 1000}, free: {USDT: 900}}; } async loadMarkets() { return M; }
    amountToPrecision(s, a) { const k = M[s].step, v = Math.floor(a / k + 1e-9) * k; if (!(v > 0)) throw err('InvalidOrder', id + ' amount must be greater than minimum'); return String(+v.toPrecision(12)); }
    priceToPrecision(s, p) { return String(+(+p).toPrecision(8)); }
    async setLeverage(l, s, p) { lev.push([l, s, p]); }
    async createOrder(...a) { sent.push(a); return {id: 'o' + sent.length}; }
  }
  Object.assign(Fake.prototype, (over || {})(sent, lev) || {});
  const win = {ccxt: {[id]: Fake}, localStorage: {getItem: () => null, setItem() {}, removeItem() {}}, addEventListener() {}, dispatchEvent() {}, confirm: t => { asked.push(t); return yes; }, CCT_split: s => [String(s).split('@')[0].replace(/USDT$/, ''), 'USDT'], CCTCloudPriv: {ready: () => false, uid: () => 'u1'}};
  const doc = {addEventListener() {}, visibilityState: 'hidden', head: {appendChild() {}}, body: {appendChild() {}}};
  new Function('window', 'localStorage', 'document', 'CustomEvent', 'setTimeout', 'clearTimeout', SRC)(win, win.localStorage, doc, class {}, (f, ms) => { if (ms === 700 || ms === 4000) queueMicrotask(f); return 0; }, () => {});
  const X = win.CCTExchange;
  await win.__vxConnect({id, apiKey: 'k', secret: 's', market, trade: true}); return {X, sent, lev, asked};
}
const none = () => ({});

test('OKX pide contratos: 0.5 BTC son 50 contratos de 0.01, no 0.5', async () => {
  const {X, sent} = await load('okx', [mkt('BTC/USDT:USDT', .01, .01)], none);
  await X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .5, lev: 5, sl: 80000});
  assert.equal(sent.length, 1); assert.equal(sent[0][3], 50); assert.deepEqual(sent[0][5], {stopLoss: {triggerPrice: 80000}});
});
test('contrato de 1000 monedas: 5000 DOGE son 5 contratos (antes salían 5000 = mil veces más)', async () => {
  const {X, sent} = await load('okx', [mkt('DOGE/USDT:USDT', 1000, .01)], none);
  await X.order({sym: 'DOGEUSDT', side: -1, type: 'market', qty: 5000, lev: 3}); assert.equal(sent[0][3], 5); assert.equal(sent[0][2], 'sell');
});
test('PEPE en el gráfico y 1000PEPE en el exchange: mil veces menos cantidad y precios por mil', async () => {
  const {X, sent} = await load('bybit', [mkt('1000PEPE/USDT:USDT', 1, 1)], none);
  await X.order({sym: 'PEPEUSDT', side: 1, type: 'limit', price: .00001, qty: 1e7, lev: 5, tp: .000012, sl: .000009});
  assert.equal(sent[0][0], '1000PEPE/USDT:USDT'); assert.equal(sent[0][3], 1e4); assert.equal(sent[0][4], .01); assert.equal(sent[0][5].takeProfit.triggerPrice, .012); assert.equal(sent[0][5].stopLoss.triggerPrice, .009);
});
test('BingX y Binance (contrato de 1): el tamaño sigue igual', async () => {
  for (const id of ['bingx', 'binance']) { const {X, sent} = await load(id, [mkt('BTC/USDT:USDT', 1, .0001)], none); await X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .0123, lev: 5}); assert.equal(sent[0][3], .0123); }
});
test('BingX: el apalancamiento se manda con su lado y antes de la orden', async () => {
  const L = []; const {X, sent, asked} = await load('bingx', [mkt('BTC/USDT:USDT', 1, .0001)], () => ({async setLeverage(l, s, p) { if (!p || !p.side) throw err('ArgumentsRequired', 'bingx setLeverage() requires a side argument'); L.push([l, p.side]); }}));
  await X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .01, lev: 5}); assert.deepEqual(L, [[5, 'BOTH']]); assert.equal(sent.length, 1); assert.equal(asked.length, 0);
});
test('BingX en modo de cobertura: usa LONG o SHORT', async () => {
  const L = []; const {X} = await load('bingx', [mkt('BTC/USDT:USDT', 1, .0001)], () => ({async setLeverage(l, s, p) { if (p.side === 'BOTH') throw err('BadRequest', 'bingx {"code":109400}'); L.push(p.side); }}));
  await X.order({sym: 'BTCUSDT', side: -1, type: 'market', qty: .01, lev: 5}); assert.deepEqual(L, ['SHORT']);
});
test('si el exchange no deja poner el apalancamiento, se pregunta; al decir que no, no sale nada', async () => {
  const no = () => ({async setLeverage() { throw err('ExchangeError', 'no permitido'); }});
  let r = await load('gate', [mkt('BTC/USDT:USDT', .0001, 1)], no, 'swap', false); await assert.rejects(r.X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .01, lev: 5}), /Orden no enviada/); assert.equal(r.sent.length, 0); assert.match(r.asked[0], /5x/);
  r = await load('gate', [mkt('BTC/USDT:USDT', .0001, 1)], no); await r.X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .01, lev: 5}); assert.equal(r.sent.length, 1);
  r = await load('bybit', [mkt('BTC/USDT:USDT', 1, .001)], () => ({async setLeverage() { throw err('BadRequest', 'bybit {"retCode":110043,"retMsg":"leverage not modified"}'); }}), 'swap', false); await r.X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .01, lev: 5}); assert.equal(r.sent.length, 1); assert.equal(r.asked.length, 0);
});
test('tiempo agotado: la orden NO se manda otra vez aunque la dirección diga positionSide', async () => {
  let n = 0; const boom = () => ({async createOrder() { n++; throw err('RequestTimeout', 'bingx POST https://x/openApi/swap/v2/trade/order?positionSide=BOTH&quantity=0.01&signature=ab request timed out (10000 ms)'); }});
  const {X} = await load('bingx', [mkt('BTC/USDT:USDT', 1, .0001)], boom);
  await assert.rejects(X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .01, lev: 5}), /PUDO haber entrado/); assert.equal(n, 1);
  n = 0; await assert.rejects(X.closePosition({symbol: 'BTC/USDT:USDT', side: 'long', contracts: 1}, .5), /PUDO haber entrado/); assert.equal(n, 1);
  n = 0; await assert.rejects(X.setTpSl({symbol: 'BTC/USDT:USDT', side: 'long', contracts: 1, entryPrice: 100}, 'sl', 90), /PUDO haber entrado/); assert.equal(n, 1);
});
test('modo de cobertura: el cierre se repite una vez y SIGUE siendo cierre (reduceOnly), nunca abre la posición contraria', async () => {
  const S = []; const {X} = await load('bybit', [mkt('BTC/USDT:USDT', 1, .001)], () => ({async createOrder(...a) { S.push(a); if (!a[5].hedged) throw err('ExchangeError', 'bybit {"retCode":10001,"retMsg":"position idx not match position mode"}'); return {}; }}));
  await X.closePosition({symbol: 'BTC/USDT:USDT', side: 'long', contracts: 2}); assert.equal(S.length, 2); assert.equal(S[1][2], 'sell'); assert.deepEqual(S[1][5], {reduceOnly: true, hedged: true});
});
for (const id of ['binance', 'gate', 'htx']) test(id + ': el stop no cabe en la orden, así que entra limpia y el stop se pone enseguida (primero el stop, luego el TP)', async () => {
  const {X, sent, asked} = await load(id, [mkt('BTC/USDT:USDT', 1, .001)], none); await X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .5, lev: 3, sl: 90, tp: 120});
  assert.equal(asked.length, 0); assert.equal(sent.length, 3); assert.deepEqual(sent[0][5], {}); assert.deepEqual(sent.slice(1).map(x => [x[1], x[2], x[3]]), [['market', 'sell', .5], ['market', 'sell', .5]]);
  assert.deepEqual(sent.slice(1).map(x => x[5]), [{reduceOnly: true, stopLossPrice: 90}, {reduceOnly: true, takeProfitPrice: 120}]);
});
/* MEXC: TP/SL propios (order/create y stoporder/*) */
const mexc = (C, plans = []) => () => ({safeMarket: () => ({symbol: 'BTC/USDT:USDT'}), async contractPrivateGetStoporderOpenOrders() { return {data: plans}; }, async contractPrivatePostStoporderPlace(q) { C.push(['place', q]); return {}; }, async contractPrivatePostStoporderChangePlanPrice(q) { C.push(['change', q]); return {}; }, async contractPrivatePostStoporderCancel(q) { C.push(['cancel', q]); return {}; }});
const mxPos = {symbol: 'BTC/USDT:USDT', side: 'long', contracts: 3, entryPrice: 100, markPrice: 100, info: {positionId: 77}}, mxPlan = {id: 5, symbol: 'BTC_USDT', positionId: 77, positionType: 1, state: 1, isFinished: 0, vol: 3, stopLossPrice: 90, takeProfitPrice: 120};
test('MEXC: el stop y el objetivo van en los campos propios de la entrada, también en una orden límite', async () => {
  for (const type of ['market', 'limit']) { const {X, sent, asked} = await load('mexc', [mkt('BTC/USDT:USDT', 1, .001)], mexc([])); await X.order({sym: 'BTCUSDT', side: 1, type, price: 99, qty: 1, lev: 3, sl: 90, tp: 120}); assert.equal(sent.length, 1); assert.equal(asked.length, 0); assert.deepEqual(sent[0][5], {leverage: 3, takeProfitPrice: 120, profitTrend: 1, stopLossPrice: 90, lossTrend: 1}); }
});
test('MEXC: poner el stop de una posición usa su orden de posición; nunca manda un cierre inmediato', async () => {
  const C = [], {X, sent} = await load('mexc', [mkt('BTC/USDT:USDT', 1, .001)], mexc(C)); await X.setTpSl(mxPos, 'sl', 90); assert.equal(sent.length, 0); assert.deepEqual(C, [['place', {positionId: 77, vol: 3, lossTrend: 1, profitTrend: 1, stopLossPrice: 90, stopLossType: 0}]]);
});
test('MEXC: se ven el TP y el SL puestos; mover uno conserva el otro y quitar uno vuelve a poner el otro', async () => {
  const C = [], {X, sent} = await load('mexc', [mkt('BTC/USDT:USDT', 1, .001)], mexc(C, [mxPlan, Object.assign({}, mxPlan, {id: 6, state: 3, isFinished: 1})])); await X.refresh();
  const pr = X.protections(mxPos); assert.equal(pr.sl.price, 90); assert.equal(pr.tp.price, 120); await X.setTpSl(mxPos, 'sl', 95); assert.deepEqual(C.pop(), ['change', {stopPlanOrderId: '5', stopLossPrice: 95, takeProfitPrice: 120}]);
  await X.removeTpSl(mxPos, 'tp'); assert.deepEqual(C, [['cancel', [{symbol: 'BTC_USDT', stopPlanOrderId: '5'}]], ['place', {positionId: '77', vol: 3, lossTrend: 1, profitTrend: 1, stopLossPrice: 90, stopLossType: 0}]]); assert.equal(sent.length, 0);
});
test('al cerrar toda la posición se quitan su stop y su objetivo sueltos, solo si el exchange confirma que ya no hay posición', async () => {
  for (const queda of [false, true]) { const K = []; let cerrada = false; const P = {symbol: 'BTC/USDT:USDT', side: 'long', contracts: 2, entryPrice: 100}, O = [{id: 's', symbol: P.symbol, side: 'sell', type: 'stop_market', triggerPrice: 90}, {id: 'x', symbol: 'ETH/USDT:USDT', side: 'sell', type: 'stop_market', triggerPrice: 9}];
    const {X} = await load('binance', [mkt('BTC/USDT:USDT', 1, .001)], () => ({async fetchPositions() { return cerrada && !queda ? [] : [P]; }, async fetchOpenOrders(a, b, c, p) { return p && p.trigger ? O : []; }, async createOrder() { cerrada = true; return {}; }, async cancelOrder(id) { K.push(id); }}), 'swap', true, {fetchPositions: true, fetchOpenOrders: true});
    await X.refresh(); assert.equal(X.protections(P).sl.id, 's'); await X.closePosition(P); await new Promise(r => setTimeout(r, 30)); assert.deepEqual(K, queda ? [] : ['s']); }
});
test('KuCoin: el apalancamiento viaja en la orden (antes salía en 1x)', async () => {
  const {X, sent} = await load('kucoin', [mkt('BTC/USDT:USDT', .001, 1)], none); await X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .01, lev: 4}); assert.equal(sent[0][5].leverage, 4);
});
test('cancelar una orden que espera un precio usa la vía de condicionales; una límite normal, la de siempre', async () => {
  const K = [], {X} = await load('okx', [mkt('BTC/USDT:USDT', 1, .001)], () => ({async cancelOrder(...a) { K.push(a); return {}; }})); await X.cancel({id: '1', symbol: 'BTC/USDT:USDT', triggerPrice: 90}); await X.cancel({id: '2', symbol: 'BTC/USDT:USDT', price: 90});
  assert.deepEqual(K, [['1', 'BTC/USDT:USDT', {stop: true, trigger: true}], ['2', 'BTC/USDT:USDT']]);
});
test('si el stop aparte falla, se dice que la orden ENTRÓ sin stop y la entrada no se repite', async () => {
  let n = 0; const {X} = await load('binance', [mkt('BTC/USDT:USDT', 1, .001)], () => ({async createOrder(m, t, s, a, pr, p) { if (!p.reduceOnly) { n++; return {}; } throw err('BadRequest', 'binance {"code":-1,"msg":"nope"}'); }}));
  await assert.rejects(X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: 1, lev: 3, sl: 90}), e => e.entered === true && /ENTRÓ pero el STOP no quedó puesto/.test(e.message)); assert.equal(n, 1);
});
test('orden límite con stop donde no cabe: pregunta, y si dices que no, no sale nada', async () => {
  const a = await load('binance', [mkt('BTC/USDT:USDT', 1, .001)], none, 'swap', false); await assert.rejects(a.X.order({sym: 'BTCUSDT', side: 1, type: 'limit', price: 95, qty: 1, lev: 3, sl: 90}), /Orden no enviada/); assert.equal(a.sent.length, 0); assert.match(a.asked[0], /SIN STOP/);
  const b = await load('binance', [mkt('BTC/USDT:USDT', 1, .001)], none); await b.X.order({sym: 'BTCUSDT', side: 1, type: 'limit', price: 95, qty: 1, lev: 3, sl: 90}); assert.equal(b.sent.length, 1); assert.deepEqual(b.sent[0][5], {});
});
test('entrada al romper un precio: con su dirección donde el exchange la pide', async () => {
  for (const [id, side, dir] of [['mexc', -1, 'descending'], ['bybit', 1, 'ascending'], ['kucoinfutures', -1, 'descending'], ['binance', 1, undefined]]) { const {X, sent} = await load(id, [mkt('BTC/USDT:USDT', 1, .001)], none); await X.order({sym: 'BTCUSDT', side, type: 'stop', price: 95, qty: 1, lev: 3}); assert.equal(sent[0][5].triggerPrice, 95); assert.equal(sent[0][5].triggerDirection, dir); }
});
test('un nivel que ya pasó no se manda: cerraría la posición al instante', async () => {
  const {X, sent} = await load('bybit', [mkt('BTC/USDT:USDT', 1, .001)], none), pos = {symbol: 'BTC/USDT:USDT', side: 'long', contracts: 1, entryPrice: 100, markPrice: 105};
  await assert.rejects(X.setTpSl(pos, 'sl', 106), /se cerraría al instante/); await assert.rejects(X.setTpSl(pos, 'tp', 104), /se cerraría al instante/); assert.equal(sent.length, 0); await X.setTpSl(pos, 'sl', 102); assert.equal(sent.length, 1);
});
test('un rechazo normal no se repite y llega con su motivo', async () => {
  let n = 0; const {X} = await load('binance', [mkt('BTC/USDT:USDT', 1, .001)], () => ({async createOrder() { n++; throw err('InsufficientFunds', 'binance {"code":-2019,"msg":"Margin is insufficient."}'); }}));
  await assert.rejects(X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .01, lev: 5}), /Margin is insufficient/); assert.equal(n, 1);
});
test('menos que el mínimo: mensaje claro y nada enviado', async () => {
  const {X, sent} = await load('okx', [mkt('BTC/USDT:USDT', .01, 1)], none); await assert.rejects(X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .001, lev: 5}), /menor que el mínimo/); assert.equal(sent.length, 0);
});
test('spot: sin apalancamiento y en monedas', async () => {
  const {X, sent, lev} = await load('binance', [mkt('BTC/USDT', undefined, .0001)], none, 'spot'); await X.order({sym: 'BTCUSDT', side: 1, type: 'market', qty: .01, lev: 1}); assert.equal(sent[0][3], .01); assert.equal(lev.length, 0);
});
