/* assets/js/tutor/tutor.js — Tutoriales guiados "How it works" para TODOS los servicios de Análisis.
   Misma lógica que gustó en Señales: foco sobre el elemento, tarjeta con título y explicación, línea punteada curva con
   un punto desde la tarjeta hasta el elemento, EN/ES en la esquina de la tarjeta en todos los pasos.
   REGLAS GLOBALES (28 dic 2026): nunca arranca con un disclaimer abierto (lo detecta en el DOM y espera a que se acepte);
   ningún clic del recorrido llega a la página de detrás (los flyouts que enseña no se cierran); cada tarjeta tiene
   "Exit · no mostrar más" abajo a la izquierda, que apaga los tutoriales en toda la plataforma (tut-off) hasta que el
   usuario los pide a mano con el botón "Recorrido guiado" de la ventana de ayuda (botonTour). Las guías de cada
   servicio viven en assets/js/tutor/guias/<id>.js.

   API:
     guiar({ id, pasos, idioma, alTerminar })      arranca la guía (devuelve una promesa que resuelve al terminar)
     botonComoFunciona({ donde, id, pasos, clasico, idioma })   pone el botón ? estándar; 1ª vez guía, luego lo clásico
     primeraVez(id) / marcarVisto(id)             bandera por servicio en localStorage (tut-visto:<id>)
     autoArrancar({ id, pasos, idioma })          arranca sola si el disclaimer está firmado y la guía no se ha visto

   Paso: { sel, pos, t:{en,es}, d:{en,es}, lista:{en:[],es:[]}, antes: async(ctx)=>{}, despues: async(ctx)=>{} }
     sel: selector CSS o función que devuelve el elemento (o null = tarjeta centrada, sin foco).
     antes/despues: preparar la pantalla (abrir un menú, una pestaña, un flyout) y deshacerlo. */

const KEY = (id) => 'tut-visto:' + id;
const OFF = 'tut-off';   // [REGLA GLOBAL] el usuario apagó los tutoriales (Exit / no mostrar más); solo se reactivan a mano
export function toursApagados() { try { return localStorage.getItem(OFF) === '1'; } catch (_) { return false; } }
export function apagarTours(v = true) { try { if (v) localStorage.setItem(OFF, '1'); else localStorage.removeItem(OFF); } catch (_) {} }
/* ¿Hay un disclaimer (de la plataforma o de la sección) abierto en pantalla? Se detecta por el DOM, no por banderas:
   cualquier elemento visible cuyo id/clase contenga "disc" y que cubra al menos un cuarto de la pantalla. */
export function hayDisclaimerAbierto() {
  try {
    const A = innerWidth * innerHeight * 0.25;
    for (const e of document.querySelectorAll('[id*="disc"],[class*="disc"]')) {
      if (e.closest('#df-tut')) continue;
      const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const r = e.getBoundingClientRect(); if (r.width * r.height >= A) return true;
    }
  } catch (_) {}
  return false;
}
async function esperarSinDisclaimer(vivo) {
  const t0 = Date.now();
  while (hayDisclaimerAbierto()) { if (vivo && !vivo()) return false; if (Date.now() - t0 > 60 * 60 * 1000) return false; await esperar(400); }
  return true;
}
/* Guía registrada de la sección actual: la usa el botón "Recorrido guiado" de la ventana de ayuda (Hot Keywords). */
let _guia = null;
export function registrarGuia(g) { if (g && g.id && g.pasos) _guia = g; }
export function guiaActual() { return _guia; }
export function repetirGuia() { if (!_guia) return false; apagarTours(false); guiar({ ..._guia, forzar: true }); return true; }
const ICO_TOUR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8z"/></svg>';
/* Botón "Recorrido guiado" para la esquina superior derecha de una ventana de ayuda, pegado al botón de idioma. */
export function botonTour(card, opts) {
  estilos(); if (!card || !_guia) return null;
  try { if (getComputedStyle(card).position === 'static') card.style.position = 'relative'; } catch (_) {}
  const old = card.querySelector(':scope > .df-tour-btn'); if (old) old.remove();
  const es = idiomaActual() === 'es';
  const b = document.createElement('button'); b.type = 'button'; b.className = 'df-tour-btn' + (opts && opts.alx ? ' alx' : '') + (opts && opts.izq ? ' izq' : '');
  b.innerHTML = ICO_TOUR; b.title = es ? 'Volver a ver el recorrido guiado' : 'Replay the guided tour'; b.setAttribute('aria-label', b.title);
  b.onclick = (e) => {
    e.preventDefault(); e.stopPropagation();
    // cerrar la ventana de ayuda si es un overlay propio (hijo de body y fijo); si no, el recorrido sale encima igual
    try { let n = card; while (n && n.parentElement && n.parentElement !== document.body) n = n.parentElement; if (n && n !== card && getComputedStyle(n).position === 'fixed') n.remove(); else if (opts && opts.cerrar) opts.cerrar(); } catch (_) {}
    repetirGuia();
  };
  card.appendChild(b);
  return b;
}
try { window.__dfTutor = { botonTour, repetirGuia, guiaActual, toursApagados }; } catch (_) {}
export function primeraVez(id) { try { return !localStorage.getItem(KEY(id)); } catch (_) { return true; } }
export function marcarVisto(id) { try { localStorage.setItem(KEY(id), String(Date.now())); } catch (_) {} }
export function disclaimerFirmado() { try { return !!localStorage.getItem('an-disclaimer-ok'); } catch (_) {} return false; }
export function idiomaActual() { try { return (localStorage.getItem('tut-idioma') || localStorage.getItem('an-lang') || localStorage.getItem('lang') || 'en').slice(0, 2) === 'es' ? 'es' : 'en'; } catch (_) { return 'en'; } }

