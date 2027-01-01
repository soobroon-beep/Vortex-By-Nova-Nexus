/* Prueba e2e: recuento del año (recap.js) con PC y celular abiertos a la vez en la misma cuenta (Firestore simulado).
   Cada aparato cuenta lo suyo, la cuenta los junta, una app con la versión anterior no lo borra, y sin sesión no se cuenta nada.
   Uso: node tests/e2e/recuento.js   ·   VIEJA=archivo usa otro prefs-sync.js como «versión anterior» */
let PW; try { PW = require('playwright-core'); } catch { PW = require('playwright'); }
const http = require('http'), fs = require('fs'), path = require('path'), root = path.resolve(__dirname, '..', '..') + '/', R = require('../../recap.js');
const mime = {'.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2'};
const kl = () => Array.from({length: 300}, (_, i) => { const t = Math.floor(Date.now() / 36e5) * 36e5 - (299 - i) * 36e5, p = 1200 + Math.sin(i / 9) * 90 + i * .3; return [t, p, p + 25, p - 25, p + (i % 3 - 1) * 8, 100, t + 3599e3]; });
const t24 = ['BTC', 'ETH', 'SOL'].map((b, i) => ({symbol: b + 'USDT', lastPrice: String(1300 - i * 100), priceChangePercent: '4.06', quoteVolume: String(9e9 - i)}));
const PREFS = 'users/U1/data/prefs', wait = ms => new Promise(r => setTimeout(r, ms)), YEAR = new Date().getFullYear();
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
  /* la versión anterior no conoce vx_recap: se le quita a prefs-sync.js y no carga recap.js */
  const vieja = process.env.VIEJA ? fs.readFileSync(process.env.VIEJA, 'utf8') : fs.readFileSync(root + 'prefs-sync.js', 'utf8').replace(", 'vx_recap']", ']').replace(/vx_recap: [^\n]*\n/, '');
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]), f = root + (u === '/' ? 'index.html' : u.slice(1)); fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', mime[path.extname(f)] || 'text/plain'); r.end(d); }); });
  await new Promise(r => srv.listen(0, r)); const port = srv.address().port;
  const br = await PW.chromium.launch({...(process.env.CHROMIUM || process.env.CHROME ? {executablePath: process.env.CHROMIUM || process.env.CHROME} : {}), args: ['--no-sandbox']});
  const store = new Map(), errs = [], get = p => store.get(p) || {d: null, v: 0}, put = (p, d, m) => { const c = get(p); store.set(p, {d: m ? {...(c.d || {}), ...d} : d, v: c.v + 1}); };
  const json = (route, body) => route.fulfill({body: JSON.stringify(body), contentType: 'application/json', headers: {'access-control-allow-origin': '*'}}), sum = () => R.summary(YEAR, R.parse(((get(PREFS).d || {}).v || {}).vx_recap || ''));
  const mk = async (vp, mobile, o = {}) => {
    const ctx = await br.newContext({viewport: vp, screen: vp, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block'}), page = await ctx.newPage(); page.on('pageerror', e => errs.push(String(e)));
    await page.exposeFunction('__fsGet', p => get(p)); await page.exposeFunction('__fsSet', (p, d, m) => put(p, d, m)); await page.exposeFunction('__fsCommit', (rd, wr) => { for (const k of Object.keys(rd)) if (get(k).v !== rd[k]) return false; for (const [p, d, m] of wr) put(p, d, m); return true; });
    await page.route('**/*', route => { const u = route.request().url(); if (o.old && u.endsWith('/recap.js')) return route.fulfill({body: '', contentType: 'text/javascript'}); if (o.old && u.endsWith('/prefs-sync.js')) return route.fulfill({body: vieja, contentType: 'text/javascript'});
      if (u.includes('/vendor/firebase/')) return route.fulfill({body: u.includes('firebase-app-compat') ? (o.anon ? FAKE.replace('f(user)', 'f(null)') : FAKE) : '', contentType: 'text/javascript'}); if (u.startsWith('http://localhost')) return route.continue(); if (u.includes('/klines')) return json(route, kl()); if (u.includes('/ticker/24hr')) return json(route, t24); return route.abort(); });
    await ctx.addInitScript(a => { try { localStorage.setItem('vortex_tour_done', '1'); if (!a) { localStorage.setItem('cct_last_uid', 'U1'); localStorage.setItem('cct_dev_acct', 'U1'); } } catch {} }, !!o.anon);
    await require('./_quieto.js')(page); await page.goto(`http://localhost:${port}/?cct_debug=1`); await page.waitForFunction(() => window.CCT_DEBUG); await wait(2500); page.ctx = ctx;
    page.mine = () => page.evaluate(() => JSON.parse(localStorage.getItem('vx_recap') || 'null')); return page;
  };
  const A = await mk({width: 1440, height: 900}, false), B = await mk({width: 412, height: 860}, true);
  await A.evaluate(() => { CCTRecap.add('al'); CCTRecap.add('dr', 'trend'); }); await B.evaluate(() => CCTRecap.add('dr', 'brush'));
  if (await B.evaluate(() => { const b = document.querySelector('[data-view=chartView]'); if (b) b.click(); return !!b; })) await wait(300);
  await wait(16000); const clicks = get(PREFS).v;
  ok(await A.evaluate(() => CCTRecap.keep(false)) && get(PREFS).v === clicks, 'guardar cada 30 s se queda en el aparato, sin escribir en la nube');
  await Promise.all([A.evaluate(() => CCTRecap.keep(true)), B.evaluate(() => CCTRecap.keep(true))]); await wait(5000);
  let s = sum(); ok(s && Object.keys(R.parse(get(PREFS).d.v.vx_recap).y[YEAR]).length === 2, 'la cuenta tiene la parte de los dos aparatos');
  ok(s.seconds >= 25 && s.seconds <= 90, `suma el tiempo de los dos (${s.seconds} s)`); ok(s.symbols.length >= 1 && s.tfs.length >= 1 && s.indicators.length >= 1, `activo, temporalidad e indicadores: ${s.symbols[0]} · ${s.tfs[0]} · ${s.indicators.map(x => x[0]).join()}`);
  ok(s.counts.dr === 2 && s.counts.al === 1 && s.counts.op === 2, 'dibujos, alertas y aperturas ' + JSON.stringify(s.counts)); ok(s.devices.length === 2, 'tipo de aparato ' + JSON.stringify(s.devices)); ok(s.sections.length >= 1, 'secciones ' + JSON.stringify(s.sections));
  ok(JSON.stringify(await A.mine()) === JSON.stringify(await B.mine()), 'los dos aparatos quedan con el mismo texto'); const v0 = get(PREFS).v; await wait(6000); ok(get(PREFS).v === v0, 'y dejan de escribir: nadie se queda repitiendo');
  /* un dibujo de verdad */
  const n0 = s.counts.dr; await A.mouse.move(600, 400); await A.evaluate(() => CCT_DEBUG.pickTool('horizontal')); await wait(400); await A.mouse.click(620, 420); await wait(700); await A.evaluate(() => CCTRecap.keep(true)); await wait(1500); s = sum(); ok(s.counts.dr === n0 + 1, 'dibujar en el gráfico cuenta uno · ' + s.counts.dr + ' ' + JSON.stringify(s.tools));
  /* una app con la versión anterior guarda sus ajustes: el recuento sigue ahí */
  const V = await mk({width: 1280, height: 800}, false, {old: true}), before = get(PREFS).d.v.vx_recap, pv = get(PREFS).v; await V.evaluate(() => localStorage.setItem('cct_news_tab', 'x' + Date.now())); await wait(4500);
  ok(get(PREFS).v > pv && R.summary(YEAR, R.parse(get(PREFS).d.v.vx_recap)).seconds >= R.summary(YEAR, R.parse(before)).seconds, 'una versión anterior guarda sus ajustes sin borrar el recuento'); await V.ctx.close();
  /* sin tocar la app: va aparte */
  const q0 = await A.evaluate(() => { const r = Date.now; window.__d = r; Date.now = () => r() + 11 * 6e4; return CCTRecap.summary().idle; }); await wait(11000); await A.evaluate(() => CCTRecap.keep(false)); ok(await A.evaluate(() => CCTRecap.summary().idle) > q0, 'más de 10 min sin tocarla: ese tiempo va aparte');
  await A.evaluate(() => { Date.now = window.__d; }); // al cerrar sesión se manda lo último
  await A.evaluate(async () => { CCTRecap.add('or'); await CCTRecap.flush(); }); await wait(300); ok(sum().counts.or === 1, 'antes de cerrar sesión se sube lo último');
  ok(!/1[23]\d\d\.\d|p@x|Prueba/.test(get(PREFS).d.v.vx_recap), 'sin precios, nombre ni correo');
  const X = await mk({width: 1440, height: 900}, false, {anon: true}); await wait(11000); await X.evaluate(() => CCTRecap.keep(true)); ok(await X.mine() === null, 'sin sesión no se guarda nada'); await X.ctx.close();
  ok(!errs.length, 'sin errores en la página ' + errs.slice(0, 3).join(' | ')); await br.close(); srv.close(); process.exit(fail);
})().catch(e => { console.log('FALLA · ' + String(e && e.stack || e).slice(0, 600)); process.exit(1); });
