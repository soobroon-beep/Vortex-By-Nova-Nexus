/* VORTEX · Fallas de la app (Desarrollador, solo el creador). Lista lo que vx-fallas.js reporta: qué falló, a cuántos aparatos, en qué versión y dónde.
   Los avisos los manda el Motor (scripts/fallas-aviso.js); al tocarlos se abre esta lista (#fallas). */
(function () {
  'use strict';
  if (/[?&]pane=/.test(location.search)) return;
  const $ = (s, e) => (e || document).querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const C = () => window.CCTCloudPriv, P = () => window.CCTPlans, isOwner = () => !!(P() && P().owner && C() && C().ready());
  const KIND = {error: 'Error', promesa: 'Error', archivo: 'Archivo', arranque: 'No abrió', sesion: 'Inicio de sesión', pago: 'Pago', orden: 'Orden', reporte: 'Enlace reportado'}, DEV = {pc: 'PC', tab: 'tablet', movil: 'celular'}, TABS = [['nueva', 'Por revisar'], ['resuelta', 'Resueltas'], ['ignorada', 'Ignoradas']];
  let ov = null, list = null, tab = 'nueva', err = '', leido = false;
  const ago = t => { const m = Math.max(0, Math.round((Date.now() - t) / 6e4)); return m < 1 ? 'ahora' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : `hace ${Math.round(m / 1440)} d`; };
  async function call(method, body) {
    const h = {authorization: 'Bearer ' + await C().token()}; if (body) h['content-type'] = 'application/json'; try { const F = window.CCT_FIREBASE; if (F && F.appCheckSiteKey && window.firebase && firebase.appCheck) h['x-firebase-appcheck'] = (await firebase.appCheck().getToken()).token || ''; } catch (e) {}
    const r = await fetch(body && body.url || '/api/falla', {method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: window.CCT_timed ? window.CCT_timed(15000) : undefined}), j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new Error(j.error || 'HTTP ' + r.status); return j;
  }
  function fila() { const r = $('#setFallas'); if (!r) return; const own = isOwner(); if (r.hidden !== !own) r.hidden = !own; const n = (list || []).filter(x => x.st === 'nueva').length, b = $('.vg-count', r); b.textContent = n; b.hidden = !n; }
  async function leer() { err = ''; try { list = (await call('GET')).list; } catch (e) { err = /404|Unexpected/.test(e.message) ? 'El servicio de reportes todavía no está publicado aquí.' : 'No se pudo leer la lista. Revisa tu conexión.'; } fila(); pinta(); }
  const carta = o => { const id = o.kind === 'reporte' && (/\/s\/([A-Za-z0-9]{10})/.exec(o.msg) || [])[1];
    return `<article class="vg-card id-card" data-fa="${esc(o.fp)}"><div class="vg-top"><span class="vg-area">${esc(KIND[o.kind] || o.kind)}</span><span class="vg-area">${o.devs === 1 ? '1 aparato' : esc(o.devs) + ' aparatos'} · ${o.n === 1 ? '1 vez' : esc(o.n) + ' veces'}</span><span class="vg-when">${ago(o.last)}</span></div><p class="id-txt" translate="no">${esc(o.msg)}</p>
      <small class="fa-meta">${[o.ver && 'v' + o.ver, DEV[o.dev], o.nav, o.sec].filter(Boolean).map(esc).join(' · ')}</small>${o.stack ? `<details class="fa-st"><summary>Dónde pasó</summary><pre translate="no">${esc(o.stack.split(' | ').join('\n'))}</pre></details>` : ''}
      <div class="vg-acts id-acts">${id ? `<a class="vg-btn" href="/s/${id}" target="_blank" rel="noopener">Ver enlace</a><button type="button" class="vg-btn" data-fa-link="${id}">Borrar enlace</button>` : o.stack || o.msg ? '<button type="button" class="vg-btn" data-fa-copy>Copiar para Claude</button>' : ''}${o.st !== 'resuelta' ? '<button type="button" class="vg-btn ok" data-fa-st="resuelta">Ya quedó</button>' : ''}${o.st !== 'ignorada' ? '<button type="button" class="vg-btn" data-fa-st="ignorada">Ignorar</button>' : ''}${o.st !== 'nueva' ? '<button type="button" class="vg-btn" data-fa-st="nueva">Por revisar</button><button type="button" class="vg-btn" data-fa-st="borrar">Borrar</button>' : ''}</div></article>`; };
  function pinta() {
    if (!ov) return; const L = list || [], v = L.filter(x => x.st === tab);
    $('.vg-body', ov).innerHTML = `${err ? `<div class="vg-err">${esc(err)}</div>` : ''}<div class="vg-tabs" role="tablist">${TABS.map(([k, n]) => `<button type="button" role="tab" data-fa-tab="${k}" aria-selected="${tab === k}" class="${tab === k ? 'on' : ''}">${n}<i>${L.filter(x => x.st === k).length}</i></button>`).join('')}</div>
      <div class="vg-list">${v.length ? v.map(carta).join('') : `<div class="vg-empty">${!list && !err ? 'Cargando…' : tab === 'nueva' ? 'Sin fallas por revisar.' : 'Vacío por ahora.'}</div>`}</div>`;
  }
  const cerrar = () => { if (!ov) return; const o = ov; ov = null; o.classList.remove('open'); setTimeout(() => o.remove(), 200); document.removeEventListener('keydown', tecla, true); const r = $('#setFallas'); if (r) r.focus(); }, tecla = e => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(); } };
  function abrir() {
    if (!isOwner() || ov) return; ov = document.createElement('div'); ov.className = 'vg-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Fallas de la app');
    ov.innerHTML = '<div class="vg-box"><div class="vg-head"><div><b>Fallas de la app</b><small>Se reportan solas desde la app de cada usuario, sin sus datos</small></div><button type="button" class="vg-x" aria-label="Cerrar">✕</button></div><div class="vg-body"></div></div>';
    document.body.appendChild(ov); const o = ov; requestAnimationFrame(() => o.classList.add('open')); document.addEventListener('keydown', tecla, true); pinta(); $('.vg-x', ov).focus(); leer();
    ov.addEventListener('click', async e => {
      if (e.target === o || e.target.closest('.vg-x')) return cerrar(); const tb = e.target.closest('[data-fa-tab]'); if (tb) { tab = tb.dataset.faTab; return pinta(); }
      const b = e.target.closest('[data-fa-st],[data-fa-copy],[data-fa-link]'), c = b && b.closest('[data-fa]'), it = c && list.find(x => x.fp === c.dataset.fa); if (!it) return;
      if (b.hasAttribute('data-fa-copy')) { try { await navigator.clipboard.writeText(`Falla en VORTEX v${it.ver} (${DEV[it.dev] || it.dev}, ${it.nav}), sección ${it.sec || '—'}, ${it.devs} aparatos, ${it.n} veces:\n${it.msg}\n${it.stack.split(' | ').join('\n')}`); window.CCT_toast && CCT_toast('Copiado'); } catch (x) {} return; }
      b.disabled = true; try { if (b.dataset.faLink) { await call('DELETE', {url: '/api/compartir', id: b.dataset.faLink, mod: true}); await call('POST', {op: 'resuelta', fp: it.fp}); it.st = 'resuelta'; } else { const op = b.dataset.faSt; await call('POST', {op, fp: it.fp}); if (op === 'borrar') list = list.filter(x => x !== it); else it.st = op; } err = ''; } catch (x) { err = 'No se pudo guardar el cambio. Inténtalo otra vez.'; } fila(); pinta();
    });
  }
  function entrada() { fila(); const r = $('#setFallas'); if (!leido && r && !r.hidden && r.getClientRects().length) { leido = true; leer(); } }
  document.addEventListener('click', e => { if (!e.target.closest) return; if (e.target.closest('#setFallas')) return abrir(); if (P() && P().owner) for (const ms of [60, 1500, 5000]) setTimeout(entrada, ms); });
  { let n = 0; const go = () => { if (location.hash !== '#fallas') return; if (isOwner()) { try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {} abrir(); } else if (n++ < 40) setTimeout(go, 500); }; go(); addEventListener('hashchange', () => { n = 0; go(); }); }
  window.CCTFallasPanel = {abrir, refresh: fila};
})();