const CSS = `
#df-tut{position:fixed;inset:0;z-index:100000;font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#e8ecf1}
#df-tut .velo{position:absolute;inset:0}
#df-tut .spot{position:absolute;border-radius:12px;box-shadow:0 0 0 9999px rgba(3,5,8,.78);outline:2px dashed #E8B84B;outline-offset:4px;transition:all .25s ease;pointer-events:none}
#df-tut .spot.nada{box-shadow:0 0 0 9999px rgba(3,5,8,.78);outline:none;width:0;height:0}
#df-tut svg.guia{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
#df-tut .card{position:absolute;width:min(360px,calc(100vw - 24px));padding:16px 16px 14px;border-radius:14px;border:1px dashed rgba(232,184,75,.6);background:#0b0e13;box-shadow:0 30px 70px rgba(0,0,0,.75),0 0 0 1px rgba(232,184,75,.12);transition:left .25s ease,top .25s ease}
#df-tut .card .k{font-family:'IBM Plex Mono',monospace;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:#E8B84B;margin:0 0 6px;padding-right:70px}
#df-tut .card h6{margin:0 0 6px;font-size:15px;font-weight:700;line-height:1.25}
#df-tut .card p{margin:0 0 8px;font-size:12.5px;line-height:1.5;color:#c9d1dc}
#df-tut .card ul{margin:0 0 10px;padding-left:16px;font-size:12px;color:#9aa4b2;line-height:1.5}
#df-tut .card ul b{color:#e8ecf1}
#df-tut .card .row{display:flex;align-items:center;gap:8px;margin-top:4px}
#df-tut .card .n{margin:0 auto;font-family:'IBM Plex Mono',monospace;font-size:10px;color:#6f7a88;letter-spacing:.08em;white-space:nowrap}
#df-tut .card .btn.exit{height:30px;padding:0 10px;font-size:11px;font-weight:700;color:#9aa4b2;border-color:rgba(255,255,255,.14);white-space:nowrap}
#df-tut .card .btn.exit:hover{color:#ffb4b4;border-color:rgba(255,120,120,.5)}
.df-tour-btn{position:absolute;top:12px;right:54px;z-index:6;width:34px;height:34px;border-radius:9px;border:1px solid #3a4250;background:#12161c;color:#E8B84B;cursor:pointer;display:grid;place-items:center;box-shadow:0 4px 14px rgba(0,0,0,.35)}
.df-tour-btn svg{width:16px;height:16px}
.df-tour-btn:hover{border-color:#C9A84B;background:#1b1407;color:#ffd978}
.df-tour-btn.alx{right:96px}
.df-tour-btn.izq{right:auto;left:54px}
#df-tut .card .btn{height:32px;padding:0 14px;border-radius:9px;border:1px solid #E8B84B;background:#E8B84B;color:#1a1300;font-weight:800;font-size:12px;cursor:pointer}
#df-tut .card .btn.ghost{background:none;color:#c9d1dc;border-color:rgba(255,255,255,.18)}
#df-tut .card .lang{position:absolute;top:10px;right:10px;display:inline-flex;border:1px solid rgba(255,255,255,.18);border-radius:8px;overflow:hidden}
#df-tut .card .lang button{height:24px;padding:0 8px;border:0;background:none;color:#9aa4b2;font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:700;cursor:pointer}
#df-tut .card .lang button.on{background:rgba(232,184,75,.16);color:#E8B84B}
#df-tut .card .sw{display:inline-block;width:10px;height:10px;border-radius:3px;vertical-align:-1px;margin-right:5px}
.df-hb{width:30px;height:30px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:none;color:#9aa4b2;display:inline-grid;place-items:center;cursor:pointer;flex:0 0 auto}
.df-hb svg{width:16px;height:16px}
.df-hb:hover{color:#E8B84B;border-color:rgba(232,184,75,.5)}
#df-ley{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(3,5,8,.72);font-family:'Plus Jakarta Sans',system-ui,sans-serif;color:#e8ecf1}
#df-ley .box{position:relative;width:min(520px,calc(100vw - 24px));max-height:88vh;overflow:auto;padding:20px 20px 16px;border-radius:16px;border:1px solid rgba(232,184,75,.4);background:#0b0e13;box-shadow:0 30px 70px rgba(0,0,0,.7)}
#df-ley .k{font-family:'IBM Plex Mono',monospace;font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:#E8B84B;margin:0 0 6px}
#df-ley h5{margin:0 0 12px;font-size:17px;padding-right:90px}
#df-ley .f{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-top:1px solid rgba(255,255,255,.06);font-size:12.5px;line-height:1.45;color:#c9d1dc}
#df-ley .f i{flex:0 0 14px;width:14px;height:14px;border-radius:4px;margin-top:2px}
#df-ley .f b{color:#e8ecf1}
#df-ley .x{position:absolute;top:12px;right:12px;width:28px;height:28px;border-radius:8px;border:1px solid rgba(255,255,255,.18);background:none;color:#c9d1dc;cursor:pointer;font-size:15px}
#df-ley .lang{position:absolute;top:12px;right:48px;display:inline-flex;border:1px solid rgba(255,255,255,.18);border-radius:8px;overflow:hidden}
#df-ley .lang button{height:28px;padding:0 9px;border:0;background:none;color:#9aa4b2;font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:700;cursor:pointer}
#df-ley .lang button.on{background:rgba(232,184,75,.16);color:#E8B84B}
#df-ley .pie{margin-top:12px;display:flex;justify-content:flex-end}
#df-ley .pie button{height:32px;padding:0 14px;border-radius:9px;border:1px solid rgba(232,184,75,.5);background:none;color:#E8B84B;font-weight:700;font-size:12px;cursor:pointer}
@media (max-width:640px){#df-tut .card{width:calc(100vw - 20px)}}
`;
function estilos() { if (document.getElementById('df-tut-css')) return; const st = document.createElement('style'); st.id = 'df-tut-css'; st.textContent = CSS; document.head.appendChild(st); }

