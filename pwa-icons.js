/* Runs in <head>, before the browser discovers the selected install manifest. */
(() => {
  'use strict';
  const variants = [
    ['i01', '01 Neón violeta'], ['i02', '02 Negro plata'], ['i03', '03 Blanco violeta'],
    ['i04', '04 Grafito'], ['i05', '05 Perla'], ['i06', '06 Holográfico'],
    ['i07', '07 Atardecer retro'], ['i08', '08 Galaxia'], ['i09', '09 Nebulosa'],
    ['i10', '10 Cerezo'], ['i11', '11 Nubes'], ['i12', '12 Circuito verde'],
    ['i13', '13 Rayos azules'], ['i14', '14 Fuego'], ['i15', '15 Cristal'],
    ['i16', '16 Arcoíris'], ['i17', '17 Cromo'], ['i18', '18 Oro'],
    ['i19', '19 Madera'], ['i20', '20 Camuflaje'], ['i21', '21 Circuito turquesa'],
    ['i22', '22 Aurora'], ['i23', '23 Nube rosa'], ['i24', '24 Blanco puro'],
    ['i25', '25 Planeta ámbar'], ['i26', '26 Lavanda y montañas'], ['i27', '27 Planeta azul'],
    ['i28', '28 Hexágonos'], ['i29', '29 Atardecer'], ['i30', '30 Velas trading'],
    ['i31', '31 Olas azules'], ['i32', '32 Llamas rojas'], ['i33', '33 Ópalo'],
    ['i34', '34 Camuflaje dorado'], ['i35', '35 Neón sobre negro']
  ];
  const ua = navigator.userAgent || '';
  const mobileUA = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (navigator.userAgentData && navigator.userAgentData.mobile) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const pc = !mobileUA && matchMedia('(pointer: fine)').matches;
  const key = 'cct_app_icon_v1', valid = id => variants.some(v => v[0] === id);
  const query = new URLSearchParams(location.search).get('appIcon');
  let saved; try { saved = localStorage.getItem(key); } catch {}
  const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  let selected = installed && valid(saved) ? saved : valid(query) ? query : valid(saved) ? saved : 'i01';
  let initial = selected;
  function link(rel, id, href, sizes) {
    let el = document.getElementById(id);
    if (!el) { el = document.createElement('link'); el.id = id; el.rel = rel; document.head.appendChild(el); }
    if (sizes) el.sizes = sizes;
    el.href = href;
  }
  function apply(id) {
    if (!valid(id)) return false;
    selected = id;
    try { localStorage.setItem(key, id); } catch {}
    // En PC: solo el logo, sin fondo y llenando el lienzo (barra de tareas, escritorio, pestaña y favoritos).
    // En celular/tablet todo sigue igual (iconos con fondo y maskable).
    link('manifest', 'appManifest', pc ? `manifests/pc/${id}.webmanifest` : `manifests/${id}.webmanifest`);
    link('apple-touch-icon', 'appTouchIcon', `icons/${id}-180.png`, '180x180');
    link('icon', 'appFavicon', pc ? `icons/pc/${id}-192.png` : `icons/${id}-192.png`, '192x192');
    if (pc) link('icon', 'appFavicon32', `icons/pc/${id}-32.png`, '32x32');
    try { window.dispatchEvent(new Event('cct-theme')); } catch {}
    document.querySelectorAll('[data-app-icon]').forEach(img => { img.src = `icons/${id}-192.png`; });
    return true;
  }
  apply(selected);
  /* adopt: el ícono que viene de TU cuenta (al entrar o desde otro dispositivo) pasa a ser el de partida: no se pide «preparar instalación» por él */
  const adopt = id => { if (!valid(id)) id = 'i01'; selected = id; initial = id; apply(id); try { window.dispatchEvent(new Event('cct-icon')); } catch {} };
  window.CCTAppIcons = {variants, apply, adopt, get initial() { return initial; }, get selected() { return selected; }};
})();
