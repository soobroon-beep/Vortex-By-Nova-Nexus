// Precios en vivo de Mi seguimiento con exchanges simulados: node tests/e2e/precios-vivo.js [pc|movil] [estilo] [claro]
const zlib = require('zlib'), vx = require('./_vx.js'), kind = process.argv[2] || 'pc', style = process.argv[3] || 'clasico', light = process.argv[4] === 'claro';
(async () => {
  const pre = () => { try { if (!localStorage.getItem('cct_mobile_v1')) localStorage.setItem('cct_mobile_v1', JSON.stringify({symbol: 'BTCUSDT', interval: '1h', symbols: ['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'SOL-USDT@bingxf', 'XRP-USDT@bingx', ...['ADA', 'DOGE', 'LINK', 'AVAX', 'DOT', 'LTC', 'UNI', 'ATOM', 'NEAR', 'APT', 'ARB', 'OP', 'SUI', 'TRX', 'FIL', 'INJ', 'SEI', 'TIA', 'WLD', 'PEPE'].map(x => x + 'USDT')]})); } catch {} };
  const a = await vx({vp: kind === 'pc' ? {width: 1440, height: 860} : {width: 390, height: 844}, kind, style, light, pre}), p = a.page, st = {open: {}, subs: {}, closed: 0};
  await p.routeWebSocket(/.*/, ws => {
    const u = ws.url(), bn = /binance.*\/stream$/.test(u), bx = /bingx/.test(u); if (!bn && !bx) return;
    const key = bn ? 'bn' : 'bx'; st.open[key] = (st.open[key] || 0) + 1; const ids = new Set(); let n = 0;
    const iv = setInterval(() => { n++; for (const s of ids) { const pr = (s.startsWith('btc') || s.startsWith('BTC') ? 88000 : 150) * (1 + .0004 * Math.sin(n * 1.7 + s.length)); if (bn) ws.send(JSON.stringify({stream: s + '@miniTicker', data: {e: '24hrMiniTicker', s: s.toUpperCase(), c: pr.toFixed(2), o: '149'}})); else ws.send(zlib.gzipSync(JSON.stringify({dataType: s + '@ticker', data: {e: '24hTicker', s, c: pr.toFixed(2), o: '149'}}))); } if (bx && n === 3) ws.send(zlib.gzipSync('Ping')); }, 1000);
    ws.onMessage(m => { if (m === 'Pong') { st.pong = 1; return; } const j = JSON.parse(m); if (j.method === 'SUBSCRIBE') j.params.forEach(x => ids.add(x.split('@')[0])); if (j.method === 'UNSUBSCRIBE') j.params.forEach(x => ids.delete(x.split('@')[0])); if (j.reqType === 'sub') ids.add(j.dataType.split('@')[0]); st.subs[key] = [...ids]; });
    ws.onClose(() => { clearInterval(iv); st.closed++; });
  });
  await a.ready();
  if (kind !== 'pc') await p.click('.bottom-nav [data-view="watchView"]'); await p.waitForTimeout(4000);
  const r = await p.evaluate(async () => {
    const box = document.querySelector('#watchRows'), cnt = {}, vis = r => { const b = r.getBoundingClientRect(); return b.top < innerHeight && b.bottom > 0; }; let added = 0;
    const mo = new MutationObserver(l => { for (const m of l) { const w = m.target.nodeType === 1 && m.type === 'attributes' && / /.test(m.target.className) && m.target.closest('.watch-row'); if (w && m.target.matches('.row-prices .tk')) cnt[w.dataset.symbol] = (cnt[w.dataset.symbol] || 0) + 1; for (const x of m.addedNodes) if (x.classList && x.classList.contains('watch-row')) added++; } });
    let long = 0; const po = new PerformanceObserver(l => { for (const e of l.getEntries()) long += e.duration; }); po.observe({entryTypes: ['longtask']});
    mo.observe(box, {childList: true, subtree: true, attributes: true, attributeFilter: ['class']}); await new Promise(f => setTimeout(f, 6000)); mo.disconnect(); po.disconnect();
    return {cambiosPorMoneda: cnt, visibles: [...box.querySelectorAll('.watch-row')].filter(vis).length, total: box.querySelectorAll('.watch-row').length, filasRecreadas: added, tareasLargasMs: Math.round(long), eth: [...document.querySelectorAll('[data-symbol="ETHUSDT"] .row-prices > *')].map(x => x.textContent)};
  });
  await p.waitForFunction(() => document.querySelectorAll('#watchRows .tk.up, #watchRows .tk.dn').length > 5, null, {polling: 20, timeout: 4000}).catch(() => {});
  await p.screenshot({path: `/tmp/pv-${kind}-${style}${light ? '-claro' : ''}.png`});
  console.log(JSON.stringify(r), JSON.stringify(st));
const c0 = st.closed; await p.evaluate(() => { Object.defineProperty(document, 'hidden', {get: () => true, configurable: true}); }); await p.waitForTimeout(13000);
  console.log('conexiones cerradas en segundo plano:', st.closed - c0, 'errores:', a.errs); await a.close();
})();
