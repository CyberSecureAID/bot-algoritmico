/* niveles/interaccion.js — Toda la interacción con la gráfica: cursores,
   herramientas de dibujo, arrastre, zoom, popups y barra de ajustes.
   Extraído de niveles.js; recibe dibujar/burbujas/guardarDib por parámetro
   para no crear dependencias circulares. Sin cambios de lógica. */

import { N } from './estado.js?v=1';
import { montarCesto, cerrarCesto } from './cesto.js?v=2';
import { T } from './i18n.js?v=11';
import { dibAxy, dibXYa, _tfMs, DIB_FIBS, FIB_PRESETS, fibPreset } from './dibujo.js?v=35';
import { abrirRangoIA, hintRangoIA, cerrarRangoIA, verificarRangoIA } from './rango-ia.js?v=10';
/* Cursor de VARITA MÁGICA: imagen SVG como cursor del sistema (sigue al ratón sin repintar). */
const WAND_CURSOR = "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='30' height='30' viewBox='0 0 30 30'><line x1='5' y1='25' x2='19' y2='11' stroke='%23c9a6ff' stroke-width='2.6' stroke-linecap='round'/><path d='M22 3l1.3 3.5 3.5 1.3-3.5 1.3L22 13l-1.3-3.6-3.5-1.3 3.5-1.3z' fill='%23ffe24a' stroke='%23ffb300' stroke-width='.5'/></svg>\") 22 6, auto";

const $ = (id) => document.getElementById(id);

/* Copia un precio al portapapeles y muestra un aviso breve "Copied" junto al cursor.
   Lo usan los botones de copiar de las etiquetas de posicion (TP/EN/SL), en todas las graficas. */
function copiarPrecio(txt, cx, cy) {
  let ok = false;
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(String(txt)); ok = true; } } catch (_) {}
  if (!ok) { try { const ta = document.createElement('textarea'); ta.value = String(txt); ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); } catch (_) {} }
  try {
    const t = document.createElement('div'); t.textContent = 'Copied ' + txt;
    Object.assign(t.style, { position: 'fixed', left: (cx + 12) + 'px', top: (cy - 12) + 'px', zIndex: '999999', background: 'rgba(11,15,22,.96)', color: '#eaecef', font: '700 11px ui-monospace, monospace', padding: '5px 9px', borderRadius: '7px', border: '1px solid #1d2026', pointerEvents: 'none', transition: 'opacity .35s ease', opacity: '1', boxShadow: '0 6px 18px rgba(0,0,0,.5)' });
    document.body.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; }, 650);
    setTimeout(() => { t.remove(); }, 1050);
  } catch (_) {}
}

