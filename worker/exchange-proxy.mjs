// VORTEX · puente con los exchanges (Cloudflare Worker «vortex-exchange»). Lo publica .github/workflows/deploy-exchange-worker.yml.
// ¿Para qué? Los exchanges (BingX, Binance, Bybit, OKX…) no dejan que una página web les hable directo (bloquean CORS).
// La app firma cada consulta EN TU DISPOSITIVO (con CCXT) y este Worker solo la reenvía tal cual al exchange y devuelve la respuesta.
// Tu Secret Key NUNCA llega aquí: solo viajan la API Key y la firma, igual que si tu navegador hablara directo con el exchange.
// Formato (el de CCXT con proxyUrl): https://vortex-exchange.<cuenta>.workers.dev/?<URL del exchange (codificada si lleva «?»)>
// Opcional: Ajustes → Variables → ALLOWED_ORIGIN = tus sitios separados por coma (por defecto https://soobroon-beep.github.io).
const DEFAULT_ORIGINS = 'https://soobroon-beep.github.io,https://vortex-nexus.pages.dev,https://dev.vortex-nexus.pages.dev';
// Solo se reenvía a los exchanges conocidos (dominio raíz o subdominio): así nadie puede usar el puente como proxy abierto hacia cualquier sitio.
export const EX_DOMAINS = ["asterdex.com", "backpack.exchange", "binance.com", "binance.us", "binance.vision", "bingx.com", "bitfinex.com", "bitget.com", "bitget.site", "bithumb.com", "bitmart.com", "bitso.com", "bitstamp.net", "blofin.com", "bybit.com", "bytick.com", "coinbase.com", "crypto.com", "deribit.com", "dydx.exchange", "dydx.trade", "gate.com", "gate.io", "gateio.ws", "gemini.com", "htx.com", "huobi.pro", "hyperliquid.xyz", "kraken.com", "kucoin.cc", "kucoin.com", "lbank.com", "lbkex.com", "lbkex.net", "mexc.com", "okx.cab", "okx.com", "phemex.com", "poloniex.com", "toobit.com", "upbit.com", "weex.com", "whitebit.com", "woox.io", "xt.com"];
const exAllowed = h => EX_DOMAINS.some(d => h === d || h.endsWith('.' + d));
const DROP = new Set(['host', 'origin', 'referer', 'cookie', 'content-length', 'connection', 'accept-encoding', 'x-forwarded-for', 'x-real-ip', 'true-client-ip']);

export function targetOf(reqUrl) { // URL del exchange que viene después del «?»
  const i = reqUrl.indexOf('?'); if (i < 0) return null;
  let t = reqUrl.slice(i + 1); if (/^https?%3A/i.test(t)) { try { t = decodeURIComponent(t); } catch { return null; } }
  let u; try { u = new URL(t); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
  const h = u.hostname.toLowerCase();
  // solo nombres de dominio públicos (nada de IPs, localhost ni redes internas)
  if (!exAllowed(h)) return null;
  if (!h.includes('.') || /^[\d.]+$/.test(h) || h.includes(':') || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(h) || h.endsWith('.workers.dev')) return null;
  return u;
}
/* Límite por IP (en memoria de cada instancia): el «origen» lo puede falsificar un programa, así que nadie puede usar
   este puente como proxy gratis a los exchanges a gran escala (gastaría tu cuota y haría que bloquearan a Cloudflare). */
const hits = new Map(); export const IP_PER_MIN = 240;
export function allowIp(ip, now = Date.now()) { const h = (hits.get(ip) || []).filter(t => now - t < 60e3); if (h.length >= IP_PER_MIN) { hits.set(ip, h); return false; } h.push(now); hits.set(ip, h); if (hits.size > 5000) hits.clear(); return true; }
export function originOk(origin, env) {
  const allowed = String((env && env.ALLOWED_ORIGIN) || DEFAULT_ORIGINS).split(',').map(s => s.trim()).filter(Boolean);
  return allowed.includes(origin) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

export default {
  async fetch(req, env) {
    const origin = req.headers.get('origin') || '', ok = originOk(origin, env);
    const cors = {'access-control-allow-origin': ok ? origin : 'null', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS', 'access-control-allow-headers': req.headers.get('access-control-request-headers') || '*', 'access-control-expose-headers': '*', 'access-control-max-age': '86400', vary: 'origin'};
    if (req.method === 'OPTIONS') return new Response(null, {status: 204, headers: cors});
    if (!ok) return new Response('Origen no permitido', {status: 403, headers: cors});
    let rlOk = true; if (env && env.RL && typeof env.RL.limit === 'function') { try { rlOk = !!(await env.RL.limit({key: 'ip:' + (req.headers.get('cf-connecting-ip') || 'x')})).success; } catch {} } // tope repartido en toda la red de Cloudflare
    if (!rlOk || !allowIp(req.headers.get('cf-connecting-ip') || 'x')) return new Response(JSON.stringify({error: 'Demasiadas peticiones seguidas; espera un momento'}), {status: 429, headers: {...cors, 'content-type': 'application/json', 'retry-after': '20'}});
    if (+(req.headers.get('content-length') || 0) > 256 * 1024) return new Response('Demasiado grande', {status: 413, headers: cors});
    const t = targetOf(req.url); if (!t) return new Response('Destino no válido', {status: 400, headers: cors});
    const headers = new Headers(); for (const [k, v] of req.headers) { const l = k.toLowerCase(); if (!DROP.has(l) && !l.startsWith('cf-') && !l.startsWith('sec-') && !l.startsWith('access-control-')) headers.set(k, v); }
    const init = {method: req.method, headers, redirect: 'manual'}; if (!['GET', 'HEAD'].includes(req.method)) init.body = await req.arrayBuffer();
    let r; try { r = await fetch(t.toString(), init); } catch (e) { return new Response(JSON.stringify({error: 'No se pudo contactar al exchange: ' + (e && e.message || e)}), {status: 502, headers: {...cors, 'content-type': 'application/json'}}); }
    const out = new Headers(cors); const ct = r.headers.get('content-type'); if (ct) out.set('content-type', ct);
    return new Response(r.body, {status: r.status, headers: out});
  }
};
