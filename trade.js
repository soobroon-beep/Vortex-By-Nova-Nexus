/* VORTEX · Operar en tu exchange desde el gráfico (exchange.js con «Permitir operar en vivo»). Cada orden pide confirmación.
   Practicar con dinero simulado es Gravedad Cero (sim.js): si no hay exchange para operar en vivo, los atajos (clic derecho, libro, Atlas) van ahí.
   La cuenta demo que vivía aquí pasó a Gravedad Cero como la cuenta «Demo anterior»; su copia en cct_trade_v1 no se borra.
   Las líneas de tu posición real las dibuja app.js con CCTTrade.lines(). */
(function (root) {
  'use strict';
  const E = root.CCTTradeEngine, LSU = 'cct_trade_ui_v1';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const fin = Number.isFinite;
  let H = {sym: () => '', price: () => NaN, fmt: v => String(v), render: () => {}, toast: () => {}, base: s => s};
  let ui = Object.assign({open: false, type: 'market', lev: 10, amt: '', unit: 'usdt', tpOn: false, slOn: false, tab: 'pos'}, loadUi());
  const X = () => root.CCTExchange, real = () => !!(X() && X().canTrade()), sim = () => (root.CCTSim && (root.CCTSim.on() || !real()) ? root.CCTSim : null), xs = () => (X() ? X().snap() : {}) || {};
  let panel = null, sending = false; // sending: hay una orden real en camino; hasta saber qué pasó no sale otra
  const spot = () => !!(X() && X().info() && X().info().market === 'spot'), levNow = () => (spot() ? 1 : ui.lev); // en spot no hay apalancamiento: 100 USDT compran 100 USDT

  function loadUi() { try { return JSON.parse(localStorage.getItem(LSU) || '{}') || {}; } catch { return {}; } }
  const saveUi = () => { try { const {open, type, lev, unit, tpOn, slOn, tab} = ui; localStorage.setItem(LSU, JSON.stringify({open, type, lev, unit, tpOn, slOn, tab})); } catch {} };
  const px = s => { const v = +H.price(s); return v > 0 ? v : NaN; };
  const f = v => fin(v) ? H.fmt(v) : '—';
  const usd = (v, sign) => fin(v) ? (sign && v > 0 ? '+' : v < 0 ? '−' : '') + '$' + Math.abs(v).toLocaleString('es-MX', {minimumFractionDigits: 2, maximumFractionDigits: 2}) : '—';
  const qf = q => q >= 100 ? q.toLocaleString('es-MX', {maximumFractionDigits: 2}) : q >= 1 ? +q.toFixed(4) + '' : +q.toPrecision(4) + '';
  const coin = s => H.base(s) || s;
  const rp = v => { v = +v; if (!(v > 0)) return ''; const d = Math.max(2, Math.min(8, 5 - Math.floor(Math.log10(v)))); return +v.toFixed(d); }; // precio con decimales razonables

  /* ───────── líneas para el gráfico ───────── */
  /* Modo real: líneas de tu posición del exchange (entrada, TP, SL y liquidación). TP y SL se arrastran para moverlos; × los quita. */
  const symBase = s => String(s || '').split('@')[0].replace(/(USDT|USDC|USD)$/, '').replace(/^1000/, '');
  function realLines(sym) {
    const S = xs(), b = symBase(sym), out = [];
    (S.positions || []).forEach((p, i) => {
      if (X().onChart ? !X().onChart(p, sym) : X().baseOf(p.symbol) !== b) return; const L = +p.contracts * (String(p.side).toLowerCase() === 'long' ? 1 : -1), e = +p.entryPrice, pr = X().protections(p), id = 'x' + i, sd = L > 0 ? 1 : -1, q = Math.abs(+p.contracts) * (+p.contractSize || 1);
      out.push({id, kind: 'pos', price: e, side: sd, txt: `${sd > 0 ? 'LONG' : 'SHORT'} REAL ${qf(q)}${+p.leverage ? ' · ' + p.leverage + 'x' : ''}`, pnl: +p.unrealizedPnl, sub: fin(+p.percentage) ? (+p.percentage >= 0 ? '+' : '') + (+p.percentage).toFixed(2) + '%' : '', x: 1, addTp: !pr.tp, addSl: !pr.sl, real: 1});
      { const L0 = px(sym), hit = lv => lv > 0 && fin(L0) && (sd > 0 ? L0 >= lv : L0 <= lv), hitDn = lv => lv > 0 && fin(L0) && (sd > 0 ? L0 <= lv : L0 >= lv); // el precio ya tocó el TP, el SL o la liquidación: se vuelve a leer el exchange enseguida para quitar las líneas si se cerró
        if ((pr.tp && hit(pr.tp.price)) || (pr.sl && hitDn(pr.sl.price)) || hitDn(+p.liquidationPrice)) { const now = Date.now(); if (now - (realLines.chk || 0) > 4000) { realLines.chk = now; X().refreshSoon && X().refreshSoon(300); } } }
      if (pr.tp) out.push({id, kind: 'tp', price: pr.tp.price, txt: 'TP', pnl: (pr.tp.price - e) * q * sd, drag: 1, x: 1, real: 1});
      if (pr.sl) out.push({id, kind: 'sl', price: pr.sl.price, txt: 'SL', pnl: (pr.sl.price - e) * q * sd, drag: 1, x: 1, real: 1});
      if (+p.liquidationPrice > 0) out.push({id, kind: 'liq', price: +p.liquidationPrice, txt: 'Liquidación', real: 1});
    });
    return out;
  }
  const realPos = id => (xs().positions || [])[+String(id).slice(1)];
  const lines = sym => (X() && X().connected() ? realLines(sym) : []); // tu posición REAL se ve siempre que la tengas abierta
  function moveLine(id, kind, price) { if (/^x\d+$/.test(id) && X()) { const p = realPos(id); if (!p || (kind !== 'tp' && kind !== 'sl')) return false; if (!root.confirm(`¿Mover el ${kind.toUpperCase()} REAL de ${X().baseOf(p.symbol)} a ${f(price)}?`)) { H.render(); return false; } H.toast('Enviando a tu exchange…'); X().setTpSl(p, kind, price).then(() => H.toast((kind === 'tp' ? 'TP' : 'SL') + ' real en ' + f(price)), e => { H.toast('No se pudo: ' + e.message); H.render(); }); return true; } return false; }
  function xLine(id, kind) { // botón × de la línea
    if (/^x\d+$/.test(id) && X()) { const p = realPos(id); if (!p) return; if (kind === 'tp' || kind === 'sl') { if (root.confirm(`¿Quitar el ${kind.toUpperCase()} REAL de ${X().baseOf(p.symbol)}?`)) X().removeTpSl(p, kind).then(() => H.toast('Quitado'), e => H.toast('No se pudo: ' + e.message)); } else if (kind === 'pos' && root.confirm(`¿Cerrar tu posición REAL de ${X().baseOf(p.symbol)} a mercado?`)) X().closePosition(p, 1).then(() => H.toast('Posición cerrada'), e => H.toast('No se pudo: ' + e.message)); return; }
  }
  function addTpSl(id, kind) { // +TP / +SL desde la etiqueta: lo pone a 2 % (TP) o 1 % (SL) para que luego lo arrastres
    if (/^x\d+$/.test(id) && X()) { const p = realPos(id); if (!p) return; const long = String(p.side).toLowerCase() === 'long', e = +p.markPrice || +p.entryPrice, pr = kind === 'tp' ? e * (long ? 1.02 : .98) : e * (long ? .99 : 1.01); if (!root.confirm(`¿Poner ${kind.toUpperCase()} REAL en ${f(pr)}? (luego lo arrastras)`)) return; X().setTpSl(p, kind, pr).then(() => H.toast(kind.toUpperCase() + ' puesto'), e2 => H.toast('No se pudo: ' + e2.message)); return; }
  }

  /* ───────── boleta ───────── */
  const svg = (p, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
  function shell() {
    panel = document.createElement('div'); panel.className = 'tr-panel'; panel.hidden = true; panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', 'Operar en tu exchange');
    panel.innerHTML = `<div class="tr-head"><div><b>Operar</b><span class="tr-mode" data-tr-mode></span></div><div class="tr-eq" data-tr-eq></div><button type="button" class="tr-x" data-tr-close aria-label="Cerrar">✕</button></div>
      <div class="tr-body">
        <div class="tr-seg" data-tr-types>${[['market', 'Mercado'], ['limit', 'Límite'], ['stop', 'Stop']].map(([k, l]) => `<button type="button" data-tr-type="${k}">${l}</button>`).join('')}</div>
        <label class="tr-f tr-price"><span>Precio</span><input type="text" inputmode="decimal" data-tr-in="price" autocomplete="off"><button type="button" class="tr-mini" data-tr-last>Último</button></label>
        <label class="tr-f"><span>Monto</span><input type="text" inputmode="decimal" data-tr-in="amt" autocomplete="off" placeholder="0"><button type="button" class="tr-unit" data-tr-unit></button></label>
        <div class="tr-pcts">${[10, 25, 50, 100].map(v => `<button type="button" data-tr-pct="${v}">${v}%</button>`).join('')}</div>
        <div class="tr-lev"><span>Apalancamiento</span><input type="range" min="1" max="125" step="1" data-tr-lev><b data-tr-levv></b></div>
        <div class="tr-tpsl">
          <label class="tr-chk"><input type="checkbox" class="toggle" data-tr-on="tp"> TP</label><input type="text" inputmode="decimal" data-tr-in="tp" placeholder="Precio objetivo" autocomplete="off">
          <label class="tr-chk"><input type="checkbox" class="toggle" data-tr-on="sl"> SL</label><input type="text" inputmode="decimal" data-tr-in="sl" placeholder="Precio de stop" autocomplete="off">
        </div>
        <div class="tr-calc" data-tr-calc></div>
        <p class="tr-err" data-tr-err hidden></p>
        <div class="tr-go"><button type="button" class="tr-buy" data-tr-side="1"><b>Comprar</b><small data-tr-bl>Long</small></button><button type="button" class="tr-sell" data-tr-side="-1"><b>Vender</b><small data-tr-sl>Short</small></button></div>
        <div class="tr-tabs">${[['pos', 'Posiciones'], ['ord', 'Órdenes'], ['hist', 'Historial']].map(([k, l]) => `<button type="button" data-tr-tab="${k}">${l}<i data-tr-n="${k}"></i></button>`).join('')}</div>
        <div class="tr-list" data-tr-list></div>
        <div class="tr-foot"><span data-tr-stats></span><button type="button" class="tr-mini" data-tr-sim>Practicar en el simulador</button></div>
      </div>`;
    const host = document.getElementById('chartArea') || document.body; host.appendChild(panel);
    panel.addEventListener('click', onClick); panel.addEventListener('input', onInput); panel.addEventListener('change', onInput);
    panel.addEventListener('pointerdown', e => e.stopPropagation()); panel.addEventListener('wheel', e => e.stopPropagation(), {passive: true});
    panel.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); toggle(false); } });
  }
  const $p = s => panel.querySelector(s), inp = k => panel.querySelector(`[data-tr-in="${k}"]`);
  const num = k => root.CCTPrefs.num(inp(k).value);

  function entryPrice() { const L = px(H.sym()); return ui.type === 'market' ? L : num('price'); }
  function sizing() { // a partir del monto (USDT de margen o cantidad de monedas) → cantidad
    const e = entryPrice(), a = num('amt'); if (!(e > 0) || !(a > 0)) return null;
    const lev = levNow(), qty = ui.unit === 'usdt' ? a * lev / e : a; return {qty, notional: qty * e, margin: qty * e / lev, e, lev};
  }
  function renderCalc() {
    if (!panel) return; const s = sizing(), box = $p('[data-tr-calc]'), sym = H.sym(), av = avail();
    let h = `<span>Disponible <b>${usd(av)}</b></span>`;
    if (s) {
      h += `<span>Tamaño <b>${qf(s.qty)} ${esc(coin(sym))}</b> · ${usd(s.notional)}</span>${spot() ? '' : `<span>Margen <b>${usd(s.margin)}</b></span>`}`;
      const tp = ui.tpOn ? num('tp') : NaN, sl = ui.slOn ? num('sl') : NaN;
      const lq = [1, -1].map(sd => E.liqOf(sd, s.e, s.lev));
      if (!spot()) h += `<span>Liquidación <b class="up">L ${f(lq[0])}</b> · <b class="dn">S ${f(lq[1])}</b></span>`;
      if (sl > 0) { const loss = Math.abs(sl - s.e) * s.qty, pct = +xs().equity > 0 ? loss / +xs().equity * 100 : NaN; h += `<span>Riesgo en el SL <b class="dn">${usd(-loss)}</b>${fin(pct) ? ` · ${pct.toFixed(2)}% de tu cuenta` : ''}</span>`; if (tp > 0) h += `<span>R:R <b>1 : ${(Math.abs(tp - s.e) / Math.abs(sl - s.e)).toFixed(2)}</b></span>`; }
    }
    box.innerHTML = h;
    const lbl = ui.type === 'market' ? ['Long a mercado', 'Short a mercado'] : ui.type === 'limit' ? ['Long límite', 'Short límite'] : ['Long stop', 'Short stop'];
    $p('[data-tr-bl]').textContent = lbl[0]; $p('[data-tr-sl]').textContent = lbl[1];
  }
  const avail = () => +xs().free;
  function renderLive() { if (!panel || panel.hidden) return; renderEq(); renderList(); renderCalc(); }
  function renderEq() { const S = xs(); $p('[data-tr-eq]').innerHTML = `<b>${usd(+S.equity)}</b><small class="${S.err ? 'dn' : ''}">${S.err ? 'Revisa tu conexión' : 'Saldo real'}</small>`; }
  function renderList() {
    const box = $p('[data-tr-list]'); if (!box) return;
    renderListReal(box);
  }
  function renderListReal(box) { // posiciones y órdenes de tu exchange (se actualizan cada minuto y después de cada orden)
    const S = xs(), P = S.positions || [], O = S.orders || [], n2 = v => fin(+v) ? +v : NaN;
    $p('[data-tr-n="pos"]').textContent = P.length || ''; $p('[data-tr-n="ord"]').textContent = O.length || '';
    panel.querySelectorAll('[data-tr-tab]').forEach(b => b.classList.toggle('on', b.dataset.trTab === ui.tab));
    let h = '';
    if (ui.tab === 'pos') h = P.length ? P.map((p, i) => { const L = String(p.side).toLowerCase() === 'long', pn = n2(p.unrealizedPnl), sym = String(p.symbol || '').split(':')[0];
      return `<div class="tr-row"><div class="tr-r1"><b class="${L ? 'up' : 'dn'}">${L ? 'Long' : 'Short'}</b> <b>${esc(sym)}</b> <small>${fin(n2(p.leverage)) ? n2(p.leverage) + 'x · ' : ''}${qf(Math.abs(n2(p.contracts)))}</small><span class="tr-pn ${pn >= 0 ? 'up' : 'dn'}">${usd(pn, true)}<small>${fin(n2(p.percentage)) ? (n2(p.percentage) >= 0 ? '+' : '') + n2(p.percentage).toFixed(2) + '%' : ''}</small></span></div>
        <div class="tr-r2"><span>Entrada <b>${f(n2(p.entryPrice))}</b></span><span>Precio <b>${f(n2(p.markPrice))}</b></span><span>Liq. <b>${f(n2(p.liquidationPrice))}</b></span></div>
        <div class="tr-r3"><button type="button" data-tr-xhalf="${i}">Cerrar 50%</button><button type="button" class="dn" data-tr-xclose="${i}">Cerrar a mercado</button></div></div>`; }).join('') : `<div class="tr-empty">${S.err ? esc(S.err) : S.posErr ? 'No pude leer tus posiciones: ' + esc(S.posErr) : 'Sin posiciones abiertas en tu exchange (' + (X().info() || {}).name + ' · ' + ((X().info() || {}).market === 'spot' ? 'Spot' : 'Futuros perpetuos') + ').'}</div>`;
    else if (ui.tab === 'ord') h = O.length ? O.map((o, i) => `<div class="tr-row"><div class="tr-r1"><b class="${o.side === 'buy' ? 'up' : 'dn'}">${o.side === 'buy' ? 'Compra' : 'Venta'} ${esc(o.type || '')}</b> <b>${esc(String(o.symbol || '').split(':')[0])}</b> <small>${qf(+o.amount || 0)}</small><button type="button" class="tr-cancel" data-tr-xcancel="${i}">Cancelar</button></div><div class="tr-r2"><span>Precio <b>${f(n2(o.price || o.triggerPrice || o.stopPrice))}</b></span></div></div>`).join('') : '<div class="tr-empty">Sin órdenes pendientes en tu exchange.</div>';
    else h = '<div class="tr-empty">El historial real está en Nexus Lens (barra derecha) y en tu exchange.</div>';
    box.innerHTML = h; $p('[data-tr-stats]').textContent = S.at ? 'Actualizado ' + new Date(S.at).toLocaleTimeString('es-MX', {hour: '2-digit', minute: '2-digit'}) : 'Leyendo tu exchange…';
  }
  function renderMode() {
    const el = $p('[data-tr-mode]'), x = X() && X().info(), can = !!(X() && X().canTrade());
    if (!can) { toggle(false); return; } // se desconectó el exchange o se apagó el permiso
    el.innerHTML = `<span class="tr-live">Real · ${esc(x.name)}</span>`; panel.classList.add('is-real');
    const eb = $p('[data-tr-err]'), pw = real() && X().permWarn ? X().permWarn() : ''; if (pw) { eb.textContent = pw; eb.hidden = false; } else if (!real()) eb.hidden = true;
  }
  function renderPanel() {
    if (!panel || panel.hidden) return; renderMode();
    panel.querySelectorAll('[data-tr-type]').forEach(b => b.classList.toggle('on', b.dataset.trType === ui.type));
    $p('.tr-price').hidden = ui.type === 'market'; $p('.tr-lev').hidden = spot();
    $p('[data-tr-unit]').textContent = ui.unit === 'usdt' ? 'USDT' : coin(H.sym());
    $p('[data-tr-lev]').value = ui.lev; $p('[data-tr-levv]').textContent = ui.lev + 'x';
    for (const k of ['tp', 'sl']) { $p(`[data-tr-on="${k}"]`).checked = !!ui[k + 'On']; inp(k).disabled = !ui[k + 'On']; }
    renderLive();
  }

  /* El TP y el SL se revisan contra el lado que tocaste: al vender con los niveles de un Long, el stop quedaba del lado de la ganancia.
     Una casilla encendida y vacía tampoco pasa: antes la orden salía SIN stop y sin avisar. */
  function badLevels(side, e, tp, sl) {
    if (ui.tpOn && !(tp > 0)) return 'Escribe el precio del TP o apágalo';
    if (ui.slOn && !(sl > 0)) return 'Escribe el precio del SL o apágalo';
    if (tp > 0 && (tp - e) * side <= 0) return side > 0 ? 'En un Long el TP va arriba de la entrada' : 'En un Short el TP va debajo de la entrada';
    if (sl > 0 && (e - sl) * side <= 0) return side > 0 ? 'En un Long el SL va debajo de la entrada' : 'En un Short el SL va arriba de la entrada';
    return '';
  }
  const showErr = t => { const eb = $p('[data-tr-err]'); eb.textContent = t; eb.hidden = !t; };
  const busy = on => { sending = on; if (panel) panel.querySelectorAll('[data-tr-side]').forEach(b => { b.disabled = on; }); };
  function submit(side) {
    if (sending) { H.toast('Tu orden anterior sigue en camino'); return; }
    const s = sizing(), sym = H.sym(); if (!s) { H.toast(ui.type === 'market' ? 'Escribe el monto' : 'Escribe el precio y el monto'); return; }
    const o = {sym, side, qty: s.qty, lev: s.lev, type: ui.type, price: ui.type === 'market' ? undefined : s.e, tp: ui.tpOn ? num('tp') : null, sl: ui.slOn ? num('sl') : null};
    { const er = badLevels(side, s.e, o.tp, o.sl); showErr(er); if (er) { H.toast(er); return; } }
    if (ui.type !== 'market') { const L = px(sym); if (fin(L)) o.type = side > 0 ? (s.e <= L ? 'limit' : 'stop') : (s.e >= L ? 'limit' : 'stop'); }
    { // orden REAL: siempre se confirma
      if (!real()) return;
      const x = X().info(), msg = `ORDEN REAL en ${x.name}\n\n${side > 0 ? 'COMPRA' : 'VENTA'}${spot() ? '' : side > 0 ? ' (Long)' : ' (Short)'} ${qf(s.qty)} ${coin(sym)}\n${o.type === 'market' ? 'A mercado (~' + f(s.e) + ')' : (o.type === 'limit' ? 'Límite en ' : 'Stop en ') + f(s.e)}\nValor ${usd(s.notional)}${spot() ? '' : ` · ${s.lev}x · margen ${usd(s.margin)}`}${o.tp ? '\nTP ' + f(o.tp) : ''}${o.sl ? '\nSL ' + f(o.sl) : ''}\n\n¿Enviar la orden?`;
      if (!root.confirm(msg)) return;
      H.toast('Enviando orden a ' + x.name + '…');
      showErr(''); busy(true);
      X().order(o).then(() => { if (root.CCTRecap) root.CCTRecap.add('or'); H.toast(`Orden enviada a ${x.name}`); ui.tab = o.type === 'market' ? 'pos' : 'ord'; renderList(); }, e => { showErr(e.message || String(e)); H.toast(e.entered ? (/STOP no quedó/.test(e.message) ? 'Tu orden entró SIN STOP: ponlo ya' : 'Tu orden entró, pero sin TP') : /PUDO haber entrado/.test(e.message) ? 'No sabemos si la orden entró: revisa tus posiciones' : 'No se pudo enviar la orden (detalle en el panel)'); }).finally(() => busy(false));
      return;
    }
  }

  function onClick(e) {
    const t = e.target;
    if (t.closest('[data-tr-close]')) return toggle(false);
    const ty = t.closest('[data-tr-type]'); if (ty) { ui.type = ty.dataset.trType; if (ui.type !== 'market' && !(num('price') > 0)) inp('price').value = rp(px(H.sym())); saveUi(); renderPanel(); return; }
    if (t.closest('[data-tr-last]')) { inp('price').value = rp(px(H.sym())); renderCalc(); return; }
    if (t.closest('[data-tr-unit]')) { const s = sizing(); ui.unit = ui.unit === 'usdt' ? 'coin' : 'usdt'; if (s) inp('amt').value = ui.unit === 'usdt' ? +s.margin.toFixed(2) : +s.qty.toPrecision(6); saveUi(); renderPanel(); return; }
    const pc = t.closest('[data-tr-pct]'); if (pc) { const av = Math.max(0, avail() || 0) * +pc.dataset.trPct / 100 * .998, e2 = entryPrice(); inp('amt').value = ui.unit === 'usdt' ? av.toFixed(2) : (e2 > 0 ? +(av * levNow() / e2).toPrecision(6) : ''); renderCalc(); return; }
    const sd = t.closest('[data-tr-side]'); if (sd) return submit(+sd.dataset.trSide);
    if (t.closest('[data-tr-sim]')) { toggle(false); if (root.CCTSim) root.CCTSim.open(); return; }
    const xc = t.closest('[data-tr-xclose], [data-tr-xhalf]'); if (xc) { const P = xs().positions || [], p = P[+(xc.dataset.trXclose || xc.dataset.trXhalf)], fr = xc.dataset.trXhalf != null ? .5 : 1; if (!p) return; if (!root.confirm(`¿Cerrar ${fr < 1 ? 'el 50% de ' : ''}tu ${String(p.side).toLowerCase() === 'long' ? 'Long' : 'Short'} REAL de ${String(p.symbol).split(':')[0]} a mercado?`)) return; X().closePosition(p, fr).then(() => H.toast('Posición cerrada'), e => H.toast('No se pudo: ' + e.message)); return; }
    const xo = t.closest('[data-tr-xcancel]'); if (xo) { const o = (xs().orders || [])[+xo.dataset.trXcancel]; if (o) X().cancel(o).then(() => H.toast('Orden cancelada'), e => H.toast('No se pudo: ' + e.message)); return; }
    const tb = t.closest('[data-tr-tab]'); if (tb) { ui.tab = tb.dataset.trTab; saveUi(); renderList(); return; }
    const go = t.closest('[data-tr-go]'); if (go && H.go) { H.go(go.dataset.trGo); return; }
  }
  function onInput(e) {
    const t = e.target;
    if (t.matches('[data-tr-lev]')) { ui.lev = Math.max(1, Math.min(125, +t.value || 1)); $p('[data-tr-levv]').textContent = ui.lev + 'x'; saveUi(); renderCalc(); return; }
    const on = t.closest('[data-tr-on]'); if (on) { const k = on.dataset.trOn; ui[k + 'On'] = on.checked; inp(k).disabled = !on.checked; if (on.checked && !(num(k) > 0)) { const e2 = entryPrice(); if (e2 > 0) inp(k).value = rp(e2 * (k === 'tp' ? 1.02 : .99)); } saveUi(); renderCalc(); if (on.checked) inp(k).focus(); return; }
    if (t.matches('[data-tr-in]')) renderCalc();
  }

  function toggle(on) {
    if (on !== false && !real()) { if (!panel || panel.hidden) { ui.open = false; saveUi(); return; } on = false; }
    if (!panel) shell(); ui.open = on == null ? panel.hidden : !!on; panel.hidden = !ui.open; saveUi();
    const b = document.getElementById('tradeBtn'); if (b) { b.classList.toggle('on', ui.open); b.setAttribute('aria-pressed', ui.open); }
    if (ui.open) { renderPanel(); if (real()) X().refresh(); }
  }
  /* Boleta lista con un plan completo (entrada, SL, TP y monto). NO envía nada: tú la revisas y tocas Comprar o Vender */
  function plan(o) {
    if (!(o && o.e > 0 && o.sl > 0 && o.tp > 0 && (o.e - o.sl) * o.side > 0 && (o.tp - o.e) * o.side > 0)) return false; const S = sim(); if (S) return S.plan(o); toggle(true); const L = px(H.sym()), near = fin(L) && Math.abs(L - o.e) <= .15 * Math.abs(o.e - o.sl);
    ui.type = near ? 'market' : fin(L) ? (o.side > 0 ? (o.e <= L ? 'limit' : 'stop') : (o.e >= L ? 'limit' : 'stop')) : 'limit'; ui.lev = Math.max(1, Math.min(5, Math.round(o.lev) || 1)); ui.unit = 'usdt'; ui.tpOn = ui.slOn = true; inp('price').value = rp(o.e); inp('tp').value = rp(o.tp); inp('sl').value = rp(o.sl); inp('amt').value = o.margin > 0 ? (+o.margin).toFixed(2) : ''; saveUi(); renderPanel(); renderCalc();
    H.toast(o.margin > 0 ? `Orden preparada, sin enviar. Revísala y toca ${o.side > 0 ? 'Comprar' : 'Vender'}` : `Falta el monto. Escríbelo y toca ${o.side > 0 ? 'Comprar' : 'Vender'}`); return true; }
  // clic derecho en el gráfico → boleta lista con ese precio (límite o stop según el lado)
  function at(side, price) {
    const S = sim(); if (S) { S.at(side, price); return; } toggle(true); const L = px(H.sym());
    ui.type = fin(L) ? (side > 0 ? (price <= L ? 'limit' : 'stop') : (price >= L ? 'limit' : 'stop')) : 'limit';
    inp('price').value = rp(price);
    if (ui.tpOn) inp('tp').value = rp(price * (1 + .02 * side)); // TP y SL se acomodan al nuevo precio y lado
    if (ui.slOn) inp('sl').value = rp(price * (1 - .01 * side));
    saveUi(); renderPanel(); inp('amt').focus();
    H.toast(`Escribe el monto y toca ${side > 0 ? 'Comprar' : 'Vender'}`);
  }

  function bind(h) {
    Object.assign(H, h); if (X()) X().onChange(() => { if (panel && !panel.hidden) { renderMode(); renderLive(); } H.render(); }); // las líneas de tu posición real se actualizan en el gráfico
   
    if (ui.open) setTimeout(() => toggle(true), 0);
  }
  const symChanged = () => { if (panel && !panel.hidden) { inp('price').value = ''; if (ui.type !== 'market') inp('price').value = rp(px(H.sym())); renderPanel(); } };
  root.CCTTrade = {bind, live: real, lines, moveLine, xLine, addTpSl, toggle, at, plan, symChanged, isOpen: () => !!(panel && !panel.hidden)};
})(typeof self !== 'undefined' ? self : this);
