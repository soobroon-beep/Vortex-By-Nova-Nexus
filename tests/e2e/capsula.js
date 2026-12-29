/* Celular y tablet: lo que despliega la cápsula (favoritas, temporalidades y menú) sale completo, sin cortes, en modo Fija y Flotante.
   Uso: node tests/e2e/capsula.js [estilo] [claro]   (SHOTS=/ruta/ guarda capturas) */
const go = require('./_vx.js'), out = process.env.SHOTS, style = ['minimal', 'espacial'].find(s => process.argv.includes(s)) || 'clasico', light = process.argv.includes('claro');
const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) process.exitCode = 1; };
const T = ['trend', 'horizontal', 'rect', 'fib', 'long', 'short', 'brush', 'text', 'ray', 'vertical', 'channel', 'arrow', 'circle', 'triangle', 'measure', 'path', 'curve', 'pricelabel', 'hray', 'cross', 'ellipse'];
const PF = ['panel-indicators', 'liqBtn', 'panel-tools', 'designsBtn', 'tradeBtn'];
const CASES = [ // aparato, pantalla, modo, favoritas, fijados, lugar de la flotante, paneles extra
  ['movil', [390, 844], 'fija', 21, 5], ['movil', [390, 844], 'fija', 0, 0], ['movil', [390, 844], 'fija', 21, 5, null, ['macd', 'atr']], ['movil', [360, 560], 'fija', 21, 5], ['movil', [844, 390], 'fija', 21, 5],
  ['movil', [390, 844], 'flotante', 21, 5], ['movil', [390, 844], 'flotante', 21, 3, {x: 1, y: 0}], ['movil', [360, 560], 'flotante', 21, 0, {x: 1, y: .5}], ['movil', [844, 390], 'flotante', 21, 3, {x: .5, y: .5}],
  ['tab', [820, 1180], 'fija', 21, 5], ['tab', [1180, 820], 'fija', 21, 5], ['tab', [820, 1180], 'flotante', 21, 5, {x: 1, y: .4}]];
