/* VORTEX · Servicios de la página (Cloudflare Pages Functions, misma dirección que la app).
   1) Enlaces compartidos: POST /api/compartir guarda la imagen del gráfico; /s/<id> es su página, con vista previa para X, WhatsApp, Discord…; /s/i/<id>.jpg, la imagen.
      Pide sesión verificada, 30 al día por cuenta, solo JPEG de hasta 300 KB. Se borra sola a los 180 días, cuando la borra su dueño o al borrar su cuenta.
   2) Reporte de fallas: POST /api/falla junta los errores iguales (sin cuenta, sin correo, sin textos escritos por la persona). Solo el creador los lee.
   Base D1 propia («DB»: vortex-web-db / vortex-web-db-dev): nunca comparte espacio ni límites con los avisos ni con las cuentas.
   Si la base falta o falla, estas rutas contestan con error y la app sigue igual. */
import {verifyIdToken, PROJECT, unb64u} from '../../worker/fbauth.mjs';

export const SHARE_DAY = 30, KEEP = 180 * 864e5, IMG_MAX = 300 * 1024, SPACE = 380e6, ERR_DAY = 60, NEW_DAY = 400;
const enc = new TextEncoder(), DAY = 864e5;
const H = {'cache-control': 'no-store', 'x-content-type-options': 'nosniff'};
const json = (o, status = 200) => new Response(JSON.stringify(o), {status, headers: {...H, 'content-type': 'application/json; charset=utf-8'}});
export const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const hex = async t => [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(t)))].map(b => b.toString(16).padStart(2, '0')).join('');
const clean = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

const ready = new WeakMap();
const SQL = ['CREATE TABLE IF NOT EXISTS shares (id TEXT PRIMARY KEY, own TEXT NOT NULL, sym TEXT, tf TEXT, pair TEXT, ex TEXT, px TEXT, chg TEXT, note TEXT, lang TEXT, img TEXT NOT NULL, sz INTEGER, at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS shares_own ON shares (own, at)', 'CREATE INDEX IF NOT EXISTS shares_at ON shares (at, sz)',
  'CREATE TABLE IF NOT EXISTS fallas (fp TEXT PRIMARY KEY, kind TEXT, msg TEXT, src TEXT, stack TEXT, sec TEXT, ver TEXT, v0 TEXT, dev TEXT, nav TEXT, plan TEXT, n INTEGER, devs INTEGER, first INTEGER, last INTEGER, st TEXT, sent INTEGER)',
  'CREATE INDEX IF NOT EXISTS fallas_last ON fallas (last)',
  'CREATE TABLE IF NOT EXISTS fallas_dev (fp TEXT NOT NULL, d TEXT NOT NULL, at INTEGER, PRIMARY KEY (fp, d))',
  'CREATE TABLE IF NOT EXISTS lim (k TEXT NOT NULL, d INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (k, d))',
  'CREATE TABLE IF NOT EXISTS sal (d INTEGER PRIMARY KEY, s TEXT NOT NULL)'];
async function db(env) { const D = env && env.DB; if (!D) throw new Error('sin base'); if (!ready.has(D)) ready.set(D, D.batch(SQL.map(q => D.prepare(q))).catch(e => { ready.delete(D); throw e; })); await ready.get(D); return D; }
async function bump(D, k, max, now) { // suma uno al contador del día; false si ya se pasó
  const d = Math.floor(now / DAY), r = await D.prepare('INSERT INTO lim (k, d, n) VALUES (?, ?, 1) ON CONFLICT(k, d) DO UPDATE SET n = n + 1 RETURNING n').bind(k, d).first(); return !r || r.n <= max;
}
/* Huella de la conexión con una sal al azar que cambia cada día y se borra: sirve para contar y limitar, no para saber quién fue. */
async function who(D, req, now) {
  const d = Math.floor(now / DAY); let r = await D.prepare('SELECT s FROM sal WHERE d = ?').bind(d).first();
  if (!r) { await D.batch([D.prepare('INSERT OR IGNORE INTO sal (d, s) VALUES (?, ?)').bind(d, crypto.randomUUID()), D.prepare('DELETE FROM sal WHERE d < ?').bind(d - 1), D.prepare('DELETE FROM lim WHERE d < ?').bind(d - 2)]); r = await D.prepare('SELECT s FROM sal WHERE d = ?').bind(d).first(); }
  return (await hex(r.s + '|' + (req.headers.get('cf-connecting-ip') || 'x'))).slice(0, 20);
}
const sameSite = req => { const o = req.headers.get('origin'); try { return !o || new URL(o).host === new URL(req.url).host; } catch { return false; } };
const bearer = req => (/^Bearer\s+([\w.-]{20,4096})$/.exec(req.headers.get('authorization') || '') || [])[1] || '';
const ownerOf = uid => hex('vx-compartir:' + uid).then(h => h.slice(0, 32));
async function body(req, max) { const t = await req.text(); if (t.length > max) return null; try { const o = JSON.parse(t); return o && typeof o === 'object' && !Array.isArray(o) ? o : null; } catch { return null; } }

