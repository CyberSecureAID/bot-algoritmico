/* ============================================================================
   CAPA DE INDICADORES COMPARTIDA  (modules/indicadores/capa.js)
   El MISMO motor de Multichart (50 indicadores, popup con glow, overlays +
   osciladores en panel nativo) montable sobre cualquier grafico de
   lightweight-charts. Las funciones del MOTOR estan copiadas TAL CUAL de
   Multichart (misma logica, mismo render), y reutiliza libreria.js (calculo),
   ui.js (barra de ajustes) y el CSS de estilos.js, para que el popup y el glow
   se vean identicos. NO toca Multichart (sigue con su propia copia).
   Montaje: montarCapaInd({ chart, serie, body, el, getVelas }).
   ============================================================================ */
import { INDICADORES, calcular, nombreInd as nomInd, cfgInicial, buscarInd, transformar } from '../indicadores/libreria.js?v=8';
import { abrirBarraInd } from '../indicadores/ui.js?v=8';
import { estilos as estilosMC } from '../multichart/estilos.js?v=23';
import { dibujarVolumen } from '../catalyst/volumen.js?v=1';   // VOLUMEN interactivo (hover/zoom) de Catalyst, para el indicador 'vol' en secciones lightweight-charts

/* Rastrea el cursor sobre el gráfico (para el hover del volumen interactivo). Listener pasivo: no interfiere. */
function rastrearCursorCapa(pane) {
  const b = pane && pane.body; if (!b || pane._curTrack) return; pane._curTrack = true;
  b.addEventListener('mousemove', (e) => { try { const r = b.getBoundingClientRect(); pane._cursor = { x: e.clientX - r.left, y: e.clientY - r.top }; } catch (_) {} });
  b.addEventListener('mouseleave', () => { pane._cursor = null; });
}
/* Volumen interactivo para el camino CANVAS (secciones con su propio render, vía geo). Mismo efecto que Catalyst:
   barras abajo, zoom de la barra bajo el cursor y vecinas (efecto piano), con el desglose compra/venta en cripto. */
function dibujarVolumenGeo(g, geo, velas, cursor) {
  if (!geo || !velas || !velas.length || typeof geo.XL !== 'function') return;
  const x1 = geo.x1 || 0, base = (geo.y1 || 0) - 1; if (base < 20) return;
  const vis = []; let maxV = 0;
  for (let i = 0; i < velas.length; i++) { const x = geo.XL(i); if (x == null || x < -40 || x > x1 + 40) continue; vis.push({ i, x }); const vv = velas[i].volume || 0; if (vv > maxV) maxV = vv; }
  if (vis.length < 2 || maxV <= 0) return;
  const bw = Math.max(2, Math.min(26, Math.abs(vis[vis.length - 1].x - vis[vis.length - 2].x) * 0.66));
  const zona = Math.min(base * 0.17, 120), cU = '46,232,106', cD = '255,91,110';
  let hoverI = -1, hoverX = null;
  if (cursor && cursor.y > base - zona - 16 && cursor.y < base + 6) { let best = 1e9; for (const o of vis) { const d = Math.abs(o.x - cursor.x); if (d < best) { best = d; hoverI = o.i; hoverX = o.x; } } if (best > bw * 2.4) { hoverI = -1; hoverX = null; } }
  g.save();
  for (const o of vis) {
    const s = velas[o.i], x = o.x, up = s.close >= s.open, h0 = Math.max(1, (s.volume / maxV) * zona);
    let zoom = 1; if (hoverI >= 0) { const d = Math.abs(o.i - hoverI); zoom = 1 + Math.max(0, 1 - d / 4) * 0.95; }
    const w = bw * zoom; let h = h0 * zoom; if (hoverI >= 0 && Math.abs(o.i - hoverI) <= 1) h = Math.max(h, zona * 0.42);
    const lit = (o.i === hoverI) ? 0.45 : (hoverI >= 0 && Math.abs(o.i - hoverI) <= 3 ? 0.18 * (1 - Math.abs(o.i - hoverI) / 4) : 0);
    if (s.buy != null) { const bf = Math.max(0, Math.min(1, s.buy / (s.volume || 1))), hB = h * bf, hS = h - hB; g.fillStyle = `rgba(${cD},${(0.26 + lit).toFixed(3)})`; g.fillRect(x - w / 2, base - hS, w, hS); g.fillStyle = `rgba(${cU},${(0.3 + lit).toFixed(3)})`; g.fillRect(x - w / 2, base - h, w, hB); }
    else { const c0 = up ? cU : cD; g.fillStyle = `rgba(${c0},${(0.28 + lit).toFixed(3)})`; g.fillRect(x - w / 2, base - h, w, h); }
  }
  g.restore();
  if (hoverI >= 0 && hoverX != null) {
    const s = velas[hoverI], up = s.close >= s.open, fmtV = (n) => { n = +n || 0; const a = Math.abs(n); return a >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : a >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : a >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : n.toFixed(0); };
    const txt = 'Vol ' + fmtV(s.volume); g.save(); g.font = '600 10.5px "IBM Plex Mono",monospace'; const tw = g.measureText(txt).width + 16;
    let bx = hoverX + bw + 8; if (bx + tw > x1 - 4) bx = hoverX - bw - 8 - tw; bx = Math.max(4, bx); const by = Math.max(4, base - zona - 24);
    g.fillStyle = 'rgba(12,17,24,.97)'; g.strokeStyle = `rgba(${up ? cU : cD},.5)`; g.lineWidth = 1; g.beginPath(); (g.roundRect ? g.roundRect(bx, by, tw, 18, 6) : g.rect(bx, by, tw, 18)); g.fill(); g.stroke();
    g.fillStyle = '#eaecef'; g.textBaseline = 'middle'; g.fillText(txt, bx + 8, by + 9); g.restore();
  }
}
/* Volume Profile de ÁREA: histograma HORIZONTAL del volumen por nivel de precio (distribuido por el rango de
   cada vela), verde (velas alcistas) / rojo (bajistas), con la línea del POC (nivel de mayor volumen). Dibuja
   a la IZQUIERDA. Yp(precio)->y lo da cada camino (LWC: serie.priceToCoordinate; canvas: geo.Yp). */
function dibujarVolProfile(g, velas, Yp, plotW) {
  if (!velas || velas.length < 5 || typeof Yp !== 'function') return;
  let lo = Infinity, hi = -Infinity;
  for (const c of velas) { if (c.low < lo) lo = c.low; if (c.high > hi) hi = c.high; }
  if (!(hi > lo)) return;
  const N = 48, binH = (hi - lo) / N, up = new Array(N).fill(0), dn = new Array(N).fill(0);
  for (const c of velas) {
    const vol = c.volume || 0; if (vol <= 0) continue;
    const i0 = Math.max(0, Math.floor((c.low - lo) / binH)), i1 = Math.min(N - 1, Math.floor((c.high - lo) / binH));
    const nb = Math.max(1, i1 - i0 + 1), per = vol / nb, isUp = c.close >= c.open;
    for (let i = i0; i <= i1; i++) { if (isUp) up[i] += per; else dn[i] += per; }
  }
  let maxV = 0, pocI = 0; for (let i = 0; i < N; i++) { const t = up[i] + dn[i]; if (t > maxV) { maxV = t; pocI = i; } }
  if (maxV <= 0) return;
  const maxW = Math.max(40, (plotW || 300) * 0.20), cU = '46,232,106', cD = '255,91,110';
  g.save();
  for (let i = 0; i < N; i++) {
    const t = up[i] + dn[i]; if (t <= 0) continue;
    const y0 = Yp(lo + (i + 1) * binH), y1 = Yp(lo + i * binH); if (y0 == null || y1 == null) continue;
    const y = Math.min(y0, y1), h = Math.max(1, Math.abs(y1 - y0) - 1), w = (t / maxV) * maxW, wU = (up[i] / t) * w, a = (i === pocI) ? 0.5 : 0.3;
    g.fillStyle = `rgba(${cU},${a})`; g.fillRect(0, y, wU, h);
    g.fillStyle = `rgba(${cD},${a})`; g.fillRect(wU, y, w - wU, h);
  }
  const yPoc = Yp(lo + (pocI + 0.5) * binH);
  if (yPoc != null) { g.strokeStyle = 'rgba(232,184,75,.7)'; g.lineWidth = 1; g.setLineDash([4, 3]); g.beginPath(); g.moveTo(0, yPoc); g.lineTo(maxW + 6, yPoc); g.stroke(); g.setLineDash([]); }
  g.restore();
}

