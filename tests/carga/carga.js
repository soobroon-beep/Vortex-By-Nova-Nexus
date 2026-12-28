// k6 · sesiones realistas de VORTEX contra el entorno aislado (servidor.mjs). k6 run -e VUS=1000 -e DUR=40s [-e GOLPE=1] tests/carga/carga.js
import http from 'k6/http'; import ws from 'k6/ws'; import {check, sleep} from 'k6'; import {SharedArray} from 'k6/data'; import {Trend, Rate, Counter} from 'k6/metrics';
const VUS = +(__ENV.VUS || 10), DUR = __ENV.DUR || '40s', GOLPE = !!__ENV.GOLPE, users = new SharedArray('u', () => JSON.parse(open((__ENV.SALIDA || '/tmp/vortex-carga') + '/usuarios.json')));
export const options = {scenarios: {uso: GOLPE ? {executor: 'per-vu-iterations', vus: VUS, iterations: 1, maxDuration: '90s'} : {executor: 'ramping-vus', startVUs: 0, stages: [{duration: '10s', target: VUS}, {duration: DUR, target: VUS}], gracefulRampDown: '5s', gracefulStop: '15s'}},
  thresholds: {fallos: [{threshold: 'rate<0.25', abortOnFail: true, delayAbortEval: '15s'}]}, summaryTrendStats: ['avg', 'med', 'p(95)', 'p(99)', 'max']}; // se detiene solo si más de 1 de cada 4 falla
const P = 'http://127.0.0.1:8801', PAY = 'http://127.0.0.1:8802', EX = 'http://127.0.0.1:8803', fallos = new Rate('fallos'), perdidos = new Counter('datos_perdidos'), wsLat = new Trend('ws_latencia', true), dur = {};
for (const k of ['registro', 'alerta', 'consulta_alertas', 'boveda', 'mercado', 'plan', 'puente']) dur[k] = new Trend('t_' + k, true);
export default function () {
  const u = users[(__VU - 1) % users.length], ip = `10.${__VU >> 8 & 255}.${__VU & 255}.7`, H = {headers: {origin: 'https://vortex-nexus.pages.dev', 'content-type': 'application/json', 'cf-connecting-ip': ip}}, think = GOLPE ? 0 : 1;
  const post = (k, url, b) => { const r = http.post(url, JSON.stringify(b), H); dur[k].add(r.timings.duration); fallos.add(!(r.status === 200)); return r; }, get = (k, url) => { const r = http.get(url, H); dur[k].add(r.timings.duration); fallos.add(!(r.status === 200)); return r; };
  const n = __ITER, al = (i, price) => ({id: `a${i}`, symbol: 'BTCUSDT', on: true, price, dir: 'up', note: '', firedAt: 0}), sync = (alerts, k) => post(k, P + '/sync', {id: u.id, uid: u.uid, idToken: u.t, sub: u.sub, alerts, move: {on: false}, since: 0});
  // abre la app: registro del aparato, su plan, datos de mercado y su bóveda
  check(sync([al(1, 100000 + n)], 'registro'), {registrado: r => r.status === 200}); post('plan', PAY + '/pay/status', {token: u.t}); get('mercado', P + '/mkt?u=' + encodeURIComponent('https://open-api.bingx.com/openApi/swap/v2/quote/ticker')); get('mercado', P + '/dom'); sleep(think * (.5 + Math.random()));
  const sec = `clave-${u.uid}-${n}`, s = post('boveda', P + '/vault/seal', {idToken: u.t, data: sec}); if (s.status === 200) { const o = post('boveda', P + '/vault/open', {idToken: u.t, box: s.json('box')}); if (o.status === 200 && o.json('data') !== sec) perdidos.add(1); }
  // crea y cambia alertas; lo guardado debe ser lo suyo
  sync([al(1, 100000 + n), al(2, 200000 + n)], 'alerta'); sleep(think * (.5 + Math.random())); sync([al(1, 100000 + n), al(2, 300000 + n), al(3, 5e5)], 'alerta');
  const g = post('consulta_alertas', P + '/pull', {id: u.id}); if (g.status === 200) { const a = g.json('alerts') || []; if (a.length !== 3 || a[1].price !== 300000 + n) perdidos.add(1); }
  get('puente', EX + '/?' + encodeURIComponent('https://open-api.bingx.com/openApi/swap/v2/user/balance?timestamp=1&signature=x')); get('mercado', P + '/yhq?s=AAPL');
  if (!GOLPE) ws.connect('ws://127.0.0.1:8804', {}, c => { c.on('message', m => wsLat.add(Date.now() - JSON.parse(m).data.E)); c.setTimeout(() => c.close(), 6000 + Math.random() * 3000); }); // mira el precio en vivo
}
