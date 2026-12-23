// Las velas en el árbol de objetos: moverlas delante o detrás de cada objeto, hasta arriba, hasta abajo y fijarlas (uso: node tests/e2e/velas-arbol.js [claro])
const vx = require('./_vx.js'), out = process.env.SHOTS || '/tmp/';
const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) process.exitCode = 1; };
(async () => {
  const pre = () => { if (localStorage.getItem('cct_mobile_v1')) return; const H = 36e5, t = Math.floor(Date.now() / H) * H; localStorage.setItem('cct_mobile_v1', JSON.stringify({interval: '1h', indicators: {volume: true, vpvr: true, ema20: true, bollinger: true, rsi: false}, stdParams: {ema20: {width: 4, color: '#ffff00'}}, drawings: {BTCUSDT: [{id: 'r1', type: 'rect', a: {t: t - 40 * H, p: 84000}, b: {t: t - 10 * H, p: 92000}, col: '#7c5cff'}, {id: 't1', type: 'trend', a: {t: t - 45 * H, p: 86000}, b: {t: t - 5 * H, p: 90000}, lw: 4}]}})); };
  const {page, errs, clean, ready, close} = await vx({vp: {width: 1440, height: 860}, light: process.argv.includes('claro'), pre});
  const st = () => page.evaluate(() => JSON.parse(localStorage.getItem('cct_mobile_v1')));
  const open = async () => { if (!(await page.$('#objTree'))) await page.click('#toolRail [data-opt="tree"]'); await page.waitForTimeout(400); };
  const list = () => page.$$eval('#objTree .ot-row', e => e.map(x => x.dataset.otd || x.dataset.oti || (x.hasAttribute('data-otv') ? 'VELAS' : '?')));
  const drag = async (a, b, below) => { const g = await (await page.$(`#objTree ${a} .ot-grip`)).boundingBox(), t = await (await page.$(`#objTree ${b}`)).boundingBox(); await page.mouse.move(g.x + 7, g.y + 8); await page.mouse.down(); const y = below ? t.y + t.height - 3 : t.y + 3; await page.mouse.move(g.x + 7, (g.y + y) / 2, {steps: 6}); await page.mouse.move(g.x + 7, y, {steps: 6}); await page.mouse.up(); await page.waitForTimeout(400); };
  const V = '[data-otv]', btn = k => page.click(`#objTree [data-ot="${k}"]`).then(() => page.waitForTimeout(350));
  const shot = n => page.screenshot({path: out + n + '.png'});
  // Píxeles de cada capa que quedan visibles en el lienzo (amarillo = EMA)
  const yellow = () => page.evaluate(() => { const c = document.getElementById('priceCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 235 && d[i + 1] > 235 && d[i + 2] < 60) n++; return n; });
  await open(); let l = await list(); console.log(l.join(' ')); await shot('va0');
  ok(l.join(' ') === 't1 r1 m:ema20 m:bollinger VELAS m:volume m:vpvr', 'sin tocar nada: las velas salen en su lugar real');
  ok(!Object.keys((await st()).candleZ || {}).length, 'nada cambia hasta que el usuario mueve algo');
  const y0 = await yellow();
  await drag(V, '[data-oti="m:ema20"]'); l = await list(); console.log(l.join(' ')); const y1 = await yellow(); await shot('va1');
  ok(l.indexOf('VELAS') < l.indexOf('m:ema20') && l.indexOf('VELAS') > l.indexOf('r1'), 'velas arrastradas arriba de la EMA'); ok(y1 < y0 * .97, `la EMA queda tapada por las velas (${y0} → ${y1})`);
  await drag(V, '[data-otd="r1"]'); l = await list(); console.log(l.join(' ')); await shot('va2');
  let s = await st(); ok(l.slice(0, 3).join(' ') === 't1 VELAS r1' && s.drawings.BTCUSDT.find(d => d.id === 'r1').bk && !s.drawings.BTCUSDT.find(d => d.id === 't1').bk, 'velas entre dos dibujos: solo el de abajo pasa detrás');
  await drag(V, '[data-oti="m:vpvr"]', true); l = await list(); console.log(l.join(' ')); await shot('va3');
  ok(l[l.length - 1] === 'VELAS' && !(await st()).drawings.BTCUSDT.some(d => d.bk), 'velas arrastradas hasta abajo de todo');
  await btn('vtop'); l = await list(); console.log(l.join(' ')); await shot('va4'); ok(l[0] === 'VELAS', 'botón «hasta arriba»');
  await btn('vlock'); ok((await st()).candleZ.lock === 'top', 'fijadas hasta arriba'); ok(!(await page.$('#objTree [data-otv] .ot-grip:not(.ghost)')), 'fijadas no se arrastran');
  await btn('vbot'); ok((await list())[0] === 'VELAS', 'fijadas no se mueven con los botones');
  await page.evaluate(() => { const k = 'cct_mobile_v1', s = JSON.parse(localStorage.getItem(k)), d = s.drawings.BTCUSDT; s.indicators.sma200 = true; if (s.tabs) s.tabs.forEach(t => { if (t.cfg) t.cfg.indicators.sma200 = true; }); d.push({...d[0], id: 'n1'}); window.__s = JSON.stringify(s); addEventListener('pagehide', () => localStorage.setItem(k, window.__s)); });
  await ready(); await open(); l = await list(); console.log(l.join(' '));
  ok(l[0] === 'VELAS' && l.includes('n1') && l.includes('m:sma200'), 'lo que se agrega después queda debajo de las velas fijadas');
  ok(l[0] === 'VELAS' && (await st()).candleZ.lock === 'top', 'al recargar siguen fijadas');
  await btn('vlock'); l = await list(); ok(l[0] === 'VELAS' && !(await st()).candleZ.lock, 'al soltarlas se quedan donde estaban');
  await btn('vbot'); l = await list(); ok(l[l.length - 1] === 'VELAS', 'botón «hasta abajo»');
  await page.waitForTimeout(700); await drag('[data-oti="m:volume"]', V, true); l = await list(); console.log(l.join(' ')); ok(l.indexOf('m:volume') > l.indexOf('VELAS'), 'arrastrar un indicador al otro lado de las velas lo manda detrás');
  await page.keyboard.press('Control+z'); await page.waitForTimeout(500); l = await list(); ok(l.indexOf('m:volume') < l.indexOf('VELAS'), 'Ctrl+Z lo regresa');
  // cada pestaña guarda lo suyo
  await page.keyboard.press('Escape'); const n0 = Object.keys((await st()).candleZ).length, tabs = () => page.$$('.ctab'); const add = await page.$('#tabAdd'); ok(!!add, 'botón de pestaña nueva');
  if (add) { await add.click(); await page.waitForTimeout(1500); await page.keyboard.press('Escape'); const z = Object.keys((await st()).candleZ || {}).length; await (await tabs())[0].click({force: true}); await page.waitForTimeout(1500); const back = Object.keys((await st()).candleZ || {}).length; ok(z === 0 && n0 > 0 && back === n0, `cada pestaña guarda su propio lugar de las velas (${n0} · ${z} · ${back})`); }
  ok(!errs.length, 'sin errores ' + errs.slice(0, 3).join(' | ')); await close();
})();