export const ICO_HELP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>';

const el = (sel) => { if (!sel) return null; if (typeof sel === 'function') { try { return sel() || null; } catch (_) { return null; } } try { return document.querySelector(sel); } catch (_) { return null; } };
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const T = { en: { of: 'of', next: 'Next', done: 'Done', guide: 'Guided tour', exit: 'Exit · don\'t show again' }, es: { of: 'de', next: 'Siguiente', done: 'Listo', guide: 'Recorrido guiado', exit: 'Salir · no mostrar más' } };

/* Arranca la guia. No se puede cerrar antes del final: no hay X, Escape no hace nada y el velo no cierra. */
export function guiar({ id, pasos, idioma, alTerminar, vivo, forzar }) {
  estilos();
  registrarGuia({ id, pasos, idioma, vivo });
  return new Promise(async (resolver) => {
    const sigueVivo = () => { try { return !vivo || !!vivo(); } catch (_) { return true; } };
    if (!sigueVivo()) { resolver(false); return; }
    // [REGLA GLOBAL] el recorrido nunca sale con un disclaimer abierto: espera a que el usuario lo acepte
    if (!(await esperarSinDisclaimer(vivo))) { resolver(false); return; }
    if (!forzar && toursApagados()) { resolver(false); return; }
    const viejo = document.getElementById('df-tut'); if (viejo) viejo.remove();
    let lang = idioma || idiomaActual(); let i = 0; let ctx = { lang };
    const root = document.createElement('div'); root.id = 'df-tut';
    root.innerHTML = '<div class="velo"></div><div class="spot"></div><svg class="guia"><path fill="none" stroke="rgba(232,184,75,.85)" stroke-width="1.6" stroke-dasharray="4 5"/><circle r="4" fill="#E8B84B"/><circle r="3.5" fill="none" stroke="#E8B84B" stroke-width="1.5"/></svg><div class="card"></div>';
    document.body.appendChild(root);
    const spot = root.querySelector('.spot'), card = root.querySelector('.card'), pth = root.querySelector('path'), d1 = root.querySelectorAll('circle')[0], d2 = root.querySelectorAll('circle')[1];
    const bloquear = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); } };
    window.addEventListener('keydown', bloquear, true);
    let enPaso = false;
    // [REGLA GLOBAL] escudo: ningún clic del recorrido llega a la página de detrás (así los flyouts que se están
    // enseñando no se cierran al "tocar fuera"), y los botones de la tarjeta se atienden aquí, en captura, para que
    // ningún otro manejador se les adelante (el Next era "una imagen plana" por eso).
    const accion = (b) => {
      if (b.dataset.l) { lang = b.dataset.l; try { localStorage.setItem('tut-idioma', lang); } catch (_) {} enPaso = false; pintar(); return; }
      if (b.dataset.act === 'exit') { salir(); return; }
      if (b.dataset.act === 'next') { siguiente(); }
    };
    const TIPOS = ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchend', 'contextmenu'];
    const escudo = (e) => {
      const t = e.target; if (!(t instanceof Node) || !root.contains(t)) return;
      e.stopPropagation();
      if (card.contains(t)) { if (e.type === 'click') { const b = t.closest('button'); if (b && card.contains(b)) { e.preventDefault(); accion(b); } } return; }
      if (e.cancelable && e.type !== 'touchstart' && e.type !== 'touchend') e.preventDefault();
    };
    TIPOS.forEach((tp) => window.addEventListener(tp, escudo, true));
    const quitarEscudo = () => TIPOS.forEach((tp) => window.removeEventListener(tp, escudo, true));
    const pintar = async () => {
      if (enPaso) return; enPaso = true;
      if (!sigueVivo()) { abortar(); return; }   // la seccion se cerro o no llego a cargar: fuera sin marcar como visto
      const p = pasos[i]; const last = i === pasos.length - 1; ctx.lang = lang;
      try { if (p.antes) await p.antes(ctx); } catch (_) {}
      await esperar(p.espera || 120);
      let e = el(p.sel); let r = null;
      if (e && !e.getBoundingClientRect && e.width != null) { r = { left: e.left, top: e.top, width: e.width, height: e.height, right: e.left + e.width, bottom: e.top + e.height }; e = null; if (!(r.width > 0 && r.height > 0)) r = null; }   // rectangulo directo (cosas pintadas en canvas)
      else if (e) { try { e.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (_) {} await esperar(60); r = e.getBoundingClientRect(); if (!(r.width > 0 && r.height > 0)) { e = null; r = null; } }
      const tx = (v) => (v && (v[lang] || v.en)) || '';
      const lista = p.lista && (p.lista[lang] || p.lista.en);
      card.innerHTML = `<span class="lang"><button type="button" data-l="en" class="${lang === 'en' ? 'on' : ''}">EN</button><button type="button" data-l="es" class="${lang === 'es' ? 'on' : ''}">ES</button></span>`
        + `<p class="k">${p.k ? tx(p.k) : T[lang].guide}</p><h6>${tx(p.t)}</h6>${tx(p.d) ? `<p>${tx(p.d)}</p>` : ''}`
        + (lista && lista.length ? `<ul>${lista.map((x) => `<li>${x}</li>`).join('')}</ul>` : '')
        + `<div class="row"><button class="btn ghost exit" type="button" data-act="exit">${T[lang].exit}</button><span class="n">${i + 1} ${T[lang].of} ${pasos.length}</span><button class="btn" type="button" data-act="next" id="df-tut-next">${last ? T[lang].done : T[lang].next}</button></div>`;
      // Foco
      if (r) { spot.className = 'spot'; spot.style.left = (r.left - 6) + 'px'; spot.style.top = (r.top - 6) + 'px'; spot.style.width = (r.width + 12) + 'px'; spot.style.height = (r.height + 12) + 'px'; }
      else { spot.className = 'spot nada'; spot.style.left = '50%'; spot.style.top = '50%'; }
      // Tarjeta: a la derecha del elemento; si no cabe, izquierda; si no, debajo o encima. Sin elemento: centrada.
      const cw = Math.min(360, innerWidth - 24), ch = card.offsetHeight || 220; const G = 40;
      let left, top, lado;
      const prefer = p.pos || 'auto';
      if (!r) { left = innerWidth / 2 - cw / 2; top = innerHeight / 2 - ch / 2; lado = 'centro'; }
      else {
        const cabeDer = r.right + G + cw <= innerWidth - 12, cabeIzq = r.left - G - cw >= 12, cabeAbajo = r.bottom + G + ch <= innerHeight - 12, cabeArriba = r.top - G - ch >= 12;
        lado = prefer !== 'auto' ? prefer : cabeDer ? 'right' : cabeIzq ? 'left' : cabeAbajo ? 'bottom' : cabeArriba ? 'top' : 'bottom';
        if (lado === 'right') { left = r.right + G; top = r.top; }
        else if (lado === 'left') { left = r.left - G - cw; top = r.top; }
        else if (lado === 'top') { left = r.left + r.width / 2 - cw / 2; top = r.top - G - ch; }
        else { left = r.left + r.width / 2 - cw / 2; top = r.bottom + G; }
        left = Math.max(12, Math.min(innerWidth - cw - 12, left)); top = Math.max(12, Math.min(innerHeight - ch - 12, top));
      }
      card.style.left = left + 'px'; card.style.top = top + 'px';
      // Linea guia punteada con punto, desde el borde de la tarjeta hasta el elemento
      await esperar(30);
      if (!r) { pth.setAttribute('d', ''); d1.setAttribute('r', 0); d2.setAttribute('r', 0); }
      else {
        const c = { left, top, width: cw, height: ch, right: left + cw, bottom: top + ch }; let a, b;   // posicion FINAL (la tarjeta tiene transicion)
        if (c.left >= r.right) { a = [c.left, c.top + Math.min(c.height / 2, 60)]; b = [r.right + 8, r.top + r.height / 2]; }
        else if (c.right <= r.left) { a = [c.right, c.top + Math.min(c.height / 2, 60)]; b = [r.left - 8, r.top + r.height / 2]; }
        else if (c.top >= r.bottom) { a = [c.left + c.width / 2, c.top]; b = [r.left + r.width / 2, r.bottom + 8]; }
        else { a = [c.left + c.width / 2, c.bottom]; b = [r.left + r.width / 2, r.top - 8]; }
        const dx = (b[0] - a[0]) / 2, dy = (b[1] - a[1]) / 2; const horiz = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]);
        const c1 = horiz ? [a[0] + dx, a[1]] : [a[0], a[1] + dy], c2 = horiz ? [b[0] - dx, b[1]] : [b[0], b[1] - dy];
        pth.setAttribute('d', `M${a[0]},${a[1]} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${b[0]},${b[1]}`);
        d1.setAttribute('r', 4); d1.setAttribute('cx', a[0]); d1.setAttribute('cy', a[1]); d2.setAttribute('r', 3.5); d2.setAttribute('cx', b[0]); d2.setAttribute('cy', b[1]);
      }
      enPaso = false;
    };
    let avanzando = false;
    const siguiente = async () => {
      if (avanzando) return; avanzando = true;
      const p = pasos[i]; const last = i === pasos.length - 1;
      enPaso = false;
      try { if (p.despues) await p.despues(ctx); } catch (_) {}
      avanzando = false;
      if (last) { terminar(); return; }
      i++; pintar();
    };
    const limpiar = () => { window.removeEventListener('keydown', bloquear, true); quitarEscudo(); root.remove(); };
    const abortar = () => { limpiar(); resolver(false); };
    /* Exit: anula el recorrido y apaga los tutoriales en toda la plataforma hasta que el usuario los pida a mano. */
    const salir = async () => { const p = pasos[i]; try { if (p.despues) await p.despues(ctx); } catch (_) {} apagarTours(true); marcarVisto(id); limpiar(); resolver(false); };
    const vigia = setInterval(() => { if (!document.getElementById('df-tut')) { clearInterval(vigia); return; } if (!sigueVivo()) { clearInterval(vigia); abortar(); } }, 700);
    const terminar = () => { limpiar(); marcarVisto(id); try { alTerminar && alTerminar(); } catch (_) {} resolver(true); };
    const onResize = () => { if (document.getElementById('df-tut')) { enPaso = false; pintar(); } else window.removeEventListener('resize', onResize); };
    window.addEventListener('resize', onResize);
    pintar();
  });
}

