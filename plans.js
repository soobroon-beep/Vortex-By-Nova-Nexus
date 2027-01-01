/* VORTEX · Planes: Gratis, Plus (pago mensual) e Infinity (pago mensual o cuenta BingX con el código de referido).
   · Pagos: servidor «vortex-pay» (worker/pay.mjs) con Stripe. Cobro mensual en pesos con tarjeta; se cancela cuando quieras.
     Tu plan pagado lo dice el servidor (se le pregunta con tu sesión de Google), no lo guardado en el dispositivo.
   · Infinity gratis: el servidor VORTEX pregunta a la API de afiliado de BingX si tu UID entró con el código.
   · Lo bloqueado se ve normal y brilla al acercar el mouse (pro-glow.js); al tocarlo se abren los planes. */
(function (root) {
  'use strict';
  const BX = 'https://bingxdao.com/invite/YCXE5W/', BX_CODE = 'YCXE5W', LS = 'cct_plan_v1', SRV = 'https://vortex-push.soobroon.workers.dev';
  const PAY = 'https://vortex-pay.soobroon.workers.dev', PAY_LS = 'cct_pay_v1'; // servidor de pagos (Stripe)
  let PRICE = {plus: 99, infinity: 249}; // pesos al mes (los confirma el servidor)
  /* Precio en la moneda de tu país: lo decide el servidor de pagos por tu país (USD, EUR, COP…) y es lo que se cobra; en México, pesos */
  const LOC_LS = 'cct_price_loc'; let LOC = (() => { try { const o = JSON.parse(localStorage.getItem(LOC_LS) || 'null'); return o && o.currency && o.plus > 0 ? o : null; } catch { return null; } })();
  const curP = () => LOC && LOC.plus > 0 ? LOC : {currency: 'mxn', plus: PRICE.plus, infinity: PRICE.infinity};
  const fmtAmt = (n, c) => { c = String(c || 'mxn').toUpperCase(); const dec = Number(n) % 1 ? 2 : 0; try { return new Intl.NumberFormat('es-MX', {style: 'currency', currency: c, currencyDisplay: 'narrowSymbol', minimumFractionDigits: dec, maximumFractionDigits: dec}).format(n); } catch { return '$' + Number(n).toLocaleString('es-MX'); } };
  const money = k => { const c = curP(); return fmtAmt(c[k], c.currency) + ' ' + c.currency.toUpperCase(); };
  /* Plan anual: se paga una vez al año y cuesta 9 meses (3 meses gratis). El precio exacto lo da el servidor de pagos. */
  let period = 'month';
  const yearAmt = k => { const c = curP(); return c.year && c.year[k] > 0 ? c.year[k] : Math.round(c[k] * 9 * 100) / 100; };
  const moneyY = k => fmtAmt(yearAmt(k), curP().currency) + ' ' + curP().currency.toUpperCase();
  const perMonthY = k => fmtAmt(Math.round(yearAmt(k) / 12 * 100) / 100, curP().currency);
  function setLoc(l) { if (!l || !l.currency || !(l.plus > 0)) return; const ch = !LOC || LOC.currency !== l.currency || LOC.plus !== l.plus || LOC.infinity !== l.infinity || JSON.stringify(LOC.year || 0) !== JSON.stringify(l.year || 0); LOC = {currency: l.currency, plus: +l.plus, infinity: +l.infinity, year: l.year && l.year.plus > 0 ? {plus: +l.year.plus, infinity: +l.year.infinity} : null, at: Date.now()}; try { localStorage.setItem(LOC_LS, JSON.stringify(LOC)); } catch {} if (ch && ov && !ov.hidden) render(); }
  async function loadLoc() { if (LOC && LOC.year && LOC.year.plus < LOC.plus * 9.5 /* precio guardado de antes (10 meses): se vuelve a pedir */ && Date.now() - (LOC.at || 0) < 12 * 3600e3) return; try { const r = await fetch(PAY + '/'); const j = await r.json(); setLoc(j.local); } catch {} }
  /* El creador se reconoce SOLO por lo que dice el servidor (plans/{uid}.by = 'creador', que la app no puede escribir).
     Antes la página traía la huella del correo del creador: con ella alguien podía comprobar si un correo era el suyo. */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const load = () => { try { return Object.assign({tier: 'free'}, JSON.parse(localStorage.getItem(LS) || '{}')); } catch { return {tier: 'free'}; } };
  const save = s => { try { localStorage.setItem(LS, JSON.stringify(s)); } catch {} };
  let st = load(), owner = false, ownerUid = '', user = null, ov = null, payBusy = false;
  const isOwn = () => !!(owner && user && ownerUid === user.uid); // el creador, comprobado para ESTA cuenta (al cambiar de cuenta no se hereda)
  let pay = (() => { try { return JSON.parse(localStorage.getItem(PAY_LS) || 'null'); } catch { return null; } })(); // último estado del plan pagado (lo confirma el servidor)
  if (pay && pay.prices) PRICE = Object.assign(PRICE, pay.prices); // owner: solo después de comprobar tu sesión con Google (antes se tomaba lo guardado en el dispositivo y otra cuenta podía ver lo de desarrollador un momento)
  const PV_LS = 'cct_plan_view'; // vista previa TEMPORAL: ver la app como Gratis, Plus o Infinity (solo en este dispositivo)
  let pv = (() => { try { const v = localStorage.getItem(PV_LS) || ''; return ['free', 'plus', 'infinity'].includes(v) ? v : ''; } catch { return ''; } })();

  const eco = () => !!(root.CCTEco && root.CCTEco.on); // Ecos (Plus) sigue en prueba: mientras no exista en la oficial, sus tarjetas tampoco la anuncian ahí
  const TIERS = {
    free: {n: 'Gratis', c: 'free', sub: 'Para todos · con o sin cuenta', ic: '<path d="M12 3.5 14.6 9l6 .7-4.5 4.1 1.2 5.9L12 16.8 6.7 19.7l1.2-5.9L3.4 9.7l6-.7z"/>',
      f: ['Gráfico completo con todas las herramientas de dibujo', 'Hasta 5 indicadores a la vez en el gráfico', 'Indicadores gratuitos y Nova LITE · Smart Money Concepts', 'Pega tus indicadores de Pine Script', 'Repetición del mercado y calculadora de riesgo', 'Gravedad Cero: simulador de trading con precio real y dinero simulado', 'Mi seguimiento, noticias, calendario y panel macro', 'Alertas de precio y de indicador', 'Hasta 3 alertas activas a la vez', 'Un solo gráfico en pantalla', 'Comunidad de Discord Nova Nexus (señales del Screener en #vortex)', 'Con tu cuenta de Google: todo guardado en todos tus dispositivos']},
    plus: {n: 'Plus', c: 'plus', get sub() { return eco() ? 'Screener, liquidaciones y Ecos' : 'Screener, liquidaciones y más gráficos'; }, ic: '<path d="M13 2.5 4.5 13.5H11l-1 8 8.5-11H12z"/>',
      get f() { return ['Todo lo de Gratis', 'Hasta 10 indicadores a la vez en el gráfico', 'Hasta 10 alertas activas a la vez', 'Screener de señales (1h y 4h)', 'Mapa de calor de liquidaciones', ...(eco() ? ['Ecos: encuentra en la historia del activo la misma forma del precio y mira qué pasó después'] : []), 'VPVR, Figuras dinámicas (triángulos, banderas, cuñas, canales), patrones y Fibonacci automático', 'Varios gráficos a la vez en una pantalla', 'Tus avisos en tu propio canal de Discord']; }},
    infinity: {n: 'Infinity', c: 'inf', sub: 'Todo VORTEX desbloqueado', ic: '<path d="M6.5 8.5c-2 0-3.5 1.6-3.5 3.5s1.5 3.5 3.5 3.5c3.5 0 7.5-7 11-7 2 0 3.5 1.6 3.5 3.5s-1.5 3.5-3.5 3.5c-3.5 0-7.5-7-11-7z"/>',
      f: ['Todo lo de Plus', 'Indicadores y alertas sin límite de plan', 'IA: análisis del gráfico, briefing del día y laboratorio de indicadores (hasta 40 consultas al día)', 'Todos los indicadores Nova Nexus (Señales, Cloud, Screener…)', 'Nexus Pixel, tu asistente dentro del gráfico', 'Nexus Lens: tu cuenta del exchange analizada', 'Nova Bot Lab: crea y prueba tus propios bots', 'Todas las herramientas nuevas']}
  };
  // qué plan necesita cada herramienta
  const api = {}, RANK = {free: 0, plus: 1, infinity: 2};
  const FEATURES = {chart: 'free', drawings: 'free', freeInd: 'free', replay: 'free', risk: 'free', trade: 'free', watch: 'free', news: 'free', alerts: 'free', layouts: 'plus', novaLite: 'free', aiChart: 'infinity', aiBrief: 'infinity', aiLab: 'infinity', screener: 'plus', discord: 'plus', novaNexus: 'infinity', proInd: 'plus', liq: 'plus', eco: 'plus', pixel: 'infinity', lens: 'infinity', botlab: 'infinity'};
  const can = f => RANK[current()] >= RANK[FEATURES[f] || 'free'];
  const lastUid = () => { try { return localStorage.getItem('cct_last_uid') || ''; } catch { return ''; } };
  const paidTier = () => (user && pay && pay.uid === user.uid && TIERS[pay.tier] && pay.end > Date.now() - 864e5 ? pay.tier : 'free'); // plan pagado vigente (1 día de gracia por el horario del cobro)
  const real = () => { if (!user) return 'free'; if (isOwn()) return 'infinity'; const tt = st.trialEnd && st.trialEnd <= Date.now() && TIERS[st.base] ? st.base : st.tier /* la prueba termina a su hora aunque la app siga abierta o sin conexión */, ref = TIERS[tt] && st.uid === user.uid ? tt : 'free', pd = paidTier(); return RANK[pd] > RANK[ref] ? pd : ref; }; // sin sesión iniciada: siempre Gratis (sin desarrollador ni planes guardados en el dispositivo) // sin sesión: Gratis (mientras carga la sesión se usa el último plan de esa cuenta)
  const pvOn = () => (isOwn() ? pv : ''); // la vista previa solo existe para el desarrollador (antes cualquiera podía activarla desde el navegador y ver Infinity)
  const current = () => pvOn() || real();
  const svg = (p, s = 18) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  const CHK = '<path d="m5 12.5 4.5 4.5L19 7.5"/>';

  /* Qué botón necesita qué función: [lo que se bloquea al tocar, función, lo que brilla (si es otro)].
     Bloqueado = clase gx-lock: se ve normal, brilla al acercar el mouse (pro-glow.js) y al tocarlo se abren los planes. */
  const GATE = [['#liqBtn', 'liq'], ['#ecoBtn', 'eco'], ['button[data-side="screenerView"], .bottom-nav [data-view="screenerView"], #tabDock [data-v="screenerView"], #scrOpen', 'screener'], ['#alDiscord', 'discord'],
    ['button[data-side="lensView"], .bottom-nav [data-view="lensView"], #tabDock [data-v="lensView"]', 'lens'], ['#rrBotLab, button[data-side="botLabView"], .bottom-nav [data-view="botLabView"], #tabDock [data-v="botLabView"]', 'botlab'], ['button[data-side="aiView"], .bottom-nav [data-view="aiView"], #tabDock [data-v="aiView"]', 'aiChart'], ['#layoutBtn', 'layouts'], ['[data-scr-ai]', 'aiLab'],
    ['.ib-card[data-pl="plus"] .ib-act', 'proInd', '.ib-card[data-pl="plus"]'],
    ['#railFly [data-rtool="rangevp"], .sheet-item[data-tool="rangevp"]', 'proInd'], // perfil de rango fijo: mismo plan que el VPVR
    ['[data-feat="novaNexus"] .script-btns, .nova-card:has(.prem-tag) .script-btns, .ib-card:has(.prem-tag) .ib-act', 'novaNexus', '[data-feat="novaNexus"], .nova-card:has(.prem-tag), .ib-card:has(.prem-tag)']];
  const below = k => Object.keys(RANK).filter(t => RANK[t] < RANK[k]);
  let lockRaf = 0;
  function markLocks() { // marca lo premium bloqueado (también en lo que se dibuja después: lo vigila un observador)
    lockRaf = 0; if (typeof document === 'undefined' || !document.body) return;
    /* Sin sesión: lo premium NO sale (en PC, celular y tablet solo se ve lo gratis). Con sesión y sin el plan: sale, brilla al acercar el mouse y abre los planes. */
    for (const [sel, f, style] of GATE) { const no = !can(f), hide = no && !user, lock = no && !!user; let els = []; try { els = document.querySelectorAll(style || sel); } catch {}
      els.forEach(el => { if (el.classList.contains('gx-lock') !== lock) el.classList.toggle('gx-lock', lock); if (el.classList.contains('gx-hide') !== hide) el.classList.toggle('gx-hide', hide); if (lock) el.dataset.gxNeed = TIERS[FEATURES[f]].n; else delete el.dataset.gxNeed; }); }
  }
  // Rendimiento: el observador ve TODOS los cambios de la página (la leyenda y el precio cambian en cada cuadro del gráfico).
  // Antes eso volvía a buscar todos los botones premium en cada cuadro (selectores :has() costosos) y trababa el zoom y las animaciones.
  // Ahora solo se revisa cuando se agregan elementos nuevos, agrupado (máx. ~6 veces por segundo); al cambiar de plan se revisa al momento.
  let lockT = 0;
  const queueLocks = recs => {
    if (recs && !recs.some(r => [...r.addedNodes].some(n => n.nodeType === 1 && n.localName !== 'vx-glow' && !(n.closest && n.closest('#legendBox,#chartSymHead,.toast,#toast'))))) return;
    if (lockRaf || lockT) return; lockT = setTimeout(() => { lockT = 0; lockRaf = requestAnimationFrame(markLocks); }, 160);
  };
  if (typeof document !== 'undefined') {
    const css = below('infinity').map(t => `body[data-tier="${t}"] .px-layer`).join(',') + '{display:none!important}.gx-hide,html:not(#vx-x) body .gx-hide,html:not(#vx-x) body .bottom-nav button.gx-hide{display:none!important}';
    const el = document.createElement('style'); el.id = 'plGate'; el.textContent = css; (document.head || document.documentElement).appendChild(el);
    document.addEventListener('click', e => {
      for (const [sel, f] of GATE) {
        let hit = null; try { hit = e.target.closest(sel); } catch {}
        if (!hit || can(f)) continue;
        e.preventDefault(); e.stopImmediatePropagation();
        ask(f); return;
      }
    }, true);
    function ask(f) { // pide lo que falta para usar una función: tu cuenta o su plan
        const need = TIERS[FEATURES[f]];
        if (!user) { toast(`Inicia sesión con Google · se desbloquea con el plan ${need.n}`); if (root.CCT_showWelcome) root.CCT_showWelcome(true); return; } // sin sesión: primero tu cuenta (la ventana de iniciar sesión) (nada premium se abre sin sesión)
        toast(`Se desbloquea con el plan ${need.n}`); open(FEATURES[f]);
    }
    api.ask = ask;
    const watch = () => { try { new MutationObserver(queueLocks).observe(document.body, {childList: true, subtree: true}); } catch {} queueLocks(); };
    if (document.body) watch(); else document.addEventListener('DOMContentLoaded', watch);
  }
  function setPreview(t) {
    if (!isOwn()) return;
    pv = ['free', 'plus', 'infinity'].includes(t) ? t : '';
    try { if (pv) localStorage.setItem(PV_LS, pv); else localStorage.removeItem(PV_LS); } catch {}
    badge(); if (ov && !ov.hidden) render();
    toast(pv ? `Viendo la app como ${TIERS[pv].n}` : 'Volviste a tu plan'); if (pv === 'free') setTimeout(() => giftWhenFree('offer'), 900); // el creador ve el anuncio tal como le sale a la gente
  }
  function applyTier() {
    const b = document.body; if (!b) return; const cur = current();
    b.dataset.tier = cur; const pp = pvOn(); if (pp) b.dataset.pv = pp; else delete b.dataset.pv;
    const liq = document.getElementById('liqBtn'); // se ve igual con o sin el plan; el brillo lo pone pro-glow.js
    if (liq) { const prem = !can('liq'); liq.classList.remove('prem-btn'); const tg = liq.querySelector('.prem-tag'); if (tg) tg.hidden = true; liq.title = prem ? 'Mapa de calor de liquidaciones · plan Plus' : 'Mapa de calor de liquidaciones'; }
    markLocks(); if (root.CCT_planChanged) try { root.CCT_planChanged(cur); } catch {}
    document.querySelectorAll('[data-pv]').forEach(x => { if (x !== b) x.setAttribute('aria-pressed', String((x.dataset.pv || '') === pvOn())); });
    let bn = document.getElementById('pvBanner');
    if (pvOn()) {
      if (!bn) { bn = document.createElement('div'); bn.id = 'pvBanner'; bn.className = 'pv-banner'; bn.setAttribute('role', 'status'); document.body.appendChild(bn); }
      bn.innerHTML = `<span>Vista previa · plan <b>${tx(pvOn())}</b></span><button type="button" data-pv="">Salir</button>`;
    } else if (bn) bn.remove();
  }
  if (typeof document !== 'undefined') document.addEventListener('click', e => { const b = e.target.closest('button[data-pv]'); if (b) setPreview(b.dataset.pv); });

  const DEV_IC = '<path d="m8 8-4 4 4 4M16 8l4 4-4 4M13.5 5l-3 14"/>', tx = k => `<span class="pl-tx ${TIERS[k] ? TIERS[k].c : k}">${esc(TIERS[k] ? TIERS[k].n : k)}</span>`; // nombre del plan con su efecto (Infinity dorado, Plus estrellado)
  function badge() {
    applyTier(); badge.tier = current();
    const t = TIERS[current()];
    const pv = pvOn(), dev = isOwn() && !pv; document.querySelectorAll('[data-plan-badge]').forEach(el => { el.className = 'pl-badge ' + (dev ? 'dev' : t.c); el.innerHTML = dev ? svg(DEV_IC, 13) + 'Desarrollador' : svg(t.ic, 13) + esc(t.n); });
    document.querySelectorAll('[data-plan-tag]').forEach(el => { const k = pvOn() || real(), tt = TIERS[k] || TIERS.free; el.className = 'prof-tag pl-badge ' + (dev ? 'dev' : tt.c); el.innerHTML = dev ? svg(DEV_IC, 13) + 'Desarrollador' : svg(tt.ic, 13) + esc(tt.n); el.title = dev ? 'Acceso total como creador de VORTEX' : 'Tu plan de VORTEX'; }); // perfil (Configuración › Cuenta): tu plan real (Desarrollador si eres el creador)
    document.querySelectorAll('[data-plan-sub]').forEach(el => { el.innerHTML = pv ? 'Vista previa de ' + tx(pv) + ' · Salir en Vista de membresía' : isOwn() ? '<span class="pl-tx dev">Desarrollador</span> · acceso total' : !user ? 'Inicia sesión con Google para ver tu plan' : paidTier() !== 'free' ? 'Plan ' + tx(paidTier()) + (pay.cancel ? ' · termina el ' : ' · se renueva el ') + fdate(pay.end) : trialOn() && real() === 'infinity' && paidTier() === 'free' ? tx('infinity') + ' · 7 días gratis · ' + leftTx().toLowerCase() : real() !== 'free' ? 'Plan ' + tx(real()) + ' verificado' : st.bx ? 'UID de BingX pendiente de verificar' : 'Gratis, Plus o Infinity'; });
  }

  const fdate = t => new Date(t).toLocaleDateString('es-MX', Object.assign({day: 'numeric', month: 'long'}, t - Date.now() > 200 * 864e5 ? {year: 'numeric'} : {}));
  function manage(k) { // ya pagas este plan: fecha, cancelar/reactivar y tarjeta
    const bad = pay.status === 'past_due';
    return `<div class="pl-manage"><p>${svg(CHK, 15)} ${tx(k)} ${pay.period === 'year' ? 'anual' : 'mensual'} activo · ${pay.cancel ? 'termina el ' : 'se renueva el '}<b>${fdate(pay.end)}</b></p>${bad ? '<small class="pl-msg bad">No se pudo cobrar tu tarjeta: actualízala para no perder el plan.</small>' : ''}
      <div class="pl-row"><button type="button" class="pl-btn ghost" data-pl-portal>Tarjeta y facturas</button>${pay.cancel ? `<button type="button" class="pl-btn ghost" data-pl-resume>Reactivar</button>` : `<button type="button" class="pl-btn ghost" data-pl-cancel>Cancelar renovación</button>`}</div>${pay.period !== 'year' && !pay.cancel && !bad && curP().year ? `<button type="button" class="pl-btn ghost" data-pl-toyear="${k}">Cambiar a pago anual · 3 meses gratis</button>` : ''}
      <small class="pl-msg" data-pl-paymsg="${k}">${pay.cancel ? 'No se volverá a cobrar. Lo sigues teniendo hasta esa fecha.' : ''}</small></div>`;
  }
  function payBtn(k) {
    const up = k === 'infinity' && paidTier() === 'plus';
    if (!user) return `<button type="button" class="pl-btn ghost" data-pl-login>Inicia sesión con Google para pagar</button>`;
    return `<button type="button" class="pl-btn ${TIERS[k].c}" data-pl-pay="${k}">${svg('<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h3"/>', 16)} ${up ? 'Mejorar a Infinity' : period === 'year' ? 'Pagar ' + moneyY(k) + ' al año' : 'Pagar ' + money(k) + ' al mes'}</button>
      <small class="pl-note">${up ? 'Se cambia tu suscripción y se descuenta lo que ya pagaste y no has usado.' : period === 'year' ? 'Un solo pago al año · se renueva cada año · cancela la renovación cuando quieras' : 'Tarjeta de crédito o débito · pago seguro con Stripe · cancela cuando quieras'}</small><small class="pl-note">Al pagar autorizas que se cobre ${(up ? pay.period : period) === 'year' ? 'cada año' : 'cada mes'} hasta que canceles. Sin reembolsos. Aceptas los <button type="button" data-legal="pagos">términos de pago</button>.</small><small class="pl-msg" data-pl-paymsg="${k}"></small>`;
  }
  function col(k) {
    const t = TIERS[k], cur = current() === k, pd = paidTier(), rl = trialOn() && TIERS[st.base] && paidTier() !== 'infinity' ? (RANK[pd] > RANK[st.base] ? pd : st.base) : real(); // durante la prueba se sigue viendo cómo quedarse (pagar o BingX)
    let act = '';
    if (k === 'free') act = `<div class="pl-act"><button type="button" class="pl-btn ghost" disabled>${cur ? 'Tu plan actual' : 'Incluido'}</button></div>`;
    const on = name => `<div class="pl-act"><button type="button" class="pl-btn ghost" disabled>${svg(CHK, 15)} ${name}</button></div>`;
    if (k === 'plus') act = pd === 'plus' ? manage('plus') : RANK[rl] >= RANK.infinity ? on('Incluido en tu plan ' + tx('infinity')) : rl === 'plus' ? on(tx('plus') + ' activo') : `<div class="pl-act">${payBtn('plus')}</div>`;
    if (k === 'infinity') {
      if (pd === 'infinity') act = manage('infinity');
      else if (trialDemo()) act = trialBox() + on(tx('infinity') + ' activo');
      else if (rl === 'infinity') act = on(tx('infinity') + ' activo');
      else act = `${trialBox()}<div class="pl-act">${payBtn('infinity')}</div><div class="pl-or pl-free"><span class="pl-free-b">${svg('<path d="M20 12v8.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V12M2.5 7.5h19v4.5h-19zM12 21.5V7.5M12 7.5H7.8a2.3 2.3 0 1 1 0-4.6C11 2.9 12 7.5 12 7.5zM12 7.5h4.2a2.3 2.3 0 1 0 0-4.6C13 2.9 12 7.5 12 7.5z"/>', 17)}<span><b>O GRATIS</b><small>sin pagar nada, con mi código de BingX</small></span><i class="pl-spark" aria-hidden="true"></i></span></div>
        <ol class="pl-steps"><li><b>Crea tu cuenta en BingX con mi código</b><small>Código de referido <button type="button" class="pl-code" data-pl-copy title="Copiar código">${BX_CODE} ${svg('<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>', 13)}</button></small><a class="pl-btn ghost" href="${BX}" target="_blank" rel="noopener noreferrer">${svg(TIERS.infinity.ic, 16)} Abrir cuenta en BingX</a></li>
        <li><b>Ten al menos $100 USD en tu cuenta de BingX</b><small>Ese dinero es tuyo, para que hagas trading. Solo lo pedimos para evitar que se creen cuentas vacías una y otra vez. Cada mes se revisa que tu cuenta siga activa (al menos una operación en los últimos 7 días).</small></li>
        <li><b>Escribe tu UID de BingX</b><small>Lo ves en tu perfil de BingX. Con él comprobamos que entraste con el código y el saldo mínimo. Si aún no llegas a $100, tienes 7 días del plan Plus mientras recargas.</small>${!user ? `<button type="button" class="pl-btn ghost" data-pl-login>Inicia sesión con Google primero</button>` : `<div class="pl-uid"><input inputmode="numeric" autocomplete="off" maxlength="14" placeholder="Ej. 123456789" value="${esc(st.bx || '')}" data-pl-uid aria-label="UID de BingX"><button type="button" class="pl-btn ghost" data-pl-uidok>Verificar</button></div>`}<small class="pl-msg" data-pl-uidmsg>${st.bxNeed ? needMsg(st.bxBal, st.trialEnd) : st.bx ? 'UID guardado: pendiente de verificar.' : ''}</small></li></ol>`;
    }
    const price = k === 'free' ? '<div class="pl-price"><b>$0</b><span>para siempre</span></div>' : period === 'year'
      ? `<div class="pl-price"><b>${fmtAmt(yearAmt(k), curP().currency)}</b><span>${curP().currency.toUpperCase()} / año · equivale a ${perMonthY(k)} al mes${k === 'infinity' ? ' · <em class="pl-free-i">o GRATIS con BingX</em>' : ''}</span><em class="pl-save">3 meses gratis</em></div>`
      : `<div class="pl-price"><b>${fmtAmt(curP()[k], curP().currency)}</b><span>${curP().currency.toUpperCase()} / mes${k === 'infinity' ? ' · <em class="pl-free-i">o GRATIS con BingX</em>' : ''}</span></div>`;
    return `<section class="pl-col ${t.c}${cur ? ' cur' : ''}"><canvas class="pl-bg" data-fx="${k}" aria-hidden="true"></canvas><header><span class="pl-ic">${svg(t.ic, 22)}</span><div><b>${k === 'free' ? t.n : tx(k)}</b><small>${t.sub}</small></div>${cur ? '<em class="pl-now">Tu plan</em>' : ''}</header>
      ${price}<ul class="pl-f">${t.f.map(x => `<li>${svg(CHK, 14)}${esc(x)}</li>`).join('')}</ul>${act}</section>`;
  }

  /* Prueba de Infinity: 7 días gratis. A quién se le ofrece lo decide SOLO el servidor (worker/trial.mjs); aquí se pregunta una vez al día y se enseña:
     un anuncio la primera vez y la caja en la tarjeta de Infinity mientras siga disponible. A quien no le toca no se le promete nada. */
  const trialOn = () => !!(user && st.trialEnd > Date.now() && st.trialTier === 'infinity');
  const trialDemo = () => pvOn() === 'free'; // «Vista de membresía» del creador: ver cómo le sale a una cuenta con oferta (no activa nada)
  const trialOk = () => trialDemo() || !!(user && !isOwn() && st.offer && st.offerUid === user.uid && !trialOn() && real() === 'free');
  const daysLeft = () => Math.max(1, Math.ceil((st.trialEnd - Date.now()) / 864e5)), leftTx = () => daysLeft() === 1 ? 'Te queda 1 día' : `Te quedan ${daysLeft()} días`;
  const GIFT = '<path d="M20 12v8.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V12M2.5 7.5h19v4.5h-19zM12 21.5V7.5M12 7.5H7.8a2.3 2.3 0 1 1 0-4.6C11 2.9 12 7.5 12 7.5zM12 7.5h4.2a2.3 2.3 0 1 0 0-4.6C13 2.9 12 7.5 12 7.5z"/>';
  function trialBox() {
    if (trialOn()) return `<div class="pl-trial on">${svg(TIERS.infinity.ic, 18)}<span><b>Tus 7 días de Infinity están activos</b><small>${leftTx()} · terminan el ${fdate(st.trialEnd)}. No se te cobra nada.</small></span></div>`;
    return trialOk() ? `<button type="button" class="pl-trial" data-pl-trial>${svg(GIFT, 18)}<span><b>Activar mis 7 días gratis</b><small>Sin tarjeta · al terminar vuelves a Gratis</small></span></button><small class="pl-msg" data-pl-trialmsg></small>` : '';
  }
  const devId = () => { try { return root.CCTUsage && root.CCTUsage.devId ? root.CCTUsage.devId() : localStorage.getItem('vx_dev_id') || ''; } catch { return ''; } };
  const trialCall = async op => { const r = await fetch(SRV + '/plan/trial', {signal: window.CCT_timed && window.CCT_timed(25000), method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({idToken: await idToken(), dev: devId(), op})}); return r.json().catch(() => ({})); };
  async function trialCheck() { // una vez al día por cuenta: también le dice al servidor que hoy usaste VORTEX
    if (!user || isOwn() || ownerUid !== user.uid || paidTier() !== 'free') return; const day = new Date().toLocaleDateString('en-CA'), u = user.uid;
    if (st.offerUid !== u || st.offerDay !== day) { try { const j = await trialCall('check'); if (!j.ok || !user || user.uid !== u) return; st.offer = j.offer || ''; st.offerUid = u; st.offerDay = day; save(st); if (ov && !ov.hidden) render(); } catch { return; } }
    if (trialOk() && st.offerSeen !== u) setTimeout(() => giftWhenFree('offer'), 5000);
  }
  async function startTrial(btn, msg) {
    if (trialDemo()) { toast('Vista previa: así lo ve una cuenta con la oferta. Aquí no se activa.'); return; }
    if (!user || startTrial.busy) return; startTrial.busy = true; const b = btn && btn.querySelector('b') || btn, lbl = b && b.textContent; if (btn) { btn.disabled = true; b.textContent = 'Activando…'; }
    try {
      const j = await trialCall('start');
      if (j.ok) { st.trialEnd = +j.trialEnd; st.trialTier = 'infinity'; st.trialKind = 'infinity7'; st.base = 'free'; st.offer = ''; grant(j.tier || 'infinity', {}); trialTick(); toast(`Infinity activado hasta el ${fdate(st.trialEnd)}`); return true; }
      if (msg) { msg.textContent = j.error || 'No se pudo activar ahora. Inténtalo en un momento.'; msg.classList.add('bad'); } if (j.used) { st.offer = ''; save(st); }
    } catch { if (msg) { msg.textContent = 'Sin conexión con el servidor. Inténtalo en un momento.'; msg.classList.add('bad'); } }
    finally { startTrial.busy = false; if (btn && btn.isConnected) { btn.disabled = false; b.textContent = lbl; } }
    return false;
  }
  /* Anuncio: ventana con la galaxia de Infinity. Sale cuando no hay otra ventana abierta; una vez por aviso */
  let gift = null, giftRaf = 0;
  function giftWhenFree(kind, n = 0) {
    if (n > 40 || (kind === 'offer' && !trialOk()) || (kind === 'last' && !trialOn()) || (kind === 'end' && st.gift_end === st.trialEnd)) return; const busy = gift || document.hidden || (ov && !ov.hidden) || document.querySelector('#vxSplash,.vw-ov,.cfg-overlay,.sheet.open,.sym-backdrop.open,.vxa-back,.vt-ov,.vx-tour,[role=dialog][aria-modal=true]:not([hidden]):not(.pl-ov):not(.sheet):not(.sym-modal)');
    if (busy) { setTimeout(() => giftWhenFree(kind, n + 1), 4000); return; } showGift(kind);
  }
  function showGift(kind) {
    if (gift) return; const K = {
      offer: {h: '7 días de Infinity gratis', p: {suerte: 'Tu cuenta salió en la sorpresa de bienvenida.', uso: 'Por usar VORTEX estos días.', inicio: 'Por estar en VORTEX desde el principio.'}[st.offer] || 'Por usar VORTEX estos días.', l: ['Todos los indicadores Nova Nexus', 'IA en tu gráfico y Nexus Pixel', eco() ? 'Screener, liquidaciones, Ecos y tus propios bots' : 'Screener, liquidaciones y tus propios bots'], a: 'Activar mis 7 días', b: 'Ahora no', n: 'Sin tarjeta y sin cobros. Al terminar vuelves a Gratis y conservas lo tuyo.'},
      last: {h: (new Date(st.trialEnd).toDateString() === new Date().toDateString() ? 'Hoy' : 'Mañana') + ' terminan tus 7 días', p: `Tu Infinity de prueba llega hasta el ${fdate(st.trialEnd)}.`, l: ['Puedes seguir con Plus o Infinity', 'Infinity también es gratis con mi código de BingX', 'Si no haces nada, vuelves a Gratis y no se te cobra'], a: 'Ver planes', b: 'Cerrar', n: ''},
      end: {h: 'Terminaron tus 7 días', p: 'Ya estás de vuelta en el plan Gratis. No se te cobró nada.', l: ['Se apagó lo de Plus e Infinity; se queda todo lo gratis', 'Tus dibujos, indicadores y bots siguen guardados', 'Infinity también es gratis con mi código de BingX'], a: 'Ver planes', b: 'Seguir en Gratis', n: ''}}[kind];
    const own = kind === 'offer' && !trialDemo(); if (own) st.offerSeen = user.uid; if (kind !== 'offer') st['gift_' + kind] = st.trialEnd; save(st);
    const last = document.activeElement; gift = document.createElement('div'); gift.className = 'pl-gift-ov'; gift.dataset.vxmNo = '1'; gift.setAttribute('role', 'dialog'); gift.setAttribute('aria-modal', 'true'); gift.setAttribute('aria-labelledby', 'plGiftT');
    gift.innerHTML = `<div class="pl-gift"><canvas class="pl-bg" aria-hidden="true"></canvas><button type="button" class="pl-gift-x" data-g="no" aria-label="Cerrar">${svg('<path d="M6 6l12 12M18 6 6 18"/>', 16)}</button><div class="pl-gift-in"><span class="pl-gift-ic">${svg(TIERS.infinity.ic, 46)}</span><h2 id="plGiftT">${K.h}</h2><p>${K.p}</p><ul>${K.l.map(x => `<li>${svg(CHK, 16)}<span>${x}</span></li>`).join('')}</ul><button type="button" class="pl-btn inf" data-g="yes">${K.a}</button><button type="button" class="pl-gift-no" data-g="no">${K.b}</button><small class="pl-msg" role="status"></small>${K.n ? `<small class="pl-gift-n">${K.n}</small>` : ''}</div></div>`;
    document.body.appendChild(gift); const el = gift, s_ = {cv: gift.querySelector('canvas'), k: 'infinity', ps: null, w: 0, h: 0}; let t0 = performance.now();
    const loop = now => { if (!gift) return; const dt = Math.min(50, now - t0) / 1000; t0 = now; draw(s_, dt, now / 1000); if (!RM()) giftRaf = requestAnimationFrame(loop); }; giftRaf = requestAnimationFrame(loop);
    const shut = () => { if (!gift) return; gift = null; cancelAnimationFrame(giftRaf); el.classList.remove('open'); document.removeEventListener('keydown', key, true); setTimeout(() => el.remove(), 260); if (last && last.focus) try { last.focus({preventScroll: true}); } catch {} };
    const key = e => { if (e.key === 'Escape') { e.stopPropagation(); shut(); } else if (e.key === 'Tab') { const f = [...el.querySelectorAll('button')], i = f.indexOf(document.activeElement); e.preventDefault(); f[(i + (e.shiftKey ? f.length - 1 : 1)) % f.length].focus(); } };
    document.addEventListener('keydown', key, true);
    el.addEventListener('click', async e => { const b = e.target.closest('[data-g]'); if (e.target !== el && !b) return; if (!b || b.dataset.g === 'no') { shut(); return; }
      if (kind !== 'offer') { shut(); open('infinity'); return; } if (await startTrial(b, el.querySelector('.pl-msg')) || trialDemo()) shut(); });
    requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add('open'); el.querySelector('[data-g=yes]').focus({preventScroll: true}); }));
  }
  let trialT = 0;
  function trialTick() { // avisa un día antes y al terminar, y quita Infinity a su hora
    clearTimeout(trialT); if (!user || st.trialKind !== 'infinity7' || !st.trialEnd || st.uid !== user.uid) return; const left = st.trialEnd - Date.now(), still = paidTier() !== 'infinity' && st.base !== 'infinity';
    if (left <= 0) { if (badge.tier && badge.tier !== current()) { badge(); if (ov && !ov.hidden) render(); } fitSoon(50); if (still && st.gift_end !== st.trialEnd && left > -14 * 864e5) giftWhenFree('end'); return; }
    if (left <= 864e5 && still && st.gift_last !== st.trialEnd) giftWhenFree('last'); trialT = setTimeout(trialTick, Math.min(left > 864e5 ? left - 864e5 + 500 : left + 500, 2 ** 31 - 1));
  }
  function render() {
    if (!ov) return;
    { const sw = ov.querySelector('.pl-per'); if (sw) sw.querySelectorAll('[data-pl-per]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.plPer === period))); }
    ov.querySelector('.pl-cols').innerHTML = col('free') + col('plus') + col('infinity');
    fxStart();
  }

  /* ───────── fondos animados: Gratis = constelación tranquila · Plus = brasas que suben · Infinity = galaxia ───────── */
  let fxRaf = 0, fx = [];
  const RM = () => root.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function fxStart() {
    cancelAnimationFrame(fxRaf); fx = [];
    ov.querySelectorAll('canvas.pl-bg').forEach(cv => fx.push({cv, k: cv.dataset.fx, ps: null, w: 0, h: 0}));
    let t0 = performance.now(); const still = RM();
    const loop = now => { const dt = Math.min(50, now - t0) / 1000; t0 = now; for (const s_ of fx) draw(s_, dt, now / 1000); if (!still && ov && !ov.hidden) fxRaf = requestAnimationFrame(loop); };
    fxRaf = requestAnimationFrame(loop);
  }
  function size(s_) {
    const r = s_.cv.parentNode.getBoundingClientRect(), d = Math.min(2, root.devicePixelRatio || 1), w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    if (w === s_.w && h === s_.h) return false; s_.w = w; s_.h = h; s_.cv.width = w * d; s_.cv.height = h * d; s_.cv.getContext('2d').setTransform(d, 0, 0, d, 0, 0); return true;
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  const SPR = {}; // brasa pre-dibujada (más fluido que crear un degradado por partícula)
  function sprite(c) { if (SPR[c]) return SPR[c]; const cv = document.createElement('canvas'); cv.width = cv.height = 32; const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, `rgba(${c},1)`); gr.addColorStop(.35, `rgba(${c},.45)`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); return (SPR[c] = cv); }
  function seed(s_) { s_.bg = null;
    const {w, h, k} = s_, n = k === 'infinity' ? Math.round(w * h / 900) : k === 'plus' ? Math.round(w * h / 4200) : Math.round(w * h / 9000);
    s_.ps = Array.from({length: Math.min(420, n)}, () => k === 'infinity' ? newStar(s_, true) : k === 'plus'
      ? {x: rnd(0, w), y: rnd(0, h), r: rnd(.8, 2.4), v: rnd(10, 32), sw: rnd(.5, 1.6), ph: rnd(0, 6.3), c: Math.random() < .5 ? '255,92,92' : '255,160,80'}
      : {x: rnd(0, w), y: rnd(0, h), vx: rnd(-6, 6), vy: rnd(-6, 6), r: rnd(.7, 1.6)});
  }
  function newStar(s_, any) { // estrellas que salen del centro hacia afuera (efecto de viaje por el espacio)
    const a = rnd(0, Math.PI * 2), d = any ? rnd(4, Math.hypot(s_.w, s_.h) / 2) : rnd(2, 30);
    return {a, d, v: rnd(8, 26), r: rnd(.4, 1.5), tw: rnd(0, 6.3), c: ['255,255,255', '255,226,150', '200,170,255', '160,200,255'][Math.floor(rnd(0, 4))]};
  }
  function draw(s_, dt, T) {
    const g = s_.cv.getContext('2d'); if (size(s_) || !s_.ps) seed(s_); const {w, h, k, ps} = s_;
    g.clearRect(0, 0, w, h);
    if (k === 'infinity') {
      // nebulosas que giran despacio
      const cx = w / 2, cy = h * .42;
      const neb = [[cx + Math.cos(T * .13) * w * .22, cy + Math.sin(T * .11) * h * .14, w * .62, '180,123,255', .30], [cx + Math.cos(T * .09 + 2) * w * .26, cy + Math.sin(T * .12 + 1) * h * .18, w * .55, '245,196,81', .20], [cx + Math.cos(T * .07 + 4) * w * .2, cy + Math.sin(T * .1 + 3) * h * .2, w * .58, '94,160,255', .24]];
      g.globalCompositeOperation = 'lighter';
      for (const [x, y, r, c, al] of neb) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${c},${al})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
      // fondo de estrellas fijas que titilan
      if (!s_.bg) s_.bg = Array.from({length: Math.round(w * h / 1400)}, () => ({x: rnd(0, w), y: rnd(0, h), r: rnd(.3, 1.1), ph: rnd(0, 6.3), sp: rnd(.6, 2.2)}));
      for (const q of s_.bg) { g.fillStyle = `rgba(255,255,255,${.25 + .5 * (.5 + .5 * Math.sin(T * q.sp + q.ph))})`; g.fillRect(q.x, q.y, q.r, q.r); }
      // núcleo brillante
      { const R = Math.min(w, h) * .32, gr = g.createRadialGradient(cx, cy, 0, cx, cy, R); gr.addColorStop(0, `rgba(255,240,255,${.22 + .05 * Math.sin(T * .8)})`); gr.addColorStop(.25, 'rgba(200,160,255,.12)'); gr.addColorStop(1, 'rgba(160,120,255,0)'); g.fillStyle = gr; g.fillRect(cx - R, cy - R, R * 2, R * 2); }
      // brazo de galaxia: puntitos en espiral
      g.save(); g.translate(cx, cy); g.rotate(T * .05);
      for (let i = 0; i < 260; i++) { const arm = i % 2 ? Math.PI : 0, q = (i >> 1) / 130, j = Math.sin(i * 12.9898) * .35, ang = arm + q * 5.2 + j * .3, rr = q * Math.min(w, h) * .6 + j * 8; g.fillStyle = `rgba(${i % 3 ? '230,210,255' : '255,220,160'},${.45 * (1 - q)})`; g.fillRect(Math.cos(ang) * rr, Math.sin(ang) * rr * .45, 1.4, 1.4); }
      g.restore();
      const maxD = Math.hypot(w, h) / 2 + 20;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i]; const k2 = 1 + p.d / 120; p.d += p.v * k2 * dt; if (p.d > maxD) { ps[i] = newStar(s_, false); continue; }
        const x = cx + Math.cos(p.a) * p.d, y = cy + Math.sin(p.a) * p.d, al = Math.min(1, p.d / 60) * (.6 + .4 * Math.sin(T * 3 + p.tw)), len = Math.min(10, p.v * k2 * .05 * (p.d / 40));
        g.strokeStyle = `rgba(${p.c},${al})`; g.lineWidth = p.r * Math.min(1.8, k2 * .8); g.beginPath(); g.moveTo(x, y); g.lineTo(x - Math.cos(p.a) * len, y - Math.sin(p.a) * len); g.stroke();
      }
      g.globalCompositeOperation = 'source-over';
    } else if (k === 'plus') {
      const gr = g.createLinearGradient(0, h, w, 0), o = (Math.sin(T * .4) + 1) / 2;
      gr.addColorStop(0, `rgba(255,61,90,${.16 + .06 * o})`); gr.addColorStop(.6, 'rgba(255,138,61,.05)'); gr.addColorStop(1, 'rgba(255,138,61,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'lighter';
      for (const p of ps) { p.y -= p.v * dt; p.x += Math.sin(T * p.sw + p.ph) * 8 * dt; if (p.y < -6) { p.y = h + 6; p.x = rnd(0, w); }
        g.globalAlpha = .3 + .5 * Math.min(1, p.y / h); const sp = sprite(p.c), R = p.r * 4; g.drawImage(sp, p.x - R, p.y - R, R * 2, R * 2); }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
    } else {
      for (const p of ps) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.x < 0 || p.x > w) p.vx *= -1; if (p.y < 0 || p.y > h) p.vy *= -1; }
      g.lineWidth = .6;
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const a = ps[i], b = ps[j], d = Math.hypot(a.x - b.x, a.y - b.y); if (d < 70) { g.strokeStyle = `rgba(150,170,200,${.16 * (1 - d / 70)})`; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); } }
      for (const p of ps) { g.fillStyle = 'rgba(190,205,230,.4)'; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); }
    }
  }
  function open(focus) {
    loadLoc(); if (paidTier() !== 'free') period = pay.period || 'month'; // se abre en la forma en que ya pagas
    if (!ov) {
      ov = document.createElement('div'); ov.className = 'pl-ov'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-label', 'Planes de VORTEX');
      ov.innerHTML = `<div class="pl-box"><div class="pl-top"><div><small>VORTEX</small><h2>Elige tu plan</h2><div class="pl-per" role="group" aria-label="Forma de pago"><button type="button" data-pl-per="month" aria-pressed="true">Mensual</button><button type="button" data-pl-per="year" aria-pressed="false">Anual <em>3 meses gratis</em></button></div><p>Gratis para siempre, con o sin cuenta. Plus e Infinity se pagan al mes o al año con tarjeta y cancelas la renovación cuando quieras. <b class="pl-top-free">Infinity también es GRATIS si abres tu cuenta de BingX con mi código.</b> Tu plan es de tu cuenta: se ve igual en tu PC, celular y tablet. Lo que tiene fondo de galaxia se desbloquea con un plan.</p></div><button type="button" class="pl-x" data-pl-close aria-label="Cerrar">✕</button></div><div class="pl-cols"></div></div>`;
      ov.addEventListener('click', e => {
        if (e.target === ov || e.target.closest('[data-pl-close]')) return close();
        if (e.target.closest('[data-pl-login]')) { close(); if (root.CCT_signIn) root.CCT_signIn(); return; }
        { const pp = e.target.closest('[data-pl-per]'); if (pp) { period = pp.dataset.plPer === 'year' ? 'year' : 'month'; render(); return; } }
        if (e.target.closest('[data-pl-trial]')) { startTrial(e.target.closest('[data-pl-trial]'), ov.querySelector('[data-pl-trialmsg]')); return; }
        const pb = e.target.closest('[data-pl-pay]'); if (pb) { checkout(pb.dataset.plPay, pb); return; }
        { const ty = e.target.closest('[data-pl-toyear]'); if (ty) { if (confirm(`Pasas a pagar ${moneyY(ty.dataset.plToyear)} al año. Hoy se cobra ese precio menos lo que ya pagaste y no has usado de este mes. ¿Continuar?`)) { period = 'year'; checkout(ty.dataset.plToyear, ty, true); } return; } }
        if (e.target.closest('[data-pl-cancel]')) { if (confirm(`¿Cancelar la renovación? No se volverá a cobrar y conservas el plan hasta el ${fdate(pay.end)}.`)) payAct('/pay/cancel', 'Renovación cancelada'); return; }
        if (e.target.closest('[data-pl-resume]')) { payAct('/pay/resume', 'Tu plan se renovará normalmente'); return; }
        if (e.target.closest('[data-pl-portal]')) { payAct('/pay/portal'); return; }
        if (e.target.closest('[data-pl-copy]')) { (navigator.clipboard ? navigator.clipboard.writeText(BX_CODE) : Promise.reject()).then(() => toast('Código ' + BX_CODE + ' copiado'), () => toast('Código: ' + BX_CODE)); return; }
        if (e.target.closest('[data-pl-uidok]')) {
          const v = (ov.querySelector('[data-pl-uid]').value || '').replace(/\D/g, ''), m = ov.querySelector('[data-pl-uidmsg]');
          if (!/^\d{6,14}$/.test(v)) { m.textContent = 'El UID son solo números (de 6 a 14 dígitos).'; m.classList.add('bad'); return; }
          st.bx = v; st.bxAt = Date.now(); save(st); verifyBingx(v); return;
        }
      });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && ov && !ov.hidden) close(); });
      document.body.appendChild(ov);
    }
    render(); ov.hidden = false; requestAnimationFrame(() => ov.classList.add('open'));
    ov.querySelectorAll('.pl-col').forEach(c => c.classList.toggle('want', !!focus && c.classList.contains(TIERS[focus] ? TIERS[focus].c : '-')));
  }
  function close() { if (!ov) return; ov.classList.remove('open'); ov.hidden = true; cancelAnimationFrame(fxRaf); }
  const toast = m => { if (root.CCT_toast) root.CCT_toast(m); };

  /* ───────── verificación ───────── */
  const msgEl = k => ov && ov.querySelector(k === 'yt' ? '[data-pl-ytmsg]' : '[data-pl-uidmsg]');
  const say = (k, t, bad) => { const m = msgEl(k); if (m) { m.textContent = t; m.classList.toggle('bad', !!bad); } };
  /* El plan lo verifica y lo guarda el SERVIDOR en plans/{tu uid} (Firestore no deja que la app lo escriba).
     La app solo lo lee de ahí: ya no basta con escribir «infinity» en el navegador para desbloquear, y con ese mismo plan
     Firestore deja leer el código de los indicadores Nova Nexus PRO. */
  const idToken = async () => { try { const P = root.CCTCloudPriv; return P && P.token ? await P.token() : ''; } catch { return ''; } };
  function docTier(d, now = Date.now()) { // mismo cálculo que el servidor (planTier): el referido vale hasta refEnd y la prueba de Plus hasta trialEnd
    if (d.by === 'creador') return 'infinity';
    const has = d.refTier || d.payTier || d.trialTier; if (!has) return TIERS[d.tier] ? d.tier : 'free';
    const ref = TIERS[d.refTier] && (!d.refEnd || +d.refEnd > now) ? d.refTier : 'free', pay = TIERS[d.payTier] && +d.payEnd > now - 864e5 ? d.payTier : 'free', tr = TIERS[d.trialTier] && +d.trialEnd > now ? d.trialTier : 'free';
    return [ref, pay, tr].reduce((a, b) => RANK[b] > RANK[a] ? b : a, 'free');
  }
  /* Al bajar de plan (se acabó la prueba, el pago o BingX) se APAGA todo lo que tu plan ya no incluye. Solo con el plan confirmado por los dos servidores
     (plans/{uid} y pagos): sin conexión o mientras carga no se toca nada, para no desarmar el gráfico de quien sí paga. La vista previa del creador tampoco toca nada. */
  let srvUid = '', fitT = 0;
  function fitSoon(ms) { clearTimeout(fitT); fitT = setTimeout(() => {
    if (!user || isOwn() || ownerUid !== user.uid || srvUid !== user.uid || !(pay && pay.uid === user.uid && pay.at)) return;
    if (paidTier() === 'free' && pay.tier !== 'free' && Date.now() - pay.at > 10 * 60e3) { refreshPay({force: true}).then(r => { if (r) fitSoon(50); }); return; } // venció según lo guardado: primero se pregunta si ya se renovó
    if (root.CCT_planFit) try { root.CCT_planFit(real()); } catch (e) { console.warn('plan', e); }
  }, ms || 1200); }
  async function refreshServer() {
    const fb = root.firebase; if (!user || !fb || !fb.firestore) return;
    try {
      const sn = await fb.firestore().doc('plans/' + user.uid).get(), d = sn.exists ? sn.data() || {} : {}, t = docTier(d);
      st.trialEnd = +d.trialEnd || 0; st.refEnd = +d.refEnd || 0; st.trialTier = d.trialTier || ''; st.trialKind = d.trialKind || ''; st.base = docTier(Object.assign({}, d, {trialEnd: 0})); save(st); trialTick();
      // Infinity por BingX se revisa cada mes: unos días antes de vencer (o si estás en la prueba de Plus esperando recargar) se vuelve a verificar solo
      const now = Date.now(), bx = d.bx || st.bx; if (bx && (now - (st.autoChk || 0)) > 6 * 36e5 && ((d.refTier === 'infinity' && (!d.refEnd || d.refEnd - now < 5 * 864e5)) || (+d.trialEnd > now && d.refTier !== 'infinity'))) { st.autoChk = now; save(st); setTimeout(() => verifyBingx(String(bx), true), 1200); }
      srvUid = user.uid; fitSoon();
      if (st.uid !== user.uid || st.tier !== t || !st.srv) { st = Object.assign(st, {tier: t, uid: user.uid, at: Date.now(), srv: 1}); save(st); badge(); if (ov && !ov.hidden) render(); }
    } catch {} // sin conexión: se queda el último plan leído del servidor para esta cuenta
  }
  function grant(tier, extra) { // el servidor ya lo guardó en tu cuenta: aquí solo se refleja y se vuelve a leer
    if (RANK[tier] < RANK[st.tier || 'free'] && st.uid === (user && user.uid)) tier = st.tier;
    st = Object.assign(st, extra || {}, {tier, uid: user ? user.uid : '', at: Date.now(), srv: 1}); save(st); persist(); badge(); if (ov && !ov.hidden) render();
    refreshServer();
  }
  /* ───────── pagos (servidor vortex-pay + Stripe) ───────── */
  const payMsg = (k, t, bad) => { if (!ov) return; ov.querySelectorAll(k ? `[data-pl-paymsg="${k}"]` : '[data-pl-paymsg]').forEach(m => { m.textContent = t; m.classList.toggle('bad', !!bad); }); };
  function setPay(j) {
    if (!user || !j || typeof j.tier !== 'string') return;
    if (j.prices && j.prices.plus > 0) PRICE = {plus: +j.prices.plus, infinity: +j.prices.infinity};
    if (j.local) setLoc(j.local);
    const before = real();
    pay = {uid: user.uid, tier: TIERS[j.tier] ? j.tier : 'free', status: String(j.status || ''), end: +j.end || 0, cancel: !!j.cancel, period: j.period === 'year' ? 'year' : 'month', plan: j.plan || '', ready: !!j.ready && !j.setup, prices: PRICE, at: Date.now()};
    try { localStorage.setItem(PAY_LS, JSON.stringify(pay)); } catch {}
    badge(); if (ov && !ov.hidden) render(); fitSoon();
    return before !== real();
  }
  async function payCall(path, body) {
    const fb = root.firebase, cu = fb && fb.auth && fb.auth().currentUser; if (!cu) throw Error('Inicia sesión con Google primero');
    const token = await cu.getIdToken();
    const r = await fetch(PAY + path, {signal: window.CCT_timed && window.CCT_timed(25000), method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(Object.assign({}, body, {token}))});
    const j = await r.json().catch(() => ({})); setPay(j);
    if (!r.ok || j.error) throw Error(j.error || 'El servidor de pagos no respondió');
    return j;
  }
  async function refreshPay(opt) {
    if (!user) return; opt = opt || {};
    if (!opt.force && !opt.sid && pay && pay.uid === user.uid && Date.now() - (pay.at || 0) < 10 * 60e3) return;
    try { return await payCall('/pay/status', {refresh: !!(opt.force || opt.sid), sid: opt.sid || undefined}); } catch (e) { if (opt.sid) toast('No se pudo confirmar el pago todavía: ' + e.message); }
  }
  async function checkout(k, btn, sure) {
    if (payBusy || !TIERS[k]) return; if (!user) { close(); if (root.CCT_signIn) root.CCT_signIn(); return; }
    if (!sure && k === 'infinity' && paidTier() === 'plus' && !confirm(`Tu suscripción cambia a Infinity (${period === 'year' ? moneyY('infinity') + ' al año' : money('infinity') + ' al mes'}). Hoy se cobra ese precio menos lo que ya pagaste y no has usado. ¿Continuar?`)) return;
    if (period === 'year' && !(curP().year && curP().year[k] > 0)) { payMsg(k, 'No se pudo cargar el precio anual. Revisa tu conexión e inténtalo otra vez.', true); return; } // nunca cobrar mensual pensando que es anual
    payBusy = true; const lbl = btn && btn.innerHTML; if (btn) { btn.disabled = true; btn.textContent = 'Abriendo el pago seguro…'; } payMsg(k, '');
    try {
      const j = await payCall('/pay/checkout', period === 'year' ? {plan: k, period: 'year'} : {plan: k});
      if (j.setup) { payMsg(k, 'Los pagos se activan muy pronto. Vuelve a intentarlo en un rato.', true); return; }
      if (j.url) { try { sessionStorage.setItem('cct_pay_wait', k); } catch {} location.href = j.url; return; } // página de pago de Stripe (al terminar regresa a VORTEX)
      if (j.changed) toast(`Plan ${TIERS[k].n} activado`);
    } catch (e) { payMsg(k, e.message, true); if (root.CCTFalla) root.CCTFalla('pago', e); }
    finally { payBusy = false; if (btn && btn.isConnected) { btn.disabled = false; btn.innerHTML = lbl; } }
  }
  async function payAct(path, okMsg) {
    if (payBusy) return; payBusy = true; payMsg('', 'Un momento…');
    try { const j = await payCall(path, {}); if (j.url) { location.href = j.url; return; } if (okMsg) toast(okMsg); }
    catch (e) { payMsg('', e.message, true); } finally { payBusy = false; }
  }
  function payReturn() { // regreso de la página de pago: ?pay=ok&sid=… | ?pay=back | ?pay=portal
    let q; try { q = new URLSearchParams(location.search); } catch { return; } const v = q.get('pay'); if (!v) return;
    const sid = q.get('sid') || ''; q.delete('pay'); q.delete('sid');
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch {}
    if (v === 'back') { setTimeout(() => toast('Pago cancelado: no se cobró nada'), 1500); return; }
    const go = async () => {
      const j = await refreshPay({force: true, sid: /^cs_[A-Za-z0-9_]{8,200}$/.test(sid) ? sid : ''});
      if (v === 'ok') { if (j && j.tier !== 'free') { toast(`¡Listo! Plan ${TIERS[j.tier].n} activado · gracias por tu apoyo`); open(j.tier); } else toast('Recibimos tu pago: tu plan se activa en unos segundos'); }
    };
    if (user) go(); else payReturn.pending = go;
  }

  const fdt = t => new Date(t).toLocaleDateString('es-MX', {day: 'numeric', month: 'long'});
  function needMsg(bal, trialEnd) { // tu UID sí es referido pero tu cuenta tiene menos de $100
    const b = Number.isFinite(+bal) ? '$' + (+bal).toFixed(2) : 'menos de $100';
    return `Tu cuenta de BingX sí entró con el código ✓. Para activar Infinity necesitas al menos $100 USD en ella (ahora tienes ${b}). Ese dinero es tuyo, para que hagas trading; solo lo pedimos para evitar que se creen cuentas vacías una y otra vez. ` + (trialEnd > Date.now() ? `Mientras tanto tienes el plan Plus de prueba hasta el ${fdt(trialEnd)}. Cuando recargues, vuelve a tocar «Verificar».` : 'Cuando recargues, vuelve a tocar «Verificar».');
  }
  async function verifyBingx(uid, quiet) {
    if (!quiet) say('bx', 'Verificando tu cuenta y tu saldo con BingX…');
    try {
      const r = await fetch(SRV + '/plan/bingx', {signal: window.CCT_timed && window.CCT_timed(25000), method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({uid, idToken: await idToken()})}); const j = await r.json();
      if (j.invited && j.need) { st = Object.assign(st, {bx: uid, bxNeed: 1, bxBal: j.bal, trialEnd: j.trialEnd || 0}); save(st); grant(j.tier || 'free', {bx: uid}); say('bx', needMsg(j.bal, j.trialEnd), false); if (!quiet) toast(j.trialEnd > Date.now() ? 'Te faltan $' + Math.max(0, 100 - (j.bal || 0)).toFixed(2) + ' en BingX · tienes Plus de prueba' : 'Necesitas $100 en tu cuenta de BingX para Infinity'); return; }
      if (j.invited && j.inactive) { st = Object.assign(st, {bx: uid, bxNeed: 0, refEnd: j.refEnd || 0}); save(st); if (j.tier !== 'infinity') grant(j.tier || 'free', {bx: uid}); else refreshServer(); const m = 'Para renovar Infinity tu cuenta de BingX debe tener al menos una operación en los últimos 7 días.' + (j.refEnd > Date.now() ? ` Tu plan sigue activo hasta el ${fdt(j.refEnd)}.` : ' Haz un trade y vuelve a tocar «Verificar».'); say('bx', m, true); if (!quiet || !(j.refEnd > Date.now())) toast(m); return; }
      if (j.invited) { st = Object.assign(st, {bxNeed: 0, bxBal: j.bal, refEnd: j.refEnd || 0}); grant(j.tier || 'infinity', {bx: uid, bxOk: Date.now()}); if (!quiet) toast(j.renewed ? 'Infinity renovado por un mes más' : 'Infinity activado · bienvenido'); return; }
      if (quiet) return;
      persist(); if (quiet) return; say('bx', j.taken ? 'Ese UID de BingX ya activó Infinity en otra cuenta de VORTEX.' : j.login ? 'Inicia sesión con Google primero.' : j.setup ? 'UID guardado. La verificación con BingX se activará muy pronto.' : j.ok ? 'Ese UID no aparece registrado con el código ' + BX_CODE + '.' : (j.error || 'BingX no respondió: inténtalo en un rato.'), !j.setup);
    } catch { persist(); if (!quiet) say('bx', 'UID guardado. No se pudo conectar con el servidor: inténtalo más tarde.', true); }
  }
  const exportPlan = () => ({tier: st.tier || 'free', uid: st.uid || '', at: st.at || 0, yt: st.yt || 0, bx: st.bx || '', bxOk: st.bxOk || 0});
  function persist() { if (root.CCT_planSave) try { root.CCT_planSave(exportPlan()); } catch {} }
  function importSaved(p) { // de tus preferencias solo se toma el UID de BingX escrito; el plan SIEMPRE se lee del servidor (plans/{uid})
    if (!p || typeof p !== 'object' || !user || (p.uid && p.uid !== user.uid)) return;
    if (typeof p.bx === 'string' && p.bx && !st.bx) { st.bx = p.bx.slice(0, 14); save(st); }
    refreshServer();
  }
  async function setUser(u) {
    user = u || null; if (user && st.uid && st.uid !== user.uid) st = {tier: 'free'}; // otra cuenta en este dispositivo: empieza en Gratis
    let o = false, known = !u;
    for (let i = 0; u && !known && i < 4; i++) { // se pregunta al servidor; sin respuesta NO se decide (así nunca se trata al creador como cuenta ajena)
      try { const fb = root.firebase; if (!fb || !fb.firestore) throw 0; const sn = await fb.firestore().doc('plans/' + u.uid).get(); o = !!(sn.exists && (sn.data() || {}).by === 'creador'); known = true; }
      catch { await new Promise(r => setTimeout(r, 1500 * (i + 1))); if ((user ? user.uid : '') !== u.uid) return; }
    }
    if ((user ? user.uid : '') !== (u ? u.uid : '')) return; // mientras se calculaba, cambió la cuenta: manda la llamada más nueva
    if (u && !known) { setTimeout(() => { if (user && user.uid === u.uid && ownerUid !== u.uid) setUser(u); }, 30000); }
    owner = o; ownerUid = u && known ? u.uid : ''; st.own = o; if (user && !st.srv) st.tier = 'free'; // un plan que no vino del servidor no cuenta
    save(st); badge(); if (ov && !ov.hidden) render();
    try { document.dispatchEvent(new CustomEvent('vx:owner', {detail: {uid: ownerUid, owner: o}})); } catch {}
    if (user) { const s1 = refreshServer(); let p1 = null; if (payReturn.pending) { const f = payReturn.pending; payReturn.pending = null; f(); } else p1 = refreshPay(); if (known) Promise.all([s1, p1]).then(trialCheck, () => {}); } // planes: los confirma el servidor (referido en plans/{uid}, pago en vortex-pay)
  }
  payReturn();
  document.addEventListener('click', e => { if (e.target.closest('[data-plans-open]')) open(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', badge); else badge();
  root.CCTPlans = {ask: f => api.ask && api.ask(f), badge, open, close, current, real, paid: () => paidTier(), can, setPreview, importSaved, refreshPay, refreshServer, fitSoon, get user() { return user; }, get owner() { return isOwn(); }, /* el plan de esta cuenta ya lo confirmó el servidor (y no es la vista previa) */ get sure() { return !!user && !pvOn() && (isOwn() || (ownerUid === user.uid && srvUid === user.uid && !!(pay && pay.uid === user.uid && pay.at))); }, /* ya se comprobó si esta cuenta es o no la del creador */ get ownerKnown() { return !!user && ownerUid === user.uid; }, get dev() { return isOwn() && !pv; }, get previewOn() { return pvOn(); }, /* dev: herramientas de desarrollador (no en la vista previa de Gratis/Plus/Infinity) */ get preview() { return pvOn(); }, FEATURES, setUser, TIERS, showGift: k => { if (isOwn()) showGift(k || 'offer'); }, get prices() { return Object.assign({}, PRICE); }, links: {bingx: BX, code: BX_CODE}};
})(typeof self !== 'undefined' ? self : this);
