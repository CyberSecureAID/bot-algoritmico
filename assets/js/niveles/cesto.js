/* niveles/cesto.js — EL CESTICO de la barra vertical de herramientas, aislado en su propio módulo.
 *
 * Historial: el cestico (último botón de la barra: "Clear all") se rompía una y otra vez porque su lógica vivía dentro
 * de interaccion.js, mezclada con los gestos, los popups de color/líneas y el auto-ocultado de la barra, y su menú se
 * colgaba DENTRO del contenedor de la gráfica (position:absolute), con lo que dependía del position/overflow/z-index de
 * cada sección. Aquí se aísla para que NO dependa de nada de eso:
 *
 *   · el menú se cuelga en <body> con position:fixed y z-index máximo, colocado a partir del rect real del botón:
 *     ningún contenedor puede recortarlo ni taparlo;
 *   · el clic se captura en fase de captura y detiene otros manejadores: nadie más abre/cierra nada con ese clic;
 *   · mientras el menú está abierto la barra no se auto-oculta (tools.dataset.pop, lo respetan barra.js e interaccion.js);
 *   · "Clear drawings" vacía N.dibujos EN SITIO (misma referencia) y además reasigna, guarda y pide repintado;
 *   · todo lo que falle se registra en consola como [cesto] para poder diagnosticarlo con una captura.
 *
 * Uso (una sola línea desde interaccion.js):
 *   montarCesto(tools, { limpiarDib, limpiarInd, despues })
 */
import { N } from './estado.js?v=1';

let _menu = null, _cierra = null;
const LOG = (...a) => { try { console.info('[cesto]', ...a); } catch (_) {} };

function css() {
  if (document.getElementById('nv-cesto-css')) return;
  const s = document.createElement('style'); s.id = 'nv-cesto-css';
  s.textContent = `
  .nv-cesto-menu{position:fixed;z-index:2147483000;display:flex;flex-direction:column;gap:2px;width:188px;padding:8px;border-radius:12px;
    background:linear-gradient(180deg,rgba(24,30,40,.98),rgba(14,18,26,.98));border:1px solid rgba(255,255,255,.1);box-shadow:0 14px 40px rgba(0,0,0,.6);
    font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .nv-cesto-menu button{display:flex;align-items:center;gap:10px;height:36px;padding:0 12px;border-radius:8px;border:none;background:transparent;color:#e6ebf2;font:600 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;text-align:left;width:100%}
  .nv-cesto-menu button:hover{background:rgba(255,255,255,.08)}
  .nv-cesto-menu button svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:0 0 auto}
  .nv-cesto-menu button.nv-cesto-peligro{color:#ffb0b8}`;
  document.head.appendChild(s);
}

export function cerrarCesto() {
  if (_menu) { try { _menu.remove(); } catch (_) {} }
  _menu = null;
  if (_cierra) { document.removeEventListener('pointerdown', _cierra, true); _cierra = null; }
  document.querySelectorAll('.nv-tools[data-pop="cesto"]').forEach((t) => { delete t.dataset.pop; });
}

function abrir(btn, tools, acciones) {
  cerrarCesto(); css();
  const r = btn.getBoundingClientRect();
  const m = document.createElement('div'); m.className = 'nv-cesto-menu';
  m.innerHTML =
    `<button type="button" data-lim="dib"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg>Clear drawings</button>` +
    `<button type="button" data-lim="ind"><svg viewBox="0 0 24 24"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>Clear indicators</button>`;
  document.body.appendChild(m); _menu = m;
  if (tools) tools.dataset.pop = 'cesto';
  // a la derecha del botón; si no cabe, encima; nunca fuera de la ventana
  const mw = m.offsetWidth || 188, mh = m.offsetHeight || 90;
  let x = r.right + 8, y = r.top - 4;
  if (x + mw > window.innerWidth - 6) x = Math.max(6, r.left - mw - 8);
  if (y + mh > window.innerHeight - 6) y = Math.max(6, window.innerHeight - mh - 6);
  m.style.left = x + 'px'; m.style.top = y + 'px';
  m.addEventListener('pointerdown', (e) => e.stopPropagation());
  m.addEventListener('click', (e) => {
    e.stopPropagation(); const b = e.target.closest('[data-lim]'); if (!b) return;
    const que = b.dataset.lim;
    try {
      if (que === 'dib') {
        // en sitio (quien tenga una referencia al array la ve vacía) y reasignado (quien compare referencias también)
        if (Array.isArray(N.dibujos)) N.dibujos.length = 0; N.dibujos = []; N.dib = null; N.sel = -1;
        if (acciones.limpiarDib) acciones.limpiarDib();
        LOG('dibujos borrados');
      } else { if (acciones.limpiarInd) acciones.limpiarInd(); LOG('indicadores borrados'); }
    } catch (err) { LOG('error al limpiar', err); }
    cerrarCesto();
    try { if (acciones.despues) acciones.despues(); } catch (err) { LOG('error al repintar', err); }
    try { window.dispatchEvent(new CustomEvent('nv-cesto', { detail: { que } })); } catch (_) {}
  });
  // Cierre SOLO al tocar fuera del menú y del botón. NO se cierra con scroll ni resize: la gráfica en vivo emite
  // eventos de scroll en sus contenedores internos con cada tick de precio, y un listener de scroll en captura
  // cerraba el menú al instante (parecía que "nunca abría"). Esa era la causa real del cestico "roto".
  _cierra = (e) => { if (m.contains(e.target) || btn.contains(e.target)) return; cerrarCesto(); };
  setTimeout(() => { document.addEventListener('pointerdown', _cierra, true); }, 0);
  LOG('menú abierto en', Math.round(x), Math.round(y));
}

/**
 * Engancha el cestico de una barra. `acciones` = { limpiarDib(), limpiarInd(), despues() }.
 * Idempotente: si la barra ya tiene el cestico montado, no duplica manejadores.
 */
export function montarCesto(tools, acciones) {
  if (!tools) { LOG('sin barra'); return null; }
  const btn = tools.querySelector('.nv-tool-limpiar') || document.getElementById('nv-limpiar');
  if (!btn) { LOG('la barra no tiene botón .nv-tool-limpiar'); return null; }
  if (btn._cesto) { btn._cesto = acciones || btn._cesto; return btn; }
  btn._cesto = acciones || {};
  btn.setAttribute('type', 'button'); btn.title = 'Clear all';
  const onClick = (e) => {
    e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
    if (_menu) { cerrarCesto(); return; }
    abrir(btn, tools, btn._cesto);
  };
  btn.addEventListener('click', onClick, true);
  btn.addEventListener('pointerdown', (e) => { e.stopPropagation(); }, true);   // que ningún "cerrar al tocar fuera" de otros popups se trague este toque
  LOG('montado');
  return btn;
}
