// VORTEX · Avisa al creador cuando la app de alguien falla. Lo corre el Motor cada 5 min (scripts/motor.js):
// pregunta a la página (/api/falla) por lo nuevo que amerita aviso y lo manda a sus dispositivos por el servidor de avisos (kind «falla»).
// Se identifica con un comprobante firmado por la cuenta de servicio (dura 5 min): no hay secretos nuevos.
'use strict';
const crypto = require('crypto'), {botPushKey} = require('./bot-push-key.js');
const SITE = process.env.SITE_URL || 'https://vortex-nexus.pages.dev', PUSH = process.env.PUSH_URL || 'https://vortex-push.soobroon.workers.dev';
const b64 = o => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
function serverToken(sa, now = Date.now()) { const t = Math.floor(now / 1000), h = b64({alg: 'RS256', typ: 'JWT', kid: sa.private_key_id}) + '.' + b64({iss: sa.client_email, aud: 'vortex-fallas', iat: t, exp: t + 300}); return h + '.' + crypto.createSign('RSA-SHA256').update(h).sign(sa.private_key).toString('base64url'); }
const WHAT = {arranque: 'VORTEX no abrió', sesion: 'Falló el inicio de sesión', pago: 'Falló un pago', orden: 'Falló una orden', reporte: 'Reportaron un enlace compartido', archivo: 'No cargó un archivo'};
function message(L) { const x = L[0], n = L.length; return {title: n > 1 ? `VORTEX · ${n} fallas nuevas` : 'VORTEX · ' + (WHAT[x.kind] || 'Falla nueva'), body: `${x.msg}`.slice(0, 180) + ` · ${x.devs} ${x.devs === 1 ? 'aparato' : 'aparatos'}${x.ver ? ' · v' + x.ver : ''}`, tag: 'falla-' + x.fp}; }
async function run(raw, uid, fetchFn = fetch) {
  let sa; try { sa = JSON.parse(raw); } catch { return 0; } if (!sa.private_key || !uid) return 0;
  const r = await fetchFn(SITE + '/api/falla?nuevas=1&marcar=1', {headers: {authorization: 'Bearer ' + serverToken(sa)}, signal: AbortSignal.timeout(20000)}); if (!r.ok) throw new Error('fallas: HTTP ' + r.status);
  const L = (await r.json()).list || []; if (!L.length) return 0;
  await fetchFn(PUSH + '/bot-push', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({key: botPushKey(raw), uid, kind: 'falla', msgs: [message(L)]}), signal: AbortSignal.timeout(20000)}); return L.length;
}
module.exports = {serverToken, message, run};
