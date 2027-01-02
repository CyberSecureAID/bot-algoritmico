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
  #tut .card{position:absolute;box-sizing:border-box;width:320px;max-width:calc(100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;background:linear-gradient(180deg,#141921,#0a0d12);border:1px solid rgba(232,184,75,.5);border-radius:16px;padding:16px 16px 14px;box-shadow:0 26px 70px rgba(0,0,0,.75);color:#f3f5f7;transition:top .28s cubic-bezier(.2,.8,.2,1),left .28s cubic-bezier(.2,.8,.2,1)}
  #tut .card .top{display:flex;align-items:center;gap:6px;margin-bottom:8px}
  #tut .card .n{font:700 10px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.8px;color:#E8B84B;text-transform:uppercase;flex:1}
  #tut .card button.lg,#tut .card button.x{width:28px;height:28px;border-radius:8px;border:1px solid rgba(255,255,255,.14);background:none;color:#8a93a0;cursor:pointer;padding:0;display:grid;place-items:center;font:700 10.5px 'IBM Plex Mono',ui-monospace,monospace}
  #tut .card button.lg{color:#E8B84B}
  #tut .card button.lg:hover,#tut .card button.x:hover{border-color:rgba(232,184,75,.5)}
  #tut .card button.x svg{width:12px;height:12px}
  #tut .card h4{margin:0 0 6px;font:700 16px 'Chakra Petch',system-ui,sans-serif;color:#fff}
  #tut .card p{margin:0;font-size:13px;line-height:1.6;color:#c4cad3}
  #tut .card .bar{display:flex;align-items:center;gap:8px;margin-top:12px}
  #tut .card .salir{height:34px;padding:0 13px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:none;color:#8a93a0;cursor:pointer;font:700 12px 'Chakra Petch',system-ui,sans-serif;transition:color .12s,border-color .12s}
