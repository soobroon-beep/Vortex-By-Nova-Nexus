/* Formato de los mensajes de Discord de VORTEX — funciones puras: las usan el navegador (discord.js) y el envío programado (scripts/discord-screener.js). */
(function (root) {
  'use strict';
  const COL = {up: 0x20bf9f, down: 0xf23645, info: 0x5865f2, long: 0x11cf77, short: 0xd11645, rng: 0x9b59b6};
  const fmt = n => { n = +n; if (!Number.isFinite(n)) return '—'; const a = Math.abs(n); return n.toLocaleString('en-US', {maximumFractionDigits: a >= 1000 ? 2 : a >= 1 ? 4 : 8}); };
  const baseOf = s => String(s).replace(/(USDT|USDC|FDUSD|BUSD)$/, '');
  /* ¿Moneda estable? Una sola regla para el Screener de la app, el del servidor y los bots: por nombre (lleva USD o es conocida)
     o porque vale ~1 dólar y en 24 h casi no se movió (atrapa las nuevas). t: ticker de 24 h de Binance */
  const STABLE = new Set(['DAI', 'EUR', 'AEUR', 'EURI', 'EURC', 'UST', 'USTC', 'GHO']);
  function isStable(t) {
    const b = baseOf(t.symbol), p = +t.lastPrice, h = +t.highPrice, l = +t.lowPrice; if (/USD/.test(b) || STABLE.has(b)) return true;
    return p > .97 && p < 1.03 && h >= l && l > 0 && (h / l - 1) < .006;
  }
  /* rows: [{symbol, price, sg: {side:'buy'|'sell', range, div, score 1-5, age 1-5}}] → lista de embeds (LONG, SHORT, RANGO); [] si ninguna cripto tiene señal */
  function signalEmbeds(tf, rows, analyzed) {
    const line = r => `**${baseOf(r.symbol)}** · ${fmt(r.price)} · ${'★'.repeat(r.sg.score)}${'☆'.repeat(Math.max(0, 5 - r.sg.score))}${r.sg.div ? ' · divergencia' : ''} · vela ${r.sg.age}/5`;
    const group = (title, arr, color) => arr.length ? {title: `${title} (${arr.length})`, description: arr.map(line).join('\n').slice(0, 3000), color} : null;
    const L = rows.filter(r => !r.sg.range && r.sg.side === 'buy'), S = rows.filter(r => !r.sg.range && r.sg.side !== 'buy'), R = rows.filter(r => r.sg.range);
    const em = [group('🟢 LONG', L, COL.long), group('🔴 SHORT', S, COL.short), group('🟣 RANGO', R, COL.rng)].filter(Boolean);
    if (!em.length) return []; // sin señales no se manda nada: solo se avisa cuando hay señal
    em[0].author = {name: `Screener Nova Nexus · ${tf}`};
    const n = (analyzed || []).length || rows.length;
    em[em.length - 1].footer = {text: `VORTEX · ${rows.length} con señal de ${n} analizadas · Top por volumen · Binance Spot`}; em[em.length - 1].timestamp = new Date().toISOString();
    return em;
  }
  const api = {COL, fmt, baseOf, isStable, signalEmbeds};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CCTDiscordFmt = api;
})(typeof self !== 'undefined' ? self : this);
