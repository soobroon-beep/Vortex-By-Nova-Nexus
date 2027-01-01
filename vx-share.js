/* VORTEX · Compartir el gráfico. Ventana con vista previa: marco, formato, tu idea y botones (enlace, imagen, X, WhatsApp, Telegram, más).
   La imagen la arma compose() con el dibujo que da CCT_shareHost.shot (app.js): sin alertas, posiciones reales ni del simulador, salvo que la persona lo encienda.
   El enlace lo guarda /api/compartir (functions/lib/web.mjs): pide sesión; sin sesión se puede copiar o descargar la imagen. Abre en /s/<id> y de ahí en la app con ?ver=<activo>&tf=<temporalidad>. */
(function () {
  'use strict';
  if (/[?&]pane=/.test(location.search)) return;
  const $ = (s, e) => (e || document).querySelector(s), esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const H = () => window.CCT_shareHost, tr = s => window.VXT ? VXT(s) : s, en = () => window.VXLang === 'en', SITE = 'vortex-nexus.pages.dev';
  const FR = {espacio: 'Espacio', estrellas: 'Estrellas', constelacion: 'Constelación', horizonte: 'Horizonte'}, FM = {h: ['Horizontal', 1200, 630], v: ['Vertical', 1080, 1350], s: ['Historia', 1080, 1920]}, LS = 'vx_share_ui', MAXN = 140;
  let ui = {fr: 'espacio', fm: 'h', mine: false}; try { const o = JSON.parse(localStorage.getItem(LS) || '{}'); if (FR[o.fr]) ui.fr = o.fr; if (FM[o.fm]) ui.fm = o.fm; } catch (e) {}
  let ov = null, note = '', info = null, shots = {}, link = null, busy = false, mine = null, last = null, logo = null, at = 0;
  const loadLogo = () => logo || (logo = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = 'icons/vortex-mark.png'; }));
  const fonts = () => Promise.race([Promise.all(['700 30px "Space Grotesk"', '700 34px Geist', '600 16px Geist', '500 16px Geist'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]).catch(() => {});

  /* ───────── La imagen ───────── */
  const rnd = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
  function back(g, W, Ht, k) { // fondos del marco: todos negros, con estrellas y en blanco (él rechazó los de color: 31 dic 2026)
    const rad = (x, y, r, c) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c); q.addColorStop(1, c.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(0, 0, W, Ht); }, D = Math.max(W, Ht), r = rnd({espacio: 7, estrellas: 23, constelacion: 19, horizonte: 77}[k] || 7);
    const stars = (n, m) => { for (let i = 0; i < n; i++) { const x = r() * W, y = r() * Ht, z = r(); g.globalAlpha = (.18 + z * .7) * m; g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, .5 + z * z * 1.5, 0, 7); g.fill(); } g.globalAlpha = 1; }, N = W * Ht / 5200;
    g.fillStyle = '#04050a'; g.fillRect(0, 0, W, Ht);
    const spark = (x, y, z, a) => { g.save(); g.translate(x, y); g.globalAlpha = a; const q = g.createRadialGradient(0, 0, 0, 0, 0, z * 1.1); q.addColorStop(0, 'rgba(220,232,255,.5)'); q.addColorStop(1, 'rgba(220,232,255,0)'); g.fillStyle = q; g.fillRect(-z * 1.1, -z * 1.1, z * 2.2, z * 2.2); g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const an = i * Math.PI / 4, d = i % 2 ? z * .11 : z; g.lineTo(Math.sin(an) * d, -Math.cos(an) * d); } g.closePath(); g.fill(); g.restore(); };
    if (k === 'estrellas') { g.fillStyle = '#000'; g.fillRect(0, 0, W, Ht); stars(N * 4.2, .85); const big = Ht > W ? 1.5 : 1; for (const [x, y, z, a] of [[.47, .07, 15, 1], [.6, .135, 7, .8], [.735, .045, 9, .9], [.014, .3, 9, .9], [.986, .34, 13, 1], [.016, .74, 12, .95], [.985, .82, 8, .85], [.5, .972, 11, .9], [.33, .975, 6, .7]]) spark(W * x, Ht * y, z * big, a); return; } // negra, solo estrellitas
    if (k === 'constelacion') { g.fillStyle = '#05060a'; g.fillRect(0, 0, W, Ht); stars(N * .5, .5); const v = Ht > W, L = v ? [[[.5, .03], [.62, .075], [.57, .125], [.74, .15], [.88, .12], [.97, .17]], [[.02, .2], [.012, .36], [.03, .5], [.01, .66], [.028, .82], [.14, .965], [.36, .975], [.52, .96]], [[.975, .45], [.99, .6], [.97, .74], [.985, .9], [.8, .97]]] : [[[.4, .04], [.47, .125], [.545, .05], [.62, .14], [.7, .06], [.79, .125], [.76, .02]], [[.005, .24], [.02, .4], [.01, .56], [.022, .72], [.006, .9], [.2, .972], [.36, .955], [.5, .978], [.63, .96]], [[.98, .2], [.992, .38], [.978, .55], [.993, .7], [.98, .86]]];
      for (const l of L) { g.strokeStyle = 'rgba(210,224,255,.42)'; g.lineWidth = 1.1; g.beginPath(); l.forEach(([x, y], i) => i ? g.lineTo(x * W, y * Ht) : g.moveTo(x * W, y * Ht)); g.stroke(); l.forEach(([x, y], i) => { const z = i % 3 === 1 ? 4.2 : 2.6; g.fillStyle = '#05060a'; g.beginPath(); g.arc(x * W, y * Ht, z + 4, 0, 7); g.fill(); g.fillStyle = '#fff'; g.shadowColor = 'rgba(210,225,255,.9)'; g.shadowBlur = 14; g.beginPath(); g.arc(x * W, y * Ht, z, 0, 7); g.fill(); g.shadowBlur = 0; }); } return; }
    if (k === 'horizonte') { stars(N, .9); const R = D * .5, cx = W * .8, cy = (Ht > W ? Ht * .16 : Ht * .2) - R; g.save(); g.beginPath(); g.arc(cx, cy, R, 0, 7); g.fillStyle = '#020307'; g.shadowColor = 'rgba(205,222,255,.8)'; g.shadowBlur = 60; g.fill(); g.shadowBlur = 0; const q = g.createLinearGradient(cx - R * .75, 0, cx + R * .6, 0); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.5, 'rgba(255,255,255,.95)'); q.addColorStop(1, 'rgba(255,255,255,.05)'); g.strokeStyle = q; g.lineWidth = 2; g.stroke(); g.restore(); return; } // la orilla iluminada de un planeta, arriba a la derecha
    rad(W * .85, Ht * -.05, D * .55, 'rgba(150,180,255,.13)'); stars(N, 1);
    g.save(); g.translate(W * .93, Ht * .02); g.rotate(-.32); g.strokeStyle = 'rgba(255,255,255,.13)'; g.lineWidth = 1.5; for (const q of [.3, .36]) { g.beginPath(); g.ellipse(0, 0, D * q, D * q * .34, 0, 0, 7); g.stroke(); } g.restore();
  }
  const rr = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); };
  function wrap(g, t, w, n) { const out = []; let l = ''; for (const p of t.split(/\s+/)) { const q = l ? l + ' ' + p : p; if (g.measureText(q).width <= w || !l) l = q; else { out.push(l); l = p; if (out.length === n) break; } } if (out.length < n && l) out.push(l); else if (out.length === n && l && l !== out[n - 1]) { let z = out[n - 1]; while (z && g.measureText(z + '…').width > w) z = z.slice(0, -1); out[n - 1] = z + '…'; } return out.map(z => { while (z.length > 2 && g.measureText(z).width > w) z = z.slice(0, -2) + '…'; return z; }); }
  async function compose(fm, k) { // k = píxeles por punto
    const [, W, Ht] = FM[fm], big = fm !== 'h', P = big ? 48 : 36, ink = '#f4f7fc', dim = 'rgba(228,236,250,.66)', o = document.createElement('canvas'); o.width = W * k; o.height = Ht * k;
    const g = o.getContext('2d'); g.scale(k, k); back(g, W, Ht, ui.fr); g.textBaseline = 'alphabetic'; const im = await loadLogo(), HF = '"Space Grotesk",Inter,system-ui,sans-serif', BF = 'Geist,Inter,system-ui,sans-serif';
    const S = big ? 1.45 : 1; let y = P + (fm === 's' ? 150 : 0); // la historia deja libre lo que tapan los botones de la red
    g.fillStyle = ink; g.font = `700 ${34 * S}px ${BF}`; const pw = Math.min(g.measureText(info.pair).width, W * .55); try { g.letterSpacing = -.4 * S + 'px'; } catch (e) {} g.fillText(info.pair, P, y + 30 * S, W * .55); try { g.letterSpacing = '0px'; } catch (e) {}
    g.font = `600 ${25 * S}px ${BF}`; const px = P + pw + 16 * S; g.fillStyle = ink; if (!big) { g.fillText(info.price, px, y + 29 * S); const q = g.measureText(info.price).width; chip(px + q + 12, y + 29 * S); }
    function chip(x, by) { if (info.chg == null) return; const up = info.chg >= 0, t = (up ? '+' : '') + info.chg.toFixed(2) + '%'; g.font = `700 ${15 * S}px ${BF}`; const w = g.measureText(t).width + 18 * S, h = 26 * S; g.fillStyle = up ? 'rgba(32,191,159,.2)' : 'rgba(240,107,121,.2)'; rr(g, x, by - 21 * S, w, h, h / 2); g.fill(); g.fillStyle = up ? '#35dcb9' : '#ff8c98'; g.fillText(t, x + 9 * S, by - 3 * S); }
    const loc = en() ? 'en-US' : 'es-MX', meta = [info.tf, info.ex, new Date(at).toLocaleString(loc, {day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'})].filter(Boolean).join('  ·  ');
    if (big) { g.font = `600 ${25 * S}px ${BF}`; g.fillStyle = ink; g.fillText(info.price, P, y + 68 * S); chip(P + g.measureText(info.price).width + 14 * S, y + 68 * S); }
    g.font = `500 ${15 * S}px ${BF}`; g.fillStyle = dim; g.fillText(meta, P, y + (big ? 97 : 56) * S);
    { const L = 40 * S, f = 23 * S; g.font = `700 ${f}px ${HF}`; try { g.letterSpacing = 3 * S + 'px'; } catch (e) {} const w = g.measureText('VORTEX').width, x = W - P - w - L - 10 * S; if (im) g.drawImage(im, x, y - 2 * S, L, L); g.fillStyle = ink; g.fillText('VORTEX', x + L + 10 * S, y + 26 * S); try { g.letterSpacing = '0px'; } catch (e) {} }
    y += (big ? 120 : 74) * S; const n = note.trim();
    if (n) { const f = (big ? 31 : 19), lh = f * 1.36; g.font = `500 ${f}px ${BF}`; g.fillStyle = ink; for (const l of wrap(g, n, W - P * 2, big ? 3 : 1)) { g.fillText(l, P, y + f); y += lh; } y += big ? 18 : 8; }
    const foot = big ? 74 : 42, cy = y + (big ? 8 : 0), ch = Ht - foot - (fm === 's' ? 170 : 0) - cy, cw = W - P * 2, z = big ? 1.75 : 1.34, sw = Math.round(cw / z), sh = Math.round(ch / z), key = [fm, sh, ui.mine].join();
    let s = shots[key]; if (!s) { s = H().shot(sw, sh, 2, ui.mine); if (!s) return null; shots[key] = s; const q = H().info(); if (q && !q.replay && q.key === info.key && (q.price !== info.price || q.chg !== info.chg)) { info.price = q.price; info.chg = q.chg; return compose(fm, k); } } // el precio de arriba es el mismo que se ve en el gráfico
    const R = big ? 26 : 18;
    g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 38 * k; g.shadowOffsetY = 14 * k; g.fillStyle = '#05070c'; rr(g, P, cy, cw, ch, R); g.fill(); g.restore();
    g.save(); rr(g, P, cy, cw, ch, R); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(s, P, cy, cw, ch); { const f = big ? 20 : 13.5, L = s.inds || [], n0 = L.length; g.font = `600 ${f}px ${BF}`; let t = L.map(tr).join('   ·   '), m = n0; while (m > 1 && g.measureText(t).width > cw - 48) { m--; t = L.slice(0, m).map(tr).join('   ·   ') + `   +${n0 - m}`; } g.fillStyle = H().light() ? 'rgba(13,20,34,.6)' : 'rgba(228,236,250,.62)'; if (t) g.fillText(t, P + 18, cy + (big ? 36 : 25), cw - 36); } g.restore(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 1; rr(g, P + .5, cy + .5, cw - 1, ch - 1, R); g.stroke();
    const fy = cy + ch + (big ? 46 : 27); g.font = `500 ${big ? 21 : 13.5}px ${BF}`; g.fillStyle = dim; g.fillText(tr('No es asesoría financiera'), P, fy); g.textAlign = 'right'; g.fillText(SITE, W - P, fy); g.textAlign = 'left'; return o;
  }
  const blob = (c, t, q) => new Promise(r => c.toBlob(r, t, q));
  const name = () => `VORTEX-${info.pair.replace(/[^A-Za-z0-9]+/g, '')}-${info.tf}.png`;
  async function small() { // la del enlace: 1200 × 630, menos de 250 KB para que WhatsApp y X la enseñen
    const c = await compose('h', 1); if (!c) return ''; for (const q of [.9, .82, .72, .6, .48]) { const b = await blob(c, 'image/jpeg', q); if (b && (b.size < 250000 || q === .48)) return new Promise(r => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1] || ''); f.onerror = () => r(''); f.readAsDataURL(b); }); } return '';
  }

  /* ───────── El enlace ───────── */
  async function api(method, body) {
    const C = window.CCTCloudPriv, t = C && C.token ? await C.token() : ''; let r; try { r = await fetch('/api/compartir', {method, headers: {authorization: 'Bearer ' + t, ...(body ? {'content-type': 'application/json'} : {})}, body: body ? JSON.stringify(body) : undefined, signal: window.CCT_timed ? CCT_timed(25000) : undefined}); } catch (e) { throw new Error('Sin conexión. La imagen la puedes copiar o descargar.'); }
    const j = await r.json().catch(() => null); if (!j) throw new Error('Los enlaces todavía no están disponibles aquí. La imagen la puedes copiar o descargar.'); if (!r.ok || !j.ok) throw new Error(j.error || 'No se pudo crear el enlace'); return j;
  }
  const sig = () => [info.key, info.tf, note.trim(), ui.fr, ui.mine, at].join('|');
  async function getLink() { if (link && link.s === sig()) return link.url; const s = sig(), img = await small(); if (!img) throw new Error('No se pudo preparar la imagen'); const j = await api('POST', {img, sym: info.key, tf: info.tf, pair: info.pair, ex: info.ex, px: info.price, chg: info.chg == null ? '' : (info.chg >= 0 ? '+' : '') + info.chg.toFixed(2) + '%', note: note.trim(), lang: en() ? 'en' : 'es'}); link = {s, url: j.url, id: j.id}; mine = null; return j.url; }
  const textOf = () => (note.trim() ? note.trim() + '\n' : '') + `${info.pair} · ${info.tf} ${en() ? 'on' : 'en'} VORTEX`;

  /* ───────── La ventana ───────── */
  const ic = (p, f) => `<svg viewBox="0 0 24 24" width="19" height="19" ${f ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"'} aria-hidden="true">${p}</svg>`;
  const IC = {link: '<path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 1 0-5.700-5.700l-1 1"/><path d="M14 10a4 4 0 0 0-5.700 0l-3 3A4 4 0 1 0 11 18.700l1-1"/>', copy: '<rect x="8.500" y="8.500" width="11" height="11" rx="2.500"/><path d="M5.500 15.500h-.5a1.500 1.500 0 0 1-1.500-1.500V6A2.500 2.500 0 0 1 6 3.500h8A1.500 1.500 0 0 1 15.500 5v.5"/>', down: '<path d="M12 4v11M7.500 11 12 15.500 16.500 11M5 20h14"/>', more: '<path d="M12 15V4M8 7.500 12 3.500l4 4"/><path d="M6 11H5v9h14v-9h-1"/>', x: '<path d="M17.500 3.500h3.100l-6.800 7.700 8 10.300h-6.300l-4.900-6.300-5.600 6.300H1.900l7.200-8.300L1.500 3.500h6.400l4.400 5.800zm-1.100 16.200h1.700L7 5.200H5.200z"/>', wa: '<path d="M12 2a9.900 9.900 0 0 0-8.500 15L2 22l5.100-1.400A9.900 9.900 0 1 0 12 2zm0 18a8 8 0 0 1-4.100-1.100l-.3-.2-3 .8.8-2.900-.2-.3A8 8 0 1 1 12 20zm4.500-6c-.2-.1-1.500-.7-1.700-.8s-.4-.1-.6.1l-.8 1c-.1.200-.3.200-.5.100a6.600 6.600 0 0 1-3.300-2.900c-.2-.4.300-.4.700-1.300.1-.2 0-.3 0-.4l-.8-1.900c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.300 3 3 0 0 0-.9 2.200 5.200 5.200 0 0 0 1.100 2.700 11.700 11.700 0 0 0 4.500 4c1.700.7 2.300.8 3.100.6.500 0 1.500-.6 1.700-1.200s.2-1.100.2-1.200-.3-.2-.5-.3z"/>', tg: '<path d="M21.900 4.300 18.700 19.400c-.2 1-.9 1.300-1.800.8l-4.900-3.600-2.300 2.300c-.3.300-.5.500-1 .5l.3-5L18.100 6c.4-.4-.1-.5-.6-.2L6.200 12.900 1.400 11.400c-1-.3-1.100-1 .2-1.500l18.900-7.300c.9-.3 1.600.2 1.400 1.700z"/>'};
  function view() {
    const log = H().logged(), can = !!(navigator.canShare && window.File && navigator.canShare({files: [new File([''], 'a.png', {type: 'image/png'})]})), img = !!(navigator.clipboard && window.ClipboardItem);
    return `<div class="cfg-dlg vsh" role="dialog" aria-modal="true" aria-label="Compartir gráfico"><div class="cfg-head"><strong>Compartir gráfico</strong><span class="cfg-sp"></span><button class="cfg-x" type="button" aria-label="Cerrar">✕</button></div>
      <div class="vsh-b"><div class="vsh-p" data-fm="${ui.fm}" aria-busy="true"><div class="vsh-c"></div></div>
      <div class="vsh-o">
        <div class="vsh-f"><span id="vshFr">Marco</span><div class="vsh-fr" role="group" aria-labelledby="vshFr">${Object.entries(FR).map(([k, n]) => `<button type="button" data-fr="${k}" aria-pressed="${ui.fr === k}" title="${n}" aria-label="${n}"><i class="vsh-${k}"></i></button>`).join('')}</div></div>
        <div class="vsh-f"><span id="vshFm">Formato</span><div class="seg" role="group" aria-labelledby="vshFm">${Object.entries(FM).map(([k, v]) => `<button type="button" data-fm="${k}" aria-pressed="${ui.fm === k}">${v[0]}</button>`).join('')}</div></div>
        <label class="vsh-f vsh-n"><span>Tu idea</span><input id="vshNote" maxlength="${MAXN}" placeholder="Opcional: qué ves en este gráfico" autocomplete="off" value="${esc(note)}"></label>
        <div class="vsh-f vsh-m"><span>Incluir mis alertas y operaciones<small>Tus precios de entrada, stop y objetivo quedarían a la vista</small></span><button type="button" class="toggle${ui.mine ? ' on' : ''}" role="switch" aria-checked="${ui.mine}" aria-label="Incluir mis alertas y operaciones" data-mine></button></div>
        <button type="button" class="vsh-go" data-do="link">${ic(IC.link)}<span>${log ? 'Copiar enlace' : 'Iniciar sesión y crear enlace'}</span></button>
        <p class="vsh-msg" role="status"></p>
        <div class="vsh-a">${log ? `<button type="button" data-do="x" aria-label="X">${ic(IC.x, 1)}<span>X</span></button><button type="button" data-do="wa" aria-label="WhatsApp">${ic(IC.wa, 1)}<span>WhatsApp</span></button><button type="button" data-do="tg" aria-label="Telegram">${ic(IC.tg, 1)}<span>Telegram</span></button>` : ''}${img ? `<button type="button" data-do="copy">${ic(IC.copy)}<span>Copiar imagen</span></button>` : ''}<button type="button" data-do="down">${ic(IC.down)}<span>Descargar</span></button>${can ? `<button type="button" data-do="more">${ic(IC.more)}<span>Más</span></button>` : ''}</div>
        ${log ? '<button type="button" class="vsh-l" data-do="mine" aria-expanded="false">Mis enlaces</button><div class="vsh-ml" hidden></div>' : ''}
        <small class="vsh-t">Cualquiera con el enlace puede ver la imagen y tu idea, nunca tu cuenta. Se borra solo a los 180 días.</small>
      </div></div></div>`;
  }
  const msg = (t, bad) => { const m = ov && $('.vsh-msg', ov); if (!m) return; m.textContent = t || ''; m.classList.toggle('bad', !!bad); };
  let turn = 0; async function paint() { // vista previa
    const me = ++turn, p = ov && $('.vsh-p', ov); if (!p) return; p.dataset.fm = ui.fm; const c = await compose(ui.fm, Math.min(2, Math.max(1, devicePixelRatio || 1)) * .7); if (me !== turn || !ov) return; p.setAttribute('aria-busy', 'false');
    const b = $('.vsh-c', p); if (!c) { b.textContent = tr('Espera a que cargue el gráfico y vuelve a intentarlo.'); return; } c.setAttribute('role', 'img'); c.setAttribute('aria-label', `${info.pair} ${info.tf}`); b.replaceChildren(c);
  }
  function listHtml(L) { return L.length ? L.map(x => `<div class="vsh-li" data-id="${esc(x.id)}"><a href="/s/${esc(x.id)}" target="_blank" rel="noopener"><b translate="no">${esc(x.pair)} · ${esc(x.tf)}</b><small translate="no">${esc(x.note || '')}</small></a><time>${new Date(x.at).toLocaleDateString(en() ? 'en-US' : 'es-MX', {day: 'numeric', month: 'short'})}</time><button type="button" data-del aria-label="Borrar enlace" title="Borrar enlace">${ic('<path d="M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7"/>')}</button></div>`).join('') : '<p class="vsh-e">Aún no has creado enlaces.</p>'; }
  async function act(k, b) {
    if (k === 'mine') { const m = $('.vsh-ml', ov), on = m.hidden; m.hidden = !on; b.setAttribute('aria-expanded', String(on)); if (on) { m.innerHTML = '<p class="vsh-e">Cargando…</p>'; try { mine = mine || (await api('GET')).list; if (ov) m.innerHTML = listHtml(mine); } catch (e) { if (ov) m.innerHTML = `<p class="vsh-e">${esc(e.message)}</p>`; } m.scrollIntoView({block: 'nearest', behavior: 'smooth'}); } return; }
    if (busy) return; if (k === 'link' && !H().logged()) { close(); H().signIn(); return; }
    const sp = $('span', b), old = sp.textContent, social = k === 'x' || k === 'wa' || k === 'tg', ready = link && link.s === sig(); let w = null; if (social && !ready) try { w = window.open('about:blank', '_blank'); } catch (e) {} // se abre con el toque; si no, el navegador la bloquea
    busy = true; b.classList.add('wait'); msg('');
    try {
      if (k === 'link') { let cp = true; const q = getLink(); if (!ready && navigator.clipboard && window.ClipboardItem && /Safari/.test(navigator.userAgent) && !/Chrome|CriOS|FxiOS/.test(navigator.userAgent)) { const w = navigator.clipboard.write([new ClipboardItem({'text/plain': q.then(t => new Blob([t], {type: 'text/plain'}))})]).then(() => 0, () => 1), u = await q; if (await w) { cp = false; msg(u); } } else { const u = await q; try { await navigator.clipboard.writeText(u); } catch (e) { cp = false; msg(u); } } done(b, cp ? 'Enlace copiado' : 'Enlace listo', old); }
      else if (social) { const u = await getLink(), t = textOf(), go = k === 'x' ? `https://x.com/intent/post?text=${encodeURIComponent(t)}&url=${encodeURIComponent(u)}` : k === 'wa' ? `https://wa.me/?text=${encodeURIComponent(t + '\n' + u)}` : `https://t.me/share/url?url=${encodeURIComponent(u)}&text=${encodeURIComponent(t)}`; if (w && !w.closed) { w.opener = null; w.location.replace(go); } else if (!window.open(go, '_blank', 'noopener') && !ready) msg('Toca otra vez para abrirlo.'); }
      else { const big = compose(ui.fm, 2).then(c => c ? blob(c, 'image/png') : Promise.reject(new Error('No se pudo preparar la imagen')));
        if (k === 'copy') { await navigator.clipboard.write([new ClipboardItem({'image/png': big})]); done(b, 'Copiada', old); }
        else if (k === 'down') { const u = URL.createObjectURL(await big), a = document.createElement('a'); a.href = u; a.download = name(); document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 20000); done(b, 'Descargada', old); }
        else if (k === 'more') await navigator.share({files: [new File([await big], name(), {type: 'image/png'})], text: textOf()}); }
    } catch (e) { if (w && !w.closed) w.close(); if (!/AbortError/.test(e && e.name)) { msg(e && /clipboard|NotAllowed/i.test(e.name + e.message) ? 'Tu navegador no dejó copiar. Usa Descargar.' : e.message || 'No se pudo compartir', true); } }
    finally { busy = false; b.classList.remove('wait'); }
  }
  const done = (b, t, old) => { const s = $('span', b); s.textContent = t; b.classList.add('ok'); clearTimeout(b._t); b._t = setTimeout(() => { s.textContent = old; b.classList.remove('ok'); }, 1800); };
  const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'Tab' && ov) { const f = [...ov.querySelectorAll('button,input,a[href]')].filter(x => x.getClientRects().length), i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
  function close() { if (!ov) return; const o = ov; ov = null; turn++; shots = {}; document.removeEventListener('keydown', key, true); o.classList.add('cfg-closing'); setTimeout(() => o.remove(), 170); if (last && last.isConnected && last.focus) try { last.focus({preventScroll: true}); } catch (e) {} }
  async function open() {
    if (ov || !H()) return; info = H().info(); if (!info) { H().toast('Espera a que cargue el gráfico'); return; }
    at = info.replay ? info.t : Date.now(); shots = {}; link = null; ui.mine = false; last = document.activeElement; ov = document.createElement('div'); ov.className = 'cfg-overlay vsh-ov'; ov.innerHTML = view(); document.body.appendChild(ov); document.addEventListener('keydown', key, true); $('.cfg-x', ov).focus({preventScroll: true});
    let tm = 0; ov.addEventListener('input', e => { if (e.target.id === 'vshNote') { note = e.target.value.slice(0, MAXN); clearTimeout(tm); tm = setTimeout(paint, 220); } });
    ov.addEventListener('click', async e => {
      const t = e.target; if (t === ov || t.closest('.cfg-x')) return close(); const fr = t.closest('[data-fr]'), fm = t.closest('button[data-fm]'), d = t.closest('[data-do]'), del = t.closest('[data-del]');
      if (fr || fm) { if (fr) ui.fr = fr.dataset.fr; else ui.fm = fm.dataset.fm; try { localStorage.setItem(LS, JSON.stringify({fr: ui.fr, fm: ui.fm})); } catch (x) {} for (const b of (fr || fm).parentNode.children) b.setAttribute('aria-pressed', String(b === (fr || fm))); paint(); }
      else if (t.closest('[data-mine]')) { ui.mine = !ui.mine; const b = t.closest('[data-mine]'); b.classList.toggle('on', ui.mine); b.setAttribute('aria-checked', String(ui.mine)); paint(); }
      else if (del) { const r = del.closest('[data-id]'); del.disabled = true; try { await api('DELETE', {id: r.dataset.id}); if (link && link.id === r.dataset.id) link = null; mine = (mine || []).filter(x => x.id !== r.dataset.id); if (ov) $('.vsh-ml', ov).innerHTML = listHtml(mine); } catch (x) { del.disabled = false; msg(x.message, true); } }
      else if (d) act(d.dataset.do, d);
    });
    await fonts(); if (ov) paint();
  }
  document.addEventListener('click', e => { if (e.target.closest && e.target.closest('#shareBtn')) open(); });

  /* ───────── Llegar desde un enlace: ?ver=BTCUSDT&tf=4h ───────── */
  (function () {
    let q; try { q = new URLSearchParams(location.search); } catch (e) { return; } const s = q.get('ver') || '', tf = q.get('tf') || ''; if (!s) return; q.delete('ver'); q.delete('tf'); try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) {}
    if (!/^\^?[A-Za-z0-9][A-Za-z0-9_.:=&-]{0,39}(@[a-z]{2,12})?$/.test(s)) return; let n = 0;
    const w = setInterval(() => { const ok = H() && H().info(); if (!ok && n++ < 40) return; clearInterval(w); if (H()) setTimeout(() => H().go(s, tf), 900); }, 300); // primero abre tu VORTEX de siempre y luego el gráfico del enlace
  })();
  window.CCTShare = {open, close, compose: async (fm, k) => { info = H().info(); at = Date.now(); shots = {}; await fonts(); return compose(fm, k); }, forget: () => api('DELETE', {all: true})};
})();
