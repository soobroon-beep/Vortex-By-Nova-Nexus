/* VORTEX · Tope diario de IA por persona (Worker «vortex-push»).
   La IA es gratis y su cupo se reparte entre todos: sin tope, una sola persona podría dejar sin IA a las demás.
   Se cuenta por cuenta (sesión de Firebase comprobada) o, sin sesión, por IP; solo cuentan las respuestas que sí llegaron.
   Se guarda en la base D1; no se guarda qué se preguntó ni el correo ni la IP (solo una huella). Si la base falla, cuenta en memoria: nunca deja sin IA por un error propio.
   Cambiar los topes: LIMITS. El día empieza a las 00:00 UTC, cuando se renueva el cupo gratis de Cloudflare. */
import {verifyIdToken, saOf, fsGet} from './fbauth.mjs';

export const LIMITS = {ia: 40, img: 12, pixel: 60}; // ia: chat, briefing, laboratorio, consejos… (las capturas cuentan aquí y además en img)
export const kindsOf = task => task === 'pixel' ? ['pixel'] : task === 'see' ? [] : task === 'vision' ? ['ia', 'img'] : ['ia'];
const day = now => new Date(now).toISOString().slice(0, 10), nextDay = now => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1); };
const hash = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('vx-ia:' + t)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
const mem = new Map(), made = new WeakMap(), owner = new Map();
export const resetUse = () => { mem.clear(); owner.clear(); };

async function table(db) {
  if (!made.has(db)) made.set(db, db.batch([db.prepare('CREATE TABLE IF NOT EXISTS ai_use (who TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (who, day, kind))'), db.prepare("DELETE FROM ai_use WHERE day < date('now', '-7 day')")]).catch(e => { made.delete(db); throw e; }));
  return made.get(db);
}
export async function whoIs(req, idToken, fetchFn = fetch) { // {id, uid}: la cuenta si la sesión es auténtica; si no, la IP
  if (idToken && typeof idToken === 'string' && idToken.length < 5000) { try { const u = await verifyIdToken(idToken, {fetchFn}); if (u && u.uid) return {id: 'u' + await hash(u.uid), uid: u.uid}; } catch {} }
  return {id: 'i' + await hash(req.headers.get('cf-connecting-ip') || 'x'), uid: ''};
}
export async function used(env, id, now = Date.now()) {
  const d = day(now), out = {ia: 0, img: 0, pixel: 0};
  if (env.DB) { try { await table(env.DB); const r = await env.DB.prepare('SELECT kind, n FROM ai_use WHERE who = ? AND day = ?').bind(id, d).all(); for (const x of r.results || []) out[x.kind] = +x.n || 0; return out; } catch {} }
  for (const k of Object.keys(out)) out[k] = mem.get(id + d + k) || 0; return out;
}
export async function count(env, id, task, now = Date.now()) {
  const d = day(now), ks = kindsOf(task); if (!ks.length) return;
  if (env.DB) { try { await table(env.DB); await env.DB.batch(ks.map(k => env.DB.prepare('INSERT INTO ai_use (who, day, kind, n) VALUES (?, ?, ?, 1) ON CONFLICT(who, day, kind) DO UPDATE SET n = n + 1').bind(id, d, k))); return; } catch {} }
  if (mem.size > 20000) mem.clear(); for (const k of ks) mem.set(id + d + k, (mem.get(id + d + k) || 0) + 1);
}
async function isOwner(env, uid, now, fetchFn) { // la cuenta del creador no tiene tope (prueba y revisa la app)
  if (!uid) return false; const c = owner.get(uid); if (c && now - c.t < 36e5) return c.v; const sa = saOf(env); if (!sa) return false;
  try { const p = await fsGet(sa, 'plans/' + uid, fetchFn), v = !!(p && p.by === 'creador'); if (owner.size > 5000) owner.clear(); owner.set(uid, {t: now, v}); return v; } catch { return false; }
}
/* → null si puede seguir, o el motivo: {kind: 'daily', what, max, reset, error} */
export async function over(env, who, task, now = Date.now(), fetchFn = fetch) {
  const ks = kindsOf(task); if (!ks.length) return null; const u = await used(env, who.id, now), k = ks.find(x => u[x] >= LIMITS[x]); if (!k || await isOwner(env, who.uid, now, fetchFn)) return null;
  return {kind: 'daily', what: k, max: LIMITS[k], reset: nextDay(now), error: k === 'img' ? `Ya usaste tus ${LIMITS.img} análisis de captura de hoy. Puedes seguir preguntando sin captura.` : `Ya usaste tus ${LIMITS[k]} consultas de IA de hoy.`};
}
export async function state(env, who, now = Date.now(), fetchFn = fetch) { const u = await used(env, who.id, now); return {used: u, max: LIMITS, reset: nextDay(now), free: await isOwner(env, who.uid, now, fetchFn)}; }