let LC = (typeof window !== 'undefined' && window.LightweightCharts) || null;
const baseId = (k) => String(k).split('#')[0];
const instN = (k) => { const m = String(k).split('#')[1]; return m ? +m : 1; };
const osc0 = (pane) => (pane.oscKs && pane.oscKs[0]) || null;   // primer (o único) oscilador, para el camino de canvas
/* Notificación bonita de la capa (p. ej. "no hay espacio para otro panel"). Bilingüe según pane._lang(). */
function notiCapa(pane, msgEn, msgEs) {
  const host = pane && pane.body; if (!host) return;
  const es = !!(pane._lang && pane._lang() === 'es');
  if (!document.getElementById('capa-noti-css')) {
    const st = document.createElement('style'); st.id = 'capa-noti-css';
    st.textContent = '.capa-noti{position:absolute;left:50%;top:14px;transform:translateX(-50%) translateY(-8px);z-index:60;display:flex;align-items:center;gap:9px;max-width:min(92%,430px);padding:11px 14px;border-radius:12px;background:linear-gradient(180deg,rgba(20,24,30,.98),rgba(12,15,20,.98));border:1px solid rgba(232,184,75,.5);box-shadow:0 14px 40px rgba(0,0,0,.5),inset 0 1px 0 rgba(247,219,141,.14);color:#e7edf3;font:600 12.5px/1.45 "Plus Jakarta Sans",system-ui,sans-serif;opacity:0;transition:opacity .22s ease,transform .22s ease;pointer-events:none}.capa-noti.in{opacity:1;transform:translateX(-50%) translateY(0)}.capa-noti svg{width:18px;height:18px;flex:none;color:#E8B84B}';
    document.head.appendChild(st);
  }
  try { if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; } catch (_) {}
  const old = host.querySelector(':scope > .capa-noti'); if (old) old.remove();
  const n = document.createElement('div'); n.className = 'capa-noti';
  n.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v5M12 16h.01"/></svg><span>' + (es ? msgEs : msgEn) + '</span>';
  host.appendChild(n);
  requestAnimationFrame(() => n.classList.add('in'));
  setTimeout(() => { n.classList.remove('in'); setTimeout(() => { try { n.remove(); } catch (_) {} }, 260); }, 3400);
}
// [clave, etiqueta EN, etiqueta ES]. El popup sale en INGLÉS por defecto; solo en español si la sección está en 'es'.
const CATS_IND = [['all', 'All', 'Todos'], ['Trend', 'Moving averages / Trend', 'Medias / Tendencia'], ['Volume', 'Volume', 'Volumen'], ['Volatility', 'Volatility', 'Volatilidad'], ['Momentum', 'Oscillators', 'Osciladores']];
const IC = { x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>' };
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* menu/modal propios de la capa (no dependen de #mc-overlay de Multichart) */
let _menu = null;
/* Estilo de los botones "I" (indicadores) en los servicios: la "I" en negrita y,
   cuando hay algun indicador activo (.on), se marca en oro. Se inyecta una vez. */
let _btnCssPuesto = false;
function _estiloBtnInd() {
  if (_btnCssPuesto || (typeof document === 'undefined') || document.getElementById('capa-indbtn-css')) { _btnCssPuesto = true; return; }
  _btnCssPuesto = true;
  const st = document.createElement('style'); st.id = 'capa-indbtn-css';
  // Las variables --mc-* solo estaban en #mc-overlay (Multichart). El popup y la
  // leyenda de la capa se cuelgan del body / del grafico, fuera de #mc-overlay, asi
  // que sin esto salian SIN estilo en los otros 6 servicios. Se definen en :root.
  st.textContent = ':root{--mc-bg:#05070a;--mc-panel:#0b0f15;--mc-panel2:#0d1219;--mc-line:#1a212b;--mc-line2:#232c38;--mc-ink:#eaecef;--mc-ink2:#a9b2bd;--mc-ink3:#6b7580;--mc-gold:#E8B84B;--mc-gold-soft:#C9A84B;--mc-up:#2ee86a;--mc-up2:#34d98a;--mc-down:#ff5b6e;--mc-down2:#ff8591;--mc-disp:"Chakra Petch","Plus Jakarta Sans",system-ui,sans-serif;--mc-mono:"IBM Plex Mono",ui-monospace,monospace}'
    + '.td-indbtn,.it-indbtn,.ss-indbtn,.mu-indbtn,.rz-indbtn,.lq-indbtn,.ob-indbtn{font-family:ui-monospace,monospace;font-weight:800;font-size:14px;line-height:1}'
    + '.td-indbtn.on,.it-indbtn.on,.ss-indbtn.on,.mu-indbtn.on,.rz-indbtn.on,.lq-indbtn.on,.ob-indbtn.on{color:#C9A84B;border-color:rgba(201,168,75,.55)}'
    // El modal/popup de Multichart estan en z-index ~9400-9600, pero los overlays
    // de cada servicio de analisis van de 9740 a 10400, asi que la ventana de
    // indicadores se abria DETRAS del servicio (no se veia). Se sube por encima.
    + '.mc-modal{z-index:60000!important}.mc-pop{z-index:60010!important}.mc-legpop{z-index:60010!important}';
  (document.head || document.documentElement).appendChild(st);
}
function cerrarMenu() { if (_menu) { try { _menu.remove(); } catch (_) {} _menu = null; } }
// Abrir CUALQUIER otra ventana del top bar cierra el menú de indicadores (y viceversa): se superponían.
try { document.addEventListener('nv-cerrar-flotantes', () => { try { cerrarMenu(); } catch (_) {} }); } catch (_) {}
function modal(titulo, innerHTML) {
  const old = document.getElementById('mc-modal'); if (old) old.remove();
  const m = document.createElement('div'); m.className = 'mc-modal'; m.id = 'mc-modal';
  m.innerHTML = `<div class="bx"><div class="bxh"><b>${esc(titulo)}</b><button class="mc-icobtn x" id="mc-mx">${IC.x}</button></div>${innerHTML}</div>`;
  document.body.appendChild(m);
  const ce = () => m.remove(); m.querySelector('#mc-mx').onclick = ce; m.onclick = (e) => { if (e.target === m) ce(); };
  return m;
}

/* ============================ MOTOR (copia fiel de Multichart) ============================ */
function recalc(pane) {
  if (pane._canvas) return recalcCanvas(pane);
  const v = pane.velas;
  const ind = { ovl: [], nubes: [] };
  if (v.length) pane.ovl.forEach((key) => {
    const def = defDe(pane, key); if (!def || def.tipo !== 'ovl') return;
    const c = cfgDe(pane, key); const r = calcular(def, v, c);
    const op = (c.op != null ? c.op : 100) / 100;
    (r.lineas || []).forEach((ln, li) => { let data = transformar(ln.data, c); if (c.warp && c.warp[li]) data = aplicarWarp(data, c.warp[li]);
      ind.ovl.push({ id: key, li, col: ln.col || c.col, gr: ln.gr || c.gr, dash: ln.dash != null ? ln.dash : c.dash, ls: c.ls || (c.dash ? 'dashed' : 'solid'), a: (ln.a != null ? ln.a : 1) * op, glow: c.glow || 0, dyn: !!c.dyn, fill: c.fill || 0, tag: !!c.tag, data, shift: (ln.shift || 0) + (c.desp || 0), dots: !!ln.dots, dir: ln.dir || null, pins: c.pins, tam: c.tam }); });
    (r.nubes || []).forEach((nb) => ind.nubes.push(nb));
  });
  pane.ind = ind;
  // Osciladores: hasta _maxOsc, cada uno en su PANEL NATIVO (como TradingView), apilados, nunca superpuestos.
  reconciliarOsc(pane);
  sincronizarFT(pane);
  actualizarLeyenda(pane);
}

function sincronizarFT(pane) {
  // La Transformacion Libre es ahora una HERRAMIENTA global del panel (boton dorado),
  // no una opcion de cada indicador. Solo refleja el cursor de manita cuando esta activa.
  if (pane.body) pane.body.classList.toggle('ftmode', !!pane.ftTool);
}

function serieOsc(pane, arr, shift) { shift = shift || 0; const v = pane.velas, o = []; for (let i = 0; i < arr.length; i++) { if (arr[i] == null) continue; const j = i + shift; const t = v[j] && v[j].time; if (t == null) continue; o.push({ time: t, value: arr[i] }); } return o; }

/* Cada oscilador vive en su PROPIO panel nativo (slot.paneIdx: 1, 2...), apilado como en TradingView,
   nunca superpuesto. Hasta pane._maxOsc osciladores a la vez. */
function crearOscSlot(pane, slot, def, c, r) {
  const chart = pane.chart, S2 = {}, pi = slot.paneIdx;
  if (r.hist) S2.hist = chart.addSeries(LC.HistogramSeries, { priceLineVisible: false, lastValueVisible: r.serie == null, base: 0 }, pi);
  if (r.serie3 != null) S2.s3 = chart.addSeries(LC.LineSeries, { color: r.col3 || '#49b6ff', lineWidth: 2, priceLineVisible: false, lastValueVisible: false }, pi);
  if (r.serie2 != null) S2.s2 = chart.addSeries(LC.LineSeries, { color: r.col2 || '#ff8fbf', lineWidth: 2, priceLineVisible: false, lastValueVisible: false }, pi);
  if (r.serie != null) S2.main = chart.addSeries(LC.LineSeries, { color: c.col, lineWidth: c.gr || 2, priceLineVisible: false, lastValueVisible: true }, pi);
  const ref = S2.main || S2.hist;   // los indicadores de solo histograma (AO) cuelgan de la serie del histograma
  if (def.rango && ref) { try { ref.applyOptions({ autoscaleInfoProvider: () => ({ priceRange: { minValue: def.rango[0], maxValue: def.rango[1] } }) }); } catch (_) {} }
  slot.S2 = S2; slot.refs = [];
  if (ref) (def.ref || []).forEach((rv) => { try { slot.refs.push(ref.createPriceLine({ price: rv, color: 'rgba(255,255,255,.22)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true })); } catch (_) {} });
  // El alto NO se fija aquí: lo reparte equalizarPanes() al final de reconciliarOsc, en partes IGUALES.
}

function sincronizarOscSlot(pane, slot, def, c, r) {
  // La FORMA (cuantas series/histograma) o el panel pueden cambiar; si cambia, se remonta este slot.
  const forma = def.id + ':' + (r.serie != null ? '1' : '0') + (r.serie2 != null ? '2' : '0') + (r.serie3 != null ? '3' : '0') + (r.hist ? 'h' : '0') + '@' + slot.paneIdx;
  if (slot.mounted !== forma) { desmontarOscSlot(pane, slot); crearOscSlot(pane, slot, def, c, r); slot.mounted = forma; }
  const S2 = slot.S2; if (!S2) return;
  const op = (c.op != null ? c.op : 100) / 100, lsN = c.ls === 'dotted' ? 1 : c.ls === 'dashed' ? 2 : 0;
  if (S2.hist && r.hist) {
    const v = pane.velas, h = []; let prev = null;
    for (let i = 0; i < r.hist.length; i++) { const hv = r.hist[i]; if (hv == null) continue; const j = i + (c.desp || 0); const t = v[j] && v[j].time; if (t == null) continue; const col = (r.histCols && r.histCols[i]) ? r.histCols[i] : (r.histMom ? ((prev == null || hv >= prev) ? 'rgba(46,232,106,.62)' : 'rgba(255,91,110,.62)') : (hv >= 0 ? 'rgba(46,232,106,.55)' : 'rgba(255,91,110,.55)')); prev = hv; h.push({ time: t, value: hv, color: col }); }
    try { S2.hist.setData(h); } catch (_) {}
  }
  const wrp = (s, li) => { let d = transformar(s, c); if (c.warp && c.warp[li]) d = aplicarWarp(d, c.warp[li]); return d; };
  const dsp = c.desp || 0;
  if (S2.s3 && r.serie3) { try { S2.s3.applyOptions({ color: hexA(r.col3 || '#49b6ff', op), lineWidth: c.gr || 2, lineStyle: lsN }); S2.s3.setData(serieOsc(pane, wrp(r.serie3, 2), dsp)); } catch (_) {} }
  if (S2.s2 && r.serie2) { try { S2.s2.applyOptions({ color: hexA(r.col2 || '#ff8fbf', op), lineWidth: c.gr || 2, lineStyle: lsN }); S2.s2.setData(serieOsc(pane, wrp(r.serie2, 1), dsp)); } catch (_) {} }
  if (S2.main && r.serie) { try { S2.main.applyOptions({ color: hexA(c.col, op), lineWidth: c.gr || 2, lineStyle: lsN, priceLineVisible: !!c.tag }); S2.main.setData(serieOsc(pane, wrp(r.serie, 0), dsp)); } catch (_) {} }
  let last = null; const src = r.serie || r.hist; if (src) for (let i = src.length - 1; i >= 0; i--) { if (src[i] != null) { last = src[i]; break; } }
  slot.last = last;
}

function desmontarOscSlot(pane, slot) {
  if (slot.S2) { Object.keys(slot.S2).forEach((k) => { try { pane.chart.removeSeries(slot.S2[k]); } catch (_) {} }); slot.S2 = null; }
  slot.refs = []; slot.mounted = null; slot.last = null;
}
function limpiarPanesExtra(pane) { try { const want = 1 + ((pane._slots && pane._slots.length) || 0), ps = pane.chart.panes(); for (let i = ps.length - 1; i >= want; i--) { try { pane.chart.removePane(i); } catch (_) {} } } catch (_) {} }
function desmontarTodosOsc(pane) { (pane._slots || []).forEach((s) => desmontarOscSlot(pane, s)); pane._slots = []; pane._oscSetKey = null; limpiarPanesExtra(pane); if (pane._oscLegs) { pane._oscLegs.forEach((e) => { try { e.remove(); } catch (_) {} }); pane._oscLegs = []; } }
/* Reparte el espacio entre los paneles de osciladores en partes IGUALES: nunca se aplasta uno para
   meter otro. Lightweight-charts dimensiona los paneles por FACTOR DE ESTIRAMIENTO (no por alto
   absoluto: fijar alturas en secuencia hace que un panel le robe espacio al otro). Damos al precio
   más peso y a cada oscilador el MISMO peso, así quedan idénticos. El usuario puede reajustar luego
   arrastrando el separador nativo. */
function equalizarPanes(pane) {
  try {
    const n = (pane._slots || []).length; if (!n) return;
    const ps = pane.chart.panes(); if (!ps || ps.length < 1 + n) return;
    const fPrice = n >= 2 ? 2.2 : 2.6;   // el precio pesa más; cada oscilador pesa 1 (iguales entre sí)
    if (ps[0] && ps[0].setStretchFactor) {
      try { ps[0].setStretchFactor(fPrice); } catch (_) {}
      for (let i = 1; i <= n; i++) { if (ps[i] && ps[i].setStretchFactor) try { ps[i].setStretchFactor(1); } catch (_) {} }
    } else {   // sin API de factores: reparto por alto absoluto (último recurso)
      const h = Math.max(70, Math.round(((pane.body && pane.body.clientHeight) || 300) * (n >= 2 ? 0.24 : 0.28)));
      for (let i = 1; i <= n; i++) { if (ps[i] && ps[i].setHeight) try { ps[i].setHeight(h); } catch (_) {} }
    }
  } catch (_) {}
}
function reconciliarOsc(pane) {   // crea/quita paneles de oscilador según pane.oscKs (hasta _maxOsc), cada uno en su panel
  const v = pane.velas;
  const oscKs = (pane.oscKs || []).filter((k) => { const d = buscarInd(baseId(k)); return d && d.tipo === 'osc'; });
  if (!v.length || !oscKs.length) { desmontarTodosOsc(pane); return; }
  const setKey = oscKs.join('|');
  const cambio = pane._oscSetKey !== setKey;
  if (cambio) {   // el conjunto cambió: desmonta todo y recrea en orden (paneles 1, 2...)
    (pane._slots || []).forEach((s) => desmontarOscSlot(pane, s));
    pane._slots = oscKs.map((key, idx) => ({ key, paneIdx: idx + 1 }));
    pane._oscSetKey = setKey; limpiarPanesExtra(pane);
  }
  pane._slots.forEach((slot) => { const def = buscarInd(baseId(slot.key)); if (!def) return; const c = cfgDe(pane, slot.key); sincronizarOscSlot(pane, slot, def, c, calcular(def, v, c)); });
  if (cambio) equalizarPanes(pane);   // al cambiar el conjunto, iguala el alto (no aplasta uno por otro)
}

function dibujarInds(pane) {
  const fx = pane.fx, body = pane.body; if (!fx || !body || !pane.serie) return;
  const W = body.clientWidth, H = body.clientHeight; if (!W || !H) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * dpr)) { fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const ind = pane.ind; if (!ind) return;
  const ts = pane.chart.timeScale();
  const X = (t) => { try { const c = ts.timeToCoordinate(t); return c == null ? null : c; } catch (_) { return null; } };
  const Yp = (p) => { try { const c = pane.serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const now = performance.now();
  const v = pane.velas;
  // VOLUMEN interactivo (indicador 'vol'): abajo del gráfico principal, con hover/zoom (el mismo de Catalyst).
  // Se dibuja antes de recortar para que el tooltip no quede cortado. Aislado: si falla, no afecta a lo demás.
  if (pane._volOn) { try { let taxH = 0; try { taxH = pane.chart.timeScale().height() || 0; } catch (_) {} dibujarVolumen(g, W, H, { velas: v, chart: pane.chart, cfg: { volOn: true }, now, taxH, logo: null, cursor: pane._cursor, lang: (pane._lang && pane._lang() === 'es') ? 'es' : 'en' }); } catch (_) {} }
  // Recorta al area de ploteo: el indicador NUNCA se dibuja sobre el eje de precios (derecha).
  let psW = 0; try { psW = pane.chart.priceScale('right').width() || 0; } catch (_) {}
  const plotW = Math.max(10, W - psW);
  if (pane._vpOn) { try { dibujarVolProfile(g, v, (pr) => { try { const c = pane.serie.priceToCoordinate(pr); return c == null ? null : c; } catch (_) { return null; } }, plotW); } catch (_) {} }
  // Posicion por INDICE logico: sirve para lineas desplazadas y para la nube adelantada al futuro.
  const XL = (idx) => { try { const c = ts.logicalToCoordinate(idx); return c == null ? null : c; } catch (_) { return null; } };
  g.save(); g.beginPath(); g.rect(0, 0, plotW, H); g.clip();
  (ind.nubes || []).forEach((nb) => dibujarNube(g, v, nb, XL, Yp));
  (ind.ovl || []).forEach((o, i) => {
    if (o.dots) dibujarDots(g, v, o, XL, Yp);
    else if (o.dir) { lineaSeg(g, v, o, XL, Yp); if (baseId(o.id) === 'supertrend' && o.pins !== false) tachuelasST(g, v, o, XL, Yp); }
    else lineaComet(g, v, o, XL, Yp, W, H, now, i);
  });
  g.restore();
  // Rastro de puntos de cada línea (solo si el servicio pide clic en la línea): para pasar el cursor por
  // encima y abrir su barra de ajustes, igual que el chip de la leyenda. No dibuja nada.
  if (pane._hoverClic) {
    pane._hit = [];
    (ind.ovl || []).forEach((o) => {
      const data = o.data; if (!data) return; const sh = o.shift || 0, pts = [];
      for (let i = 0; i < v.length; i++) { const val = data[i]; if (val == null) continue; const x = XL(i + sh); if (x == null || x < 0 || x > plotW) continue; const y = Yp(val); if (y == null) continue; pts.push([x, y]); }
      if (pts.length > 1) pane._hit.push({ id: o.id, pts });
    });
  }
}

function distSeg(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
  if (!l2) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
function lineaEnPunto(pane, x, y) {
  const arr = pane._hit || [], TOL = 6;
  for (let a = arr.length - 1; a >= 0; a--) { const pts = arr[a].pts;
    for (let k = 1; k < pts.length; k++) { if (distSeg(x, y, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]) <= TOL) return arr[a].id; } }
  return null;
}

function hexA(h, a) { if (!h || h[0] !== '#') return h; h = h.slice(1); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h, 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

function trazaRun(g, pts) { g.beginPath(); let prev = null; for (let k = 0; k < pts.length; k++) { const p = pts[k]; if (prev && p[2] === prev[2] + 1) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); prev = p; } g.stroke(); }

function etiquetaPrecio(g, x, y, val, col) { if (val == null) return; const txt = Number(val).toFixed(decimales(val)); g.save(); g.setLineDash([]); g.font = '700 10px "IBM Plex Mono",monospace'; const tw = g.measureText(txt).width + 12; g.globalAlpha = 1; redondea(g, x + 6, y - 9, tw, 18, 5); g.fillStyle = col; g.fill(); g.fillStyle = '#06100b'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(txt, x + 12, y + 0.5); g.textBaseline = 'alphabetic'; g.restore(); }

function lineaComet(g, velas, o, XL, Yp, W, H, now, idx) {
  const data = o.data; if (!data) return;
  const col = o.col, gr = o.gr || 1.5, ls = o.ls || 'solid', base = o.a != null ? o.a : 1, sh = o.shift || 0, glow = o.glow || 0, dyn = !!o.dyn, fill = o.fill || 0, tag = !!o.tag;
  const UP = '#2ee86a', DN = '#ff5b6e';
  const pts = [];
  for (let i = 0; i < velas.length; i++) { const val = data[i]; if (val == null) continue; const x = XL(i + sh); if (x == null) continue; const y = Yp(val); if (y == null) continue; pts.push([x, y, i]); }
  if (pts.length < 2) return;
  const dashPat = ls === 'dashed' ? [6, 5] : ls === 'dotted' ? [2, 4] : [];
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.shadowBlur = 0; g.globalAlpha = base;
  // relleno hacia la base (gradiente que se desvanece)
  if (fill > 0) {
    g.save(); g.setLineDash([]); g.globalAlpha = base * (fill / 100);
    const grd = g.createLinearGradient(0, 0, 0, H); grd.addColorStop(0, hexA(col, 0.5)); grd.addColorStop(1, hexA(col, 0)); g.fillStyle = grd;
    let prev = null, run0 = null;
    const cerrar = (last) => { if (run0 && last) { g.lineTo(last[0], H); g.lineTo(run0[0], H); g.closePath(); g.fill(); } };
    for (let k = 0; k < pts.length; k++) { const p = pts[k]; if (prev && p[2] === prev[2] + 1) g.lineTo(p[0], p[1]); else { cerrar(prev); g.beginPath(); g.moveTo(p[0], H); g.lineTo(p[0], p[1]); run0 = p; } prev = p; }
    cerrar(prev); g.restore();
  }
  // glow opcional (neon alrededor de la linea)
  if (glow > 0) { g.save(); g.setLineDash(dashPat); g.shadowColor = col; g.shadowBlur = glow / 100 * 18; g.strokeStyle = col; g.lineWidth = gr + 1; g.globalAlpha = base * 0.9; trazaRun(g, pts); g.restore(); }
  // linea base (color unico o dinamico por pendiente)
  g.setLineDash(dashPat); g.lineWidth = gr;
  if (dyn) { let prev = null; for (let k = 0; k < pts.length; k++) { const p = pts[k]; if (prev && p[2] === prev[2] + 1) { g.strokeStyle = (p[1] <= prev[1] ? UP : DN); g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(p[0], p[1]); g.stroke(); } prev = p; } }
  else { g.strokeStyle = col; trazaRun(g, pts); }
  g.setLineDash([]);
  // cometa (luz que recorre), cuando el color no es dinamico
  if (!dyn) {
    const period = 4600, headX = (((now + idx * 760) % period) / period) * (W + 260) - 130, tail = 130; let prev = null;
    for (let k = 0; k < pts.length; k++) { const p = pts[k];
      if (prev && p[2] === prev[2] + 1) { const mx = (prev[0] + p[0]) / 2, d = Math.abs(mx - headX);
        if (d <= tail) { const a = 1 - d / tail;
          g.shadowColor = col; g.shadowBlur = 6; g.strokeStyle = col; g.lineWidth = 2; g.globalAlpha = base * 0.5 * a; g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(p[0], p[1]); g.stroke();
          g.shadowBlur = 0; g.strokeStyle = '#ffffff'; g.lineWidth = 1.1; g.globalAlpha = base * 0.42 * a * a; g.beginPath(); g.moveTo(prev[0], prev[1]); g.lineTo(p[0], p[1]); g.stroke(); } }
      prev = p; }
  }
  g.globalAlpha = base; if (tag) { const lp = pts[pts.length - 1]; etiquetaPrecio(g, lp[0], lp[1], data[lp[2]], col); }
  g.globalAlpha = 1; g.restore();
}

function tachuelasST(g, velas, o, XL, Yp) {
  const dir = o.dir || [], sh = o.shift || 0;
  for (let i = 1; i < velas.length; i++) {
    const d = dir[i], pd = dir[i - 1]; if (d == null || pd == null) continue;
    const alc = d >= 0, antes = pd >= 0; if (alc === antes) continue;
    const x = XL(i + sh); if (x == null) continue;
    const y = Yp(alc ? velas[i].low : velas[i].high); if (y == null) continue;
    pinST(g, x, y, alc);
  }
}

function pinST(g, x, yEdge, long) {
  const label = long ? 'LONG' : 'SHORT';
  const fill = long ? '#2ee86a' : '#ff0000';
  const txtCol = long ? '#ffffff' : '#E8B84B';
  g.save();
  g.font = '800 9px "IBM Plex Mono", monospace';
  const tw = g.measureText(label).width, padX = 6, h = 16, w = Math.ceil(tw) + padX * 2, rx = 4.5, tri = 5, gap = 5;
  const cx = x, top = long ? (yEdge + gap + tri) : (yEdge - gap - tri - h), left = cx - w / 2;
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 6; g.shadowOffsetY = long ? 2 : -2;
  g.fillStyle = fill; g.beginPath(); roundRectPath(g, left, top, w, h, rx); g.fill();
  g.beginPath();
  if (long) { const ty = top; g.moveTo(cx - tri, ty); g.lineTo(cx + tri, ty); g.lineTo(cx, ty - tri); }
  else { const ty = top + h; g.moveTo(cx - tri, ty); g.lineTo(cx + tri, ty); g.lineTo(cx, ty + tri); }
  g.closePath(); g.fill();
  g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0;
  g.fillStyle = txtCol; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(label, cx, top + h / 2 + 0.5);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.restore();
}

function roundRectPath(g, x, y, w, h, r) { g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); }

function lineaSeg(g, velas, o, XL, Yp) {
  const data = o.data, dir = o.dir || [], sh = o.shift || 0, up = '#2ee86a', dn = '#ff5b6e';
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = o.gr || 2; g.globalAlpha = o.a != null ? o.a : 1;
  let px = null, py = null, pi = -2;
  for (let i = 0; i < velas.length; i++) {
    const val = data[i]; if (val == null) { px = null; continue; }
    const x = XL(i + sh); if (x == null) { px = null; continue; }
    const y = Yp(val); if (y == null) { px = null; continue; }
    if (px != null && i === pi + 1) { g.strokeStyle = (dir[i] >= 0 ? up : dn); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y); g.stroke(); }
    px = x; py = y; pi = i;
  }
  g.restore();
}

function dibujarDots(g, velas, o, XL, Yp) {
  const data = o.data, dir = o.dir, sh = o.shift || 0, r = Math.max(1.4, o.tam != null ? o.tam : (o.gr || 2) * 0.9), up = '#2ee86a', dn = '#ff5b6e';
  g.save(); g.globalAlpha = o.a != null ? o.a : 1;
  for (let i = 0; i < velas.length; i++) {
    const val = data[i]; if (val == null) continue; const x = XL(i + sh); if (x == null) continue; const y = Yp(val); if (y == null) continue;
    g.fillStyle = dir ? (dir[i] >= 0 ? up : dn) : o.col;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function dibujarNube(g, velas, nb, XL, Yp) {
  const a = nb.a, b = nb.b, sh = nb.shift || 0, cu = nb.colUp || 'rgba(46,232,106,.13)', cd = nb.colDn || 'rgba(255,91,110,.13)';
  g.save();
  let seg = [], signo = null;
  const flush = () => { if (seg.length >= 2) { g.beginPath(); g.moveTo(seg[0].x, seg[0].ya); for (let k = 1; k < seg.length; k++) g.lineTo(seg[k].x, seg[k].ya); for (let k = seg.length - 1; k >= 0; k--) g.lineTo(seg[k].x, seg[k].yb); g.closePath(); g.fillStyle = seg[0].av >= seg[0].bv ? cu : cd; g.fill(); } seg = []; };
  for (let i = 0; i < velas.length; i++) {
    const av = a[i], bv = b[i]; if (av == null || bv == null) { flush(); signo = null; continue; }
    const x = XL(i + sh); if (x == null) { flush(); signo = null; continue; }
    const ya = Yp(av), yb = Yp(bv); if (ya == null || yb == null) { flush(); signo = null; continue; }
    const s = av >= bv ? 1 : -1;
    const punto = { x, ya, yb, av, bv };
    if (signo != null && s !== signo) { seg.push(punto); flush(); }
    seg.push(punto); signo = s;
  }
  flush();
  g.restore();
}

function fmtOsc(v) { const a = Math.abs(v); return a >= 1000 ? v.toFixed(0) : a >= 1 ? v.toFixed(2) : v.toFixed(4); }

function actualizarOscLeg(pane) {
  if (!pane.body) return;
  const slots = pane._slots || []; pane._oscLegs = pane._oscLegs || [];
  for (let i = slots.length; i < pane._oscLegs.length; i++) { const e = pane._oscLegs[i]; if (e) e.style.display = 'none'; }   // oculta sobrantes
  if (!slots.length) return;
  let ps; try { ps = pane.chart.panes(); } catch (_) { return; }
  let topAcc = 0; try { topAcc = ps[0] ? ps[0].getHeight() : 0; } catch (_) { return; }
  slots.forEach((slot, i) => {
    const def = buscarInd(baseId(slot.key)); if (!def) return;
    const c = cfgDe(pane, slot.key), nom = nomInd(def, c);
    let el = pane._oscLegs[i];
    if (!el) { el = document.createElement('div'); el.className = 'mc-chip mc-oscleg'; pane.body.appendChild(el); pane._oscLegs[i] = el; }
    if (el._key !== slot.key || el._nom !== nom) {
      el._key = slot.key; el._nom = nom; el.style.color = c.col;
      el.innerHTML = `<i style="background:${c.col}"></i><span class="mc-oscnm">${nom}</span><span class="mc-oscval"></span><button class="mc-chipx" title="${(pane._lang && pane._lang() === 'es') ? 'Quitar indicador' : 'Remove indicator'}">${IC.x}</button>`;
      const bx = el.querySelector('.mc-chipx'); if (bx) bx.onclick = (e) => { e.stopPropagation(); quitarInd(pane, slot.key); };
      el.onclick = (e) => { if (e.target.closest('.mc-chipx')) return; abrirBarraDe(pane, slot.key); };
    }
    const vspan = el.querySelector('.mc-oscval'); if (vspan) vspan.textContent = (slot.last != null ? '  ' + fmtOsc(slot.last) : '');
    el.style.left = '8px'; el.style.top = (topAcc + 6) + 'px'; el.style.display = '';
    try { topAcc += (ps[slot.paneIdx] ? ps[slot.paneIdx].getHeight() : 0); } catch (_) {}
  });
}

function cfgDe(pane, x) { const key = (typeof x === 'string') ? x : x.id; const def = defDe(pane, key); if (!pane.cfg) pane.cfg = {}; if (!pane.cfg[key] && def) pane.cfg[key] = cfgInicial(def); return pane.cfg[key]; }

function defDe(pane, key) { return (pane.drawDefs && pane.drawDefs[baseId(key)]) || buscarInd(baseId(key)); }

function menuInd(pane) {
  cerrarMenu();
  const activo = (d) => d.id === 'vol' ? !!pane._volOn : d.id === 'volprofile' ? !!pane._vpOn : (d.tipo === 'ovl' ? [...pane.ovl].some((k) => baseId(k) === d.id) : (pane.oscKs || []).some((k) => baseId(k) === d.id));
  const es = !!(pane._lang && pane._lang() === 'es');   // INGLÉS por defecto; español solo si la sección está en 'es'
  const rows = INDICADORES.filter((d) => !(pane._excluir || []).includes(d.id)).map((d) => { const c = (pane.cfg && pane.cfg[d.id]) || d.estilo; return `<button class="mc-irow${activo(d) ? ' on' : ''}" data-id="${d.id}" data-tipo="${d.tipo}" data-grp="${d.grupo}"><i class="dot" style="background:${c.col}"></i><span class="nm">${d.nom}</span><span class="tag">${d.tipo === 'ovl' ? (es ? 'Precio' : 'Price') : 'Panel'}</span><span class="ck">✓</span></button>`; }).join('');
  // Volume Profile: fila SINTÉTICA (solo en esta capa; no está en la librería compartida para no aparecer roto en Multichart/Spot).
  const rowsVP = (pane._excluir || []).includes('volprofile') ? '' : `<button class="mc-irow${pane._vpOn ? ' on' : ''}" data-id="volprofile" data-tipo="ovl" data-grp="Volume"><i class="dot" style="background:#49b6ff"></i><span class="nm">Volume Profile</span><span class="tag">${es ? 'Precio' : 'Price'}</span><span class="ck">✓</span></button>`;
  // Pestaña PREMIUM (opcional, la pide la sección en host.premium): abre las estrategias/indicadores de pago.
  const prem = pane._premium ? `<button class="mc-cat mc-prem" data-prem="1"><svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M3 8l4.6 3.2L12 4.6l4.4 6.6L21 8l-1.7 10.4H4.7L3 8z"/></svg> ${esc(pane._premium.label || 'Premium')}</button>` : '';
  const sidebar = CATS_IND.map(([k, lblEn, lblEs], i) => `<button class="mc-cat${i === 0 ? ' on' : ''}" data-cat="${k}">${es ? lblEs : lblEn}</button>`).join('') + prem;
  const m = modal(es ? 'Indicadores' : 'Indicators', `<div class="mc-isearch-wrap"><input class="mc-isearch" placeholder="${es ? 'Buscar indicador...' : 'Search indicator...'}"><span class="mc-icount"></span></div><div class="mc-ind-wrap"><div class="mc-ind-cats">${sidebar}</div><div class="bxc mc-ibody">${rows}${rowsVP}</div></div>`);
  const body = m.querySelector('.mc-ibody'), search = m.querySelector('.mc-isearch'), count = m.querySelector('.mc-icount');
  let cat = 'all';
  const filtrar = () => {
    const q = search.value.trim().toLowerCase(); let n = 0;
    body.querySelectorAll('.mc-irow').forEach((b) => { const def = buscarInd(b.dataset.id); const okc = cat === 'all' || b.dataset.grp === cat; const okq = !q || (def && def.nom.toLowerCase().indexOf(q) >= 0); const show = okc && okq; b.style.display = show ? '' : 'none'; if (show) n++; });
    if (count) count.textContent = n + (es ? ' indicadores' : ' indicators');
  };
  m.querySelectorAll('.mc-cat').forEach((btn) => btn.onclick = () => {
    if (btn.dataset.prem) {   // PREMIUM: las tarjetas de pago se pintan EN ESTA MISMA ventana (sin abrir otra)
      m.querySelectorAll('.mc-cat').forEach((x) => x.classList.toggle('on', x === btn));
      const sw = m.querySelector('.mc-isearch-wrap'); if (sw) sw.style.display = 'none';
      try { body.innerHTML = pane._premium.render(); } catch (_) { body.innerHTML = ''; }
      body.querySelectorAll('[data-prem-abre]').forEach((b) => b.onclick = () => { try { m.remove(); } catch (_) {} try { pane._premium.onPick(b.dataset.premAbre); } catch (_) {} });
      return;
    }
    if (!body.querySelector('.mc-irow')) { menuInd(pane); const m2 = document.getElementById('mc-modal'); const b2 = m2 && m2.querySelector(`.mc-cat[data-cat="${btn.dataset.cat}"]`); if (b2) b2.click(); return; }   // volver de Premium: se repinta la lista
    cat = btn.dataset.cat; m.querySelectorAll('.mc-cat').forEach((x) => x.classList.toggle('on', x === btn)); filtrar();
  });
  search.oninput = filtrar; filtrar(); setTimeout(() => { try { search.focus(); } catch (_) {} }, 40);
  body.querySelectorAll('.mc-irow').forEach((row) => row.onclick = () => {
    const id = row.dataset.id;
    // Volume Profile es sintético (solo existe en esta capa, no en la librería compartida): se maneja antes de buscarInd.
    if (id === 'volprofile') { pane._vpOn = !pane._vpOn; row.classList.toggle('on', pane._vpOn); rastrearCursorCapa(pane); recalc(pane); marcarBtnInd(pane); if (pane._vpOn) m.remove(); return; }
    const def = buscarInd(id); if (!def) return;
    // VOLUMEN: en vez del histograma rígido en panel aparte, el volumen INTERACTIVO de Catalyst (hover/zoom),
    // abajo del gráfico principal. No usa panel ni serie: se dibuja en la capa fx. Activable, off por defecto.
    if (id === 'vol') { pane._volOn = !pane._volOn; row.classList.toggle('on', pane._volOn); rastrearCursorCapa(pane); recalc(pane); marcarBtnInd(pane); if (pane._volOn) m.remove(); return; }
    let encendido;
    if (def.tipo === 'ovl') { const has = [...pane.ovl].some((k) => baseId(k) === id); if (has) { [...pane.ovl].forEach((k) => { if (baseId(k) === id) { pane.ovl.delete(k); if (pane.cfg) delete pane.cfg[k]; } }); encendido = false; } else { pane.ovl.add(id); encendido = true; } row.classList.toggle('on', encendido); }
    else {   // oscilador: hasta _maxOsc en paneles separados; un tercero avisa (bonito) que no hay espacio.
      pane.oscKs = pane.oscKs || []; const yaEsta = pane.oscKs.some((k) => baseId(k) === id);
      if (yaEsta) { pane.oscKs = pane.oscKs.filter((k) => baseId(k) !== id); encendido = false; }
      else {
        const max = pane._maxOsc || 1;
        if (max <= 1) { pane.oscKs = [id]; encendido = true; }   // un solo panel: reemplaza el oscilador (comportamiento de siempre)
        else if (pane.oscKs.length >= max) { encendido = false; notiCapa(pane, 'No room for another panel. You can keep up to ' + max + ' oscillators on screen at once (for example MACD and CCI). Remove one to add a different one.', 'No hay espacio para otro panel. Puedes tener hasta ' + max + ' osciladores a la vez en pantalla (por ejemplo MACD y CCI). Quita uno para poner otro.'); }
        else { pane.oscKs = pane.oscKs.concat(id); encendido = true; }
      }
      body.querySelectorAll('.mc-irow[data-tipo="osc"]').forEach((x) => x.classList.toggle('on', x.dataset.id === 'vol' ? !!pane._volOn : (pane.oscKs || []).some((k) => baseId(k) === x.dataset.id)));
    }
    recalc(pane); marcarBtnInd(pane);
    if (encendido) { m.remove(); setTimeout(() => abrirBarraDe(pane, id), 30); }
  });
}

/* Resuelve el boton [data-ind] tanto si `el` ES el boton como si lo CONTIENE.
   Antes se pasaba `el: document` y document.querySelector cogia el PRIMER
   [data-ind] de la pagina (el de Multichart u otro servicio), asi que el boton
   del servicio quedaba sin handler. Ahora cada servicio pasa su propio boton. */
function _hallarBtn(el) { if (!el) return null; try { if (el.matches && el.matches('[data-ind]')) return el; } catch (_) {} try { return el.querySelector ? el.querySelector('[data-ind]') : null; } catch (_) { return null; } }
function marcarBtnInd(pane) { const b = _hallarBtn(pane.el); if (b) b.classList.toggle('on', indActivo(pane)); }

function nombreInst(def, c, key) { return nomInd(def, c) + (instN(key) > 1 ? ' (' + instN(key) + ')' : ''); }

function indsActivos(pane) {
  const items = [];
  pane.ovl.forEach((key) => { const def = defDe(pane, key); if (def) items.push({ key, def }); });
  (pane.oscKs || []).forEach((key) => { const def = buscarInd(baseId(key)); if (def) items.push({ key, def }); });
  return items;
}

function actualizarLeyenda(pane) {
  if (!pane.body) return;
  let leg = pane.body.querySelector('.mc-leg');
  if (!leg) { leg = document.createElement('div'); leg.className = 'mc-leg'; pane.body.appendChild(leg); }
  const items = indsActivos(pane);
  if (!items.length) { leg.innerHTML = ''; cerrarLegPop(pane); return; }
  const MAXVIS = 2;                                   // mas de dos -> se colapsa en un boton +N
  const vis = items.slice(0, MAXVIS), resto = items.length - vis.length;
  let html = vis.map(({ key, def }) => { const c = cfgDe(pane, key); return `<span class="mc-chip" data-id="${key}" style="color:${c.col}"><i style="background:${c.col}"></i>${nombreInst(def, c, key)}<button class="mc-chipx" data-x="${key}" title="Quitar indicador">${IC.x}</button></span>`; }).join('');
  if (resto > 0) html += `<button class="mc-chip mc-chip-mas" data-mas="1" title="Ver indicadores">+${resto}</button>`;
  leg.innerHTML = html;
  leg.querySelectorAll('.mc-chip[data-id]').forEach((ch) => ch.onclick = (e) => { e.stopPropagation(); abrirBarraDe(pane, ch.dataset.id); });
  leg.querySelectorAll('.mc-chipx').forEach((b) => b.onclick = (e) => { e.stopPropagation(); quitarInd(pane, b.dataset.x); });
  const mas = leg.querySelector('[data-mas]'); if (mas) mas.onclick = (e) => { e.stopPropagation(); abrirGestorLeyenda(pane, mas); };
}

function abrirGestorLeyenda(pane, anc) {
  cerrarLegPop(pane);
  const pop = document.createElement('div'); pop.className = 'mc-legpop';
  pop.innerHTML = `<div class="mc-legpop-h">Indicadores</div><div class="mc-legpop-list"></div>`;
  pane.body.appendChild(pop);
  const rb = pane.body.getBoundingClientRect(), ra = anc.getBoundingClientRect();
  pop.style.left = Math.max(6, ra.left - rb.left) + 'px'; pop.style.top = (ra.bottom - rb.top + 6) + 'px';
  llenarGestor(pane, pop);
  pane._legPopDoc = (ev) => { if (!pop.contains(ev.target) && ev.target !== anc) cerrarLegPop(pane); };
  setTimeout(() => document.addEventListener('mousedown', pane._legPopDoc, true), 0);
}

function llenarGestor(pane, pop) {
  const list = pop.querySelector('.mc-legpop-list'); if (!list) return;
  const items = indsActivos(pane);
  if (!items.length) { cerrarLegPop(pane); return; }
  list.innerHTML = items.map(({ key, def }) => { const c = cfgDe(pane, key); return `<div class="mc-legrow" data-id="${key}"><i style="background:${c.col}"></i><span class="nm">${nombreInst(def, c, key)}</span><button class="mc-legdel" data-del="${key}" title="Eliminar">${IC.x}</button></div>`; }).join('');
  list.querySelectorAll('.mc-legrow .nm').forEach((n) => n.onclick = () => { const id = n.parentElement.dataset.id; cerrarLegPop(pane); abrirBarraDe(pane, id); });
  list.querySelectorAll('.mc-legdel').forEach((btn) => btn.onclick = (e) => { e.stopPropagation(); quitarInd(pane, btn.dataset.del); llenarGestor(pane, pop); });
}

function cerrarLegPop(pane) { const p = pane.body && pane.body.querySelector('.mc-legpop'); if (p) p.remove(); if (pane._legPopDoc) { document.removeEventListener('mousedown', pane._legPopDoc, true); pane._legPopDoc = null; } }

function abrirBarraDe(pane, id) {   // id es una clave de instancia ('ema' o 'ema#2')
  const def = defDe(pane, id); if (!def) return;
  const c = cfgDe(pane, id);
  const r = pane.body.getBoundingClientRect();
  const cx = r.left + r.width / 2, cy = r.top + 8;   // SIEMPRE centrada arriba de la grafica, para que no moleste
  abrirBarraInd({
    cfg: c, params: def.params || [], opc: def.op || [], tipo: def.tipo, nombre: nombreInst(def, c, id), nombreDe: () => nombreInst(def, c, id), cx, cy,
    onCambio: () => recalc(pane),
    onEliminar: () => quitarInd(pane, id),
    onDuplicar: (def.tipo === 'ovl' && !def._drawn) ? () => duplicarInd(pane, id) : null   // duplicar solo en overlays reales (no dibujados)
  });
}

function duplicarInd(pane, id) {
  const base = baseId(id); let n = 2; while (pane.ovl.has(base + '#' + n)) n++;
  const key = base + '#' + n; pane.ovl.add(key);
  if (pane.cfg && pane.cfg[id]) { pane.cfg[key] = Object.assign({}, pane.cfg[id]); pane.cfg[key].warp = null; pane.cfg[key].ft = false; }
  recalc(pane); marcarBtnInd(pane); setTimeout(() => abrirBarraDe(pane, key), 30);
}

function quitarInd(pane, id) {
  pane.ovl.delete(id);
  if (pane.oscKs && pane.oscKs.length) pane.oscKs = pane.oscKs.filter((k) => k !== id && baseId(k) !== baseId(id));
  if (pane.cfg) delete pane.cfg[id];
  if (pane.drawDefs) delete pane.drawDefs[id];     // limpia el def sintetico del dibujado
  recalc(pane); marcarBtnInd(pane);
}

function indActivo(pane) { return pane.ovl.size > 0 || !!(pane.oscKs && pane.oscKs.length) || !!pane._volOn || !!pane._vpOn; }

function decimales(p) { p = Math.abs(+p || 0); if (p >= 1000) return 0; if (p >= 1) return 2; if (p >= 0.01) return 4; if (p >= 0.0001) return 6; return 8; }

function redondea(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function aplicarWarp(data, w) { if (!data || !w || !w.length) return data; const out = data.slice(), L = w.length; for (let i = 0; i < out.length; i++) { if (out[i] == null) continue; out[i] += (i < L ? (w[i] || 0) : (w[L - 1] || 0)); } return out; }/* ========================== FIN MOTOR ========================== */

/* RAF compartido: anima el cometa de luz de las lineas en todos los paneles
   montados, igual que Multichart. Solo dibuja overlays cuando hay activos. */
const _panels = new Set();
let _raf = null, _last = 0;
function _tick(ts) {
  _raf = requestAnimationFrame(_tick);
  if (ts - _last < 33) return; _last = ts;   // ~30fps, barato
  _panels.forEach((p) => {
    if (!p._vivo) return;
    if (p._canvas) {
      const act = (p.ind && (p.ind.ovl.length || p.ind.nubes.length)) || p.oscR || p._volOn || p._vpOn;
      if (act || p._drewOvl) { try { dibujarIndsCanvas(p); } catch (_) {} p._drewOvl = !!act; }
      return;
    }
    const hasOvl = (p.ind && (p.ind.ovl.length || p.ind.nubes.length)) || p._volOn || p._vpOn;
    if (hasOvl || p._drewOvl) { try { dibujarInds(p); } catch (_) {} p._drewOvl = !!hasOvl; }
    if (p._slots && p._slots.length) { try { actualizarOscLeg(p); } catch (_) {} }
  });
}
function _arrancarRAF() { if (!_raf) { _last = 0; _raf = requestAnimationFrame(_tick); } }

/* Monta la capa de indicadores sobre un grafico de lightweight-charts.
   host = { chart, serie, body, el, getVelas }
     chart   : chart de lightweight-charts (v5, con panes)
     serie   : serie de velas (para priceToCoordinate)
     body    : contenedor del grafico; aqui van el canvas de la capa, la leyenda
               y el panel del oscilador (se le pone position:relative si hace falta)
     el      : elemento que contiene el boton [data-ind] (la barra del servicio)
     getVelas: () => array de velas [{ time, open, high, low, close }]
   Devuelve { recalc, abrirMenu, hayActivos, destruir }. El servicio debe llamar
   recalc() cuando lleguen velas nuevas (onKline) para recalcular con datos frescos. */
export function montarCapaInd(host) {
  try { estilosMC(); } catch (_) {} try { _estiloBtnInd(); } catch (_) {}
  if (typeof window !== 'undefined' && window.LightweightCharts) LC = window.LightweightCharts;
  const body = host.body; if (!body) return null;
  try { if (getComputedStyle(body).position === 'static') body.style.position = 'relative'; } catch (_) {}
  // Canvas PROPIO de la capa (no choca con el fx del servicio).
  let fx = body.querySelector(':scope > canvas.capa-indfx');
  if (!fx) { fx = document.createElement('canvas'); fx.className = 'capa-indfx'; Object.assign(fx.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '3' }); body.appendChild(fx); }
  const pane = host._capaPane = {
    chart: host.chart, serie: host.serie, fx, body, el: host.el,
    velas: [], ovl: new Set(), oscKs: [], cfg: {}, ind: { ovl: [], nubes: [] },
    _slots: [], _oscLegs: [], _oscSetKey: null, _maxOsc: host.maxOsc || 1, _lang: host.lang || (() => 'en'), _vivo: true,
    _hit: [], _hoverClic: !!host.hoverClic, _premium: host.premium || null,
    _excluir: host.excluir || []   // ids de indicadores que esta sección NO ofrece (p.ej. VWAP Pro ya trae volumen de serie)
  };
  // Restaura indicadores activos tras reconstruir el chart (cambio de tf/moneda). Compatible con estado viejo (oscK).
  if (host.estado) { try { pane.ovl = new Set(host.estado.ovl || []); pane.oscKs = host.estado.oscKs ? host.estado.oscKs.slice(0, pane._maxOsc) : (host.estado.oscK ? [host.estado.oscK] : []); pane.cfg = host.estado.cfg || {}; pane._volOn = !!host.estado.volOn; pane._vpOn = !!host.estado.vpOn; } catch (_) {} }
  const refrescar = () => { try { pane.velas = host.getVelas() || []; } catch (_) { pane.velas = []; } };
  const btn = _hallarBtn(host.el);
  if (btn) btn.onclick = (e) => { e.stopPropagation(); try { document.dispatchEvent(new CustomEvent('nv-cerrar-flotantes')); } catch (_) {} refrescar(); recalc(pane); menuInd(pane); };
  rastrearCursorCapa(pane); _panels.add(pane); _arrancarRAF();
  const api = {
    recalc: () => { refrescar(); try { recalc(pane); } catch (_) {} },
    abrirMenu: () => { refrescar(); try { recalc(pane); } catch (_) {} menuInd(pane); },
    hayActivos: () => { try { return indActivo(pane); } catch (_) { return false; } },
    // Clic en la LÍNEA del indicador (overlay): el servicio pregunta si (x,y) cae sobre una línea y abre su barra.
    lineaEn: (x, y) => { try { return lineaEnPunto(pane, x, y); } catch (_) { return null; } },
    abrirLinea: (id) => { try { abrirBarraDe(pane, id); } catch (_) {} },
    // Lista de indicadores ACTIVOS con su tipo y parámetros resueltos, para que un analista pueda razonar
    // sobre el conjunto (media de N, MACD, CCI...). Aditivo: no cambia nada del comportamiento existente.
    activos: () => { try { return indsActivos(pane).map(({ key, def }) => { const c = cfgDe(pane, key); const par = {}; (def.params || []).forEach((p) => { par[p.k] = (c && c[p.k] != null) ? c[p.k] : p.def; }); const len = (def.params && def.params[0]) ? par[def.params[0].k] : null; return { id: def.id, nom: def.nom, tipo: def.tipo, grupo: def.grupo, params: par, len }; }); } catch (_) { return []; } },
    estado: () => ({ ovl: [...pane.ovl], oscKs: [...(pane.oscKs || [])], oscK: osc0(pane), cfg: pane.cfg, volOn: !!pane._volOn, vpOn: !!pane._vpOn }),
    destruir: () => { pane._vivo = false; _panels.delete(pane); try { desmontarTodosOsc(pane); } catch (_) {} cerrarMenu(); try { cerrarLegPop(pane); } catch (_) {} try { fx.remove(); } catch (_) {} }
  };
  if (host.estado) { refrescar(); try { recalc(pane); } catch (_) {} }
  host._capa = api;
  return api;
}


/* ============================================================================
   CAPA PARA GRAFICOS DE CANVAS PROPIO (Reaction, Prediction, Heat Pools,
   Liquidity). Mismos 50 indicadores y mismo popup; los overlays se dibujan con
   un adaptador de geometria (getGeo -> XL(idx), Yp(precio)) y el oscilador va en
   un sub-panel opaco abajo (estos graficos no tienen panes nativos de LC).
   ============================================================================ */
function recalcCanvas(pane) {
  const v = pane.velas; const ind = { ovl: [], nubes: [] };
  if (v.length) pane.ovl.forEach((key) => {
    const def = defDe(pane, key); if (!def || def.tipo !== 'ovl') return;
    const c = cfgDe(pane, key); const r = calcular(def, v, c);
    const op = (c.op != null ? c.op : 100) / 100;
    (r.lineas || []).forEach((ln, li) => { let data = transformar(ln.data, c); if (c.warp && c.warp[li]) data = aplicarWarp(data, c.warp[li]);
      ind.ovl.push({ id: key, li, col: ln.col || c.col, gr: ln.gr || c.gr, dash: ln.dash != null ? ln.dash : c.dash, ls: c.ls || (c.dash ? 'dashed' : 'solid'), a: (ln.a != null ? ln.a : 1) * op, glow: c.glow || 0, dyn: !!c.dyn, fill: c.fill || 0, tag: !!c.tag, data, shift: (ln.shift || 0) + (c.desp || 0), dots: !!ln.dots, dir: ln.dir || null, pins: c.pins, tam: c.tam }); });
    (r.nubes || []).forEach((nb) => ind.nubes.push(nb));
  });
  pane.ind = ind;
  const ok0 = osc0(pane);   // el gráfico de canvas muestra UN oscilador (el primero); su límite es 1
  if (v.length && ok0) { const def = buscarInd(baseId(ok0)); if (def && def.tipo === 'osc') { const c = cfgDe(pane, ok0); pane.oscR = calcular(def, v, c); pane.oscDef = def; pane.oscCfg = c; } else { pane.oscR = null; } }
  else pane.oscR = null;
  const _act = !!ok0;
  if (_act !== pane._lastOscAct) { pane._lastOscAct = _act; if (pane.redibujar) try { pane.redibujar(); } catch (_) {} }
  try { actualizarLeyenda(pane); } catch (_) {}
  try { marcarBtnInd(pane); } catch (_) {}
}
function dibujarIndsCanvas(pane) {
  const fx = pane.fx; if (!fx) return;
  const W = fx.clientWidth, H = fx.clientHeight; if (!W || !H) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * dpr)) { fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  const G = pane.getGeo && pane.getGeo(); if (!G) return;
  const XL = G.XL, Yp = G.Yp, x1 = G.x1, y1 = G.y1, v = pane.velas, ind = pane.ind, now = performance.now();
  if (!XL || !Yp || !(x1 > 0) || !(y1 > 0)) return;
  g.save(); g.beginPath(); g.rect(0, 0, x1, y1); g.clip();
  (ind.nubes || []).forEach((nb) => dibujarNube(g, v, nb, XL, Yp));
  (ind.ovl || []).forEach((o, i) => {
    if (o.dots) dibujarDots(g, v, o, XL, Yp);
    else if (o.dir) { lineaSeg(g, v, o, XL, Yp); if (baseId(o.id) === 'supertrend' && o.pins !== false) tachuelasST(g, v, o, XL, Yp); }
    else lineaComet(g, v, o, XL, Yp, x1, y1, now, i);
  });
  g.restore();
  // VOLUMEN interactivo (indicador 'vol') en el camino canvas: mismo efecto que Catalyst, con geo. Aislado.
  if (pane._volOn) { try { dibujarVolumenGeo(g, G, v, pane._cursor); } catch (_) {} }
  if (pane._vpOn) { try { dibujarVolProfile(g, v, Yp, x1); } catch (_) {} }
  const oscTop = (G.oscTop != null) ? G.oscTop : y1, oscBot = (G.oscBot != null) ? G.oscBot : y1;
  if (pane.oscR && oscBot > oscTop + 12) { try { dibujarOscStrip(g, pane, XL, x1, oscTop, oscBot); posicionarOscUI(pane, x1, oscTop, oscBot); } catch (_) {} }
  else if (pane.oscUI) { try { pane.oscUI.wrap.style.display = 'none'; } catch (_) {} }
}
/* Oscilador en un sub-panel OPACO abajo del grafico (RSI/MACD/Stoch...), con su
   propia escala y lineas de referencia. Para los graficos de canvas que no tienen
   panes nativos de lightweight-charts. */
function dibujarOscStrip(g, pane, XL, x1, top, bot) {
  const r = pane.oscR, def = pane.oscDef, c = pane.oscCfg || {}; if (!r || !def) return;
  const oscH = bot - top, dsp = c.desp || 0; if (oscH < 12) return;
  g.save();
  g.fillStyle = 'rgba(8,11,16,.95)'; g.fillRect(0, top, x1, oscH);
  g.strokeStyle = 'rgba(255,255,255,.1)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, top + 0.5); g.lineTo(x1, top + 0.5); g.stroke();
  let lo, hi;
  if (def.rango) { lo = def.rango[0]; hi = def.rango[1]; }
  else { lo = Infinity; hi = -Infinity; const scan = (a) => a && a.forEach((x) => { if (x != null && isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; } }); scan(r.serie); scan(r.serie2); scan(r.serie3); scan(r.hist); if (!(hi > lo)) { lo = 0; hi = 1; } const pd = (hi - lo) * 0.12 || 1; lo -= pd; hi += pd; }
  const Yo = (val) => top + oscH - oscH * ((val - lo) / Math.max(1e-12, hi - lo));
  (def.ref || []).forEach((rv) => { const y = Yo(rv); if (y < top || y > bot) return; g.strokeStyle = 'rgba(255,255,255,.16)'; g.setLineDash([3, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(0, y); g.lineTo(x1, y); g.stroke(); g.setLineDash([]); g.fillStyle = 'rgba(255,255,255,.5)'; g.font = '9px ui-monospace,monospace'; g.textAlign = 'left'; g.fillText(String(rv), 3, y - 2); });
  const paso = Math.abs((XL(1) || 0) - (XL(0) || 0)) || 6, bw = Math.max(1, paso * 0.34);
  if (r.hist) { const y0 = Yo(0); for (let i = 0; i < r.hist.length; i++) { const hv = r.hist[i]; if (hv == null) continue; const x = XL(i + dsp); if (x == null || x < 0 || x > x1) continue; const y = Yo(hv); g.fillStyle = (r.histCols && r.histCols[i]) ? r.histCols[i] : (hv >= 0 ? 'rgba(46,232,106,.5)' : 'rgba(255,91,110,.5)'); g.fillRect(x - bw, Math.min(y, y0), bw * 2, Math.abs(y - y0) || 1); } }
  const linea = (arr, col) => { if (!arr) return; g.strokeStyle = col; g.lineWidth = 1.4; g.lineJoin = 'round'; g.beginPath(); let st = false; for (let i = 0; i < arr.length; i++) { const val = arr[i]; if (val == null) { st = false; continue; } const x = XL(i + dsp); if (x == null || x < 0 || x > x1) { st = false; continue; } const y = Yo(val); if (!st) { g.moveTo(x, y); st = true; } else g.lineTo(x, y); } g.stroke(); };
  linea(r.serie3, r.col3 || '#49b6ff'); linea(r.serie2, r.col2 || '#ff8fbf'); linea(r.serie, c.col || '#5b8cff');
  g.fillStyle = c.col || '#9fb0c8'; g.font = '700 9px ui-monospace,monospace'; g.textAlign = 'left'; g.fillText(nomInd(def, c), 6, top + 12);
  // Numeracion a la DERECHA: la escala del oscilador (alto / medio / bajo), como el eje de precios.
  g.fillStyle = 'rgba(255,255,255,.55)'; g.font = '9px ui-monospace,monospace'; g.textAlign = 'left';
  [hi, (hi + lo) / 2, lo].forEach((val) => { let y = Yo(val); y = Math.max(top + 10, Math.min(bot - 4, y)); g.fillText(String(+fmtOsc(val)), x1 + 4, y + 3); });
  g.restore();
}
/* UI del sub-panel del oscilador en los graficos de canvas: boton X para cerrarlo
   y tirador superior (↕) para estirarlo, como los panes nativos de Multichart. */
function _estiloOscUI() {
  if (document.getElementById('mc-oscui-css')) return;
  const st = document.createElement('style'); st.id = 'mc-oscui-css';
  st.textContent = '.mc-oscgrip{background:transparent;transition:background .15s}.mc-oscgrip::after{content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:34px;height:3px;border-radius:2px;background:rgba(255,255,255,.3)}.mc-oscgrip:hover::after,.mc-oscgrip.drag::after{background:#E8B84B;width:46px}.mc-oscx{display:flex;align-items:center;justify-content:center;background:rgba(10,14,20,.9);border:1px solid rgba(255,255,255,.18);border-radius:5px;color:#aeb6bf;padding:0;line-height:0}.mc-oscx:hover{color:#fff;border-color:#E8B84B}.mc-oscx svg{width:12px;height:12px;display:block}';
  document.head.appendChild(st);
}
function oscUICanvas(pane) {
  if (pane.oscUI) return pane.oscUI;
  if (!pane.body) return null;
  try { _estiloOscUI(); } catch (_) {}
  const wrap = document.createElement('div');
  Object.assign(wrap.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '5' });
  const grip = document.createElement('div'); grip.className = 'mc-oscgrip';
  Object.assign(grip.style, { position: 'absolute', height: '9px', cursor: 'ns-resize', pointerEvents: 'auto' });
  const x = document.createElement('button'); x.className = 'mc-oscx'; x.type = 'button'; x.title = (pane._lang && pane._lang() === 'es') ? 'Cerrar oscilador' : 'Close oscillator';
  Object.assign(x.style, { position: 'absolute', width: '20px', height: '18px', cursor: 'pointer', pointerEvents: 'auto' });
  x.innerHTML = IC.x;
  wrap.appendChild(grip); wrap.appendChild(x); pane.body.appendChild(wrap);
  pane.oscUI = { wrap, grip, x };
  x.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); const k = osc0(pane); if (k) try { quitarInd(pane, k); } catch (_) {} });
  grip.addEventListener('mousedown', (e) => {
    e.preventDefault(); e.stopPropagation(); grip.classList.add('drag');
    const H = pane.body.clientHeight || 1, y0 = e.clientY, f0 = pane._oscFrac || 0.26;
    const mv = (ev) => { let f = f0 - (ev.clientY - y0) / H; f = Math.max(0.14, Math.min(0.5, f)); pane._oscFrac = f; try { pane.redibujar && pane.redibujar(); } catch (_) {} };
    const up = () => { grip.classList.remove('drag'); document.removeEventListener('mousemove', mv); document.removeEventListener('mouseup', up); };
    document.addEventListener('mousemove', mv); document.addEventListener('mouseup', up);
  });
  return pane.oscUI;
}
function posicionarOscUI(pane, x1, top, bot) {
  const ui = oscUICanvas(pane); if (!ui) return;
  ui.wrap.style.display = 'block';
  ui.grip.style.left = '0'; ui.grip.style.width = Math.max(0, x1) + 'px'; ui.grip.style.top = (top - 4) + 'px';
  ui.x.style.left = Math.max(2, x1 - 24) + 'px'; ui.x.style.top = (top + 5) + 'px';
}
/* Monta la capa de indicadores sobre un grafico de CANVAS propio.
   host = { body, getVelas, getGeo, el, estado? }
     body    : contenedor del grafico (position:relative); aqui va el canvas de la capa
     getVelas: () => velas en formato { time, open, high, low, close, volume }
     getGeo  : () => ({ XL:(idx)=>x, Yp:(precio)=>y, x1, y1 })  segun la vista actual
     el      : elemento con el boton [data-ind]
   El servicio debe llamar api.recalc() cuando lleguen velas nuevas. */
export function montarCapaCanvas(host) {
  try { estilosMC(); } catch (_) {} try { _estiloBtnInd(); } catch (_) {}
  const body = host.body; if (!body) return null;
  try { if (getComputedStyle(body).position === 'static') body.style.position = 'relative'; } catch (_) {}
  let fx = body.querySelector(':scope > canvas.capa-indfx');
  if (!fx) { fx = document.createElement('canvas'); fx.className = 'capa-indfx'; Object.assign(fx.style, { position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none', zIndex: '3' }); body.appendChild(fx); }
  const pane = host._capaPane = {
    fx, body, el: host.el, getGeo: host.getGeo, redibujar: host.redibujar, _canvas: true,
    velas: [], ovl: new Set(), oscKs: [], cfg: {}, ind: { ovl: [], nubes: [] },
    oscR: null, oscDef: null, oscCfg: null, _lastOscAct: false, _maxOsc: 1, _lang: host.lang || (() => 'en'), _vivo: true, _oscFrac: 0.26
  };
  if (host.estado) { try { pane.ovl = new Set(host.estado.ovl || []); pane.oscKs = host.estado.oscKs ? host.estado.oscKs.slice(0, 1) : (host.estado.oscK ? [host.estado.oscK] : []); pane.cfg = host.estado.cfg || {}; pane._volOn = !!host.estado.volOn; pane._vpOn = !!host.estado.vpOn; } catch (_) {} }
  const refrescar = () => { try { pane.velas = host.getVelas() || []; } catch (_) { pane.velas = []; } };
  const btn = _hallarBtn(host.el);
  if (btn) btn.onclick = (e) => { e.stopPropagation(); refrescar(); recalcCanvas(pane); menuInd(pane); };
  rastrearCursorCapa(pane); _panels.add(pane); _arrancarRAF();
  if (host.estado) { refrescar(); try { recalcCanvas(pane); } catch (_) {} }
  const api = {
    recalc: () => { refrescar(); try { recalcCanvas(pane); } catch (_) {} },
    abrirMenu: () => { refrescar(); try { recalcCanvas(pane); } catch (_) {} menuInd(pane); },
    hayActivos: () => { try { return indActivo(pane); } catch (_) { return false; } },
    oscActivo: () => !!osc0(pane),
    oscFrac: () => pane._oscFrac || 0.26,
    estado: () => ({ ovl: [...pane.ovl], oscKs: [...(pane.oscKs || [])], oscK: osc0(pane), cfg: pane.cfg, volOn: !!pane._volOn, vpOn: !!pane._vpOn }),
    destruir: () => { pane._vivo = false; _panels.delete(pane); cerrarMenu(); try { cerrarLegPop(pane); } catch (_) {} try { if (pane.oscUI) pane.oscUI.wrap.remove(); } catch (_) {} try { fx.remove(); } catch (_) {} }
  };
  host._capa = api;
  return api;
}