export function gestos(cv, dibujar, burbujas, guardarDib) {
  /* VARITA MÁGICA (cursor 'magia'): overlay global ÚNICO a pantalla completa, por encima de todo.
     Cada clic brota emojis bonitos que se dispersan con gravedad y se desvanecen. No bloquea clics. */
  if (typeof window !== 'undefined' && !window.__magiaInit) {
    window.__magiaInit = true;
    const EMO = ['🍓', '🍉', '🍌', '🍒', '🥝', '🍑', '🫐', '🍄', '🎀', '✨', '🌸', '🍬', '⭐', '🧁', '🍭', '🌈'];
    const mc = document.createElement('canvas');
    mc.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:2147483646;pointer-events:none';
    document.body.appendChild(mc);
    const mg = mc.getContext('2d'); let parts = [], mraf = null;
    const dpr = () => Math.min(2, window.devicePixelRatio || 1);
    const resize = () => { const d = dpr(); mc.width = innerWidth * d; mc.height = innerHeight * d; mg.setTransform(d, 0, 0, d, 0, 0); };
    resize(); window.addEventListener('resize', resize);
    const tick = () => {
      mg.clearRect(0, 0, innerWidth, innerHeight);
      parts = parts.filter((p) => p.life > 0);
      for (const p of parts) { p.vy += 0.35; p.x += p.vx; p.y += p.vy; p.vx *= 0.99; p.rot += p.vr; p.life -= 1;
        mg.save(); mg.globalAlpha = Math.max(0, Math.min(1, p.life / 28)); mg.translate(p.x, p.y); mg.rotate(p.rot); mg.font = p.sz + 'px serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.fillText(p.e, 0, 0); mg.restore(); }
      mraf = parts.length ? requestAnimationFrame(tick) : null;
    };
    const burst = (cx, cy) => {
      const n = 34 + (Math.random() * 24 | 0);   // bastantes cositas por clic
      for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, sp = 2.5 + Math.random() * 9;
        parts.push({ e: EMO[Math.random() * EMO.length | 0], x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 5, rot: Math.random() * 6.283, vr: (Math.random() - 0.5) * 0.35, sz: 16 + Math.random() * 20, life: 100 + Math.random() * 60 }); }
      if (!mraf) mraf = requestAnimationFrame(tick);
    };
    window.addEventListener('pointerdown', (e) => { if (N.herr === 'cursor' && N.cursorTipo === 'magia') burst(e.clientX, e.clientY); }, true);
  }
  /* [CORREGIDO] El arrastre iba en cámara lenta porque redibujaba
     TODO en cada píxel de movimiento. Ahora se agrupa por
     fotograma: el navegador dibuja cuando puede, no cuando se lo
     pedimos. Es lo que hace TradingView. */
  try { if (typeof window !== 'undefined') window.__nvGuardarDib = guardarDib; } catch (_) {}   // lo usa rango-ia.js al proyectar el canal
  // Al borrar un AI Range: quita también sus proyecciones (canal/soportes/FVGs) y cierra su panel.
  const limpiarRangoIA = (dd) => { if (dd && dd.tipo === 'rangoia') { N.dibujos = (N.dibujos || []).filter((x) => x._owner !== dd._id); try { cerrarRangoIA(dd); } catch (_) {} } };
  let pendiente = false;
  const refrescar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(() => {
      pendiente = false;
      dibujar();
      burbujas();
    });
  };

  const zoomX = (f) => {
    N.vista.ancho = Math.max(20, Math.min(600, Math.round(N.vista.ancho * f)));
    refrescar();
  };
  const zoomY = (f) => {
    N.vista.zoomY = Math.max(0.2, Math.min(5, (N.vista.zoomY || 1) * f));
    refrescar();
  };
  const enEscala = (x) => x > cv.clientWidth - 90;                               // eje de PRECIOS (derecha)
  const enEjeX = (x, y) => y > cv.clientHeight - 24 && x < cv.clientWidth - 90;  // eje de FECHAS (abajo)

  /* ══ Herramientas de dibujo: barra lateral, ajustes e interacción ══ */
  const loc = (e, t) => { const r = cv.getBoundingClientRect(); const s = t || e; return { x: s.clientX - r.left, y: s.clientY - r.top }; };
  /* [BARRA COMPARTIDA] Todo se resuelve RELATIVO al contenedor del canvas
     (nv-graf en Smart Pools, .nv-host en Heat/Liquidity): así la misma barra
     funciona en las tres gráficas sin ids duplicados. */
  const grafEl = cv.parentElement;
  const tools = grafEl ? grafEl.querySelector('.nv-tools') : null;
  let abrirBarra = () => {}, cerrarBarra = () => {};
  let topbar = grafEl ? grafEl.querySelector('.nv-topbar') : null;
  if (!topbar && grafEl) { topbar = document.createElement('div'); topbar.className = 'nv-topbar'; if (!document.getElementById('nv-topbar')) topbar.id = 'nv-topbar'; topbar.style.display = 'none'; grafEl.appendChild(topbar); }
  if (topbar && grafEl && !topbar._movible) {
    topbar._movible = true;
    let tb = null;
    topbar.addEventListener('mousedown', (e) => {
      const g0 = e.target.closest('.nv-tb-grip'); if (!g0) return;
      e.preventDefault(); const r = topbar.getBoundingClientRect(), gr = grafEl.getBoundingClientRect();
      tb = { dx: e.clientX - r.left, dy: e.clientY - r.top, gr };
      document.body.style.userSelect = 'none';
    });
    window.addEventListener('mousemove', (e) => {
      if (!tb) return;
      const w = topbar.offsetWidth, hh = topbar.offsetHeight;
      let nx = e.clientX - tb.dx - tb.gr.left, ny = e.clientY - tb.dy - tb.gr.top;
      nx = Math.max(4, Math.min(tb.gr.width - w - 4, nx)); ny = Math.max(4, Math.min(tb.gr.height - hh - 4, ny));
      topbar.style.left = nx + 'px'; topbar.style.top = ny + 'px'; topbar.style.transform = 'none';
    });
    window.addEventListener('mouseup', () => { if (tb) { tb = null; document.body.style.userSelect = ''; } });
  }
  const COLORES = ['#22d3ee', '#E8B84B', '#2ee86a', '#ff3b52', '#a78bfa', '#ffffff'];
  const COLORES_FULL = ['#22d3ee', '#38bdf8', '#2ee86a', '#a3e635', '#ffd400', '#E8B84B', '#f59e0b', '#ff3b52', '#fb7185', '#a78bfa', '#e879f9', '#94a3b8', '#ffffff'];
  const FIB_TODOS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.272, 1.414, 1.618, 2, 2.618];
  const rgbDe = (hex) => { const n = parseInt(hex.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
  const CON_GROSOR = ['linea', 'flecha', 'rect', 'brush', 'regla', 'poslarga', 'poscorta', 'info', 'ext', 'angulo', 'hray', 'cruzl', 'regresion', 'plano', 'horq', 'schiff', 'mschiff'];
  const CON_PUNTEADO = ['linea', 'flecha', 'rect', 'rayo', 'vert', 'info', 'ext', 'angulo', 'hray', 'cruzl', 'plano'];

  const objSel = () => (N.sel >= 0 && N.dibujos[N.sel]) ? N.dibujos[N.sel] : null;
  const objEstilo = () => objSel() || N.estilo;
  const tipoCtx = () => (N.herr !== 'cursor' && N.herr !== 'borrar') ? N.herr : (objSel() ? objSel().tipo : null);

  const marcarBoton = () => {
    if (tools) {
      tools.querySelectorAll('.nv-tool[data-h]').forEach((o) => o.classList.toggle('on', o.dataset.h === N.herr));
      tools.classList.toggle('forz', N.herr !== 'cursor');   // no se oculta con herramienta activa
    }
    let cur = 'crosshair';
    if (N.herr === 'cursor') cur = N.cursorTipo === 'flecha' ? 'default' : (N.cursorTipo === 'magia' ? WAND_CURSOR : (N.cursorTipo === 'cruz' || !N.cursorTipo ? 'crosshair' : 'none'));
    else if (N.herr === 'borrar') cur = 'crosshair';
    cv.style.cursor = cur;
  };
  const construirTopbar = () => {
    if (!topbar) return;
    const t = tipoCtx();
    if (!t) { topbar.style.display = 'none'; cerrarPopups(); return; }
    const o = objEstilo();
    // Interruptor "mantener activa" (sustituye a la estrella de favoritos)
    let h = `<span class="nv-tb-grip" title="Move"><svg viewBox="0 0 12 20" width="11" height="18" aria-hidden="true"><circle cx="3.5" cy="4" r="1.3" fill="currentColor"/><circle cx="8.5" cy="4" r="1.3" fill="currentColor"/><circle cx="3.5" cy="10" r="1.3" fill="currentColor"/><circle cx="8.5" cy="10" r="1.3" fill="currentColor"/><circle cx="3.5" cy="16" r="1.3" fill="currentColor"/><circle cx="8.5" cy="16" r="1.3" fill="currentColor"/></svg></span>`;
    h += `<button class="nv-tb-b nv-tb-pin ${N.fijar ? 'on' : ''}" data-a="fijar" title="${N.fijar ? 'Keep active: YES' : 'Keep active: NO'}"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 4h6l-1 7 3 3v2H7v-2l3-3z"/><path d="M12 16v4"/></svg></button><span class="nv-tb-sep"></span>`;
    const esPos = t === 'poslarga' || t === 'poscorta';
    const swColor = esPos ? (o.cEntry || '#eaecef') : (o.color || '#22d3ee');
    h += `<button class="nv-tb-b nv-tb-color" data-a="colorpop" title="Color"><span class="nv-tb-swatch" style="background:${swColor}"></span></button>`;
    if (CON_GROSOR.includes(t)) h += '<span class="nv-tb-sep"></span>' + [1, 2, 3, 4].map((w) => `<button class="nv-tb-b nv-tb-gr ${(o.grosor || 2) === w ? 'on' : ''}" data-gr="${w}"><i style="height:${w + 1}px"></i></button>`).join('');
    if (t === 'marca') h += '<span class="nv-tb-sep"></span>' + [['S', 5], ['M', 7], ['L', 10]].map((e) => `<button class="nv-tb-b nv-tb-tx ${(o.tam || 7) === e[1] ? 'on' : ''}" data-tam="${e[1]}">${e[0]}</button>`).join('');
    if (t === 'texto') h += '<span class="nv-tb-sep"></span>' + [['S', 12], ['M', 17], ['L', 24]].map((e) => `<button class="nv-tb-b nv-tb-tx ${(o.tam || 13) === e[1] ? 'on' : ''}" data-tam="${e[1]}">${e[0]}</button>`).join('');
    if (CON_PUNTEADO.includes(t)) h += `<span class="nv-tb-sep"></span><button class="nv-tb-b ${o.punteado ? 'on' : ''}" data-a="dash" title="Dashed">╌</button>`;
    if (esPos || t === 'rect') h += '<span class="nv-tb-sep"></span>' + [['Soft', .45], ['Medium', .7], ['Strong', 1]].map((e) => `<button class="nv-tb-b nv-tb-tx ${((o.intensidad != null ? o.intensidad : 1) === e[1]) ? 'on' : ''}" data-int="${e[1]}" title="Color intensity">${e[0]}</button>`).join('');
    if (t === 'fib') h += `<span class="nv-tb-sep"></span><button class="nv-tb-b nv-tb-niv" data-a="fibpop" title="Fibonacci settings (levels)"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg></button>`;
    /* [FIX] El botón Eliminar solo cuando hay un dibujo SELECCIONADO. Antes
       salía siempre: con una herramienta recién elegida y nada dibujado, el
       botón no hacía nada y la barra parecía rota. */
    // Duplicar (global, para CUALQUIER herramienta dibujada): deja una copia desplazada, no encima.
    if (objSel()) h += `<span class="nv-tb-sep"></span><button class="nv-tb-b nv-tb-dup" data-a="dup" title="Duplicate"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg></button>`;
    // Invertir direccion (SOLO posiciones): larga <-> corta sin volver a la barra, junto a duplicate.
    if (objSel() && esPos) h += `<span class="nv-tb-sep"></span><button class="nv-tb-b nv-tb-inv" data-a="invertir" title="Invert direction (long / short)"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3v18M8 3 4 7M8 3l4 4M16 21V3M16 21l-4-4M16 21l4-4"/></svg></button>`;
    if (objSel()) h += `<span class="nv-tb-sep"></span><button class="nv-tb-b nv-tb-del" data-a="del" title="Delete"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>`;
    topbar.innerHTML = h; topbar.style.display = 'flex';
  };
  const aplicar = (prop, val) => {
    const o = objSel();
    if (o) { o[prop] = val; if (prop === 'color') o.rgb = rgbDe(val); guardarDib(); }
    else { N.estilo[prop] = val; if (prop === 'color') N.estilo.rgb = rgbDe(val); }
    construirTopbar(); dibujar();
  };
  const seleccionar = (h) => { if (h !== N.herr) N.fijar = false; if (colocando) { colocando = false; N.dib = null; } N.herr = h; N.sel = -1; cerrarPopups(); marcarBoton(); construirTopbar(); };

  // ── Popups flotantes (color, niveles Fibonacci, tipos de línea) ──
  let popActual = null;
  /* [FIX barra] Mientras hay un popup abierto (líneas, cursores, color, fib,
     limpiar) la barra NO se oculta: se marca tools.dataset.pop y todos los
     caminos de auto-ocultado lo respetan (aquí y en barra.js). */
  const cerrarPopups = () => { if (grafEl) grafEl.querySelectorAll('.nv-pop').forEach((p) => p.remove()); popActual = null; if (tools) delete tools.dataset.pop; try { cerrarCesto(); } catch (_) {} };
  const crearPop = (anchor, abajo, src) => {
    cerrarPopups();
    popActual = src || null;
    if (tools) tools.dataset.pop = '1';
    const pop = document.createElement('div'); pop.className = 'nv-pop'; if (src) pop.dataset.src = src;
    grafEl.appendChild(pop);
    const gr = grafEl.getBoundingClientRect(), ar = anchor.getBoundingClientRect();
    requestAnimationFrame(() => {
      const pw = pop.offsetWidth || 180, ph = pop.offsetHeight || 100;
      pop.style.left = Math.max(6, Math.min(gr.width - pw - 6, ar.left - gr.left + (abajo ? 0 : ar.width + 6))) + 'px';
      pop.style.top = Math.max(6, Math.min(gr.height - ph - 6, abajo ? (ar.bottom - gr.top + 6) : (ar.top - gr.top))) + 'px';
    });
    setTimeout(() => document.addEventListener('mousedown', function cerra(ev) {
      if (!pop.contains(ev.target) && !(topbar && topbar.contains(ev.target)) && !(tools && tools.contains(ev.target))) { pop.remove(); popActual = null; if (tools) delete tools.dataset.pop; document.removeEventListener('mousedown', cerra); }
    }), 0);
    return pop;
  };
  const colorPop = (anchor) => {
    const pop = crearPop(anchor, true, 'colorpop'); pop.classList.add('nv-pop-col');
    pop.innerHTML = COLORES_FULL.map((c) => `<button class="nv-pc" data-col="${c}" style="background:${c}"></button>`).join('');
    pop.addEventListener('click', (e) => { const b = e.target.closest('[data-col]'); if (!b) return; aplicar('color', b.dataset.col); cerrarPopups(); });
  };
  // Color de las 3 líneas de la posición (objetivo / entrada / stop)
  const colorPopPos = (anchor) => {
    const pop = crearPop(anchor, true, 'colorpop'); pop.classList.add('nv-pop-fib');
    const o = objSel() || N.estilo;
    const filas = [['cTarget', 'Target', o.cTarget || '#2ee86a'], ['cEntry', 'Entry', o.cEntry || '#eaecef'], ['cStop', 'Stop', o.cStop || '#ff3b52']];
    pop.innerHTML = filas.map((f) => `<div class="nv-pop-t">${f[1]}</div><div class="nv-pop-col nv-pcp" data-k="${f[0]}">` +
      COLORES_FULL.map((c) => `<button class="nv-pc ${c.toLowerCase() === f[2].toLowerCase() ? 'on' : ''}" data-col="${c}" style="background:${c}"></button>`).join('') + '</div>').join('');
    pop.addEventListener('click', (e) => {
      const b = e.target.closest('[data-col]'); if (!b) return;
      const k = b.parentNode.dataset.k;
      const s = objSel(); if (s) { s[k] = b.dataset.col; guardarDib(); } else { N.estilo[k] = b.dataset.col; }
      b.parentNode.querySelectorAll('.nv-pc').forEach((z) => z.classList.toggle('on', z === b));
      construirTopbar(); dibujar();
    });
  };
  const fibPop = (anchor) => {
    const pop = crearPop(anchor, true, 'fibpop'); pop.classList.add('nv-pop-fib');
    const act = (objSel() && objSel().niveles) ? objSel().niveles : (N.estilo.fibNiveles || DIB_FIBS);
    pop.innerHTML = `<div class="nv-pop-t">Fibonacci levels</div><div class="nv-pf-grid">` +
      FIB_TODOS.map((f) => `<button class="nv-pf ${act.includes(f) ? 'on' : ''}" data-f="${f}">${(f * 100).toFixed(1).replace(/\.0$/, '')}%</button>`).join('') + '</div>';
    pop.addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]'); if (!b) return;
      const f = parseFloat(b.dataset.f);
      const cur = (objSel() && objSel().niveles) ? objSel().niveles.slice() : (N.estilo.fibNiveles ? N.estilo.fibNiveles.slice() : DIB_FIBS.slice());
      const i = cur.indexOf(f); if (i >= 0) cur.splice(i, 1); else cur.push(f);
      cur.sort((a, b2) => a - b2);
      if (objSel()) { objSel().niveles = cur; guardarDib(); } else { N.estilo.fibNiveles = cur; }
      b.classList.toggle('on'); dibujar();
    });
  };
  const flyLineas = (anchor) => {
    const pop = crearPop(anchor, false, 'lineas'); pop.classList.add('nv-pop-fly');
    const items = [
      ['linea', 'Trend line', 'M4 19L20 5'], ['info', 'Info line', 'M4 19L20 5M14 4h6v6'], ['ext', 'Extended line', 'M2 21L22 3M6 17l-2 2M18 7l2-2'], ['angulo', 'Trend angle', 'M4 19L20 7M4 19h12M10 19a6 6 0 0 0-1.8-4.2'],
      ['rayo', 'Horizontal line', 'M3 12h18'], ['hray', 'Horizontal ray', 'M6 12h15M4 12h.01'], ['vert', 'Vertical line', 'M12 3v18'], ['cruzl', 'Cross line', 'M12 3v18M3 12h18'],
      ['#', 'CHANNELS'], ['canal', 'Parallel channel', 'M3 16L21 4M3 20L21 8'], ['regresion', 'Regression trend', 'M3 17L21 7M3 13L21 3M3 21L21 11'], ['plano', 'Flat top/bottom', 'M3 18L21 6M3 18h18'],
      ['#', 'PITCHFORKS'], ['horq', 'Pitchfork', 'M3 20L13 10M8 5l10 10M3 15l9 9M13 10l6-6'], ['schiff', 'Schiff pitchfork', 'M3 20L13 10M8 5l10 10M3 15l9 9M13 10l6-6M3 12l5-7'], ['mschiff', 'Modified Schiff', 'M3 20L13 10M8 5l10 10M3 15l9 9M13 10l6-6M6 9l2-4']];
    pop.innerHTML = items.map((it) => it[0] === '#' ? `<div class="nv-fl-h">${it[1]}</div>` : `<button class="nv-fl ${N.herr === it[0] ? 'on' : ''}" data-h="${it[0]}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="${it[2]}"/></svg><span>${it[1]}</span></button>`).join('');
    estrellar(pop);
    pop.addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (!b) return; const mk = anchor; mk.dataset.h = b.dataset.h; mk.title = b.querySelector('span').textContent; seleccionar(b.dataset.h); cerrarPopups(); });
  };
  const flyCursores = (anchor) => {
    const pop = crearPop(anchor, false, 'cursores'); pop.classList.add('nv-pop-fly');
    const items = [
      ['cruz', 'Cross', 'M12 4v16M4 12h16'],
      ['horiz', 'Horizontal cursor', 'M3 12h18'],
      ['vert', 'Vertical cursor', 'M12 3v18'],
      ['punto', 'Dot', 'M12 11.5a.5.5 0 100 1 .5.5 0 000-1z'],
      ['flecha', 'Arrow', 'M5 3l7 17 2-7 7-2z'],
      ['presentacion', 'Presentation', 'M7 5v14l11-7z'],
      ['magia', 'Magic', 'M4 20L14 10M17 3l1 2.6 2.6 1-2.6 1L17 11l-1-2.6-2.6-1 2.6-1z']];
    pop.innerHTML = items.map((it) => `<button class="nv-fl ${N.cursorTipo === it[0] ? 'on' : ''}" data-c="${it[0]}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${it[2]}"/></svg><span>${it[1]}</span></button>`).join('');
    estrellar(pop);
    pop.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; N.cursorTipo = b.dataset.c; seleccionar('cursor'); cerrarPopups(); });
  };
  /* Desplegable de FLECHAS: 6 estilos (mismo tipo 'flecha', cambia la punta/grosor). */
  const flyArrows = (anchor) => {
    const pop = crearPop(anchor, false, 'arrows'); pop.classList.add('nv-pop-fly');
    const cur = N.estilo.flechaEstilo || 'normal';
    const items = [
      ['normal', 'Arrow', 'M5 19L19 5M19 5h-7M19 5v7'],
      ['thin', 'Thin', 'M4 20L20 4M20 4h-5M20 4v5'],
      ['wide', 'Fat (glow)', 'M5 19L15 9M13 6l6 6-9 2z'],
      ['marker', 'Block', 'M4 17l9-4M4 17l2 4 9-4M15 9l6 2-4 5z'],
      ['sharp', 'Tapered', 'M4 20L13 9M4 20l2-1M13 5l7 6-9 2z'],
      ['double', 'Double', 'M5 19L19 5M5 13v6h6M19 11V5h-6']];
    pop.innerHTML = '<div class="nv-fl-h">ARROWS</div>' + items.map((it) => `<button class="nv-fl ${N.herr === 'flecha' && cur === it[0] ? 'on' : ''}" data-ar="${it[0]}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${it[2]}"/></svg><span>${it[1]}</span></button>`).join('');
    estrellar(pop);
    pop.addEventListener('click', (e) => { const b = e.target.closest('[data-ar]'); if (!b) return; N.estilo.flechaEstilo = b.dataset.ar; seleccionar('flecha'); cerrarPopups(); });
  };
  /* Desplegable de PINCELES: 5 estilos (mismo tipo 'brush', cambia grosor/opacidad/trazo). */
  const flyBrush = (anchor) => {
    const pop = crearPop(anchor, false, 'brushes'); pop.classList.add('nv-pop-fly');
    const cur = N.estilo.brushEstilo || 'basic';
    const items = [
      ['basic', 'Brush', 'M4 20c4 0 4-4 8-4s4 4 8-4'],
      ['highlighter', 'Highlighter', 'M4 15h16M5 15l3-7h8l3 7'],
      ['smooth', 'Smooth', 'M4 18c5 0 5-11 9-11s4 11 7 11'],
      ['line', 'Straight', 'M4 20L20 4'],
      ['double', 'Double line', 'M4 18L18 4M7 20L21 6']];
    pop.innerHTML = '<div class="nv-fl-h">BRUSH</div>' + items.map((it) => `<button class="nv-fl ${N.herr === 'brush' && cur === it[0] ? 'on' : ''}" data-br="${it[0]}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${it[2]}"/></svg><span>${it[1]}</span></button>`).join('');
    estrellar(pop);
    pop.addEventListener('click', (e) => { const b = e.target.closest('[data-br]'); if (!b) return; N.estilo.brushEstilo = b.dataset.br; seleccionar('brush'); cerrarPopups(); });
  };
  /* Desplegable de FORMAS: rectángulo (sin settings) + círculo, elipse, triángulo. */
  const flyShapes = (anchor) => {
    const pop = crearPop(anchor, false, 'shapes'); pop.classList.add('nv-pop-fly');
    const items = [
      ['rect', 'Rectangle', 'M4 6h16v12H4z'],
      ['rrect', 'Rotated rectangle', 'M3 10l7-5 11 4-7 5z'],
      ['circulo', 'Circle', 'M12 4a8 8 0 100 16 8 8 0 000-16z'],
      ['elipse', 'Ellipse', 'M12 7c5 0 9 2.2 9 5s-4 5-9 5-9-2.2-9-5 4-5 9-5z'],
      ['triangulo', 'Triangle', 'M12 5L21 19H3z'],
      ['curva', 'Curve', 'M3 18C8 18 9 7 14 7'],
      ['dcurva', 'Double curve', 'M3 18C8 18 6 10 12 10s4-8 9-8'],
      ['arco', 'Arc', 'M4 18a8 8 0 0 1 16 0'],
      ['poli', 'Polyline', 'M3 17l5-6 4 3 4-7 5 4']];
    pop.innerHTML = '<div class="nv-fl-h">SHAPES</div>' + items.map((it) => `<button class="nv-fl ${N.herr === it[0] ? 'on' : ''}" data-h="${it[0]}"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${it[2]}"/></svg><span>${it[1]}</span></button>`).join('');
    estrellar(pop);
    pop.addEventListener('click', (e) => { const b = e.target.closest('[data-h]'); if (!b) return; const mk = anchor; mk.dataset.h = b.dataset.h; seleccionar(b.dataset.h); cerrarPopups(); });
  };
  /* Desplegable de CONFIGURACIONES de Fibonacci (como el de líneas de tendencia). Cada una fija niveles, colores
     vivos y etiquetas SL/Entry/TP; al dibujar se copian al fib. La edición de niveles sigue en su popup propio. */
  // Mini dibujo del patrón (líneas de nivel con su color + diagonal), para que se entienda qué se elige.
  const fibThumb = (p) => {
    const n = p.niveles || [], mn = Math.min.apply(null, n), mx = Math.max.apply(null, n), rng = (mx - mn) || 1, W = 30, H = 24;
    const ln = n.map((f, i) => {
      const yy = p.inicioEn0 ? (2 + (H - 4) * ((f - mn) / rng)) : (2 + (H - 4) * ((mx - f) / rng));
      const c = (p.colores && p.colores[i]) || '#8a93a6';
      return `<line x1="2" y1="${yy.toFixed(1)}" x2="${W - 2}" y2="${yy.toFixed(1)}" stroke="${c}" stroke-width="1.5"/>`;
    }).join('');
    return `<svg class="nv-fib-thumb" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><line x1="3" y1="3" x2="${W - 3}" y2="${H - 3}" stroke="#7d8798" stroke-width="1" stroke-dasharray="2 2"/>${ln}</svg>`;
  };
  const flyFibs = (anchor) => {
    const pop = crearPop(anchor, false, 'fibs'); pop.classList.add('nv-pop-fly');
    const curId = N.estilo.fibPreset || 'estandar';
    let html = '', grupo = '';
    FIB_PRESETS.forEach((p) => {
      if (p.grupo && p.grupo !== grupo) { grupo = p.grupo; html += `<div class="nv-fl-h">${grupo}</div>`; }
      html += `<button class="nv-fl nv-fl-fib ${curId === p.id ? 'on' : ''}" data-fp="${p.id}">${fibThumb(p)}<span>${p.nombre}</span></button>`;
    });
    pop.innerHTML = html;
    estrellar(pop);
    pop.addEventListener('click', (e) => {
      const b = e.target.closest('[data-fp]'); if (!b) return;
      const p = fibPreset(b.dataset.fp);
      N.estilo.fibPreset = p.id; N.estilo.fibNiveles = p.niveles.slice();
      N.estilo.fibColores = p.colores ? p.colores.slice() : null;
      N.estilo.fibEtiquetas = p.etiquetas ? p.etiquetas.slice() : null;
      N.estilo.fibFranjas = p.franjas !== false;
      N.estilo.fibInicioEn0 = !!p.inicioEn0; N.estilo.fibFondo = !!p.fondo;   // Gann: proyecta desde 0 y con fondo
      seleccionar('fib'); cerrarPopups();
    });
  };

  /* ═══════════════ FAVORITOS (estrellitas + barra horizontal, estilo TradingView) ═══════════════
     El usuario marca con una estrella cualquier herramienta (o variante: cada flecha, cada Fibonacci,
     cada forma, cada cursor...) y aparece como acceso directo en una barra HORIZONTAL abajo, que se
     puede arrastrar por su asa de 6 puntos y se guarda en el navegador (localStorage). Clic en un
     favorito activa esa herramienta con su estilo. Compartido entre secciones (misma clave). */
  const FAV_KEY = 'cco-favoritos', FAVPOS_KEY = 'cco-favoritos-pos';
  let favOculta = false;   // la X de la barra la oculta; vuelve a salir al marcar un favorito nuevo o al recargar
  const STAR_SVG = '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" stroke="none"><path d="M12 3.2l2.5 5.3 5.8.7-4.3 4 1.1 5.7L12 16.3 6.9 18.9 8 13.2 3.7 9.2l5.8-.7z"/></svg>';
  // MISMA asa de 6 puntos que la barra de ajustes (.nv-tb-grip): 11x18, bien organizada.
  const GRIP_SVG = '<svg viewBox="0 0 12 20" width="11" height="18" aria-hidden="true"><circle cx="3.5" cy="4" r="1.3" fill="currentColor"/><circle cx="8.5" cy="4" r="1.3" fill="currentColor"/><circle cx="3.5" cy="10" r="1.3" fill="currentColor"/><circle cx="8.5" cy="10" r="1.3" fill="currentColor"/><circle cx="3.5" cy="16" r="1.3" fill="currentColor"/><circle cx="8.5" cy="16" r="1.3" fill="currentColor"/></svg>';
  const FAVX_SVG = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  const leerFavs = () => { try { return JSON.parse(localStorage.getItem(FAV_KEY) || '[]'); } catch (_) { return []; } };
  const guardarFavsLS = (a) => { try { localStorage.setItem(FAV_KEY, JSON.stringify(a)); } catch (_) {} };
  const esFav = (id) => leerFavs().some((f) => f.id === id);
  const toggleFav = (desc) => { if (!desc || !desc.id) return; const a = leerFavs(); const i = a.findIndex((f) => f.id === desc.id); if (i >= 0) a.splice(i, 1); else { a.push(desc); favOculta = false; } guardarFavsLS(a); renderFavs(); };
  // Aplica un preset de Fibonacci (misma lógica que flyFibs) para poder activarlo desde un favorito.
  const aplicarFibPreset = (id) => { const p = fibPreset(id); if (!p) return; N.estilo.fibPreset = p.id; N.estilo.fibNiveles = p.niveles.slice(); N.estilo.fibColores = p.colores ? p.colores.slice() : null; N.estilo.fibEtiquetas = p.etiquetas ? p.etiquetas.slice() : null; N.estilo.fibFranjas = p.franjas !== false; N.estilo.fibInicioEn0 = !!p.inicioEn0; N.estilo.fibFondo = !!p.fondo; };
  // Descriptor de un botón de flyout (variante): id único + cómo activarlo + icono.
  const descDeFlyout = (btn) => {
    const svg = (btn.querySelector('svg') || {}).outerHTML || '', sp = btn.querySelector('span'), titulo = (sp ? sp.textContent : btn.title) || '';
    if (btn.dataset.ar != null) return { id: 'flecha:' + btn.dataset.ar, prop: 'flechaEstilo', val: btn.dataset.ar, h: 'flecha', titulo, svg };
    if (btn.dataset.br != null) return { id: 'brush:' + btn.dataset.br, prop: 'brushEstilo', val: btn.dataset.br, h: 'brush', titulo, svg };
    if (btn.dataset.c != null) return { id: 'cursor:' + btn.dataset.c, prop: 'cursorTipo', val: btn.dataset.c, h: 'cursor', titulo, svg };
    if (btn.dataset.fp != null) return { id: 'fib:' + btn.dataset.fp, preset: btn.dataset.fp, h: 'fib', titulo, svg };
    if (btn.dataset.h != null) return { id: btn.dataset.h, h: btn.dataset.h, titulo, svg };
    return null;
  };
  // Descriptor de un botón SIMPLE de la barra vertical (sin flyout): cestico, imán, goma, posición, regla, texto, marca, AI.
  const descDeTool = (btn) => {
    const svg = (btn.querySelector('svg') || {}).outerHTML || '', titulo = btn.title || '';
    if (btn.dataset.h) return { id: btn.dataset.h, h: btn.dataset.h, titulo, svg };
    if (btn.classList.contains('nv-tool-iman')) return { id: 'iman', accion: 'iman', titulo, svg };
    if (btn.classList.contains('nv-tool-limpiar')) return { id: 'limpiar', accion: 'limpiar', titulo, svg };
    return null;
  };
  // Activa un favorito (replica el gesto original de su herramienta/variante).
  const activarFav = (f) => {
    if (!f) return;
    if (f.prop === 'cursorTipo') { N.cursorTipo = f.val; seleccionar('cursor'); return; }
    if (f.prop === 'flechaEstilo') { N.estilo.flechaEstilo = f.val; seleccionar('flecha'); return; }
    if (f.prop === 'brushEstilo') { N.estilo.brushEstilo = f.val; seleccionar('brush'); return; }
    if (f.preset) { aplicarFibPreset(f.preset); seleccionar('fib'); return; }
    if (f.accion === 'iman') { const b = tools && tools.querySelector('.nv-tool-iman'); if (b) b.click(); return; }
    if (f.accion === 'limpiar') { const b = tools && tools.querySelector('.nv-tool-limpiar'); if (b) b.click(); return; }
    if (f.h) { if (f.h === N.herr && f.h !== 'cursor') seleccionar('cursor'); else seleccionar(f.h); }
  };
  // Añade una estrella a cada botón de un flyout ya pintado.
  const estrellar = (pop) => {
    pop.querySelectorAll('.nv-fl').forEach((btn) => {
      const d = descDeFlyout(btn); if (!d) return;
      const st = document.createElement('button');
      st.className = 'nv-fav-star' + (esFav(d.id) ? ' on' : ''); st.type = 'button'; st.title = 'Favorito'; st.innerHTML = STAR_SVG;
      st.addEventListener('click', (e) => { e.stopPropagation(); toggleFav(d); st.classList.toggle('on', esFav(d.id)); });
      btn.classList.add('nv-fl-star'); btn.appendChild(st);
    });
  };
  // Popover al CLIC de una herramienta simple: su nombre + la estrella A LA DERECHA (no encima del texto).
  // Sale solo al hacer clic (no al pasar el cursor) y se cierra como cualquier otro popup, así no se queda
  // pegado tapando otras ventanas. Usa crearPop (mismo sistema de cierre que los flyouts).
  const popoverSimple = (btn, d) => {
    if (!d) return;
    const pop = crearPop(btn, false, 'favtool'); pop.classList.add('nv-pop-fav');
    pop.innerHTML = `<span class="nv-pf-name">${(d.titulo || '').replace(/</g, '')}</span><button type="button" class="nv-fav-star${esFav(d.id) ? ' on' : ''}" title="Favorito">${STAR_SVG}</button>`;
    // CENTRAR verticalmente sobre el botón (antes salía desfasado hacia abajo, desconectado del botón).
    requestAnimationFrame(() => { try { const gr = grafEl.getBoundingClientRect(), ar = btn.getBoundingClientRect(), ph = pop.offsetHeight || 34; let t = ar.top - gr.top + ar.height / 2 - ph / 2; t = Math.max(6, Math.min(gr.height - ph - 6, t)); pop.style.top = t + 'px'; } catch (_) {} });
    // Clic en la ventanita = confirmar y cerrar (doble confirmación; la activación por clic de la barra se mantiene).
    pop.querySelector('.nv-fav-star').addEventListener('click', (e) => { e.stopPropagation(); toggleFav(d); cerrarPopups(); });
    pop.addEventListener('click', () => cerrarPopups());
  };
  // Barra horizontal de favoritos (abajo, arrastrable, persistida).
  let favBar = null;
  const colocarFavBarGuardada = () => { try { const p = JSON.parse(localStorage.getItem(FAVPOS_KEY) || 'null'); if (p && favBar) { favBar.style.left = p.left; favBar.style.top = p.top; favBar.style.right = 'auto'; favBar.style.bottom = 'auto'; favBar.style.transform = 'none'; } } catch (_) {} };
  const wireFavDrag = () => {
    if (!favBar || favBar._drag) return; favBar._drag = true;
    favBar.addEventListener('mousedown', (e) => {
      const grip = e.target.closest('.nv-favs-grip'); if (!grip) return; e.preventDefault(); e.stopPropagation();
      const gr = grafEl.getBoundingClientRect(), br = favBar.getBoundingClientRect(), ox = e.clientX - br.left, oy = e.clientY - br.top;
      const mover = (ev) => { let nx = ev.clientX - gr.left - ox, ny = ev.clientY - gr.top - oy; nx = Math.max(0, Math.min(gr.width - favBar.offsetWidth, nx)); ny = Math.max(0, Math.min(gr.height - favBar.offsetHeight, ny)); favBar.style.left = nx + 'px'; favBar.style.top = ny + 'px'; favBar.style.right = 'auto'; favBar.style.bottom = 'auto'; favBar.style.transform = 'none'; };
      const soltar = () => { document.removeEventListener('mousemove', mover); document.removeEventListener('mouseup', soltar); try { localStorage.setItem(FAVPOS_KEY, JSON.stringify({ left: favBar.style.left, top: favBar.style.top })); } catch (_) {} };
      document.addEventListener('mousemove', mover); document.addEventListener('mouseup', soltar);
    });
  };
  const renderFavs = () => {
    if (!grafEl) return;
    const favs = leerFavs();
    if (!favBar) { favBar = document.createElement('div'); favBar.className = 'nv-favs'; grafEl.appendChild(favBar); colocarFavBarGuardada(); }
    if (!favs.length || favOculta) { favBar.style.display = 'none'; favBar.innerHTML = ''; return; }
    favBar.style.display = 'flex';
    favBar.innerHTML = `<button type="button" class="nv-favs-x" title="Cerrar">${FAVX_SVG}</button><span class="nv-favs-grip" title="Mover">${GRIP_SVG}</span>` + favs.map((f, i) => `<button type="button" class="nv-fav-item${(f.h && f.h === N.herr) ? ' on' : ''}" data-i="${i}" title="${(f.titulo || '').replace(/"/g, '')}">${f.svg || ''}</button>`).join('');
    favBar.querySelector('.nv-favs-x').addEventListener('click', (e) => { e.stopPropagation(); favOculta = true; renderFavs(); });
    favBar.querySelectorAll('.nv-fav-item').forEach((b) => b.addEventListener('click', () => { const f = leerFavs()[+b.dataset.i]; activarFav(f); renderFavs(); }));
    wireFavDrag();
  };
  const initFavoritos = () => {
    // Popover (al CLIC) con nombre + estrella en las herramientas SIMPLES (sin flyout): imán, goma, posición, regla, texto, marca, AI.
    // El cestico (limpiar) tiene su propio menú, así que no lleva popover para no chocar.
    tools.querySelectorAll('.nv-tool:not([data-fly]):not(.nv-tool-limpiar)').forEach((btn) => {
      btn.addEventListener('click', () => { const d = descDeTool(btn); setTimeout(() => popoverSimple(btn, d), 0); });
    });
    renderFavs();
  };

  if (tools) {
    tools.querySelectorAll('.nv-tool[data-h]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.fly === 'lineas') { if (popActual === 'lineas') { cerrarPopups(); return; } flyLineas(b); return; }
      if (b.dataset.fly === 'fibs') { if (popActual === 'fibs') { cerrarPopups(); return; } flyFibs(b); return; }
      if (b.dataset.fly === 'arrows') { if (popActual === 'arrows') { cerrarPopups(); return; } flyArrows(b); return; }
      if (b.dataset.fly === 'brushes') { if (popActual === 'brushes') { cerrarPopups(); return; } flyBrush(b); return; }
      if (b.dataset.fly === 'shapes') { if (popActual === 'shapes') { cerrarPopups(); return; } flyShapes(b); return; }
      if (b.dataset.fly === 'cursores') {
        /* [FIX] Con una herramienta activa (pincel, goma, lo que sea), el boton del cursor
           VUELVE al cursor directamente. Antes abria el desplegable de tipos de cursor y la
           herramienta se quedaba marcada: "no puedo desmarcar la goma". El desplegable solo
           sale cuando ya se esta en modo cursor. */
        if (N.herr !== 'cursor') { seleccionar('cursor'); return; }
        if (popActual === 'cursores') { cerrarPopups(); return; } flyCursores(b); return;
      }
      /* Pulsar la herramienta que ya esta activa la apaga (vuelve al cursor). */
      if (b.dataset.h === N.herr) { seleccionar('cursor'); return; }
      seleccionar(b.dataset.h);
      if (b.dataset.h === 'rangoia') { try { hintRangoIA(); } catch (_) {} }   // aviso "clic para fijar el intervalo"
    }));
    /* Escape: suelta la herramienta activa (y cierra desplegables). */
    document.addEventListener('keydown', (ev) => {
      if (ev.key !== 'Escape' || !document.contains(cv)) return;
      const t = ev.target; if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (popActual) cerrarPopups();
      if (N.herr !== 'cursor') seleccionar('cursor');
    });
    const bIman = tools.querySelector('.nv-tool-iman') || document.getElementById('nv-iman');
    if (bIman) { bIman.classList.toggle('on', !!N.imant); bIman.addEventListener('click', () => { N.imant = !N.imant; bIman.classList.toggle('on', N.imant); }); }
    /* El cestico vive en su propio módulo (cesto.js): menú en <body> con position:fixed, clic en fase de captura,
       barra sin auto-ocultar mientras está abierto. Aquí solo se le pasan las acciones de esta sección. */
    montarCesto(tools, {
      limpiarDib: () => { guardarDib(); },
      limpiarInd: () => { N.verMarea = false; N.verEstructura = false; const pm = document.querySelectorAll('#nv-herr-panel .nv-ind-row.on'); pm.forEach((r) => { if (r.dataset.h === 'marea' || r.dataset.h === 'estructura') r.classList.remove('on'); }); },
      despues: () => { cerrarPopups(); construirTopbar(); dibujar(); }
    });
    // [escala general] Barra COMPACTA cuando la gráfica es baja (umbral <600px, como Catalyst). Va en gestos (que usan
    // TODAS las secciones, montarBarra incluido) para que Smart Pools también la herede y la barra sea IDÉNTICA en todas.
    if (grafEl) {
      const ajustarCompacta = () => { try { tools.classList.toggle('nv-compacta', (grafEl.clientHeight || 0) < 600); } catch (_) {} };
      ajustarCompacta();
      if (window.ResizeObserver) { try { new ResizeObserver(ajustarCompacta).observe(grafEl); } catch (_) {} } else { window.addEventListener('resize', ajustarCompacta); }
    }
    // Auto-ocultar: la barra sale al acercar el cursor al borde izquierdo
    tools.classList.add('nv-oculta');
    const tab = document.createElement('div'); tab.className = 'nv-tools-tab'; if (!document.getElementById('nv-tools-tab')) tab.id = 'nv-tools-tab'; grafEl.appendChild(tab);
    let tHide = null;
    abrirBarra = () => { clearTimeout(tHide); tools.classList.add('abierta'); };
    cerrarBarra = () => { if (tools.dataset.pop) return; clearTimeout(tHide); tHide = setTimeout(() => tools.classList.remove('abierta'), 300); };
    tools.addEventListener('mouseenter', abrirBarra);
    tools.addEventListener('mouseleave', (e) => {
      // Si el cursor sigue en la COLUMNA de la barra (mismo carril x), NO ocultar: es el cestico, que al
      // haber muchos botones desborda por debajo de la caja y disparaba un mouseleave falso que la escondia.
      const r = tools.getBoundingClientRect();
      if (e && e.clientX >= r.left - 6 && e.clientX <= r.right + 6 && e.clientY >= r.top - 6) return;
      cerrarBarra();
    });
    try { initFavoritos(); } catch (_) {}
  }
  if (topbar) {
    topbar.addEventListener('mousedown', (e) => e.stopPropagation());
    topbar.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
      if (b.dataset.gr) return aplicar('grosor', +b.dataset.gr);
      if (b.dataset.tam) return aplicar('tam', +b.dataset.tam);
      if (b.dataset.int) return aplicar('intensidad', +b.dataset.int);
      const a = b.dataset.a;
      if (a === 'colorpop') { if (popActual === 'colorpop') { cerrarPopups(); return; } const s = objSel(); return (s && (s.tipo === 'poslarga' || s.tipo === 'poscorta')) || N.herr === 'poslarga' || N.herr === 'poscorta' ? colorPopPos(b) : colorPop(b); }
      if (a === 'fibpop') { if (popActual === 'fibpop') { cerrarPopups(); return; } return fibPop(b); }
      if (a === 'dash') return aplicar('punteado', !objEstilo().punteado);
      if (a === 'dup') {
        // Duplica la herramienta seleccionada dejando la copia DESPLAZADA (no encima): unas
        // velas a la derecha y un poco abajo, y la deja seleccionada para seguir editandola.
        if (N.sel >= 0 && N.dibujos[N.sel] && N.velas && N.velas.length > 1) {
          const copia = JSON.parse(JSON.stringify(N.dibujos[N.sel]));
          const barMs = (N.velas[1].t - N.velas[0].t) || 3600000, g = N._geo;
          const dt = barMs * 4, dp = g ? (g.pMax - g.pMin) * 0.05 : 0;
          if (copia.pts) copia.pts = copia.pts.map((pt) => ({ ...pt, t: pt.t + dt, p: (pt.p != null ? pt.p - dp : pt.p) }));
          if (copia.pTarget != null) copia.pTarget -= dp;
          if (copia.pStop != null) copia.pStop -= dp;
          N.dibujos.push(copia); N.sel = N.dibujos.length - 1;
          guardarDib(); cerrarPopups(); construirTopbar(); dibujar();
        }
        return;
      }
      if (a === 'invertir') {
        // Invierte una posicion larga<->corta IN SITU: mismo entry, el target se refleja al otro lado
        // y el stop se recalcula (misma proporcion RR). No hay que volver a la barra a elegir la contraria.
        const o = objSel();
        if (o && (o.tipo === 'poslarga' || o.tipo === 'poscorta')) {
          const pe = o.pts[0].p;
          o.tipo = (o.tipo === 'poslarga') ? 'poscorta' : 'poslarga';
          if (o.pTarget != null) { o.pTarget = 2 * pe - o.pTarget; o.pStop = pe - (o.pTarget - pe) * 0.5; }   // si no hay target propio, el render pone el default de la nueva direccion
          guardarDib(); cerrarPopups(); construirTopbar(); dibujar();
        }
        return;
      }
      if (a === 'del') {
        const tipoDel = (N.sel >= 0 && N.dibujos[N.sel]) ? N.dibujos[N.sel].tipo : N.herr;
        let borrado = null;
        if (N.sel >= 0) { borrado = N.dibujos[N.sel]; N.dibujos.splice(N.sel, 1); N.sel = -1; }
        else { for (let k = N.dibujos.length - 1; k >= 0; k--) if (N.dibujos[k].tipo === N.herr) { borrado = N.dibujos[k]; N.dibujos.splice(k, 1); break; } }
        limpiarRangoIA(borrado);
        // Tras borrar, dejar seleccionado el ÚLTIMO dibujo que queda DEL MISMO TIPO, para que la
        // barrita (cestico) siga visible y se puedan borrar varios seguidos sin recurrir a la goma.
        if (tipoDel) { for (let k = N.dibujos.length - 1; k >= 0; k--) if (N.dibujos[k].tipo === tipoDel) { N.sel = k; break; } }
        guardarDib(); cerrarPopups(); construirTopbar(); dibujar(); return;
      }
      if (a === 'fijar') { N.fijar = !N.fijar; construirTopbar(); }
    });
  }

  const distSeg = (px, py, ax2, ay2, bx, by) => { const dx = bx - ax2, dy = by - ay2, L = dx * dx + dy * dy || 1; let t = ((px - ax2) * dx + (py - ay2) * dy) / L; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (ax2 + t * dx), py - (ay2 + t * dy)); };
  const dibujoEn = (x, y) => {
    const lista = N.dibujos || [];
    for (let k = lista.length - 1; k >= 0; k--) {
      const d = lista[k], A = d.pts[0] ? dibAxy(d.pts[0]) : null, B = d.pts[1] ? dibAxy(d.pts[1]) : null;
      let hit = false;
      if (d.tipo === 'rayo' && A) hit = Math.abs(y - A.y) < 8;
      else if (d.tipo === 'vert' && A) hit = Math.abs(x - A.x) < 8;
      else if ((d.tipo === 'linea' || d.tipo === 'flecha') && A && B) hit = distSeg(x, y, A.x, A.y, B.x, B.y) < 8;
      else if (d.tipo === 'canal' && A && B) hit = distSeg(x, y, A.x, A.y, B.x, B.y) < 16;
      else if (d.tipo === 'hray' && A) hit = Math.abs(y - A.y) < 8 && x >= A.x - 8;
      else if (d.tipo === 'cruzl' && A) hit = Math.abs(y - A.y) < 8 || Math.abs(x - A.x) < 8;
      else if (d.tipo === 'ext' && A && B) { const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1; hit = Math.abs((x - A.x) * dy - (y - A.y) * dx) / L < 8; }
      else if ((d.tipo === 'info' || d.tipo === 'angulo' || d.tipo === 'plano') && A && B) hit = distSeg(x, y, A.x, A.y, B.x, B.y) < 8 || (d.tipo === 'plano' && Math.abs(y - A.y) < 8 && x >= Math.min(A.x, B.x) && x <= Math.max(A.x, B.x));
      else if (d.tipo === 'regresion' && A && B && d._reg) { const R = d._reg; hit = [R.m, R.u, R.l].some((L) => distSeg(x, y, L[0].x, L[0].y, L[1].x, L[1].y) < 8); }
      else if ((d.tipo === 'horq' || d.tipo === 'schiff' || d.tipo === 'mschiff') && d._horq) hit = d._horq.some((L) => distSeg(x, y, L[0].x, L[0].y, L[1].x, L[1].y) < 8);
      else if ((d.tipo === 'curva' || d.tipo === 'dcurva' || d.tipo === 'arco' || d.tipo === 'rrect' || d.tipo === 'poli') && d._poly) hit = d._poly.some((p, i) => i > 0 && distSeg(x, y, d._poly[i - 1].x, d._poly[i - 1].y, p.x, p.y) < 12);   // [FIX] trazo curvo: 12px (no 8) para reseleccionar/agarrar sobre la curva visible (tiene glow); antes solo se cazaba por los puntos
      else if (d.tipo === 'rangoia' && A && B) { hit = x >= Math.min(A.x, B.x) - 8 && x <= Math.max(A.x, B.x) + 8; }   // TODA la zona del rango (manito para mover / reabrir el robot); los extremos redimensionan
      else if ((d.tipo === 'poslarga' || d.tipo === 'poscorta') && A && B) {
        // La tarjeta minimizada (d.oculto) solo oculta el cuadro de stats: las lineas, las zonas y la geometria
        // (_pos) SIGUEN dibujadas y visibles, asi que la posicion debe seguir agarrandose/moviendose/redimensionandose.
        if (d._pos) {   // geometria REAL dibujada (recortada al plot): asi una posicion proyectada por delante del precio tambien se agarra
          const P = d._pos, y0 = Math.min(P.yt, P.ye, P.ys), y1b = Math.max(P.yt, P.ye, P.ys);
          hit = x >= P.x - 8 && x <= P.x + P.w + 8 && y >= y0 - 8 && y <= y1b + 8;
        } else {
          const pe = d.pts[0].p, pT = d.pTarget != null ? d.pTarget : pe, pS = d.pStop != null ? d.pStop : pe;
          const yy = [A.y, N._geo.Y(pT), N._geo.Y(pS)];
          const x0 = Math.min(A.x, B.x), x1b = Math.max(A.x, B.x), y0 = Math.min.apply(null, yy), y1b = Math.max.apply(null, yy);
          hit = x >= x0 - 8 && x <= x1b + 8 && y >= y0 - 8 && y <= y1b + 8;
        }
      }
      else if ((d.tipo === 'rect' || d.tipo === 'regla' || d.tipo === 'fib' || d.tipo === 'circulo' || d.tipo === 'elipse' || d.tipo === 'triangulo') && A && B) {
        let x0 = Math.min(A.x, B.x), x1b = Math.max(A.x, B.x), y0 = Math.min(A.y, B.y), y1b = Math.max(A.y, B.y);
        if (d.tipo === 'fib' && Number.isFinite(d._fy0) && Number.isFinite(d._fy1)) { y0 = Math.min(y0, d._fy0); y1b = Math.max(y1b, d._fy1); }   // AMPLÍA con el rango real (1.243 / Gann), nunca lo reduce
        hit = x >= x0 - 8 && x <= x1b + 8 && y >= y0 - 8 && y <= y1b + 8;
      }
      else if (d.tipo === 'texto' && A) { const w = d._w || 42, fs = d._fs || 13; hit = x >= A.x - 7 && x <= A.x + w && y >= A.y - fs - 3 && y <= A.y + 8; }
      else if (d.tipo === 'marca' && A) hit = Math.hypot(x - A.x, y - A.y) < 14;
      else if (d.tipo === 'brush') hit = d.pts.some((pt, i) => { if (!i) return false; const P = dibAxy(d.pts[i - 1]), Q = dibAxy(pt); return distSeg(x, y, P.x, P.y, Q.x, Q.y) < 8; });
      if (hit) return k;
    }
    return -1;
  };
  N._hitDibujo = dibujoEn;   // publica el hit-test AUTORITATIVO (el mismo de la seleccion) para que la barra de dibujo capture el raton sobre CUALQUIER herramienta (arco, curva, canal, pitchfork...), no solo las que conocia su copia aparte
  const estiloNuevo = (tipo) => {
    const e = { color: N.estilo.color, rgb: N.estilo.rgb || rgbDe(N.estilo.color), grosor: N.estilo.grosor, punteado: N.estilo.punteado, tam: N.estilo.tam };
    if (tipo === 'fib') {   // copia la configuración elegida (niveles, colores vivos, etiquetas SL/Entry/TP, franjas) al fib
      const _fp = fibPreset(N.estilo.fibPreset || 'estandar');
      e.niveles = (N.estilo.fibNiveles || _fp.niveles).slice();
      e.colores = (N.estilo.fibColores || _fp.colores || null); if (e.colores) e.colores = e.colores.slice();
      e.etiquetas = (N.estilo.fibEtiquetas || _fp.etiquetas || null); if (e.etiquetas) e.etiquetas = e.etiquetas.slice();
      e.franjas = (N.estilo.fibFranjas !== undefined) ? N.estilo.fibFranjas : (_fp.franjas !== false);
      e.inicioEn0 = (N.estilo.fibInicioEn0 !== undefined) ? N.estilo.fibInicioEn0 : !!_fp.inicioEn0;   // Gann
      e.fondo = (N.estilo.fibFondo !== undefined) ? N.estilo.fibFondo : !!_fp.fondo;
    }
    if (tipo === 'marca') { e.color = N.estilo.colorMarca || '#ffd400'; e.rgb = rgbDe(e.color); }   // amarillo intenso por defecto
    if (tipo === 'poslarga' || tipo === 'poscorta') {
      e.cTarget = N.estilo.cTarget || '#2ee86a'; e.cEntry = N.estilo.cEntry || '#eaecef'; e.cStop = N.estilo.cStop || '#ff3b52';
      e.intensidad = N.estilo.intensidad != null ? N.estilo.intensidad : 1;
    }
    if (tipo === 'rect' || tipo === 'circulo' || tipo === 'elipse' || tipo === 'triangulo') e.intensidad = N.estilo.intensidad != null ? N.estilo.intensidad : 1;
    if (tipo === 'flecha') e.flechaEstilo = N.estilo.flechaEstilo || 'normal';   // estilo de punta elegido en el desplegable
    if (tipo === 'brush') e.brushEstilo = N.estilo.brushEstilo || 'basic';       // estilo de pincel elegido
    if (tipo === 'texto') e.tam = N.estilo.tamTexto || 15;                        // tamaño propio del texto (no el del marcador)
    return e;
  };
  const finDib = (idx) => {
    // El marcador y el pincel (brush) SIEMPRE se quedan activos: pintas varios
    // trazos seguidos sin tener que volver a elegir la herramienta. Para parar,
    // eliges el cursor u otra herramienta.
    // El resto: una sola vez por defecto, salvo que "mantener activa" esté encendido.
    if (N.herr !== 'marca' && N.herr !== 'brush' && !N.fijar) { N.herr = 'cursor'; N.sel = idx; marcarBoton(); }
    else if (N.herr === 'marca' || N.herr === 'brush') { N.sel = idx; }   // brush/marca siguen activos, pero selecciona el ultimo trazo para que el toolbar muestre el cestico (borrar)
    construirTopbar(); dibujar();
    if (N._arrancarPulsoFib) N._arrancarPulsoFib();   // si se creó un fib/Gann, arranca la iluminación
  };
  let inputTexto = null;   // { inp, x, y } mientras se escribe, o null
  const cerrarTexto = (guardar) => {
    if (!inputTexto) return;
    const { inp, x, y } = inputTexto; const v = inp.value.trim(); inputTexto = null; inp.remove();
    if (guardar && v) { N.dibujos.push({ tipo: 'texto', pts: [dibXYa(x, y, false)], txt: v, ...estiloNuevo('texto') }); guardarDib(); }
    if (!N.fijar) { N.herr = 'cursor'; N.sel = (guardar && v) ? N.dibujos.length - 1 : -1; marcarBoton(); }
    construirTopbar(); dibujar();
  };
  const pedirTexto = (x, y) => {
    cerrarTexto(false); cerrarPopups();
    const inp = document.createElement('input'); inp.className = 'nv-txt-in'; inp.placeholder = 'Type and press Enter…';
    grafEl.appendChild(inp);
    inp.style.left = Math.max(4, Math.min(grafEl.clientWidth - 200, x)) + 'px';
    inp.style.top = Math.max(4, y - 14) + 'px';
    const _ts = N.estilo.tamTexto || 15; inp.style.fontSize = _ts + 'px'; inp.style.fontWeight = '700';   // se ve del MISMO tamaño con que quedará dibujado (WYSIWYG)
    inp.style.color = N.estilo.color || '#eaecef';
    inputTexto = { inp, x, y };
    setTimeout(() => inp.focus(), 0);
    inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') cerrarTexto(true); else if (ev.key === 'Escape') cerrarTexto(false); });
    inp.addEventListener('blur', () => setTimeout(() => cerrarTexto(true), 0));
  };
  const unPunto = (t) => t === 'rayo' || t === 'vert' || t === 'marca' || t === 'hray' || t === 'cruzl';
  const dosPuntos = (t) => t === 'linea' || t === 'canal' || t === 'rect' || t === 'fib' || t === 'flecha' || t === 'regla' || t === 'poslarga' || t === 'poscorta' || t === 'info' || t === 'ext' || t === 'angulo' || t === 'regresion' || t === 'plano' || t === 'circulo' || t === 'elipse' || t === 'triangulo';
  const tresPuntos = (t) => t === 'horq' || t === 'schiff' || t === 'mschiff' || t === 'curva' || t === 'dcurva' || t === 'arco' || t === 'rrect';   // 3 clics: A, B, C
  let dibujando = false, colocando = false;
  const iniciarDib = (x, y) => {
    const t = N.herr;
    if (t === 'cursor' || t === 'borrar') return false;
    if (t === 'texto') { if (inputTexto) { cerrarTexto(true); } else { pedirTexto(x, y); } return true; }
    // La REGLA es clic–mover–clic (no hay que mantener presionado, como en TradingView)
    if (t === 'regla' || t === 'rect' || t === 'rangoia') {
      if (!colocando) { const a = dibXYa(x, y, true); N.dib = { tipo: t, pts: [a, { ...a }], ...estiloNuevo(t) }; colocando = true; dibujar(); return true; }
      N.dib.pts[1] = dibXYa(x, y, true); const d = N.dib; N.dib = null; colocando = false;
      N.dibujos.push(d); guardarDib(); finDib(N.dibujos.length - 1);
      if (t === 'rangoia') { try { const rc = cv.getBoundingClientRect(), ax = dibAxy(d.pts[0]).x, bx = dibAxy(d.pts[1]).x; abrirRangoIA(d, dibujar, { rightX: Math.max(ax, bx) + rc.left, leftX: Math.min(ax, bx) + rc.left, top: rc.top + 56, host: grafEl }); } catch (_) { try { abrirRangoIA(d, dibujar, { host: grafEl }); } catch (_) {} } }   // abre el panel cerca del rango, anclado a esta gráfica
      return true;
    }
    if (unPunto(t)) { N.dibujos.push({ tipo: t, pts: [dibXYa(x, y, true)], ...estiloNuevo(t) }); guardarDib(); finDib(N.dibujos.length - 1); return true; }
    if (tresPuntos(t)) {   // clic–mover–clic–mover–clic: el último punto sigue al cursor
      if (!colocando) { const a = dibXYa(x, y, true); N.dib = { tipo: t, pts: [a, { ...a }], ...estiloNuevo(t) }; colocando = true; dibujar(); return true; }
      const a = dibXYa(x, y, true);
      if (N.dib.pts.length < 3) { N.dib.pts[1] = a; N.dib.pts.push({ ...a }); dibujar(); return true; }
      N.dib.pts[2] = a; const d = N.dib; N.dib = null; colocando = false;
      N.dibujos.push(d); guardarDib(); finDib(N.dibujos.length - 1); return true;
    }
    if (t === 'poli') {   // POLILÍNEA: un clic por vértice; cierra con doble clic o clic cerca del primer punto
      const a = dibXYa(x, y, true);
      if (!colocando) { N.dib = { tipo: 'poli', pts: [a, { ...a }], ...estiloNuevo(t) }; colocando = true; dibujar(); return true; }
      const P0 = dibAxy(N.dib.pts[0]), Pc = dibAxy(a);
      if (N.dib.pts.length >= 3 && Math.hypot(Pc.x - P0.x, Pc.y - P0.y) < 10) { N.dib.pts[N.dib.pts.length - 1] = { ...N.dib.pts[0] }; finPoli(true); return true; }   // clic en el inicio: cierra el bucle
      N.dib.pts[N.dib.pts.length - 1] = a; N.dib.pts.push({ ...a }); dibujar(); return true;
    }
    if (t === 'brush') { N.dib = { tipo: 'brush', pts: [dibXYa(x, y, false)], ...estiloNuevo(t) }; dibujando = true; return true; }
    if (dosPuntos(t)) { const a = dibXYa(x, y, true); N.dib = { tipo: t, pts: [a, { ...a }], ...estiloNuevo(t) }; dibujando = true; return true; }
    return false;
  };
  /* Termina la polilínea. cerrar=true (clic en el inicio): conserva el bucle. cerrar=false (doble clic):
     quita el punto flotante del cursor y los vértices repetidos que deja el doble clic. */
  const finPoli = (cerrar) => {
    if (!colocando || !N.dib || N.dib.tipo !== 'poli') return false;
    if (!cerrar) {
      if (N.dib.pts.length > 2) N.dib.pts.pop();   // flotante que sigue al cursor
      while (N.dib.pts.length > 2) { const a = dibAxy(N.dib.pts[N.dib.pts.length - 1]), b = dibAxy(N.dib.pts[N.dib.pts.length - 2]); if (Math.hypot(a.x - b.x, a.y - b.y) < 6) N.dib.pts.pop(); else break; }
    }
    const d = N.dib; N.dib = null; colocando = false;
    if (d.pts.length >= 2) { N.dibujos.push(d); guardarDib(); finDib(N.dibujos.length - 1); } else dibujar();
    return true;
  };
  const moverDib = (x, y) => { if (!dibujando || !N.dib) return; if (N.dib.tipo === 'brush') N.dib.pts.push(dibXYa(x, y, false)); else N.dib.pts[1] = dibXYa(x, y, true); dibujar(); };
  const soltarDib = () => {
    if (!dibujando || !N.dib) { dibujando = false; return; }
    const d = N.dib; N.dib = null; dibujando = false;
    if (d.tipo === 'brush' && d.pts.length < 2) { construirTopbar(); dibujar(); return; }
    if (d.tipo === 'canal') { const PA = dibAxy(d.pts[0]), PB = dibAxy(d.pts[1]); if (Math.hypot(PB.x - PA.x, PB.y - PA.y) < 6) { construirTopbar(); dibujar(); return; } d._t0 = performance.now(); }  // clic sin arrastrar: no crea canal; si no, arranca el trazo
    if (d.tipo === 'poslarga' || d.tipo === 'poscorta') {
      const largo = d.tipo === 'poslarga', pe = d.pts[0].p; let pT = d.pts[1].p;
      if (Math.abs((pT - pe) / pe) < 0.0015) {
        // Default acorde al RANGO VISIBLE (cada temporalidad tiene su propia escala): asi la
        // posicion queda de un tamano util, no se sale de pantalla por arriba ni por abajo y
        // se puede ajustar y llegar al SL/TP. En TODOS los servicios (antes solo Multichart);
        // en BTC 1min un 1% fijo del precio se salia de la pantalla (caja gigante).
        const g = N._geo;
        if (g && g.pMax > g.pMin) { const d0 = (g.pMax - g.pMin) * 0.25; pT = largo ? pe + d0 : pe - d0; }
        else pT = pe * (largo ? 1.01 : 0.99);  // proyección de ejemplo (sin rango visible)
      }
      d.pTarget = pT; d.pStop = pe - (pT - pe) * 0.5;
      const tf = _tfMs();
      let tW = d.pts[1].t; if (Math.abs(tW - d.pts[0].t) < tf * 6) tW = d.pts[0].t + tf * 34;  // ancho mínimo visible
      d.pts[1] = { t: tW, p: pe };
    }
    N.dibujos.push(d); guardarDib(); finDib(N.dibujos.length - 1);
  };

  /* Goma por ÁREA: arrastra un rectángulo y borra lo que quede dentro */
  const bboxDe = (d) => {
    const ps = d.pts.map((pt) => dibAxy(pt)); if (!ps.length) return null;
    let x0 = Infinity, y0 = Infinity, x1b = -Infinity, y1b = -Infinity;
    ps.forEach((P) => { x0 = Math.min(x0, P.x); y0 = Math.min(y0, P.y); x1b = Math.max(x1b, P.x); y1b = Math.max(y1b, P.y); });
    if (d.tipo === 'poslarga' || d.tipo === 'poscorta') {
      if (d.pTarget != null) { const yT = N._geo.Y(d.pTarget); y0 = Math.min(y0, yT); y1b = Math.max(y1b, yT); }
      if (d.pStop != null) { const yS = N._geo.Y(d.pStop); y0 = Math.min(y0, yS); y1b = Math.max(y1b, yS); }
    }
    if (d.tipo === 'rayo') { x0 = -1e5; x1b = 1e5; } if (d.tipo === 'vert') { y0 = -1e5; y1b = 1e5; } if (d.tipo === 'hray') x1b = 1e5; if (d.tipo === 'cruzl') { x0 = -1e5; x1b = 1e5; y0 = -1e5; y1b = 1e5; }
    return { x0, y0, x1: x1b, y1: y1b };
  };
  let goma = null;
  const moverGoma = (x, y) => { if (!goma) return; goma.x1 = x; goma.y1 = y; N.gomaBox = { x0: Math.min(goma.x0, x), y0: Math.min(goma.y0, y), x1: Math.max(goma.x0, x), y1: Math.max(goma.y0, y) }; dibujar(); };
  const soltarGoma = () => {
    if (!goma) return;
    const gb = { x0: Math.min(goma.x0, goma.x1), y0: Math.min(goma.y0, goma.y1), x1: Math.max(goma.x0, goma.x1), y1: Math.max(goma.y0, goma.y1) };
    const chico = Math.abs(gb.x1 - gb.x0) < 6 && Math.abs(gb.y1 - gb.y0) < 6;
    if (chico) { const k = dibujoEn(goma.x0, goma.y0); if (k >= 0) N.dibujos.splice(k, 1); }
    else N.dibujos = N.dibujos.filter((d) => { const bb = bboxDe(d); return !(bb && bb.x0 < gb.x1 && bb.x1 > gb.x0 && bb.y0 < gb.y1 && bb.y1 > gb.y0); });
    try { verificarRangoIA(); } catch (_) {}
    goma = null; N.gomaBox = null; guardarDib(); dibujar();
  };

  /* ¿el cursor está sobre una de las 3 líneas de una posición? */
  const posLineaEn = (d, x, y) => {
    const A = dibAxy(d.pts[0]), B = dibAxy(d.pts[1]);
    const xL = d._pos ? d._pos.x - 6 : Math.min(A.x, B.x) - 6, xR = d._pos ? d._pos.x + d._pos.w + 6 : Math.max(A.x, B.x) + 6;
    if (x < xL || x > xR) return null;
    const pe = d.pts[0].p, pT = d.pTarget != null ? d.pTarget : pe, pS = d.pStop != null ? d.pStop : pe;
    const cand = [['target', d._pos ? d._pos.yt : N._geo.Y(pT)], ['entry', d._pos ? d._pos.ye : A.y], ['stop', d._pos ? d._pos.ys : N._geo.Y(pS)]];
    for (const c of cand) if (Math.abs(y - c[1]) < 7) return c[0];
    return null;
  };
  /* ¿el cursor está DENTRO de una zona de la posición? 'target' = franja entre la entrada y el TP (verde),
     'stop' = franja entre la entrada y el SL (roja). Es lo que pide el usuario en TODAS las secciones: manito al
     entrar en la zona y, al arrastrar, se estira o encoge ese lado (no hace falta cazar la linea). */
  const posZonaEn = (d, x, y) => {
    if (!d._pos) return null;   // con la tarjeta minimizada las zonas siguen existiendo: hay que poder agarrarlas
    const P = d._pos; if (x < P.x || x > P.x + P.w) return null;
    if (y > Math.min(P.ye, P.yt) && y < Math.max(P.ye, P.yt)) return 'target';
    if (y > Math.min(P.ye, P.ys) && y < Math.max(P.ye, P.ys)) return 'stop';
    return null;
  };
  /* ¿el cursor está sobre el borde izq/der de una posición (redimensionar a lo ancho)? */
  const posBordeEn = (d, x, y) => {
    if (!d._pos) return null;
    const { x: bx, w, yt, ye, ys } = d._pos;
    const yTop = Math.min(yt, ye, ys) - 4, yBot = Math.max(yt, ye, ys) + 4;
    if (y < yTop || y > yBot) return null;
    if (Math.abs(x - bx) < 6) return 'izq';
    if (Math.abs(x - (bx + w)) < 6) return 'der';
    return null;
  };
  /* ¿cerca de un extremo de una regla o rectángulo? (0 o 1, si no -1) */
  const extremoEn = (d, x, y) => {
    for (let i = 0; i < d.pts.length; i++) { const P = dibAxy(d.pts[i]); if (Math.hypot(x - P.x, y - P.y) < 9) return i; }
    return -1;
  };
  /* Fibonacci: ¿el cursor está sobre la línea horizontal de un extremo (nivel 1 o nivel 0),
     fuera del círculo? Devuelve el índice del punto para estirarlo SOLO en vertical (ns-resize). */
  const fibLineaEn = (d, x, y) => {
    if (d.tipo !== 'fib' || !d.pts[0] || !d.pts[1] || !Number.isFinite(d._fy0) || !Number.isFinite(d._fy1)) return -1;
    if (x < Math.min(d._fx0, d._fx1) - 2 || x > Math.max(d._fx0, d._fx1) + 2) return -1;
    const A = dibAxy(d.pts[0]), B = dibAxy(d.pts[1]);
    const anclaArriba = A.y <= B.y ? 0 : 1, anclaAbajo = anclaArriba === 0 ? 1 : 0;
    // línea SUPERIOR absoluta (p.ej. SL2 / 1.243) -> estira el ancla de arriba; línea INFERIOR -> la de abajo
    if (Math.abs(y - d._fy0) < 9) { const P = dibAxy(d.pts[anclaArriba]); if (Math.hypot(x - P.x, y - P.y) > 9) return anclaArriba; }   // [FIX] banda 9 (>= pad de caja 8): ns-resize llega al borde, sin tira de manito que hacía parpadear el cursor
    if (Math.abs(y - d._fy1) < 9) { const P = dibAxy(d.pts[anclaAbajo]); if (Math.hypot(x - P.x, y - P.y) > 9) return anclaAbajo; }
    return -1;
  };
  /* ¿el cursor está sobre el borde (banda sup/inf) de un canal? Permite estirar
     el ancho agarrando la propia línea, no solo el tirador del centro. Se dejan
     libres 12px en cada extremo para poder mover los puntos del canal. */
  const canalBordeEn = (d, x, y) => {
    if (d.tipo !== 'canal' || !d._band) return false;
    const b = d._band, minX = Math.min(b.ax, b.bx) + 12, maxX = Math.max(b.ax, b.bx) - 12;
    if (x < minX || x > maxX) return false;
    return distSeg(x, y, b.ax, b.ay - b.px, b.bx, b.by - b.px) < 7 || distSeg(x, y, b.ax, b.ay + b.px, b.bx, b.by + b.px) < 7;
  };
  /* Indice del canal cuyo tirador de ancho o borde esta bajo el cursor, SIN pasar
     por dibujoEn (que solo reconoce el canal a <16px de su linea central, y por
     eso al ensanchar el canal el tirador/borde quedaban fuera de alcance y el
     ancho se "bloqueaba"). Limitado al tirador (10px) y a las lineas de borde
     (7px), no a toda la banda, para no sacar ns-resize en medio del grafico. */
  const canalAnchoEn = (x, y) => {
    for (let k = N.dibujos.length - 1; k >= 0; k--) {
      const d = N.dibujos[k];
      if (d.tipo === 'canal' && ((d._wHandle && Math.hypot(x - d._wHandle.x, y - d._wHandle.y) < 10) || canalBordeEn(d, x, y))) return k;
    }
    return -1;
  };
  const dentro = (x, y, r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
  /* ¿el cursor está sobre un elemento interactivo del indicador Marea
     (la cápsula/panel para recoger, o una tachuela de disparo)? */
  const sobreMareaEn = (x, y) => (N.marea && N.verMarea) && (dentro(x, y, N._mareaBtn) || (N._proxBtns && N._proxBtns.some((r) => dentro(x, y, r))));
  /* ¿el cursor está sobre un botón de una posición (minimizar, reabrir, mover la tarjeta)? */
  const sobreBotonPos = (x, y) => (N.dibujos || []).some((d) => (d.tipo === 'poslarga' || d.tipo === 'poscorta') && (dentro(x, y, d._hideBtn) || dentro(x, y, d._miniBtn) || dentro(x, y, d._arrL) || dentro(x, y, d._arrR)));
  const ORDEN_POS = ['der', 'abajo', 'izq', 'arriba'];
  const girarPos = (pos, dir) => { const i = Math.max(0, ORDEN_POS.indexOf(pos || 'der')); return ORDEN_POS[(i + dir + ORDEN_POS.length) % ORDEN_POS.length]; };

  /* Arrastrar un dibujo, una línea/borde de posición, o un extremo de regla/rect */
  let arrDib = -1, arrXY = null, arrLin = null, arrBorde = null, arrPunto = null, arrAncho = null, arrOrig = null, arrMoved = false;
  const iniciarArrastre = (x, y) => {
    // 1) Botones de las tarjetas de posición (hide / flechas / mini para volver a mostrar)
    for (let k = N.dibujos.length - 1; k >= 0; k--) {
      const d = N.dibujos[k]; if (d.tipo !== 'poslarga' && d.tipo !== 'poscorta') continue;
      if (d.oculto && dentro(x, y, d._miniBtn)) { d.oculto = false; guardarDib(); N.sel = k; construirTopbar(); dibujar(); return true; }
      if (!d.oculto && dentro(x, y, d._hideBtn)) { d.oculto = true; guardarDib(); N.sel = k; construirTopbar(); dibujar(); return true; }
      if (!d.oculto && dentro(x, y, d._arrL)) { d.cardPos = girarPos(d.cardPos, -1); guardarDib(); dibujar(); return true; }
      if (!d.oculto && dentro(x, y, d._arrR)) { d.cardPos = girarPos(d.cardPos, 1); guardarDib(); dibujar(); return true; }
    }
    { const ck = canalAnchoEn(x, y); if (ck >= 0) { N.sel = ck; construirTopbar(); arrAncho = { idx: ck }; cv.style.cursor = 'ns-resize'; dibujar(); return true; } }   // ancho del canal: funciona por ancho que sea, sin depender de dibujoEn
    const k = dibujoEn(x, y);
    N.sel = k; construirTopbar();
    if (k >= 0) {
      const d = N.dibujos[k];
      if (d.tipo === 'poslarga' || d.tipo === 'poscorta') {
        const bo = posBordeEn(d, x, y); if (bo) { arrBorde = { idx: k, lado: bo }; cv.style.cursor = 'ew-resize'; dibujar(); return true; }
        const cual = posLineaEn(d, x, y);
        if (cual === 'target' || cual === 'stop') { arrLin = { idx: k, cual }; cv.style.cursor = 'ns-resize'; dibujar(); return true; }   // lineas TP/SL: suben/bajan ese objetivo (puntos de redimension)
        if (cual === 'entry') { arrLin = { idx: k, cual: 'entry' }; cv.style.cursor = 'ns-resize'; dibujar(); return true; }   // linea de ENTRADA (blanca): sube/baja SOLO la entrada; los bordes izq/der (posBordeEn) la extienden
        if (posZonaEn(d, x, y)) { arrDib = k; arrXY = { x, y }; cv.style.cursor = 'grabbing'; dibujar(); return true; }   // banda verde (entry->TP) o roja (entry->SL): arrastra la posicion ENTERA a donde sea
      }
      if (d.tipo === 'canal' && ((d._wHandle && Math.hypot(x - d._wHandle.x, y - d._wHandle.y) < 10) || canalBordeEn(d, x, y))) { arrAncho = { idx: k }; cv.style.cursor = 'ns-resize'; dibujar(); return true; }   // ancho: tirador del centro O arrastrar el borde
      if (d.tipo === 'fib') {   // esquinas = redimensiona (x+y); línea sup/inf absoluta = estira SOLO vertical
        const ei = extremoEn(d, x, y); if (ei >= 0) { arrPunto = { idx: k, i: ei }; cv.style.cursor = 'nwse-resize'; dibujar(); return true; }
        const li = fibLineaEn(d, x, y); if (li >= 0) { arrPunto = { idx: k, i: li, soloY: true }; cv.style.cursor = 'ns-resize'; dibujar(); return true; }
      }
      if (['regla', 'rect', 'canal', 'linea', 'flecha', 'info', 'ext', 'angulo', 'regresion', 'plano', 'horq', 'schiff', 'mschiff', 'circulo', 'elipse', 'triangulo', 'curva', 'dcurva', 'arco', 'rrect', 'poli', 'rangoia'].includes(d.tipo)) {
        const ei = extremoEn(d, x, y); if (ei >= 0) { arrPunto = { idx: k, i: ei }; cv.style.cursor = 'nwse-resize'; dibujar(); return true; }
      }
      arrDib = k; arrXY = { x, y }; arrOrig = { x, y }; arrMoved = false; cv.style.cursor = 'grabbing'; dibujar(); return true;
    }
    dibujar(); return false;
  };
  const moverArrastre = (x, y) => {
    if (arrLin) {
      const d = N.dibujos[arrLin.idx]; if (!d) return;
      const p = dibXYa(x, y, false).p;
      const pv = (arrLin.p0 != null) ? arrLin.lv0 + (p - arrLin.p0) : p;   // desde la zona: desplazamiento relativo; desde la linea: directo
      if (arrLin.cual === 'entry') { d.pts[0].p = p; d.pts[1].p = p; }
      else if (arrLin.cual === 'target') d.pTarget = pv; else d.pStop = pv;
      dibujar(); return;
    }
    if (arrBorde) {
      const d = N.dibujos[arrBorde.idx]; if (!d) return;
      const t = dibXYa(x, y, false).t;
      // mueve el punto del lado agarrado (el de menor/mayor x)
      const ix = dibAxy(d.pts[0]).x <= dibAxy(d.pts[1]).x ? 0 : 1;   // 0 = izquierda
      const idx = arrBorde.lado === 'izq' ? ix : 1 - ix;
      d.pts[idx] = { t, p: d.pts[idx].p };
      dibujar(); return;
    }
    if (arrPunto) {
      const d = N.dibujos[arrPunto.idx]; if (!d) return;
      if (arrPunto.soloY) { const pt = d.pts[arrPunto.i]; d.pts[arrPunto.i] = { t: pt.t, p: dibXYa(x, y, false).p }; }   // estirado vertical: conserva el tiempo, solo cambia el precio
      else d.pts[arrPunto.i] = dibXYa(x, y, true);
      dibujar(); return;
    }
    if (arrAncho) {   // estira/encoge el ancho del canal (banda), en vertical
      const d = N.dibujos[arrAncho.idx]; if (!d || !d.pts[0] || !d.pts[1]) return;
      const cp = (d.pts[0].p + d.pts[1].p) / 2, pp = dibXYa(x, y, false).p;
      d.ancho = Math.max(1e-9, Math.abs(pp - cp));
      dibujar(); return;
    }
    if (arrDib < 0 || !arrXY || !N.dibujos[arrDib]) return;
    if (arrOrig && Math.hypot(x - arrOrig.x, y - arrOrig.y) > 4) arrMoved = true;   // hubo arrastre real (no un clic)
    const a = dibXYa(arrXY.x, arrXY.y, false), b = dibXYa(x, y, false);
    const dt = b.t - a.t, dp = b.p - a.p;
    const d = N.dibujos[arrDib];
    d.pts = d.pts.map((pt) => ({ t: pt.t + dt, p: pt.p + dp }));
    if (d.pTarget != null) d.pTarget += dp; if (d.pStop != null) d.pStop += dp;
    arrXY = { x, y }; dibujar();
  };
  const soltarArrastre = () => {
    // Clic (sin arrastrar) sobre la zona de un AI Range: reabre el robot (antes solo se podía desde el borde).
    const dd = (arrDib >= 0) ? N.dibujos[arrDib] : null, reabrir = (!arrMoved && dd && dd.tipo === 'rangoia');
    if (arrDib >= 0 || arrLin || arrBorde || arrPunto || arrAncho) guardarDib();
    arrDib = -1; arrXY = null; arrOrig = null; arrMoved = false; arrLin = null; arrBorde = null; arrPunto = null; arrAncho = null;
    if (reabrir) { try { const rc = cv.getBoundingClientRect(), ax = dibAxy(dd.pts[0]).x, bx = dibAxy(dd.pts[1]).x; abrirRangoIA(dd, dibujar, { rightX: Math.max(ax, bx) + rc.left, leftX: Math.min(ax, bx) + rc.left, top: rc.top + 56, host: grafEl }); } catch (_) { try { abrirRangoIA(dd, dibujar, { host: grafEl }); } catch (_) {} } }
  };
  marcarBoton(); construirTopbar();

  /* Iluminación que respira: redibuja despacio SOLO mientras haya un fib/Gann visible y la
     pestaña activa, para que el halo suave suba y baje sin gastar CPU cuando no hace falta. */
  let _pulsoRAF = null, _pulsoT = 0;
  const hayFib = () => (N.dibujos || []).some((d) => d.tipo === 'fib');
  const pulso = (t) => {
    if (document.hidden || !document.body.contains(cv) || !hayFib()) { _pulsoRAF = null; return; }
    if (t - _pulsoT > 60) { _pulsoT = t; if (!dibujando && arrDib < 0 && !arrPunto && !arrLin && !arrBorde && !arrAncho) dibujar(); }   // ~16 fps (respirado lento), nunca pisa un arrastre
    _pulsoRAF = requestAnimationFrame(pulso);
  };
  const arrancarPulso = () => { if (!_pulsoRAF && hayFib()) _pulsoRAF = requestAnimationFrame(pulso); };
  N._arrancarPulsoFib = arrancarPulso;   // lo llama finDib al crear un fib
  arrancarPulso();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) arrancarPulso(); });

  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = cv.getBoundingClientRect();
    if (enEscala(e.clientX - r.left)) zoomY(e.deltaY > 0 ? 1.12 : 0.9);
    else zoomX(e.deltaY > 0 ? 1.15 : 0.87);
  }, { passive: false });

  /* La cruz sigue al cursor (o dibuja/arrastra según el modo) */
  cv.addEventListener('mousemove', (e) => {
    const p = loc(e);
    N.cruz = { x: Math.round(p.x), y: Math.round(p.y) };   // SIEMPRE, también al arrastrar/panear: así el cursor (dot/presentación) nunca se congela
    if (N._arrancarPulsoFib) N._arrancarPulsoFib();   // si hay un fib/Gann (aunque venga guardado), asegura la iluminación
    if (dibujando) { moverDib(p.x, p.y); return; }
    if (colocando && N.dib) { N.dib.pts[N.dib.pts.length - 1] = dibXYa(p.x, p.y, true); N.cruz = { x: Math.round(p.x), y: Math.round(p.y) }; dibujar(); return; }
    if (goma) { moverGoma(p.x, p.y); return; }
    if (arrDib >= 0 || arrLin || arrBorde || arrPunto || arrAncho) { moverArrastre(p.x, p.y); return; }
    if (arr) return;
    if (p.x < 20) abrirBarra(); else if (p.x > 90) cerrarBarra();
    N.cruz = { x: Math.round(p.x), y: Math.round(p.y) };
    // manito sobre el toggle del panel Marea o sobre una tachuela de disparo (interactivos)
    if (sobreMareaEn(p.x, p.y)) { cv.style.cursor = 'pointer'; dibujar(); return; }
    // manito sobre el boton COPIAR precio de una posicion (TP/EN/SL): asi se ve que es pulsable
    if (N._copyHits && N._copyHits.some((h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h)) { cv.style.cursor = 'pointer'; dibujar(); return; }
    // cursor: manito sobre un dibujo, editar sobre las líneas de una posición
    if (N.herr === 'cursor' && !enEscala(p.x) && !enEjeX(p.x, p.y)) {
      let cur = N.cursorTipo === 'flecha' ? 'default' : (N.cursorTipo === 'magia' ? WAND_CURSOR : (N.cursorTipo === 'cruz' || !N.cursorTipo ? 'crosshair' : 'none'));
      const ck = canalAnchoEn(p.x, p.y);
      const k = ck >= 0 ? -1 : dibujoEn(p.x, p.y);
      if (ck >= 0) cur = 'ns-resize';
      else if (k >= 0) {
        const d = N.dibujos[k]; cur = 'grab';
        if (d.tipo === 'poslarga' || d.tipo === 'poscorta') { const ln = posLineaEn(d, p.x, p.y); if (posBordeEn(d, p.x, p.y)) cur = 'ew-resize'; else if (ln === 'target' || ln === 'stop' || ln === 'entry') cur = 'ns-resize'; else cur = 'grab'; }   // entrada y TP/SL: sube/baja; banda verde/roja: manito para arrastrar toda la posicion
        else if (d.tipo === 'canal' && ((d._wHandle && Math.hypot(p.x - d._wHandle.x, p.y - d._wHandle.y) < 10) || canalBordeEn(d, p.x, p.y))) cur = 'ns-resize';
        else if (d.tipo === 'fib') { if (extremoEn(d, p.x, p.y) >= 0) cur = 'nwse-resize'; else if (fibLineaEn(d, p.x, p.y) >= 0) cur = 'ns-resize'; }
        else if (['regla', 'rect', 'canal', 'linea', 'flecha', 'info', 'ext', 'angulo', 'regresion', 'plano', 'horq', 'schiff', 'mschiff', 'circulo', 'elipse', 'triangulo', 'curva', 'dcurva', 'arco', 'rrect', 'poli', 'rangoia'].includes(d.tipo) && extremoEn(d, p.x, p.y) >= 0) cur = 'nwse-resize';
      }
      cv.style.cursor = cur;
    } else if (enEscala(p.x)) { cv.style.cursor = 'ns-resize'; }   // sobre la escala: cursor visible, nunca oculto
    else if (enEjeX(p.x, p.y)) { cv.style.cursor = 'ew-resize'; }  // sobre el eje de fechas: ↔
    dibujar();
  });
  cv.addEventListener('mouseleave', () => { N.cruz = null; cv.style.cursor = 'default'; dibujar(); });
  /* orden.js (menú clic-derecho) tiene su propio mousemove sobre el canvas que
     repone 'crosshair' cuando el cursor está en 'pointer' y no está sobre uno de
     sus marcadores. Como se registra después, pisa la manito de Marea. Este
     handler a nivel window corre DESPUÉS (fase de burbujeo) y la restablece. */
  window.addEventListener('mousemove', (e) => {
    const cvv = cv; if (!cvv || !cvv.isConnected) return;   // el canvas de ESTA sección (antes fijo a nv-cv → la manita solo salía en Smart Pools)
    const p = loc(e);
    if (sobreMareaEn(p.x, p.y) || sobreBotonPos(p.x, p.y) || (N.verEstructura && N._faroBtn && dentro(p.x, p.y, N._faroBtn)) || (N._copyHits && N._copyHits.some((h) => p.x >= h.x && p.x <= h.x + h.w && p.y >= h.y && p.y <= h.y + h.h))) cvv.style.cursor = 'pointer';
  });

  cv.addEventListener('dblclick', () => {
    if (finPoli()) return;   // doble clic cierra la polilínea en curso (no resetea el zoom)
    N.vista.ancho = window.innerWidth < 760 ? 80 : 130;
    N.vista.desde = 0;
    N.vista.zoomY = 1;
    N.vista.offsetY = 0;
    refrescar();
  });

  /* Arrastre: en el gráfico mueve el tiempo, en la escala estira */
  /* [CORREGIDO] Antes solo se movía en el tiempo. Ahora el arrastre
     mueve en AMBOS ejes, como en TradingView: agarras el gráfico y lo
     llevas donde quieras. */
  let ax = 0, ay = 0, arr = false, modo = 'x';
  cv.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;   // el clic derecho es para el menú de operar (orden.js)
    const r = cv.getBoundingClientRect();
    const lx = e.clientX - r.left, ly = e.clientY - r.top;
    // Boton de COPIAR precio de una posicion (TP/EN/SL): tiene prioridad y NO inicia un dibujo.
    if (N._copyHits && N._copyHits.length) { const hc = N._copyHits.find((h) => lx >= h.x && lx <= h.x + h.w && ly >= h.y && ly <= h.y + h.h); if (hc) { e.preventDefault(); e.stopPropagation(); copiarPrecio(hc.p, e.clientX, e.clientY); return; } }
    // Colapsar / desplegar el panel de Marea (cápsula)
    // Colapsar / desplegar el panel de Marea (cápsula o tachuela)
    if (N.marea && N.verMarea) {
      const enTog = N._mareaBtn && lx >= N._mareaBtn.x && lx <= N._mareaBtn.x + N._mareaBtn.w && ly >= N._mareaBtn.y && ly <= N._mareaBtn.y + N._mareaBtn.h;
      const enProx = N._proxBtns && N._proxBtns.some((r) => lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h);
      if (enTog || enProx) { N.mareaMin = !N.mareaMin; e.preventDefault(); dibujar(); return; }
    }
    // Clic en la tarjeta de la posición de Faro → la materializa como posición editable
    // Botón del recuadro de Faro: expandir / minimizar la relación riesgo-beneficio
    if (N.verEstructura && N._faroBtn && dentro(lx, ly, N._faroBtn)) {
      N._faroExp = !N._faroExp; e.preventDefault(); dibujar(); return;
    }
    // Herramienta de dibujo activa → dibuja
    if (N.herr !== 'cursor' && N.herr !== 'borrar' && !enEscala(lx)) { if (iniciarDib(lx, ly)) { e.preventDefault(); return; } }
    // Borrador → arrastra un área y borra lo que quede dentro
    if (N.herr === 'borrar' && !enEscala(lx)) { goma = { x0: lx, y0: ly, x1: lx, y1: ly }; N.gomaBox = { x0: lx, y0: ly, x1: lx, y1: ly }; e.preventDefault(); return; }
    // Cursor → si tocas un dibujo, lo seleccionas y arrastras; si no, deseleccionas y haces pan
    if (N.herr === 'cursor' && !enEscala(lx)) { if (iniciarArrastre(lx, ly)) { e.preventDefault(); return; } }
    modo = enEscala(lx) ? 'y' : (enEjeX(lx, ly) ? 'ejex' : 'libre');
    arr = true; ax = e.clientX; ay = e.clientY;
    cv.style.cursor = modo === 'y' ? 'ns-resize' : (modo === 'ejex' ? 'ew-resize' : 'grabbing');
  });
  window.addEventListener('mousemove', (e) => {
    if (dibujando) { const p = loc(e); moverDib(p.x, p.y); return; }
    if (goma) { const p = loc(e); moverGoma(p.x, p.y); return; }
    if (arrDib >= 0 || arrLin || arrBorde || arrPunto || arrAncho) { const p = loc(e); moverArrastre(p.x, p.y); return; }
    if (!arr) return;
    // Reaplica el cursor del arrastre en cada movimiento: orden.js repone 'crosshair' con su
    // propio mousemove, asi que al arrastrar el eje de precios la flecha vertical se perdia y
    // volvia la cruceta.
    cv.style.cursor = modo === 'y' ? 'ns-resize' : (modo === 'ejex' ? 'ew-resize' : 'grabbing');
    if (modo === 'y') {
      // Sobre la escala: estirar o comprimir
      const dy = e.clientY - ay;
      if (Math.abs(dy) > 2) { zoomY(1 + dy * 0.004); ay = e.clientY; }
      return;
    }
    if (modo === 'ejex') {   // eje de FECHAS → estira/contrae el tiempo (↔, como TradingView)
      const dxx = e.clientX - ax;
      if (Math.abs(dxx) > 2) { zoomX(1 + dxx * 0.006); ax = e.clientX; }
      return;
    }
    let cambio = false;
    // Horizontal: recorrer el tiempo
    const paso = (cv.clientWidth - 64) / N.vista.ancho;
    const d = Math.round((e.clientX - ax) / Math.max(1, paso));
    if (d !== 0) {
      const tope = Math.max(0, N.velas.length - N.vista.ancho) + Math.floor(N.vista.ancho * 0.6);
      const suelo = -Math.floor(N.vista.ancho * 0.6);   // respiro a ambos lados
      N.vista.desde = Math.max(suelo, Math.min(tope, N.vista.desde + d));
      ax = e.clientX; cambio = true;
    }
    // Vertical: desplazar el rango de precios
    const dy = e.clientY - ay;
    if (Math.abs(dy) > 1) {
      N.vista.offsetY = (N.vista.offsetY || 0) + dy;
      ay = e.clientY; cambio = true;
    }
    if (cambio) refrescar();
  });
  window.addEventListener('mouseup', (e) => { if (dibujando) { soltarDib(); return; } if (goma) { soltarGoma(); return; } if (arrDib >= 0 || arrLin || arrBorde || arrPunto || arrAncho) { soltarArrastre(); cv.style.cursor = 'grab'; return; } arr = false; const r = cv.getBoundingClientRect(), lx = e.clientX - r.left, ly = e.clientY - r.top; cv.style.cursor = (lx >= 0 && ly >= 0 && lx <= r.width && ly <= r.height) ? (enEscala(lx) ? 'ns-resize' : (enEjeX(lx, ly) ? 'ew-resize' : 'crosshair')) : 'crosshair'; });

  /* Táctil: un dedo mueve, dos hacen zoom en ambos ejes */
  let d0 = 0, dy0 = 0, tx = 0;
  cv.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      const p = loc(e, e.touches[0]);
      if (N.herr !== 'cursor' && N.herr !== 'borrar' && !enEscala(p.x)) { if (iniciarDib(p.x, p.y)) { arr = false; return; } }
      if (N.herr === 'borrar' && !enEscala(p.x)) { const k = dibujoEn(p.x, p.y); if (k >= 0) { N.dibujos.splice(k, 1); try { verificarRangoIA(); } catch (_) {} guardarDib(); dibujar(); } arr = false; return; }
      if (N.herr === 'cursor' && !enEscala(p.x)) { if (iniciarArrastre(p.x, p.y)) { arr = false; return; } }
      tx = e.touches[0].clientX; arr = true; modo = 'x';
    } else if (e.touches.length === 2) {
      arr = false; dibujando = false; N.dib = null; soltarArrastre();
      d0 = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      dy0 = Math.abs(e.touches[0].clientY - e.touches[1].clientY);
    }
  }, { passive: true });
  cv.addEventListener('touchmove', (e) => {
    if (dibujando && e.touches.length === 1) { e.preventDefault(); const p = loc(e, e.touches[0]); moverDib(p.x, p.y); return; }
    if ((arrDib >= 0 || arrLin || arrBorde || arrPunto || arrAncho) && e.touches.length === 1) { e.preventDefault(); const p = loc(e, e.touches[0]); moverArrastre(p.x, p.y); return; }
    if (e.touches.length === 1 && arr) {
      e.preventDefault();
      const paso = (cv.clientWidth - 64) / N.vista.ancho;
      const d = Math.round((e.touches[0].clientX - tx) / Math.max(1, paso));
      if (d !== 0) {
        const tope = Math.max(0, N.velas.length - N.vista.ancho) + Math.floor(N.vista.ancho * 0.6);
        const suelo = -Math.floor(N.vista.ancho * 0.6);
        N.vista.desde = Math.max(suelo, Math.min(tope, N.vista.desde + d));
        tx = e.touches[0].clientX; refrescar();
      }
    } else if (e.touches.length === 2 && d0 > 0) {
      e.preventDefault();
      const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
      const dy = Math.abs(e.touches[0].clientY - e.touches[1].clientY);
      // Si el pellizco es más vertical que horizontal, estira la escala
      if (dy > dy0 * 1.3 || dy0 > dy * 1.3) { zoomY(dy0 / Math.max(1, dy)); dy0 = dy; }
      else if (Math.abs(d - d0) > 8) { zoomX(d0 / d); }
      d0 = d;
    }
  }, { passive: false });
  cv.addEventListener('touchend', () => { if (dibujando) { soltarDib(); } if (arrDib >= 0 || arrLin || arrBorde || arrPunto || arrAncho) { soltarArrastre(); } arr = false; d0 = 0; });
  cv.style.cursor = 'crosshair';
}
