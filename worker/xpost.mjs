/* VORTEX · Publicar en X (solo la cuenta del creador).
   El navegador no puede llamar a la API de X, así que la app manda aquí el texto y la captura con tu sesión de Google.
   Las 4 claves de tu app de X viven como secretos del Worker (nunca en el código ni en el navegador):
   X_API_KEY, X_API_SECRET, X_ACCESS_TOKEN, X_ACCESS_SECRET (firma OAuth 1.0a de usuario).
   Nunca se reintenta solo: así no sale repetido ni se cobra dos veces. */
import {verifyIdToken, saOf, fsGet} from './fbauth.mjs';

const MEDIA_URL = 'https://api.x.com/2/media/upload', TWEET_URL = 'https://api.x.com/2/tweets';
const MAX_IMG = 5 * 1024 * 1024;
const enc = new TextEncoder();
export const pct = s => encodeURIComponent(s).replace(/[!'()*]/g, c => '%' + c.charCodeAt(0).toString(16).toUpperCase());
/* X cobra mucho más un post con enlace: se quitan antes de publicar */
export const noLinks = t => String(t || '').replace(/(?:https?:\/\/|www\.)\S+/gi, '').replace(/\b[\w-]+(?:\.[\w-]+)*\.(?:com|net|org|gg|io|app|dev|mx|me|ly|xyz|co|ai|tv)\b(?:\/\S*)?/gi, '').replace(/[ \t]+$/gm, '').trim();

export async function oauthHeader(method, url, keys, nonce, ts) {
  const p = {oauth_consumer_key: keys.key, oauth_nonce: nonce || crypto.randomUUID().replace(/-/g, ''), oauth_signature_method: 'HMAC-SHA1', oauth_timestamp: String(ts || Math.floor(Date.now() / 1000)), oauth_token: keys.token, oauth_version: '1.0'};
  const u = new URL(url), all = [...Object.entries(p), ...u.searchParams.entries()].map(([k, v]) => [pct(k), pct(v)]).sort((a, b) => a[0] === b[0] ? (a[1] < b[1] ? -1 : 1) : a[0] < b[0] ? -1 : 1);
  const base = [method.toUpperCase(), pct(u.origin + u.pathname), pct(all.map(([k, v]) => k + '=' + v).join('&'))].join('&');
  const hk = await crypto.subtle.importKey('raw', enc.encode(pct(keys.secret) + '&' + pct(keys.tokenSecret)), {name: 'HMAC', hash: 'SHA-1'}, false, ['sign']);
  p.oauth_signature = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.sign('HMAC', hk, enc.encode(base)))));
  return 'OAuth ' + Object.keys(p).sort().map(k => `${pct(k)}="${pct(p[k])}"`).join(', ');
}
export function keysOf(env) {
  const k = {key: env.X_API_KEY, secret: env.X_API_SECRET, token: env.X_ACCESS_TOKEN, tokenSecret: env.X_ACCESS_SECRET};
  return Object.values(k).every(Boolean) ? k : null;
}
function why(status, j) {
  const d = String((j && (j.detail || j.title || (j.errors && j.errors[0] && j.errors[0].message))) || '').slice(0, 140);
  if (status === 401) return 'X rechazó las claves: revisa los 4 secretos';
  if (status === 402) return 'Tu cuenta de desarrollador de X no tiene créditos';
  if (status === 403) return 'X no dio permiso (la app necesita «Read and write» y un Access Token creado después)' + (d ? ': ' + d : '');
  if (status === 429) return 'X está limitando los envíos; intenta más tarde';
  return 'X respondió ' + status + (d ? ': ' + d : '');
}
async function call(url, keys, init, fetchFn) {
  const r = await fetchFn(url, {...init, method: 'POST', headers: {...(init.headers || {}), authorization: await oauthHeader('POST', url, keys)}});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(why(r.status, j));
  return j;
}
const recent = [];
export async function xRoute(req, env, json, fetchFn = fetch, verify = verifyIdToken, get = fsGet) {
  if (+(req.headers.get('content-length') || 0) > MAX_IMG + 20000) return json({ok: false, error: 'La captura es demasiado grande'}, 413);
  let f; try { f = await req.formData(); } catch { return json({ok: false, error: 'Datos inválidos'}, 400); }
  const who = await verify(String(f.get('idToken') || ''), {fetchFn}); if (!who) return json({ok: false, error: 'Inicia sesión con Google', login: true}, 401);
  const sa = saOf(env); if (!sa) return json({ok: false, error: 'El servidor aún no puede comprobar tu cuenta'}, 503);
  let plan; try { plan = await get(sa, 'plans/' + who.uid, fetchFn); } catch { return json({ok: false, error: 'No se pudo comprobar tu cuenta; intenta otra vez'}, 502); }
  if (!plan || plan.by !== 'creador') return json({ok: false, error: 'Solo la cuenta del creador puede publicar en X'}, 403);
  const keys = keysOf(env); if (!keys) return json({ok: false, setup: true, error: 'Faltan las claves de X en el servidor'}, 503);
  const text = noLinks(f.get('text')); if (!text) return json({ok: false, error: 'Falta el texto'}, 400);
  const img = f.get('image'), has = img && typeof img !== 'string' && img.size > 0;
  if (has && img.size > MAX_IMG) return json({ok: false, error: 'La captura es demasiado grande'}, 413);
  const now = Date.now(); while (recent.length && now - recent[0] > 3600e3) recent.shift();
  if (recent.length >= 20) return json({ok: false, error: 'Tope de 20 publicaciones por hora'}, 429); // freno para no gastar créditos si algo falla
  recent.push(now);
  try {
    const body = {text};
    if (has) {
      const fd = new FormData(); fd.append('media', img, 'trade.png'); fd.append('media_category', 'tweet_image');
      const m = await call(MEDIA_URL, keys, {body: fd}, fetchFn), id = m && m.data && m.data.id;
      if (!id) throw new Error('X no aceptó la captura');
      body.media = {media_ids: [String(id)]};
    }
    const t = await call(TWEET_URL, keys, {headers: {'content-type': 'application/json'}, body: JSON.stringify(body)}, fetchFn);
    return json({ok: true, id: (t.data && t.data.id) || ''});
  } catch (e) { return json({ok: false, error: e.message}, 502); }
}