/* Boton ? estandar. 1ª vez: guia completa. Despues: lo clasico del servicio (leyenda de colores) si lo tiene; si no, la guia otra vez. */
export function botonComoFunciona({ donde, id, pasos, clasico, idioma, antesDe, vivo }) {
  estilos();
  const cont = typeof donde === 'string' ? document.querySelector(donde) : donde; if (!cont) return null;
  let b = cont.querySelector('.df-hb[data-tut="' + id + '"]');
  if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'df-hb'; b.dataset.tut = id; b.title = 'How it works'; b.setAttribute('aria-label', 'How it works'); b.innerHTML = ICO_HELP; if (antesDe && antesDe.parentNode === cont) cont.insertBefore(b, antesDe); else cont.appendChild(b); }
  registrarGuia({ id, pasos, idioma, vivo });
  b.onclick = async () => { if ((primeraVez(id) && !toursApagados()) || !clasico) await guiar({ id, pasos: typeof pasos === 'function' ? pasos() : pasos, idioma, vivo, forzar: true }); else { try { clasico(); } catch (_) {} } };
  return b;
}

/* Arranque automatico al entrar por primera vez a un servicio (solo con el disclaimer firmado). Devuelve true si arranco. */
export async function autoArrancar({ id, pasos, idioma, espera = 900, vivo }) {
  registrarGuia({ id, pasos, idioma, vivo });
  if (toursApagados() || !disclaimerFirmado() || !primeraVez(id)) return false;
  await esperar(espera);
  if (!(await esperarSinDisclaimer(vivo))) return false;   // [REGLA GLOBAL] nunca antes ni durante el disclaimer
  await esperar(250);
  if (document.getElementById('df-tut')) return false;
  if (vivo && !vivo()) return false;
  if (toursApagados() || !primeraVez(id)) return false;
  await guiar({ id, pasos: typeof pasos === 'function' ? pasos() : pasos, idioma, vivo });
  return true;
}

