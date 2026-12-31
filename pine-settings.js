/* Ventana de configuración estilo TradingView: pestañas «Entradas de datos», «Estilo» y «Visibilidad».
   Es solo interfaz: recibe los datos (inputs, plots…) y devuelve los valores elegidos con onApply. */
(function (root) {
  'use strict';
  const GROUP_ICONS = [[/COLORES|OPACIDAD/i, 'palette'], [/FONDO|CUADR/i, 'image'], [/VELAS/i, 'c_candles'], [/CURSOR/i, 'cursor'], [/EMA CLOUD/i, 'cloud'], [/SMOOTH TRAIL|TRAIL/i, 'trail'], [/PIVOT/i, 'pin'], [/Support|Resistance|SOPORTE/i, 'layers'], [/IA Signals|SE.ALES|SIGNAL/i, 'bolt'], [/ESTRATEG/i, 'phone'], [/REGLAS|RULES/i, 'clipboard'], [/M[ÓO]DULOS/i, 'puzzle'], [/RESTABLECER/i, 'reset'], [/KEY|CLAVE/i, 'key'], [/ALERT/i, 'bell']];
  const groupIc = n => { const g = GROUP_ICONS.find(x => x[0].test(n)); return g && window.CCTI ? CCTI.svg(g[1], 14) + ' ' : ''; };
  const noEmo = s => window.CCTI ? CCTI.strip(s) : s; // sin emojis (también los que traen los scripts de Pine)
  const esc = s => noEmo(String(s == null ? '' : s)).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const UNITS = [['m', 'Minutos', 1, 59], ['h', 'Horas', 1, 24], ['d', 'Días', 1, 366], ['w', 'Semanas', 1, 52], ['M', 'Meses', 1, 12]];
  const SRC_LABEL = {open: 'Apertura (open)', high: 'Máximo (high)', low: 'Mínimo (low)', close: 'Cierre (close)', hl2: 'hl2', hlc3: 'hlc3', ohlc4: 'ohlc4', hlcc4: 'hlcc4', volume: 'Volumen'};
  const hexOf = v => { const m = /^#?([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/.exec(String(v || '')); return m ? {hex: '#' + m[1].toLowerCase(), op: m[2] ? Math.round(parseInt(m[2], 16) / 255 * 100) : 100} : {hex: '#2962ff', op: 100}; };
  const joinHex = (hex, op) => op >= 100 ? hex : hex + Math.round(op / 100 * 255).toString(16).padStart(2, '0');
  const opa = () => (root && root.CCTOpa) || null; // control de opacidad de toda la app (vx-opa.js)
  let dlg = null;

  /* cancel: cerrar SIN aceptar → si hubo vista previa en vivo, se regresa todo como estaba */
  function close(cancel = true) { if (dlg) { const d = dlg; dlg = null; document.removeEventListener('keydown', d.onKey, true); clearTimeout(d.pvT); d.el.classList.add('cfg-closing'); setTimeout(() => d.el.remove(), 160); if (cancel && d.cfg.onCancel) try { d.cfg.onCancel(); } catch (e) {} } }

  function groupItems(inputs) { // grupos en orden de aparición; sin grupo primero
    const names = [], by = new Map();
    for (const i of inputs) { const g = i.group || ''; if (!by.has(g)) { by.set(g, []); names.push(g); } by.get(g).push(i); }
    names.sort((a, b) => (a === '' ? -1 : 0) - (b === '' ? -1 : 0));
    return names.map(n => ({name: n, rows: rowsOf(by.get(n))}));
  }
  function rowsOf(items) { // las entradas con el mismo «inline» consecutivas comparten fila
    const rows = [];
    for (const i of items) { const last = rows[rows.length - 1]; if (i.inline && last && last[0].inline === i.inline) last.push(i); else rows.push([i]); }
    return rows;
  }

  function cell(i, v, near) { // near: el color de su grupo (pinta la regla de una opacidad suelta) · i.opa: opacidad que va en otro ajuste (opaDe) y sale dentro de la paleta de este color
    const id = 'cfg_' + i.key, tip = i.tooltip ? `<span class="cfg-tip-btn" data-tip="${esc(i.tooltip)}" title="${esc(i.tooltip)}" tabindex="0">i</span>` : '', lab = i.title ? `<label for="${id}" class="cfg-lab">${esc(i.title)}</label>` : '';
    let ctl;
    if (i.type === 'bool') return `<div class="cfg-cell cfg-bool"><input type="checkbox" class="toggle" id="${id}" data-k="${i.key}" data-t="bool" ${v ? 'checked' : ''}>${lab}${tip}</div>`;
    if (i.type === 'color') { const c = hexOf(v), q = i.opa; ctl = opa().swatch(q ? {v: q.v, min: q.min, max: q.max, c: c.hex, label: 'Opacidad', attrs: `data-k="${q.key}" data-t="int"`} : {v: i.noOp ? null : c.op, c: c.hex, attrs: `data-k="${i.key}" data-t="color" data-part="o"`}, `id="${id}" data-k="${i.key}" data-t="color" data-part="c"`); }
    else if (i.type === 'source') ctl = `<select id="${id}" data-k="${i.key}" data-t="source">${(i.options || []).map(o => `<option value="${esc(o)}" ${o === v ? 'selected' : ''}>${esc(SRC_LABEL[o] || o)}</option>`).join('')}</select>`;
    else if (i.options && i.options.length) ctl = `<select id="${id}" data-k="${i.key}" data-t="${i.type}">${i.options.map(o => `<option value="${esc(o)}" ${String(o) === String(v) ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
    else if (i.type === 'time') { const d = Number.isFinite(+v) ? new Date(+v).toISOString().slice(0, 16) : ''; ctl = `<input type="datetime-local" id="${id}" data-k="${i.key}" data-t="time" value="${d}">`; }
    else if (opa() && opa().match(i, v)) ctl = opa().chip(Object.assign(opa().match(i, v), {v, id, c: near && near.hex, label: i.title, attrs: `data-k="${i.key}" data-t="${i.type}"`}));
    else if (i.type === 'int' || i.type === 'float') ctl = `<input type="number" id="${id}" data-k="${i.key}" data-t="${i.type}" value="${esc(v)}" ${i.min != null ? `min="${i.min}"` : ''} ${i.max != null ? `max="${i.max}"` : ''} step="${i.step || (i.type === 'int' ? 1 : 'any')}">`;
    else ctl = `<input type="text" id="${id}" data-k="${i.key}" data-t="${i.type}" value="${esc(v)}">`;
    return `<div class="cfg-cell">${lab}${ctl}${tip}</div>`;
  }

  function inputsTab(cfg, vals) {
    if (!cfg.inputs.length) return '<p class="cfg-empty">Este script no tiene parámetros configurables.</p>';
    const near = i => { const l = cfg.inputs.filter(x => (x.group || '') === (i.group || '')), at = l.indexOf(i), c = l.slice(0, at).reverse().concat(l.slice(at)).find(x => x.type === 'color'); return c ? {key: c.key, hex: hexOf(vals[c.key]).hex} : null; };
    const con = new Map(cfg.inputs.filter(x => x.opaDe).map(x => [x.opaDe, {key: x.key, v: vals[x.key], min: x.min, max: x.max}]));
    return groupItems(cfg.inputs.filter(x => !x.opaDe)).map(g => `<section class="cfg-sec">${g.name ? `<h4>${groupIc(g.name)}${esc(g.name)}</h4>` : ''}${g.rows.map(r => `<div class="cfg-row ${r.length > 1 ? 'inline' : ''}">${r.map(i => cell(con.has(i.key) ? Object.assign({}, i, {opa: con.get(i.key)}) : i, vals[i.key], near(i))).join('')}</div>`).join('')}</section>`).join('');
  }

  const TYPES = [['line', 'Línea'], ['stepline', 'Escalón'], ['linebr', 'Línea con saltos'], ['histogram', 'Histograma'], ['columns', 'Columnas'], ['area', 'Área'], ['circles', 'Círculos'], ['cross', 'Cruces']];
  const DASHES = [['solid', 'Continua'], ['dashed', 'Rayas'], ['dotted', 'Puntos']];
  const SIZES = [['tiny', 'Diminuto'], ['small', 'Pequeño'], ['normal', 'Normal'], ['large', 'Grande'], ['huge', 'Enorme'], ['auto', 'Auto']];
  const sel = (key, prop, opts, cur, title) => `<select data-sk="${key}" data-sp="${prop}" title="${title}">${opts.map(([v, l]) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
  function styleTab(cfg, st) {
    const out = [], g = (grp, key) => ((st[grp] || {})[key]) || {};
    const row = (key, label, ctls, on) => `<div class="cfg-row sty"><div class="cfg-cell cfg-bool"><input type="checkbox" class="toggle" data-sk="${key}" data-sp="on" ${on !== false ? 'checked' : ''} id="s_${key}"><label for="s_${key}" class="cfg-lab">${esc(label)}</label></div><div class="cfg-ctls">${ctls}</div></div>`;
    const colorCtl = (key, hex, op, dyn, prop = 'color', tip = 'Color') => (dyn ? '<span class="cfg-dyn" title="El script cambia este color según las condiciones; si eliges uno aquí, reemplaza todos">dinámico</span>' : '') + opa().swatch({v: op, c: hex, label: 'Opacidad', attrs: `data-sk="${key}" data-sp="${prop === 'color' ? 'op' : 'top'}"`}, `data-sk="${key}" data-sp="${prop}" title="${tip}"`);
    const widthCtl = (key, w) => sel(key, 'lw', [1, 2, 3, 4, 5, 6].map(n => [n, n + ' px']), w, 'Grosor');
    if (cfg.plots.length) {
      out.push('<section class="cfg-sec"><h4>Líneas y gráficos</h4>');
      for (const p of cfg.plots) { const k = 'plots.' + p.key, o = g('plots', p.key), c = hexOf(o.color || p.color); out.push(row(k, p.title, colorCtl(k, c.hex, o.op != null ? o.op : c.op, p.dynamic && !o.color) + sel(k, 'type', TYPES, o.type || p.type, 'Tipo de gráfico') + sel(k, 'dash', DASHES, o.dash || p.dash, 'Estilo de línea') + widthCtl(k, o.lw || p.lw), o.on)); }
      out.push('</section>');
    }
    if (cfg.fills && cfg.fills.length) {
      out.push('<section class="cfg-sec"><h4>Rellenos</h4>');
      for (const f of cfg.fills) { const k = 'fills.' + f.key, o = g('fills', f.key), c = hexOf(o.color || f.color); out.push(row(k, f.title, colorCtl(k, c.hex, o.op != null ? o.op : c.op, f.dynamic && !o.color), o.on)); }
      out.push('</section>');
    }
    if (cfg.hlines.length) {
      out.push('<section class="cfg-sec"><h4>Líneas horizontales</h4>');
      for (const h of cfg.hlines) { const k = 'hlines.' + h.key, o = g('hlines', h.key), c = hexOf(o.color || h.color); out.push(row(k, h.title || ('Nivel ' + h.price), colorCtl(k, c.hex, o.op != null ? o.op : c.op, false) + sel(k, 'dash', DASHES, o.dash || h.dash, 'Estilo de línea') + widthCtl(k, o.lw || h.lw), o.on)); }
      out.push('</section>');
    }
    if (cfg.shapes.length) {
      out.push('<section class="cfg-sec"><h4>Formas y marcas</h4>');
      for (const x of cfg.shapes) { const k = 'shapes.' + x.key, o = g('shapes', x.key), c = hexOf(o.color || x.color), t = hexOf(o.tcolor || x.tcolor); out.push(row(k, x.title || 'Forma ' + x.key, colorCtl(k, c.hex, o.op != null ? o.op : c.op, false, 'color', 'Color de la forma') + colorCtl(k, t.hex, t.op, false, 'tcolor', 'Color del texto') + sel(k, 'size', SIZES, o.size || x.size, 'Tamaño'), o.on)); }
      out.push('</section>');
    }
    const objs = cfg.objects.filter(x => x.count > 0);
    if (objs.length) { out.push('<section class="cfg-sec"><h4>Objetos dibujados por el script</h4>'); for (const x of objs) out.push(row('objs.' + x.key, `${x.label} (${x.count})`, '', (st.objs || {})[x.key] && st.objs[x.key].on)); out.push('</section>'); }
    if (cfg.plots.length || cfg.hlines.length) {
      const G = g('general', 'g');
      out.push(`<section class="cfg-sec"><h4>Escala y leyenda</h4><div class="cfg-row sty"><label class="cfg-lab">Precisión (decimales)</label><div class="cfg-ctls"><select data-sk="general.g" data-sp="prec"><option value="">Por defecto</option>${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(n => `<option value="${n}" ${G.prec === n ? 'selected' : ''}>${n}</option>`).join('')}</select></div></div><div class="cfg-row sty"><div class="cfg-cell cfg-bool"><input type="checkbox" class="toggle" id="s_vals" data-sk="general.g" data-sp="vals" ${G.vals !== false ? 'checked' : ''}><label for="s_vals" class="cfg-lab">Mostrar valores en la leyenda</label></div></div></section>`);
    }
    return out.length ? out.join('') : '<p class="cfg-empty">Este script no dibuja nada que se pueda ajustar aquí.</p>';
  }

  function visTab(vis) {
    return '<section class="cfg-sec"><h4>Mostrar en estas temporalidades</h4>' + UNITS.map(([u, name, lo, hi]) => {
      const v = (vis || {})[u] || {}, on = v.on !== false;
      return `<div class="cfg-row sty"><div class="cfg-cell cfg-bool"><input type="checkbox" class="toggle" id="v_${u}" data-vu="${u}" data-vp="on" ${on ? 'checked' : ''}><label for="v_${u}" class="cfg-lab">${name}</label></div><div class="cfg-cell"><input type="number" data-vu="${u}" data-vp="min" min="${lo}" max="${hi}" value="${v.min != null ? v.min : lo}"><span class="cfg-dash">—</span><input type="number" data-vu="${u}" data-vp="max" min="${lo}" max="${hi}" value="${v.max != null ? v.max : hi}"></div></div>`;
    }).join('') + '</section>';
  }

  function open(cfg) {
    close();
    const vals = {}; for (const i of cfg.inputs) vals[i.key] = cfg.values && cfg.values[i.key] !== undefined ? cfg.values[i.key] : i.value;
    const st = JSON.parse(JSON.stringify(cfg.style || {})), vis = JSON.parse(JSON.stringify(cfg.vis || {}));
    const el = document.createElement('div'); el.className = 'cfg-overlay' + (cfg.onPreview ? ' cfg-live' : '');
    el.innerHTML = `<div class="cfg-dlg" role="dialog" aria-modal="true" aria-label="Configuración"><div class="cfg-head"><strong>${esc(cfg.title)}</strong><button class="cfg-x" aria-label="Cerrar">✕</button></div>
      <div class="cfg-tabs">${[['in', 'Entradas de datos'], ['st', 'Estilo'], ['vi', 'Visibilidad']].filter(t => !cfg.tabs || cfg.tabs.includes(t[0])).map((t, k) => `<button data-tab="${t[0]}" class="${k ? '' : 'on'}">${t[1]}</button>`).join('')}</div>
      ${cfg.note ? `<p class="cfg-note">${esc(cfg.note)}</p>` : ''}<div class="cfg-body"></div><div class="cfg-foot"><button class="cfg-btn ghost" data-act="reset">Por defecto</button><span class="cfg-sp"></span><button class="cfg-btn" data-act="cancel">Cancelar</button><button class="cfg-btn cfg-ok" data-act="ok">Aceptar</button></div></div>`;
    document.body.appendChild(el);
    let tab = (cfg.tabs && cfg.tabs[0]) || 'in'; const body = el.querySelector('.cfg-body');
    const draw = () => { body.innerHTML = tab === 'in' ? inputsTab(cfg, vals) : tab === 'st' ? styleTab(cfg, st) : visTab(vis); body.scrollTop = 0; el.querySelectorAll('.cfg-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === tab)); };
    const setPath = (path, prop, v) => { const [grp, key] = path.split('.'); st[grp] = st[grp] || {}; st[grp][key] = st[grp][key] || {}; st[grp][key][prop] = v; };
    const onEdit = e => {
      const t = e.target;
      if (t.dataset.k !== undefined) { // entrada de datos
        const k = t.dataset.k, ty = t.dataset.t;
        if (ty === 'bool') vals[k] = t.checked;
        else if (ty === 'time') { const ms = Date.parse(t.value + ':00Z'); if (Number.isFinite(ms)) vals[k] = ms; }
        else if (ty === 'int' || ty === 'float') { const n = t.value === '' ? null : +t.value; if (n !== null && Number.isFinite(n)) vals[k] = ty === 'int' ? Math.round(n) : n; }
        else if (ty === 'color') { const c = hexOf(vals[k]); const hex = t.dataset.part === 'c' ? t.value : c.hex, op = t.dataset.part === 'o' ? +t.value : c.op; vals[k] = joinHex(hex, op); }
        else vals[k] = t.value;
      } else if (t.dataset.sk !== undefined) { // estilo
        const pr = t.dataset.sp, path = t.dataset.sk;
        if (pr === 'on' || pr === 'vals') setPath(path, pr, t.checked);
        else if (pr === 'lw') setPath(path, 'lw', +t.value);
        else if (pr === 'prec') { const [gp, ky] = path.split('.'); st[gp] = st[gp] || {}; st[gp][ky] = st[gp][ky] || {}; if (t.value === '') delete st[gp][ky].prec; else st[gp][ky].prec = +t.value; }
        else if (pr === 'type' || pr === 'dash' || pr === 'size') setPath(path, pr, t.value);
        else if (pr === 'tcolor' || pr === 'top') { const q = p => el.querySelector(`[data-sk="${path}"][data-sp="${p}"]`), a = q('top'); setPath(path, 'tcolor', joinHex(q('tcolor').value, a ? +a.value : 100)); }
        else if (pr === 'color' || pr === 'op') {
          const cEl = el.querySelector(`[data-sk="${path}"][data-sp="color"]`), oEl = el.querySelector(`[data-sk="${path}"][data-sp="op"]`), op = oEl ? +oEl.value : 100;
          setPath(path, 'color', joinHex(cEl.value, op)); setPath(path, 'op', op);
        }
      } else if (t.dataset.vu !== undefined) { // visibilidad
        const u = t.dataset.vu, p = t.dataset.vp; vis[u] = vis[u] || {}; vis[u][p] = p === 'on' ? t.checked : +t.value;
      }
    };
    const result = () => {
      const changed = {}; for (const i of cfg.inputs) if (JSON.stringify(vals[i.key]) !== JSON.stringify(i.def)) changed[i.key] = vals[i.key];
      const clean = o => { const r = {}; for (const g of Object.keys(o)) { const m = {}; for (const k of Object.keys(o[g] || {})) if (Object.keys(o[g][k]).length) m[k] = o[g][k]; if (Object.keys(m).length) r[g] = m; } return r; };
      const visClean = {}; for (const u of Object.keys(vis)) { const v = vis[u], d = UNITS.find(x => x[0] === u); if (v.on === false || (v.min != null && v.min !== d[2]) || (v.max != null && v.max !== d[3])) visClean[u] = v; }
      return JSON.parse(JSON.stringify({inputs: changed, style: clean(st), vis: visClean}));
    };
    // vista previa en vivo: cada cambio se ve en el gráfico detrás de la ventana; «Aceptar» lo guarda y «Cancelar» lo regresa
    const preview = () => { if (!cfg.onPreview || !dlg) return; dlg.touched = true; clearTimeout(dlg.pvT); dlg.pvT = setTimeout(() => { if (dlg && dlg.el === el) try { cfg.onPreview(result()); } catch (e) {} }, 140); };
    /* Un color o su opacidad se aplica en el siguiente cuadro: el gráfico lo sigue mientras se arrastra (vx-live.js). Lo demás espera a que se termine de escribir */
    const now = () => { if (!cfg.onPreview || !dlg || dlg.pvR) return; dlg.touched = true; clearTimeout(dlg.pvT); dlg.pvR = requestAnimationFrame(() => { if (dlg && dlg.el === el) { dlg.pvR = 0; try { cfg.onPreview(result()); } catch (e) {} } }); };
    const edit = e => { onEdit(e); if (/^(color|range)$/.test(e.target.type)) now(); else preview(); };
    el.addEventListener('input', edit); el.addEventListener('change', edit);
    el.addEventListener('click', e => {
      const t = e.target;
      if (t === el || t.closest('.cfg-x') || t.dataset.act === 'cancel') return close();
      if (t.dataset.tab) { tab = t.dataset.tab; draw(); return; }
      if (t.classList.contains('cfg-tip-btn')) { const row = t.closest('.cfg-row'); let tp = row.nextElementSibling; if (tp && tp.classList.contains('cfg-tip')) tp.remove(); else { tp = document.createElement('div'); tp.className = 'cfg-tip'; tp.textContent = t.dataset.tip; row.after(tp); } return; }
      if (t.dataset.act === 'reset') { for (const i of cfg.inputs) vals[i.key] = i.def; for (const k of Object.keys(st)) delete st[k]; for (const k of Object.keys(vis)) delete vis[k]; draw(); preview(); return; }
      if (t.dataset.act === 'ok') { const r = result(); close(false); cfg.onApply(r); }
    });
    const onKey = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', onKey, true); dlg = {el, onKey, cfg, pvT: 0, result}; draw();
    if (cfg.onPreview) movable(el);
  }
  /* La ventana se mueve arrastrando su título (ratón o dedo); recuerda dónde la dejaste para la próxima */
  const POS = 'cct_cfg_pos_v1';
  function movable(el) {
    const box = el.querySelector('.cfg-dlg'), head = el.querySelector('.cfg-head'); if (!box || !head) return;
    let off = {x: 0, y: 0}; try { const p = JSON.parse(localStorage.getItem(POS) || 'null'); if (p && isFinite(p.x) && isFinite(p.y)) off = p; } catch (e) {}
    const clamp = () => { box.style.transform = ''; const r = box.getBoundingClientRect(), m = 40; // siempre queda a la vista
      off.x = Math.max(-r.left - r.width + m * 3, Math.min(innerWidth - r.right + r.width - m * 3, off.x)); off.y = Math.max(-r.top, Math.min(innerHeight - r.top - m, off.y));
      box.style.transform = `translate(${off.x}px,${off.y}px)`; };
    if (vxW() > 640) requestAnimationFrame(() => { box.style.animation = 'none'; clamp(); });
    let d = null;
    head.addEventListener('pointerdown', e => { if (e.target.closest('button') || vxW() <= 640 || e.button > 0) return; d = {x: e.clientX - off.x, y: e.clientY - off.y}; el.classList.add('cfg-moving'); try { head.setPointerCapture(e.pointerId); } catch (er) {} e.preventDefault(); });
    head.addEventListener('pointermove', e => { if (!d) return; off = {x: e.clientX - d.x, y: e.clientY - d.y}; box.style.transform = `translate(${off.x}px,${off.y}px)`; });
    const end = () => { if (!d) return; d = null; el.classList.remove('cfg-moving'); clamp(); try { localStorage.setItem(POS, JSON.stringify(off)); } catch (e) {} };
    head.addEventListener('pointerup', end); head.addEventListener('pointercancel', end);
    head.addEventListener('dblclick', e => { if (e.target.closest('button')) return; off = {x: 0, y: 0}; box.style.transform = ''; try { localStorage.removeItem(POS); } catch (er) {} }); // doble clic: vuelve al centro
  }
  /* Llegó un cambio de la cuenta con la ventana abierta: lo que estás probando se vuelve a aplicar encima */
  const sync = () => { if (dlg && dlg.touched && dlg.result) try { dlg.cfg.onPreview(dlg.result()); } catch (e) {} };
  const api = {open, close, sync, UNITS, hexOf, joinHex};
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.CCTSettings = api;
})(typeof self !== 'undefined' ? self : this);
