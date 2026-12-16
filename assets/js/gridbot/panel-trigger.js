/* panel-trigger.js — Abre el panel admin nuevo con 5 toques en la esquina inferior izquierda.
   El panel verifica owner on-chain, así que el gesto es solo un atajo (no da acceso por sí mismo). */
import { abrirPanel } from './panel.js?v=7';

export function iniciarTriggerPanel() {
  if (document.getElementById('adm2-zona')) return;
  // Solo escritorio: el panel admin NO se abre desde móvil.
  const esMovil = (window.innerWidth <= 1000) || ('ontouchstart' in window && window.matchMedia('(pointer:coarse)').matches);
  if (esMovil) return;
  /* La zona ya NO es una capa física que intercepta el puntero: antes era un cuadrado invisible de 72x72 con z-index
     máximo en la esquina inferior izquierda y se tragaba el hover y el clic de todo lo que quedara debajo en cualquier
     sección (el cestico de la barra de herramientas de Análisis, que es el último botón abajo a la izquierda, no se
     podía ni tocar en pantallas de poca altura). Ahora el gesto se cuenta desde el documento: 5 toques seguidos en la
     esquina (72x72) SOBRE ZONA VACÍA; si el toque cae en un botón, enlace, campo o la barra de herramientas, no cuenta
     y el control de debajo funciona con normalidad. */
  const z = document.createElement('div');
  z.id = 'adm2-zona';
  z.setAttribute('aria-hidden', 'true');
  z.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;pointer-events:none';
  document.body.appendChild(z);
  let clics = 0, t = null, abriendo = false;
  const enEsquina = (e) => e && e.clientX >= 0 && e.clientX <= 72 && e.clientY >= window.innerHeight - 72;
  const interactivo = (e) => !!(e && e.target && e.target.closest && e.target.closest('button,a,input,select,textarea,label,[role="button"],.nv-tools,.nv-tools-tab,canvas,[contenteditable]'));
  const golpe = async () => {
    clics++; clearTimeout(t); t = setTimeout(() => { clics = 0; }, 2500);
    if (clics < 5 || abriendo) return;
    clics = 0; abriendo = true;
    try { await abrirPanel(); } catch (_) {} finally { abriendo = false; }
  };
  document.addEventListener('click', (e) => { if (enEsquina(e) && !interactivo(e)) golpe(); }, true);
  document.addEventListener('touchend', (e) => { const tt = e.changedTouches && e.changedTouches[0]; if (tt && enEsquina(tt) && !interactivo(e)) golpe(); }, { passive: true, capture: true });
}
