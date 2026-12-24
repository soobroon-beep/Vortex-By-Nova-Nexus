/* VORTEX · Elegir con qué IA hablar (Chat de trading, Briefing y Laboratorio).
   «Automática» usa la mejor que esté libre. La que elijas contesta primero y, si falla, sigue otra sola (lo decide el servidor: AI_PICK en
   worker/push-alerts.mjs, mismos ids). También muestra cuántas consultas te quedan hoy. Nexus Pixel, los bots y lo demás siguen en automático.
   La elección se guarda por cuenta con prefs-sync.js (clave «cct_ai_pick»). Si tienes «Tu IA» encendida, contesta la tuya y esto no aplica. */
(function (root) {
  'use strict';
  const LIST = [['', 'Automática', 'Usa la mejor que esté libre'], ['gpt-oss', 'GPT-OSS 120B', 'La más completa para casi todo'], ['qwen', 'Qwen 3.8', 'Analiza y razona', 1], ['gemma', 'Gemma 4', 'Clara y directa', 1], ['mistral', 'Mistral Small', 'Ordenada y breve', 1], ['llama', 'Llama 3.3', 'Explica en lenguaje sencillo'], ['glm', 'GLM 4.7 Flash', 'Ligera, para textos largos'], ['gpt-oss-mini', 'GPT-OSS 20B', 'La más rápida']];
  const KEY = 'cct_ai_pick', name = id => { const m = LIST.find(x => x[0] === id); return m ? m[1] : ''; };
  const get = () => { let v = ''; try { v = localStorage.getItem(KEY) || ''; } catch {} return v && name(v) ? v : ''; };
  let use = null, states = {}, menu = null, at = 0;
  const own = () => { try { const o = root.CCTLLM && root.CCTLLM.ownLoad(); return o && o.on ? o : null; } catch { return null; } };
  const hour = t => new Date(t).toLocaleTimeString('es', {hour: 'numeric', minute: '2-digit'});
  function leftText() {
    if (own()) return 'Contesta tu propia IA'; if (!use || (use.reset && Date.now() > use.reset)) return ''; if (use.free) return 'Sin tope en tu cuenta';
    const n = Math.max(0, use.max.ia - use.used.ia); return n ? `Te quedan ${n} de ${use.max.ia} hoy` : `Tus consultas vuelven a las ${hour(use.reset)}`;
  }
  const chev = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>', chk = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';
  const row = () => { setTimeout(refresh, 0); return `<div class="aip-row">${own() ? '' : `<button type="button" class="aip-btn" data-aip="open" aria-haspopup="menu" title="Elegir con qué IA hablar"><span>${name(get())}</span>${chev}</button>`}<small class="aip-left" aria-live="polite">${leftText()}</small></div>`; };
  function paint() { document.querySelectorAll('.aip-left').forEach(e => { e.textContent = leftText(); }); document.querySelectorAll('.aip-btn span').forEach(e => { e.textContent = name(get()); }); }
  async function refresh(force) {
    if (own() || (!force && Date.now() - at < 60000)) return; at = Date.now();
    try { const L = root.CCTLLM, j = await L.aiList(); states = {}; for (const m of j.models || []) states[m.id] = m.state; use = j.use || use; paint(); if (menu) fill(); } catch {}
  }
  function noteUse(u) { if (u && u.max) { use = u; paint(); } else at = 0; } // lo manda llm.js cuando llega una respuesta o el aviso de tope
  const ST = {rest: 'En su límite', off: 'No disponible'};
  function fill() { const cur = get(); menu.innerHTML = LIST.map(([id, n, d, v]) => `<button type="button" role="menuitemradio" aria-checked="${id === cur}" data-aip="set" data-id="${id}"><span class="bd"><b>${n}</b><small>${d}${v ? ' · ve capturas' : ''}</small></span>${ST[states[id]] ? `<em>${ST[states[id]]}</em>` : ''}<i>${id === cur ? chk : ''}</i></button>`).join('') + '<p>Son gratis. Si la que elijas no contesta, sigue otra sola.</p>'; }
  function close() { if (menu) { menu.remove(); menu = null; } }
  function open(btn) {
    if (menu) return close(); menu = document.createElement('div'); menu.className = 'pop-menu aip-menu'; menu.setAttribute('role', 'menu'); fill(); document.body.appendChild(menu);
    const r = btn.getBoundingClientRect(), w = menu.offsetWidth, up = r.top - 12; menu.style.maxHeight = Math.max(200, Math.min(520, up)) + 'px'; menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px'; menu.style.bottom = (innerHeight - r.top + 6) + 'px';
    const on = menu.querySelector('[aria-checked=true]'); if (on) on.focus({preventScroll: true}); refresh(true);
  }
  function set(id) { try { localStorage.setItem(KEY, name(id) ? id : ''); } catch {} paint(); }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-aip]'); if (!b) { close(); return; } e.stopPropagation(); if (b.dataset.aip === 'open') open(b); else { set(b.dataset.id); close(); } }, true);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menu) { e.stopPropagation(); close(); } }, true); addEventListener('resize', close);
    addEventListener('storage', e => { if (e.key === KEY) paint(); }); document.addEventListener('vx-prefs', paint);
  }
  const api = {get, set, row, noteUse, name, LIST, by: id => name(id), _: {leftText, setUse: u => { use = u; }}};
  if (typeof module === 'object' && module.exports) module.exports = api; else root.CCTAIPick = api;
})(typeof self !== 'undefined' ? self : this);
