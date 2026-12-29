// Tablet y celular: la ventana de Indicadores sale centrada y la hoja del simulador no la tapa (ni al menú de herramientas); al cerrarlas, la hoja regresa. Uso: node tests/e2e/ventanas-tablet.js [estilo]
const go = require('./_vx.js'), style = process.argv[2] || 'clasico'; let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok   ' : 'FALLA', n, x); };
(async () => {
  for (const [kind, vp, n] of [['tab', {width: 1180, height: 820}, 'tablet acostada'], ['tab', {width: 820, height: 1180}, 'tablet parada'], ['movil', {width: 390, height: 844}, 'celular']]) {
    const a = await go({vp, kind, style}), p = a.page, W = ms => p.waitForTimeout(ms), click = s => p.evaluate(s => document.querySelector(s).click(), s);
    const sim = () => p.evaluate(() => { const e = document.querySelector('.gz-dock.gz-sheet'); return !!e && !e.hidden && e.getBoundingClientRect().top < innerHeight - 40; });
    const es = async v => { for (let i = 0; i < 25; i++) { if (await sim() === v) return true; await W(200); } return false; }; // espera a que termine de moverse (WebKit en una máquina virtual va lento)
    await p.evaluate(() => CCT_switchView('chartView')); await W(900); await p.evaluate(() => CCTSim.open()); await W(900); await p.evaluate(() => [...document.querySelectorAll('.gz-dlg button')].find(x => /Despegar/.test(x.textContent)).click()); await W(2200); ok(n + ': simulador abierto', await es(true));
    await click('[data-panel="indicators"]'); await W(900); const r = await p.evaluate(() => { const q = document.querySelector('#sheet').getBoundingClientRect(); return [Math.round(q.left), Math.round(innerWidth - q.right)]; }); ok(n + ': Indicadores centrada', Math.abs(r[0] - r[1]) <= 1, r.join(' / ')); ok(n + ': el simulador no la tapa', await es(false));
    await click('#sheetBackdrop'); await W(900); ok(n + ': al cerrarla regresa', await es(true));
    await click('#moreBtn'); await W(800); ok(n + ': tampoco tapa las herramientas', await es(false)); await click('#moreBtn'); await W(800); ok(n + ': y regresa', await es(true));
    await p.evaluate(() => CCT_switchView('aiView')); await W(900); ok(n + ': sección que no está en la barra, sin marca encima de otra', await p.evaluate(() => { const b = document.querySelector('#tabDock .td-bub'), o = document.querySelector('#tabDock .td-btn.on'); if (!b || +getComputedStyle(b).opacity < .05) return true; if (!o || !o.getClientRects().length) return false; return Math.abs(b.getBoundingClientRect().top - o.getBoundingClientRect().top) <= 1; }));
    ok(n + ': sin errores', !a.errs.length, a.errs.join(' | ')); await a.close();
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FALLA', e.message.slice(0, 400)); process.exit(1); });
