/* niveles/barra.js — LA MISMA barra de herramientas de Smart Pools, montada
   sobre otra gráfica (Heat Pools, Liquidity Pools).

   No se recrea nada: se reutilizan tal cual los módulos de Smart Pools
   (interaccion.js = gestos y menús de la barra, dibujo.js = trazado y
   persistencia, estilos.js = CSS). Lo único propio de aquí es el ADAPTADOR:

     · un canvas transparente encima de la gráfica anfitriona, donde se
       dibujan las herramientas;
     · en modo cursor ese canvas NO intercepta nada (pointer-events:none),
       así los gestos, el zoom y el clic derecho de la gráfica anfitriona
       siguen exactamente igual; solo captura cuando hay una herramienta
       activa, o cuando el cursor pasa cerca de un dibujo existente (para
       poder seleccionarlo y editarlo);
     · la geometría (precio ↔ píxel, vela ↔ píxel) se sincroniza desde la
       gráfica anfitriona en cada repintado, vía N._geo, que es lo que leen
       dibujo.js e interaccion.js.

   Los dibujos se guardan por moneda (localStorage 'cco-dibujos'), igual que
   en Smart Pools: lo que trazas en una gráfica lo ves en las otras. */

import { N } from './estado.js?v=1';
import { gestos } from './interaccion.js?v=68';
import { dibujarHerramientas, guardarDib, cargarDib, dibAxy } from './dibujo.js?v=35';
import { estilos } from './estilos.js?v=21';

/* Copia literal de la barra de Smart Pools (niveles.js), con clases en vez de
   ids en los dos botones de acción para no duplicar ids en la página. */
export const BARRA_HTML = `
  <div class="nv-tools">
    <div class="nv-tools-scroll">
    <button class="nv-tool on nv-tool-fly" data-h="cursor" data-fly="cursores" title="Cursor"><svg viewBox="0 0 24 24"><path d="M12 3v6M12 15v6M3 12h6M15 12h6"/><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none"/></svg><b class="nv-fly-mark"></b></button>
    <button class="nv-tool" data-h="marca" title="Marker (leaves points)"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="7"/></svg></button>
    <button class="nv-tool nv-tool-fly" data-h="linea" data-fly="lineas" title="Lines"><svg viewBox="0 0 24 24"><path d="M4 19L20 5"/><circle cx="4" cy="19" r="1.8" fill="currentColor" stroke="none"/><circle cx="20" cy="5" r="1.8" fill="currentColor" stroke="none"/></svg><b class="nv-fly-mark"></b></button>
    <button class="nv-tool nv-tool-fly" data-h="rect" data-fly="shapes" title="Shapes"><svg viewBox="0 0 24 24"><rect x="4" y="6" width="16" height="12" rx="1.5"/></svg><b class="nv-fly-mark"></b></button>
    <button class="nv-tool nv-tool-ai" data-h="rangoia" title="AI Range"><svg viewBox="0 0 24 24"><path d="M5 4v16M19 4v16" opacity=".85"/><path d="M12 7l1.2 3.3L16.5 11l-3.3 1.2L12 15l-1.2-2.8L7.5 11l3.3-.7z" fill="currentColor" stroke="none"/></svg></button>
    <button class="nv-tool nv-tool-fly" data-h="fib" data-fly="fibs" title="Fibonacci"><svg viewBox="0 0 24 24"><path d="M3 5h18M3 10h18M3 14h18M3 19h18" opacity=".9"/></svg><b class="nv-fly-mark"></b></button>
    <button class="nv-tool nv-tool-fly" data-h="flecha" data-fly="arrows" title="Arrow"><svg viewBox="0 0 24 24"><path d="M5 19L19 5M19 5h-7M19 5v7"/></svg><b class="nv-fly-mark"></b></button>
    <button class="nv-tool nv-tool-fly" data-h="brush" data-fly="brushes" title="Brush"><svg viewBox="0 0 24 24"><path d="M3 21c3 0 3-3 6-3s3 3 6 0 3-6 6-6"/><path d="M14 5l5 5-2 2-5-5z"/></svg><b class="nv-fly-mark"></b></button>
    <button class="nv-tool" data-h="texto" title="Text"><svg viewBox="0 0 24 24"><path d="M5 6h14M12 6v13M9 19h6"/></svg></button>
    <button class="nv-tool" data-h="regla" title="Measure (ruler)"><svg viewBox="0 0 24 24"><rect x="3" y="8" width="18" height="8" rx="1.2"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/></svg></button>
    <button class="nv-tool" data-h="poslarga" title="Long position"><svg viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="7" rx="1.2"/><rect x="4" y="13" width="16" height="7" rx="1.2" opacity=".55"/><path d="M12 4V2"/></svg></button>
    <button class="nv-tool" data-h="poscorta" title="Short position"><svg viewBox="0 0 24 24"><rect x="4" y="13" width="16" height="7" rx="1.2"/><rect x="4" y="4" width="16" height="7" rx="1.2" opacity=".55"/><path d="M12 20v2"/></svg></button>
    </div>
    <div class="nv-tools-foot">
    <span class="nv-tool-sep"></span>
    <button class="nv-tool" data-h="borrar" title="Eraser (tap a drawing)"><svg viewBox="0 0 24 24"><path d="M4 15l7-7 7 7-4 4H8z"/><path d="M9 20h11"/></svg></button>
    <button class="nv-tool nv-tool-tg nv-tool-iman" title="Snap to candles"><svg viewBox="0 0 24 24"><path d="M6 4v7a6 6 0 0 0 12 0V4"/><path d="M6 4h4M14 4h4"/></svg></button>
    <button class="nv-tool nv-tool-limpiar" title="Clear all"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
    </div>
  </div>`;

