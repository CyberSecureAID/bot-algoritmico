/* assets/js/tutorial.js — Tutorial guiado comun a todas las secciones.
   Enfoca cada elemento real de la pantalla (foco recortado en el velo), pone la tarjeta un poco
   separada y une la tarjeta con el elemento mediante una linea punteada curva que termina en un
   punto sobre el elemento. Botones: Next (o Done al final), X para salir y ES/EN: si el usuario
   cambia el idioma en cualquier paso, el resto del tutorial sigue en ese idioma y queda guardado
   en el perfil (cco-idioma). Los pasos cuyo elemento no esta en pantalla (p. ej. requiere wallet)
   se saltan solos. No guarda nada mas que la marca de "ya visto" en localStorage.

   iniciarTutorial({ clave: 'swap', pasos: [{ sel: '#sw-amt', en: { t, p }, es: { t, p } }, ...], alTerminar })
   tutorialVisto(clave) -> bool */

const KEY_IDIOMA = 'cco-idioma';
const idioma = () => { try { return localStorage.getItem(KEY_IDIOMA) === 'es' ? 'es' : 'en'; } catch (_) { return 'en'; } };
const fijarIdioma = (id) => { try { localStorage.setItem(KEY_IDIOMA, id); localStorage.setItem(KEY_IDIOMA + '-elegido', '1'); } catch (_) {} };
const esc = (t) => String(t ?? '').replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const T = { en: { next: 'Next', done: 'Done', of: 'of', close: 'Close tutorial' }, es: { next: 'Siguiente', done: 'Listo', of: 'de', close: 'Cerrar tutorial' } };
const X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';

export const tutorialVisto = (clave) => { try { return localStorage.getItem('tut-' + clave) === '1'; } catch (_) { return false; } };
const marcarVisto = (clave) => { try { localStorage.setItem('tut-' + clave, '1'); } catch (_) {} };

const CSS = `
  #tut{position:fixed;inset:0;z-index:2147483600;font-family:'Plus Jakarta Sans',system-ui,sans-serif;animation:tutIn .22s ease both}
  @keyframes tutIn{from{opacity:0}to{opacity:1}}
  #tut svg.velo{position:absolute;inset:0;width:100%;height:100%}
  #tut svg.velo .sombra{fill:rgba(3,5,9,.8)}
  #tut svg.velo .aro{fill:none;stroke:#E8B84B;stroke-width:1.5;filter:drop-shadow(0 0 10px rgba(232,184,75,.55))}
  #tut svg.linea{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;overflow:visible}
  #tut svg.linea path{fill:none;stroke:#E8B84B;stroke-width:2;stroke-dasharray:4 6;stroke-linecap:round;filter:drop-shadow(0 0 6px rgba(232,184,75,.5))}
  #tut svg.linea .pto{fill:#E8B84B;filter:drop-shadow(0 0 8px rgba(232,184,75,.9))}
  #tut svg.linea .pto2{fill:none;stroke:#E8B84B;stroke-width:1.5;opacity:.6;animation:tutPulso 1.6s ease-out infinite}
  @keyframes tutPulso{0%{r:5;opacity:.7}100%{r:14;opacity:0}}
  #tut .card{position:absolute;box-sizing:border-box;width:320px;max-width:calc(100vw - 24px);background:linear-gradient(180deg,#141921,#0a0d12);border:1px solid rgba(232,184,75,.5);border-radius:16px;padding:16px 16px 14px;box-shadow:0 26px 70px rgba(0,0,0,.75);color:#f3f5f7;transition:top .28s cubic-bezier(.2,.8,.2,1),left .28s cubic-bezier(.2,.8,.2,1)}
  #tut .card .top{display:flex;align-items:center;gap:6px;margin-bottom:8px}
  #tut .card .n{font:700 10px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.8px;color:#E8B84B;text-transform:uppercase;flex:1}
  #tut .card button.lg,#tut .card button.x{width:28px;height:28px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:none;color:#8a93a0;cursor:pointer;padding:0;display:grid;place-items:center;font:700 10.5px 'IBM Plex Mono',ui-monospace,monospace}
  #tut .card button.lg{color:#E8B84B}
  #tut .card button.lg:hover,#tut .card button.x:hover{border-color:rgba(232,184,75,.5)}
  #tut .card button.x svg{width:12px;height:12px}
  #tut .card h4{margin:0 0 6px;font:700 16px 'Chakra Petch',system-ui,sans-serif;color:#fff}
  #tut .card p{margin:0;font-size:13px;line-height:1.6;color:#c4cad3}
  #tut .card .bar{display:flex;align-items:center;gap:8px;margin-top:12px}
  #tut .card .dots{display:flex;gap:4px;flex:1}
  #tut .card .dots i{width:6px;height:6px;border-radius:2px;background:rgba(255,255,255,.14)}
  #tut .card .dots i.on{background:#E8B84B}
  #tut .card button.next{height:34px;padding:0 16px;border-radius:9px;border:0;background:linear-gradient(180deg,#f3cd6a,#d9a63a);color:#141004;font:700 12.5px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}
  #tut .card button.next::after{content:attr(data-t)}
  @media(max-width:520px){#tut .card{width:calc(100vw - 24px)}}`;

