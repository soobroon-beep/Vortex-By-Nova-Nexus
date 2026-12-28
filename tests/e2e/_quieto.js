// Para las pruebas que abren la página por su cuenta: sin portada, recorrido ni bienvenida encima, y con todos los planes abiertos (esas pantallas tienen sus propias pruebas)
module.exports = page => page.addInitScript(() => {
  try { localStorage.setItem('vx_tour_done', '1'); localStorage.setItem('cct_nov_gz', '1'); localStorage.setItem('vortex_tour_done', '1'); } catch {}
  document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = '#plGate,#vxSplash,.vt-ov,#welcome,iframe[src^="tour"],.px-peek,.vw-ov,.vw-chip,.gz-novb{display:none!important}'; document.head.appendChild(s); });
  const t = setInterval(() => { if (!window.CCTPlans) return; clearInterval(t); CCTPlans.can = () => true; }, 5);
});