const P = {fav: ['#favPillBtn', '#favBar'], tf: ['#tfBtn', '#timeframes'], menu: ['#moreBtn', '#moreGroup']};
const read = (p, sel) => p.evaluate(sel => {
  const el = document.querySelector(sel), a = document.querySelector('#chartArea').getBoundingClientRect(), t = document.querySelector('.chart-toolbar').getBoundingClientRect(), r = el.getBoundingClientRect(), c = getComputedStyle(el);
  const inn = q => q.left >= r.left - 1 && q.right <= r.right + 1 && q.top >= r.top - 1 && q.bottom <= r.bottom + 1;
  return {vis: c.display !== 'none' && c.visibility === 'visible' && +c.opacity > .95, inside: r.left >= a.left && r.right <= a.right && r.top >= a.top && r.bottom <= a.bottom, cut: [...el.querySelectorAll('button')].filter(b => b.offsetWidth && !inn(b.getBoundingClientRect())).length, n: [...el.querySelectorAll('button')].filter(b => b.offsetWidth).length,
    over: Math.min(r.right, t.right) - Math.max(r.left, t.left) > 1 && Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top) > 1, scroll: el.scrollHeight > el.clientHeight + 1, box: [r.left, r.top, r.right, r.bottom].map(Math.round).join(',')};
}, sel);
(async () => {
  for (const [kind, [width, height], mode, nf, np, pos, extra] of CASES) {
    const a = await go({vp: {width, height}, kind, style, light, pre: `try{if(!localStorage.getItem('cct_mobile_v1')){localStorage.setItem('cct_mobile_v1',JSON.stringify({ui:{favBar:{show:true,mode:'${mode}'}}}));${pos ? `localStorage.setItem('cct_pill_pos_v1','${JSON.stringify(pos)}')` : ''}}}catch(e){}`}), p = a.page, name = `${kind} ${width}×${height} ${mode} ${nf}★ ${np} fijados${pos ? ' en ' + JSON.stringify(pos) : ''}${extra ? ' +' + extra : ''}`;
    await p.evaluate(([f, k]) => { CCT_switchView('chartView'); CCT_favTools.set(f); CCT_setPillFavs(k); }, [T.slice(0, nf), PF.slice(0, np)]);
    if (extra) await p.evaluate(ks => { document.querySelector('[data-panel="indicators"]').click(); for (const k of ks) { const q = document.querySelector('#sheetList #ibQ'); q.value = k; q.dispatchEvent(new Event('input', {bubbles: true})); const b = document.querySelector(`#sheetList [data-ind="${k}"]`); if (b && !b.classList.contains('on')) b.click(); } document.querySelector('#sheetBackdrop').click(); }, extra);
    await p.waitForTimeout(900);
    const cap = await p.evaluate(() => { const r = document.querySelector('.chart-toolbar').getBoundingClientRect(), a = document.querySelector('#chartArea').getBoundingClientRect(), g = document.querySelector('#chartArea .brand-fab').getBoundingClientRect(); return {in: r.left >= a.left - 1 && r.right <= a.right + 1 && r.top >= a.top - 1 && r.bottom <= a.bottom + 1, logo: Math.min(r.right, g.right) - Math.max(r.left, g.left) > 1 && Math.min(r.bottom, g.bottom) - Math.max(r.top, g.top) > 1, box: [r.left, r.top, r.right, r.bottom].map(Math.round).join(',')}; });
    ok(cap.in && (mode !== 'fija' || !cap.logo), `${name}: la cápsula cabe${mode === 'fija' ? ' y no tapa el logo' : ''} (${cap.box})`);
    for (const k of Object.keys(P)) { // (en pantallas muy chicas, con la flotante en medio, el menú puede taparla) se abren uno tras otro sin cerrar: solo debe quedar el último
      await p.click(P[k][0]); await p.waitForTimeout(700); const r = await read(p, P[k][1]);
      ok(r.vis && r.inside && !r.cut && (!r.over || (k === 'menu' && mode === 'flotante' && height <= 560)) && !r.scroll, `${name} · ${k}: completo (${r.n} botones, ${r.box}) ${r.vis ? '' : 'NO SE VE '}${r.inside ? '' : 'SE SALE '}${r.cut ? r.cut + ' CORTADOS ' : ''}${r.over ? 'TAPA LA CÁPSULA ' : ''}${r.scroll ? 'HAY QUE DESLIZAR' : ''}`);
      for (const o of Object.keys(P)) if (o !== k) { const q = await read(p, P[o][1]); if (q.vis) ok(false, `${name}: ${o} sigue abierto con ${k}`); }
      if (out) await p.screenshot({path: `${out}${kind}-${width}-${mode}-${np}${extra ? 'x' : ''}-${k}.png`});
    }
    await p.keyboard.press('Escape'); for (let i = 0; i < 20 && (await read(p, '#moreGroup')).vis; i++) await p.waitForTimeout(200); ok(!(await read(p, '#moreGroup')).vis, `${name}: el menú se cierra`);
    ok(!a.errs.length, name + ': sin errores ' + a.errs.slice(0, 2).join(' | ')); await a.close();
  }
  /* uso y animación */
  const a = await go({vp: {width: 390, height: 844}, kind: 'movil', style, light}), p = a.page; await p.evaluate(f => { CCT_switchView('chartView'); CCT_favTools.set(f); }, T); await p.waitForTimeout(600);
  const props = await p.evaluate(async () => { const s = new Set(), look = () => document.getAnimations().forEach(x => { const t = x.effect && x.effect.target; if (t && t.closest && t.closest('#favBar,#timeframes,#moreGroup') && (/^pp/.test(x.animationName || '') || (x instanceof CSSTransition && t.id))) x.effect.getKeyframes().forEach(k => Object.keys(k).forEach(q => s.add(q))); }); for (const b of ['#favPillBtn', '#tfBtn', '#moreBtn', '#moreBtn']) { document.querySelector(b).click(); const t = performance.now(); while (performance.now() - t < 320) { look(); await new Promise(requestAnimationFrame); } } return [...s].filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)); });
  ok(props.includes('transform') && props.every(k => ['transform', 'opacity', 'visibility'].includes(k)), 'solo se anima transform y opacity: ' + props);
  await p.click('#favPillBtn'); await p.waitForTimeout(600); await p.click('#favBar [data-fav-tool="ray"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.querySelector('#favBar [data-fav-tool="ray"]').classList.contains('on')) && !(await read(p, '#favBar')).vis, 'tocar una favorita la activa y pliega la barra');
  await p.click('#tfBtn'); await p.waitForTimeout(500); await p.click('#timeframes [data-tf="4h"]'); await p.waitForTimeout(500); ok((await p.textContent('#tfBtn')).startsWith('4h') && await p.isHidden('#timeframes'), 'elegir 4h la cambia y cierra el menú');
  await a.close();
})().catch(e => { console.error(e); process.exit(1); });
