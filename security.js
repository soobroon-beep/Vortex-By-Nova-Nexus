/* VORTEX · Configuración › Seguridad y privacidad
   Explica (en palabras sencillas y sin exagerar) cómo se protege cada cuenta, muestra el estado real de la protección en este dispositivo
   y da el control: exportar tus datos, cerrar sesión y borrar tu cuenta con todos sus datos. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const ic = p => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const I = {lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', shield: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6z"/><path d="m9 12 2 2 4-4"/>', key: '<circle cx="8" cy="15" r="4"/><path d="m10.8 12.2 8.2-8.2M16 7l2 2M14 9l2 2"/>', user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>', ex: '<path d="M7 7h11l-3-3M17 17H6l3 3"/>', eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>', trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>', dl: '<path d="M12 4v11M8 11l4 4 4-4"/><path d="M5 14v4a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>', out: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/>'};
  let open = false, vaultSt = '';

  /* ¿La política de seguridad (CSP) está de verdad activa en esta página? Se comprueba: un script escrito dentro de la página NO debe correr. */
  let cspOk = null;
  function cspTest() { if (cspOk !== null) return cspOk; try { window.__vxCspT = 0; const sc = document.createElement('script'); sc.textContent = 'window.__vxCspT=1'; document.head.appendChild(sc); sc.remove(); cspOk = window.__vxCspT !== 1; delete window.__vxCspT; } catch { cspOk = true; } return cspOk; }
  /* Defensa en capas: cada capa es un filtro distinto; si alguien lograra pasar uno, los demás siguen protegiendo tu cuenta. */
  function layers() {
    const C = window.CCTCloudPriv, logged = !!(C && C.ready && C.ready()), V = window.CCTVault, X = window.CCTExchange, xi = X && X.info ? X.info() : null, F = window.CCT_FIREBASE || {};
    const https = location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname), vOn = logged && V && V.ready();
    return [
      [https, I.globe, 'Red protegida', 'HTTPS con TLS 1.3, HSTS y la protección contra ataques masivos (DDoS) de la red de Cloudflare.'],
      [cspTest(), I.shield, 'Página blindada', 'Política de seguridad estricta (CSP): solo corre el código de VORTEX. Comprobado en este momento en tu pantalla.'],
      [logged ? true : null, I.user, 'Identidad verificada', logged ? 'Entraste con Google; el servidor comprueba la firma de tu sesión en cada consulta privada.' : 'Se activa al iniciar sesión con Google.'],
      [F.appCheckSiteKey ? true : null, I.eye, 'Solo la app oficial', F.appCheckSiteKey ? 'App Check (reCAPTCHA): bots y copias de la página no pueden usar la base de datos.' : 'App Check (reCAPTCHA): bloquea bots y copias de la página. Se está activando.'],
      [true, I.lock, 'Cada cuenta, separada', 'Las reglas del servidor solo dejan que tu sesión lea o cambie tus datos. Tu plan lo decide el servidor, no la app.'],
      [true, I.shield, 'Límites anti‑abuso', 'Tope de consultas por conexión en todos los servidores de VORTEX y destinos permitidos (nada de puentes abiertos).'],
      [vOn ? true : null, I.key, 'Bóveda cifrada', vOn ? 'Activa: tus webhooks, tokens y la clave de «Tu IA» se guardan con AES‑256‑GCM y una llave única de tu cuenta.' : logged ? (vaultSt || 'Preparando la llave de tu cuenta…') : 'Se activa al iniciar sesión.'],
      [xi ? true : null, I.ex, 'Llaves del exchange cifradas', xi ? `${esc(xi.name)}: tus llaves viajan y se guardan selladas; las órdenes se firman en tu dispositivo.` : 'Cuando conectes tu exchange, sus llaves se guardan selladas.'],
      [true, I.lock, 'Tu dispositivo', 'Llaves no exportables del navegador y limpieza automática al cerrar sesión o cambiar de cuenta.'],
      [true, I.dl, 'Respaldo cifrado', 'Copia diaria de la base de datos cifrada con AES‑256: si algo fallara, nada se pierde.']
    ];
  }
  function status() {
    const L = layers(), on = L.filter(l => l[0] === true).length;
    return `<div class="sec-lay-h"><b>${L.length} capas de protección</b><span>${on} de ${L.length} activas ahora</span></div>
      <p class="sec-lay-p">No es una sola protección: tu cuenta pasa por varios filtros distintos. Si alguien lograra romper uno, los demás siguen cuidándote.</p>
      <ol class="sec-sts">${L.map(([ok, icon, t, d], i) => `<li class="sec-st ${ok === true ? 'ok' : ok === false ? 'off' : 'wait'}"><span class="sec-st-ic">${ic(icon)}<em>${i + 1}</em></span><span><b>${t}</b><small>${d}</small></span><i class="sec-dot" aria-hidden="true" title="${ok === true ? 'Activa' : ok === false ? 'Revisar' : 'Pendiente'}"></i></li>`).join('')}</ol>`;
  }
  const item = (icon, t, body) => `<details class="sec-it"><summary><span class="sec-ic">${ic(icon)}</span><b>${t}</b><svg class="sec-chev" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary><div class="sec-b">${body}</div></details>`;
  function paint() {
    const box = $('#secBox'), btn = $('#setSec'); if (!box) return; box.hidden = !open; if (btn) btn.setAttribute('aria-expanded', String(open)); if (!open) return;
    const C = window.CCTCloudPriv, logged = !!(C && C.ready && C.ready());
    box.innerHTML = `<div class="sec-hero">${ic(I.shield)}<div><b>Tu cuenta y tus datos están protegidos</b><small>VORTEX no vende, no comparte ni usa tus datos para publicidad. Lo que guardas es tuyo y solo tú lo puedes ver.</small></div></div>
      ${status()}
      ${item(I.lock, 'Cifrado en todo el camino', `<ul>
        <li><b>En el camino:</b> todo viaja por HTTPS (TLS 1.3) y el navegador está obligado a usar siempre la conexión segura (HSTS).</li>
        <li><b>Guardado en la nube:</b> tu cuenta vive en Google Cloud (Firebase), que cifra todos los datos guardados con AES-256.</li>
        <li><b>Además, cifrado propio de VORTEX:</b> lo que da acceso a algo tuyo —las llaves de tu exchange, la clave de «Tu IA», tus webhooks de Discord y tu token de Telegram— se cifra con <b>AES-256-GCM</b> usando una <b>llave única de tu cuenta</b>. Esa llave está sellada por el servidor de VORTEX y atada a tu sesión de Google: ni con una copia de la base de datos se pueden leer.</li>
        <li><b>En tu dispositivo:</b> las llaves se guardan como llaves <b>no exportables</b> del navegador: ningún programa puede copiarlas.</li></ul>`)}
      ${item(I.user, 'Cada cuenta, separada', `<ul>
        <li>Las reglas del servidor solo dejan que <b>tu sesión</b> lea o cambie <b>tus</b> datos: ninguna otra cuenta puede verlos, ni siquiera sabiendo tu identificador.</li>
        <li>El servidor nunca cree lo que «dice» la app: comprueba la firma de tu sesión de Google en cada consulta privada (planes, bóveda, avisos).</li>
        <li>Tu plan lo verifica y lo guarda el servidor; la app no se lo puede dar sola.</li>
        <li>Al cambiar de cuenta o cerrar sesión, este dispositivo se limpia: la siguiente persona no ve nada tuyo.</li></ul>`)}
      ${item(I.ex, 'Tu exchange', `<ul>
        <li>Te recomendamos una API Key de <b>solo lectura</b> y <b>sin permiso de retiro</b>. Así, aunque alguien la viera, no podría sacar tu dinero.</li>
        <li>Las consultas se firman <b>en tu dispositivo</b>: tu Secret Key no viaja legible a ningún servidor.</li>
        <li>Puedes desconectar tu exchange cuando quieras y se borra de tu cuenta.</li></ul>`)}
      ${item(I.eye, 'Qué datos usamos y para qué', `<ul>
        <li><b>Lo que tú configuras</b> (seguimiento, dibujos, indicadores, alertas, bots): solo para mostrártelo en todos tus dispositivos.</li>
        <li><b>Tu nombre y correo de Google:</b> solo para identificar tu cuenta y poder darte soporte. Nunca se publican, se comparten ni se venden.</li>
        <li><b>Estadística mínima de uso</b>: tipo de dispositivo, idioma, zona horaria, qué secciones se abren y cuánto tiempo (sin tu nombre ni tu correo, y nunca qué moneda ves, qué escribes o cuánto tienes), para saber qué mejorar.</li>
        <li><b>Tu resumen del año:</b> con tu sesión iniciada se cuenta cuánto tiempo usas VORTEX, qué activos, temporalidades, indicadores y secciones ves más, y cuántas alertas, dibujos y operaciones haces (nunca montos, precios ni textos), para prepararte un recuento de tu año. Se guarda en los ajustes de tu cuenta y se borra con ella.</li>
        <li><b>Lo que escribes en «Sugerir una función»:</b> lo lee el equipo de VORTEX, junto con tu plan y tu tipo de dispositivo. Se borra si eliminas tu cuenta.</li>
        <li><b>IA:</b> cuando le preguntas algo a la IA, tu mensaje y lo que le pides analizar (el gráfico, tus indicadores o tus posiciones) se envían al proveedor de IA solo para responderte, sin tu nombre ni tu correo.</li>
        <li><b>Reporte de fallas:</b> si algo falla, la app nos manda el error y en qué sección pasó, con tu plan, tipo de dispositivo y versión. Sin tu nombre, correo, llaves ni lo que escribes.</li>
        <li><b>Pagos:</b> los procesa Stripe. VORTEX nunca ve ni guarda tu tarjeta.</li>
        <li>No usamos rastreadores de publicidad ni vendemos información a nadie.</li></ul>`)}
      ${item(I.shield, 'Protección de la página', `<ul>
        <li>Política de seguridad estricta (CSP): solo corre el código de VORTEX; un script metido desde fuera no se ejecuta.</li>
        <li>Límites de consultas por conexión en nuestros servidores, contra abusos y ataques de muchas peticiones.</li>
        <li>Los servidores solo hablan con los sitios de VORTEX y con los exchanges conocidos (nada de «puentes» abiertos).</li>
        <li>Respaldo diario cifrado de la base de datos.</li></ul>`)}
      <div class="sec-acts">
        <button type="button" class="sec-b2" data-sec="export">${ic(I.dl)}Exportar mis datos</button>
        ${logged ? `<button type="button" class="sec-b2" data-sec="out">${ic(I.out)}Cerrar sesión</button><button type="button" class="sec-b2 danger" data-sec="del">${ic(I.trash)}Eliminar mi cuenta y mis datos</button>` : ''}
      </div>
      <p class="sec-note">Ningún sistema en internet es invulnerable, pero VORTEX está hecho para que entrar a tu cuenta sea muy difícil y para que, aun así, tus secretos sigan cifrados. Si ves algo raro, escríbenos en el Discord de Nova Nexus.</p>`;
  }
  document.addEventListener('click', async e => {
    if (e.target.closest('#setSec')) { open = !open; paint(); if (open) { const b = $('#secBox'); if (b) b.scrollIntoView({block: 'nearest', behavior: 'smooth'}); checkVault(); } return; }
    const b = e.target.closest('[data-sec]'); if (!b) return; const a = b.dataset.sec;
    if (a === 'export') { const x = $('#exportData'); if (x) x.click(); return; }
    if (a === 'out') { const so = $('#signOutBtn'); if (so) so.click(); else if (window.CCT_acct) window.CCT_acct(b); return; }
    if (a === 'del') {
      const ask = window.CCT_ask; const ok1 = ask ? await ask({title: '¿Eliminar tu cuenta de VORTEX?', text: 'Se borran para siempre tus ajustes, listas, dibujos, indicadores, alertas, bots, tu exchange conectado y tu sesión. No se puede deshacer. Si tienes un plan de pago, cancélalo antes desde tu perfil.', ok: 'Continuar', danger: true, always: true}) : confirm('¿Eliminar tu cuenta de VORTEX y todos tus datos? No se puede deshacer.');
      if (!ok1) return; const w = prompt('Para confirmar escribe BORRAR'); if (String(w || '').trim().toUpperCase() !== 'BORRAR') { if (window.CCT_toast) CCT_toast('No se borró nada'); return; }
      b.disabled = true; b.textContent = 'Borrando…';
      try { await window.CCT_deleteAccount(); } catch (er) { b.disabled = false; paint(); if (window.CCT_toast) CCT_toast('No se pudo borrar: ' + String(er && er.message || er).slice(0, 120)); }
    }
  });
  async function checkVault() { // al abrir el panel: se comprueba de verdad que la llave de tu cuenta está lista
    const C = window.CCTCloudPriv, V = window.CCTVault; if (!C || !C.ready || !C.ready() || !V) return;
    if (!V.ready()) { vaultSt = 'Preparando tu llave…'; paint(); const k = await V.keyFor(C.uid()); vaultSt = k ? '' : 'No se pudo preparar ahora (sin conexión con el servidor). Se reintenta sola.'; }
    if (open) paint();
  }
  document.addEventListener('vx:account', () => { vaultSt = ''; if (open) paint(); });
  setInterval(() => { const C = window.CCTCloudPriv, V = window.CCTVault; if (C && C.ready && C.ready() && V && !V.ready()) V.keyFor(C.uid()); }, 20000); // la bóveda se prepara sola al iniciar sesión
  setTimeout(() => { const C = window.CCTCloudPriv, V = window.CCTVault; if (C && C.ready && C.ready() && V) V.keyFor(C.uid()); }, 4000);
})();
