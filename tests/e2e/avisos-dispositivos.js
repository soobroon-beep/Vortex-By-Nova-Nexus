/* Prueba e2e: PC y celular con la misma cuenta reciben los avisos aunque uno esté cerrado.
   El servidor de avisos es el de verdad (worker/push-alerts.mjs) con una base SQLite en memoria; Firestore y el servicio push son simulados.
   Uso: node tests/e2e/avisos-dispositivos.js   (necesita playwright-core; NODE_PATH si está instalado aparte) */
let PW; try { PW = require('playwright-core'); } catch { PW = require('playwright'); }
const http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..', '..') + '/';
const {DatabaseSync} = require('node:sqlite'), FB = require('../fb-token-helper.js'), {subtle} = globalThis.crypto;
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
const UID = 'Cuenta1234567', CLOUD = `users/${UID}/data/cct_mobile`, wait = ms => new Promise(r => setTimeout(r, ms));
let price = 1300, fail = 0; const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) fail = 1; };
const kl = () => Array.from({length: 300}, (_, i) => { const t = Math.floor(Date.now() / 36e5) * 36e5 - (299 - i) * 36e5; return [t, price, price + 5, price - 5, price, 100, t + 3599e3]; });
const memKV = () => { const m = new Map(); return {m, get: async (k, t) => { const v = m.get(k); return v == null ? null : t === 'json' ? JSON.parse(v) : v; }, put: async (k, v) => { m.set(k, v); }, delete: async k => { m.delete(k); }}; };
const memD1 = () => { const db = new DatabaseSync(':memory:'), stmt = (sql, a = []) => ({bind: (...x) => stmt(sql, x), first: async () => db.prepare(sql).get(...a) || null, all: async () => ({results: db.prepare(sql).all(...a)}), run: async () => ({meta: {changes: db.prepare(sql).run(...a).changes}}), _x() { db.prepare(sql).run(...a); return {}; }}); return {db, prepare: s => stmt(s), batch: async l => l.map(s => s._x())}; };
// Firestore simulado (el mismo de dos-dispositivos.js) con un token de sesión que el servidor sí puede verificar
const FAKE = fs.readFileSync(path.join(__dirname, 'dos-dispositivos.js'), 'utf8').match(/const FAKE = `([\s\S]*?)`;/)[1].replace("uid:'U1'", `uid:'${UID}'`).replace("getIdToken:async()=>''", 'getIdToken:()=>window.__tok()');
// Lo que el navegador da para los avisos: permiso, service worker y suscripción (se conserva al recargar; al cancelarla nace otra)
const PUSH = (name, key, auth) => `(() => { const mk = n => ({endpoint: 'https://fcm.googleapis.com/fcm/send/${name}-' + n, options: {}, toJSON() { return {endpoint: this.endpoint, keys: {p256dh: '${key}', auth: '${auth}'}}; }, unsubscribe: async () => { localStorage.removeItem('__sub'); return true; }});
  const pushManager = {getSubscription: async () => localStorage.getItem('__sub') ? mk(localStorage.getItem('__sub')) : null, subscribe: async () => { const n = String((+localStorage.getItem('__n') || 0) + 1); localStorage.setItem('__n', n); localStorage.setItem('__sub', n); return mk(n); }};
  window.__local = []; const reg = {pushManager, showNotification: async (t, o) => { window.__local.push({t, tag: o.tag}); }, getNotifications: async () => [], update: async () => {}, addEventListener() {}};
  const sw = {ready: Promise.resolve(reg), controller: {postMessage() {}}, register: async () => reg, getRegistration: async () => reg, getRegistrations: async () => [reg], addEventListener() {}};
  Object.defineProperty(Navigator.prototype, 'serviceWorker', {configurable: true, get: () => sw});
  window.PushManager = window.PushManager || function () {}; class N { constructor(t, o) { window.__local.push({t, tag: (o || {}).tag}); } static get permission() { return 'granted'; } static async requestPermission() { return 'granted'; } } window.Notification = N; })();`;
