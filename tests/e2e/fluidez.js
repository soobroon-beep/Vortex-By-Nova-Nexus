// Mide la fluidez: cuánto trabaja el navegador y cuánto tarda cada cuadro al abrir, cerrar, mover… Uso: node tests/e2e/fluidez.js [pc|tab|movil] [clasico|minimal|espacial]
const go = require('./_vx.js'), kind = process.argv[2] || 'pc', style = process.argv[3] || 'clasico';
(async () => {
  const a = await go({vp: kind === 'pc' ? {width: 1440, height: 860} : {width: 390, height: 844}, kind, style}), p = a.page, c = await a.cx.newCDPSession(p); await c.send('Performance.enable'); await p.waitForTimeout(3000);
  const M = async () => Object.fromEntries((await c.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
  const meas = async (n, f, ms) => { await p.evaluate(() => { window.__lt = []; if (!window.__po) { window.__po = new PerformanceObserver(l => l.getEntries().forEach(e => __lt.push(Math.round(e.duration)))); __po.observe({entryTypes: ['longtask']}); } window.__fr = []; let t = performance.now(); window.__go = 1; const k = x => { __fr.push(x - t); t = x; if (window.__go) requestAnimationFrame(k); }; requestAnimationFrame(k); });
    const A = await M(), t0 = Date.now(); await f(); await p.waitForTimeout(ms); const B = await M(), s = (Date.now() - t0) / 1000, d = k => ((B[k] - A[k]) * 1000 / s).toFixed(0);
    const r = await p.evaluate(() => { window.__go = 0; const f = __fr.slice(1).sort((x, y) => x - y); return {lt: __lt, p50: f[f.length >> 1], p95: f[Math.floor(f.length * .95)], max: f.at(-1), n: f.length}; });
    console.log(n.padEnd(22), `ms/s: js ${d('ScriptDuration')} estilo ${d('RecalcStyleDuration')} layout ${d('LayoutDuration')} (n/s ${((B.LayoutCount - A.LayoutCount) / s).toFixed(0)} est ${((B.RecalcStyleCount - A.RecalcStyleCount) / s).toFixed(0)}) total ${d('TaskDuration')} | cuadro p50 ${r.p50?.toFixed(0)} p95 ${r.p95?.toFixed(0)} max ${r.max?.toFixed(0)} | largas ${r.lt.join(',')}`); };
  await meas('quieto', async () => {}, 4000);
  const box = await p.$eval('#priceCanvas', e => { const r = e.getBoundingClientRect(); return {x: r.left + r.width * .5, y: r.top + r.height * .45}; });
  const drag = async () => { await p.mouse.move(box.x, box.y); await p.mouse.down(); for (let i = 0; i < 50; i++) { await p.mouse.move(box.x - 100 * Math.sin(i / 8), box.y); await p.waitForTimeout(12); } await p.mouse.up(); };
  await meas('arrastrar gráfico', drag, 400);
  if (kind === 'pc') { await meas('ratón sobre gráfico', async () => { for (let i = 0; i < 60; i++) { await p.mouse.move(box.x - 150 * Math.sin(i / 9), box.y + 60 * Math.cos(i / 7)); await p.waitForTimeout(12); } }, 100);
    await meas('zoom rueda', async () => { for (let i = 0; i < 25; i++) { await p.mouse.wheel(0, i < 12 ? 120 : -120); await p.waitForTimeout(25); } }, 500);
    for (const v of ['newsView', 'settingsView', 'aiView', 'screenerView', 'codeView', 'watchView']) await meas('panel ' + v, () => p.click(`.right-rail [data-side="${v}"]`), 700);
  } else for (const v of ['watchView', 'newsView', 'aiView', 'screenerView', 'chartView']) await meas('vista ' + v, () => p.click(`.bottom-nav [data-view="${v}"]`), 700);
  await meas('abrir indicadores', () => p.evaluate(() => document.querySelector('[data-panel="indicators"]').click()), 800); await meas('cerrar', () => p.evaluate(() => document.querySelector('#sheetBackdrop').click()), 500);
  console.log(JSON.stringify(await p.evaluate(() => { const o = {}; for (const a of document.getAnimations()) { const e = a.effect && a.effect.target; if (!e || a.playState !== 'running') continue; const vis = e.checkVisibility ? e.checkVisibility() : true, k = (a.animationName || 'tr') + (vis ? '' : ' (oculta)'); (o[k] = o[k] || new Set()).add(e.id || String(e.className.baseVal ?? e.className).slice(0, 40)); } return Object.entries(o).map(([k, s]) => k + ': ' + [...s].slice(0, 3).join(' / ') + (s.size > 3 ? ' +' + (s.size - 3) : '')); }), null, 1), a.errs); await a.close();
})();