/* Distancia punto–segmento en píxeles (para saber si el cursor está sobre un dibujo). */
function distSeg(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  let t = l2 ? ((px - ax) * dx + (py - ay) * dy) / l2 : 0;
  t = Math.max(0, Math.min(1, t));
  const x = ax + t * dx, y = ay + t * dy;
  return Math.hypot(px - x, py - y);
}
function cercaDeDibujo(x, y) {
  // Hit-test AUTORITATIVO primero: el mismo que usa la seleccion real (dibujoEn en interaccion.js),
  // publicado en N._hitDibujo. Cubre TODOS los tipos (arco, curva, canal, pitchfork, regresion, elipse...),
  // asi el raton se captura y el cursor se vuelve manito sobre CUALQUIER herramienta, no solo las pocas que
  // conocia esta copia. Lo de abajo queda como respaldo (extremos/puntos de control) y no quita nada.
  if (typeof N._hitDibujo === 'function' && N._hitDibujo(x, y) >= 0) return true;
  const ds = N.dibujos || [];
  for (const d of ds) {
    const pts = (d.pts || []).map(dibAxy);
    if (!pts.length) continue;
    for (let k = 0; k < pts.length; k++) {
      if (Math.hypot(pts[k].x - x, pts[k].y - y) < 14) return true;
      if (k > 0 && distSeg(x, y, pts[k - 1].x, pts[k - 1].y, pts[k].x, pts[k].y) < 9) return true;
    }
    // Posición desplegada: TODA su caja (zona verde de TP + zona roja de SL) captura, para que el cursor se
    // vuelva manito en cuanto entra al rango, SIN tener que clicar primero la línea central. Usa su geometría
    // real (_pos: x, ancho, y de target/entry/stop), que incluye el stop (las pts solo llegan al target).
    if ((d.tipo === 'poslarga' || d.tipo === 'poscorta') && d._pos) {   // minimizada (oculto) tambien captura: la caja sigue dibujada
      const P = d._pos, yt = Math.min(P.yt, P.ye, P.ys) - 8, yb = Math.max(P.yt, P.ye, P.ys) + 8;
      if (x >= P.x - 8 && x <= P.x + P.w + 8 && y >= yt && y <= yb) return true;
    }
    // Regla: TODA su caja (borde e interior) captura, para poder agarrarla y ver su barra de ajustes (con papelera) en
    // cuanto el cursor entra en ella; antes solo capturaban sus dos esquinas y la diagonal, y parecía que no existía.
    // Regla Y Fibonacci: TODA su caja captura (borde e interior), igual que la selección real en interaccion.js
    // (dibujoEn usa la caja completa). Antes el fib solo capturaba en el borde: desde DENTRO de su zona el ratón
    // pasaba de largo y no se podía re-seleccionar ni ver la manito. Ahora los dos hit-test coinciden.
    if ((d.tipo === 'regla' || d.tipo === 'fib') && pts.length >= 2) {
      let x0 = Math.min(pts[0].x, pts[1].x), x1 = Math.max(pts[0].x, pts[1].x), y0 = Math.min(pts[0].y, pts[1].y), y1 = Math.max(pts[0].y, pts[1].y);
      if (d.tipo === 'fib' && Number.isFinite(d._fy0) && Number.isFinite(d._fy1)) { y0 = Math.min(y0, d._fy0); y1 = Math.max(y1, d._fy1); }   // amplía con el rango real de niveles (1.243 / Gann), igual que dibujoEn
      if (x >= x0 - 8 && x <= x1 + 8 && y >= y0 - 8 && y <= y1 + 8) return true;
    }
    if (d.tipo === 'rect' || d.tipo === 'poslarga' || d.tipo === 'poscorta') {
      if (pts.length >= 2) {
        const x0 = Math.min(pts[0].x, pts[1].x), x1 = Math.max(pts[0].x, pts[1].x);
        const y0 = Math.min(pts[0].y, pts[1].y), y1 = Math.max(pts[0].y, pts[1].y);
        const enBorde = (x >= x0 - 8 && x <= x1 + 8 && y >= y0 - 8 && y <= y1 + 8) &&
                        !(x > x0 + 8 && x < x1 - 8 && y > y0 + 8 && y < y1 - 8);
        if (enBorde) return true;
      }
    }
  }
  return false;
}