/* ¿Es el creador? Se pregunta a Firestore con SU sesión: las reglas solo dejan leer el plan propio y solo el servidor lo escribe. */
export async function isCreator(req, {fetchFn = fetch, now = Date.now()} = {}) {
  const tok = bearer(req), u = tok && await verifyIdToken(tok, {fetchFn, now}); if (!u) return false;
  try { const ac = req.headers.get('x-firebase-appcheck'), r = await fetchFn(`https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/plans/${encodeURIComponent(u.uid)}`, {headers: {authorization: 'Bearer ' + tok, ...(ac ? {'x-firebase-appcheck': ac} : {})}}); if (!r.ok) return false;
    const j = await r.json(); return !!(j.fields && j.fields.by && j.fields.by.stringValue === 'creador'); } catch { return false; }
}
/* El Motor (servidor) se identifica con un comprobante firmado por la cuenta de servicio del proyecto: se revisa con sus llaves públicas de Google, sin secretos nuevos. */
export async function isServer(req, {fetchFn = fetch, now = Date.now()} = {}) {
  try {
    const p = bearer(req).split('.'); if (p.length !== 3) return false; const dec = new TextDecoder(), h = JSON.parse(dec.decode(unb64u(p[0]))), c = JSON.parse(dec.decode(unb64u(p[1]))), t = now / 1000;
    if (h.alg !== 'RS256' || !h.kid || c.aud !== 'vortex-fallas' || !(c.exp > t - 30) || !(c.iat < t + 60) || c.exp - c.iat > 600) return false;
    if (!new RegExp(`^[a-z0-9-]+@${PROJECT}\\.iam\\.gserviceaccount\\.com$`).test(String(c.iss))) return false;
    const r = await fetchFn('https://www.googleapis.com/service_accounts/v1/jwk/' + encodeURIComponent(c.iss)); if (!r.ok) return false; const k = ((await r.json()).keys || []).find(x => x.kid === h.kid); if (!k) return false;
    const key = await crypto.subtle.importKey('jwk', {kty: 'RSA', n: k.n, e: k.e, alg: 'RS256', ext: true}, {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'}, false, ['verify']);
    return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, unb64u(p[2]), enc.encode(p[0] + '.' + p[1]));
  } catch { return false; }
}

/* ───────── 1) Enlaces compartidos ───────── */
const ID = /^[A-Za-z0-9]{10}$/, AZ = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
const newId = () => [...crypto.getRandomValues(new Uint8Array(10))].map(b => AZ[b % AZ.length]).join('');
export const symOk = s => /^\^?[A-Za-z0-9][A-Za-z0-9_.:=&-]{0,39}(@[a-z]{2,12})?$/.test(String(s || '')), tfOk = t => /^\d{1,2}[mhdwM]$/.test(String(t || ''));
export function jpegOk(b64) { // JPEG de verdad: empieza y termina como JPEG y no pasa del tope
  if (typeof b64 !== 'string' || b64.length < 400 || b64.length % 4 || b64.length * .75 > IMG_MAX + 3 || !b64.startsWith('/9j/') || !/^[A-Za-z0-9+/]+={0,2}$/.test(b64)) return false;
  const end = atob(b64.slice(-8)); return end.charCodeAt(end.length - 2) === 0xff && end.charCodeAt(end.length - 1) === 0xd9;
}
async function tidy(D, now) { // lo vencido se borra; si el espacio se llena, sale lo más viejo
  await D.prepare('DELETE FROM shares WHERE at < ?').bind(now - KEEP).run();
  const r = await D.prepare('SELECT SUM(sz) AS s FROM shares').first(); if (r && r.s > SPACE) await D.prepare('DELETE FROM shares WHERE id IN (SELECT id FROM shares ORDER BY at LIMIT 100)').run();
}
export async function share(req, env, o = {}) {
  const now = o.now || Date.now(), f = o.fetchFn || fetch; if (!sameSite(req)) return json({error: 'Origen no permitido'}, 403);
  try {
    const u = await verifyIdToken(bearer(req), {fetchFn: f, now}); if (!u) return json({error: 'Inicia sesión para crear un enlace'}, 401);
    const D = await db(env), own = await ownerOf(u.uid), m = req.method;
    if (m === 'GET') { const r = await D.prepare('SELECT id, pair, tf, note, at FROM shares WHERE own = ? AND at > ? ORDER BY at DESC LIMIT 50').bind(own, now - KEEP).all(); return json({ok: true, list: r.results || []}); }
    const b = await body(req, 460000); if (!b) return json({error: 'Datos inválidos'}, 400);
    if (m === 'DELETE') {
      if (b.all === true) { await D.prepare('DELETE FROM shares WHERE own = ?').bind(own).run(); return json({ok: true}); } if (!ID.test(b.id)) return json({error: 'Enlace inválido'}, 400);
      const r = await D.prepare('DELETE FROM shares WHERE id = ? AND own = ? RETURNING id').bind(b.id, own).first(); if (r) return json({ok: true});
      if (b.mod === true && await isCreator(req, {fetchFn: f, now})) { await D.prepare('DELETE FROM shares WHERE id = ?').bind(b.id).run(); return json({ok: true}); } return json({error: 'Ese enlace no es tuyo o ya no existe'}, 404);
    }
    if (m !== 'POST') return json({error: 'Método no permitido'}, 405);
    if (!symOk(b.sym) || !tfOk(b.tf) || !jpegOk(b.img)) return json({error: 'Datos inválidos'}, 400);
    if (!await bump(D, 's:' + own, SHARE_DAY, now)) return json({error: `Llegaste a ${SHARE_DAY} enlaces hoy. Puedes seguir copiando o descargando la imagen.`}, 429);
    await tidy(D, now); const id = newId();
    await D.prepare('INSERT INTO shares (id, own, sym, tf, pair, ex, px, chg, note, lang, img, sz, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, own, b.sym, b.tf, clean(b.pair, 32), clean(b.ex, 24), clean(b.px, 24), /^[+-]?\d{1,6}([.,]\d{1,2})?%?$/.test(String(b.chg || '')) ? String(b.chg) : '', clean(b.note, 140), b.lang === 'en' ? 'en' : 'es', b.img, b.img.length, now).run();
    return json({ok: true, id, url: new URL('/s/' + id, req.url).href, until: now + KEEP});
  } catch (e) { console.error('compartir', e && e.message); return json({error: 'No se pudo crear el enlace ahora. La imagen sí la puedes copiar o descargar.'}, 503); }
}
const T = {
  es: {t: (p, tf) => `${p} · ${tf} en VORTEX`, d: 'Gráfico compartido desde VORTEX, la terminal de trading con IA.', open: p => `Abrir ${p} en VORTEX`, more: 'Conoce VORTEX', foot: 'Compartido por un usuario de VORTEX. Es su opinión: no es asesoría financiera.', rep: 'Reportar', repd: 'Reporte enviado', gone: 'Este enlace ya no existe', goned: 'Los gráficos compartidos se borran solos a los 180 días o cuando su autor los quita.', home: 'Abrir VORTEX', legal: 'Términos y privacidad', alt: (p, tf) => `Gráfico de ${p} en ${tf}`, conoce: '/conoce', lg: '/legal'},
  en: {t: (p, tf) => `${p} · ${tf} on VORTEX`, d: 'Chart shared from VORTEX, the AI-powered trading terminal.', open: p => `Open ${p} in VORTEX`, more: 'Discover VORTEX', foot: 'Shared by a VORTEX user. This is their opinion, not financial advice.', rep: 'Report', repd: 'Report sent', gone: 'This link no longer exists', goned: 'Shared charts are deleted after 180 days, or whenever their author removes them.', home: 'Open VORTEX', legal: 'Terms and privacy', alt: (p, tf) => `${p} chart, ${tf}`, conoce: '/about', lg: '/legal-en'}
};
const CSP = "default-src 'none'; img-src 'self'; style-src 'self'; font-src 'self'; script-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const page = (h, status) => new Response(h, {status, headers: {'content-type': 'text/html; charset=utf-8', 'cache-control': status === 200 ? 'public, max-age=300' : 'no-store', vary: 'accept-language', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin', 'content-security-policy': CSP, 'x-robots-tag': 'noindex', 'strict-transport-security': 'max-age=63072000; includeSubDomains'}});
const shell = (L, head, main) => `<!doctype html><html lang="${L}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#05070c"><link rel="icon" href="/icons/i01-192.png">${head}<link rel="stylesheet" href="/paginas.css"><script src="/paginas.js" defer></script></head><body class="sh">${main}</body></html>`;
const brand = '<a class="pg-brand" href="/"><img src="/icons/vortex-mark.png" alt="" width="34" height="34"><span>VORTEX</span></a>';
export async function sharePage(req, env, id) {
  const al = req.headers.get('accept-language') || '', url = new URL(req.url); let s = null, down = false;
  if (ID.test(id)) try { s = await (await db(env)).prepare('SELECT id, sym, tf, pair, ex, px, chg, note, lang, at FROM shares WHERE id = ? AND at > ?').bind(id, Date.now() - KEEP).first(); } catch { down = true; }
  const L = al ? (/^\s*es\b/i.test(al) ? 'es' : 'en') : s && s.lang === 'en' ? 'en' : 'es', t = T[L];
  if (!s) return page(shell(L, `<title>VORTEX</title>`, `<header class="pg-top">${brand}</header><main class="sh-gone"><h1>${t.gone}</h1><p>${t.goned}</p><a class="pg-btn" href="/">${t.home}</a></main>`), down ? 503 : 404);
  const p = s.pair || s.sym, title = t.t(p, s.tf), desc = s.note || t.d, img = `${url.origin}/s/i/${s.id}.jpg`, go = `/?ver=${encodeURIComponent(s.sym)}&tf=${encodeURIComponent(s.tf)}`;
  return page(shell(L, `<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:site_name" content="VORTEX"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url.origin}/s/${s.id}"><meta property="og:image" content="${img}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="${esc(t.alt(p, s.tf))}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${esc(title)}"><meta name="twitter:description" content="${esc(desc)}"><meta name="twitter:image" content="${img}">`,
    `<header class="pg-top">${brand}<a class="pg-link" href="${t.conoce}">${t.more}</a></header><main class="sh-main"><div class="sh-h"><h1>${esc(p)}<small>${esc([s.tf, s.ex].filter(Boolean).join(' · '))}</small></h1>${s.note ? `<p>${esc(s.note)}</p>` : ''}</div><img class="sh-img" src="/s/i/${s.id}.jpg" width="1200" height="630" alt="${esc(t.alt(p, s.tf))}"><div class="sh-a"><a class="pg-btn" href="${esc(go)}">${esc(t.open(p))}</a><a class="pg-btn ghost" href="${t.conoce}">${t.more}</a></div><p class="sh-foot">${t.foot} <button type="button" data-rep="${s.id}" data-ok="${t.repd}">${t.rep}</button> · <a href="${t.lg}">${t.legal}</a></p></main>`), 200);
}
export async function shareImg(req, env, name) {
  const id = String(name || '').replace(/\.jpg$/, ''); if (!ID.test(id)) return new Response('', {status: 404, headers: H});
  try { const r = await (await db(env)).prepare('SELECT img FROM shares WHERE id = ? AND at > ?').bind(id, Date.now() - KEEP).first(); if (!r) return new Response('', {status: 404, headers: H});
    const b = atob(r.img), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return new Response(u, {headers: {'content-type': 'image/jpeg', 'cache-control': 'public, max-age=86400', 'x-content-type-options': 'nosniff', 'x-robots-tag': 'noindex', 'content-security-policy': "default-src 'none'"}});
  } catch { return new Response('', {status: 503, headers: H}); }
}

/* ───────── 2) Fallas ───────── */
const KINDS = ['error', 'promesa', 'archivo', 'arranque', 'sesion', 'pago', 'orden', 'reporte'], URG = new Set(['arranque', 'sesion', 'pago', 'orden', 'reporte']);
/* Nada personal: correos, llaves, direcciones con parámetros y cadenas largas se tapan aquí también, aunque la app ya lo haga. */
export const scrub = (s, n) => clean(String(s == null ? '' : s).replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[correo]').replace(/(https?:\/\/[^\s?#)]+)[?#][^\s)]*/g, '$1').replace(/\b(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{24,}\b/g, '[dato]'), n);
export async function fault(req, env, o = {}) {
  const now = o.now || Date.now(), f = o.fetchFn || fetch, url = new URL(req.url); if (!sameSite(req)) return json({error: 'Origen no permitido'}, 403);
  try {
    if (req.method === 'GET' && url.searchParams.get('nuevas')) { // el Motor: lo que amerita un aviso y aún no se ha mandado
      if (!await isServer(req, {fetchFn: f, now})) return json({error: 'No autorizado'}, 401); const D = await db(env);
      const r = await D.prepare("SELECT fp, kind, msg, sec, n, devs, ver FROM fallas WHERE st = 'nueva' AND sent = 0 AND (devs >= 2 OR n >= 3 OR kind IN ('arranque','sesion','pago','orden','reporte')) ORDER BY last DESC LIMIT 20").all(), L = r.results || [];
      if (L.length && url.searchParams.get('marcar')) await D.batch(L.map(x => D.prepare('UPDATE fallas SET sent = 1 WHERE fp = ?').bind(x.fp))); return json({ok: true, list: L});
    }
    if (req.method === 'GET') { if (!await isCreator(req, {fetchFn: f, now})) return json({error: 'No autorizado'}, 401); const D = await db(env), r = await D.prepare('SELECT * FROM fallas ORDER BY last DESC LIMIT 200').all(); return json({ok: true, list: r.results || []}); }
    if (req.method !== 'POST') return json({error: 'Método no permitido'}, 405);
    const b = await body(req, 8000); if (!b) return json({error: 'Datos inválidos'}, 400);
    if (b.op) { // el creador: resuelta, ignorada o de nuevo pendiente
      if (!await isCreator(req, {fetchFn: f, now})) return json({error: 'No autorizado'}, 401); if (!/^[0-9a-f]{16}$/.test(b.fp) || !['nueva', 'resuelta', 'ignorada', 'borrar'].includes(b.op)) return json({error: 'Datos inválidos'}, 400);
      const D = await db(env); if (b.op === 'borrar') await D.batch([D.prepare('DELETE FROM fallas WHERE fp = ?').bind(b.fp), D.prepare('DELETE FROM fallas_dev WHERE fp = ?').bind(b.fp)]); else await D.prepare('UPDATE fallas SET st = ?, v0 = ver WHERE fp = ?').bind(b.op, b.fp).run(); return json({ok: true});
    }
    const kind = KINDS.includes(b.kind) ? b.kind : 'error', msg = scrub(b.msg, 240); if (msg.length < 3) return json({error: 'Datos inválidos'}, 400);
    const D = await db(env), w = await who(D, req, now); if (!await bump(D, 'f:' + w, ERR_DAY, now)) return json({ok: true, skip: 1});
    const src = scrub(b.src, 80), stack = scrub(b.stack, 900), ver = /^[\w.-]{1,12}$/.test(b.ver) ? b.ver : '', frame = (/([\w.-]+\.js)/.exec(stack || src) || [])[1] || '';
    const fp = (await hex([kind, msg.replace(/\d+/g, '#').toLowerCase(), frame].join('|'))).slice(0, 16), old = await D.prepare('SELECT st, v0, ver FROM fallas WHERE fp = ?').bind(fp).first();
    if (!old && !await bump(D, 'nuevas', NEW_DAY, now)) return json({ok: true, skip: 1});
    const sec = clean(b.sec, 24), dev = ['pc', 'tab', 'movil'].includes(b.dev) ? b.dev : '', nav = clean(b.nav, 40), plan = ['free', 'plus', 'infinity', 'dev'].includes(b.plan) ? b.plan : '';
    if (!old) await D.prepare("INSERT OR IGNORE INTO fallas (fp, kind, msg, src, stack, sec, ver, v0, dev, nav, plan, n, devs, first, last, st, sent) VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, ?, ?, 0, 0, ?, ?, 'nueva', 0)").bind(fp, kind, msg, src, stack, sec, ver, dev, nav, plan, now, now).run();
    const isNew = (await D.prepare('INSERT OR IGNORE INTO fallas_dev (fp, d, at) VALUES (?, ?, ?) RETURNING d').bind(fp, w, now).first()) ? 1 : 0;
    const back = old && old.st === 'resuelta' && ver && ver !== old.v0; // ya estaba resuelta y volvió en otra versión: se reabre
    await D.prepare(`UPDATE fallas SET n = n + 1, devs = devs + ?, last = ?, ver = ?, stack = ?, sec = ?, dev = ?, nav = ?${back ? ", st = 'nueva', sent = 0" : ''} WHERE fp = ?`).bind(isNew, now, ver, stack, sec, dev, nav, fp).run();
    if (!old && Math.random() < .05) await D.batch([D.prepare('DELETE FROM fallas WHERE last < ?').bind(now - 90 * DAY), D.prepare('DELETE FROM fallas_dev WHERE at < ?').bind(now - 90 * DAY)]);
    return json({ok: true});
  } catch (e) { console.error('falla', e && e.message); return json({error: 'No disponible'}, 503); }
}
export const urgent = k => URG.has(k);
