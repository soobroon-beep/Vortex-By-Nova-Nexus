// Recorre VORTEX como una persona: abre cada sección y toca UNO POR UNO todos los controles visibles (incluidos los que aparecen después), con datos simulados y sin red.
// node tests/e2e/todos-los-botones.js <pc|tab|movil> <clasico|minimal|espacial> <salida.json> [claro] · falla si hay un error de JavaScript o la página se recarga sola
const go = require('./_vx.js'), fs = require('fs'), [kind = 'pc', style = 'clasico', out = '/tmp/crawl.json', light] = process.argv.slice(2);
const VP = {pc: {width: 1440, height: 860}, tab: {width: 820, height: 1180}, movil: {width: 390, height: 844}}[kind];
const VIEWS = (process.env.VIEWS || 'watchView newsView alertsView mapView screenerView botLabView lensView codeView aiView settingsView indicatorView chartView').split(' ');
const SKIP = /^(Iniciar sesión|Continuar con Google)/;
(async () => {
  const a = await go({vp: VP, kind, style, light: !!light}), p = a.page, R = [], errs = []; let cur = '';
  p.on('pageerror', e => errs.push({at: cur, e: e.message.slice(0, 200), st: String(e.stack || '').split('\n').slice(1, 4).join(' < ').slice(0, 260)}));
  p.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load|net::|CORS|WebSocket|ERR_/.test(m.text())) errs.push({at: cur, c: m.text().slice(0, 200)}); });
  p.on('dialog', d => { dialogs++; d.dismiss().catch(() => {}); }); let dialogs = 0;
  p.context().on('page', q => { popups++; q.close().catch(() => {}); }); let popups = 0;
  // Huella de lo que se ve y de lo guardado: si un toque no cambia NADA, el control es sospechoso
  await p.evaluate(() => {
    window.__sig = () => { const v = [...document.querySelectorAll('body *')], n = v.length; let h = 0; const add = s => { for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; };
      for (const e of v) { if (e.closest('#connection,.ab-val,.st-lbl,.ss-clock,#ssClock,.live-dot,.px-wrap')) continue; add(typeof e.className === 'string' ? e.className : ''); if (e.hidden) add('h'); if (e.open) add('o'); for (const k of ['aria-pressed', 'aria-expanded', 'aria-checked', 'aria-selected', 'disabled', 'style']) { const x = e.getAttribute(k); if (x) add(x.length < 200 ? x : x.length + ''); } if ('value' in e && typeof e.value === 'string') add(e.value.slice(0, 60)); if (e.checked) add('c'); }
      let ls = 0; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); ls += k.length + (localStorage[k] || '').length; } const st = [...document.querySelectorAll('body *')].reduce((s, e) => s + (e.scrollTop || 0) + (e.scrollLeft || 0), 0); const t = (document.body.innerText || '').replace(/[\d.,:%$+−-]+/g, '#'); add(t); const f = document.activeElement; add(f ? f.tagName + f.id : ''); return h + '|' + n + '|' + ls + '|' + Math.round(st); };
    window.__clip = 0; try { const w = navigator.clipboard && navigator.clipboard.writeText; if (navigator.clipboard) navigator.clipboard.writeText = t => { window.__clip++; return Promise.resolve(); }; } catch {}
    window.__key = e => { const own = e.id ? '#' + e.id : '', ds = Object.entries(e.dataset).slice(0, 3).map(([k, v]) => `${k}=${/^my[a-z0-9]{9,}$/.test(v) ? '*' : String(v).slice(0, 24)}`).join(','), cl = typeof e.className === 'string' ? e.className.split(' ').filter(c => !/^(on|active|open|sel|in|rip|syncing|done|gx-hide|vxm-.*|swap-in|busy|loading|px-.*)$/.test(c)).slice(0, 2).join('.') : '', tx = (e.getAttribute('aria-label') || e.title || e.innerText || e.value || '').replace(/[\d.,]+/g, '#').trim().replace(/\s+/g, ' ').slice(0, 40); return `${e.tagName.toLowerCase()}${own}.${cl}[${ds}]«${tx}»`; };
    window.__find = () => [...document.querySelectorAll('button,[role=button],[role=tab],[role=switch],[role=menuitem],[role=checkbox],input:not([type=hidden]),select,textarea,summary,a[href],[tabindex="0"]')].filter(e => { if (e.disabled || e.closest('[inert]') || e.closest('.px-wrap')) return false; const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return false; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.pointerEvents === 'none' || +s.opacity === 0) return false; return e.checkVisibility ? e.checkVisibility({checkOpacity: false, checkVisibilityCSS: true}) : true; });
  });
  const seen = new Set(), t0 = Date.now(), MAX = +(process.env.MAX || 25) * 6e4;
  const home = async v => { await p.evaluate(v => { document.querySelectorAll('.cfg-overlay .cfg-x,.xc-ov:not([hidden]) .xc-x').forEach(b => b.click()); try { CCT_switchView(v); } catch (e) {} const b = document.querySelector(`[data-side="${v}"]`); if (b && window.__vxDev === 'pc' && !document.getElementById(v).classList.contains('active')) b.click(); }, v).catch(() => {}); await p.waitForTimeout(350); };
  const esc = async () => { for (let i = 0; i < 2; i++) { await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(60); } };
  for (const v of VIEWS) {
    cur = v; await esc(); await home(v); const act = await p.evaluate(v => { const e = document.getElementById(v); return !!(e && e.getClientRects().length); }, v); R.push({v, k: '(sección)', r: act ? 'abre' : 'no visible en este aparato'}); if (!act) continue;
    let depth = 0, stuck = 0, base = null;
    for (let n = 0; n < 400 && Date.now() - t0 < MAX; n++) {
      const list = await p.evaluate(v => { const root = document.getElementById(v); return __find().map((e, i) => { const k = __key(e), modal = !root || !root.contains(e), r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, vis = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight, q = vis ? document.elementFromPoint(x, y) : null; e.__k = k; return {i, k, in: !modal, hit: !vis || !!(q && (e.contains(q) || q.contains(e) && q.tagName === 'LABEL')), last: /cerrar|close|cancelar|✕|×|guardar|crear$|listo|volver|atrás|saltar/i.test(k)}; }); }, v).catch(() => []);
      if (!base) base = new Set(list.map(x => x.k)); const free = list.filter(x => x.hit && !seen.has(x.in ? v + x.k : x.k)), nw = free.filter(x => !base.has(x.k));
      let it = nw.find(x => !x.last) || nw[0] || free.find(x => x.in && !x.last) || free.find(x => x.in) || free.find(x => !x.last) || free[0];
      if (!it) { if (depth++ < 3) { await esc(); await home(v); continue; } break; } depth = 0; seen.add(it.in ? v + it.k : it.k); if (SKIP.test((it.k.match(/«(.*)»/) || [])[1] || '')) { R.push({v, k: it.k, r: 'omitido (sesión de Google)'}); continue; }
      cur = v + ' › ' + it.k; const h = (await p.evaluateHandle(k => __find().find(e => e.__k === k || __key(e) === k), it.k)).asElement(); if (!h) { R.push({v, k: it.k, r: 'desapareció'}); continue; }
      const meta = await h.evaluate(e => ({t: e.tagName, ty: e.type || '', on: e.matches('.on,.active,.sel,[aria-selected=true],[aria-pressed=true]'), href: e.getAttribute('href') || ''})).catch(() => null); if (!meta) continue;
      const e0 = errs.length, d0 = dialogs, w0 = popups, s0 = await p.evaluate(() => __sig() + '|' + __clip).catch(() => ''), ts = Date.now(); let r = 'ok', why = '';
      try {
        if (meta.t === 'SELECT') { const o = await h.evaluate(e => [...e.options].map(x => x.value)); const c = await h.inputValue(), nx = o.find(x => x !== c); if (nx === undefined) why = 'una sola opción'; else { await h.selectOption(nx, {timeout: 1500}); } }
        else if (meta.t === 'TEXTAREA' || (meta.t === 'INPUT' && /^(text|search|number|email|url|password|)$/.test(meta.ty))) { await h.fill(meta.ty === 'number' ? '5' : 'btc', {timeout: 1500}); }
        else if (meta.t === 'INPUT' && meta.ty === 'range') { await h.evaluate(e => { e.value = String((+e.min + +e.max) / 2); e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); }); }
        else if (meta.t === 'INPUT' && /^(color|file|date|time|datetime-local)$/.test(meta.ty)) { why = 'selector del sistema'; }
        else if (meta.t === 'A' && /^(https?:|mailto:)/.test(meta.href)) { why = 'enlace externo ' + meta.href.slice(0, 60); }
        else if (kind === 'pc') await h.click({timeout: 1500}); else await h.tap({timeout: 1500});
      } catch (e) { r = /intercepts pointer events/.test(e.message) ? 'tapado' : /outside of the viewport/.test(e.message) ? 'fuera de pantalla' : /not (stable|visible)|detached|Timeout/.test(e.message) ? 'no se pudo tocar' : 'error al tocar'; why = (e.message.match(/<[^>]{0,120}>[^\n]{0,20} intercepts|not visible|not stable|detached/) || [''])[0].slice(0, 160); }
      await p.waitForTimeout(110); let s1 = await p.evaluate(() => __sig() + '|' + __clip).catch(() => 'recarga'); if (r === 'ok' && s1 === s0) { await p.waitForTimeout(350); s1 = await p.evaluate(() => __sig() + '|' + __clip).catch(() => 'recarga'); }
      if (r === 'ok' && !why && s1 === s0 && dialogs === d0 && popups === w0) r = meta.on ? 'ya estaba elegido' : 'SIN EFECTO'; if (errs.length > e0) r = 'ERROR JS';
      R.push({v, k: it.k, r, why, ms: Date.now() - ts});
      const lost = await p.evaluate(() => typeof window.__sig === 'undefined').catch(() => true); if (lost) { R.push({v, k: it.k, r: 'RECARGÓ LA PÁGINA'}); break; }
      const ex = await p.evaluate(v => { const e = document.getElementById(v); return !!(e && e.getClientRects().length); }, v).catch(() => false); if (!ex) { await esc(); await home(v); } if (it.in === false && n % 12 === 11) { await esc(); }
      if (/tapado/.test(r)) { if (++stuck > 2) { await esc(); await home(v); stuck = 0; } }
    }
  }
  const c = {}; for (const x of R) c[x.r] = (c[x.r] || 0) + 1; fs.writeFileSync(out, JSON.stringify({kind, style, light: !!light, min: +((Date.now() - t0) / 6e4).toFixed(1), c, dialogs, popups, errs, R}, null, 1)); console.log(kind, style, JSON.stringify(c), 'errores', errs.length, 'min', ((Date.now() - t0) / 6e4).toFixed(1)); for (const e of errs) console.log('FALLA · ' + JSON.stringify(e)); for (const x of R) if (/SIN EFECTO|tapado|error al tocar|fuera de pantalla|no se pudo|RECARG/.test(x.r)) console.log('  revisar · ' + x.v + ' › ' + x.k + ' → ' + x.r + ' ' + (x.why || '')); await a.close(); process.exit(errs.length || R.some(x => /RECARG/.test(x.r)) ? 1 : 0);
})().catch(e => { console.log('FALLA', e.message.slice(0, 500)); process.exit(1); });
