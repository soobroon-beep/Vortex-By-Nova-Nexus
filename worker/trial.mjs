/* VORTEX · Prueba de Infinity (7 días gratis, sin tarjeta). TODO se decide aquí, en el servidor; la app solo pregunta y enseña lo que se le diga.

   A quién se le ofrece:
   · «inicio»: todas las cuentas que ya existían cuando se estrenó (SINCE), sin esperar.
   · «uso»: cuentas con 7 días o más de creadas (la fecha la da Firebase, no la app) y usadas al menos 3 días distintos.
   · «suerte»: 1 de cada 20 cuentas recién creadas, sorteada una sola vez, con tope de 5 al día. Solo entra al sorteo la PRIMERA cuenta nueva
     que se ve en cada aparato y en cada red al mes: crear cuentas una tras otra no da más boletos.
   A quién no: a quien ya tuvo la prueba, un plan pagado, Infinity por BingX o cualquier otra prueba.
   Al activarla: una vez por cuenta y por aparato, y máximo 5 por red al mes (los celulares de una misma compañía comparten red: por eso no es 1).

   Estado en el servidor: tr:{uid} = {c: creada, f: primera vez vista, d: días de uso, luck: 1|0, offer, at} · itrial:{uid} = prueba usada */
import {fsGet, syncPlan, accessToken, decode, PROJECT} from './fbauth.mjs';

/* Cuentas creadas antes de estrenar la prueba (15 dic 2026, hora de México): a todas se les ofrece de una vez, decisión de Víctor */
export const SINCE = Date.UTC(2026, 11, 16, 6);
export const RULES = {days: 7, minAge: 7, minUse: 3, luckOneIn: 20, luckMaxDay: 5, newDays: 3, perNet: 5};
const DAY = 864e5, dayOf = t => new Date(t - 6 * 36e5).toISOString().slice(0, 10); // día en hora del centro de México
const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('vx-trial:' + s)))].slice(0, 12).map(x => x.toString(16).padStart(2, '0')).join('');

/* ¿Ya tuvo algún plan? (payTier y refTier pueden decir «free»: eso NO cuenta como haber tenido uno) */
export function hadPlan(p) {
  if (!p) return false; const has = t => t === 'plus' || t === 'infinity';
  return p.by === 'creador' || has(p.payTier) || +p.payEnd > 0 || has(p.refTier) || has(p.trialTier) || +p.trialEnd > 0 || (!('payTier' in p) && !('refTier' in p) && has(p.tier));
}
/* Cuándo se creó la cuenta, según Firebase */
export async function createdAt(sa, uid, fetchFn) {
  try {
    const r = await fetchFn(`https://identitytoolkit.googleapis.com/v1/projects/${sa.project_id || PROJECT}/accounts:lookup`, {method: 'POST', headers: {authorization: 'Bearer ' + await accessToken(sa, fetchFn, Date.now(), 'https://www.googleapis.com/auth/identitytoolkit'), 'content-type': 'application/json'}, body: JSON.stringify({localId: [uid]})});
    const j = await r.json(), c = +(j && j.users && j.users[0] && j.users[0].createdAt); return r.ok && c > 0 ? c : 0;
  } catch { return 0; }
}
/* Uso anterior a esta función: el latido de la app (presence) ya sabe desde cuándo y cuántas veces se abrió VORTEX con esta cuenta */
export async function usedBefore(sa, uid, fetchFn) {
  try {
    const r = await fetchFn(`https://firestore.googleapis.com/v1/projects/${sa.project_id || PROJECT}/databases/(default)/documents:runQuery`, {method: 'POST', headers: {authorization: 'Bearer ' + await accessToken(sa, fetchFn), 'content-type': 'application/json'},
      body: JSON.stringify({structuredQuery: {from: [{collectionId: 'presence'}], where: {fieldFilter: {field: {fieldPath: 'uid'}, op: 'EQUAL', value: {stringValue: uid}}}, limit: 10}})});
    const j = await r.json(); if (!r.ok || !Array.isArray(j)) return false;
    return j.some(x => { const f = x.document && x.document.fields; if (!f) return false; const at = Date.parse(decode(f.at)), first = Date.parse(decode(f.first)); return +decode(f.n) >= RULES.minUse && at - first >= (RULES.minUse - 1) * DAY; });
  } catch { return false; }
}
const rollDice = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 2 ** 32 < 1 / RULES.luckOneIn; };

