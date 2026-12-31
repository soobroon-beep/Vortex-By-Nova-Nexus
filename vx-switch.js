/* VORTEX · Interruptor (vx-switch.css). La animación es solo CSS; esto cubre un caso: muchas secciones se vuelven a armar completas al tocar un interruptor
   y el botón nuevo nacía ya en su estado final, sin deslizarse. Al tocar uno se recuerda cómo estaba; si en ese momento aparece otro en su lugar, arranca desde ahí. */
(function () {
  'use strict';
  const on = t => getComputedStyle(t).getPropertyValue('--p').trim() === '1';
  const host = t => t.nodeName !== 'I' ? t : t.previousElementSibling && t.previousElementSibling.matches('input') ? t.previousElementSibling : t.parentElement; // quien lleva los datos
  const key = t => { const h = host(t); let s = h.nodeName; for (const a of h.attributes) if (a.name === 'id' || a.name.startsWith('data-') && !/^data-(on|was)$/.test(a.name)) s += '|' + a.name + '=' + a.value; return s; };
  const shown = t => t.getClientRects().length > 0;
  function play(t, was, ms) { // ms: lo que ya llevaba deslizado si la caja se vuelve a armar a medio camino
    t.dataset.was = was ? '1' : '0'; void t.offsetWidth; getComputedStyle(t, '::before').transform; getComputedStyle(t, '::after').transform; delete t.dataset.was; if (ms > 16 && t.getAnimations) for (const a of t.getAnimations({subtree: true})) a.currentTime = ms; }
  let last = null, lastAt = 0;
  function follow(t, was) {
    last = t; lastAt = performance.now();
    const k = key(t), box = t.closest('[id]:not(.toggle)'), id = box && box.id, t0 = performance.now(); let cur = t, moved = 0;
    const look = () => {
      const now = performance.now();
      if (!cur.isConnected) {
        const root = (id && document.getElementById(id)) || document, n = [...root.querySelectorAll('.toggle')].find(x => key(x) === k && shown(x));
        if (n) { cur = n; if (on(n) !== was) { if (!moved || now - moved < 400) play(n, was, moved ? now - moved : 0); moved = moved || now; } }
      } else if (!moved && on(cur) !== was) moved = now;
      if (now - t0 < 900 && (!moved || now - moved < 400)) requestAnimationFrame(look);
    };
    requestAnimationFrame(look);
  }
  addEventListener('click', e => {
    const c = e.target.closest && e.target.closest('.toggle,button,label'); if (!c) return;
    const t = c.matches('.toggle') ? c : c.querySelector('.toggle'); if (!t || t.disabled) return;
    const box = c.nodeName === 'LABEL' || t.type === 'checkbox'; if (box && e.target.type !== 'checkbox') return; // la etiqueta manda después otro clic a su casilla: ese es el que cuenta
    if (c === t || box || t.nodeName === 'I') follow(t, box ? !e.target.checked : on(t)); // en una casilla, al llegar el clic ya cambió
  }, true);
  /* el interruptor que se acaba de tocar dentro de esa caja: lo usa quien quita la fila al apagarla, para que antes se vea deslizarse */
  window.VXSwitch = {fresh: box => last && performance.now() - lastAt < 200 && box.contains(last) ? last : null};
})();
