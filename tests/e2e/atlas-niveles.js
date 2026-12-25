// Atlas en PC y celular con un indicador de juguete: SL y TP desde la tarjeta y desde Ajustes, screener con señales de 5 velas en orden, y que abrir una moneda no recargue la lista.
// Uso: node tests/e2e/atlas-niveles.js [pc|movil]   (SHOTS=carpeta para guardar capturas)
const path = require('path'), SH = process.env.SHOTS, boot = require('./_vx.js'), only = process.argv[2]; const ok = (c, m) => { console.log((c ? 'OK    · ' : 'FALLA · ') + m); if (!c) process.exitCode = 1; };
const IA = `//@version=5
indicator("Atlas", overlay = true)
stopK = input.float(4.0, "Stop inicial (× ATR)", group = "Plan")
sigK = input.float(5.0, "Distancia del stop que sigue al precio (× ATR)", group = "Plan")
a = ta.atr(14)
var float ent = na
var int i0 = 0
var float s = na
var int est = 0
ab = 0
if bar_index % 50 == 0
    est := 1
    ab := 1
    ent := close
    i0 := bar_index
    s := close - stopK * a
plot(0.6, "ia_sube")
plot(0.1, "ia_baja")
plot(ab, "abre")
plot(float(na), "cierra")
plot(s, "stop")
if barstate.islast
    t = table.new(position.top_left, 2, 40)
    ks = array.from("reg", "pU", "pR", "pD", "regN", "est", "ent", "stp", "velas", "R1", "S1", "medio", "propio", "mayor", "btc", "atr", "cierre", "conf", "minCtx", "zon", "ter", "pla", "pa")
    vs = array.from(1, 0.6, 0.3, 0.1, 9, est, ent, s, bar_index - i0, close * 1.02, close * 0.98, a * 4, 0.5, 0.5, 0.5, a, close, 0.5, 0.4, 1, 1, 1, 0.5)
    for i = 0 to array.size(ks) - 1
        table.cell(t, 0, i, array.get(ks, i))
        table.cell(t, 1, i, str.tostring(array.get(vs, i), "0.########"))
    table.cell(t, 0, 38, "motivo")
    table.cell(t, 1, 38, "retomó tras un retroceso")
`, ZP = '//@version=5\nindicator("z", overlay = true)\na = ta.atr(14)\nplot(close[1] - 0.2 * a, "l1")\nplot(close[1] - 1.2 * a, "l2")\nplot(close[1] - 6 * a, "l3")\nplot(7, "l4")\nplot(float(na), "s1")\nplot(float(na), "s2")\nplot(float(na), "s3")\nplot(0, "s4")\nplot(1, "ctx")\nplot(a, "atr")\n';
(async () => { for (const [n, vp] of [['pc', {width: 1500, height: 950}], ['movil', {width: 390, height: 844}]]) { if (only && only !== n) continue;
  const v = await boot({vp, kind: n === 'pc' ? 'pc' : 'movil'}), {page} = v, shot = async k => { if (SH) { await page.waitForTimeout(400); await page.screenshot({path: path.join(SH, `atlas-${n}-${k}.png`)}); } };
  await page.route('**/app.js*', rt => { const s = require('fs').readFileSync(path.join(__dirname, '../../app.js'), 'utf8'), a = 'window.__cctScripts = {'; if (!s.includes(a)) throw Error('sin gancho'); rt.fulfill({contentType: 'text/javascript', body: s.replace(a, 'window.__T = {state: () => state, scripts: () => scripts, go: () => { pineKey = ""; renderIndicators(); schedulePine(); loadCandles(); }, dlg: openPineDialog};' + a)}); }); await v.ready(); // la app no expone su estado: solo aquí
  await page.evaluate(([IA, ZP]) => { const state = __T.state(); const H = 36e5, C = CCTAtlasCore, now = Date.now(), s1 = C.lastSlot('1h', now), s4 = C.lastSlot('4h', now);
    const row = (s, k, d, v, o) => Object.assign({s, tf: '4h', t: s4, k, d, a: 0, ti: k === 'seguir' ? 'Long en curso' : k === 'entrar' ? 'Entrar long' : 'Esperar', m: '', c: 100, R1: 105, S1: 95, pa: .6, pU: .6, pR: .3, pD: .1, reg: 1, ent: k === 'esperar' ? null : 100, stp: k === 'esperar' ? null : 100 - 8 * d, v, x: k === 'esperar' ? null : {s0: 100 - 8 * d, at: 2, lo: 99.5, hi: 100.5}}, o);
    const op = (d, k, mn, mx) => { const o = {d, g: 'A+', t: s1 - k * H, e: 100, sl: 100 - 8 * d, st: 100 - 8 * d, R: 8, tp1: 100 + 12 * d, tp2: 100 + 24 * d, h: 0, s0: 100 - 8 * d, at: 2, mn, mx}; return {t: s1, y: {Equilibrado: {c: 100, open: o, rec: null, F: null, dentro: false}}}; }, sin = {t: s1, y: {Equilibrado: {c: 100, open: null, rec: null, F: null}}}, zona = {t: s1, y: {Equilibrado: {c: 100, open: null, rec: null, F: {d: 1, e: 99, far: 97, ok: true, n: 3}}}};
    window.__D = {at: {'4h': now, '1h': now}, slot: {'4h': s4, '1h': s1}, rows: [row('SOLUSDT', 'seguir', 1, 4), row('XRPUSDT', 'seguir', 1, 9), row('ADAUSDT', 'entrar', 1, 0), row('BNBUSDT', 'esperar', 0, 0), row('LTCUSDT', 'esperar', 0, 0), row('DOGEUSDT', 'esperar', 0, 0), row('LINKUSDT', 'seguir', -1, 2)], plan: {slot: s1, s: {SOLUSDT: sin, XRPUSDT: sin, ADAUSDT: sin, LINKUSDT: sin, BNBUSDT: op(-1, 0, 99.8, 100.4), LTCUSDT: op(1, 9, 99, 101), DOGEUSDT: zona}}};
    __T.scripts().push({id: 'cat:nova-atlas', name: 'Atlas', code: IA}); CCT_atlasHost.uid = () => 'x'; CCT_atlasHost.doc = async id => id === 'nova-plan' ? {code: ZP} : id === 'atlas_radar' ? {items: JSON.stringify(window.__D)} : null; CCTPlans.owner = true; if (!CCTPlans.owner) Object.defineProperty(CCTPlans, 'owner', {get: () => true, configurable: true});
    state.pine = [{sid: 'cat:nova-atlas', on: true, inputs: {}}]; state.interval = '1h'; __T.go(); }, [IA, ZP]);
  await page.evaluate(() => CCT_switchView("chartView")); await page.waitForSelector(".at-panel", {timeout: 30000}).catch(async e => { await shot("0"); throw e; }); await page.waitForTimeout(5000); if (await page.locator('.at-h[aria-expanded=false]').count()) await page.click('.at-h'); await page.waitForTimeout(600); await shot('1-tarjeta');
  await page.locator('.at-lv summary').click(); await page.waitForTimeout(200); const sl = () => page.evaluate(() => { const c = document.querySelector('.pl-c.on') || document.querySelector('.pl-c'); return c && c.innerText.replace(/\s+/g, ' '); }), a = await sl(), txt = () => page.locator('.at-lv .at-us').innerText();
  await page.locator('.at-lv .ar-seg').first().getByText('%').click(); await page.waitForTimeout(400); const b = await sl(); ok(a !== b, `${n}: el SL cambia al elegir % (${a} → ${b})`); ok(/SL a 1\.5 %/.test(await txt()), `${n}: ${await txt()}`);
  await page.locator('.at-lv .lv-r:visible input').first().fill('0,8'); await page.keyboard.press('Enter'); await page.waitForTimeout(400); ok(/SL a 0\.8 %/.test(await txt()), `${n}: acepta escribir «0,8»`); await page.locator('.at-lv [aria-label="Subir Distancia"]:visible').click(); await page.waitForTimeout(300); ok(/SL a 0\.9 %/.test(await txt()), `${n}: el botón + lo mueve`);
  ok(await page.evaluate(() => { const p = document.querySelector('.at-panel'); return p.scrollWidth <= p.clientWidth + 1; }), `${n}: nada se sale de la tarjeta`); await page.locator('.at-lv').scrollIntoViewIfNeeded(); await shot('2-ajustes'); ok(await page.evaluate(() => JSON.stringify(__T.state().pine[0].inputs).includes('"vx_slp":0.9')), `${n}: queda guardado en los ajustes de Atlas`);
  await page.evaluate(() => __T.dlg('cat:nova-atlas')); await page.waitForTimeout(500); ok(/^Estilo/.test((await page.locator('.ac-b').innerText()).trim()), `${n}: Ajustes empieza con los estilos`); await shot('3-ventana');
  await page.locator('[data-tog=rev]').click(); await page.locator('.ac-w [data-k=vx_rc1]').click(); await page.locator('.cp-pop .cp-sw').nth(14).click(); await page.keyboard.press('Escape'); await page.evaluate(() => { const s = __T.state(); s.pine = structuredClone(s.pine); }); // como la sincronización: la lista es otra
  await page.locator('.ac-w [data-k=vx_rc2]').click(); await page.locator('.cp-pop .cp-sw').nth(20).click(); await page.keyboard.press('Escape'); await page.locator('.ac-x').click(); ok(await page.evaluate(() => { const i = __T.state().pine[0].inputs; return !!i.vx_rc1 && !!i.vx_rc2; }), `${n}: los colores se guardan aunque la cuenta sincronice, y cerrar no los pierde`);
  /* Screener */
  await page.evaluate(() => { CCTScrMine.setSel('atlas'); CCT_switchView('screenerView'); CCTScreener.open(); }); await page.waitForSelector('[data-scr-atlas]'); await page.waitForTimeout(1500); await page.evaluate(() => document.querySelector('[data-scr-tf="4h"]').click()); await page.waitForTimeout(800);
  const ls = () => page.locator('[data-scr-atlas]').evaluateAll(l => l.map(e => e.dataset.scrAtlas)), l = await ls(); console.log('        ' + (await page.locator('[data-scr-atlas]').allInnerTexts()).map(t => t.replace(/\s+/g, ' ')).join('\n        ')); await shot('4-screener'); ok(l.length === 4 && !l.includes('XRPUSDT') && !l.includes('LTCUSDT'), `${n}: solo señales de 5 velas o menos (${l})`); ok(l.indexOf('LINKUSDT') < l.indexOf('SOLUSDT') && l.indexOf('ADAUSDT') < l.indexOf('LINKUSDT'), `${n}: la más nueva arriba`);
  await page.evaluate(() => document.querySelector('[data-scr-af=all]').click()); await shot('5-todas');
  /* Abrir una moneda no recarga */
  await page.evaluate(() => { window.__min = 99; window.__red = 0; const m = document.querySelector('#scrMain'); new MutationObserver(() => { window.__red++; window.__min = Math.min(window.__min, m.querySelectorAll('.scr-row').length); }).observe(m, {childList: true, subtree: true}); });
  await page.evaluate(() => document.querySelector('[data-scr-atlas=SOLUSDT]').click()); await page.waitForTimeout(6000); await page.evaluate(() => { CCT_switchView('screenerView'); CCTScreener.open(); }); await page.waitForTimeout(1500); let r = await page.evaluate(() => [window.__min, window.__red, CCTScreener.busy()]); ok(r[0] >= 7, `${n}: Atlas: al abrir una moneda la lista no se vacía (repintados: ${r[1]})`);
  await page.evaluate(() => { CCTScrMine.setSel('nova'); }); await page.waitForTimeout(500); await page.waitForFunction(() => !CCTScreener.busy(), null, {timeout: 60000}); await page.evaluate(() => { document.querySelector('[data-scr-f=all]').click(); const t = [...document.querySelectorAll('[data-scr-tf]')].find(b => !b.classList.contains('on') && b.dataset.scrTf === '4h'); if (t) t.click(); }); await page.waitForTimeout(500); await page.waitForFunction(() => !CCTScreener.busy());
  await page.evaluate(() => { window.__min = 99; window.__red = 0; window.__k = 0; const k = CCT_host.klines; CCT_host.klines = (...a) => { window.__k++; return k.apply(CCT_host, a); }; document.querySelector('[data-scr-open]').click(); }); await page.waitForTimeout(3000); await page.evaluate(() => { CCT_switchView('screenerView'); CCTScreener.open(); }); await page.waitForTimeout(1500); r = await page.evaluate(() => [window.__min, window.__red, window.__k]); ok(r[0] === 99 && r[2] === 0, `${n}: Nova Nexus: al abrir una moneda y volver no se repinta ni se revisa otra vez (${r})`);
  await page.evaluate(() => { const D = Date.now; Date.now = () => D() + 4e5; CCTScreener.open(); }); await page.waitForTimeout(4000); r = await page.evaluate(() => [window.__min, window.__k]); ok(r[0] > 0 && r[1] > 0, `${n}: pasado un rato se revisa por detrás sin vaciar la lista (${r})`);
  ok(!v.errs.length, `${n}: sin errores ${v.errs.slice(0, 3)}`); await v.close(); } })().catch(e => { console.error(e); process.exit(1); });
