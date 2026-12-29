// Alertas de precio en la app, de punta a punta: crear desde la ventana, tocar el nivel exacto, saltarlo, cruzarlo varias veces, editar, borrar, vencer, recargar y quedarse sin Binance.
// node tests/e2e/alertas-precio.js [pc|movil]
const go = require('./_vx.js'), kind = process.argv[2] || 'pc'; let mal = 0; const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) { mal++; process.exitCode = 1; } };
(async () => {
  const a = await go({vp: kind === 'pc' ? {width: 1440, height: 860} : {width: 390, height: 844}, kind, hook: true}), p = a.page, run = a.run;
  const arm = () => run(() => { window.__av = []; appAlert = (m, t, b, tag) => { __av.push([tag, m]); }; closeWS(true); });
  await arm(); const S = 'ETHUSDT'; // una moneda que no es la del gráfico: solo recibe los precios de la prueba
  const mk = o => run(([S, o]) => { const x = Object.assign({id: 't' + Math.random().toString(36).slice(2, 8), symbol: S, on: true, created: Date.now(), firedAt: 0, firedPrice: null, note: ''}, o); state.alerts.unshift(x); save(); return x.id; }, [S, o]);
  const px = (...l) => run(([S, l]) => { __av = []; for (const v of l) checkAlerts(S, v); return __av.length; }, [S, l]), get = id => run(id => state.alerts.find(x => x.id === id) || null, id), clear = () => run(() => { state.alerts = []; save(); });
  let id = await mk({price: 3000, dir: 'up'}); ok(await px(2999.99) === 0, 'debajo del nivel no avisa'); ok(await px(3000) === 1, 'al tocar el nivel exacto avisa'); ok(!(await get(id)).on && await px(3000, 3100, 3000) === 0, 'una sola vez: no se repite'); await clear();
  await mk({price: 3000, dir: 'up'}); ok(await px(2900, 3200) === 1, 'si el precio salta el nivel también avisa'); await clear();
  await mk({price: 3000, dir: 'down'}); ok(await px(3001, 3000.01) === 0 && await px(2990) === 1, 'hacia abajo'); await clear();
  await mk({price: 3000, dir: 'up', repeat: 'every'}); ok(await px(3001, 3002, 3003) === 1, 'todo el tiempo: mientras sigue arriba avisa una vez'); ok(await px(2999, 2998) === 1 && await px(3001) === 1, 'y otra por cada cruce'); await clear();
  await mk({price: 3000, dir: 'up', repeat: 'every', cond: 'up'}); ok(await px(3001, 2999, 3001) === 2, 'cruce ascendente repetido: solo cuenta hacia arriba'); await clear();
  await mk({price: 3000, dir: 'up'}); await mk({price: 3010, dir: 'up'}); await mk({price: 2900, dir: 'down'}); ok(await px(3011) === 2, 'varias alertas a la vez: solo las que tocan'); await clear();
  await mk({price: 3000, dir: 'up'}); ok(await run(() => { __av = []; checkAlerts('SOLUSDT', 5000); checkAlerts('ETHUSDT@bybit', 5000); return __av.length; }) === 0, 'el precio de otra moneda o de otro exchange no la dispara'); await clear();
  id = await mk({price: 3000, dir: 'up'}); await run(id => { state.alerts = state.alerts.filter(x => x.id !== id); save(); }, id); ok(await px(3100) === 0, 'borrada: no avisa');
  id = await mk({price: 3000, dir: 'up', exp: 1000}); ok(await px(3100) === 0 && (await get(id)).expired, 'vencida: no avisa y queda como vencida'); await clear();
  id = await mk({price: 3000, dir: 'up'}); ok(await run(S => { __av = []; for (const v of [NaN, undefined, null, Infinity]) checkAlerts(S, v); return __av.length; }, S) === 0 && (await get(id)).on, 'un dato roto no dispara nada'); await clear();
  // pico de menos de 70 ms en la moneda del gráfico
  ok(await run(async () => { wsAlt = ''; const c = candles[candles.length - 1].c; state.alerts = [{id: 'pico', symbol: state.symbol, on: true, price: +(c * 1.01).toFixed(2), dir: 'up', firedAt: 0}, {id: 'rep', symbol: state.symbol, on: true, price: +(c * 1.01).toFixed(2), dir: 'up', repeat: 'every', firedAt: 0}]; __av = []; pushTrade(c, 1, Date.now()); pushTrade(c * 1.011, 1, Date.now()); pushTrade(c, 1, Date.now()); await new Promise(r => setTimeout(r, 250)); return __av.map(x => x[0]).join(); }) === 'al-pico', 'un pico de milisegundos dispara la de una vez y no la repetitiva'); await clear();
  // ventana de crear: con coma de miles
  await run(() => openAlertDialog({symbol: state.symbol})); await p.waitForSelector('#adPrice'); const lv = await run(() => Math.round(curPrice(state.symbol) * 1.02));
  await p.fill('#adPrice', lv.toLocaleString('en-US')); await p.click('.al-dlg [data-act=ok]'); await p.waitForTimeout(500);
  let L = await run(() => state.alerts); ok(L.length === 1 && L[0].price === lv && L[0].dir === 'up', `«${lv.toLocaleString('en-US')}» se guarda como ${lv} (quedó ${L[0] && L[0].price})`);
  await run(id => openAlertDialog({edit: state.alerts.find(x => x.id === id)}), L[0].id); await p.waitForSelector('#adPrice'); await p.fill('#adPrice', String(lv + 500)); await p.click('.al-dlg [data-act=ok]'); await p.waitForTimeout(400);
  L = await run(() => state.alerts); ok(L.length === 1 && L[0].price === lv + 500, 'editar cambia la misma alerta, sin duplicarla');
  await a.ready(); L = await run(() => state.alerts); ok(L.length === 1 && L[0].on, 'sigue ahí al recargar'); await arm();
  // sin Binance: los precios de las alertas salen de otro exchange
  await run(S => { state.alerts = [{id: 'resp', symbol: S, on: true, price: 3000, dir: 'up', firedAt: 0}]; __av = []; getJSON = async () => { throw Error('Binance HTTP 451'); }; tickerFallback = async l => l.map(s => ({symbol: s, lastPrice: '3100'})); return checkAlertsPoll(); }, S);
  ok(await run(() => __av.length) === 1, 'con Binance bloqueado la alerta se revisa con otro exchange');
  // dispositivo sin espacio
  ok(await run(async () => { let t = ''; const o = toast, s = Storage.prototype.setItem; toast = m => { t = m; }; Storage.prototype.setItem = () => { throw new DOMException('lleno', 'QuotaExceededError'); }; save(); await new Promise(r => setTimeout(r, 60)); Storage.prototype.setItem = s; toast = o; return /no tiene espacio/.test(t); }), 'sin espacio en el dispositivo se avisa (antes se perdía en silencio)');
  ok(!a.errs.length, 'sin errores ' + a.errs.slice(0, 2).join(' | ')); await a.close(); console.log(mal ? mal + ' fallas' : 'Todo bien');
})().catch(e => { console.log('FALLA · ' + e.message.slice(0, 400)); process.exit(1); });