(async () => {
  const w = await import('../../worker/push-alerts.mjs'), env = {KV: memKV(), DB: memD1()}, dead = new Set(), got = [], real = globalThis.fetch;
  globalThis.fetch = FB.withJwks(async (u, o) => { u = String(u);
    if (u.includes('fcm.googleapis.com')) { const n = u.split('/').pop(); if (dead.has(n)) return new Response('', {status: 410}); got.push(n); return new Response('', {status: 201}); }
    if (u.includes('/ticker/price')) return new Response(JSON.stringify([{symbol: 'BTCUSDT', price: String(price)}])); if (u.includes('/klines')) return new Response(JSON.stringify(kl())); return new Response('{}', {status: 404}); });
  const rows = () => !env.DB.db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'devices'").get() ? [] : env.DB.db.prepare('SELECT id, uid, data FROM devices').all().map(r => ({...r, d: JSON.parse(r.data)})), of = n => rows().find(r => r.d.sub.endpoint.includes('/' + n + '-'));
  const recv = n => got.filter(x => x.startsWith(n + '-')).length, tick = () => w.tick(env, Date.now());
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = root + (u === '/' ? 'index.html' : u.slice(1)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port, br = await PW.chromium.launch({...(process.env.CHROMIUM || process.env.CHROME ? {executablePath: process.env.CHROMIUM || process.env.CHROME} : {}), args: ['--no-sandbox', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost']});
  const store = new Map(), get = p => store.get(p) || {d: null, v: 0}, put = (p, d, m) => { const c = get(p); store.set(p, {d: m ? {...(c.d || {}), ...d} : d, v: c.v + 1}); }, errs = [], b64 = x => Buffer.from(x).toString('base64url');
  const json = (rt, body, st = 200) => rt.fulfill({status: st, body: JSON.stringify(body), contentType: 'application/json', headers: {'access-control-allow-origin': '*'}});
  const mk = async (name, vp, mobile) => {
    const kp = await subtle.generateKey({name: 'ECDH', namedCurve: 'P-256'}, true, ['deriveBits']), ctx = await br.newContext({viewport: vp, screen: vp, isMobile: mobile, hasTouch: mobile, ...(mobile ? {userAgent: `Mozilla/5.0 (Linux; Android 16; ${vp.width > 600 ? 'Tablet' : 'Pixel'}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 ${vp.width > 600 ? '' : 'Mobile '}Safari/537.36`} : {}), serviceWorkers: 'block'});
    await ctx.addInitScript(PUSH(name, b64(await subtle.exportKey('raw', kp.publicKey)), b64(globalThis.crypto.getRandomValues(new Uint8Array(16)))));
    await ctx.addInitScript(u => { try { localStorage.setItem('vortex_tour_done', '1'); localStorage.setItem('cct_last_uid', u); localStorage.setItem('cct_dev_acct', u); } catch {} }, UID);
    const D = {name, ctx, tokOk: true, page: null};
    D.open = async () => { const page = D.page = await ctx.newPage(); page.on('pageerror', e => errs.push(name + ': ' + e));
      await page.exposeFunction('__tok', () => D.tokOk ? FB.mint(UID) : ''); await page.exposeFunction('__fsGet', p => get(p)); await page.exposeFunction('__fsSet', (p, d, m) => put(p, d, m));
      await page.exposeFunction('__fsCommit', (rd, wr) => { for (const k of Object.keys(rd)) if (get(k).v !== rd[k]) return false; for (const [p, d, m] of wr) put(p, d, m); return true; });
      await page.route('**/*', async rt => { const q = rt.request(), u = q.url(); if (u.includes('/vendor/firebase/')) return rt.fulfill({body: u.includes('firebase-app-compat') ? FAKE : '', contentType: 'text/javascript'}); if (u.startsWith('http://localhost')) return rt.continue();
        if (/vortex-push/.test(u) && /\/(sync|acct|vapid|test|pull)$/.test(u)) { const r = await w.default.fetch(new Request(u, {method: q.method(), headers: {origin: 'https://vortex-nexus.pages.dev', 'cf-connecting-ip': '1.1.1.1'}, ...(q.method() === 'POST' ? {body: q.postData()} : {})}), env), j = await r.json(); (D.net = D.net || []).push([u.split('/').pop(), r.status, j]); return json(rt, j, r.status).catch(() => {}); }
        if (u.includes('/klines')) return json(rt, kl()); if (u.includes('/ticker/24hr')) return json(rt, [{symbol: 'BTCUSDT', lastPrice: String(price), priceChangePercent: '1', quoteVolume: '9e9'}]); if (u.includes('/ticker/price')) return json(rt, [{symbol: 'BTCUSDT', price: String(price)}]); return rt.abort(); });
      await page.goto(`http://localhost:${port}/?cct_debug=1`); await page.waitForFunction(() => window.CCT_DEBUG && window.VortexPush); await wait(3500); return page; };
    D.close = async () => { await D.page.close({runBeforeUnload: false}); D.page = null; await wait(300); };
    return D;
  };
  const fetchSync = async (D, o) => { const id = await D.ctx.storageState().then(s => JSON.parse(s.origins[0].localStorage.find(x => x.name === 'cct_push_v1').value).id); return (await w.default.fetch(new Request('https://x.workers.dev/sync', {method: 'POST', headers: {origin: 'https://vortex-nexus.pages.dev', 'cf-connecting-ip': '1.1.1.1'}, body: JSON.stringify({id, since: Date.now(), move: {on: false}, uid: UID, ...o})}), env)).json(); };
  const alert = (D, id, p, dir) => D.page.evaluate(([i, p, d]) => { const S = CCT_DEBUG.state; S.alerts.unshift({id: i, symbol: 'BTCUSDT', on: true, price: p, dir: d, created: Date.now(), firedAt: 0, firedPrice: null, notify: 'app'}); CCT_DEBUG.save(); }, [id, p, dir]);
  put('plans/' + UID, {by: 'creador'}); // con todo desbloqueado
  put(CLOUD, {state: JSON.stringify({rev: Date.now() - 1e6, symbols: ['BTCUSDT'], symbol: 'BTCUSDT', interval: '1h', alerts: [], moveAlerts: {on: false, pct: 2}}), stateZ: '', updatedAt: 'TS'});
  const PC = await mk('pc', {width: 1440, height: 900}, false), CEL = await mk('cel', {width: 412, height: 860}, true); await PC.open(); await CEL.open();

  // 1) los dos quedan registrados en la misma cuenta
  await PC.page.evaluate(() => VortexPush.enable()); await CEL.page.evaluate(() => VortexPush.enable()); await wait(1500);
  ok(rows().length === 2 && rows().every(r => r.uid === UID), 'PC y celular quedan registrados en la misma cuenta · ' + rows().map(r => r.uid ? 'con cuenta' : 'SIN cuenta'));

  // 2) alerta creada en la PC con la app del celular CERRADA: avisa a los dos
  await CEL.close(); await alert(PC, 'alA', 1400, 'up'); await wait(1500); await PC.page.evaluate(() => VortexPush.sync()); await wait(800);
  ok(((of('cel') || {d: {}}).d.alerts || []).some(a => a.id === 'alA'), 'la alerta creada en la PC llega al registro del celular aunque esté cerrado');
  await PC.close(); price = 1405; await tick(); ok(recv('pc') === 1 && recv('cel') === 1, `al tocar el precio avisa a los dos, una vez · PC ${recv('pc')} · celular ${recv('cel')}`);
  await tick(); ok(recv('pc') === 1 && recv('cel') === 1, 'no repite');

  // 3) la PC abierta ve un pico que el servidor no alcanza a ver: el celular también se entera
  price = 1300; await PC.open(); await alert(PC, 'alB', 1500, 'up'); await wait(1500); await PC.page.evaluate(() => VortexPush.sync()); await wait(800); const c0 = recv('cel');
  await PC.page.evaluate(() => { const a = CCT_DEBUG.state.alerts.find(x => x.id === 'alB'); a.on = false; a.firedAt = Date.now(); a.firedPrice = 1501; CCT_DEBUG.save(); }); await wait(4000); await tick();
  ok(recv('cel') === c0 + 1, 'un pico que solo vio la PC también le avisa al celular · ' + (recv('cel') - c0)); await tick(); ok(recv('cel') === c0 + 1, 'y no se repite');

  // 4) borrar la alerta en la PC la quita también del celular
  await alert(PC, 'alC', 1600, 'up'); await wait(1500); await PC.page.evaluate(() => VortexPush.sync()); await wait(500); await PC.page.evaluate(() => { CCT_DEBUG.state.alerts = CCT_DEBUG.state.alerts.filter(a => a.id !== 'alC'); CCT_DEBUG.save(); }); await wait(1800); await PC.page.evaluate(() => VortexPush.sync()); await wait(600);
  ok(!of('cel').d.alerts.some(a => a.id === 'alC'), 'una alerta borrada en la PC ya no avisa en el celular');

  // 5) la suscripción del celular caducó: al abrir la app se renueva sola y vuelve a recibir
  await alert(PC, 'alD', 1700, 'up'); await wait(1500); await PC.page.evaluate(() => VortexPush.sync()); await wait(600); dead.add('cel-1'); price = 1705; await tick(); await wait(300); price = 1300;
  await CEL.open(); await wait(2500); const dv = of('cel'); ok(dv && !dead.has(dv.d.sub.endpoint.split('/').pop()), 'el celular con la suscripción vencida se vuelve a registrar con una nueva · ' + (dv ? dv.d.sub.endpoint.split('/').pop() : 'sin registro'));
  await alert(PC, 'alE', 1800, 'up'); await wait(1500); await PC.page.evaluate(() => VortexPush.sync()); await wait(600); const c1 = recv('cel'); await CEL.close(); price = 1805; await tick(); ok(recv('cel') === c1 + 1, 'y le vuelven a llegar los avisos · ' + (recv('cel') - c1)); price = 1300;

  // 6) si al activar todavía no había sesión lista, se liga a la cuenta sola en cuanto la hay
  const TAB = await mk('tab', {width: 820, height: 1180}, true); TAB.tokOk = false; await TAB.open(); await TAB.page.evaluate(() => VortexPush.enable()); await wait(600); TAB.tokOk = true; await wait(13000);
  ok((of('tab') || {}).uid === UID, 'un aparato que se registró antes de tener la sesión lista se liga solo a la cuenta');

  // 7) Brave en PC: no puede recibir avisos con la app cerrada, pero lo que crea ahí sí llega a los demás; y el celular que abre con datos viejos no lo pisa
  const BR = await mk('brave', {width: 1440, height: 900}, false); await BR.open(); await alert(BR, 'alF', 1900, 'up'); await wait(3500);
  ok(!of('brave') && (of('cel').d.alerts || []).some(a => a.id === 'alF'), 'una alerta creada en un navegador sin avisos llega al celular cerrado'); const c2 = recv('cel'), t2 = recv('tab');
  await BR.page.evaluate(() => { const a = CCT_DEBUG.state.alerts.find(x => x.id === 'alF'); a.on = false; a.firedAt = Date.now(); a.firedPrice = 1901; CCT_DEBUG.save(); }); await wait(4000);
  ok(recv('cel') === c2 + 1, 'y si se dispara ahí, el celular recibe el aviso · ' + (recv('cel') - c2)); price = 1905; const pre = of('cel').d.alerts.filter(a => a.on).map(a => a.id + ':' + a.price); await tick(); ok(recv('cel') === c2 + 1, 'una sola vez · encendidas antes: ' + pre); price = 1300;
  await alert(BR, 'alG', 2000, 'up'); await wait(3500); await fetchSync(CEL, {arev: 1, alerts: []}); ok(of('cel').d.alerts.some(a => a.id === 'alG'), 'un celular que despierta con datos viejos no borra la alerta nueva');
  // 8) «Probar» llega a todos y se ve cuántos son
  const p0 = [recv('pc'), recv('cel'), recv('tab')]; await PC.page.evaluate(() => VortexPush.sync(true)); await PC.page.evaluate(() => { const b = document.createElement('button'); b.id = 'pushTest'; document.body.append(b); b.click(); b.remove(); }); await wait(1200);
  ok(recv('pc') === p0[0] + 1 && recv('cel') === p0[1] + 1 && recv('tab') === p0[2] + 1, 'la prueba llega a los 3 dispositivos'); const txt = await PC.page.evaluate(() => { VortexPush.render(); return (document.getElementById('pushBox') || {}).textContent || ''; }); ok(/a 3 dispositivos de tu cuenta/.test(txt), 'Avisos dice cuántos dispositivos los reciben');
  // 10) lo que se enciende para la cuenta: Nexus Pixel, Screener y Atlas, con el celular cerrado
  const on = n => { const d = of(n).d; return [d.scr.on, d.radar, d.atlas.on].join(); }, scr = v => { const S = CCT_DEBUG.state; S.scrPush = {...S.scrPush, on: v, h1: true, h4: true}; CCT_DEBUG.save(); };
  ok(await PC.page.evaluate(() => CCTPlans.sure && CCTRadar.sure()), 'la PC ya confirmó plan y cuenta'); ok(on('cel') === 'false,false,false', 'todo empieza apagado · ' + on('cel'));
  await PC.page.evaluate(scr, true); await PC.page.evaluate(() => { CCT_atlasHost.can = () => true; CCTRadar.setOn(true); localStorage.setItem('vx_atlas_av', JSON.stringify({on: true, h1: true, h4: true, pr: true, at: Date.now()})); dispatchEvent(new CustomEvent('cct-prefs', {detail: ['vx_atlas_av']})); }); await wait(5500);
  ok(on('cel') === 'true,true,true', 'encendidos en la PC, el celular cerrado los recibe · ' + on('cel'));
  const flips = []; const spy = setInterval(() => { const x = on('cel'); if (x !== 'true,true,true' && flips[flips.length - 1] !== x) flips.push(x); }, 15); await CEL.open(); await wait(6000); clearInterval(spy);
  ok(!flips.length && on('cel') === 'true,true,true', 'abrir el celular nunca los apaga, ni por un momento · ' + (flips.join(' / ') || on('cel'))); ok(await CEL.page.evaluate(() => CCTRadar.on() && CCTAtlasRadar.on() && CCT_DEBUG.state.scrPush.on), 'y en el celular se ven encendidos');
  ok(await CEL.page.evaluate(() => window.__vxDev) === 'movil' && of('cel').d.ph === true && !of('pc').d.ph, 'el servidor sabe cuál es el celular (ahí no avisan los bots)');
  await CEL.page.evaluate(() => CCTRadar.setOn(false)); await wait(4500); ok(!of('pc').d.radar && !of('tab').d.radar, 'apagar a Nexus Pixel en el celular lo apaga en todos'); await PC.page.evaluate(() => { CCT_DEBUG.save(); return VortexPush.sync(true); }); await wait(2500); ok(!of('cel').d.radar, 'y la PC no lo vuelve a encender'); await CEL.close();
  // 11) entrar y salir de un trade con el celular cerrado
  const pos = l => PC.page.evaluate(l => { window.__pos = l.map(([b, e]) => ({symbol: b + '/USDT:USDT', side: 'long', entryPrice: e, leverage: 5, contracts: 1, markPrice: e})); Object.assign(CCTExchange, {connected: () => true, info: () => ({id: 'bingx', name: 'BingX', market: 'swap'}), protections: () => ({}), snap: () => ({positions: window.__pos, orders: [], at: Date.now(), err: ''})}); CCTTradeWatch.refresh(); }, l), loc = k => PC.page.evaluate(k => window.__local.filter(x => new RegExp('^tw-.*-' + k + '$').test(x.tag)).length, k);
  await pos([['ETH', 50]]); await wait(3000); const t0 = recv('cel'); ok(await loc('open') === 0, 'lo que ya tenías abierto no se anuncia'); await pos([['ETH', 50], ['BTC', 1300]]); await wait(3000); ok(recv('cel') === t0 + 1 && await loc('open') === 1, `entras a un trade: avisa en la PC (${await loc('open')}) y en el celular cerrado (${recv('cel') - t0})`);
  await pos([['ETH', 50]]); await wait(3000); ok(recv('cel') === t0 + 2 && await loc('closed') === 1, `sales del trade: igual · PC ${await loc('closed')} · celular ${recv('cel') - t0 - 1}`);
  // 9) otra cuenta no recibe ni ve nada
  ok(rows().every(r => r.uid === UID) && rows().length === 3, 'solo quedan registrados los 3 de esta cuenta');
  ok(errs.length === 0, 'sin errores de página · ' + errs.slice(0, 3).join(' | '));
  await br.close(); srv.close(); globalThis.fetch = real; process.exit(fail);
})().catch(e => { console.error('FALLA · ', e); process.exit(1); });
