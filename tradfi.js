/* Mercados tradicionales: acciones, ETFs, índices, forex y materias primas.
   En Mi seguimiento se guardan como «SÍMBOLO@yh» (AAPL@yh, ^GSPC@yh, EURUSD=X@yh, GC=F@yh).
   Los datos son públicos (Yahoo Finance) y llegan por el servidor de VORTEX (Worker «vortex-push»: /yh velas, /yhq precios, /yhs buscador).
   Algunas bolsas entregan con unos minutos de retraso; nunca se inventan datos. */
(function (root) {
  'use strict';
  const SRV = 'https://vortex-push.soobroon.workers.dev';
  const CATS = {stock: 'Acciones', etf: 'ETFs', index: 'Índices', forex: 'Forex', commodity: 'Materias primas'};
  const list = (cat, rows) => rows.map(([sym, label, name]) => ({sym, label, name, cat}));
  // Lo más buscado de cada mercado (el buscador además encuentra cualquier otro símbolo)
  const CATALOG = [
    ...list('index', [['^GSPC', 'SPX', 'S&P 500'], ['^NDX', 'NDX', 'Nasdaq 100'], ['^DJI', 'DJI', 'Dow Jones'], ['^IXIC', 'IXIC', 'Nasdaq Composite'], ['^RUT', 'RUT', 'Russell 2000'], ['DX-Y.NYB', 'DXY', 'Índice del dólar'], ['^VIX', 'VIX', 'Volatilidad (VIX)'], ['^TNX', 'US10Y', 'Bono de EE. UU. a 10 años'], ['ES=F', 'ES', 'Futuros del S&P 500'], ['NQ=F', 'NQ', 'Futuros del Nasdaq 100'], ['^MXX', 'IPC', 'Bolsa Mexicana (IPC)'], ['^GDAXI', 'DAX', 'Alemania 40'], ['^FTSE', 'FTSE', 'Reino Unido 100'], ['^FCHI', 'CAC40', 'Francia 40'], ['^N225', 'NI225', 'Nikkei 225'], ['^HSI', 'HSI', 'Hang Seng'], ['^BVSP', 'IBOV', 'Bovespa']]),
    ...list('commodity', [['GC=F', 'ORO', 'Oro (futuros) · Gold XAU'], ['SI=F', 'PLATA', 'Plata (futuros) · Silver XAG'], ['CL=F', 'WTI', 'Petróleo WTI · Oil'], ['BZ=F', 'BRENT', 'Petróleo Brent · Oil'], ['NG=F', 'GASNAT', 'Gas natural'], ['HG=F', 'COBRE', 'Cobre · Copper'], ['PL=F', 'PLATINO', 'Platino'], ['PA=F', 'PALADIO', 'Paladio'], ['ZC=F', 'MAIZ', 'Maíz · Corn'], ['ZW=F', 'TRIGO', 'Trigo · Wheat'], ['ZS=F', 'SOYA', 'Soya · Soybeans'], ['KC=F', 'CAFE', 'Café · Coffee'], ['SB=F', 'AZUCAR', 'Azúcar · Sugar'], ['CC=F', 'CACAO', 'Cacao · Cocoa'], ['CT=F', 'ALGODON', 'Algodón · Cotton']]),
    ...list('forex', [['EURUSD=X', 'EUR/USD', 'Euro / Dólar'], ['GBPUSD=X', 'GBP/USD', 'Libra / Dólar'], ['USDJPY=X', 'USD/JPY', 'Dólar / Yen'], ['USDMXN=X', 'USD/MXN', 'Dólar / Peso mexicano'], ['EURMXN=X', 'EUR/MXN', 'Euro / Peso mexicano'], ['USDCHF=X', 'USD/CHF', 'Dólar / Franco suizo'], ['AUDUSD=X', 'AUD/USD', 'Dólar australiano / Dólar'], ['USDCAD=X', 'USD/CAD', 'Dólar / Dólar canadiense'], ['NZDUSD=X', 'NZD/USD', 'Dólar neozelandés / Dólar'], ['EURGBP=X', 'EUR/GBP', 'Euro / Libra'], ['EURJPY=X', 'EUR/JPY', 'Euro / Yen'], ['GBPJPY=X', 'GBP/JPY', 'Libra / Yen'], ['USDBRL=X', 'USD/BRL', 'Dólar / Real'], ['USDCOP=X', 'USD/COP', 'Dólar / Peso colombiano'], ['USDARS=X', 'USD/ARS', 'Dólar / Peso argentino'], ['USDCNY=X', 'USD/CNY', 'Dólar / Yuan']]),
    ...list('stock', [['AAPL', 'AAPL', 'Apple'], ['NVDA', 'NVDA', 'NVIDIA'], ['TSLA', 'TSLA', 'Tesla'], ['MSFT', 'MSFT', 'Microsoft'], ['AMZN', 'AMZN', 'Amazon'], ['GOOGL', 'GOOGL', 'Alphabet (Google)'], ['META', 'META', 'Meta'], ['AMD', 'AMD', 'AMD'], ['NFLX', 'NFLX', 'Netflix'], ['COIN', 'COIN', 'Coinbase'], ['MSTR', 'MSTR', 'Strategy (MicroStrategy)'], ['PLTR', 'PLTR', 'Palantir'], ['AVGO', 'AVGO', 'Broadcom'], ['TSM', 'TSM', 'TSMC'], ['INTC', 'INTC', 'Intel'], ['JPM', 'JPM', 'JPMorgan'], ['V', 'V', 'Visa'], ['KO', 'KO', 'Coca-Cola'], ['DIS', 'DIS', 'Disney'], ['BABA', 'BABA', 'Alibaba'], ['WALMEX.MX', 'WALMEX', 'Walmart de México'], ['GFNORTEO.MX', 'GFNORTE', 'Banorte'], ['AMXB.MX', 'AMX', 'América Móvil'], ['CEMEXCPO.MX', 'CEMEX', 'Cemex'], ['FEMSAUBD.MX', 'FEMSA', 'FEMSA'], ['GMEXICOB.MX', 'GMEXICO', 'Grupo México']]),
    ...list('etf', [['SPY', 'SPY', 'ETF del S&P 500'], ['QQQ', 'QQQ', 'ETF del Nasdaq 100'], ['DIA', 'DIA', 'ETF del Dow Jones'], ['IWM', 'IWM', 'ETF del Russell 2000'], ['GLD', 'GLD', 'ETF de oro'], ['SLV', 'SLV', 'ETF de plata'], ['USO', 'USO', 'ETF de petróleo'], ['TLT', 'TLT', 'Bonos del Tesoro 20+ años'], ['IBIT', 'IBIT', 'ETF de Bitcoin (BlackRock)'], ['ETHA', 'ETHA', 'ETF de Ethereum (BlackRock)'], ['VOO', 'VOO', 'Vanguard S&P 500'], ['SOXL', 'SOXL', 'Semiconductores 3x']])
  ];
  const BY = new Map(CATALOG.map(x => [x.sym, x]));
  const VALID = /^\^?[A-Z0-9][A-Z0-9.=&-]{0,19}$/;
  const valid = s => VALID.test(String(s || ''));

  // Lo que encontró el buscador se recuerda para mostrar su nombre después
  const STORE = 'vx.tradfi.v1', seen = new Map();
  try { for (const x of JSON.parse(localStorage.getItem(STORE) || '[]')) if (x && valid(x.sym) && CATS[x.cat]) seen.set(x.sym, x); } catch {}
  const remember = rows => { for (const r of rows) if (!BY.has(r.sym)) seen.set(r.sym, r); try { localStorage.setItem(STORE, JSON.stringify([...seen.values()].slice(-200))); } catch {} };

  function guess(sym) {
    const fx = /^([A-Z]{3})([A-Z]{3})=X$/.exec(sym), one = /^([A-Z]{3})=X$/.exec(sym);
    if (fx) return {sym, label: fx[1] + '/' + fx[2], name: fx[1] + ' / ' + fx[2], cat: 'forex'};
    if (one) return {sym, label: 'USD/' + one[1], name: 'USD / ' + one[1], cat: 'forex'};
    if (/=F$/.test(sym)) return {sym, label: sym.slice(0, -2), name: 'Futuros ' + sym.slice(0, -2), cat: 'commodity'};
    if (sym[0] === '^') return {sym, label: sym.slice(1), name: 'Índice', cat: 'index'};
    return {sym, label: sym.replace(/\.[A-Z]{1,3}$/, ''), name: '', cat: 'stock'};
  }
  const info = sym => BY.get(sym) || seen.get(sym) || guess(String(sym));

  // Decimales en modo automático: el forex necesita 4–5 (3 en pares con yen); lo demás usa la regla normal de la app
  function decimals(sym, n) {
    if (info(sym).cat !== 'forex') return null;
    const a = Math.abs(n); return /JPY/.test(sym) ? 3 : a >= 500 ? 2 : a >= 10 ? 4 : 5;
  }

  const plain = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  const squash = s => plain(s).replace(/[^A-Z0-9]/g, '');
  /* Búsqueda en el catálogo: «oro», «gold», «eurusd», «apple», «sp500»… */
  function search(q, cat) {
    const t = squash(q), out = [];
    for (const x of [...CATALOG, ...seen.values()]) {
      if (cat && x.cat !== cat) continue;
      if (!t) { if (BY.has(x.sym)) out.push(Object.assign({score: 1}, x)); continue; }
      const l = squash(x.label), s = squash(x.sym), words = plain(x.name).split(/[^A-Z0-9&]+/).map(squash), nm = squash(x.name);
      const score = l === t || s === t ? 100 : words.includes(t) ? 80 : l.startsWith(t) || s.startsWith(t) ? 60 : words.some(w => w.startsWith(t)) ? 50 : t.length >= 3 && (nm.includes(t) || l.includes(t)) ? 20 : -1;
      if (score > 0) out.push(Object.assign({score}, x));
    }
    return out.sort((a, b) => b.score - a.score);
  }

  const browser = typeof document !== 'undefined';
  let fetcher = null;
  const setFetcher = f => { fetcher = f || null; };
  async function get(path) {
    if (fetcher) return fetcher(SRV + path);
    const r = await fetch(SRV + path, browser ? {signal: window.CCT_timed && window.CCT_timed(12000)} : {headers: {origin: 'https://vortex-nexus.pages.dev'}});
    if (!r.ok) throw Error('HTTP ' + r.status); return r.json();
  }

  const found = new Map(); // texto → resultados del servidor
  async function remote(q) {
    const key = String(q || '').trim().toUpperCase().slice(0, 30); if (!key) return [];
    if (found.has(key)) return found.get(key);
    const p = get('/yhs?q=' + encodeURIComponent(key)).then(j => {
      const rows = (Array.isArray(j && j.r) ? j.r : []).filter(x => x && valid(x.sym) && CATS[x.cat]).map(x => ({sym: x.sym, label: BY.has(x.sym) ? BY.get(x.sym).label : guess(x.sym).label, name: String(x.name || '').slice(0, 60), cat: x.cat, ex: String(x.ex || '').slice(0, 20)}));
      found.set(key, rows); return rows;
    }).catch(() => { found.delete(key); return []; });
    found.set(key, p); return p;
  }

  const QTTL = 20000, qc = new Map(); // precios: {p, prev, at}
  const quoteOf = sym => qc.get(sym);
  async function quotes(syms) {
    const now = Date.now(), want = [...new Set(syms)].filter(valid), todo = want.filter(s => { const c = qc.get(s); return !c || now - c.at >= QTTL; });
    for (let i = 0; i < todo.length; i += 20) {
      try {
        const j = await get('/yhq?s=' + encodeURIComponent(todo.slice(i, i + 20).join(',')));
        for (const [s, v] of Object.entries((j && j.q) || {})) if (v && Number.isFinite(v.p)) qc.set(s, {p: v.p, prev: v.prev, at: Date.now()});
      } catch {}
    }
    const out = {};
    for (const s of want) { const c = qc.get(s); if (c) out[s] = {last: c.p, chg: c.prev > 0 ? (c.p / c.prev - 1) * 100 : NaN}; }
    return out;
  }

  const TFS = new Set(['1m', '5m', '15m', '30m', '1h', '2h', '4h', '1d', '1w', '1M']);
  async function klines(sym, tf, limit = 1000) {
    if (!TFS.has(tf)) throw Error('Este mercado no tiene esa temporalidad');
    const j = await get(`/yh?s=${encodeURIComponent(sym)}&tf=${encodeURIComponent(tf)}`);
    const cs = j && Array.isArray(j.cs) ? j.cs : []; if (!cs.length) throw Error('Sin datos de ' + info(sym).label);
    return cs.slice(-limit);
  }

  const api = {CATS, CATALOG, TFS, valid, info, guess, remember, decimals, search, remote, quotes, quoteOf, klines, setFetcher};
  root.CCTTrad = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