export function iniciarTutorial(opts) {
  const pasos = (opts.pasos || []).filter((p) => p && p.sel);
  if (!pasos.length) return null;
  const old = document.getElementById('tut-host'); if (old) old.remove();
  const host = document.createElement('div'); host.id = 'tut-host';
  const sh = host.attachShadow({ mode: 'open' });
  const root = document.createElement('div'); root.id = 'tut';
  const st = document.createElement('style'); st.textContent = CSS; sh.appendChild(st); sh.appendChild(root);
  root.innerHTML = '<svg class="velo"><defs><mask id="tut-m"><rect width="100%" height="100%" fill="#fff"/><rect class="hueco" rx="12" ry="12" fill="#000"/></mask></defs><rect class="sombra" width="100%" height="100%" mask="url(#tut-m)"/><rect class="aro" rx="12" ry="12"/></svg><svg class="linea"><path d=""/><circle class="pto2" r="5"/><circle class="pto" r="4.5"/></svg><div class="card"></div>';
  document.body.appendChild(host);
  const velo = root.querySelector('.velo'), hueco = root.querySelector('.hueco'), aro = root.querySelector('.aro');
  const linea = root.querySelector('.linea path'), pto = root.querySelector('.pto'), pto2 = root.querySelector('.pto2'), card = root.querySelector('.card');
  let i = -1, el = null, raf = 0, perdidos = 0;

  const salir = (fin) => { cancelAnimationFrame(raf); window.removeEventListener('resize', pintar); window.removeEventListener('scroll', pintar, true); host.remove(); marcarVisto(opts.clave); if (opts.alTerminar) opts.alTerminar(!!fin); };
  const buscar = (p) => { try { const e = document.querySelector(p.sel); if (!e) return null; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return null; const st = getComputedStyle(e); if (st.visibility === 'hidden' || st.display === 'none') return null; return e; } catch (_) { return null; } };
  const siguienteValido = (desde) => { for (let k = desde; k < pasos.length; k++) { if (buscar(pasos[k])) return k; } return -1; };

  function tarjeta(p) {
    const L = idioma(), t = T[L], tx = p[L] || p.en;
    card.innerHTML = `<div class="top"><span class="n">${i + 1} ${t.of} ${pasos.length}</span><button class="lg" type="button">${L === 'es' ? 'EN' : 'ES'}</button><button class="x" type="button" aria-label="${t.close}">${X}</button></div><h4>${esc(tx.t)}</h4><p>${esc(tx.p)}</p><div class="bar"><div class="dots">${pasos.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div><button class="next" type="button" data-t="${siguienteValido(i + 1) < 0 ? t.done : t.next}"></button></div>`;
    card.querySelector('.x').onclick = () => salir(false);
    card.querySelector('.lg').onclick = () => { fijarIdioma(L === 'es' ? 'en' : 'es'); tarjeta(p); pintar(); };
    card.querySelector('.next').onclick = () => { const k = siguienteValido(i + 1); if (k < 0) salir(true); else ir(k); };
  }

  function pintar() {
    if (!el || !el.isConnected) {
      // La seccion pudo repintar su panel: se vuelve a buscar el mismo elemento; si no esta, el siguiente que exista.
      el = buscar(pasos[i]);
      if (!el) { const k = siguienteValido(i + 1); if (k >= 0) return ir(k); perdidos++; if (perdidos > 120) return salir(true); return; }
    }
    perdidos = 0;
    const r = el.getBoundingClientRect(), pad = 8;
    const hx = r.left - pad, hy = r.top - pad, hw = r.width + pad * 2, hh = r.height + pad * 2;
    [hueco, aro].forEach((n) => { n.setAttribute('x', hx); n.setAttribute('y', hy); n.setAttribute('width', hw); n.setAttribute('height', hh); });
    // Tarjeta: en el lado con mas sitio, separada 34 px del elemento y sin salirse de la pantalla.
    const W = innerWidth, H = innerHeight, cw = card.offsetWidth || Math.min(320, W - 24), ch = card.offsetHeight || 170, sep = 34;
    const espacio = { abajo: H - (hy + hh), arriba: hy, der: W - (hx + hw), izq: hx };
    let lado = 'abajo';
    if (espacio.abajo < ch + sep && espacio.arriba >= ch + sep) lado = 'arriba';
    if (W > 760 && espacio.abajo < ch + sep && espacio.arriba < ch + sep) lado = espacio.der >= espacio.izq ? 'der' : 'izq';
    let cx, cy;
    if (lado === 'abajo') { cy = hy + hh + sep; cx = hx + hw / 2 - cw / 2 + 40; }
    else if (lado === 'arriba') { cy = hy - sep - ch; cx = hx + hw / 2 - cw / 2 + 40; }
    else if (lado === 'der') { cx = hx + hw + sep; cy = hy + hh / 2 - ch / 2 + 30; }
    else { cx = hx - sep - cw; cy = hy + hh / 2 - ch / 2 + 30; }
    cx = Math.max(12, Math.min(W - cw - 12, cx)); cy = Math.max(12, Math.min(H - ch - 12, cy));
    card.style.left = cx + 'px'; card.style.top = cy + 'px';
    // Linea punteada curva: sale del borde de la tarjeta y acaba en un punto sobre el borde del elemento.
    const ex = Math.max(hx + 10, Math.min(hx + hw - 10, cx + cw / 2));
    let x1, y1, x2, y2;
    if (lado === 'abajo') { x1 = cx + Math.min(cw - 30, Math.max(30, ex - cx)); y1 = cy; x2 = ex; y2 = hy + hh; }
    else if (lado === 'arriba') { x1 = cx + Math.min(cw - 30, Math.max(30, ex - cx)); y1 = cy + ch; x2 = ex; y2 = hy; }
    else if (lado === 'der') { x1 = cx; y1 = cy + Math.min(ch - 24, Math.max(24, hy + hh / 2 - cy)); x2 = hx + hw; y2 = hy + hh / 2; }
    else { x1 = cx + cw; y1 = cy + Math.min(ch - 24, Math.max(24, hy + hh / 2 - cy)); x2 = hx; y2 = hy + hh / 2; }
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const k = Math.min(60, len * .35), qx = mx - dy / len * k, qy = my + dx / len * k;   // parabola hacia un lado
    linea.setAttribute('d', `M${x1},${y1} Q${qx},${qy} ${x2},${y2}`);
    pto.setAttribute('cx', x2); pto.setAttribute('cy', y2); pto2.setAttribute('cx', x2); pto2.setAttribute('cy', y2);
  }

  function ir(k) {
    i = k; el = buscar(pasos[k]); if (!el) { const n = siguienteValido(k + 1); if (n < 0) return salir(true); return ir(n); }
    try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); } catch (_) {}
    tarjeta(pasos[k]);
    let n = 0; const loop = () => { pintar(); if (n++ < 40) raf = requestAnimationFrame(loop); }; cancelAnimationFrame(raf); loop();
  }
  window.addEventListener('resize', pintar); window.addEventListener('scroll', pintar, true);
  velo.onclick = (e) => { e.stopPropagation(); };
  const primero = siguienteValido(0); if (primero < 0) { host.remove(); return null; }
  ir(primero);
  return { cerrar: () => salir(false) };
}
