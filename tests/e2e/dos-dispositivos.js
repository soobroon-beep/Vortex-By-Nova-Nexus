/* Prueba e2e: PC y celular abiertos a la vez con la misma cuenta (Firestore simulado con transacciones y retardo).
   Cada aparato tiene su pestaña abierta; lo que hay dentro de cada pestaña se comparte; no se pierden dibujos ni se mezclan indicadores.
   Uso: node tests/e2e/dos-dispositivos.js   (necesita playwright-core; NODE_PATH si está instalado global) */
let PW; try { PW = require('playwright-core'); } catch { PW = require('playwright'); }
const http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..', '..') + '/';
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
const kl = () => Array.from({length: 300}, (_, i) => { const t = Math.floor(Date.now() / 36e5) * 36e5 - (299 - i) * 36e5, p = 1200 + Math.sin(i / 9) * 90 + i * .3; return [t, p, p + 25, p - 25, p + (i % 3 - 1) * 8, 100, t + 3599e3]; });
const t24 = ['BTC', 'ETH', 'SOL'].map((b, i) => ({symbol: b + 'USDT', lastPrice: String(1300 - i * 100), priceChangePercent: '4.06', quoteVolume: String(9e9 - i)}));
const CLOUD = 'users/U1/data/cct_mobile', wait = ms => new Promise(r => setTimeout(r, ms));
let fail = 0; const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) fail = 1; };
const FAKE = `window.firebase=(()=>{const user={uid:'U1',displayName:'Prueba',email:'p@x.com',photoURL:'',getIdToken:async()=>''};
const auth=()=>({onAuthStateChanged(f){setTimeout(()=>f(user),window.__authMs||150)},getRedirectResult:()=>Promise.resolve({}),signOut(){}});auth.GoogleAuthProvider=function(){};
const lag=()=>new Promise(r=>setTimeout(r,60)),snap=r=>({exists:r.d!=null,data:()=>JSON.parse(JSON.stringify(r.d)),metadata:{hasPendingWrites:false}}),clean=d=>JSON.parse(JSON.stringify(d));
const doc=p=>({path:p,get:async()=>{await lag();return snap(await __fsGet(p))},set:async(d,o)=>{await lag();await __fsSet(p,clean(d),!!(o&&o.merge))},
 onSnapshot(f){let v=-1,busy=false;const t=setInterval(async()=>{if(busy||window.__net===false)return;busy=true;try{const r=await __fsGet(p);if(r.v!==v){v=r.v;f(snap(r))}}finally{busy=false}},120);return()=>clearInterval(t)}});
const q={where:()=>q,orderBy:()=>q,limit:()=>q,get:async()=>({docs:[]})};
const db={doc,collection:c=>Object.assign({},q,{doc:id=>doc(c+'/'+id)}),
 async runTransaction(fn){for(let i=0;i<8;i++){const rd={},wr=[];const out=await fn({get:async r=>{await lag();const x=await __fsGet(r.path);rd[r.path]=x.v;return snap(x)},set:(r,d,o)=>wr.push([r.path,clean(d),!!(o&&o.merge)])});await lag();if(await __fsCommit(rd,wr))return out}throw Error('contention')}};
const firestore=()=>db;firestore.FieldValue={serverTimestamp:()=>'TS'};return{initializeApp(){},auth,firestore}})();`;
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = root + (u === '/' ? 'index.html' : u.slice(1)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await PW.chromium.launch({...(process.env.CHROMIUM || process.env.CHROME ? {executablePath: process.env.CHROMIUM || process.env.CHROME} : {}), args: ['--no-sandbox']});
  const store = new Map(), get = p => store.get(p) || {d: null, v: 0}, put = (p, d, m) => { const c = get(p); store.set(p, {d: m ? {...(c.d || {}), ...d} : d, v: c.v + 1}); };
  const cloud = () => JSON.parse(get(CLOUD).d.state), errs = [];
  const json = (route, body) => route.fulfill({body: JSON.stringify(body), contentType: 'application/json', headers: {'access-control-allow-origin': '*'}});
  const mk = async (vp, mobile, seed) => {
    const ctx = await br.newContext({viewport: vp, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block'}), page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e)));
    await page.exposeFunction('__fsGet', p => get(p)); await page.exposeFunction('__fsSet', (p, d, m) => put(p, d, m));
    await page.exposeFunction('__fsCommit', (rd, wr) => { for (const k of Object.keys(rd)) if (get(k).v !== rd[k]) return false; for (const [p, d, m] of wr) put(p, d, m); return true; });
    await page.route('**/*', route => { const u = route.request().url(); if (u.includes('/vendor/firebase/')) return route.fulfill({body: u.includes('firebase-app-compat') ? FAKE : '', contentType: 'text/javascript'}); if (u.startsWith('http://localhost')) return route.continue(); if (u.includes('/klines')) return json(route, kl()); if (u.includes('/ticker/24hr')) return json(route, t24); return route.abort(); });
    await ctx.addInitScript(s => { try { localStorage.setItem('vortex_tour_done', '1'); localStorage.setItem('cct_last_uid', 'U1'); localStorage.setItem('cct_dev_acct', 'U1'); if (s && !localStorage.getItem('cct_mobile_v1_U1')) localStorage.setItem('cct_mobile_v1_U1', s); } catch {} }, seed || '');
    await require('./_quieto.js')(page); await page.goto(`http://localhost:${port}/?cct_debug=1`); await page.waitForFunction(() => window.CCT_DEBUG); await wait(2500);
    page.st = () => page.evaluate(() => JSON.parse(JSON.stringify(CCT_DEBUG.state)));
    page.tab = id => page.evaluate(i => { CCT_DEBUG.switchTab(i); }, id);
    page.draw = (id, p) => page.evaluate(([i, q]) => { const D = CCT_DEBUG; D.setDrawings([...D.getDrawings().filter(d => d.id !== i), {id: i, type: 'horizontal', a: {t: Date.now(), p: q}}]); }, [id, p]);
    page.erase = id => page.evaluate(i => { const D = CCT_DEBUG; D.setDrawings(D.getDrawings().filter(d => d.id !== i)); }, id);
    page.ids = () => page.evaluate(() => CCT_DEBUG.getDrawings().map(d => d.id).sort().join(','));
    page.ind = (k, v) => page.evaluate(([a, b]) => { CCT_DEBUG.state.indicators[a] = b; CCT_DEBUG.save(); }, [k, v]);
    page.on2 = () => page.evaluate(() => Object.keys(CCT_DEBUG.state.indicators).filter(k => CCT_DEBUG.state.indicators[k]).sort().join(','));
    return page;
  };
  const cfg = (...on) => ({indicators: Object.fromEntries(['volume', 'ema20', 'rsi', 'macd', 'atr', 'derivs'].map(k => [k, on.includes(k)])), stdParams: {}, stdHide: {}, pine: [], novaParams: {}, novaSaved: null});
  const seed = {rev: Date.now() - 1e6, symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], symbol: 'BTCUSDT', interval: '1h', ctype: 'candles', indicators: cfg('volume', 'ema20').indicators, tab: 'taba', tabRev: 5, listRev: 5, wlists: [{id: 'l1', name: 'Cripto', emo: '🪙', symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT'], groups: [], symGroup: {}, symColor: {}}, {id: 'l2', name: 'Otra', emo: '📈', symbols: ['XRPUSDT'], groups: [], symGroup: {}, symColor: {}}], wlCur: 'l1', groups: [{id: 'g1', name: 'Uno'}], symGroup: {ETHUSDT: 'g1'},
    alerts: [{id: 'al1', symbol: 'BTCUSDT', price: 9e5, dir: 'up', on: true}], ui: {favs: ['trend'], panes: {pc: {paneH: {rsi: 120}, sizeAt: 5}}}, drawings: {BTCUSDT: [{id: 'd0', type: 'horizontal', a: {t: Date.now(), p: 1200}}]},
    tabs: [{id: 'taba', s: 'BTCUSDT', i: '1h', c: 'candles', dk: '', cfg: cfg('volume', 'ema20')}, {id: 'tabb', s: 'ETHUSDT', i: '4h', c: 'candles', dk: 'tabb', cfg: cfg('volume', 'macd')}, {id: 'tabc', s: 'BTCUSDT', i: '1d', c: 'candles', dk: 'tabc', cfg: cfg('volume', 'atr')}]};
  put(CLOUD, {state: JSON.stringify(seed), stateZ: '', updatedAt: 'TS'});
  const A = await mk({width: 1440, height: 900}, false), B = await mk({width: 412, height: 860}, true), T = 3200;
  ok(cloud().symbols.join() === seed.symbols.join() && (await A.st()).symbols.join() === seed.symbols.join(), 'un aparato nuevo recibe la cuenta tal cual, sin meterle sus valores de fábrica · ' + cloud().symbols + ' / ' + (await A.st()).symbols);
  // 1) cada aparato, su pestaña
  await A.tab('tabb'); await wait(T); let a = await A.st(), b = await B.st();
  ok(a.tab === 'tabb' && a.symbol === 'ETHUSDT', 'PC abre la pestaña ETH');
  ok(b.tab === 'taba' && b.symbol === 'BTCUSDT' && b.interval === '1h', `el celular sigue en su pestaña BTC (${b.tab} ${b.symbol} ${b.interval})`);
  await B.tab('tabc'); await wait(T); a = await A.st(); ok(a.tab === 'tabb' && a.symbol === 'ETHUSDT', `el celular abre otra y la PC no se mueve (${a.tab} ${a.symbol})`);
  // 2) los indicadores no se mezclan
  await Promise.all([A.ind('rsi', true), B.ind('ema20', true)]); await wait(T * 1.6);
  ok(await A.on2() === 'macd,rsi,volume', 'PC: solo los indicadores de su pestaña · ' + await A.on2()); ok(await B.on2() === 'atr,ema20,volume', 'celular: solo los de la suya · ' + await B.on2());
  await A.tab('tabc'); await wait(400); ok(await A.on2() === 'atr,ema20,volume', 'PC ve en esa pestaña lo que puso el celular · ' + await A.on2());
  await A.tab('taba'); await wait(400); ok(await A.on2() === 'ema20,volume', 'la pestaña que nadie tocó sigue igual · ' + await A.on2()); await wait(T);
  // 3) dibujar a la vez en la misma pestaña
  await B.tab('taba'); await wait(T); await Promise.all([A.draw('pc1', 1210), B.draw('cel1', 1220)]); await wait(T * 1.6);
  ok(await A.ids() === 'cel1,d0,pc1' && await B.ids() === 'cel1,d0,pc1', `dibujos hechos a la vez: quedan los dos (PC ${await A.ids()} · cel ${await B.ids()})`);
  await A.draw('pc2', 1230); await wait(1500); await B.draw('cel2', 1240); await wait(T * 1.6);
  ok(await A.ids() === 'cel1,cel2,d0,pc1,pc2' && await B.ids() === await A.ids(), `dibujos casi a la vez (PC ${await A.ids()} · cel ${await B.ids()})`);
  // 4) borrar en uno mientras el otro dibuja: lo borrado no regresa
  await Promise.all([A.erase('d0'), B.draw('cel3', 1250)]); await wait(T * 1.6);
  ok(await A.ids() === 'cel1,cel2,cel3,pc1,pc2' && await B.ids() === await A.ids(), `lo borrado no regresa (PC ${await A.ids()} · cel ${await B.ids()})`);
  // 5) Deshacer en la PC no borra lo que dibujó el celular
  await A.evaluate(() => document.body.dispatchEvent(new Event('pointerdown', {bubbles: true}))); await A.draw('pc3', 1260); await wait(T); await B.draw('cel4', 1270); await wait(T);
  await A.evaluate(() => document.getElementById('undoDraw').click()); await wait(T);
  ok(await A.ids() === 'cel1,cel2,cel3,cel4,pc1,pc2' && await B.ids() === await A.ids(), `Deshacer quita solo lo de la PC (PC ${await A.ids()} · cel ${await B.ids()})`);
  // 6) abrir un aparato con una copia vieja que guarda algo antes de conectarse
  const old = JSON.stringify({...seed, rev: seed.rev});
  const C = await mk({width: 412, height: 860}, true, old); await wait(1500); await C.context().close(); await wait(1000);
  ok(!(cloud().drawings.BTCUSDT || []).some(d => d.id === 'd0'), 'un aparato con copia vieja no revive lo que ya borraste');
  { const ctx = B.context(); await B.evaluate(() => { window.__net = false; }); await A.draw('pc4', 1280); await wait(T);
    await ctx.addInitScript(() => { window.__authMs = 2500; }); await B.reload(); await B.waitForFunction(() => window.CCT_DEBUG); await wait(500);
    await B.evaluate(() => CCT_DEBUG.save()); await wait(6500);
    ok((cloud().drawings.BTCUSDT || []).some(d => d.id === 'pc4'), 'un aparato que abre con copia vieja no pisa lo de la nube'); ok((await B.ids()).includes('pc4'), 'y recibe lo nuevo (' + await B.ids() + ')'); }
  // 7) llega un cambio de la nube con el dedo en el gráfico: no se pierde lo que se está dibujando
  { const bb = await A.evaluate(() => { const r = document.querySelector('#priceCanvas').getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height}; });
    await A.evaluate(() => CCT_DEBUG.pickTool('brush')); await A.mouse.move(bb.x + bb.w * .4, bb.y + bb.h * .35); await A.mouse.down(); await A.mouse.move(bb.x + bb.w * .45, bb.y + bb.h * .3, {steps: 5});
    await B.draw('cel5', 1290); await wait(2600); await A.mouse.move(bb.x + bb.w * .5, bb.y + bb.h * .35, {steps: 5}); await A.mouse.up(); await A.evaluate(() => CCT_DEBUG.cancelTool()); await wait(T * 1.6);
    const n = await A.evaluate(() => CCT_DEBUG.getDrawings().filter(d => d.type === 'brush').length), ids = await A.ids(); ok(n === 1 && ids.includes('cel5'), `el trazo se conserva y llega lo del celular (${n} trazo · ${ids})`); }
  // 8) cerrar una pestaña en un aparato
  await A.tab('tabb'); await wait(T); await B.evaluate(() => { const x = document.querySelector('[data-tab-x="tabc"]'); x.click(); }); await wait(T); a = await A.st();
  ok(!a.tabs.some(t => t.id === 'tabc') && a.tab === 'tabb' && await A.on2() === 'macd,rsi,volume', `cerrar una pestaña en el celular no cambia la de la PC (${a.tab} · ${await A.on2()})`);
  // 9) listas de seguimiento, sin conexión, scripts y un aparato con la versión anterior
  await Promise.all([A.evaluate(() => { CCT_DEBUG.state.symbols.push('LINKUSDT'); CCT_DEBUG.save(); }), B.evaluate(() => { const S = CCT_DEBUG.state; S.symbols = S.symbols.filter(x => x !== 'SOLUSDT'); CCT_DEBUG.save(); })]); await wait(T * 1.6);
  const sy = [(await A.st()).symbols, (await B.st()).symbols].map(x => x.slice().sort().join()); ok(sy[0] === 'BTCUSDT,ETHUSDT,LINKUSDT' && sy[1] === sy[0], 'Mi seguimiento: agregar en uno y quitar en otro · ' + sy.join(' / '));
  await B.context().setOffline(true); await B.evaluate(() => { window.__net = false; }); await B.draw('off1', 1300); await B.erase('cel1'); await A.tab('taba'); await A.draw('pc6', 1310); await wait(T);
  await B.evaluate(() => { window.__net = true; }); await B.context().setOffline(false); await wait(T * 1.6); const oa = await A.ids(), ob = await B.ids(); ok(oa === ob && oa.includes('off1') && oa.includes('pc6') && !oa.includes('cel1'), `lo hecho sin conexión se suma al volver (PC ${oa} · cel ${ob})`);
  await Promise.all([A.evaluate(() => { CCT_DEBUG.addScript('//@version=5\nindicator("Uno")\nplot(close)'); }), B.evaluate(() => { CCT_DEBUG.addScript('//@version=5\nindicator("Dos")\nplot(open)'); })]); await wait(T * 1.6);
  const sc = await Promise.all([A, B].map(p => p.evaluate(() => CCT_DEBUG.userScripts().map(x => x.name).sort().join()))); ok(sc[0] === 'Dos,Uno' && sc[1] === sc[0], 'scripts agregados a la vez: quedan los dos · ' + sc.join(' / '));
  { const o = cloud(); o.tab = 'tabb'; o.symbol = 'ETHUSDT'; o.interval = '4h'; o.indicators = {...cfg('volume', 'macd', 'atr').indicators}; o.rev = Math.max(Date.now(), o.rev + 1); put(CLOUD, {state: JSON.stringify(o), stateZ: '', updatedAt: 'TS'}); await wait(T); a = await A.st(); // la versión anterior escribe lo visible y deja vieja la copia de la pestaña
    ok(a.tab === 'taba' && a.symbol === 'BTCUSDT' && await A.on2() === 'ema20,volume', 'un aparato con la versión anterior no cambia tu pestaña'); await A.tab('tabb'); ok(await A.on2() === 'atr,macd,volume', 'y su cambio llega a la pestaña correcta · ' + await A.on2()); }
  await B.tab('tabb'); await A.evaluate(() => CCT_DEBUG.selectSymbol('SOLUSDT')); await wait(T); ok((await B.st()).symbol === 'SOLUSDT', 'en la misma pestaña, la moneda sí se comparte');
  for (const p of [A, B]) ok(await p.evaluate(() => { const n = CCT_DEBUG.syncNorm(CCT_DEBUG.state); return CCTSync.eq(CCTSync.base(n), CCTSync.base(CCT_DEBUG.syncNorm(n))); }), 'la limpieza del estado es estable');
  // 10) mientras nadie toca nada, no hay guardados en cadena
  await wait(2000); const v0 = get(CLOUD).v; await wait(5000); ok(get(CLOUD).v === v0, `en reposo no se suben cambios sin parar (${get(CLOUD).v - v0})`);
  a = await A.st(); b = await B.st(); const same = k => JSON.stringify(a[k]) === JSON.stringify(b[k]); ok(same('drawings'), 'los dos aparatos terminan con los mismos dibujos');
  ok(!errs.length, 'sin errores ' + errs.slice(0, 3).join(' | '));
  await br.close(); srv.close(); process.exit(fail);
})().catch(e => { console.error(e); process.exit(2); });