/* Leyenda clasica (lo que sale al tocar ? despues de la primera vez, en los servicios que no tenian la suya):
   titulo, filas de color + texto, EN/ES en la esquina, X para cerrar y un boton para repetir el recorrido. */
export function mostrarLeyenda({ id, titulo, filas, pasos, idioma }) {
  estilos(); const viejo = document.getElementById('df-ley'); if (viejo) viejo.remove();
  let lang = idioma || idiomaActual();
  const root = document.createElement('div'); root.id = 'df-ley'; document.body.appendChild(root);
  const tx = (v) => (v && (v[lang] || v.en)) || '';
  const pintar = () => {
    root.innerHTML = `<div class="box"><span class="lang"><button type="button" data-l="en" class="${lang === 'en' ? 'on' : ''}">EN</button><button type="button" data-l="es" class="${lang === 'es' ? 'on' : ''}">ES</button></span><button class="x" type="button" aria-label="Close">×</button>`
      + `<p class="k">How it works</p><h5>${tx(titulo)}</h5>` + filas.map((f) => `<div class="f">${f.color ? `<i style="background:${f.color}"></i>` : ''}<span>${tx(f)}</span></div>`).join('')
      + (pasos ? `<div class="pie"><button type="button" class="rep">${lang === 'es' ? 'Repetir el recorrido guiado' : 'Replay the guided tour'}</button></div>` : '') + '</div>';
    root.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { lang = b.dataset.l; try { localStorage.setItem('tut-idioma', lang); } catch (_) {} pintar(); });
    root.querySelector('.x').onclick = () => root.remove(); root.onclick = (e) => { if (e.target === root) root.remove(); };
    const rep = root.querySelector('.rep'); if (rep) rep.onclick = () => { root.remove(); apagarTours(false); guiar({ id, pasos: typeof pasos === 'function' ? pasos() : pasos, idioma: lang, forzar: true }); };
    try { botonTour(root.querySelector('.box'), { alx: true }); } catch (_) {}
  };
  pintar();
}
