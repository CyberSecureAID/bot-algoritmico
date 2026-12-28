/* disc-idioma.js — Botón ES / EN de los disclaimers.
   Un cuadradito con bordes redondeados en la esquina superior derecha de la tarjeta del aviso que lo pasa a español
   (o de vuelta a inglés). La elección se recuerda (df-disc-lang) y vale para todos los avisos de la plataforma.
   Cada sección sigue pintando su propio aviso: aquí solo se decide el idioma y se pone el botón. */

const KEY = 'df-disc-lang';
let _css = false;
function css() {
  if (_css) return; _css = true;
  const st = document.createElement('style'); st.id = 'disc-lang-css';
  st.textContent = `
  .disc-lang{position:absolute;top:12px;right:12px;z-index:6;width:34px;height:34px;border-radius:9px;border:1px solid #3a4250;background:#12161c;color:#E8B84B;font:800 12px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.04em;cursor:pointer;display:grid;place-items:center;box-shadow:0 4px 14px rgba(0,0,0,.35)}
  .disc-lang:hover{border-color:#C9A84B;background:#1b1407;color:#ffd978}
  .disc-lang.izq{right:auto;left:12px}
  .disc-lang.alx{right:54px}`;   /* pegado a la IZQUIERDA de la X de cerrar (34px X en right:12 -> 12+34+8=54) */
  document.head.appendChild(st);
}
/* ¿El aviso va en español? Manda la elección guardada; si no hay, el idioma que diga la sección. */
export function discEs(porDefecto) {
  try { const v = localStorage.getItem(KEY); if (v === 'es' || v === 'en') return v === 'es'; } catch (_) {}
  return porDefecto === 'es' || porDefecto === true;
}
/* Pone el botón en la tarjeta. `reabrir` vuelve a pintar el aviso en el otro idioma (la sección borra el suyo y lo crea de nuevo). */
export function botonIdiomaDisc(card, es, reabrir, opts) {
  css(); if (!card) return null;
  try { if (getComputedStyle(card).position === 'static') card.style.position = 'relative'; } catch (_) {}
  const old = card.querySelector(':scope > .disc-lang'); if (old) old.remove();
  const b = document.createElement('button'); b.type = 'button'; b.className = 'disc-lang' + (opts && opts.izq ? ' izq' : '') + (opts && opts.alx ? ' alx' : '');
  b.textContent = es ? 'EN' : 'ES'; b.title = es ? 'Read this notice in English' : 'Leer este aviso en español'; b.setAttribute('aria-label', b.title);
  b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); try { localStorage.setItem(KEY, es ? 'en' : 'es'); } catch (_) {} try { reabrir(); } catch (_) {} };
  card.appendChild(b);
  // [REGLA GLOBAL tutoriales] en las ventanas de ayuda (alx: el botón va pegado a la X), junto al idioma va el botón
  // "Recorrido guiado" que reactiva y lanza el tutorial de la sección. Nunca en un disclaimer (ahí no debe salir).
  try { const TU = window.__dfTutor; if (TU && opts && opts.alx && !card.closest('[id*="disc"],[class*="disc"]')) TU.botonTour(card, { alx: true }); } catch (_) {}
  return b;
}
