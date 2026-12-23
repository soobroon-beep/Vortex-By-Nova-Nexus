/* Precios en vivo de Mi seguimiento.
   Antes la lista solo cambiaba cada 30 s (una consulta). Aquí se escucha el precio de cada moneda por WebSocket (≈1 aviso por segundo y moneda,
   unos pocos bytes) y se pinta SOLO el número de las filas que se ven: la lista no se vuelve a construir y el gráfico no se entera.
   Se apaga cuando la lista no está a la vista o la app está en segundo plano. Si un exchange no responde, la consulta de siempre (30 s) sigue igual.
   Los exchanges sin tiempo real aquí (Coinbase, KuCoin, Gate, MEXC, Bitget, HTX, Kraken, bolsa, forex y dominancia) se quedan con esa consulta. */
(function (root) {
  'use strict';
  const num = x => (x === '' || x == null ? NaN : Number(x)), dash = s => { s = String(s).toUpperCase().replace('_', '-'); if (s.includes('-')) return s; const m = /^(.+?)(USDT|USDC|FDUSD|USD|BTC|ETH|EUR|TRY|BRL)$/.exec(s); return m ? m[1] + '-' + m[2] : s; };
  const okxPct = d => ({p: num(d.last), o: num(d.open24h)});
  const bnParse = m => { const d = m && m.data && m.stream ? m.data : m; return d && d.e === '24hrMiniTicker' ? [{id: d.s, p: num(d.c), o: num(d.o)}] : []; };
  const byParse = m => { const d = m && typeof m.topic === 'string' && m.topic.startsWith('tickers.') && m.data; return d ? [{id: d.symbol || m.topic.slice(8), p: num(d.lastPrice), o: num(d.prevPrice24h)}] : []; }; // futuros: manda solo lo que cambió
  const okParse = m => (m && m.arg && m.arg.channel === 'tickers' && Array.isArray(m.data) ? m.data.map(d => Object.assign({id: d.instId}, okxPct(d))) : []);
  const bxParse = m => { const d = m && m.data; return d && d.e === '24hTicker' && d.s ? [{id: String(d.s).toUpperCase(), p: num(d.c), o: num(d.o)}] : []; }; // en Spot el aviso no trae «dataType»
  const many = (n, f) => ids => { const out = []; for (let i = 0; i < ids.length; i += n) out.push(f(ids.slice(i, i + n))); return out; };
  const bnMsg = method => many(100, a => ({method, params: a.map(s => s.toLowerCase() + '@miniTicker'), id: 1})), byMsg = op => many(10, a => ({op, args: a.map(s => 'tickers.' + s)})), okMsg = op => many(50, a => ({op, args: a.map(s => ({channel: 'tickers', instId: s}))})), bxMsg = t => many(1, a => ({id: a[0], reqType: t, dataType: a[0] + '@ticker'}));
  const BN = {id: s => s.toUpperCase(), parse: bnParse, sub: bnMsg('SUBSCRIBE'), unsub: bnMsg('UNSUBSCRIBE'), gap: 300};
  const BY = {id: s => s.toUpperCase(), parse: byParse, sub: byMsg('subscribe'), unsub: byMsg('unsubscribe'), gap: 120, ping: '{"op":"ping"}'};
  const OK = {id: dash, parse: okParse, sub: okMsg('subscribe'), unsub: okMsg('unsubscribe'), gap: 200, ping: 'ping'};
  const BX = {id: dash, parse: bxParse, sub: bxMsg('sub'), unsub: bxMsg('unsub'), gap: 70, gzip: true};
  const SRC = {
    binance: Object.assign({urls: ['wss://stream.binance.com:443/stream', 'wss://data-stream.binance.vision/stream', 'wss://stream.binance.com:9443/stream']}, BN),
    binancef: Object.assign({urls: ['wss://fstream.binance.com/market/stream']}, BN),
    bybit: Object.assign({urls: ['wss://stream.bybit.com/v5/public/spot']}, BY),
    bybitf: Object.assign({urls: ['wss://stream.bybit.com/v5/public/linear']}, BY),
    okx: Object.assign({urls: ['wss://ws.okx.com:8443/ws/v5/public']}, OK),
    okxf: Object.assign({urls: ['wss://ws.okx.com:8443/ws/v5/public']}, OK, {id: s => dash(s).replace(/-SWAP$/, '') + '-SWAP'}),
    bingx: Object.assign({urls: ['wss://open-api-ws.bingx.com/market']}, BX),
    bingxf: Object.assign({urls: ['wss://open-api-swap.bingx.com/swap-market']}, BX)
  };
  const MAX = 80; // monedas escuchadas a la vez
  const change = (p, o) => (p > 0 && o > 0 ? (p / o - 1) * 100 : NaN);
  /* Desde qué dígito cambió el precio: solo esa parte se colorea, como en una pizarra de bolsa. */
  const tailAt = (a, b) => { if (!a || a.length !== b.length) return 0; let i = 0; while (i < b.length && a[i] === b[i]) i++; return i; };

  async function gunzip(buf) { return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }

  /* Una conexión por exchange. on(id, precio, apertura 24 h) */
  function feed(src, on) {
    const S = SRC[src]; let ws = null, want = new Set(), have = new Set(), q = [], qT = 0, reT = 0, pingT = 0, fails = 0, host = 0, last = 0, gen = 0, data = 0;
    const pump = () => { if (qT || !q.length || !ws || ws.readyState !== 1) return; ws.send(JSON.stringify(q.shift())); qT = setTimeout(() => { qT = 0; pump(); }, S.gap); };
    const diff = () => { if (!ws || ws.readyState !== 1) return; const add = [...want].filter(x => !have.has(x)), del = [...have].filter(x => !want.has(x)); if (del.length) q.push(...S.unsub(del)); if (add.length) q.push(...S.sub(add)); have = new Set(want); pump(); };
    const drop = () => { gen++; clearTimeout(reT); clearTimeout(qT); clearInterval(pingT); reT = qT = pingT = 0; q = []; have = new Set(); const w = ws; ws = null; if (w) { w.onopen = w.onmessage = w.onclose = w.onerror = null; try { w.close(); } catch {} } };
    const retry = () => { drop(); fails++; host++; if (want.size) reT = setTimeout(open, fails > 6 ? 300000 : Math.min(60000, 1500 * 2 ** (fails - 1))); }; // si no responde se espacia: nunca insiste sin parar
    function open() {
      drop(); if (!want.size) return; const g = gen, w = ws = new WebSocket(S.urls[host % S.urls.length]); if (S.gzip) w.binaryType = 'arraybuffer'; last = Date.now();
      w.onopen = () => { last = Date.now(); diff(); };
      w.onmessage = async e => {
        let t = e.data; if (typeof t !== 'string') { try { t = await gunzip(t); } catch { return; } } if (g !== gen) return; last = Date.now();
        if (t === 'Ping' || (S.gzip && /^\s*\{\s*"ping"/.test(t))) { try { w.send(t === 'Ping' ? 'Pong' : t.replace('"ping"', '"pong"')); } catch {} return; }
        let m; try { m = JSON.parse(t); } catch { return; } const r = S.parse(m); if (r.length) { fails = 0; data = Date.now(); } for (const x of r) on(x.id, x.p, x.o);
      };
      w.onclose = w.onerror = () => { if (g === gen) retry(); };
      pingT = setInterval(() => { if (Date.now() - last > 40000) { retry(); return; } if (S.ping && w.readyState === 1) try { w.send(S.ping); } catch {} }, 15000);
    }
    return {set(ids) { want = new Set(ids); if (!want.size) { drop(); fails = 0; return; } if (!ws && !reT) { try { open(); } catch { retry(); } } else diff(); }, stop() { want = new Set(); drop(); fails = 0; }, live: () => !!ws && ws.readyState === 1, quiet: () => want.size > 0 && Date.now() - data > 10000};
  }

  /* o: {box, active(), lite(), poll(src), parse(key) → {sym, src}, tickers, fmt, pct, shown} */
  function create(o) {
    const feeds = {}, keyOf = {}, open24 = {}, own = {}, dirty = new Set(), lit = new Map(), seen = new Set(), watched = new WeakSet(); let on = false, flushT = 0, offT = 0, pollAt = Date.now();
    const row = k => { for (const r of seen) if (r.dataset.symbol === k && r.isConnected) return r; return null; };
    const io = typeof IntersectionObserver === 'function' ? new IntersectionObserver(es => { for (const e of es) { if (e.isIntersecting) { seen.add(e.target); if (e.target.dataset.symbol) dirty.add(e.target.dataset.symbol); } else seen.delete(e.target); } soon(); }) : null;
    const soon = () => { if (!flushT && (dirty.size || lit.size)) flushT = setTimeout(flush, o.lite() ? 1000 : 500); };
    function put(k, p, op, chart) {
      if (op > 0) open24[k] = op; if (!(p > 0)) return;
      if (chart) own[k] = Date.now(); else if (Date.now() - (own[k] || 0) < 2500) return; // la moneda abierta va con el gráfico: los dos números siempre iguales
      const t = o.tickers()[k] || (o.tickers()[k] = {symbol: k}), was = num(t.lastPrice); if (was === p) return;
      let c = change(p, open24[k]); if (!Number.isFinite(c)) { const c0 = num(t.priceChangePercent); if (was > 0 && Number.isFinite(c0)) c = (p / (was / (1 + c0 / 100)) - 1) * 100; }
      t.lastPrice = String(p); if (Number.isFinite(c)) t.priceChangePercent = c.toFixed(3);
      dirty.add(k); soon();
    }
    /* Todo se pinta junto, como mucho 2 veces por segundo: lo nuevo se enciende y lo anterior se apaga en el mismo repintado. Sin desvanecidos:
       animar el color obligaba a redibujar la pantalla en cada cuadro y en un celular lento triplicaba el trabajo del procesador. */
    function flush() {
      flushT = 0; const now = Date.now(); for (const [b, t] of lit) if (now - t > 450) { b.className = 'tk'; lit.delete(b); }
      if (on) { const ks = [...dirty]; dirty.clear(); for (const k of ks) { const r = row(k); if (r) paint(r, k, now); } } else dirty.clear();
      soon();
    }
    function paint(r, k, now) {
      const st = r.querySelector('.row-prices strong'), sm = r.querySelector('.row-prices small'), t = o.tickers()[k]; if (!st || !t) return;
      const p = num(t.lastPrice), c = num(t.priceChangePercent), txt = o.fmt(p, k), old = st.textContent, was = o.shown[k];
      if (Number.isFinite(p)) o.shown[k] = p;
      if (txt !== old) {
        const i = tailAt(old, txt); let h = st.firstChild, b = st.lastChild;
        if (!(st.childNodes.length === 2 && h.nodeType === 3 && b.className && b.classList.contains('tk'))) { h = document.createTextNode(''); b = document.createElement('span'); b.appendChild(document.createTextNode('')); st.className = ''; st.replaceChildren(h, b); }
        if (h.data !== txt.slice(0, i)) h.data = txt.slice(0, i); b.firstChild.data = txt.slice(i);
        if (was > 0 && was !== p) { b.className = p > was ? 'tk up' : 'tk dn'; lit.set(b, now); } else b.className = 'tk';
      }
      if (sm) { const ct = o.pct(c), cc = c >= 0 ? 'positive' : 'negative'; if (sm.textContent !== ct) sm.firstChild ? (sm.firstChild.data = ct) : (sm.textContent = ct); if (sm.className !== cc) sm.className = cc; }
    }
    const halt = () => { offT = 0; on = false; for (const s in feeds) feeds[s].stop(); };
    /* Se llama al pintar la lista y cada pocos segundos: decide si toca escuchar y qué monedas. */
    function sync() {
      if (!o.active()) { if (on && !offT) offT = setTimeout(halt, 8000); return; }
      clearTimeout(offT); offT = 0; on = true;
      const by = {}; let n = 0;
      for (const r of o.box.querySelectorAll('.watch-row[data-symbol]')) {
        if (io && !watched.has(r)) { watched.add(r); io.observe(r); } else if (!io) seen.add(r);
        const k = r.dataset.symbol, q = o.parse(k), S = SRC[q.src]; if (!S || n >= MAX || (S.gzip && typeof DecompressionStream !== 'function')) continue;
        const id = S.id(q.sym); (keyOf[q.src] = keyOf[q.src] || {})[id] = k; (by[q.src] = by[q.src] || []).push(id); n++;
      }
      for (const r of seen) if (!r.isConnected) { seen.delete(r); if (io) io.unobserve(r); }
      for (const s of new Set([...Object.keys(feeds), ...Object.keys(by)])) { if (!feeds[s]) feeds[s] = feed(s, (id, p, op) => { const k = keyOf[s][id]; if (k) put(k, p, op); }); feeds[s].set(by[s] || []); }
      /* BingX: si su conexión en vivo no contesta, sus precios se consultan cada 12 s (en vez de cada 30) mientras la lista está a la vista. */
      if (o.poll && !o.lite() && Date.now() - pollAt > 12000) { const mute = Object.keys(by).filter(s => SRC[s].gzip && feeds[s].quiet()); if (mute.length) { pollAt = Date.now(); for (const s of mute) o.poll(s).then(l => { const m = keyOf[s]; if (on) for (const x of l) if (m[x.sym]) put(m[x.sym], x.last, x.last / (1 + x.chg / 100)); }).catch(() => {}); } }
    }
    return {sync, tick: (k, p) => put(k, p, 0, true), status: () => Object.fromEntries(Object.entries(feeds).map(([s, f]) => [s, f.live()]))};
  }
  const api = {SRC, create, change, tailAt, dash};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CCTWlLive = api;
})(typeof window !== 'undefined' ? window : globalThis);
