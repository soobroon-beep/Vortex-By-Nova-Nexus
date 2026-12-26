/* Prueba e2e: Gravedad Cero con PC y celular abiertos a la vez en la misma cuenta (Firestore simulado). Capital, ganancias, pérdidas,
   reinicios y cuenta elegida llegan en vivo al otro aparato, con su aviso; sin conexión se guarda y se manda después; nunca vuelve a pedir el capital.
   Uso: node tests/e2e/simulador-dos-aparatos.js   (CHROMIUM o CHROME = navegador) */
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
    await page.goto(`http://localhost:${port}/?cct_debug=1`); await page.waitForFunction(() => window.CCT_DEBUG); await wait(2500);
    page.st = () => page.evaluate(() => JSON.parse(JSON.stringify(CCT_DEBUG.state)));
    page.tab = id => page.evaluate(i => { CCT_DEBUG.switchTab(i); }, id);
    page.draw = (id, p) => page.evaluate(([i, q]) => { const D = CCT_DEBUG; D.setDrawings([...D.getDrawings().filter(d => d.id !== i), {id: i, type: 'horizontal', a: {t: Date.now(), p: q}}]); }, [id, p]);
    page.erase = id => page.evaluate(i => { const D = CCT_DEBUG; D.setDrawings(D.getDrawings().filter(d => d.id !== i)); }, id);
    page.ids = () => page.evaluate(() => CCT_DEBUG.getDrawings().map(d => d.id).sort().join(','));
    page.ind = (k, v) => page.evaluate(([a, b]) => { CCT_DEBUG.state.indicators[a] = b; CCT_DEBUG.save(); }, [k, v]);
    page.on2 = () => page.evaluate(() => Object.keys(CCT_DEBUG.state.indicators).filter(k => CCT_DEBUG.state.indicators[k]).sort().join(','));
    return page;
  };

  const PREFS = 'users/U1/data/prefs', shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({path: `${process.env.SHOTS}/s-${n}.png`}); };
  const prep = async p => { await p.evaluate(() => { localStorage.setItem('cct_nov_gz', '1'); document.querySelectorAll('.vw-ov [data-wl=close],.gz-novb [data-no]').forEach(x => x.click()); document.querySelectorAll('.bottom-nav [data-view=chartView]').forEach(x => x.click()); window.__say = []; new MutationObserver(m => m.forEach(r => r.addedNodes.forEach(n => { if (n.classList && n.classList.contains('gz-note')) setTimeout(() => __say.push(n.innerText.replace(/\s*\n\s*/g, ' | ')), 900); }))).observe(document.body, {childList: true, subtree: true}); }); };
  const st = p => p.evaluate(() => { const a = CCTSim._.A(), E = CCTSimEngine; return {id: a.id, n: a.name, start: a.start, bal: +E.bal(a).toFixed(2), pos: a.pos.length, hist: a.hist.length, acc: CCTSim._.S.acc.length, say: (window.__say || []).splice(0)}; });
  const trade = (p, k, frac) => p.evaluate(([k]) => { const X = CCTSim._; X.submit(1); const q = X.A().pos[0], P = q.entry * k; CCTSim.tick(q.sym, P, P, P); CCTSim.act(q.id, 'pos', 'x'); }, [k]);
  const same = (a, b) => a.bal === b.bal && a.hist === b.hist && a.pos === b.pos && a.start === b.start && a.id === b.id, sh = x => `${x.n} $${x.bal} · ${x.hist} cerradas · ${x.pos} abiertas`;
  const A = await mk({width: 1440, height: 900}, false), B = await mk({width: 412, height: 860}, true); await prep(A); await prep(B); await wait(1500);
  // 1) la PC empieza con $5,000 → el celular la recibe sin volver a pedir capital
  await A.evaluate(() => CCTSim.open()); await A.waitForSelector('.gz-intro'); await A.click('.gz-intro [data-am="5000"]'); await A.click('.gz-intro [data-ok]'); await wait(3800); let a = await st(A), b = await st(B);
  ok(b.start === 5000 && b.bal === 5000, `el celular recibe el capital en vivo (${sh(b)})`); ok(/ya está aquí/.test(b.say.join()), 'y avisa: ' + b.say.join(' // ')); ok(!a.say.some(x => /otro dispositivo|ya está aquí/.test(x)), 'la PC no se avisa a sí misma'); await shot(B, 1);
  await B.evaluate(() => CCTSim.open()); await wait(1500); ok(!(await B.$('.gz-intro')), 'al abrir el simulador en el celular no vuelve a pedir capital');
  // 2) gana y pierde en la PC → el celular lo ve
  await trade(A, 1.02); await wait(1700); await shot(B, 2); await wait(1200); a = await st(A); b = await st(B); ok(a.bal > 5000 && same(a, b), `ganó en PC: PC ${sh(a)} = celular ${sh(b)}`); ok(/Ganaste en Long/.test(b.say.join()), 'aviso: ' + b.say.join(' // '));
  const kp = await B.evaluate(() => (document.querySelector('.gz-dock [data-k="eq"]') || {}).textContent); ok(kp && Math.abs(+kp.replace(/[^\d.]/g, '') - a.bal) < 1, 'el capital en la pantalla del celular: ' + kp);
  await trade(A, .97); await wait(2900); a = await st(A); b = await st(B); ok(same(a, b) && b.hist === 2, `perdió en PC: ${sh(b)}`); ok(/Perdiste en Long/.test(b.say.join()), 'aviso: ' + b.say.join(' // '));
  // 3) al revés: posición abierta en el celular aparece en la PC
  await B.evaluate(() => CCTSim._.submit(-1)); await wait(2900); a = await st(A); b = await st(B); ok(a.pos === 1 && same(a, b), `posición abierta en el celular, visible en PC (${sh(a)})`);
  await A.evaluate(() => { const q = CCTSim._.A().pos[0]; CCTSim.act(q.id, 'pos', 'x'); }); await wait(2900); a = await st(A); b = await st(B); ok(b.pos === 0 && same(a, b), `cerrada en PC, cerrada en el celular (${sh(b)})`);
  // 4) los dos a la vez
  await Promise.all([trade(A, 1.01), B.evaluate(() => { const X = CCTSim._; X.S; const t = Date.now(), E = CCTSimEngine; X.run(E.place(X.A(), {sym: 'SOLUSDT', side: 1, qty: 1, lev: 5, type: 'market'}, 1100, t)); X.run({ev: E.closePos(X.A(), X.A().pos.find(p => p.sym === 'SOLUSDT').id, 1150, 1, t)}); })]); await wait(5000); a = await st(A); b = await st(B); ok(same(a, b) && a.hist === 5, `operando a la vez no se pierde nada (PC ${sh(a)} · celular ${sh(b)})`);
  const v1 = get(PREFS).v; await wait(6000); ok(get(PREFS).v - v1 <= 1, `en reposo no se pelean por escribir (${get(PREFS).v - v1} escrituras en 6 s)`);
  // 5) sin conexión: se guarda y se manda al volver
  await B.evaluate(() => { window.__net = false; const g = CCTCloudPriv.get; window.__g = g; CCTCloudPriv.get = async () => { throw new Error('offline'); }; }); await trade(B, 1.03); await wait(2500); a = await st(A); b = await st(B); ok(a.hist === 5 && b.hist === 6, 'sin conexión, el celular guarda lo suyo'); await B.evaluate(() => { window.__net = true; CCTCloudPriv.get = window.__g; window.dispatchEvent(new Event('online')); }); await wait(3500); a = await st(A); b = await st(B); ok(same(a, b) && a.hist === 6, `al volver la conexión llega a la PC (${sh(a)})`);
  // 6) cuenta nueva y reinicio
  await B.evaluate(() => { const S = CCTSim._.S, n = CCTSimEngine.newAcct('Swing', 800); S.acc.push(n); S.cur = n.id; S.ct = Date.now(); CCTSim._.save(); }); await wait(3000); a = await st(A); ok(a.n === 'Swing' && a.bal === 800, `la cuenta elegida en el celular queda elegida en PC (${sh(a)})`);
  await A.evaluate(() => { const S = CCTSim._.S, x = S.acc[0], E = CCTSimEngine; S.cur = x.id; S.ct = Date.now(); Object.assign(x, E.newAcct(x.name, 2000, x.cfg, x.id), {gen: x.gen + 1, cu: Date.now()}); CCTSim._.save(); }); await st(B); await wait(3000); a = await st(A); b = await st(B); ok(same(a, b) && b.bal === 2000 && b.hist === 0, `reiniciada en PC → celular ${sh(b)}`); ok(/Reiniciaste/.test(b.say.join()), 'aviso: ' + b.say.join(' // ')); await shot(B, 3);
  // 7) aparato nuevo que abre el simulador de inmediato, y otro que lo tenía cerrado mientras ganabas
  const st0 = await B.context().storageState(); await B.context().close(); await trade(A, 1.02); await wait(1500);
  const D = await mk({width: 412, height: 860}, true); await prep(D); await D.evaluate(() => CCTSim.open()); await wait(1500); a = await st(A); const d = await st(D); ok(!(await D.$('.gz-intro')) && same(a, d), `aparato nuevo: entra con lo de tu cuenta (${sh(d)})`);
  await D.reload(); await D.waitForFunction(() => window.CCT_DEBUG); await wait(2500); ok(same(a, await st(D)), 'al recargar sigue igual');
  const url = D.url(); await D.goto('about:blank'); await trade(A, 1.02); await trade(A, 1.03); await wait(1500); await D.goto(url); const nw = await D.waitForFunction(() => /Se cerraron 2 operaciones/.test(document.body.innerText), null, {timeout: 15000}).then(() => 1, () => 0); await wait(600); await shot(D, 4); ok(nw && same(await st(A), await st(D)), `celular cerrado mientras ganabas: al abrir te lo dice (${sh(await st(D))})`);
  ok(!errs.length, 'sin errores ' + errs.join(' | ')); await br.close(); srv.close(); console.log(fail ? 'HAY FALLAS' : 'Todo bien'); process.exit(fail);
})().catch(e => { console.error(e); process.exit(1); });
