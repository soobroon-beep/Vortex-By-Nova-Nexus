// Herramientas de dibujo: cada una se activa, se dibuja, se guarda, se selecciona y sobrevive a recargar; emoji, ruta y plan del perfil de volumen. Uso: node tests/e2e/herramientas-dibujo.js [pc|tab|movil] [estilo] [claro] (SHOTS=carpeta guarda capturas)
const go = require('./_vx.js'), kind = process.argv[2] || 'pc', style = process.argv[3] || 'clasico', light = process.argv.includes('claro'), out = process.env.SHOTS;
const vp = kind === 'pc' ? {width: 1440, height: +process.env.ALTO || 860} : kind === 'tab' ? {width: 820, height: 1180} : {width: 390, height: 844};
let bad = 0; const ok = (n, c, x = '') => { if (!c) bad++; console.log(c ? 'ok   ' : 'FALLA', n, x); };
(async () => {
  const a = await go({vp, kind, style, light}), p = a.page, W = ms => p.waitForTimeout(ms), D = (f, x) => p.evaluate(f, x), shot = n => out && p.screenshot({path: `${out}/${n}-${kind}-${style}${light ? '-claro' : ''}.png`});
  p.on('dialog', d => d.accept('Nota')); const load = async () => { await p.goto(`http://localhost:${a.port}/?cct_debug=1`); await W(4500); await a.clean(); if (kind !== 'pc') { await p.evaluate(() => { const b = document.querySelector('.bottom-nav [data-view="chartView"], #tabDock [data-v="chartView"]'); if (b) b.click(); }); await W(1200); } }; await load();
  const cv = await D(() => { const r = document.querySelector('#priceCanvas').getBoundingClientRect(), g = CCT_DEBUG.geo; return {x: r.left + g.left, y: r.top + g.plotTop, w: g.plotW, h: g.plotH}; });
  const tap = async (x, y) => { if (kind === 'pc') await p.mouse.click(x, y); else await p.touchscreen.tap(x, y); await W(40); };
  const keys = (await D(() => CCT_DEBUG.TOOL_GROUPS.flatMap(g => g.tools.map(t => t[0])))).filter(k => !['brush', 'highlighter', 'ghost'].includes(k)), fail = [], unsel = [];
  for (const [i, k] of keys.entries()) {
    await D(k => { CCT_DEBUG.setDrawings([]); CCT_DEBUG.pickTool(k, true); }, k);
    const n = await D(k => CCT_DEBUG.ONEPT.includes(k) ? 1 : CCT_DEBUG.THREEPT.includes(k) ? 3 : CCT_DEBUG.MULTI[k] ? (k === 'path' ? 4 : CCT_DEBUG.MULTI[k].n) : 2, k);
    const P = Array.from({length: n}, (_, j) => [cv.x + cv.w * (.15 + j * .09), cv.y + cv.h * (k === 'long' ? .6 - j * .2 : k === 'short' ? .4 + j * .2 : .35 + (j * 53 + i * 29) % 40 / 100)]);
    for (const q of P) await tap(...q); if (k === 'path') await tap(...P[n - 1]);
    const r = await D(() => { const a = CCT_DEBUG.getDrawings(), d = a[0]; return {n: a.length, t: d && d.type, s: !!document.querySelector('#selBar'), h: d ? CCT_DEBUG.handlesOf(d).length : 0}; });
    if (r.n !== 1 || r.t !== k) fail.push(k); else if (!r.s || !r.h) unsel.push(k);
  }
  ok(`${keys.length} herramientas se dibujan`, !fail.length, fail.join(' ')); ok('quedan seleccionadas con su barra y sus asas', !unsel.length, unsel.join(' '));
  // composición con las nuevas
  await D(() => CCT_DEBUG.setDrawings([]));
  const put = async (k, ...P) => { await D(k => CCT_DEBUG.pickTool(k, true), k); for (const [x, y] of P) await tap(cv.x + cv.w * x, cv.y + cv.h * y); };
  await put('rangevp', [.05, .3], [.32, .6]); await put('avwap', [.4, .5]); await put('demand', [.36, .84], [.5, .92]); await put('supply', [.55, .2], [.7, .27]);
  await put('fibchannel', [.4, .75], [.6, .55], [.4, .6]); await put('signbuy', [.36, .7]); await put('signsell', [.62, .25]); for (const x of kind === 'pc' ? [.1, .17, .24] : [.3, .45, .6]) await put('num', [x, .75]);
  await put('path', [.66, .5], [.74, .35], [.8, .45], [.9, .25], [.9, .25]); await put('pricenote', [.45, .35], [.5, .25]); await put('curve', [.65, .7], [.9, .7], [.78, .55]); await put('emoji', [.8, .2]);
  const st = await D(() => CCT_DEBUG.getDrawings().map(d => [d.type, d.text, d.emo])); ok('números en secuencia', st.filter(x => x[0] === 'num').map(x => x[1]).join() === '1,2,3'); ok('ruta de 4 puntos', await D(() => CCT_DEBUG.getDrawings().find(d => d.type === 'path').pts.length) === 4);
  await W(300); await shot('todas');
  // emoji: mover y cambiar tamaño
  const em = () => D(() => { const d = CCT_DEBUG.getDrawings().find(d => d.type === 'emoji'), h = CCT_DEBUG.handlesOf(d)[0], r = document.querySelector('#priceCanvas').getBoundingClientRect(), t = d.a.t; return {t, x: h.x + r.left, y: h.y + r.top, sz: d.o && d.o.sz, emo: d.emo}; });
  if (kind === 'pc') {
    let e = await em(); await p.mouse.move(e.x, e.y); await p.mouse.down(); await p.mouse.move(e.x + 20, e.y + 20, {steps: 4}); await p.mouse.move(e.x + 40, e.y + 40, {steps: 4}); await p.mouse.up(); let f = await em(); ok('la esquina agranda el emoji', f.sz > 2, 'x' + f.sz);
    await p.mouse.move(f.x - 60, f.y - 60); await p.mouse.down(); await p.mouse.move(f.x - 100, f.y - 40, {steps: 5}); await p.mouse.up(); const g = await em(); ok('se mueve arrastrándolo', g.t < f.t && g.sz === f.sz);
    await shot('emoji-sel');
    ok('barra: 10 botones de herramientas', await p.locator('#toolRail [data-group]').count() === 10);
    const fit = await D(() => { const r = document.querySelector('#toolRail'); return [r.scrollHeight, r.clientHeight]; }); ok('la barra cabe sin desplazarse', fit[0] <= fit[1] + 1, fit.join('/'));
    await p.hover('#toolRail [data-group="emoji"]'); await W(400); ok('rejilla de emojis al pasar el ratón', await p.locator('#railFly [data-remo]').count() > 30); await shot('emoji-menu');
    await p.click('#railFly .fe-grid:last-of-type [data-remo="🔥"]'); ok('elegir activa la herramienta', await D(() => CCT_DEBUG.drawTool) === 'emoji'); await tap(cv.x + cv.w * .5, cv.y + cv.h * .5);
    ok('pone el elegido', (await D(() => CCT_DEBUG.getDrawings().at(-1).emo)) === '🔥');
    await p.click('#selBar [data-sb="emo"]'); await W(300); await p.click('.emo-dlg .emo-grid [data-e="🎯"]'); await W(300); ok('cambiarlo desde su barra', (await D(() => CCT_DEBUG.getDrawings().at(-1).emo)) === '🎯');
    await p.mouse.move(cv.x + 500, cv.y + 200); await W(500); await p.hover('#toolRail [data-group="zones"]'); await W(500); await shot('zonas-menu'); await p.mouse.move(cv.x + 500, cv.y + 200); await W(500);
  } else {
    await D(() => CCT_DEBUG.pickTool('emoji')); await W(400); ok('táctil: primero se elige el emoji', await p.locator('.emo-dlg .emo-grid [data-e]').count() > 30); await shot('emoji-picker'); await p.locator('.emo-dlg [data-e="🔥"]').tap(); await W(400); await tap(cv.x + cv.w * .5, cv.y + cv.h * .5);
    ok('pone el elegido', (await D(() => CCT_DEBUG.getDrawings().at(-1).emo)) === '🔥');
    await D(() => document.querySelector('[data-panel="tools"]').click()); await W(700); await shot('hoja'); ok('la hoja trae las nuevas', await p.locator('.sheet-item[data-tool="avwap"]').count() >= 1); await D(() => CCT_DEBUG.closeSheet());
  }
  const n1 = await D(() => JSON.stringify(CCT_DEBUG.getDrawings().map(d => [d.type, d.emo, d.text]))); await W(800); await load(); ok('todo sigue al recargar', n1 === await D(() => JSON.stringify(CCT_DEBUG.getDrawings().map(d => [d.type, d.emo, d.text]))));
  // plan
  await D(() => { CCTPlans.can = f => f !== 'proInd'; CCTPlans.open = () => { window.__pl = 1; }; CCT_DEBUG.cancelTool(); CCT_DEBUG.pickTool('rangevp'); }); ok('perfil de volumen bloqueado sin plan', await D(() => window.__pl === 1 && CCT_DEBUG.drawTool !== 'rangevp'));
  ok('sin errores de JavaScript', !a.errs.length, a.errs.slice(0, 3).join(' | ')); await a.close(); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('FALLA', e.message.slice(0, 600)); process.exit(1); });