.salir:hover{color:#eaecef;border-color:rgba(255,255,255,.3)}
.dots{display:flex;gap:4px;flex:1}
  #tut .card .dots i{width:6px;height:6px;border-radius:2px;background:rgba(255,255,255,.14)}
  #tut .card .dots i.on{background:#E8B84B}
  #tut .card button.next{height:34px;padding:0 16px;border-radius:9px;border:0;background:linear-gradient(180deg,#f3cd6a,#d9a63a);color:#141004;font:700 12.5px 'Chakra Petch',system-ui,sans-serif;cursor:pointer;transition:transform .09s ease,filter .09s ease,box-shadow .09s ease}
  #tut .card button.next::after{content:attr(data-t)}
  #tut .card button.next:hover{filter:brightness(1.05)}
  #tut .card button.next:active{transform:scale(.94);filter:brightness(.9);box-shadow:inset 0 2px 6px rgba(0,0,0,.35)}
  #tut .card button.lg,#tut .card button.x{transition:transform .09s ease,border-color .12s ease}
  #tut .card button.lg:active,#tut .card button.x:active{transform:scale(.9);border-color:rgba(232,184,75,.6)}
  @media(max-width:520px){#tut .card{width:calc(100vw - 24px)}}`;

export function iniciarTutorial(opts) {
  const pasos = (opts.pasos || []).filter((p) => p && (p.sel || p.centro));   // centro: paso de bienvenida centrado, sin elemento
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
  const siguienteValido = (desde) => { for (let k = desde; k < pasos.length; k++) { if (pasos[k].centro || buscar(pasos[k])) return k; } return -1; };

  function tarjeta(p) {
    const L = idioma(), t = T[L], tx = p[L] || p.en;
    card.innerHTML = `<div class="top"><span class="n">${i + 1} ${t.of} ${pasos.length}</span><button class="lg" type="button">${L === 'es' ? 'EN' : 'ES'}</button><button class="x" type="button" aria-label="${t.close}">${X}</button></div><h4>${esc(tx.t)}</h4><p>${esc(tx.p)}</p><div class="bar"><button class="salir" type="button">${L === 'es' ? 'Salir' : 'Exit'}</button><div class="dots">${pasos.map((_, k) => `<i class="${k <= i ? 'on' : ''}"></i>`).join('')}</div><button class="next" type="button" data-t="${siguienteValido(i + 1) < 0 ? t.done : t.next}"></button></div>`;
    card.querySelector('.x').onclick = () => salir(false);
    card.querySelector('.salir').onclick = () => salir(false);
    card.querySelector('.lg').onclick = () => { fijarIdioma(L === 'es' ? 'en' : 'es'); tarjeta(p); pintar(); };
    card.querySelector('.next').onclick = () => { const k = siguienteValido(i + 1); if (k < 0) salir(true); else ir(k); };
  }

  /* Contenedor con scroll que manda sobre el elemento (la seccion puede tener su propio panel con scroll). */
  function scrollerDe(e) {
    let n = e.parentElement;
    while (n && n !== document.body) { const st = getComputedStyle(n); if (/(auto|scroll)/.test(st.overflowY) && n.scrollHeight > n.clientHeight + 4) return n; n = n.parentElement; }
    return document.scrollingElement || document.documentElement;
  }
  let intentoScroll = 0;
  function pintar() {
    if (pasos[i] && pasos[i].centro) {   // bienvenida: tarjeta centrada, sin hueco ni linea
      hueco.setAttribute('width', 0); hueco.setAttribute('height', 0); aro.setAttribute('width', 0); aro.setAttribute('height', 0);
      linea.setAttribute('d', ''); pto.setAttribute('cx', -99); pto2.setAttribute('cx', -99);
      const W = innerWidth, H = innerHeight, cw = card.offsetWidth || Math.min(380, W - 24), ch = card.offsetHeight || 200;
      card.style.left = Math.round((W - cw) / 2) + 'px'; card.style.top = Math.round((H - ch) / 2) + 'px';
      return;
    }
    if (!el || !el.isConnected) {
      // La seccion pudo repintar su panel: se vuelve a buscar el mismo elemento; si no esta, el siguiente que exista.
      el = buscar(pasos[i]);
      if (!el) { const k = siguienteValido(i + 1); if (k >= 0) return ir(k); perdidos++; if (perdidos > 120) return salir(true); return; }
    }
    perdidos = 0;
    const r = el.getBoundingClientRect(), pad = 8;
    // Un elemento mas alto que la pantalla (una lista, una seccion entera): se enfoca su parte visible de arriba.
    const grande = r.height > innerHeight * .55;
    const hx = r.left - pad, hy = Math.max(grande ? 4 : -1e9, r.top - pad), hw = r.width + pad * 2;
    const hh = grande ? Math.min(r.bottom - hy, innerHeight * .42) : r.height + pad * 2;
    [hueco, aro].forEach((n) => { n.setAttribute('x', hx); n.setAttribute('y', hy); n.setAttribute('width', hw); n.setAttribute('height', hh); });
    const W = innerWidth, H = innerHeight, M = 12, sep = W > 760 ? 34 : 26;
    const cw = card.offsetWidth || Math.min(320, W - 2 * M), ch = card.offsetHeight || 170;
    // Lado con sitio REAL para la tarjeta entera (sin recortes ni encima del elemento).
    const cabe = { abajo: H - (hy + hh) >= ch + sep + M, arriba: hy >= ch + sep + M, der: W - (hx + hw) >= cw + sep + M, izq: hx >= cw + sep + M };
    const orden = W > 760 ? ['abajo', 'arriba', 'der', 'izq'] : ['abajo', 'arriba'];
    let lado = orden.find((l) => cabe[l]);
    if (!lado) {
      // No cabe en ningun lado: se desplaza el scroll para hacer sitio debajo (o arriba) del elemento, una sola vez por paso.
      if (intentoScroll < 2) {
        intentoScroll++;
        const sc = scrollerDe(el);
        const faltaAbajo = (ch + sep + M) - (H - (hy + hh));
        const puedeBajar = sc.scrollHeight - sc.clientHeight - sc.scrollTop;
        if (faltaAbajo > 0 && puedeBajar > 0 && hy - faltaAbajo > 60) sc.scrollTop += Math.min(faltaAbajo, puedeBajar);
        else { const faltaArriba = (ch + sep + M) - hy; if (faltaArriba > 0 && sc.scrollTop > 0) sc.scrollTop -= Math.min(faltaArriba, sc.scrollTop); }
        requestAnimationFrame(pintar); return;
      }
      // Ultimo recurso: la tarjeta va pegada al borde contrario al elemento, nunca encima de el.
      lado = (hy + hh / 2) < H / 2 ? 'abajoFijo' : 'arribaFijo';
    }
    let cx, cy;
    if (lado === 'abajo') { cy = hy + hh + sep; cx = hx + hw / 2 - cw / 2 + (W > 760 ? 40 : 0); }
    else if (lado === 'arriba') { cy = hy - sep - ch; cx = hx + hw / 2 - cw / 2 + (W > 760 ? 40 : 0); }
    else if (lado === 'der') { cx = hx + hw + sep; cy = hy + hh / 2 - ch / 2 + 30; }
    else if (lado === 'izq') { cx = hx - sep - cw; cy = hy + hh / 2 - ch / 2 + 30; }
    else if (lado === 'abajoFijo') { cy = H - ch - M; cx = hx + hw / 2 - cw / 2; }
    else { cy = M; cx = hx + hw / 2 - cw / 2; }
    cx = Math.max(M, Math.min(W - cw - M, cx)); cy = Math.max(M, Math.min(H - ch - M, cy));
    card.style.left = cx + 'px'; card.style.top = cy + 'px';
    // Linea punteada curva: sale del borde de la tarjeta y acaba en un punto sobre el borde del elemento mas cercano.
    const tcx = hx + hw / 2, tcy = hy + hh / 2, ccx = cx + cw / 2, ccy = cy + ch / 2;
    let x1, y1, x2, y2;
    const vertical = (lado === 'abajo' || lado === 'arriba' || lado === 'abajoFijo' || lado === 'arribaFijo');
    if (vertical) {
      const arribaDeEl = ccy < tcy;
      x1 = Math.max(cx + 28, Math.min(cx + cw - 28, tcx)); y1 = arribaDeEl ? cy + ch : cy;
      x2 = Math.max(hx + 10, Math.min(hx + hw - 10, x1)); y2 = arribaDeEl ? hy : hy + hh;
    } else {
      const izqDeEl = ccx < tcx;
      x1 = izqDeEl ? cx + cw : cx; y1 = Math.max(cy + 24, Math.min(cy + ch - 24, tcy));
      x2 = izqDeEl ? hx : hx + hw; y2 = Math.max(hy + 8, Math.min(hy + hh - 8, y1));
    }
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1;
    const k = Math.min(60, len * .35), qx = mx - dy / len * k, qy = my + dx / len * k;   // parabola hacia un lado
    linea.setAttribute('d', `M${x1},${y1} Q${qx},${qy} ${x2},${y2}`);
    pto.setAttribute('cx', x2); pto.setAttribute('cy', y2); pto2.setAttribute('cx', x2); pto2.setAttribute('cy', y2);
  }

  function ir(k) {
    i = k; intentoScroll = 0;
    if (pasos[k].centro) { el = null; tarjeta(pasos[k]); let m = 0; const lc = () => { pintar(); if (m++ < 6) raf = requestAnimationFrame(lc); }; cancelAnimationFrame(raf); lc(); return; }
    el = buscar(pasos[k]); if (!el) { const n = siguienteValido(k + 1); if (n < 0) return salir(true); return ir(n); }
    try { const alto = el.getBoundingClientRect().height > innerHeight * .55; el.scrollIntoView({ block: alto ? 'start' : 'center', inline: 'nearest', behavior: 'auto' }); if (alto) { const sc = scrollerDe(el); sc.scrollTop -= 70; } } catch (_) {}
    tarjeta(pasos[k]);
    let n = 0; const loop = () => { pintar(); if (n++ < 40) raf = requestAnimationFrame(loop); }; cancelAnimationFrame(raf); loop();
  }
  window.addEventListener('resize', pintar); window.addEventListener('scroll', pintar, true);
  velo.onclick = (e) => { e.stopPropagation(); };
  const primero = siguienteValido(0); if (primero < 0) { host.remove(); return null; }
  ir(primero);
  return { cerrar: () => salir(false) };
}
