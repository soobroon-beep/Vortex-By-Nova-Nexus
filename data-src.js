/* De dónde se leen los datos que actualizan los flujos de GitHub (noticias, calendario, dominancia).
   En la página oficial (Cloudflare Pages) se leen directo del repositorio para que siempre estén frescos sin volver a publicar el sitio cada pocos minutos. */
(function () {
  var RAW = 'https://raw.githubusercontent.com/soobroon-beep/Vortex-By-Nova-Nexus/main/';
  var cf = /\.pages\.dev$/.test(location.hostname);
  window.CCT_DATA = function (name) { return cf ? RAW + name : name; };
  /* Tope de tiempo para una petición. Sin él, un servidor que acepta y no contesta (red mala, wifi de hotel) la deja colgada para siempre:
     el gráfico se quedaba vacío sin pasar al exchange de respaldo y las alertas con indicador dejaban de revisarse hasta recargar.
     Al vencer falla con «TimeoutError» (no «AbortError», que significa que se canceló a propósito). */
  window.CCT_timed = function (ms, signal) {
    var c = new AbortController(), t = setTimeout(function () { var e; try { e = new DOMException('El servidor tardó demasiado', 'TimeoutError'); } catch (_) { e = new Error('El servidor tardó demasiado'); } c.abort(e); }, ms);
    if (signal) { var stop = function () { clearTimeout(t); c.abort(signal.reason); }; if (signal.aborted) stop(); else signal.addEventListener('abort', stop, {once: true}); }
    return c.signal;
  };
})();
