// Dibujar y seleccionar un dibujo no enmarca el gráfico ni mueve la barra de arriba, a ningún ancho; se borra desde la barra del dibujo y con Supr. Uso: node tests/e2e/dibujo-sin-salto.js [pc|tab|movil] [estilo] [claro] (SHOTS=carpeta guarda capturas)
const go = require('./_vx.js'), kind = process.argv[2] || 'pc', style = process.argv[3] || 'clasico', light = process.argv.includes('claro'), out = process.env.SHOTS;
const vp = kind === 'pc' ? {width: 1440, height: 860} : kind === 'tab' ? {width: 1180, height: 820} : {width: 390, height: 844};
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok   ' : 'FALLA', n, x); };
(async () => {
  const a = await go({vp, kind, style, light}), p = a.page, W = ms => p.waitForTimeout(ms), D = (f, x) => p.evaluate(f, x), shot = n => out && p.screenshot({path: `${out}/${n}-${kind}-${style}${light ? '-claro' : ''}.png`});
  await p.goto(`http://localhost:${a.port}/?cct_debug=1`); await W(4500); await a.clean();
  if (kind !== 'pc') { await D(() => { const b = document.querySelector('.bottom-nav [data-view="chartView"], #tabDock [data-v="chartView"]'); if (b) b.click(); }); await W(1200); }
  const tap = async (x, y) => { if (kind === 'pc') await p.mouse.click(x, y); else await p.touchscreen.tap(x, y); await W(60); };
  const geo = () => D(() => { const r = document.querySelector('#priceCanvas').getBoundingClientRect(), g = CCT_DEBUG.geo; return {x: r.left + g.left, y: r.top + g.plotTop, w: g.plotW, h: g.plotH}; });
  // lugar y tamaño de cada botón de arriba y del gráfico
  const pic = () => D(() => JSON.stringify([...document.querySelectorAll('.chart-bar, .chart-toolbar, .timeframes, .chart-toolbar button, #priceCanvas')].map(e => { const r = e.getBoundingClientRect(); return [e.id || e.dataset.panel || e.className.split(' ')[0], ...[r.left, r.top, r.width, r.height].map(Math.round)]; }).filter(x => x[3])));
  const diff = (A, B) => { A = JSON.parse(A); B = JSON.parse(B); const m = new Map(A.map(x => [x[0], x.join()])); return B.filter(x => m.get(x[0]) !== x.join()).map(x => x[0]).concat(A.length === B.length ? [] : [`${A.length}→${B.length} botones`]); };
  const frame = () => D(() => { const s = getComputedStyle(document.querySelector('#chartArea')); return s.outlineStyle === 'none' || !parseFloat(s.outlineWidth) ? '' : s.outline; });
  const jump = [], marco = [], sinBorrar = [];
  const anchos = kind === 'pc' ? Array.from({length: 46}, (_, i) => 1920 - i * 20) : [vp.width];
  for (const w of anchos) {
    await p.setViewportSize({width: w, height: vp.height}); await D(() => { CCT_DEBUG.setDrawings([]); }); await p.keyboard.press('Escape'); await W(450);
    const g = await geo(), A = await pic(); await D(() => CCT_DEBUG.pickTool('rect', true)); await W(120); if (await frame()) marco.push(w); if (w === anchos[0]) await shot('con-herramienta');
    await tap(g.x + g.w * .3, g.y + g.h * .4); await tap(g.x + g.w * .55, g.y + g.h * .65); await W(250);
    const sel = await D(() => !!document.querySelector('#selBar [data-sb=del]')); if (!sel) sinBorrar.push(w);
    const d = diff(A, await pic()); if (d.length) jump.push(`${w}: ${d.slice(0, 5).join(' ')}`); if (w === anchos[0] || w === 1280) await shot('seleccionado-' + w);
  }
  ok('sin marco alrededor del gráfico al dibujar', !marco.length, marco.slice(0, 6).join(' '));
  ok(`al seleccionar no se mueve nada arriba (${anchos.length} anchos)`, !jump.length, jump.length + ' con salto · ' + jump.slice(0, 4).join(' | '));
  ok('la barra del dibujo siempre trae Eliminar', !sinBorrar.length, sinBorrar.join(' '));
  const n = () => D(() => CCT_DEBUG.getDrawings().length);
  const n0 = await n(); await W(800); /* dos pasos en menos de 0.6 s cuentan como uno en Deshacer */ await D(() => document.querySelector('#selBar [data-sb=del]').click()); await W(300); ok('Eliminar lo borra', n0 === 1 && await n() === 0, `${n0} → ${await n()}`);
  await D(() => document.querySelector('#undoDraw').click()); await W(400); ok('Deshacer lo regresa', await n() === 1);
  if (kind === 'pc') { await D(() => CCT_DEBUG.setDrawings([])); const g = await geo(); await D(() => CCT_DEBUG.pickTool('rect', true)); await tap(g.x + g.w * .3, g.y + g.h * .4); await tap(g.x + g.w * .55, g.y + g.h * .65); await p.keyboard.press('Delete'); await W(300); ok('la tecla Supr lo borra', await n() === 0); }
  ok('sin errores', !a.errs.length, a.errs.join(' | ')); await a.close(); process.exit(bad ? 1 : 0);
})();
