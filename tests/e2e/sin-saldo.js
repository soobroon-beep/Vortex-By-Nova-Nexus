/* La barra de saldo de abajo del gráfico ya no existe (él la quitó, 31 dic 2026): no sale, no pregunta al conectar el exchange y nada quedó suelto.
   El saldo se ve en Nexus Lens y mantiene al día el capital de la calculadora de riesgo. Exchange FALSO: nada sale a la red.
   node tests/e2e/sin-saldo.js [pc|tab|movil] [estilo] [claro]   (SHOTS=carpeta guarda capturas) */
const go = require('./_vx.js'), A = process.argv, kind = ['tab', 'movil'].find(k => A.includes(k)) || 'pc', style = ['minimal', 'espacial'].find(s => A.includes(s)) || 'clasico', light = A.includes('claro');
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok   ' : 'FALLA', n, c ? '' : x); };
const pre = () => { let X; window.__ex = []; Object.defineProperty(window, 'CCTExchange', {configurable: true, get: () => X, set: v => { const on = v.onChange; v.onChange = f => { window.__ex.push(f); return on(f); }; X = v; }}); };
(async () => {
  const a = await go({vp: kind === 'pc' ? {width: 1600, height: 950} : kind === 'tab' ? {width: 1180, height: 820} : {width: 390, height: 844}, kind, style, light, pre, hook: true}), p = a.page, W = ms => p.waitForTimeout(ms);
  const user = async () => { await p.evaluate(async () => { firebase.firestore = () => ({doc: () => ({get: async () => ({exists: false, data: () => ({})})})}); await CCTPlans.setUser({uid: 'usuarioPrueba123', email: 'a@ejemplo.com'}); document.querySelectorAll('[data-pl-close]').forEach(b => b.click()); document.querySelectorAll('.pl-gift-ov,.eco-nov,.vw-ov').forEach(e => e.remove()); }); };
  const eq = v => a.run(v => { const s = {equity: v, free: v * .6, positions: [], orders: [], at: Date.now(), err: ''}; Object.assign(CCTExchange, {connected: () => true, info: () => ({id: 'bingx', name: 'BingX', market: 'swap', trade: false}), snap: () => s, history: async () => []}); fbUser = {uid: 'usuarioPrueba123'}; lastRemote = lastRemote || '{}'; for (const f of __ex) f(s); }, v);
  const cap = async () => { await a.run(() => openRisk(null)); await W(250); const v = await p.inputValue('#rkCap'); await p.click('.rk-x'); await W(350); return v; };
  await user(); await a.run(() => switchView('chartView')); await W(600);
  ok('la barra de saldo no existe', await p.evaluate(() => !document.querySelector('#stAcct, #acctBar, [data-acct-bar], [data-acct-open]')));
  if (kind === 'pc') ok('abajo del gráfico queda lo demás, en orden y sin encimarse', await p.evaluate(() => { const v = [...document.querySelectorAll('#chartStatus>*')].filter(e => e.getClientRects().length); return ['rrDiscord', 'shareBtn', 'stSim'].every((id, i) => v[i].id === id) && v.some(e => e.matches('.st-mkt')) && v.every((e, i) => !i || e.getBoundingClientRect().left >= v[i - 1].getBoundingClientRect().right - .5) && v[0].getBoundingClientRect().left - document.querySelector('#chartStatus').getBoundingClientRect().left < 24; }));
  /* Cuenta nueva: conecta su exchange */
  await a.run(() => { state.acct = sanAcct(null); state.risk = sanRisk(null); }); await eq(1234.56); await W(400);
  ok('al conectar el exchange no sale ninguna pregunta', await p.evaluate(() => !document.querySelector('.ex-ask, .acct-pop'))); ok('su saldo llega a la calculadora de riesgo', parseFloat(await cap()) === 1234.56, await cap());
  ok('sin guardar nada que no aceptó', await a.run(() => !state.acct.start && !state.acct.cur));
  /* Quien ya la tenía configurada conserva lo suyo y su saldo sigue al día */
  await a.run(() => { state.acct = sanAcct({start: 1000, cur: 1100, auto: true, ex: 'yes'}); }); await eq(1500.25); ok('quien la usaba: su capital inicial se conserva y el saldo sigue al día', await a.run(() => state.acct.start === 1000 && state.acct.cur === 1500.25 && state.acct.ex === 'yes')); ok('y la calculadora lo usa', parseFloat(await cap()) === 1500.25, await cap());
  await a.run(() => { state.acct = sanAcct({start: 800, cur: 900, auto: false, ex: 'no'}); }); await eq(2000); ok('quien dijo que no: no se toca lo que escribió', await a.run(() => state.acct.cur === 900));
  await a.run(() => { state.risk = sanRisk({...state.risk, cap: 300}); }); ok('un capital escrito a mano en la calculadora manda', parseFloat(await cap()) === 300, await cap());
  /* Nexus Lens enseña el saldo */
  await eq(1500.25); await a.run(() => switchView('lensView')); await W(1200); { const t = await p.evaluate(() => (document.querySelector('#lensView .ln-hero') || {textContent: ''}).textContent); ok('Nexus Lens muestra tu saldo y lo disponible', /1,500\.25/.test(t) && /900\.15/.test(t), t.slice(0, 200)); }
  if (process.env.SHOTS) await p.screenshot({path: `${process.env.SHOTS}/sin-saldo-${kind}-${style}${light ? '-claro' : ''}.png`});
  ok('sin errores', !a.errs.length, a.errs.join(' | ')); console.log(bad ? `${bad} fallas` : 'todo bien'); await a.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
