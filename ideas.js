/* VORTEX · Buzón de ideas.
   1) Configuración › Tu opinión: cada quien escribe qué función nueva quiere, qué mejorar o qué falla. Pide sesión; máximo 3 al día por cuenta (lo exigen las reglas: ideas/{uid}_{día}_{1..3}).
      Se guarda con el uid, el plan, el aparato y la versión. Nunca nombre ni correo.
   2) Desarrollador › Ideas de los usuarios (solo el creador): leerlas, guardarlas, archivarlas o borrarlas. */
(function () {
  'use strict';
  if (/[?&]pane=/.test(location.search)) return;
  const $ = (s, e) => (e || document).querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const C = () => window.CCTCloudPriv, P = () => window.CCTPlans, isOwner = () => !!(P() && P().owner && C() && C().ready());
  const MIN = 10, MAX = 600, DIA = 864e5, N = 3, KIND = {funcion: 'Función nueva', mejora: 'Mejora', falla: 'Algo falla'};
  const EJ = {funcion: 'Ej.: comparar dos monedas en el mismo gráfico', mejora: 'Ej.: que la lista se pueda ordenar por volumen', falla: 'Ej.: al girar el celular no se ve la escala. ¿Qué hiciste antes?'};
  const TXT = {funcion: 'idea', mejora: 'idea', falla: 'reporte'};
  const ic = p => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const db = () => window.firebase.firestore(), plazo = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('lento')), ms))]);
  const limpia = t => String(t || '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').replace(/\n{3,}/g, '\n\n').trim();

  /* ───────── 1) Escribir ───────── */
  const BORR = 'vx_idea_borrador'; let open = false, kind = 'funcion', text = '', busy = false, done = false, msg = '';
  const dev = () => { const c = document.documentElement.classList; return c.contains('vx-pc') ? 'pc' : c.contains('vx-tab') ? 'tab' : 'm'; };
  const plan = () => { try { const p = P(); return String(p && p.real ? p.real() : 'free').slice(0, 12) || 'free'; } catch (e) { return 'free'; } };
  const ver = () => { try { return String(window.CCT_VERSION || window.CCT_CHANGELOG[0].v).slice(0, 12); } catch (e) { return ''; } };
  function paint() {
    const box = $('#ideasBox'), b = $('#setIdeas'); if (!box) return; box.hidden = !open; if (b) b.setAttribute('aria-expanded', String(open)); if (!open) return;
    if (done) { box.innerHTML = `<div class="id-ok" role="status"><span class="id-ok-ic"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5"/></svg></span><b>Gracias, ya la recibimos</b><small>Cada sugerencia ayuda a decidir qué sigue en VORTEX.</small><button type="button" class="small-button" data-id-otra>Escribir otra</button></div>`; return; }
    const ses = !!(C() && C().ready()); alto = null;
    box.innerHTML = `<div class="id-h"><b>¿Qué te gustaría ver en VORTEX?</b><small>Cuéntalo con tus palabras. Tu mensaje llega directo a quienes la desarrollan.</small></div>
      <div class="seg id-seg" role="group" aria-label="Tipo de mensaje">${Object.entries(KIND).map(([k, n]) => `<button type="button" data-id-k="${k}" aria-pressed="${k === kind}">${n}</button>`).join('')}</div>
      <div class="id-f"><textarea id="ideaTxt" rows="4" maxlength="${MAX}" aria-label="Escribe tu mensaje" aria-describedby="ideaMsg ideaNota" placeholder="${EJ[kind]}">${esc(text)}</textarea><span class="id-n" aria-hidden="true"></span></div>
      <p class="id-msg" id="ideaMsg" role="status"></p>
      <div class="id-a"><small id="ideaNota">Llega con tu plan y tu aparato. No escribas contraseñas ni llaves.</small><button type="button" class="primary" data-id-env>${ses ? 'Enviar' : 'Iniciar sesión'}</button></div>`;
    pinta();
  }
  const pon = (e, t) => { if (e.textContent !== t) e.textContent = t; }; let alto = null; // sin tocar lo que no cambió: si el texto del botón se vuelve a escribir a medio toque, Safari pierde el toque
  function pinta() { // solo lo que cambia al escribir
    const box = $('#ideasBox'), t = $('#ideaTxt'); if (!t) return; const n = text.length, b = $('[data-id-env]', box), ses = !!(C() && C().ready());
    pon($('.id-n', box), `${n}/${MAX}`); $('.id-n', box).classList.toggle('cerca', n > MAX - 60); pon($('#ideaMsg'), msg); $('#ideaMsg').hidden = !msg;
    b.disabled = busy || (ses && limpia(text).length < MIN); pon(b, busy ? 'Enviando…' : ses ? 'Enviar' : 'Iniciar sesión'); b.toggleAttribute('aria-busy', busy);
    if (alto === text && t.style.height) return; alto = text; t.style.height = 'auto'; t.style.height = Math.min(260, Math.max(96, t.scrollHeight + 2)) + 'px';
  }
  async function enviar() {
    if (busy) return; if (!(C() && C().ready())) { try { sessionStorage.setItem(BORR, JSON.stringify({kind, text})); } catch (e) {} if (window.CCT_signIn) window.CCT_signIn(); return; }
    const t = limpia(text).slice(0, MAX), uid = C().uid(); if (t.length < MIN) return; busy = true; msg = ''; pinta(); let ok = false;
    try {
      const d = Math.floor(Date.now() / DIA), F = window.firebase.firestore.FieldValue;
      for (let n = 1; n <= N && !ok; n++) { // una transacción por lugar del día: sin internet falla (no queda en fila para mandarse dos veces)
        const r = db().doc(`ideas/${uid}_${d}_${n}`);
        ok = await plazo(db().runTransaction(async tx => { if ((await tx.get(r)).exists) return false; tx.set(r, {uid, d, n, kind, text: t, plan: plan(), dev: dev(), ver: ver(), st: 'nueva', at: F.serverTimestamp()}); return true; }), 15000);
      }
      if (ok) { done = true; text = ''; } else msg = `Ya enviaste ${N} mensajes hoy. Lo que escribiste se queda aquí: mándalo mañana.`;
    } catch (e) { msg = /permission/i.test(String(e && (e.code || e.message))) ? 'El buzón todavía no está disponible. Lo que escribiste sigue aquí.' : `No se pudo enviar tu ${TXT[kind]}. Revisa tu conexión e inténtalo otra vez; lo que escribiste sigue aquí.`; }
    busy = false; if (ok) paint(); else pinta();
  }

  /* ───────── 2) Leer (solo el creador) ───────── */
  let ov = null, list = null, tab = 'nueva', err = '', leido = false; const TABS = [['nueva', 'Nuevas'], ['guardada', 'Guardadas'], ['archivada', 'Archivadas']], DEV = {pc: 'PC', m: 'celular', tab: 'tablet'}, PLAN = {free: 'Gratis', plus: 'Plus', infinity: 'Infinity'};
  const fecha = t => t ? new Date(t).toLocaleDateString('es-MX', {day: 'numeric', month: 'short'}) + ', ' + new Date(t).toLocaleTimeString('es-MX', {hour: '2-digit', minute: '2-digit'}) : '';
  function fila() { const r = $('#setIdeasDev'); if (!r) return; const own = isOwner(); if (r.hidden !== !own) r.hidden = !own; const n = (list || []).filter(x => x.st === 'nueva').length, b = $('.vg-count', r); b.textContent = n; b.hidden = !n; }
  async function leer() { err = ''; try { list = (await plazo(db().collection('ideas').orderBy('at', 'desc').limit(200).get(), 15000)).docs.map(d => { const x = d.data(); return {...x, id: d.id, at: x.at && x.at.toMillis ? x.at.toMillis() : 0}; }); } catch (e) { err = /permission/i.test(String(e && (e.code || e.message))) ? 'Falta publicar las reglas de la base de datos para abrir el buzón.' : 'No se pudo leer el buzón. Revisa tu conexión.'; } fila(); lista(); }
  function entrada() { fila(); const r = $('#setIdeasDev'); if (!leido && r && !r.hidden && r.getClientRects().length) { leido = true; leer(); } } // el contador se lee una vez, al entrar a Desarrollador
  const carta = o => `<article class="vg-card id-card" data-ido="${esc(o.id)}"><div class="vg-top"><span class="vg-area">${esc(KIND[o.kind] || o.kind)}</span><span class="vg-area">${esc(PLAN[o.plan] || o.plan)} · ${esc(DEV[o.dev] || o.dev)}</span><span class="vg-when">${esc(fecha(o.at))}</span></div><p class="id-txt">${esc(o.text)}</p>
    <div class="vg-acts id-acts">${o.st !== 'guardada' ? '<button type="button" class="vg-btn ok" data-id-st="guardada">Guardar</button>' : ''}${o.st !== 'archivada' ? '<button type="button" class="vg-btn" data-id-st="archivada">Archivar</button>' : ''}${o.st !== 'nueva' ? '<button type="button" class="vg-btn" data-id-st="nueva">Volver a Nuevas</button>' : ''}${o.st === 'archivada' ? '<button type="button" class="vg-btn" data-id-del>Borrar</button>' : ''}</div></article>`;
  function lista() {
    if (!ov) return; const L = list || [], v = L.filter(x => x.st === tab);
    $('.vg-body', ov).innerHTML = `${err ? `<div class="vg-err">${esc(err)}</div>` : ''}<div class="vg-tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" data-id-tab="${k}" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}">${n}<i>${L.filter(x => x.st === k).length}</i></button>`).join('')}</div>
      <div class="vg-list">${v.length ? v.map(carta).join('') : `<div class="vg-empty">${!list && !err ? 'Cargando…' : tab === 'nueva' ? 'No hay mensajes nuevos.' : 'Vacío por ahora.'}</div>`}</div>`;
  }
  const cerrar = () => { if (!ov) return; const o = ov; ov = null; o.classList.remove('open'); setTimeout(() => o.remove(), 200); document.removeEventListener('keydown', tecla, true); const r = $('#setIdeasDev'); if (r) r.focus(); }, tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } };
  function abrir() {
    if (!isOwner() || ov) return; ov = document.createElement('div'); ov.className = 'vg-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Ideas de los usuarios');
    ov.innerHTML = '<div class="vg-box"><div class="vg-head"><div><b>Ideas de los usuarios</b><small>Las últimas 200 · solo tú las ves</small></div><button type="button" class="vg-x" aria-label="Cerrar">✕</button></div><div class="vg-body"></div></div>';
    document.body.appendChild(ov); const o = ov; requestAnimationFrame(() => o.classList.add('open')); document.addEventListener('keydown', tecla, true); lista(); $('.vg-x', ov).focus(); leer();
    ov.addEventListener('click', async e => {
      if (e.target === o || e.target.closest('.vg-x')) return cerrar(); const tb = e.target.closest('[data-id-tab]'); if (tb) { tab = tb.dataset.idTab; return lista(); }
      const b = e.target.closest('[data-id-st],[data-id-del]'), c = b && b.closest('[data-ido]'), it = c && list.find(x => x.id === c.dataset.ido); if (!it) return; const del = b.hasAttribute('data-id-del'); if (del && !window.confirm('¿Borrar este mensaje para siempre?')) return;
      b.disabled = true; try { const r = db().doc('ideas/' + it.id); await plazo(del ? r.delete() : r.update({st: b.dataset.idSt}), 15000); if (del) list = list.filter(x => x !== it); else it.st = b.dataset.idSt; err = ''; } catch (x) { err = 'No se pudo guardar el cambio. Inténtalo otra vez.'; } fila(); lista();
    });
  }

  document.addEventListener('click', e => {
    const t = e.target; if (!t.closest) return;
    if (t.closest('#setIdeas')) { open = !open; if (open && done) done = false; paint(); if (open) { const b = $('#ideasBox'); b.scrollIntoView({block: 'nearest', behavior: 'smooth'}); } return; }
    if (t.closest('#setIdeasDev')) return abrir();
    if (t.closest('[data-id-env]')) return enviar(); if (t.closest('[data-id-otra]')) { done = false; paint(); const x = $('#ideaTxt'); if (x) x.focus(); return; }
    const k = t.closest('[data-id-k]'); if (k) { kind = k.dataset.idK; msg = ''; for (const b of k.parentNode.children) b.setAttribute('aria-pressed', String(b === k)); $('#ideaTxt').placeholder = EJ[kind]; pinta(); return; }
    if (P() && P().owner) for (const ms of [60, 1500, 5000]) setTimeout(entrada, ms); // la sesión puede tardar en cargar: antes la fila no salía hasta el siguiente toque
  });
  document.addEventListener('input', e => { if (e.target.id === 'ideaTxt') { text = e.target.value; msg = ''; pinta(); } });
  document.addEventListener('focusin', e => { if (e.target.closest && e.target.closest('#ideasBox') && !busy) pinta(); }); // al volver de iniciar sesión, el botón ya dice «Enviar»
  try { const b = JSON.parse(sessionStorage.getItem(BORR) || 'null'); sessionStorage.removeItem(BORR); if (b && KIND[b.kind]) { kind = b.kind; text = String(b.text || '').slice(0, MAX); open = !!text; paint(); } } catch (e) {} // iniciar sesión puede recargar la app: lo escrito regresa
  window.CCTIdeas = {refresh: () => { if (open) pinta(); fila(); }};
})();
