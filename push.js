/* VORTEX · Avisos con la app CERRADA (Web Push).
   Registra este celular en el Worker «vortex-push» (worker/push-alerts.mjs) y le manda tus alertas de PRECIO y la configuración de
   movimientos bruscos. El Worker las revisa cada minuto y te manda la notificación aunque VORTEX esté cerrada.
   Las alertas con indicador las revisa scripts/ind-alerts.js (GitHub Actions) y avisa por este mismo servidor.
   Lee tus alertas a través de window.CCTPushBridge (app.js, que se carga antes). */
(function () {
  'use strict';
  const B = window.CCTPushBridge; if (!B) return;
  const st = () => B.state(), toast = m => B.toast(m);
  const KEY = 'cct_push_v1', DEF_URL = 'https://vortex-push.soobroon.workers.dev';
  const ok = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { return {}; } };
  const store = o => { try { localStorage.setItem(KEY, JSON.stringify(o)); } catch {} };
  let cfg = load(), lastSig = '', lastShared = '', shareAt = 0, shareBad = 0, renews = 0, links = 0, nDev = -1, busy = false, more = false, lastErr = '', lastMaster = null, srv = null, srvNow = 0;
  if (!cfg.id) { const r = new Uint8Array(18); crypto.getRandomValues(r); cfg.id = 'd_' + Array.from(r, b => b.toString(16).padStart(2, '0')).join(''); store(cfg); }
  const url = () => String(cfg.url || DEF_URL).replace(/\/+$/, '');
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent), standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

  const b64ToU8 = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); const bin = atob(s + '='.repeat((4 - s.length % 4) % 4)); return Uint8Array.from(bin, c => c.charCodeAt(0)); };
  async function api(path, body) {
    const r = await fetch(url() + path, Object.assign({signal: window.CCT_timed && window.CCT_timed(15000)}, body ? {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)} : {}));
    let j = {}; try { j = await r.json(); } catch {}
    if (!r.ok) throw new Error(j.error || 'El servidor de avisos respondió ' + r.status);
    return j;
  }
  /* Alerta puesta a una línea inclinada: viaja la línea (ln: {t, p, m}), porque su precio cambia con el tiempo. Un servidor que aún no la
     entiende la tomaría como un precio fijo y avisaría donde no es: a ese no se le manda (lo dice su respuesta, j.ln). */
  const lnOf = a => { try { const l = B.ln && B.ln(a); return l ? {t: l.t, p: l.p, m: l.m} : null; } catch { return null; } };
  const priceAlerts = () => (st().alerts || []).filter(a => a.kind !== 'ind').map(a => [a, lnOf(a)]).filter(([, l]) => !l || cfg.ln).map(([a, ln]) => ({...(ln ? {ln} : {}), id: a.id, symbol: a.symbol, on: a.on, price: a.price, dir: a.dir, cond: a.cond, repeat: a.repeat, wait: a.wait, exp: a.exp, expired: a.expired, note: a.note, notify: a.notify, firedAt: a.firedAt || 0, firedPrice: a.firedPrice}));
  /* «¿Dónde te avisamos?»: con «En la app» apagado el servidor ya no manda notificaciones a este dispositivo (Discord sigue por su lado).
     Cada tipo de aviso apagado arriba («Qué te avisamos») no llega a ningún lado. */
  const N = () => ((B.prefs() || {}).n) || {}, appOn = () => N().app !== false, kOn = k => N()[k] !== false;
  const planCan = f => !!(window.CCTPlans && CCTPlans.can(f)); // sin el plan, el servidor deja de mandar las señales del Screener y el radar
  /* Lo que se enciende para toda la CUENTA (Screener, Nexus Pixel, tus screeners, Atlas): va con la hora de su último cambio y gana el más nuevo.
     Solo se manda lo que este dispositivo ya leyó de tu cuenta y con el plan confirmado; mientras tanto el servidor conserva lo que tenía
     (antes, al abrir la app, por un momento se mandaba todo apagado). no = tu plan no lo incluye. */
  const isTel = window.__vxDev === 'movil';
  function acctOn() {
    const P = window.CCTPlans, o = {}; if (!P || !P.sure || !(B.uid && B.uid())) return o; const S = st().scrPush || {}, put = (k, f, v, at) => { o[k] = {v, at, ...(planCan(f) ? {} : {no: 1})}; };
    put('scr', 'screener', {on: !!S.on, h1: S.h1 !== false, h4: S.h4 !== false}, 0); // su versión es la de la cuenta (arev): con cambios sin subir el servidor no lo toma
    try { const R = window.CCTRadar; if (R && R.sure()) put('radar', 'pixel', R.on(), R.onAt()); } catch {}
    try { const M = window.CCTScrMine; if (M && M.sure()) put('mine', 'screener', M.wants(), M.at()); } catch {}
    try { const A = window.CCTAtlasRadar, h = window.CCT_atlasHost; if (A && ((h && h.can()) || !planCan('novaNexus')) && !(window.CCTPrefsSync && CCTPrefsSync.waiting())) put('atlas', 'novaNexus', A.push(), A.at()); } catch {} // con el indicador aún cargando, Atlas no se manda
    return o;
  }
  const payload = () => ({ex: acctOn(), app: appOn(), ph: isTel, alerts: priceAlerts(), move: {on: !!(st().moveAlerts || {}).on && appOn(), pct: (st().moveAlerts || {}).pct || 2}, scr: {on: !!(st().scrPush || {}).on && appOn() && planCan('screener'), h1: (st().scrPush || {}).h1 !== false, h4: (st().scrPush || {}).h4 !== false}, radar: !!(window.CCTRadar && CCTRadar.on()) && planCan('pixel'), atlas: (() => { try { const a = window.CCTAtlasRadar && CCTAtlasRadar.push(); return a && a.on && appOn() && planCan('novaNexus') ? a : {on: false}; } catch { return {on: false}; } })(), mine: !!(window.CCTScrMine && CCTScrMine.wants()) && appOn() && planCan('screener'), priceOn: kOn('price') && appOn(), dc: (() => { try { const on = !!N().discord && !!(window.CCTPlans && CCTPlans.can('discord')), sw = (window.CCT_discordStore && CCT_discordStore.get().on) || {}; return {on, price: on && kOn('price') && sw.price !== false, ind: on && kOn('ind') && sw.ind !== false}; } catch { return {on: false, price: false, ind: false}; } })(), dcUrl: (() => { try { return N().discord && window.CCTPlans && CCTPlans.can('discord') && window.CCT_discordStore ? String(CCT_discordStore.get().url || '') : ''; } catch { return ''; } })(), trOk: !appOn() ? 2 : window.CCTTradeWatch && CCTTradeWatch.sure ? CCTTradeWatch.sure() : -1, trades: appOn() && window.CCTTradeWatch && CCTTradeWatch.payload ? CCTTradeWatch.payload() : [], tradeStep: window.CCTTradeWatch && CCTTradeWatch.step ? CCTTradeWatch.step() : 10, ind: B.indAlerts ? B.indAlerts() : undefined, indOn: kOn('ind') && appOn(), smartOn: kOn('smart') && appOn(), uid: B.uid ? B.uid() : '', bots: kOn('bots') && appOn(), cx: window.CCTConn ? CCTConn.serverCfg() : {}}); // cx: Telegram y webhook con la app cerrada

  /* Token de sesión de Firebase: el servidor solo liga este celular a tu cuenta (avisos de tus bots, alertas con tus indicadores) si lo verifica */
  const lastTok = {t: '', at: 0};
  async function idTok() { try { const P = window.CCTCloudPriv; if (!P || !P.ready() || !P.token) return ''; const t = await P.token(); if (t) { lastTok.t = t; lastTok.at = Date.now(); lastTok.u = (B.uid && B.uid()) || ''; } return t || ''; } catch { return ''; } }
  /* De quién es este dispositivo AHORA. Con la sesión cerrada se manda uid vacío y el servidor suelta el celular de la cuenta anterior:
     antes seguían llegando los avisos de los bots del desarrollador aunque se hubiera cerrado la sesión. Mientras carga la sesión no se manda nada (no se suelta por error). */
  const who = () => window.CCT_authReady ? {uid: (B.uid && B.uid()) || ''} : {uid: undefined};
  /* El último token guardado solo vale para la MISMA cuenta: antes, al cerrar sesión, el aviso de «saliste de la app» mandaba el token
     de la cuenta anterior (sigue vigente ~1 h) y el servidor volvía a ligar este dispositivo a esa cuenta: te seguían llegando sus avisos. */
  document.addEventListener('vx:account', () => { lastTok.t = ''; lastTok.at = 0; lastTok.u = ''; lastShared = ''; nDev = -1; links = 0; shareBad = 0; });
  function applyBack(back) { // alertas que el servidor disparó mientras la app estaba cerrada
    let ch = false;
    for (const s of back || []) {
      const a = (st().alerts || []).find(x => x.id === s.id); if (!a || !(s.firedAt > (a.firedAt || 0))) continue;
      for (const k of ['on', 'dir', 'firedAt', 'firedPrice']) a[k] = s[k];
      if (s.wait) a.wait = true; else delete a.wait; if (s.expired) a.expired = true;
      ch = true;
    }
    if (ch) { try { B.save(); B.renderAlerts(); B.scheduleRender(); } catch {} }
  }
  /* arev: versión de tu cuenta que ya tiene este dispositivo (0 = hay cambios sin subir o aún no carga). Con ella el servidor sabe que tus
     alertas son las últimas y las pasa a tus otros dispositivos aunque tengan VORTEX cerrada. */
  function arev() { return (B.rev && B.uid && B.uid() && B.rev()) || 0; }
  async function sync(force) {
    if (!cfg.on) return share(force);
    if (busy) { more = true; return; } const p = payload(), sig = JSON.stringify(p), av = arev();
    if (!force && sig === lastSig && !(av && sig !== lastShared) && Date.now() - (cfg.at || 0) < 6 * 3600e3) return;
    busy = true; let again = false;
    try {
      const reg = await navigator.serviceWorker.ready, sub = await ensureSub(reg);
      if (!sub) { lastErr = Notification.permission === 'denied' ? 'El celular bloqueó las notificaciones de VORTEX: actívalas en Ajustes del sistema → Apps → VORTEX/Chrome → Notificaciones. El interruptor sigue encendido y se reanuda solo.' : 'Esperando el permiso de notificaciones del celular.'; return; } // NUNCA se apaga solo: solo tú lo apagas
      const j = await api('/sync', {id: cfg.id, sub: sub.toJSON(), since: cfg.since || 0, ...p, ...who(), arev: av, had: !!cfg.at, idToken: await idTok()});
      if (j.renew) { // el servidor dio de baja esta suscripción porque caducó: se saca una nueva y se registra otra vez
        if (renews++ > 2) { lastErr = 'No se pudo renovar el registro de avisos: apaga y enciende el interruptor.'; return; }
        try { await sub.unsubscribe(); } catch {} cfg.at = 0; cfg.key = (await api('/vapid')).key; store(cfg); meta(true); again = true; return;
      }
      if (j.n != null) nDev = j.n; cfg.ln = j.ln === 1; applyBack(j.back); if (j.backInd && j.backInd.length && B.applyInd) B.applyInd(j.backInd); if (!j.hold && (av || (window.CCT_authReady && !(B.uid && B.uid())))) cfg.since = j.now || Date.now(); cfg.at = Date.now(); /* mientras no haya leído tu cuenta, no se da por enterado de lo que ya se disparó: si no, parecería que volviste a encender esas alertas */ store(cfg); srv = j.srv || null; srvNow = j.now || Date.now();
      lastSig = sig; if (av) lastShared = sig; lastErr = ''; // lo que se MANDÓ: si algo cambió mientras tanto, sale en la siguiente
      if (j.linked === false && B.uid && B.uid() && links++ < 12) lastSig = ''; // la sesión aún no estaba lista: se vuelve a mandar para quedar ligado a tu cuenta
    } catch (e) { lastErr = e.message || 'Sin conexión con el servidor de avisos'; }
    finally { busy = false; render(); }
    if (again) return sync(true); next();
  }
  const next = () => { if (more) { more = false; setTimeout(sync, 50); } }; // cambió algo mientras se enviaba: va enseguida, sin esperar la siguiente vuelta
  /* Este dispositivo no recibe avisos con la app cerrada (Brave en PC los bloquea, o el interruptor está apagado), pero lo que cambies aquí
     sí debe llegar a los que sí los reciben: solo se comparten las alertas de tu cuenta, sin registrar este dispositivo. */
  async function share(force) {
    if (busy) { more = true; return; } const av = arev(); if (!av || Date.now() < shareBad) return; const {alerts, ind, move, priceOn, indOn, smartOn, bots, trades, trOk, ex, app} = payload(), p = {alerts, ind, move, priceOn, indOn, smartOn, bots, trades, trOk, ex, app}, sig = JSON.stringify(p);
    if (sig === lastShared && Date.now() - shareAt < (force ? 6e4 : 6 * 3600e3)) return; busy = true;
    try { const t = await idTok(); if (!t) return; const j = await api('/acct', {since: cfg.since || 0, ...p, arev: av, idToken: t}); nDev = j.n; cfg.ln = j.ln === 1; applyBack(j.back); if (j.backInd && j.backInd.length && B.applyInd) B.applyInd(j.backInd); if (!j.stale) { cfg.since = j.now; store(cfg); } lastShared = sig; shareAt = Date.now(); }
    catch { shareBad = Date.now() + 3e5; } finally { busy = false; render(); next(); }
  }
  /* Si el navegador renovó o perdió la suscripción (pasa al salir de la app, al actualizarse o tras días sin uso),
     se crea otra sola —sin preguntarte— mientras el permiso siga concedido. Así el interruptor se queda encendido para siempre. */
  async function ensureSub(reg) {
    let sub = await reg.pushManager.getSubscription(); if (sub) return sub;
    if (!ok || Notification.permission !== 'granted') return null;
    if (!cfg.key) { cfg.key = (await api('/vapid')).key; store(cfg); }
    try { sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64ToU8(cfg.key)}); }
    catch { const {key} = await api('/vapid'); cfg.key = key; store(cfg); sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64ToU8(key)}); }
    return sub;
  }
  /* El service worker también necesita saber a quién avisar si el sistema cambia la suscripción con la app cerrada (evento pushsubscriptionchange). */
  const meta = on => { try { caches.open('vortex-meta').then(c => on ? c.put('push-meta', new Response(JSON.stringify({id: cfg.id, url: url(), key: cfg.key || ''}))) : c.delete('push-meta')).catch(() => {}); } catch {} };
  async function enable() {
    if (!ok) { toast(ios && !standalone ? 'En iPhone primero añade VORTEX a la pantalla de inicio y ábrela desde ahí' : 'Este navegador no permite notificaciones push'); return false; }
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(isPC ? 'Necesito tu permiso: toca el candado junto a la dirección → Notificaciones → Permitir' : 'Necesito tu permiso de notificaciones (Ajustes del celular → Apps → Chrome/VORTEX → Notificaciones)'); return false; }
    try {
      const reg = await navigator.serviceWorker.ready, {key} = await api('/vapid');
      let sub = await reg.pushManager.getSubscription();
      if (sub && cfg.key && cfg.key !== key) { await sub.unsubscribe(); sub = null; } // el servidor cambió de claves
      if (!sub) sub = await reg.pushManager.subscribe({userVisibleOnly: true, applicationServerKey: b64ToU8(key)});
      cfg.on = true; cfg.noPush = false; cfg.key = key; store(cfg); meta(true); await sync(true);
      if (!lastErr) toast('Notificaciones activadas: te aviso aunque VORTEX esté cerrada');
    } catch (e) {
      const m = e.message || String(e);
      /* En PC, Brave (y algunos Chromium) bloquean el servicio push de Google: «Registration failed - push service error».
         Se quedan activos el sonido y las notificaciones con la app abierta, y se explica cómo habilitar la app cerrada. */
      if (/push service|registration failed|AbortError|not supported/i.test(m + ' ' + (e.name || ''))) { cfg.noPush = true; store(cfg); lastErr = ''; toast(isBrave ? 'Activadas con VORTEX abierta. Brave bloquea los avisos con la app cerrada (mira cómo habilitarlos abajo)' : 'Activadas con VORTEX abierta. Tu navegador no permite avisos con la app cerrada'); }
      else { lastErr = m; toast('No se pudo activar: ' + m); }
    }
    render(); return !!cfg.on || !!cfg.noPush;
  }
  async function disable() {
    cfg.on = false; cfg.at = 0; store(cfg); meta(false); lastShared = '';
    try { await api('/sync', {id: cfg.id, off: true}); } catch {}
    try { const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (sub) await sub.unsubscribe(); } catch {}
    render(); toast('Notificaciones desactivadas');
  }
  async function testLater() { // prueba real con la app cerrada: el servidor la manda en su próxima revisión (≤1 min)
    try { await sync(true); await api('/test', {id: cfg.id, later: true}); toast('Listo: CIERRA VORTEX ahora. En menos de 1 minuto debe llegarte la prueba'); }
    catch (e) { toast('No se pudo programar la prueba: ' + e.message); }
  }
  function srvLine() { // qué dice el servidor: ¿está revisando? ¿qué pasó con el último aviso?
    if (!srv) return '';
    const ago = t => { const m = Math.max(0, Math.round((srvNow - t) / 6e4)); return m < 1 ? 'hace un momento' : m < 60 ? `hace ${m} min` : `hace ${Math.round(m / 60)} h`; };
    const alive = srv.hb && srvNow - srv.hb < 40 * 6e4, lp = srv.lastPush;
    const a = !srv.hb ? 'Servidor: esperando su primera revisión (≤15 min)' : alive ? 'Servidor revisando cada minuto ✓' : `⚠ El servidor no revisa desde ${ago(srv.hb)}`;
    const b = lp ? ` · Último aviso ${ago(lp.at)}: ${lp.st >= 200 && lp.st < 300 ? 'entregado al servicio de tu celular ✓' : lp.st === 404 || lp.st === 410 ? 'tu celular canceló la suscripción (apaga y enciende el interruptor)' : 'falló (' + lp.st + ')'}` : ' · Aún no ha enviado avisos a este dispositivo';
    return a + b;
  }
  async function testPush() {
    try { await sync(true); const j = await api('/test', {id: cfg.id, all: true}); toast(j.n > 1 ? `Prueba enviada a tus ${j.n} dispositivos` : j.ok ? 'Prueba enviada a este dispositivo' : 'El servicio push respondió ' + j.status); }
    catch (e) { toast('No se pudo enviar la prueba: ' + e.message); }
  }

  /* Un solo interruptor: «Activar notificaciones» enciende sonido + vibración + notificaciones del sistema + avisos con la app cerrada.
     Si el navegador no permite push (p. ej. iPhone sin instalar), enciende lo demás y explica cómo tener también la app cerrada. */
  const soundOn = () => ((B.prefs() || {}).sound) !== 'off';
  const isBrave = !!navigator.brave, isPC = !/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
  const master = () => ok && !cfg.noPush ? !!cfg.on : soundOn(); // sin push (navegador que lo bloquea): «activado» = sonido + notificaciones con la app abierta
  async function turnOn() {
    if (B.setSound) B.setSound(true);
    if (ok) { const on = await enable(); if (!on && B.setSound) B.setSound(false); render(); return; }
    try { if (window.Notification && Notification.permission === 'default') await Notification.requestPermission(); } catch {}
    toast(ios && !standalone ? 'Notificaciones activadas. Para recibirlas con la app cerrada en iPhone, añade VORTEX a la pantalla de inicio' : 'Notificaciones activadas');
    render();
  }
  async function turnOff() {
    if (B.setSound) B.setSound(false);
    if (cfg.noPush) { cfg.noPush = false; store(cfg); }
    if (ok && cfg.on) { await disable(); return; }
    render(); toast('Notificaciones desactivadas');
  }
  /* Cuántos dispositivos de tu cuenta reciben avisos con la app cerrada */
  function devLine() {
    if (nDev < 0 || !(B.uid && B.uid())) return '';
    return nDev > 1 ? `Tus avisos llegan a ${nDev} dispositivos de tu cuenta.` : nDev === 1 ? (cfg.on ? 'Solo este dispositivo de tu cuenta recibe avisos. Para recibirlos en otro, abre VORTEX ahí y activa las notificaciones.' : 'Un dispositivo de tu cuenta recibe tus avisos con la app cerrada.') : 'Ningún dispositivo de tu cuenta recibe avisos con la app cerrada. Abre VORTEX en tu celular y activa las notificaciones ahí.';
  }
  function render() {
    const box = document.getElementById('pushBox'); if (!box) return;
    const on = master(), n = priceAlerts().filter(a => a.on).length, mv = !!(st().moveAlerts || {}).on;
    const why = !on ? 'Enciéndelo para elegir qué te avisamos y dónde. Funciona aunque VORTEX esté cerrada.'
      : cfg.noPush ? (isBrave ? 'Activas con VORTEX abierta. Para recibirlas también con la app cerrada en Brave: abre brave://settings/privacy, enciende «Usar los servicios de Google para la mensajería push», reinicia Brave y toca Reintentar.' : 'Activas con VORTEX abierta. Este navegador no permite avisos con la app cerrada; en Chrome o Edge sí funcionan.')
      : !ok ? (ios && !standalone ? 'Activas con la app abierta. Para la app cerrada: Compartir → Añadir a pantalla de inicio.' : 'Activas con la app abierta. Este navegador no permite avisos con la app cerrada.')
      : lastErr ? '⚠ ' + lastErr : `Activas, también con la app cerrada · vigilando ${n} alerta${n === 1 ? '' : 's'} de precio${mv ? ' y movimientos bruscos' : ''}`;
    box.innerHTML = `<div class="setting-row nt-master${on ? ' on' : ''}"><div><b>Activar notificaciones</b><small>${why}</small></div><button class="toggle ${on ? 'on' : ''}" id="pushOn" type="button" aria-label="Activar notificaciones" aria-pressed="${on}"></button></div>`
      + (on && cfg.noPush ? `<div class="setting-row"><div><b>Avisos con la app cerrada</b><small>Bloqueados por el navegador</small></div><button class="small-button" id="pushRetry" type="button">Reintentar</button></div>` : '')
      + (on && ok && cfg.on ? `<div class="setting-row nt-test"><div><b>Probar</b><small>Ahora, o cierra VORTEX y espera 1 minuto. Si con la app cerrada no llega, quita a VORTEX/Chrome del ahorro de batería del celular.</small></div><div class="nt-test-b"><button class="small-button" id="pushTest" type="button">Ahora</button><button class="small-button" id="pushLater" type="button">App cerrada</button></div></div>
        ${srvLine() ? `<p class="small-note nt-srv">${srvLine()}</p>` : ''}` : '');
    { const l = devLine(); if (l) box.insertAdjacentHTML('beforeend', `<p class="small-note nt-srv">${l}</p>`); }
    if (on !== lastMaster) { lastMaster = on; if (B.renderPrefs) try { B.renderPrefs(); } catch {} } // «Qué te avisamos» cambia según esté encendido
  }
  document.addEventListener('click', e => {
    if (e.target.closest('#pushOn')) { master() ? turnOff() : turnOn(); }
    else if (e.target.closest('#pushTest')) testPush();
    else if (e.target.closest('#pushLater')) testLater();
    else if (e.target.closest('#pushRetry')) enable();
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(true); else flush(); });
  window.addEventListener('pagehide', () => flush());
  function flush() { // sin esperar: usa la suscripción que el servidor ya tiene
    if (!cfg.on) { share(); return; } const p = payload(), sig = JSON.stringify(p); if (sig === lastSig) return;
    try { fetch(url() + '/sync', {method: 'POST', keepalive: true, headers: {'content-type': 'application/json'}, body: JSON.stringify({id: cfg.id, since: cfg.since || 0, ...p, ...who(), arev: arev(), idToken: lastTok.t && Date.now() - lastTok.at < 50 * 6e4 && lastTok.u && lastTok.u === ((B.uid && B.uid()) || '') ? lastTok.t : ''})}).then(() => { lastSig = sig; }).catch(() => {}); } catch {}
  } // al volver a la app trae lo que disparó el servidor
  window.CCTPushSync = () => { lastSig = ''; lastShared = ''; return sync(true); };
  setInterval(() => sync(false), 10000); // si cambian tus alertas, se mandan al servidor en ≤10 s
  window.addEventListener('pageshow', () => { if (cfg.on) sync(true); }); // al volver desde otra app (Android puede congelar la página)
  render(); if (cfg.on) { meta(true); sync(true); }
  /* Al abrir VORTEX se quitan de la barra del celular los avisos informativos que ya viste (mejoras y operaciones de bots, Screener).
     Tus alertas de precio e indicador y las cajas inteligentes se quedan hasta que tú las quites. */
  async function sweep() { if (document.hidden || !navigator.serviceWorker) return; try { const r = await navigator.serviceWorker.getRegistration(); if (r && r.getNotifications) for (const n of await r.getNotifications()) if (/^(bot|scr)-/.test(n.tag || '')) n.close(); } catch {} }
  document.addEventListener('visibilitychange', () => setTimeout(sweep, 1200)); setTimeout(sweep, 3000);
  window.VortexPush = {sync, enable, disable, render, get on() { return !!cfg.on; }, get ln() { return !!cfg.ln; }, get master() { return master(); }};
})();
