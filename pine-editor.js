/* VORTEX · Editor de código de indicadores (Pine Script), en la barra derecha.
   - Se ve el código de cualquier indicador con Pine (los comunes salen de pine-std.js) y se modifica en vivo: cada cambio se prueba y se ve en el gráfico sin guardarlo.
   - Los que vienen con VORTEX se abren de solo lectura: para cambiarlos se hace una copia tuya (que ocupa su lugar en el gráfico).
   - Los Nova Nexus no se abren nunca: la regla vive en app.js (codeOk) y aquí se vuelve a comprobar.
   - IA: crea, mejora, corrige y explica; sus cambios llegan marcados para aceptarlos o descartarlos.
   Motor del editor: CodeMirror 6 (vendor/cm6.js, MIT), se descarga la primera vez que se abre. */
(function (root, factory) { const a = factory(root); if (typeof module === 'object' && module.exports) module.exports = a; else { root.CCTCode = a; } })(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';
  /* ───────── Lenguaje: palabras de Pine y ayudas cortas ───────── */
  const KW = new Set('if else for while switch to by in and or not var varip import export type enum method true false na break continue'.split(' ')), TY = new Set('int float bool string color series simple input const line label box table array matrix map void'.split(' '));
  const VARS = 'open high low close volume time time_close hl2 hlc3 ohlc4 hlcc4 bar_index last_bar_index n timenow year month dayofmonth dayofweek hour minute second'.split(' ');
  const CONST = ('barstate.isfirst barstate.islast barstate.isconfirmed barstate.isrealtime barstate.ishistory syminfo.ticker syminfo.tickerid syminfo.mintick timeframe.period timeframe.isintraday timeframe.isdaily ta.tr ta.vwap ta.obv math.pi '
    + 'aqua black blue fuchsia gray green lime maroon navy olive orange purple red silver teal white yellow'.split(' ').map(x => 'color.' + x).join(' ') + ' '
    + 'triangleup triangledown arrowup arrowdown circle cross diamond flag labelup labeldown square xcross'.split(' ').map(x => 'shape.' + x).join(' ') + ' '
    + 'abovebar belowbar top bottom absolute'.split(' ').map(x => 'location.' + x).join(' ') + ' ' + 'tiny small normal large huge auto'.split(' ').map(x => 'size.' + x).join(' ') + ' '
    + 'style_line style_linebr style_stepline style_histogram style_columns style_area style_circles style_cross'.split(' ').map(x => 'plot.' + x).join(' ') + ' hline.style_dashed hline.style_dotted hline.style_solid line.style_solid line.style_dashed line.style_dotted extend.none extend.left extend.right extend.both display.none display.all '
    + 'top_right top_left bottom_right bottom_left middle_center top_center'.split(' ').map(x => 'position.' + x).join(' ')).split(' ');
  const DOC = {
    indicator: ['indicator("Nombre", overlay=true)', 'Nombre del indicador. overlay=true lo pone sobre las velas; false, en un panel aparte.'], plot: ['plot(serie, "Título", color, grosor)', 'Dibuja una línea con un valor por vela.'], plotshape: ['plotshape(condición, "Título", shape.triangleup, location.belowbar, color)', 'Pone una marca en las velas donde se cumple la condición.'],
    plotchar: ['plotchar(condición, "Título", "★", location.abovebar, color)', 'Pone un carácter en las velas donde se cumple la condición.'], bgcolor: ['bgcolor(color)', 'Pinta el fondo de la vela. Con na no pinta.'], barcolor: ['barcolor(color)', 'Cambia el color de la vela.'], hline: ['hline(precio, "Título", color)', 'Línea horizontal fija.'], fill: ['fill(plot1, plot2, color)', 'Rellena el espacio entre dos líneas.'],
    'input.int': ['input.int(14, "Período", minval=1)', 'Número entero que se cambia desde Ajustes.'], 'input.float': ['input.float(2.0, "Factor", step=0.1)', 'Número con decimales que se cambia desde Ajustes.'], 'input.bool': ['input.bool(true, "Mostrar")', 'Interruptor en Ajustes.'], 'input.color': ['input.color(color.aqua, "Color")', 'Color que se elige en Ajustes.'], 'input.string': ['input.string("A", "Modo", options=["A", "B"])', 'Lista de opciones en Ajustes.'], 'input.source': ['input.source(close, "Fuente")', 'Elige el dato: cierre, apertura, hl2…'],
    'ta.sma': ['ta.sma(serie, velas)', 'Media móvil simple.'], 'ta.ema': ['ta.ema(serie, velas)', 'Media móvil exponencial: pesa más lo reciente.'], 'ta.rma': ['ta.rma(serie, velas)', 'Media suavizada que usan RSI y ATR.'], 'ta.wma': ['ta.wma(serie, velas)', 'Media móvil ponderada.'], 'ta.hma': ['ta.hma(serie, velas)', 'Media de Hull: suave y con poco retraso.'], 'ta.vwma': ['ta.vwma(serie, velas)', 'Media ponderada por volumen.'],
    'ta.rsi': ['ta.rsi(serie, velas)', 'RSI, de 0 a 100.'], 'ta.macd': ['[macd, senal, hist] = ta.macd(close, 12, 26, 9)', 'Devuelve tres series: MACD, señal e histograma.'], 'ta.stoch': ['ta.stoch(close, high, low, velas)', 'Posición del cierre dentro del rango, de 0 a 100.'], 'ta.atr': ['ta.atr(velas)', 'Rango medio: cuánto se mueve cada vela. Útil para stops.'], 'ta.bb': ['[media, sup, inf] = ta.bb(close, 20, 2.0)', 'Bandas de Bollinger.'], 'ta.kc': ['[media, sup, inf] = ta.kc(close, 20, 1.5)', 'Canales de Keltner.'],
    'ta.supertrend': ['[st, dir] = ta.supertrend(3.0, 10)', 'Supertrend. dir < 0 es alcista.'], 'ta.dmi': ['[masDI, menosDI, adx] = ta.dmi(14, 14)', 'Fuerza y dirección de la tendencia.'], 'ta.cci': ['ta.cci(serie, velas)', 'Distancia a la media; ±100 son extremos.'], 'ta.mfi': ['ta.mfi(hlc3, velas)', 'RSI con volumen.'], 'ta.sar': ['ta.sar(0.02, 0.02, 0.2)', 'Parabolic SAR.'],
    'ta.crossover': ['ta.crossover(a, b)', 'Verdadero en la vela en que a cruza hacia arriba a b.'], 'ta.crossunder': ['ta.crossunder(a, b)', 'Verdadero en la vela en que a cruza hacia abajo a b.'], 'ta.cross': ['ta.cross(a, b)', 'Verdadero si se cruzan en cualquier sentido.'], 'ta.highest': ['ta.highest(high, velas)', 'Valor más alto de las últimas velas.'], 'ta.lowest': ['ta.lowest(low, velas)', 'Valor más bajo de las últimas velas.'], 'ta.pivothigh': ['ta.pivothigh(izquierda, derecha)', 'Máximo local; se confirma «derecha» velas después.'], 'ta.pivotlow': ['ta.pivotlow(izquierda, derecha)', 'Mínimo local; se confirma «derecha» velas después.'],
    'ta.stdev': ['ta.stdev(serie, velas)', 'Desviación estándar.'], 'ta.change': ['ta.change(serie)', 'Diferencia con la vela anterior.'], 'ta.barssince': ['ta.barssince(condición)', 'Velas desde la última vez que se cumplió.'], 'ta.valuewhen': ['ta.valuewhen(condición, valor, 0)', 'Valor que tenía la última vez que se cumplió.'], 'ta.cum': ['ta.cum(serie)', 'Suma acumulada.'],
    'math.max': ['math.max(a, b)', 'El mayor.'], 'math.min': ['math.min(a, b)', 'El menor.'], 'math.abs': ['math.abs(x)', 'Valor sin signo.'], 'math.round': ['math.round(x, decimales)', 'Redondea.'], 'math.sum': ['math.sum(serie, velas)', 'Suma de las últimas velas.'], nz: ['nz(valor, 0)', 'Si está vacío (na), usa el segundo.'], na: ['na(valor)', 'Verdadero si está vacío.'],
    'color.new': ['color.new(color.red, 80)', 'El mismo color con transparencia, de 0 a 100.'], 'color.rgb': ['color.rgb(r, g, b, transparencia)', 'Color a medida.'], 'request.security': ['request.security(syminfo.tickerid, "240", close)', 'Trae el dato de otra temporalidad.'], 'label.new': ['label.new(bar_index, high, "Texto")', 'Etiqueta en el gráfico.'], 'line.new': ['line.new(x1, y1, x2, y2)', 'Línea entre dos puntos.'], 'box.new': ['box.new(izquierda, arriba, derecha, abajo)', 'Caja: zonas, rangos.'], 'table.new': ['table.new(position.top_right, 2, 3)', 'Tabla fija en una esquina.'], 'str.tostring': ['str.tostring(valor, "#.##")', 'Número a texto.'], alertcondition: ['alertcondition(condición, "Título", "Mensaje")', 'Condición para crear una alerta.'],
    close: ['close', 'Precio de cierre. close[1] es el de la vela anterior.'], open: ['open', 'Precio de apertura.'], high: ['high', 'Máximo de la vela.'], low: ['low', 'Mínimo de la vela.'], volume: ['volume', 'Volumen de la vela.'], hlc3: ['hlc3', '(máximo + mínimo + cierre) / 3.'], bar_index: ['bar_index', 'Número de la vela, desde 0.'], var: ['var x = 0', 'Conserva su valor de una vela a otra.']
  };
  const TPL = [
    ['Vacío', 'Solo lo indispensable', `//@version=5\nindicator("Mi indicador", overlay=true)\n\n`],
    ['Cruce de medias', 'Señales cuando la rápida cruza a la lenta', ''],
    ['Oscilador', 'RSI con zonas, en su propio panel', `//@version=5\nindicator("Mi oscilador", overlay=false)\nlen = input.int(14, "Período", minval=2)\nalto = input.int(70, "Sobrecompra")\nbajo = input.int(30, "Sobreventa")\n\nr = ta.rsi(close, len)\nplot(r, "RSI", r > alto ? color.red : r < bajo ? color.lime : color.aqua, 2)\nhline(alto, "Sobrecompra", color.gray)\nhline(bajo, "Sobreventa", color.gray)\nbgcolor(r > alto ? color.new(color.red, 90) : r < bajo ? color.new(color.lime, 90) : na)\n`],
    ['Stop con ATR', 'Línea que sigue al precio y cambia de lado', `//@version=5\nindicator("Mi stop ATR", overlay=true)\nlen = input.int(14, "Período ATR", minval=1)\nmult = input.float(2.5, "Multiplicador", minval=0.1, step=0.1)\n\n[stop, dir] = ta.supertrend(mult, len)\nplot(stop, "Stop", dir < 0 ? color.lime : color.red, 2)\nplotshape(dir < 0 and dir[1] > 0, "Compra", shape.triangleup, location.belowbar, color.lime, size=size.small)\nplotshape(dir > 0 and dir[1] < 0, "Venta", shape.triangledown, location.abovebar, color.red, size=size.small)\n`]
  ];

  /* ───────── Lógica pura (probada en tests/pine-editor.test.js) ───────── */
  const unsup = r => ((r && r.warnings) || []).filter(w => w.level === 'unsupported'), good = r => !!(r && r.ok && !unsup(r).length);
  function problems(res, lines, text) { // avisos del motor → [{line, sev, msg}] dentro del archivo
    const src = text ? text.split('\n') : null, L = n => { let k = Math.min(Math.max(1, n || 1), lines); while (src && k > 1 && !(src[k - 1] || '').trim()) k--; return k; }; /* «línea vacía» = lo que falta está en la de arriba */ if (!res) return [];
    if (!res.ok) return [{line: L(res.error && res.error.line), sev: 'error', msg: (res.error && res.error.msg) || 'Error desconocido', exact: !!(res.error && res.error.line)}];
    return (res.warnings || []).filter(w => w.line && (w.level === 'unsupported' || w.level === 'fix')).slice(0, 40).map(w => ({line: L(w.line), sev: w.level === 'unsupported' ? 'warning' : 'info', msg: w.msg, exact: true}));
  }
  const RX_T = /((?:indicator|study|strategy)\s*\(\s*(?:title\s*=\s*)?)(["'])([^"']*)\2/;
  function forkCode(code, credit) { // copia tuya: mismo código, otro nombre, y con su autor y licencia arriba
    let c = code.replace(RX_T, (m, a, q, t) => `${a}${q}${t.replace(/\s*\(mi versión\)$/, '')} (mi versión)${q}`);
    return credit ? `// Basado en: ${credit}\n${c}` : c;
  }
  function locals(code) { // nombres que tú defines (para el autocompletado)
    const s = new Set(), rx = /(?:^|\n)[ \t]*(?:var(?:ip)?[ \t]+)?(?:(?:int|float|bool|string|color)[ \t]+)?([A-Za-z_]\w*)[ \t]*(?:\([^)\n]*\)[ \t]*=>|:?=(?!=))/g; let m;
    while ((m = rx.exec(code))) if (!KW.has(m[1])) s.add(m[1]); for (const t of code.matchAll(/\[([\w\s,]+)\]\s*=(?!=)/g)) t[1].split(',').forEach(x => { x = x.trim(); if (/^[A-Za-z_]\w*$/.test(x)) s.add(x); }); return [...s];
  }
  function token(st) { // colores del código
    if (st.eatSpace()) return null; if (st.match(/^\/\/@\w+.*/)) return 'meta'; if (st.match(/^\/\/.*/)) return 'comment';
    if (st.match(/^"(?:[^"\\]|\\.)*"?/) || st.match(/^'(?:[^'\\]|\\.)*'?/)) return 'string'; if (st.match(/^#[0-9a-fA-F]{6,8}\b/)) return 'atom'; if (st.match(/^\d*\.?\d+(?:e[+-]?\d+)?/i)) return 'number';
    const m = st.match(/^[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/);
    if (m) { const w = m[0], call = /^\s*\(/.test(st.string.slice(st.pos)), own = w.includes('.') || !!DOC[w]; if (KW.has(w) && !(w === 'na' && call)) return 'keyword'; if (TY.has(w) && !call) return 'typeName'; if (call) return own ? 'standardFunction' : 'function'; if (w.includes('.')) return 'atom'; if (VARS.includes(w)) return 'builtin'; return /^\s*=(?!=)/.test(st.string.slice(st.pos)) && !/^\s*$/.test(st.string.slice(0, st.pos - w.length)) ? 'propertyName' : 'variableName'; }
    if (st.match(/^(?:=>|:=|==|!=|<=|>=|[-+*/%]=?|[<>=?:])/)) return 'operator'; st.next(); return null;
  }
  const api = {problems, forkCode, locals, token, good, DOC, TPL, open: () => {}, show: () => {}};
  if (typeof document === 'undefined') return api;

  /* ───────── Pantalla ───────── */
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c])), $ = s => document.querySelector(s);
  const ic = (d, w) => `<svg viewBox="0 0 24 24" width="${w || 16}" height="${w || 16}" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {down: '<path d="m6 9 6 6 6-6"/>', plus: '<path d="M12 5v14M5 12h14"/>', more: '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>', send: '<path d="M12 19V5M6 11l6-6 6 6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', spark: '<path d="M12 3.5 13.9 9l5.6 2-5.6 2L12 18.5 10.100 13l-5.600-2 5.600-2z"/>', eye: '<path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="2.800"/>'};
  const H = () => root.CCT_codeHost, LLM = () => root.CCTLLM, DK = 'cct_code_v1', HK = 'cct_code_hist_v1';
  const rd = k => { try { return JSON.parse(localStorage.getItem(k)) || {}; } catch { return {}; } }, wr = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  let el = null, cm = null, M = null, loading = null, doc = null, res = null, seq = 0, tRun = 0, tSave = 0, busy = false, prop = null, say = null, hist = [], aiSeq = 0, opening = 0; const C = {};
  const store = rd(DK); store.drafts = store.drafts || {};
  const code = () => cm ? cm.state.doc.toString() : '', dirty = () => !!doc && !doc.ro && code() !== doc.base;
  const toast = t => H().toast(t);
  function persist() { clearTimeout(tSave); tSave = setTimeout(flush, 350); }
  function flush() { clearTimeout(tSave); if (!doc) return; const c = prop ? prop.before : code();
    if (!doc.ro && c !== doc.base) store.drafts[doc.key] = {code: c, title: H().title(c) || doc.title, from: doc.from || '', at: Date.now(), isNew: !doc.saved}; else delete store.drafts[doc.key];
    const ks = Object.keys(store.drafts).sort((a, b) => store.drafts[b].at - store.drafts[a].at); ks.slice(12).forEach(k => delete store.drafts[k]); store.last = doc.key; wr(DK, store); }

  function frame() {
    el = document.getElementById('codeRoot'); if (!el || el.firstChild) return;
    el.innerHTML = `<div class="ce-top"><button type="button" class="ce-doc" data-ce="docs" aria-haspopup="true"><span id="ceName">Editor de código</span><i id="ceDot" hidden title="Cambios sin guardar"></i>${ic(IC.down, 14)}</button><button type="button" class="ce-i" data-ce="new" title="Nuevo indicador" aria-label="Nuevo indicador">${ic(IC.plus)}</button><button type="button" class="ce-i" data-ce="more" title="Más opciones" aria-label="Más opciones">${ic(IC.more)}</button><button type="button" class="ce-save" data-ce="save" title="Guardar (Ctrl+S)">Guardar</button></div>
      <div class="ce-bar" id="ceBar" hidden></div><div class="ce-ed" id="ceEd"><div class="ce-load">Abriendo el editor…</div></div>
      <div class="ce-st" id="ceSt" role="status"></div><div class="ce-say" id="ceSay" hidden></div>
      <div class="ce-ai"><div class="ce-chips" id="ceChips"></div><form id="ceForm">${ic(IC.spark, 17)}<textarea id="ceAsk" rows="1" aria-label="Pedirle a la IA" placeholder="Pide un cambio o un indicador…"></textarea><button type="submit" class="ce-send" aria-label="Enviar a la IA">${ic(IC.send)}</button></form></div>`;
    el.addEventListener('click', click); $('#ceForm').addEventListener('submit', e => { e.preventDefault(); ask(); });
    const a = $('#ceAsk'); a.addEventListener('input', () => { a.style.height = 'auto'; a.style.height = Math.min(120, a.scrollHeight) + 'px'; }); a.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } });
  }
  function engine() { return loading || (loading = new Promise((ok, bad) => { if (root.CM6) return ok(); const s = document.createElement('script'); s.src = 'vendor/cm6.js'; s.onload = ok; s.onerror = () => { loading = null; s.remove(); bad(Error('No se pudo abrir el editor. Revisa tu conexión.')); }; document.head.appendChild(s); }).then(() => { M = root.CM6; mount(); })); }
  function complete(cx) {
    const w = cx.matchBefore(/[A-Za-z_][\w.]*/); if (!w || (w.from === w.to && !cx.explicit)) return null; const ln = cx.state.doc.lineAt(cx.pos), pre = ln.text.slice(0, w.from - ln.from); if (/\/\//.test(pre) || ((pre.match(/"/g) || []).length % 2)) return null;
    if (!complete.base) { let f = []; try { f = root.CCTPine.supported(); } catch {} const inf = n => DOC[n] ? {detail: '', info: DOC[n][0] + '\n' + DOC[n][1]} : {};
      complete.base = f.filter(n => !/^(strategy|request\.(quandl|economic|financial|earnings|dividends|splits|seed|footprint))/.test(n)).map(n => Object.assign({label: n, type: 'function', boost: DOC[n] ? 3 : 0, apply: (v, c, from, to) => { const has = v.state.sliceDoc(to, to + 1) === '('; v.dispatch({changes: {from, to, insert: n + (has ? '' : '()')}, selection: {anchor: from + n.length + 1}}); }}, inf(n))).concat(VARS.map(n => Object.assign({label: n, type: 'variable', boost: 4}, inf(n))), CONST.map(n => ({label: n, type: 'constant'})), [...KW].map(n => ({label: n, type: 'keyword'}))); }
    const own = new Set(complete.base.map(o => o.label)); return {from: w.from, options: complete.base.concat(locals(cx.state.doc.toString()).filter(n => !own.has(n)).map(n => ({label: n, type: 'variable', boost: 6, detail: 'tuya'}))), validFor: /^[\w.]*$/};
  }
  const hover = () => M.hoverTooltip((v, pos) => { const ln = v.state.doc.lineAt(pos), rx = /[A-Za-z_]\w*(?:\.[A-Za-z_]\w*)*/g; let m; while ((m = rx.exec(ln.text))) { const a = ln.from + m.index, b = a + m[0].length; if (pos >= a && pos <= b) { const d = DOC[m[0]]; if (!d) return null; return {pos: a, end: b, above: true, create: () => { const n = document.createElement('div'); n.className = 'ce-tip'; n.innerHTML = `<code>${esc(d[0])}</code><span>${esc(d[1])}</span>`; return {dom: n}; }}; } } return null; }, {hoverTime: 350});
  const ES = {Find: 'Buscar', Replace: 'Reemplazar', next: 'siguiente', previous: 'anterior', all: 'todos', 'match case': 'mayúsculas', regexp: 'regex', 'by word': 'palabra', replace: 'reemplazar', 'replace all': 'reemplazar todo', close: 'cerrar', 'No diagnostics': 'Sin problemas', 'current match': 'actual', 'on line': 'en la línea', 'replaced match on line $': 'reemplazado en la línea $', 'replaced $ matches': '$ reemplazados', 'Deleted lines': 'Líneas quitadas'};
  function mount() {
    const t = M.tags; for (const k of ['ro', 'merge']) C[k] = new M.Compartment();
    const hl = M.HighlightStyle.define([{tag: t.comment, color: 'var(--ce-com)', fontStyle: 'italic'}, {tag: t.meta, color: 'var(--ce-com)'}, {tag: t.string, color: 'var(--ce-str)'}, {tag: [t.number, t.atom], color: 'var(--ce-num)'}, {tag: t.keyword, color: 'var(--ce-kw)', fontWeight: '600'}, {tag: t.typeName, color: 'var(--ce-kw)'}, {tag: t.standard(t.function(t.variableName)), color: 'var(--ce-fn)'}, {tag: t.function(t.variableName), color: 'var(--ce-own)'}, {tag: t.standard(t.variableName), color: 'var(--ce-var)'}, {tag: t.propertyName, color: 'var(--ce-arg)'}, {tag: t.operator, color: 'var(--ce-op)'}]);
    const lang = M.StreamLanguage.define({name: 'pine', token, languageData: {commentTokens: {line: '//'}, closeBrackets: {brackets: ['(', '[', '"', "'"]}}, tokenTable: {standardFunction: t.standard(t.function(t.variableName)), function: t.function(t.variableName), builtin: t.standard(t.variableName)}});
    C.ext = [M.lineNumbers(), M.lintGutter(), M.history(), M.drawSelection(), M.highlightActiveLine(), M.highlightActiveLineGutter(), M.bracketMatching(), M.closeBrackets(), M.indentUnit.of('    '), M.EditorState.tabSize.of(4), M.EditorState.phrases.of(ES), lang, M.syntaxHighlighting(hl), M.autocompletion({override: [complete], maxRenderedOptions: 60, icons: false}), M.highlightSelectionMatches(), M.search({top: true}), hover(),
      M.keymap.of([{key: 'Mod-s', preventDefault: true, run: () => { save(); return true; }}, {key: 'Mod-Enter', run: () => { check(0); return true; }}, ...M.closeBracketsKeymap, ...M.completionKeymap, ...M.searchKeymap, ...M.historyKeymap, ...M.defaultKeymap, M.indentWithTab]),
      C.ro.of([]), C.merge.of([]), M.EditorView.contentAttributes.of({'aria-label': 'Código del indicador', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false'}),
      M.EditorView.updateListener.of(u => { if (!u.docChanged || !doc) return; if (doc.ro && !opening) return; if (opening) return; persist(); head(); check(420); if (prop) setTimeout(propLeft, 0); })];
    $('#ceEd').innerHTML = ''; cm = new M.EditorView({parent: $('#ceEd'), state: M.EditorState.create({doc: '', extensions: C.ext})});
  }
  const roExt = on => on ? [M.EditorState.readOnly.of(true), M.EditorView.editable.of(false)] : [];
  function setText(t, ro) { opening++; cm.setState(M.EditorState.create({doc: t, extensions: C.ext})); cm.dispatch({effects: C.ro.reconfigure(roExt(ro))}); opening--; }

  /* ───────── Abrir, nuevo, copia, guardar ───────── */
  function go() { if (root.CCT_sideShow) root.CCT_sideShow(); if (root.CCT_switchView) root.CCT_switchView('codeView'); }
  async function open(ref, text) { // ref: 'std:rsi' | id del script | null (con text: indicador nuevo con ese código; sin nada: lo último que tenías)
    const my = ++open.seq; open.busy = true; frame(); go();
    try { await engine(); } catch (e) { $('#ceEd').innerHTML = `<div class="ce-load">${esc(e.message)}</div>`; return; } finally { open.busy = false; }
    if (my !== open.seq) return;
    if (!ref && text != null) { start({key: 'n' + Date.now().toString(36), title: H().title(text) || 'Indicador', base: '', isNew: true}, text); return; }
    if (!ref) { if (doc) { ui(); return; } ref = store.last; }
    const d = ref && store.drafts[ref]; if (d && d.isNew) { start({key: ref, title: d.title, base: '', from: d.from, isNew: true}, d.code); return; }
    const x = ref ? await H().load(ref) : null; if (my !== open.seq) return;
    if (!x) { if (ref && ref !== store.last) toast('El código de este indicador no está disponible'); if (!doc) start({key: 'n' + Date.now().toString(36), title: 'Mi indicador', base: H().example, isNew: true, idle: true}, H().example); return; }
    if (x.mine) start({key: ref, sid: ref, title: x.title, base: x.temp ? '' : x.code, saved: !x.temp}, d ? d.code : x.code); else start({key: ref, title: x.title, base: x.code, ro: true, credit: x.credit, ref}, x.code);
  }
  open.seq = 0;
  function start(d, text) { if (doc && cm) { if (prop) endProp(false, true); flush(); } aiSeq++; setBusy(false); doc = d; res = null; say = null; hist = []; setText(text, !!d.ro); store.last = d.key; persist(); ui(); check(0); }
  function fork(then) { // copia editable de uno de VORTEX; en el gráfico ocupa el lugar del original
    if (!doc || !doc.ro) return; const from = doc.ref, c = forkCode(code(), doc.credit); start({key: 'n' + Date.now().toString(36), title: H().title(c) || doc.title, base: '', from, isNew: true}, c); toast('Copia lista: ya puedes modificarla'); if (then) then(); else cm.focus();
  }
  function save() {
    if (!doc || !cm) return; if (doc.ro) { fork(); return; } if (prop) endProp(true);
    const c = code(); if (!c.trim()) { toast('El código está vacío'); return; } if (H().priv(H().title(c))) { toast('El nombre «Nova Nexus» está reservado: ponle otro en indicator("…")'); return; }
    if (doc.saved && doc.base && doc.base !== c) keep(doc.sid, doc.base);
    const id = H().save(doc.sid && H().exists(doc.sid) ? doc.sid : null, c); if (!id) return; delete store.drafts[doc.key]; Object.assign(doc, {sid: id, key: id, base: c, saved: true, isNew: false, idle: false, from: '', title: H().title(c) || doc.title}); flush(); ui();
    toast(res && !res.ok ? 'Guardado, aunque el código todavía tiene un error' : 'Guardado en Mis indicadores');
  }
  function keep(id, c) { const h = rd(HK), a = (h[id] || []).filter(v => v.code !== c); a.unshift({at: Date.now(), code: c}); h[id] = a.slice(0, 8); const ks = Object.keys(h).sort((x, y) => h[y][0].at - h[x][0].at); ks.slice(20).forEach(k => delete h[k]); while (!wr(HK, h)) { const k = Object.keys(h).sort((x, y) => h[x][0].at - h[y][0].at)[0]; if (!k) break; delete h[k]; } }
  function replaceAll(t) { cm.dispatch({changes: {from: 0, to: cm.state.doc.length, insert: t}}); }
  function discard() { if (!doc) return; if (prop) endProp(false); if (doc.saved) { replaceAll(doc.base); H().preview(doc.sid, null); flush(); ui(); return; } const k = doc.key; if (doc.sid) H().drop(doc.sid); doc = null; delete store.drafts[k]; delete store.last; wr(DK, store); open(); }

  /* ───────── Probar en vivo ───────── */
  function check(ms) { clearTimeout(tRun); const my = ++seq; tRun = setTimeout(async () => {
    const d = doc, c = code(); if (!d) return; if (!H().ready()) { st('Esperando las velas del gráfico…'); check(1500); return; }
    const r = await H().run(c, d.title); if (my !== seq || d !== doc) return; res = r;
    const ps = problems(r, cm.state.doc.lines, c); cm.dispatch(M.setDiagnostics(cm.state, ps.filter(p => p.exact).map(p => { const l = cm.state.doc.line(p.line), i = l.text.search(/\S/); return {from: l.from + Math.max(0, i), to: l.to, severity: p.sev, message: p.msg}; })));
    if (r && r.ok && !d.ro && !d.idle) { if (d.sid && !H().exists(d.sid)) d.sid = null; if (d.sid) { if (H().shown(d.sid)) H().preview(d.sid, c === d.base ? null : c, r); } else if (!d.noRoom) { d.sid = H().place(c, r, d.from); d.from = ''; if (!d.sid) d.noRoom = true; } }
    ui();
  }, ms); if (doc && doc.idle && code() !== doc.base) doc.idle = false; }

  /* ───────── Lo que se ve alrededor del código ───────── */
  const st = h => { const e = $('#ceSt'); if (e) e.innerHTML = h; };
  function head() { if (!doc || !el) return; $('#ceName').textContent = H().title(code()) || doc.title; const dt = dirty() && !doc.idle; $('#ceDot').hidden = !dt; const b = el.querySelector('.ce-save'); b.textContent = doc.ro ? 'Hacer mi copia' : 'Guardar'; b.disabled = !doc.ro && !dt && doc.saved; }
  function ui() {
    if (!doc || !el) return; head(); const bar = $('#ceBar');
    if (prop) { bar.hidden = false; bar.className = 'ce-bar ai'; bar.innerHTML = `<span><b>La IA propone cambios</b> · ya se ven en el gráfico</span><button type="button" data-ce="no">Descartar</button><button type="button" class="main" data-ce="yes">Aceptar</button>`; }
    else if (doc.ro) { bar.hidden = false; bar.className = 'ce-bar'; bar.innerHTML = `<span>Original de VORTEX, solo lectura. Haz tu copia para modificarlo.${doc.credit ? `<small>${esc(doc.credit)}</small>` : ''}</span>`; }
    else bar.hidden = true;
    const on = !doc.ro && doc.sid && H().shown(doc.sid), show = !doc.ro && !on && res && res.ok ? `<button type="button" data-ce="show">${ic(IC.eye, 14)} Ver en el gráfico</button>` : '';
    if (busy) st(`<i class="ce-spin"></i><span>${esc(busy)}</span>`);
    else if (!res) st('<span>Probando…</span>');
    else if (!res.ok) { const p = problems(res, cm.state.doc.lines, code())[0]; st(`<i class="bad"></i><button type="button" class="ce-err" data-ce="goto" data-l="${p.exact ? p.line : 0}">${p.exact ? `<b>Línea ${p.line}</b> · ` : ''}${esc(p.msg)}</button>`); }
    else { const u = unsup(res), n = (res.plots || []).length + (res.candles || []).length, s = (res.shapes || []).length; st(`<i class="${u.length ? 'mid' : 'ok'}"></i>${u.length ? `<button type="button" class="ce-err" data-ce="goto" data-l="${u[0].line || 0}">Funciona, con ${u.length} ${u.length === 1 ? 'parte' : 'partes'} sin soporte: ${esc(u[0].msg)}</button>` : `<span>Funciona · dibuja ${n} ${n === 1 ? 'línea' : 'líneas'}${s ? ` · ${s} ${s === 1 ? 'señal' : 'señales'}` : ''}${on ? (res.meta && res.meta.overlay ? ' · en vivo sobre las velas' : ' · en vivo en su panel') : ''}</span>`}${show}`); }
    const ch = busy ? [] : [...(res && !good(res) ? [['fix', 'Corregir con IA']] : []), ['explain', 'Explícamelo'], ['improve', 'Mejorarlo'], ['signals', 'Agregar señales']]; $('#ceChips').innerHTML = ch.map(([k, t]) => `<button type="button" data-ai="${k}" class="${k === 'fix' ? 'hot' : ''}">${t}</button>`).join('');
    const sy = $('#ceSay'); sy.hidden = !say; if (say) { sy.innerHTML = `<button type="button" class="ce-i" data-ce="hush" aria-label="Cerrar respuesta">${ic(IC.x, 14)}</button>${root.CCTAIUI && CCTAIUI.md ? CCTAIUI.md(say) : `<p>${esc(say)}</p>`}`; }
    const f = el.querySelector('.ce-send'); f.disabled = !!busy;
  }
  function menu(at, html) { closeMenu(); const m = document.createElement('div'); m.className = 'ce-menu'; m.id = 'ceMenu'; m.innerHTML = html; el.appendChild(m); m.style.top = (at.offsetTop + at.offsetHeight + 4) + 'px'; m.dataset.for = at.dataset.ce; (m.querySelector('button') || m).focus({preventScroll: true}); }
  const closeMenu = () => { const m = document.getElementById('ceMenu'); if (m) m.remove(); };
  document.addEventListener('pointerdown', e => { if (!e.target.closest('#ceMenu,[data-ce="docs"],[data-ce="new"],[data-ce="more"]')) closeMenu(); }); document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
  const row = (a, t, s, cls) => `<button type="button" ${a} class="${cls || ''}"><b>${esc(t)}</b>${s ? `<small>${esc(s)}</small>` : ''}</button>`;
  function click(e) {
    const ai = e.target.closest('[data-ai]'); if (ai) { quick(ai.dataset.ai); return; }
    const op = e.target.closest('[data-open]'); if (op) { closeMenu(); if (!doc || op.dataset.open !== doc.key) open(op.dataset.open); return; }
    const tp = e.target.closest('[data-tpl]'); if (tp) { closeMenu(); const t = TPL[+tp.dataset.tpl]; open(null, t[2] || H().example); return; }
    const vr = e.target.closest('[data-ver]'); if (vr) { closeMenu(); const v = (rd(HK)[doc.sid] || [])[+vr.dataset.ver]; if (v) { replaceAll(v.code); toast('Versión recuperada: guárdala si te convence'); } return; }
    const b = e.target.closest('[data-ce]'); if (!b) return; const a = b.dataset.ce, m = document.getElementById('ceMenu'); if (m && m.dataset.for === a) { closeMenu(); return; }
    if (a === 'docs') { flush(); const l = H().list(), mark = r => doc && doc.key === r ? 'cur' : '', dr = Object.entries(store.drafts).filter(([, d]) => d.isNew), sub = r => store.drafts[r] ? 'Con cambios sin guardar' : '', own = new Set(dr.map(([k]) => k)), on = l.on.filter(x => !/^ed/.test(x.ref) || l.mine.some(y => y.ref === x.ref)), seen = new Set(on.map(x => x.ref)), mine = l.mine.filter(x => !seen.has(x.ref) && !own.has(x.ref));
      menu(b, (dr.length ? `<em>Sin guardar</em>${dr.map(([k, d]) => row(`data-open="${esc(k)}"`, d.title, '', mark(k))).join('')}` : '') + `<em>En el gráfico</em>${on.map(x => row(`data-open="${esc(x.ref)}"`, x.title, sub(x.ref), mark(x.ref))).join('') || '<p>Ninguno con código para ver.</p>'}` + (mine.length ? `<em>Mis indicadores</em>${mine.map(x => row(`data-open="${esc(x.ref)}"`, x.title, sub(x.ref), mark(x.ref))).join('')}` : '')); }
    else if (a === 'new') menu(b, `<em>Nuevo indicador</em>${TPL.map((t, i) => row(`data-tpl="${i}"`, t[0], t[1])).join('')}${row('data-ce="file"', 'Abrir archivo', '.pine o .txt')}`);
    else if (a === 'more') { if (!doc) return; const h = doc.sid ? (rd(HK)[doc.sid] || []).length : 0, on = !doc.ro && doc.sid && H().shown(doc.sid); menu(b, (on ? row('data-ce="set"', 'Ajustes del indicador') + row('data-ce="hide"', 'Quitar del gráfico') : '') + (h ? row('data-ce="vers"', 'Versiones anteriores', h + (h === 1 ? ' guardada' : ' guardadas')) : '') + row('data-ce="find"', 'Buscar y reemplazar', 'Ctrl+F') + row('data-ce="copy"', 'Copiar código') + row('data-ce="dl"', 'Descargar .pine') + (!doc.ro && (dirty() || !doc.saved) ? row('data-ce="undoall"', doc.saved ? 'Volver a lo guardado' : 'Borrar este borrador', '', 'del') : '')); }
    else if (a === 'save') save(); else if (a === 'yes') endProp(true); else if (a === 'no') endProp(false);
    else if (a === 'hush') { say = null; ui(); }
    else if (a === 'goto') { const l = +b.dataset.l; if (l) { const q = cm.state.doc.line(Math.min(l, cm.state.doc.lines)); cm.dispatch({selection: {anchor: q.from + Math.max(0, q.text.search(/\S/))}, effects: M.EditorView.scrollIntoView(q.from, {y: 'center'})}); cm.focus(); } }
    else if (a === 'show') { doc.idle = false; doc.noRoom = false; if (doc.sid && H().exists(doc.sid)) { if (!H().toggle(doc.sid, true)) return; } check(0); }
    else { const at = el.querySelector('[data-ce="more"]'); closeMenu();
      if (a === 'vers') { const v = rd(HK)[doc.sid] || []; menu(at, `<em>Versiones anteriores</em>${v.map((x, i) => row(`data-ver="${i}"`, new Date(x.at).toLocaleString('es', {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'}), x.code.split('\n').length + ' líneas')).join('')}`); }
      else if (a === 'set') H().settings(doc.sid); else if (a === 'hide') { H().toggle(doc.sid, false); ui(); } else if (a === 'find') { M.openSearchPanel(cm); }
      else if (a === 'copy') navigator.clipboard.writeText(code()).then(() => toast('Código copiado'), () => toast('No se pudo copiar'));
      else if (a === 'dl') { const u = URL.createObjectURL(new Blob([code()], {type: 'text/plain'})), l = document.createElement('a'); l.href = u; l.download = (H().title(code()) || 'indicador').replace(/[^\p{L}\p{N} _.-]/gu, '').trim() + '.pine'; l.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
      else if (a === 'undoall') discard();
      else if (a === 'file') { const i = document.createElement('input'); i.type = 'file'; i.accept = '.pine,.txt,text/plain'; i.onchange = async () => { const f = i.files[0]; if (!f) return; if (f.size > H().maxBytes) { toast('Archivo demasiado grande (máx. 3 MB)'); return; } open(null, (await f.text()).replace(/\r\n?/g, '\n')); }; i.click(); } }
  }

  /* ───────── IA ───────── */
  const setBusy = t => { busy = t || false; if (cm && doc) cm.dispatch({effects: C.ro.reconfigure(roExt(!!busy || !!doc.ro))}); if (doc) ui(); };
  function allowed() { const P = root.CCTPlans; if (!P || P.can('aiLab')) return true; toast('La IA del editor se desbloquea con el plan Infinity'); P.open('infinity'); return false; }
  const sel = () => { const s = cm.state.selection.main; return s.empty ? '' : cm.state.sliceDoc(s.from, s.to).slice(0, 4000); };
  function quick(k) {
    if (busy || !doc) return; if (k === 'explain') { explain(''); return; }
    const p = problems(res, cm.state.doc.lines, code()); change(k === 'fix' ? `Corrige el código para que funcione. Problemas: ${p.map(x => `línea ${x.line}: ${x.msg}`).join('; ')}` : k === 'signals' ? 'Agrega señales de compra y venta claras con plotshape, basadas en lo que ya calcula, sin repetirlas en velas seguidas.' : 'Mejora este indicador sin cambiar su idea: parámetros editables con input, colores legibles, títulos claros y menos señales falsas si tiene señales. Explica cada mejora en una línea.');
  }
  function ask() { const a = $('#ceAsk'), q = a.value.trim(); if (!q || busy || !doc || !cm) return; if (!allowed()) return; a.value = ''; a.style.height = 'auto'; if (/^¿|\?$|^(qué|que|cómo|como|por qué|para qué|explica|explícame|cuál|dónde)\b/i.test(q) && !/(agrega|añade|cambia|pon|quita|crea|haz|corrige|mejora)/i.test(q)) explain(q); else change(q); }
  async function explain(q) {
    if (!allowed()) return; const my = ++aiSeq, s = sel(); say = null; setBusy('La IA está leyendo el código…');
    try { const r = await LLM().chat([{role: 'system', content: 'Explicas indicadores de Pine Script a un trader que no programa. Responde en español, claro y breve (máximo 130 palabras): qué mide, cómo se lee en el gráfico y cuándo engaña. Si preguntan algo concreto, responde solo eso. No escribas el código completo ni prometas resultados.'}, ...hist.slice(-4), {role: 'user', content: `Código:\n\`\`\`pine\n${code().slice(0, 24000)}\n\`\`\`\n${s ? `Fragmento seleccionado:\n\`\`\`pine\n${s}\n\`\`\`\n` : ''}${q || (s ? 'Explícame el fragmento seleccionado.' : 'Explícame este indicador.')}`}], {purpose: 'code', maxTokens: 700, temperature: .3, budget: 60000});
      if (my !== aiSeq) return; say = r.text; hist.push({role: 'user', content: q || 'Explícame este indicador.'}, {role: 'assistant', content: r.text.slice(0, 600)}); }
    catch (e) { if (my !== aiSeq) return; say = '**No pude consultar a la IA.** ' + LLM().friendly(e); }
    setBusy(false);
  }
  async function change(req) { // cambia (bloques) o crea (código completo), lo prueba en el motor y lo deja como propuesta
    if (!allowed()) return; if (doc.ro) { fork(() => change(req)); return; } if (prop) endProp(true);
    const my = ++aiSeq, base = code(), L = LLM(), U = root.CCTAIUI || {}, body = base.replace(/\/\/.*$/gm, '').replace(RX_T, '').replace(/[\s(),=]|overlay|true|false/g, ''), fresh = body.length < 4 || !!doc.idle, s = sel();
    let mode = body.length < 4 || /^(crea|créame|creame|haz(me)? un indicador|quiero un indicador|un indicador)/i.test(req) ? 'full' : 'patch', cur = base, next = '', expl = '', err = '', last = null; say = null; setBusy(mode === 'full' ? 'La IA está escribiendo el indicador…' : 'La IA está preparando el cambio…');
    const msgs = [{role: 'system', content: L.PINE_GUIDE + (U.supportedList ? U.supportedList() : '') + '\nIMPORTANTE: en tu explicación NO repitas el código; explica en 2-4 líneas qué cambiaste y cómo leerlo.' + (mode === 'patch' ? U.EDIT_SYS || '' : ' Entrega el código completo SOLO dentro del bloque ```pine.')}, ...hist.slice(-4), {role: 'user', content: (mode === 'patch' ? `Código actual:\n\`\`\`pine\n${base}\n\`\`\`\n${s ? `El usuario tiene seleccionado este fragmento:\n\`\`\`pine\n${s}\n\`\`\`\n` : ''}Cambio pedido: ` : 'Quiero este indicador: ') + req}];
    try { const end = Date.now() + 200000;
      for (let i = 0; i < 4; i++) {
        if (i && Date.now() > end - 20000) break; const r = await L.chat(msgs, {purpose: 'code', maxTokens: 4000, temperature: .2, budget: Math.max(25000, end - Date.now())}); if (my !== aiSeq) return;
        expl = L.stripCode(r.text.replace(/<{3,}\s*SEARCH[\s\S]*$/, '')) || expl; msgs.push({role: 'assistant', content: r.text}); let got = '';
        if (mode === 'patch') { const p = L.applyPatch(cur, r.text); if (p.applied && p.changed) got = p.code; else if (!p.found) { const f = L.extractCode(r.text); if (f && f !== cur) got = f; } } else { got = L.extractCode(r.text) || ''; if (got === base) got = ''; }
        if (!got) { if (i) mode = 'full'; msgs.push({role: 'user', content: mode === 'full' ? `No llegó ningún cambio. Devuelve el código COMPLETO ya con esto aplicado, en un bloque \`\`\`pine: ${req}` : `No encontré esas líneas. Copia las líneas EXACTAS del código y aplica: ${req}`}); setBusy('Ajustando el cambio…'); continue; }
        cur = next = got; last = await H().run(got, 'Editor'); if (my !== aiSeq) return; if (!last || good(last)) { err = ''; break; }
        err = last.ok ? unsup(last).map(w => `línea ${w.line}: ${w.msg}`).join('; ') : `${last.error.line ? 'línea ' + last.error.line + ': ' : ''}${last.error.msg}`; setBusy(`Corrigiendo un error (intento ${i + 2} de 4)…`);
        msgs.push({role: 'user', content: `El código falló en el motor de la app: «${err}». Usa solo funciones de la lista. Código actual:\n\`\`\`pine\n${got}\n\`\`\`\n${mode === 'patch' ? 'Corrígelo con bloques SEARCH/REPLACE.' : 'Devuélvelo corregido y completo en un bloque ```pine.'}`});
      } }
    catch (e) { if (my !== aiSeq) return; if (!next) { say = '**No pude consultar a la IA.** ' + L.friendly(e) + '\n\nTu código sigue igual.'; $('#ceAsk').value = $('#ceAsk').value || req; setBusy(false); return; } }
    if (!next || next === base) { say = 'No logré aplicar ese cambio y tu código sigue igual. Dímelo más concreto, por ejemplo: «cambia el período de la rápida a 12».'; setBusy(false); return; }
    say = (expl || 'Listo.') + (err ? `\n\n**Todavía tiene un problema:** ${err}` : ''); hist.push({role: 'user', content: req}, {role: 'assistant', content: expl.slice(0, 400) || 'Listo.'}); setBusy(false);
    if (fresh) { replaceAll(next); ui(); } else propose(base, next); // sobre una hoja en blanco no hay nada que comparar
  }
  function propose(before, next) {
    prop = {before}; replaceAll(next); const ctl = (type, act) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'ce-ck ' + type; b.textContent = type === 'accept' ? 'Aceptar' : 'Descartar'; b.onmousedown = act; return b; };
    cm.dispatch({effects: C.merge.reconfigure(M.unifiedMergeView({original: before, mergeControls: ctl, gutter: true, syntaxHighlightDeletions: true}))}); const k = M.getChunks(cm.state); if (k && k.chunks[0]) cm.dispatch({effects: M.EditorView.scrollIntoView(k.chunks[0].fromB, {y: 'start', yMargin: 60})}); ui();
  }
  function propLeft() { if (!prop) return; const k = M.getChunks(cm.state); if (k && !k.chunks.length) { prop = null; cm.dispatch({effects: C.merge.reconfigure([])}); flush(); ui(); } }
  function endProp(yes, quiet) { if (!prop) return; const p = prop; prop = null; cm.dispatch({effects: C.merge.reconfigure([])}); if (!yes) { replaceAll(p.before); if (!quiet) { say = null; } } flush(); if (!quiet) ui(); }

  addEventListener('pagehide', () => { if (doc && cm) flush(); });
  api.show = () => { if (!cm && !open.busy) open(); else if (doc && cm) ui(); };
  api.open = open; api._ = {cm: () => cm, doc: () => doc, res: () => res, code, set: t => replaceAll(t), prop: () => prop, save, change, explain};
  return api;
});