/* Formato de precio para la etiqueta de la cruz (estilo TradingView): más
   decimales cuanto más pequeño es el precio (DOGE 0.05577, BNB 600.000). */
function fmtPrecio(p) {
  const a = Math.abs(p);
  const d = a >= 1000 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 7;
  return p.toFixed(d);
}

/**
 * Monta la barra sobre `host` (un contenedor position:relative que ya
 * contiene el canvas de la gráfica anfitriona). Devuelve { redibujar }.
 *
 * redibujar(geo, velas, par) se llama al FINAL de cada repintado de la
 * gráfica anfitriona con su geometría:
 *   geo = { W, H, x1, y1, pMin, pMax, Y, ancho, paso, fin }
 *     · Y(p) → píxel; ancho = velas visibles; paso = px por vela;
 *     · fin = índice (exclusivo) de la última vela visible en `velas`.
 */
export function montarBarra(host, opciones = {}) {
  if (!host) return null;
  if (host._nvBarra && host._nvBarra._tools && host.contains(host._nvBarra._tools)) return host._nvBarra;
  estilos();
  host.classList.add('nv-host');

  /* Estado compartido mínimo que esperan interaccion.js / dibujo.js */
  N.herr = N.herr || 'cursor';
  N.imant = (N.imant === true);   // Snap a velas (iman) APAGADO por defecto; el usuario lo enciende con su boton
  N.fijar = !!N.fijar;
  N.cursorTipo = N.cursorTipo || 'cruz';
  N.sel = -1; N.dib = null;
  N.vista = N.vista || { desde: 0, ancho: 130, zoomY: 1, offsetY: 0 };
  if (!N.estilo) N.estilo = { color: '#22d3ee', grosor: 2, punteado: false, tam: 7 };
  N._mareaBtn = null; N._faroBtn = null; N._proxBtns = null;

  const wrap = document.createElement('div');
  wrap.innerHTML = BARRA_HTML;
  const tools = wrap.firstElementChild;
  host.appendChild(tools);

  const cv = document.createElement('canvas');
  cv.className = 'nv-cvh';
  Object.assign(cv.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', zIndex: '5', pointerEvents: 'none' });
  host.appendChild(cv);

  /* El modo COMPACTO adaptativo de la barra (<600px) ahora vive en gestos() (interaccion.js), que usan TODAS las
     secciones incluida Smart Pools, para que la barra sea idéntica en todas. Aquí ya no hace falta. */

  let geo = null, velasRef = [];
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);

  function pintar() {
    if (!geo) return;
    const W = geo.W, H = geo.H, d = dpr();
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    const g = cv.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, W, H);
    N._geo = geo; N.velas = velasRef;
    dibujarHerramientas(g, geo.x1, geo.y1);

    /* ══ LA CRUZ DEL CURSOR ══
       En modo 'cursor' el canvas deja pasar el ratón y la gráfica anfitriona
       pinta SU cruz nativa; al activar una herramienta el canvas captura el
       ratón y esa cruz desaparece. Aquí la reponemos: cruz punteada + el
       precio a la derecha, para ver dónde caerá la línea antes de soltar. */
    const _enCur = (N.herr === 'cursor'), _ct = N.cursorTipo || 'cruz';
    const _custom = (_ct === 'punto' || _ct === 'horiz' || _ct === 'vert' || _ct === 'presentacion' || _ct === 'magia');   // cursores que dibujamos nosotros, también en modo cursor
    if (N.cruz && N.herr && (!_enCur || _custom) &&
        N.cruz.x >= 0 && N.cruz.x <= geo.x1 && N.cruz.y >= 0 && N.cruz.y <= geo.y1) {
      const cx = N.cruz.x, cy = N.cruz.y, tipoC = _ct;
      g.save();
      if (N.herr === 'rangoia') {   // AI Range activo: línea morada ANIMADA (marching ants) horizontal + guía vertical, color del rango
        const off = -(performance.now() / 45) % 20;
        g.setLineDash([10, 8]); g.lineDashOffset = off;
        g.strokeStyle = 'rgba(167,139,250,.95)'; g.lineWidth = 1.7; g.shadowColor = 'rgba(167,139,250,.7)'; g.shadowBlur = 8;
        g.beginPath(); g.moveTo(0, cy); g.lineTo(geo.x1, cy); g.stroke(); g.shadowBlur = 0;
        g.strokeStyle = 'rgba(167,139,250,.55)'; g.lineWidth = 1; g.setLineDash([4, 5]); g.lineDashOffset = off;
        g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, geo.y1); g.stroke(); g.setLineDash([]);
      } else if (tipoC === 'punto') {
        g.fillStyle = 'rgba(255,255,255,.9)'; g.beginPath(); g.arc(cx, cy, 3.5, 0, 6.283); g.fill();
        g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, 7, 0, 6.283); g.stroke();
      } else if (tipoC === 'presentacion') {   // punto rojo translúcido suave (para grabar vídeos)
        g.fillStyle = 'rgba(255,60,60,.22)'; g.beginPath(); g.arc(cx, cy, 20, 0, 6.283); g.fill(); g.fillStyle = 'rgba(255,60,60,.45)'; g.beginPath(); g.arc(cx, cy, 13, 0, 6.283); g.fill(); g.fillStyle = 'rgba(255,50,50,.92)'; g.beginPath(); g.arc(cx, cy, 6, 0, 6.283); g.fill();
      } else if (tipoC === 'horiz') {
        g.strokeStyle = 'rgba(255,255,255,.22)'; g.setLineDash([4, 4]); g.lineWidth = 1;
        g.beginPath(); g.moveTo(0, cy); g.lineTo(geo.x1, cy); g.stroke(); g.setLineDash([]);
        g.strokeStyle = '#eaecef'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 9, cy - 3); g.lineTo(cx + 9, cy - 3); g.moveTo(cx - 9, cy + 3); g.lineTo(cx + 9, cy + 3); g.stroke();
      } else if (tipoC === 'vert') {
        g.strokeStyle = 'rgba(255,255,255,.22)'; g.setLineDash([4, 4]); g.lineWidth = 1;
        g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, geo.y1); g.stroke(); g.setLineDash([]);
        g.strokeStyle = '#eaecef'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 3, cy - 9); g.lineTo(cx - 3, cy + 9); g.moveTo(cx + 3, cy - 9); g.lineTo(cx + 3, cy + 9); g.stroke();
      } else if (tipoC !== 'flecha' && tipoC !== 'magia' && !_enCur) {   // cruz: línea doble (solo con herramienta activa)
        g.strokeStyle = 'rgba(255,255,255,.22)'; g.setLineDash([4, 4]); g.lineWidth = 1;
        g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, geo.y1); g.stroke();
        g.beginPath(); g.moveTo(0, cy); g.lineTo(geo.x1, cy); g.stroke(); g.setLineDash([]);
      }
      if ((tipoC === 'horiz' || (tipoC === 'cruz' && !_enCur)) && (geo.W - geo.x1) > 24) {
        const pC = geo.pMin + (geo.pMax - geo.pMin) * ((geo.y1 - cy) / geo.y1);
        if (isFinite(pC)) {
          g.fillStyle = '#1d2026'; g.fillRect(geo.x1 + 2, cy - 10, (geo.W - geo.x1) - 5, 20);
          g.fillStyle = '#eaecef'; g.font = 'bold 11px ui-monospace,monospace'; g.textAlign = 'left';
          g.fillText(fmtPrecio(pC), geo.x1 + 7, cy + 4);
        }
      }
      g.restore();
    }
  }

  /* ANIMACION DEL CANAL PARALELO: mientras haya un canal (dibujado o en curso)
     repintamos en bucle para que la luz fluida corra y el trazo se dibuje, igual
     que la linea de Catalyst. Se detiene solo cuando no queda ningun canal (o el
     host se desmonta), asi no gasta bateria cuando no hace falta. */
  let _animOn = false;
  const hayCanal = () => ((N.dibujos || []).some((d) => d.tipo === 'canal')) || (N.dib && N.dib.tipo === 'canal');
  const hayAnim = () => hayCanal() || N.herr === 'rangoia';   // también anima mientras AI Range esté activo (cursor morado)
  const animLoop = () => {
    if (!_animOn) return;
    if (!host.isConnected || !hayAnim()) { _animOn = false; return; }
    try { pintar(); } catch (_) {}
    requestAnimationFrame(animLoop);
  };
  const kickAnim = () => { if (!_animOn && hayAnim()) { _animOn = true; requestAnimationFrame(animLoop); } };

  /* El canvas solo captura cuando hace falta. */
  const modoCaptura = (x, y) => {
    if (N.herr !== 'cursor') return true;         // herramienta activa: dibuja
    if (N.cursorTipo && N.cursorTipo !== 'cruz') return true;   // cualquier cursor NO-cruz (punto/horiz/vert/flecha/presentacion/magia): captura para mostrarlo/seguirlo
    if (N.sel >= 0 || N.dib) return true;         // editando un dibujo
    if (x != null && N._copyHits && N._copyHits.some((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)) return true;   // sobre el boton de copiar precio de una posicion: captura para poder clicarlo
    // Sobre un boton de la TARJETA de posicion (ocultar "-", reabrir, flechas): capturar para poder
    // clicarlo. Antes no estaba aqui, asi que cuando la tarjeta quedaba lejos del trazo el canvas
    // estaba en pointer-events:none y el clic en "-" no hacia nada (el "a veces si, a veces no").
    if (x != null && (N.dibujos || []).some((d) => {
      if (d.tipo !== 'poslarga' && d.tipo !== 'poscorta') return false;
      const dentro = (b) => b && x >= b.x - 3 && x <= b.x + b.w + 3 && y >= b.y - 3 && y <= b.y + b.h + 3;
      return dentro(d._hideBtn) || dentro(d._miniBtn) || dentro(d._arrL) || dentro(d._arrR);
    })) return true;
    return (x != null) ? cercaDeDibujo(x, y) : false;
  };
  const aplicarCaptura = (x, y) => {
    const cap = modoCaptura(x, y);
    cv.style.pointerEvents = cap ? 'auto' : 'none';
    // Manito INMEDIATA al entrar sobre un dibujo (p. ej. las zonas verde/roja de una posición): el host siempre
    // recibe este mousemove aunque el canvas aún no capturaba, así que al activar la captura ponemos ya 'grab'
    // en vez de esperar a que el canvas reciba su PROPIO mousemove (eso dejaba un frame con la cruz y parecía que
    // sólo la línea central servía). interaccion.js la afina (ns/ew-resize) sobre las líneas y bordes.
    if (cap && x != null && N.herr === 'cursor' && N.sel < 0 && !N.dib &&
        !(N._copyHits && N._copyHits.some((h) => x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h)) &&
        cercaDeDibujo(x, y)) {
      const c = cv.style.cursor;
      if (c !== 'ns-resize' && c !== 'ew-resize' && c !== 'nwse-resize' && c !== 'grab' && c !== 'grabbing' && c !== 'move') cv.style.cursor = 'grab';
    }
  };

  /* Apertura de la barra al acercarse al borde izquierdo (como en Smart Pools,
     donde lo hace el propio canvas; aquí el canvas no recibe el movimiento). */
  let tHide = 0;
  host.addEventListener('mousemove', (e) => {
    const r = host.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < 20) { clearTimeout(tHide); tools.classList.add('abierta'); }
    else if (x > 90 && !tools.dataset.pop) { clearTimeout(tHide); tHide = setTimeout(() => tools.classList.remove('abierta'), 300); }
    /* La sección ACTIVA es la que recibe el ratón en SU host. Si otra sección (o un bucle de dibujo que
       quedó vivo tras cambiar de herramienta) pisó la geo compartida N._geo, el candado de abajo fallaba
       (N._geo !== geo) y el lienzo NUNCA capturaba sobre los dibujos: el cursor no cambiaba y no se podían
       mover ni redimensionar las posiciones (salvo si seguían seleccionadas). Al recibir el ratón aquí,
       esta sección reclama la geo compartida, de modo que el candado vuelve a pasar para la gráfica activa. */
    if (geo) { N._geo = geo; N.velas = velasRef; }
    if (N._geo === geo) aplicarCaptura(x, y);
  });
  /* Mientras el cursor esté SOBRE la barra (bajando hasta el cestico incluido)
     se mantiene abierta. El mousemove del host no bastaba: al pasar por encima
     de los botones no recalculaba la X y saltaba el cierre, así que la barra se
     escondía justo cuando ibas a tocar el cestico. mouseenter/mouseleave no se
     disparan entre botones hijos, así que moverse dentro de la barra no la cierra.
     Arregla el cestico en TODAS las secciones. */
  tools.addEventListener('mouseenter', () => { clearTimeout(tHide); tools.classList.add('abierta'); });
  tools.addEventListener('mouseleave', (e) => {
    if (tools.dataset.pop) return;
    // Si el cursor sigue en la COLUMNA de la barra (mismo carril x), NO ocultar: es el caso del cestico,
    // que cuando hay muchos botones desborda por debajo de la caja y disparaba un mouseleave falso.
    const r = tools.getBoundingClientRect();
    if (e && e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6) return;
    clearTimeout(tHide); tHide = setTimeout(() => tools.classList.remove('abierta'), 300);
  });
  host.addEventListener('click', () => setTimeout(() => aplicarCaptura(), 0), true);
  /* Repinta tras tocar un botón: al volver a 'cursor' borra la cruz que quedó
     de la herramienta anterior (seleccionar() no repinta por sí solo). */
  tools.addEventListener('click', () => setTimeout(() => { aplicarCaptura(); pintar(); }, 0));

  /* Los gestos y menús: los MISMOS de Smart Pools, sobre nuestro canvas. */
  gestos(cv, () => { pintar(); aplicarCaptura(); kickAnim(); }, () => {}, guardarDib);

  /* Las velas de la gráfica anfitriona pueden traer el tiempo en SEGUNDOS
     (Liquidity) y Smart Pools lo guarda en MILISEGUNDOS: se normaliza a ms
     para que un dibujo hecho aquí caiga en el mismo sitio en las tres
     gráficas. Se cachea por referencia para no reconstruir en cada frame. */
  let _cacheSrc = null, _cacheLen = -1, _cacheOut = [];
  const normalizar = (velas) => {
    velas = velas || [];
    if (!velas.length) return velas;
    if (velas[0].t > 1e11) return velas;                    // ya en ms
    if (velas === _cacheSrc && velas.length === _cacheLen) return _cacheOut;
    _cacheSrc = velas; _cacheLen = velas.length;
    _cacheOut = velas.map((v) => ({ t: v.t * 1000, o: v.o, h: v.h, l: v.l, c: v.c, v: v.v }));
    return _cacheOut;
  };

  const api = {
    redibujar(g2, velas, par) {
      if (!g2) return;
      geo = g2; velasRef = normalizar(velas);
      if (par) N.par = par;
      const kDib = (N.seccion || 'base') + '|' + (N.par || '');   // recarga al cambiar de SECCIÓN o de par
      if (kDib !== N._dibKey) { N._dibKey = kDib; cargarDib(); N.sel = -1; N.dib = null; }
      pintar();
      kickAnim();
    },
    desmontar() { try { tools.remove(); cv.remove(); host.classList.remove('nv-host'); } catch (_) {} host._nvBarra = null; }
  };
  api._tools = tools;
  host._nvBarra = api;
  return api;
}
