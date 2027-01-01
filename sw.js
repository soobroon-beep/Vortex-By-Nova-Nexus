'use strict';
// Bump this version when changing cached application files. No API responses or account data are cached.
const CACHE = 'cct-shell-v458';
const ROOT = new URL('./', self.location.href);
const SHELL = ['index.html', 'vendor/firebase/firebase-app-compat.js', 'vendor/firebase/firebase-auth-compat.js', 'vendor/firebase/firebase-firestore-compat.js', 'splash.css', 'splash.js', 'tour-boot.js', 'style.css', 'glass.css', 'pwa.css', 'pwa-icons.js', 'pwa.js', 'icons.js',
  'star-cursor.js', 'data-src.js', 'replay.js', 'replay.css', 'eco-core.js', 'eco.js', 'eco.css', 'eco-intro.js', 'sim-engine.js', 'sim.js', 'sim.css', 'sim-intro.js', 'vx-patch.js', 'vx-live.js', 'vx-opa.js', 'vx-opa.css', 'vx-cielo.js', 'vx-cielo.css', 'vx-switch.js', 'vx-switch.css', 'vx-estilos.css', 'app.js', 'colorpick.js', 'scr-core.js', 'scr-maker.js', 'screener.js', 'firebase-config.js', 'vault.js', 'security.js', 'prefs-sync.js', 'sync-core.js', 'tradfi.js', 'markets.js', 'wl-live.js', 'wl-wheel.js', 'wl-wheel.css', 'vx-land.css', 'ex-logos.js', 'indicators.js', 'patterns.js', 'channels.js', 'discord-format.js', 'discord.js', 'vigia-panel.js', 'ideas.js', 'ideas.css', 'nova-nexus.js', 'catalog.js', 'free-ind.js', 'free-ind-oss.js', 'free-ind-lib.js', 'pine-convert.js', 'risk.js', 'draw-cfg.js', 'pine.js',
  'own-ai.js', 'ai-pick.js', 'pine-std.js', 'pine-editor.js', 'pine-editor.css', 'vendor/cm6.js', 'emoji-pick.js', 'trade-cast.js', 'vx-usage.js', 'recap.js', 'vx-fallas.js', 'i18n.js', 'fallas-panel.js', 'vx-share.js', 'vx-share.css', 'vx-legal.js', 'vx-legal.css', 'brain-panel.js', 'pine-draw.js', 'pine-preview.js', 'dock.js', 'pine-settings.js', 'news.js', 'macro.js', 'plans.js', 'pro-glow.js', 'pro-glow.css', 'derivs.js', 'liq-live.js', 'smart-box.js', 'voz-limpia.js', 'book.js', 'trade-engine.js', 'exchange.js', 'trade-watch.js', 'ui-modern.css', 'vx-theme.js', 'vx-min.css', 'vx-space.css', 'vx-motion.css', 'vx-tablet.css', 'vx-fluid.css', 'tab-dock.js', 'vx-motion.js', 'pixel-cmd.js', 'connectors.js', 'calendar-ics.js', 'fonts/geist.woff2', 'fonts/space-grotesk.woff2', 'alert-eval.js', 'radar.js', 'trade.js', 'ai.js', 'llm.js', 'ai-trade.js', 'ai-chat.js', 'ai-ui.js', 'botlab-kinds.js', 'free-ind-com.js', 'orbita.js', 'atlas-core.js', 'atlas.js', 'atlas-cfg.js', 'atlas-radar.js', 'botlab-engine.js','botlab-compact.js','botlab-optimizer.js','botlab-paper.js', 'botlab-universe.js','botlab-risk.js', 'botlab-coach.js', 'botlab-exam.js', 'botlab-lab.js', 'botlab-data.js', 'botlab-live.js', 'botlab-pro.js', 'botlab-worker.js', 'botlab-pine.js', 'botlab-notify.js', 'botlab-look.js', 'icons/bots/robot.png', 'icons/bots/astronauta.png', 'icons/bots/alien.png', 'icons/bots/cohete.png', 'icons/bots/planeta.png', 'icons/bots/estrella.png', 'icons/bots/ovni.png', 'icons/bots/luna.png', 'icons/bots/cometa.png', 'icons/bots/pulpo.png', 'icons/bots/satelite.png', 'icons/bots/vortice.png', 'botlab-tradechart.js', 'claudio-core.js', 'claudio-candidates.js', 'claudio-ui.js', 'botlab-ui.js', 'fx.js', 'prefs.js', 'sessions.js', 'econbar.js', 'changelog.js', 'push.js', 'lens.js', 'market-map.js', 'lens.css', 'market-map.css', 'pixel-draw.js', 'pixel-brain.js', 'pixel-watch.js', 'pixel.js', 'pixel-model.js'];
let slowUntil = 0; const wait = ms => new Promise((_, no) => setTimeout(() => no(new Error('lento')), ms));
/* Cloudflare contesta /index.html con una redirección a «/», así que la copia que se guarda al instalar una versión queda marcada como redirigida, y el navegador
   NO acepta una respuesta así para abrir la app: con la red del celular dormida la primera apertura fallaba y la segunda ya no. Se entrega limpia. */
