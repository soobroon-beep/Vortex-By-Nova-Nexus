// La mezcla con la nube: la lista de seguimiento (orden de monedas/secciones, sección y color) más recientemente cambiada gana;
// lo que solo existe en el otro lado se conserva. Antes ganaba siempre el orden de la nube y el reorden recién arrastrado se deshacía.
const test = require('node:test'), assert = require('node:assert'), fs = require('node:fs'), path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
const vm = require('node:vm');
const paneSizes = "const window = {}; " + src.slice(src.indexOf('const DEVS = ['), src.indexOf('/* Preferencias de interfaz'));
const skip = src.match(/^const K_SKIP = .*$/m)[0];
const merge = src.slice(src.indexOf('function mergePaneProfiles('), src.indexOf('const CLOUD_MAX'));
const reconcile = vm.runInNewContext([paneSizes, skip, merge, 'reconcile'].join('\n'));
const g = (...ids) => ids.map(id => ({id, name: id}));
const local = {rev: 200, listRev: 200, symbols: ['BTC', 'ETH', 'SOL'], groups: g('c', 'a', 'b'), symGroup: {ETH: 'c', SOL: 'a'}, symColor: {BTC: '#ff9800'}, alerts: []};
const remote = {rev: 300, listRev: 100, symbols: ['BTC', 'ETH', 'SOL', 'XRP'], groups: g('a', 'b', 'c'), symGroup: {ETH: 'a', SOL: 'a', XRP: 'b'}, symColor: {XRP: '#f23645'}, alerts: []};
test('gana la lista cambiada más recientemente en este dispositivo', () => {
  const m = reconcile(local, remote);
  assert.deepEqual(m.groups.map(x => x.id), ['c', 'a', 'b']);
  assert.deepEqual(m.symGroup, {ETH: 'c', SOL: 'a', XRP: 'b'});
  assert.deepEqual(m.symColor, {BTC: '#ff9800', XRP: '#f23645'});
  assert.deepEqual(m.symbols, ['BTC', 'ETH', 'SOL', 'XRP']);
});
test('si la nube tiene la lista más nueva, manda la nube y se conserva lo local nuevo', () => {
  const m = reconcile({...local, listRev: 50, symbols: [...local.symbols, 'ADA']}, remote);
  assert.deepEqual(m.groups.map(x => x.id), ['a', 'b', 'c']);
  assert.deepEqual(m.symGroup.ETH, 'a');
  assert.ok(m.symbols.includes('ADA') && m.symbols.includes('XRP'));
});
test('dos dispositivos que guardan a la vez conservan sus alturas, también en la misma pestaña', () => {
  const data = (pc, movil, at, icon) => {
    const panes = {pc, movil};
    return {ui: {panes, icon}, kAt: {ui: at}, tabs: [{id: 'tab1', cfg: {pn: {byMode: panes}}}]};
  };
  const size = (rsi, at) => ({paneH: {rsi}, paneScale: 1.25, sizeAt: at});
  const pc = data(size(.34, 200), size(.12, 50), 200, 'i02');
  const phone = data(size(.18, 80), size(.09, 220), 220, 'i03');
  for (const [a, b] of [[pc, phone], [phone, pc]]) {
    const m = reconcile(a, b);
    assert.equal(m.ui.icon, 'i03');
    for (const panes of [m.ui.panes, m.tabs[0].cfg.pn.byMode]) {
      assert.equal(panes.pc.paneH.rsi, .34);
      assert.equal(panes.movil.paneH.rsi, .09);
    }
  }
});
test('restablecer la altura automática en PC conserva el tamaño del móvil', () => {
  const pc = {ui: {panes: {pc: {paneH: {}, sizeAt: 30}}}};
  const phone = {ui: {panes: {pc: {paneH: {rsi: .3}, sizeAt: 10}, movil: {paneH: {rsi: 100}}}}};
  const m = reconcile(pc, phone);
  assert.deepEqual(m.ui.panes.pc.paneH, {});
  assert.equal(m.ui.panes.movil.paneH.rsi, 100);
});