/* Guarda el día de uso y decide si hay oferta. Devuelve '' | 'inicio' | 'uso' | 'suerte' */
export async function decide(S, sa, uid, ctx, {fetchFn = fetch, now = Date.now(), roll = rollDice} = {}) {
  if (await S.mget('itrial:' + uid)) return '';
  if (hadPlan(await fsGet(sa, 'plans/' + uid, fetchFn))) return '';
  const k = 'tr:' + uid, s = (await S.mget(k)) || {f: now, d: []}, before = JSON.stringify(s), today = dayOf(now);
  if (!s.c) s.c = await createdAt(sa, uid, fetchFn); const age = (now - (s.c || s.f)) / DAY; // si Firebase no responde cuenta desde la primera vez que se vio aquí
  if (!s.d.includes(today)) s.d = [...s.d, today].slice(-RULES.minUse);
  if (!s.offer && s.c && s.c < SINCE) { s.offer = 'inicio'; s.at = now; }
  if (!s.offer && age >= RULES.minAge) {
    if (s.d.length < RULES.minUse && s.p !== today) { s.p = today; if (await usedBefore(sa, uid, fetchFn)) s.old = 1; }
    if (s.d.length >= RULES.minUse || s.old) { s.offer = 'uso'; s.at = now; }
  }
  if (!s.offer && s.luck == null && s.c && age < RULES.newDays) { // el sorteo necesita la fecha real de la cuenta
    s.luck = 0; const dk = 'trl-dev:' + ctx.dev, nk = 'trl-net:' + ctx.net;
    if (ctx.dev && ctx.net && !(await S.mget(dk)) && !(await S.mget(nk))) {
      await S.mset(dk, 1, 365 * DAY); await S.mset(nk, 1, 30 * DAY);
      const day = 'trl-day:' + today, n = +(await S.mget(day)) || 0;
      if (n < RULES.luckMaxDay && roll()) { s.luck = 1; s.offer = 'suerte'; s.at = now; await S.mset(day, n + 1, 3 * DAY); }
    }
  }
  if (JSON.stringify(s) !== before) await S.mset(k, s);
  return s.offer || '';
}

export async function trialRoute(req, env, b, {who, sa, S, json, fetchFn = fetch, now = Date.now(), roll}) {
  const dev = typeof b.dev === 'string' && /^[A-Za-z0-9]{16,32}$/.test(b.dev) ? await hash('dev:' + b.dev) : '', ip = req.headers.get('cf-connecting-ip') || '', net = ip ? await hash('net:' + (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip)) : ''; // IPv6: la red (los primeros 64 bits), no el aparato
  const offer = await decide(S, sa, who.uid, {dev, net}, {fetchFn, now, ...(roll ? {roll} : {})});
  if (b.op !== 'start') return json({ok: true, offer, days: RULES.days});
  if (!offer) return json({ok: false, error: 'Esta cuenta no tiene una prueba disponible'}, 403);
  if (dev && await S.mget('itrial-dev:' + dev)) return json({ok: false, used: true, error: 'En este aparato ya se usó una prueba de Infinity'}, 409);
  const nk = 'itrial-net:' + net, list = net ? ((await S.mget(nk)) || []).filter(t => now - t < 30 * DAY) : [];
  if (list.length >= RULES.perNet) return json({ok: false, error: 'Ya se activaron varias pruebas desde tu red este mes. Inténtalo desde otra conexión.'}, 429);
  const trialEnd = now + RULES.days * DAY;
  await S.mset('itrial:' + who.uid, {end: trialEnd, at: now, by: offer}); // primero se marca como usada: dos toques seguidos no dan dos pruebas
  let tier; try { tier = await syncPlan(sa, who.uid, {trialTier: 'infinity', trialEnd, trialKind: 'infinity7'}, fetchFn); }
  catch (e) { await S.mset('itrial:' + who.uid, null); return json({ok: false, error: 'No se pudo activar ahora; inténtalo en un momento'}, 502); } // si no se guardó el plan, no se pierde la prueba
  if (dev) await S.mset('itrial-dev:' + dev, 1); if (net) await S.mset(nk, [...list, now], 31 * DAY);
  return json({ok: true, tier, trialEnd});
}