const limpia = async r => r && r.redirected ? new Response(await r.blob(), {status: r.status, statusText: r.statusText, headers: r.headers}) : r;
const ASSETS = new Set(SHELL.map(p => new URL(p, ROOT).href));
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(p => new Request(new URL(p, ROOT), {cache:'reload'})))).then(() => self.skipWaiting())); // la versión nueva se activa sola
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) if (name.startsWith('cct-shell-') && name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => { if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting(); });
self.addEventListener('fetch', event => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return;
  const clean = new URL(url); clean.search = ''; clean.hash = '';
  const navigation = req.mode === 'navigate' && (clean.href === ROOT.href || clean.href === new URL('index.html', ROOT).href);
  const icon = url.pathname.startsWith(new URL('icons/', ROOT).pathname) && /\.png$/.test(url.pathname);
  const manifest = url.pathname.startsWith(new URL('manifests/', ROOT).pathname) && /\.webmanifest$/.test(url.pathname);
  const oss = clean.href === new URL('i18n-en.js', ROOT).href || (url.pathname.startsWith(new URL('oss/', ROOT).pathname) && /\.(txt|js|webp)$/.test(url.pathname)); // el diccionario inglés (solo lo baja quien usa la app en inglés) y el código de los indicadores de código abierto: se baja al activarlos y queda guardado
  if (!navigation && !ASSETS.has(clean.href) && !icon && !manifest && !oss) return;
  const key = navigation ? new URL('index.html', ROOT).href : clean.href;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = async () => limpia(await cache.match(key)); let late = false;
    if (Date.now() < slowUntil) { const c = await saved(); if (c) return c; } // la página salió de lo guardado: sus archivos también, así nunca se mezclan dos versiones
    const net = fetch(req, {cache: 'no-cache'}).then(async response => { // siempre se revalida: sin esto el navegador podía servir código viejo hasta 10 min
      if (!late && response.ok && response.type !== 'opaque' && !response.redirected) await cache.put(key, response.clone()).catch(() => {}); // sin espacio para guardar: se usa igual
      return response;
    });
    try { const r = await Promise.race([net, wait(navigation ? 2500 : 4000)]); if (r.status >= 500 || r.status === 429) throw Error('servidor'); return r; } // red que no contesta (mala señal, celular que apenas despierta, wifi sin internet): se abre lo guardado en vez de quedarse en blanco
    catch { const c = await saved(); if (c) { late = true; slowUntil = Date.now() + 20000; net.catch(() => {}); return c; } /* un archivo atorado = todos los demás salen también de lo guardado, sin esperar uno por uno; y lo que llegue tarde no se guarda suelto: no se mezclan versiones */ try { return await net; } catch { return Response.error(); } }
  })());
});

// Avisos con la app cerrada: el Worker «vortex-push» manda {title, body, tag, url} cifrado (ver worker/push-alerts.mjs y push.js)
self.addEventListener('push', event => {
  let d = {}; try { d = event.data ? event.data.json() : {}; } catch { d = {body: event.data ? event.data.text() : ''}; }
  // Sin «icon» grande: la notificación muestra solo el icono de la app que tienes instalado y el texto (antes salía también el icono viejo de colores).
  const badge = new URL('icons/notif-badge-96.png', ROOT).href; // badge: V blanca sobre transparente (Android solo usa la silueta en la barra de estado)
  event.waitUntil((async () => {
    const tag = d.tag || 'vortex'; let same = false; try { same = (await self.registration.getNotifications({tag})).some(n => (n.body === (d.body || '') && n.title === (d.title || 'VORTEX')) || (/^((al|in)-|tw-.*-(open|closed)$)/.test(tag) && n.timestamp && Date.now() - n.timestamp < 12e4)); } catch {} // el mismo aviso ya está en pantalla: no vuelve a sonar
    await self.registration.showNotification(d.title || 'VORTEX', {body: d.body || '', tag, renotify: !same, silent: same, badge, ...(same ? {} : {vibrate: [200, 100, 200]}), data: {url: d.url || ROOT.href}});
  })());
});
// Si el sistema renueva la suscripción push con la app cerrada, se vuelve a suscribir sola y avisa al servidor: los avisos no se apagan.
self.addEventListener('pushsubscriptionchange', event => {
  event.waitUntil((async () => {
    let m = null; try { const r = await (await caches.open('vortex-meta')).match('push-meta'); if (r) m = await r.json(); } catch {}
    if (!m || !m.id || !m.url) return;
    const b64 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
    let sub = event.newSubscription || await self.registration.pushManager.getSubscription();
    if (!sub) { const key = (event.oldSubscription && event.oldSubscription.options && event.oldSubscription.options.applicationServerKey) || (m.key && b64(m.key)); if (!key) return; sub = await self.registration.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: key}); }
    await fetch(m.url.replace(/\/+$/, '') + '/sync', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({id: m.id, sub: sub.toJSON(), subOnly: true})});
  })().catch(() => {}));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || ROOT.href;
  event.waitUntil((async () => {
    for (const c of await self.clients.matchAll({type: 'window', includeUncontrolled: true})) if (c.url.startsWith(ROOT.href)) { await c.focus(); if (/#atlas$/.test(target)) c.postMessage({vx: 'atlas'}); if (/#screener$/.test(target)) c.postMessage({vx: 'screener'}); return; }
    await self.clients.openWindow(target);
  })());
});
