/* «Desarrollador» en el menú de la cuenta: solo con la cuenta del creador. Usa la comprobación real de plans.js con una base de datos simulada (nada sale a la red).
   node tests/e2e/perfil-desarrollador.js [pc|tab|movil] [estilo] [claro]   SHOTS=carpeta */
const go = require('./_vx.js'), kind = process.argv[2] || 'pc', style = process.argv[3] || 'clasico', light = process.argv[4] === 'claro' ? 1 : 0, S = process.env.SHOTS; let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok   ' : 'FALLA', n, c ? '' : x); };
const VP = {pc: {width: 1440, height: 900}, tab: {width: 1180, height: 820}, movil: {width: 390, height: 844}}[kind];
(async () => { const a = await go({vp: VP, kind, style, light, hook: true}), p = a.page, W = ms => p.waitForTimeout(ms), foto = async k => { if (S) await p.screenshot({path: `${S}/perfil-${kind}-${style}${light ? '-claro' : ''}-${k}.png`}); };
  const boton = kind === 'pc' ? '#rrAccount' : kind === 'tab' ? '#tabDock [data-a="acct"]' : '#accountBtn', toca = s => kind === 'pc' ? p.locator(s).first().click({timeout: 6000}) : p.locator(s).first().tap({timeout: 6000});
  // entra una cuenta: `by` es lo que contesta el servidor en plans/{uid}
  const entra = async (uid, by) => { await a.run(o => { const U = {uid: o.uid, displayName: 'Cuenta de prueba', email: 'prueba@ejemplo.com'}; window.firebase = window.firebase || {}; firebase.firestore = () => ({doc: () => ({get: async () => ({exists: !!o.by, data: () => ({by: o.by})})})}); fbUser = U; document.body.classList.add('signed-in'); renderAccount(); return CCTPlans.setUser(U); }, {uid, by}); await W(500); await p.evaluate(() => document.querySelectorAll('.pl-ov,.vw-ov,.vt-ov').forEach(e => e.remove())); };
  const cierra = async () => { await p.keyboard.press('Escape'); await W(200); };
  ok('la barra ya no tiene el botón de desarrollador', await p.evaluate(() => !document.querySelector('#rrDev, .right-rail [data-side="devView"], #tabDock [data-v="devView"]')));
  // otra persona
  await entra('persona1', ''); await toca(boton); await W(400); ok('otra cuenta: el menú abre con su plan', /Tu plan/.test(await p.textContent('.acct-menu')) && /Gratis/.test(await p.textContent('.acct-menu')));
  ok('otra cuenta: «Desarrollador» no existe', await p.evaluate(() => !document.querySelector('.am-dev, [data-dev-open]') && !/Desarrollador/.test(document.querySelector('.acct-menu').textContent))); await foto('otra'); await cierra();
  ok('otra cuenta: tampoco se abre llamándolo directo', await p.evaluate(() => { CCT_switchView('devView'); return document.body.dataset.side !== 'devView' && !document.getElementById('devView').classList.contains('active'); }));
  await entra('persona2', 'bingx'); await toca(boton); await W(400); ok('otra cuenta con plan del servidor: tampoco', !await p.locator('.am-dev').count()); await cierra();
  // el creador
  await entra('creador1', 'creador'); await toca(boton); await W(400);
  if (kind === 'movil') { ok('celular: no sale (el panel es de PC y tablet)', !await p.locator('.am-dev').count()); await foto('creador'); }
  else {
    ok('creador: el botón sale justo debajo de «Tu plan»', await p.evaluate(() => { const d = document.querySelector('.am-dev'), q = d && d.previousElementSibling; return !!q && /Tu plan/.test(q.textContent); }));
    ok('nada se corta ni se sale', await p.evaluate(() => { const m = document.querySelector('.acct-menu').getBoundingClientRect(); return m.top >= 0 && m.bottom <= innerHeight && m.right <= innerWidth && m.left >= 0 && [...document.querySelectorAll('.am-dev, .am-dev *')].every(e => { const r = e.getBoundingClientRect(); return r.left >= m.left && r.right <= m.right && e.scrollWidth <= e.clientWidth + 1 || e.closest('svg'); }); }));
    await foto('creador'); await toca('.am-dev'); await W(700);
    ok('abre el panel y cierra el menú', await p.evaluate(() => !document.querySelector('.acct-menu') && document.getElementById('devView').getClientRects().length > 0)); ok('la cuenta queda marcada en la barra', await p.evaluate(k => document.querySelector(k === 'pc' ? '#rrAccount' : '#tabDock [data-a="acct"]').classList.contains(k === 'pc' ? 'active' : 'on'), kind));
    await p.waitForFunction(() => !document.getElementById('devZone').hidden, null, {timeout: 6000}).catch(() => {}); ok('el panel trae su contenido', await p.isVisible('#devZone .pv-box')); await foto('panel');
    // viendo la app como otro plan: igual que un cliente; al salir vuelve
    await p.evaluate(() => CCTPlans.setPreview('plus')); await W(500); await toca(boton); await W(400); ok('vista previa de un plan: el botón se esconde', !await p.locator('.am-dev').count()); await p.evaluate(() => CCTPlans.setPreview('')); await W(300); ok('al salir de la vista previa vuelve, sin cerrar el menú', await p.locator('.am-dev').count() === 1); await cierra();
    // cambia a otra cuenta con el panel abierto
    await p.evaluate(() => CCT_switchView('devView')); await W(300); await entra('persona3', ''); await W(600); ok('al cambiar de cuenta, el panel se cierra', await p.evaluate(() => !document.getElementById('devView').getClientRects().length)); await toca(boton); await W(300); ok('y el botón ya no está', !await p.locator('.am-dev').count()); await cierra();
  }
  ok('sin errores', !a.errs.length, a.errs.join(' | ')); await a.close(); process.exit(bad ? 1 : 0); })().catch(e => { console.log('FALLA', e.message.slice(0, 600)); process.exit(1); });
