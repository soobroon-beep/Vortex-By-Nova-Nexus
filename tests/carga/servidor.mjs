/* Entorno AISLADO de pruebas de carga: los Workers de VORTEX corriendo en workerd (el mismo motor de Cloudflare) en tu máquina, con base D1 y KV locales.
   Todo lo externo es simulado: Google (llaves de sesión), exchanges, Yahoo, Stripe y el servicio de notificaciones. No sale nada a internet ni toca producción.
   Uso: NODE_PATH con miniflare@4, esbuild y ws → node tests/carga/servidor.mjs [repo] · luego k6 run tests/carga/carga.js (ver tests/carga/LEEME.md) */
import {createRequire} from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto'; import {fileURLToPath} from 'node:url';
const require = createRequire(import.meta.url), {Miniflare, Response: R} = require('miniflare'), {WebSocketServer} = require('ws'), esbuild = require('esbuild');
const root = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..')), N = +(process.env.USUARIOS || 1000), out = process.env.SALIDA || '/tmp/vortex-carga'; fs.mkdirSync(out, {recursive: true});
/* sesiones de prueba firmadas con una llave propia: el servidor las verifica igual que las de Google */
const {publicKey, privateKey} = crypto.generateKeyPairSync('rsa', {modulusLength: 2048}), jwk = {...publicKey.export({format: 'jwk'}), kid: 'carga', alg: 'RS256', use: 'sig'}, b = x => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url');
const now = Math.floor(Date.now() / 1000), tok = uid => { const h = b({alg: 'RS256', kid: 'carga'}) + '.' + b({aud: 'criptochart-bd774', iss: 'https://securetoken.google.com/criptochart-bd774', sub: uid, email: uid + '@prueba.local', email_verified: true, iat: now - 60, auth_time: now - 60, exp: now + 6 * 3600}); return h + '.' + crypto.sign('RSA-SHA256', Buffer.from(h), privateKey).toString('base64url'); };
const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const keys = {p256dh: ecdh.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url')};
fs.writeFileSync(path.join(out, 'usuarios.json'), JSON.stringify(Array.from({length: N}, (_, i) => { const uid = 'Prueba' + String(i).padStart(10, '0'); return {uid, t: tok(uid), id: 'carga_' + String(i).padStart(20, '0'), sub: {endpoint: 'https://fcm.googleapis.com/fcm/send/c' + i, keys}}; })));
/* proveedores simulados, con la demora típica de uno real */
const S = {push: new Map(), ext: 0, price: 100, slow: 40}; const wait = ms => new Promise(r => setTimeout(r, ms));
const js = (o, h) => new R(JSON.stringify(o), {headers: {'content-type': 'application/json', ...h}});
async function outside(req) {
  const u = new URL(req.url); S.ext++; await wait(S.slow);
  if (u.hostname === 'fcm.googleapis.com') { S.push.set(u.pathname, (S.push.get(u.pathname) || 0) + 1); return new R('', {status: 201}); }
  if (u.pathname.includes('/jwk/')) return js({keys: [jwk]}, {'cache-control': 'max-age=3600'});
  if (u.pathname.endsWith('/ticker/price')) return js(['BTCUSDT', 'ETHUSDT', 'SOLUSDT', 'BNBUSDT', 'XRPUSDT'].map(s => ({symbol: s, price: String(S.price)})));
  if (u.pathname.endsWith('/klines')) return js(Array.from({length: 61}, (_, i) => [i, '100', '100', '100', '100', '1']));
  if (u.hostname.includes('yahoo')) return js({chart: {result: [{meta: {regularMarketPrice: 100, chartPreviousClose: 99, currency: 'USD', symbol: 'AAPL'}, timestamp: [now - 7200, now - 3600], indicators: {quote: [{open: [1, 2], high: [2, 3], low: [1, 1], close: [2, 2], volume: [5, 5]}]}}]}});
  if (u.hostname === 'api.stripe.com') return js({data: []});
  return js({code: 0, data: Array.from({length: 300}, (_, i) => ({symbol: `C${i}-USDT`, lastPrice: '1', priceChangePercent: '1', quoteVolume: '1'}))});
}
const mods = f => [{type: 'ESModule', path: 'w.mjs', contents: esbuild.buildSync({stdin: {contents: `export {default} from './${f}'`, resolveDir: path.join(root, 'worker')}, bundle: true, format: 'esm', write: false, logLevel: 'error'}).outputFiles[0].text}]; // se empaqueta como lo hace wrangler
const ORIGIN = 'https://vortex-nexus.pages.dev', base = {modulesRoot: '/', compatibilityDate: process.env.FECHA || '2026-08-01', outboundService: outside};
const push = new Miniflare({...base, name: 'vortex-push', modules: mods('push-alerts.mjs'), host: '127.0.0.1', port: 8801, kvNamespaces: ['KV'], d1Databases: ['DB'], serviceBindings: {SELF: 'vortex-push'}, bindings: {ALLOWED_ORIGIN: ORIGIN, ...(process.env.PUSH_PER_BATCH ? {PUSH_PER_BATCH: process.env.PUSH_PER_BATCH} : {})}});
const pay = new Miniflare({...base, name: 'vortex-pay', modules: mods('pay.mjs'), host: '127.0.0.1', port: 8802, kvNamespaces: ['KV'], bindings: {ALLOWED_ORIGIN: ORIGIN, STRIPE_SECRET_KEY: 'sk_prueba', PRICE_PLUS: '99', PRICE_INFINITY: '249'}});
const ex = new Miniflare({...base, name: 'vortex-exchange', modules: mods('exchange-proxy.mjs'), host: '127.0.0.1', port: 8803, bindings: {ALLOWED_ORIGIN: ORIGIN}});
await Promise.all([push.ready, pay.ready, ex.ready]);
/* precios simulados por WebSocket, con el formato de Binance (en producción cada persona se conecta directo al exchange, no a VORTEX) */
const wss = new WebSocketServer({port: 8804}); let px = 88000; setInterval(() => { px += (Math.random() - .5) * 20; const m = JSON.stringify({stream: 'btcusdt@aggTrade', data: {e: 'aggTrade', E: Date.now(), T: Date.now(), p: px.toFixed(2), q: '0.01'}}); for (const c of wss.clients) if (c.readyState === 1) c.send(m); }, 200);
/* control: /ronda = la revisión de cada minuto · /precio?v= · /estado · /limpiar */
const cron = async () => { const w = await push.getWorker('vortex-push'), t = performance.now(), n0 = [...S.push.values()].reduce((a, b) => a + b, 0); await w.scheduled({scheduledTime: new Date(), cron: '* * * * *'}); return {ms: Math.round(performance.now() - t), avisos: [...S.push.values()].reduce((a, b) => a + b, 0) - n0}; };
http.createServer(async (q, r) => { const u = new URL(q.url, 'http://x'); let o = {}; try { if (u.pathname === '/ronda') o = await cron(); if (u.pathname === '/precio') S.price = +u.searchParams.get('v'); if (u.pathname === '/limpiar') S.push.clear();
  const mem = pid => { try { return Math.round(+fs.readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+)/)[1] / 1024); } catch { return 0; } }, ps = fs.readdirSync('/proc').filter(x => /^\d+$/.test(x)).filter(x => { try { return /workerd/.test(fs.readFileSync(`/proc/${x}/cmdline`, 'utf8')); } catch { return false; } });
  const cpu = ps.map(p => { try { const f = fs.readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' '); return (+f[11] + +f[12]) / 100; } catch { return 0; } });
  Object.assign(o, {ws: wss.clients.size, externas: S.ext, celulares: S.push.size, avisados: [...S.push.values()].reduce((a, b) => a + b, 0), repetidos: [...S.push.values()].filter(x => x > 1).length, ram: ps.map(mem), cpu}); } catch (e) { o = {error: e.message}; } r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o)); }).listen(8805);
console.log('listo · push 8801 · pagos 8802 · puente 8803 · precios 8804 · control 8805 ·', N, 'usuarios de prueba en', out);
process.on('SIGTERM', async () => { await Promise.all([push.dispose(), pay.dispose(), ex.dispose()]); process.exit(0); });
