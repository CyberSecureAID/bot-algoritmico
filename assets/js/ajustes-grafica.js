/* ajustes-grafica.js · Ajustes de gráfica COMPARTIDOS de la sección Análisis.
 *
 * UN solo módulo y UNA sola preferencia (localStorage) para TODAS las gráficas. Así los colores de las velas y la
 * cuadrícula son iguales en todas las secciones por construcción, y el usuario los cambia UNA vez y se ven igual
 * en todas (también en cada gráfica de Multichart y en la ventana de Order Block).
 *
 * Qué pone: el botón ⚙ en la esquina superior derecha de cada gráfica y un popup con una barra vertical a la
 * izquierda con DOS pestañas, nada más:
 *   · Velas: cuerpo / bordes / mecha, cada uno con color alcista, color bajista e intensidad (hasta 0 = transparente,
 *     que con los bordes encendidos da velas huecas). Donde el módulo lo permite de verdad, el tipo de vela.
 *   · Lienzo: cuadrícula vertical y horizontal (ver u ocultar, color e intensidad) y la línea del cursor.
 * Todo es REAL: cada control cambia la gráfica al instante y queda guardado.
 *
 * Cómo lo usa un módulo (sin tocar su lógica de datos):
 *   import { montarAjustes, colVela, pintarVela, pintarGrid } from '../../assets/js/ajustes-grafica.js?v=6';
 *   · lightweight-charts:  const aj = montarAjustes({ host, getChart: () => S.chart, getSeries: () => [S.serie] });
 *       y después de (re)crear la serie llama aj.aplicar(). Usa applyOptions: NO toca los datos ni el stream.
 *   · canvas propio:       montarAjustes({ host, onCambio: () => dibujar() }); y al pintar usa pintarVela()/pintarGrid()
 *       o lee colVela() si prefiere pintar a mano.
 *   · tipo de vela: montarAjustes({ ..., tipos: ['velas', 'ha'], onTipo: (t) => ... }) SOLO si de verdad lo soporta;
 *       si no se pasa, la fila de tipo no aparece (nada de controles que no hacen nada).
 *   · caps: { grid: false } cuando la cuadrícula NO debe tocarse (Liquidity Pools: manda el mapa de calor).
 */

const KEY = 'df-ajustes-grafica-v1';
const T0 = 'rgba(0,0,0,0)';
// Referencia = Confluence: velas #2ee86a / #ff5b6e sin borde, cuadrícula rgba(35,43,53,.4), cursor rgba(255,255,255,.72)
const REF_UP = '#2ee86a', REF_DN = '#ff5b6e', REF_GRID = '#232b35', REF_CUR = '#ffffff';
export const PREF_DEF = () => ({
  velas: {
    tipo: 'velas',
    cuerpo: { on: true,  up: REF_UP, dn: REF_DN, op: 100 },
    borde:  { on: false, up: REF_UP, dn: REF_DN, op: 100 },
    mecha:  { on: true,  up: REF_UP, dn: REF_DN, op: 100 }
  },
  lienzo: {
    gridV:  { on: true, color: REF_GRID, op: 40 },
    gridH:  { on: true, color: REF_GRID, op: 40 },
    cursor: { color: REF_CUR, op: 72 }
  }
});
const PALETA = ['#2ee86a', '#ff5b6e', '#E8B84B', '#49b6ff', '#b07cff', '#2ee8c6', '#ff8fbf', '#ffa64d', '#a3e635', '#22d3ee', '#f59e0b', '#26a69a', '#ef5350', '#ffffff', '#9aa7b5', '#5b6572'];
const I18N = {
  es: { titulo: 'Ajustes de gráfica', velas: 'Velas', lienzo: 'Lienzo', tipo: 'Tipo de vela', tVelas: 'Velas', tHa: 'Heikin Ashi', tLinea: 'Línea', tBarras: 'Barras', tHuecas: 'Velas huecas', tMarc: 'Línea con marcadores', tEscalon: 'Línea escalonada', tArea: 'Área', tBase: 'Línea base', tHlc: 'Área HLC', tCol: 'Columnas', tRenko: 'Renko', colores: 'Color de las velas', cuerpo: 'Cuerpo', borde: 'Bordes', mecha: 'Mecha', alc: 'Alcista', baj: 'Bajista', inten: 'Intensidad', hueca: 'Cuerpo en 0 % con los bordes encendidos = velas huecas.', cuad: 'Cuadrícula', vert: 'Vertical', horz: 'Horizontal', cursor: 'Cursor', lcursor: 'Línea del cursor', sinGrid: 'En esta gráfica no hay cuadrícula propia: la define la propia visualización (mapa de calor o celdas) y no se toca.', reset: 'Restablecer', listo: 'Listo', otro: 'Otro color' },
  en: { titulo: 'Chart settings', velas: 'Candles', lienzo: 'Canvas', tipo: 'Candle type', tVelas: 'Candles', tHa: 'Heikin Ashi', tLinea: 'Line', tBarras: 'Bars', tHuecas: 'Hollow candles', tMarc: 'Line with markers', tEscalon: 'Step line', tArea: 'Area', tBase: 'Baseline', tHlc: 'HLC area', tCol: 'Columns', tRenko: 'Renko', colores: 'Candle colors', cuerpo: 'Body', borde: 'Borders', mecha: 'Wick', alc: 'Bullish', baj: 'Bearish', inten: 'Intensity', hueca: 'Body at 0 % with borders on = hollow candles.', cuad: 'Grid', vert: 'Vertical', horz: 'Horizontal', cursor: 'Cursor', lcursor: 'Cursor line', sinGrid: 'This chart has no grid of its own: the visualization itself (heat map or cells) defines it and it is left untouched.', reset: 'Reset', listo: 'Done', otro: 'Custom color' }
};
const GEAR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
const IC_VELAS = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3v3M8 18v3M16 5v3M16 16v3"/><rect x="5.5" y="6" width="5" height="12" rx="1"/><rect x="13.5" y="8" width="5" height="8" rx="1"/></svg>';
const IC_LIENZO = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/></svg>';

/* ───────────────────────── estado ───────────────────────── */
let _pref = cargar(), _res = null, _seq = 0;
const _reg = new Map(), _byHost = new WeakMap();
let _pop = null, _entryAbierta = null, _tab = 'velas', _paleta = null, _grabHost = null, _grabWin = false;

function mezclar(base, extra) {
  if (!extra || typeof extra !== 'object') return base;
  for (const k in extra) { if (base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])) mezclar(base[k], extra[k]); else if (extra[k] !== undefined) base[k] = extra[k]; }
  return base;
}
function cargar() { const d = PREF_DEF(); try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s) mezclar(d, s); } catch (_) {} return d; }
function guardar() { try { localStorage.setItem(KEY, JSON.stringify(_pref)); } catch (_) {} }
function hexRgb(hex) { let h = String(hex || '#ffffff').replace('#', ''); if (h.length === 3) h = h.split('').map((c) => c + c).join(''); const n = parseInt(h.slice(0, 6), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function rgba(hex, op) { const [r, g, b] = hexRgb(hex); return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, (op == null ? 100 : op) / 100))})`; }
function activo(e) { return !!(e && e.on !== false && e.op > 0); }
function res() {
  if (_res) return _res;
  const v = _pref.velas, l = _pref.lienzo;
  const cO = activo(v.cuerpo), bO = activo(v.borde), mO = activo(v.mecha), gV = activo(l.gridV), gH = activo(l.gridH);
  _res = {
    tipo: v.tipo || 'velas',
    cuerpoOn: cO, bordeOn: bO, mechaOn: mO,
    up: cO ? rgba(v.cuerpo.up, v.cuerpo.op) : T0, dn: cO ? rgba(v.cuerpo.dn, v.cuerpo.op) : T0,
    bordeUp: bO ? rgba(v.borde.up, v.borde.op) : T0, bordeDn: bO ? rgba(v.borde.dn, v.borde.op) : T0,
    mechaUp: mO ? rgba(v.mecha.up, v.mecha.op) : T0, mechaDn: mO ? rgba(v.mecha.dn, v.mecha.op) : T0,
    upHex: v.cuerpo.up, dnHex: v.cuerpo.dn, upRgb: hexRgb(v.cuerpo.up).join(','), dnRgb: hexRgb(v.cuerpo.dn).join(','), opCuerpo: v.cuerpo.op,
    gridVOn: gV, gridHOn: gH, gridV: gV ? rgba(l.gridV.color, l.gridV.op) : T0, gridH: gH ? rgba(l.gridH.color, l.gridH.op) : T0,
    cursor: rgba(l.cursor.color, l.cursor.op)
  };
  return _res;
}

/* ───────────────────────── API pública ───────────────────────── */
export function pref() { return _pref; }
export function colVela() { return res(); }
export function colGrid() { return res(); }

/* Aplica la preferencia a una gráfica de lightweight-charts: velas por applyOptions (no toca datos), cuadrícula y
   cursor por chart.applyOptions. 'series' puede ser una o un array (p. ej. velas reales + proyectadas). */
export function aplicarLC(chart, series, caps) {
  const R = res(), c = caps || {};
  const arr = Array.isArray(series) ? series : (series ? [series] : []);
  arr.forEach((s) => { if (!s || !s.applyOptions) return; try { s.applyOptions({
    upColor: R.up, downColor: R.dn,
    borderVisible: R.bordeOn, borderUpColor: R.bordeUp, borderDownColor: R.bordeDn,
    wickVisible: R.mechaOn, wickUpColor: R.mechaUp, wickDownColor: R.mechaDn
  }); } catch (_) {} });
  if (chart && chart.applyOptions) {
    if (c.grid !== false) { try { chart.applyOptions({ grid: { vertLines: { visible: R.gridVOn, color: R.gridV }, horzLines: { visible: R.gridHOn, color: R.gridH } } }); } catch (_) {} }
    if (c.cursor !== false) { try { chart.applyOptions({ crosshair: { vertLine: { color: R.cursor }, horzLine: { color: R.cursor } } }); } catch (_) {} }
  }
}

/* Pinta UNA vela en un canvas propio con la preferencia (mecha + cuerpo + borde). x = centro, w = ancho del cuerpo.
   TIPO DE GRÁFICA (el mismo botón de las velitas de Chart, en las secciones canvas): el tipo vive aquí (setTipoVela) y
   pintarVela lo respeta. Velas / huecas / barras / Heikin Ashi se pintan al momento; los tipos de línea (línea, marcas,
   escalonada, área, línea base, HLC, columnas) acumulan los puntos y se trazan en cerrarVelas(g), que cada sección llama
   justo después de su bucle de velas. Si una sección no la llama, el trazo se descarta al empezar el frame siguiente. */
/* El tipo de vela es POR SECCIÓN: cada gráfica canvas recuerda el suyo y no afecta a las demás.
   Como solo hay una sección activa a la vez, guardamos la clave de la sección en curso y un tipo por clave. */
const _tipos = {}; let _claveActual = '';
function _llaveTipo(clave) { return 'df-tipo-vela-v1' + (clave ? ':' + clave : ''); }
function _cargaTipo(clave) { try { const t = localStorage.getItem(_llaveTipo(clave)); if (t) return t; } catch (_) {} return 'velas'; }
export function usarSeccionTipo(clave) { _claveActual = clave || ''; if (!(_claveActual in _tipos)) _tipos[_claveActual] = _cargaTipo(_claveActual); }
export function tipoVela() { return _tipos[_claveActual] || 'velas'; }
export function setTipoVela(t) { _tipos[_claveActual] = t || 'velas'; try { localStorage.setItem(_llaveTipo(_claveActual), _tipos[_claveActual]); } catch (_) {} }
/* Adaptador para el botón de las velitas (botonTipo de velas-replay.js) en una sección canvas: { tipo, cambiarTipo }.
   La sección pasa su `clave` para que su tipo sea independiente del de las demás. */
export function tipoCanvas(redibujar, clave) { if (clave != null) usarSeccionTipo(clave); return { get tipo() { return tipoVela(); }, cambiarTipo(t) { setTipoVela(t); try { redibujar && redibujar(); } catch (_) {} } }; }
const _velSeq = new WeakMap();
function seqDe(g, x) { let q = _velSeq.get(g); if (!q || (q.pts.length && x < q.pts[q.pts.length - 1].x)) { q = { pts: [], prev: null }; _velSeq.set(g, q); } return q; }
export function pintarVela(g, x, w, yO, yC, yH, yL, sube, lwMecha) {
  const R = res(), t = tipoVela() === 'renko' ? 'velas' : tipoVela();
  if (t === 'ha') {   // Heikin Ashi en el espacio de coordenadas (la escala es lineal: mismas medias)
    const q = seqDe(g, x); const p = q.prev;
    const hc = (yO + yH + yL + yC) / 4, ho = p ? (p.o + p.c) / 2 : (yO + yC) / 2, hh = Math.min(yH, ho, hc), hl = Math.max(yL, ho, hc);
    q.prev = { o: ho, c: hc }; q.pts.push({ x });
    return pintarCuerpo(g, R, x, w, ho, hc, hh, hl, hc <= ho, lwMecha, false);
  }
  if (t === 'velas') return pintarCuerpo(g, R, x, w, yO, yC, yH, yL, sube, lwMecha, false);
  if (t === 'huecas') return pintarCuerpo(g, R, x, w, yO, yC, yH, yL, sube, lwMecha, true);
  if (t === 'barras') {
    const col = sube ? (R.mechaOn ? R.mechaUp : R.up) : (R.mechaOn ? R.mechaDn : R.dn); const hw = Math.max(2, w / 2);
    g.strokeStyle = col; g.lineWidth = Math.max(1, Math.min(2, w / 4)); g.beginPath(); g.moveTo(x, yH); g.lineTo(x, yL); g.moveTo(x - hw, yO); g.lineTo(x, yO); g.moveTo(x, yC); g.lineTo(x + hw, yC); g.stroke(); return;
  }
  const q = seqDe(g, x); q.pts.push({ x, w, yO, yC, yH, yL, sube });   // tipos de línea: se trazan en cerrarVelas
}
function pintarCuerpo(g, R, x, w, yO, yC, yH, yL, sube, lwMecha, hueca) {
  const top = Math.min(yO, yC), h = Math.max(1, Math.abs(yC - yO));
  if (R.mechaOn) { g.strokeStyle = sube ? R.mechaUp : R.mechaDn; g.lineWidth = lwMecha || 1; g.beginPath(); g.moveTo(x, yH); g.lineTo(x, yL); g.stroke(); }
  if (hueca) { g.fillStyle = '#05070a'; g.fillRect(x - w / 2, top, w, h); g.strokeStyle = sube ? R.up : R.dn; g.lineWidth = 1; g.strokeRect(x - w / 2 + .5, top + .5, Math.max(0, w - 1), Math.max(0, h - 1)); return; }
  if (R.cuerpoOn) { g.fillStyle = sube ? R.up : R.dn; g.fillRect(x - w / 2, top, w, h); }
  if (R.bordeOn && w >= 2) { g.strokeStyle = sube ? R.bordeUp : R.bordeDn; g.lineWidth = 1; g.strokeRect(x - w / 2 + .5, top + .5, Math.max(0, w - 1), Math.max(0, h - 1)); }
}
/* Cierra la secuencia de velas de este frame: traza los tipos de línea. yBase = fondo del área de precios (para área/columnas). */
export function cerrarVelas(g, yBase) {
  const q = _velSeq.get(g); _velSeq.delete(g); if (!q || !q.pts.length) return;
  const t = tipoVela(), R = res(), P = q.pts; if (!P[0] || P[0].yC == null) return;   // velas/HA/barras ya se pintaron
  const ORO = '#E8B84B', yb = yBase != null ? yBase : Math.max(...P.map((p) => p.yL)) + 24;
  const trazo = (pts, k, escalon) => { g.beginPath(); pts.forEach((p, i) => { const y = p[k]; if (!i) g.moveTo(p.x, y); else if (escalon) { g.lineTo(p.x, pts[i - 1][k]); g.lineTo(p.x, y); } else g.lineTo(p.x, y); }); };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (t === 'columnas') { P.forEach((p) => { g.fillStyle = p.sube ? R.up : R.dn; g.globalAlpha = .85; g.fillRect(p.x - p.w / 2, Math.min(p.yC, yb), p.w, Math.abs(yb - p.yC)); }); g.restore(); return; }
  if (t === 'hlc') {
    g.fillStyle = 'rgba(232,184,75,.22)'; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p.x, p.yH) : g.moveTo(p.x, p.yH)); for (let i = P.length - 1; i >= 0; i--) g.lineTo(P[i].x, P[i].yL); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(232,184,75,.55)'; g.lineWidth = 1; trazo(P, 'yH'); g.stroke(); trazo(P, 'yL'); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; trazo(P, 'yC'); g.stroke(); g.restore(); return;
  }
  if (t === 'area') { const top = Math.min(...P.map((p) => p.yC)); const gr = g.createLinearGradient(0, top, 0, yb); gr.addColorStop(0, 'rgba(232,184,75,.35)'); gr.addColorStop(1, 'rgba(232,184,75,.02)'); trazo(P, 'yC'); g.lineTo(P[P.length - 1].x, yb); g.lineTo(P[0].x, yb); g.closePath(); g.fillStyle = gr; g.fill(); }
  if (t === 'base') {
    const yB = P[Math.max(0, P.length - 160)].yC;
    const mitad = (arriba) => { g.save(); g.beginPath(); if (arriba) g.rect(-1e5, -1e5, 2e5, 1e5 + yB); else g.rect(-1e5, yB, 2e5, 1e5); g.clip(); trazo(P, 'yC'); g.lineTo(P[P.length - 1].x, yB); g.lineTo(P[0].x, yB); g.closePath(); g.fillStyle = arriba ? 'rgba(46,232,106,.25)' : 'rgba(255,91,110,.25)'; g.fill(); g.strokeStyle = arriba ? R.up : R.dn; g.lineWidth = 2; trazo(P, 'yC'); g.stroke(); g.restore(); };
    mitad(true); mitad(false); g.strokeStyle = '#5c6672'; g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.moveTo(P[0].x, yB); g.lineTo(P[P.length - 1].x, yB); g.stroke(); g.setLineDash([]); g.restore(); return;
  }
  g.strokeStyle = ORO; g.lineWidth = 2; trazo(P, 'yC', t === 'escalon'); g.stroke();
  if (t === 'marcadores') { g.fillStyle = ORO; P.forEach((p) => { g.beginPath(); g.arc(p.x, p.yC, 2.5, 0, Math.PI * 2); g.fill(); }); }
  g.restore();
}
/* Cuadrícula uniforme para canvas propio: nH franjas horizontales y verticales cada 'cadaX' px (o en 'xs'). */
export function pintarGrid(g, x1, y1, o) {
  const R = res(), nH = (o && o.nH) || 6, cada = (o && o.cadaX) || 90;
  g.save(); g.lineWidth = 1; g.setLineDash([]);
  if (R.gridHOn) { g.strokeStyle = R.gridH; for (let i = 1; i < nH; i++) { const y = Math.round(y1 / nH * i) + .5; g.beginPath(); g.moveTo(0, y); g.lineTo(x1, y); g.stroke(); } }
  if (R.gridVOn) { g.strokeStyle = R.gridV; const xs = (o && o.xs) || null;
    if (xs) xs.forEach((x) => { if (x <= 0 || x >= x1) return; const xx = Math.round(x) + .5; g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, y1); g.stroke(); });
    else for (let x = cada; x < x1; x += cada) { const xx = Math.round(x) + .5; g.beginPath(); g.moveTo(xx, 0); g.lineTo(xx, y1); g.stroke(); } }
  g.restore();
}

function tipoEfectivo(e) { const t = _pref.velas.tipo || 'velas'; return (e && e.tipos && e.tipos.includes(t)) ? t : 'velas'; }
function aplicarEntry(e) {
  try { if (e.getChart) { const ch = e.getChart(); if (ch) aplicarLC(ch, e.getSeries ? e.getSeries() : null, e.caps); } } catch (_) {}
  try { if (e.onCambio) e.onCambio(res()); } catch (_) {}
}
function aplicarTodos(tipoCambio) {
  _res = null;
  _reg.forEach((e) => { if (!e.host || !e.host.isConnected) return; aplicarEntry(e); if (tipoCambio && e.onTipo) { try { e.onTipo(tipoEfectivo(e)); } catch (_) {} } });
  try { window.dispatchEvent(new CustomEvent('df-ajustes-grafica', { detail: res() })); } catch (_) {}
}

/* Monta el botón ⚙ en la esquina superior derecha del host y registra la gráfica. Idempotente por host. */
export function montarAjustes(o) {
  const host = o && o.host; if (!host) return null;
  inyectarCSS();
  try { if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; } catch (_) {}
  let e = _byHost.get(host);
  if (!e) { e = { id: 'ajg' + (++_seq), host }; _byHost.set(host, e); _reg.set(e.id, e); }
  e.getChart = o.getChart || null; e.getSeries = o.getSeries || null; e.caps = Object.assign({ grid: true, cursor: true }, o.caps || {});
  e.tipos = Array.isArray(o.tipos) && o.tipos.length > 1 ? o.tipos.slice() : null; e.onTipo = o.onTipo || null; e.onCambio = o.onCambio || null; e.getLang = o.getLang || null;
  let btn = host.querySelector(':scope > .ajg-btn');
  if (!btn) { btn = document.createElement('button'); btn.className = 'ajg-btn'; btn.type = 'button'; btn.innerHTML = GEAR; host.appendChild(btn); }
  btn.title = tx(e, 'titulo'); e.btn = btn;
  if (o.estilo) Object.assign(btn.style, o.estilo);   // p. ej. Confluence lo mueve a la divisoria
  ['mousedown', 'pointerdown', 'touchstart', 'dblclick', 'contextmenu'].forEach((ev) => btn.addEventListener(ev, (x) => { x.stopPropagation(); }));
  btn.onclick = (x) => { x.stopPropagation(); x.preventDefault(); abrir(e); };
  // Puño cerrado (grabbing) mientras se arrastra la grafica, igual en TODAS las secciones (Smart Pools, Liquidity y
  // Footprint ya lo hacen por su cuenta: caps.grabbing:false). Solo cuando el cursor era la cruz/por defecto: no pisa
  // los ejes (ns/ew-resize), los dibujos (grab) ni el lienzo de la barra de dibujo (.nv-cvh) mientras se traza.
  if (e.caps.grabbing !== false && !host.dataset.ajgGrab) {
    host.dataset.ajgGrab = '1';
    host.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0) return; const t = ev.target; if (!t || !t.closest) return;
      if (t.closest('.ajg-btn,button,input,select,textarea,a,[contenteditable]') || (t.classList && t.classList.contains('nv-cvh'))) return;
      let c = ''; try { c = getComputedStyle(t).cursor; } catch (_) {}
      if (c && c !== 'crosshair' && c !== 'default' && c !== 'auto' && c !== 'none') return;
      host.classList.add('ajg-grabbing'); _grabHost = host;
    });
    if (!_grabWin) { _grabWin = true; const fin = () => { if (_grabHost) { _grabHost.classList.remove('ajg-grabbing'); _grabHost = null; } }; window.addEventListener('pointerup', fin, true); window.addEventListener('pointercancel', fin, true); window.addEventListener('blur', fin); }
  }
  aplicarEntry(e);
  if (e.onTipo && tipoEfectivo(e) !== 'velas') setTimeout(() => { try { e.onTipo(tipoEfectivo(e)); } catch (_) {} }, 0);
  return { aplicar: () => aplicarEntry(e), destruir: () => { _reg.delete(e.id); try { btn.remove(); } catch (_) {} }, entry: e };
}
/* Cambia el tipo de vela desde fuera (p. ej. el boton HA de la cabecera de Confluence), para que el popup y el
   boton digan lo mismo. Avisa a todas las graficas registradas que soporten ese tipo. */
export function setTipo(t) { if (!t || _pref.velas.tipo === t) return; _pref.velas.tipo = t; guardar(); aplicarTodos(true); if (_pop) render(); }
export function restablecer(parte) {
  const d = PREF_DEF();
  if (parte === 'velas') _pref.velas = d.velas; else if (parte === 'lienzo') _pref.lienzo = d.lienzo; else _pref = d;
  guardar(); aplicarTodos(true);
}

/* ───────────────────────── idioma ───────────────────────── */
// INGLÉS por defecto en toda la plataforma. Solo español si la sección lo pide explícitamente con getLang()==='es'
// (p. ej. cuando el usuario cambió esa sección a español). Antes caía al idioma del navegador y salía en español.
function lang(e) { try { const l = e && e.getLang ? e.getLang() : null; if (l) return l === 'es' ? 'es' : 'en'; } catch (_) {} return 'en'; }
function tx(e, k) { return (I18N[lang(e)] || I18N.en)[k] || k; }

/* ───────────────────────── popup ───────────────────────── */
function abrir(e) {
  cerrar(); _entryAbierta = e;
  const bd = document.createElement('div'); bd.className = 'ajg-bd'; bd.addEventListener('mousedown', (x) => { if (x.target === bd) cerrar(); });
  const p = document.createElement('div'); p.className = 'ajg-pop'; p.addEventListener('mousedown', (x) => x.stopPropagation());
  bd.appendChild(p); document.body.appendChild(bd); _pop = bd;
  render();
  document.addEventListener('keydown', onEsc, true);
  // Si la sección se cierra con el popup abierto (el host desaparece del DOM), el popup se cierra solo.
  clearInterval(_watch); _watch = setInterval(() => { if (!_entryAbierta || !_entryAbierta.host || !_entryAbierta.host.isConnected) cerrar(); }, 400);
}
let _watch = null;
function onEsc(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); cerrar(); } }
export function cerrar() { clearInterval(_watch); _watch = null; if (_pop) { _pop.remove(); _pop = null; } _entryAbierta = null; cerrarPaleta(); document.removeEventListener('keydown', onEsc, true); }

function render() {
  if (!_pop || !_entryAbierta) return; const e = _entryAbierta, p = _pop.querySelector('.ajg-pop'), L = (k) => tx(e, k);
  const tabs = [['velas', IC_VELAS, L('velas')], ['lienzo', IC_LIENZO, L('lienzo')]];
  p.innerHTML = `
    <div class="ajg-h"><b>${L('titulo')}</b><button class="ajg-x" data-a="x" title="${L('listo')}">✕</button></div>
    <div class="ajg-body">
      <div class="ajg-rail">${tabs.map(([k, ic, n]) => `<button class="ajg-tab ${_tab === k ? 'on' : ''}" data-tab="${k}">${ic}<span>${n}</span></button>`).join('')}</div>
      <div class="ajg-panel">${_tab === 'velas' ? panelVelas(e) : panelLienzo(e)}</div>
    </div>
    <div class="ajg-f"><button class="ajg-b ghost" data-a="reset">${L('reset')}</button><button class="ajg-b" data-a="x">${L('listo')}</button></div>`;
  p.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { _tab = b.dataset.tab; cerrarPaleta(); render(); });
  p.querySelectorAll('[data-a="x"]').forEach((b) => b.onclick = cerrar);
  const rs = p.querySelector('[data-a="reset"]'); if (rs) rs.onclick = () => { restablecer(_tab); render(); };
  p.querySelectorAll('[data-tipo]').forEach((b) => b.onclick = () => { _pref.velas.tipo = b.dataset.tipo; guardar(); aplicarTodos(true); render(); });
  p.querySelectorAll('[data-tgl]').forEach((b) => b.onclick = () => { const o = ruta(b.dataset.tgl); o.on = !activo(o) ? true : false; if (o.on && !(o.op > 0)) o.op = 100; guardar(); aplicarTodos(false); render(); });
  p.querySelectorAll('[data-sw]').forEach((b) => b.onclick = (x) => { x.stopPropagation(); abrirPaleta(b, b.dataset.sw, b.dataset.k); });
  p.querySelectorAll('[data-op]').forEach((s) => { const o = ruta(s.dataset.op); const val = s.nextElementSibling; s.oninput = () => { o.op = +s.value; if (o.op > 0 && o.on === false) o.on = true; if (val) val.textContent = o.op + '%'; guardar(); aplicarTodos(false); const tg = p.querySelector('[data-tgl="' + s.dataset.op + '"]'); if (tg) tg.classList.toggle('on', activo(o)); }; });
}
function ruta(path) { return path.split('.').reduce((a, k) => a[k], _pref); }
function filaColor(e, path, nombre, dos) {
  const o = ruta(path), L = (k) => tx(e, k), on = activo(o);
  const sw = (k, col, lbl) => `<button class="ajg-sw" data-sw="${path}" data-k="${k}" title="${lbl}" style="background:${col}"></button>`;
  return `<div class="ajg-row">
    <button class="ajg-tgl ${on ? 'on' : ''}" data-tgl="${path}" title="${nombre}"><i></i></button>
    <span class="ajg-lbl">${nombre}</span>
    <span class="ajg-sws">${dos ? sw('up', o.up, L('alc')) + sw('dn', o.dn, L('baj')) : sw('color', o.color, nombre)}</span>
    <span class="ajg-sld"><input type="range" min="0" max="100" step="5" value="${o.op}" data-op="${path}"><em>${o.op}%</em></span>
  </div>`;
}
function filaSinToggle(e, path, nombre) {
  const o = ruta(path);
  return `<div class="ajg-row"><span class="ajg-tgl-ph"></span><span class="ajg-lbl">${nombre}</span>
    <span class="ajg-sws"><button class="ajg-sw" data-sw="${path}" data-k="color" title="${nombre}" style="background:${o.color}"></button></span>
    <span class="ajg-sld"><input type="range" min="0" max="100" step="5" value="${o.op}" data-op="${path}"><em>${o.op}%</em></span></div>`;
}
function panelVelas(e) {
  const L = (k) => tx(e, k); let h = '';
  if (e.tipos) { const cur = tipoEfectivo(e), nom = { velas: L('tVelas'), ha: L('tHa'), linea: L('tLinea'), barras: L('tBarras'), huecas: L('tHuecas'), marcadores: L('tMarc'), escalon: L('tEscalon'), area: L('tArea'), base: L('tBase'), hlc: L('tHlc'), columnas: L('tCol'), renko: L('tRenko') };
    h += `<div class="ajg-t">${L('tipo')}</div><div class="ajg-seg">${e.tipos.map((t) => `<button class="${cur === t ? 'on' : ''}" data-tipo="${t}">${nom[t] || t}</button>`).join('')}</div>`; }
  h += `<div class="ajg-t">${L('colores')}</div>`;
  h += filaColor(e, 'velas.cuerpo', L('cuerpo'), true) + filaColor(e, 'velas.borde', L('borde'), true) + filaColor(e, 'velas.mecha', L('mecha'), true);
  h += `<div class="ajg-hint">${L('hueca')}</div>`;
  return h;
}
function panelLienzo(e) {
  const L = (k) => tx(e, k); let h = `<div class="ajg-t">${L('cuad')}</div>`;
  if (e.caps && e.caps.grid === false) h += `<div class="ajg-hint">${L('sinGrid')}</div>`;
  else h += filaColor(e, 'lienzo.gridV', L('vert'), false) + filaColor(e, 'lienzo.gridH', L('horz'), false);
  h += `<div class="ajg-t">${L('cursor')}</div>` + filaSinToggle(e, 'lienzo.cursor', L('lcursor'));
  return h;
}

/* paleta de colores (propia): 16 swatches de marca + color libre */
function abrirPaleta(ancla, path, k) {
  cerrarPaleta(); const o = ruta(path), cur = o[k], e = _entryAbierta;
  const pal = document.createElement('div'); pal.className = 'ajg-pal';
  pal.innerHTML = PALETA.map((c) => `<button class="ajg-pc ${String(cur).toLowerCase() === c.toLowerCase() ? 'on' : ''}" data-c="${c}" style="background:${c}"></button>`).join('') +
    `<label class="ajg-custom" title="${tx(e, 'otro')}"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(cur) ? cur : '#ffffff'}"><span>+</span></label>`;
  pal.addEventListener('mousedown', (x) => x.stopPropagation());
  document.body.appendChild(pal); _paleta = pal;
  const r = ancla.getBoundingClientRect(); pal.style.left = Math.max(8, Math.min(window.innerWidth - 232, r.left - 100)) + 'px'; pal.style.top = (r.bottom + 6) + 'px';
  const set = (c) => { o[k] = c; if (o.on === false) { o.on = true; if (!(o.op > 0)) o.op = 100; } guardar(); aplicarTodos(false); ancla.style.background = c; pal.querySelectorAll('.ajg-pc').forEach((b) => b.classList.toggle('on', b.dataset.c.toLowerCase() === c.toLowerCase())); const tg = _pop && _pop.querySelector('[data-tgl="' + path + '"]'); if (tg) tg.classList.add('on'); };
  pal.querySelectorAll('.ajg-pc').forEach((b) => b.onclick = () => { set(b.dataset.c); cerrarPaleta(); });
  const inp = pal.querySelector('input[type=color]'); inp.oninput = () => set(inp.value);
  setTimeout(() => document.addEventListener('mousedown', cerrarPaletaDoc, true), 0);
}
function cerrarPaletaDoc(ev) { if (_paleta && !_paleta.contains(ev.target)) cerrarPaleta(); }
function cerrarPaleta() { if (_paleta) { _paleta.remove(); _paleta = null; } document.removeEventListener('mousedown', cerrarPaletaDoc, true); }

/* ───────────────────────── estilos (marca propia) ───────────────────────── */
let _css = false;
function inyectarCSS() {
  if (_css) return; _css = true;
  const st = document.createElement('style'); st.id = 'ajg-css';
  st.textContent = `
  .ajg-btn{position:absolute;top:8px;right:8px;z-index:30;width:30px;height:30px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:rgba(13,17,24,.86);color:#aeb9c6;display:grid;place-items:center;cursor:pointer;padding:0;box-shadow:0 4px 12px rgba(0,0,0,.45);transition:color .15s,border-color .15s,transform .15s;backdrop-filter:blur(2px)}
  .ajg-btn:hover{color:#E8B84B;border-color:rgba(232,184,75,.6);transform:rotate(25deg)}
  .ajg-grabbing, .ajg-grabbing *{cursor:grabbing !important}
  .ajg-bd{position:fixed;inset:0;z-index:10060;background:rgba(3,5,8,.55);display:flex;align-items:center;justify-content:center;padding:16px;animation:ajgIn .16s ease}
  @keyframes ajgIn{from{opacity:0}to{opacity:1}}
  .ajg-pop{width:min(620px,96vw);max-height:min(82vh,640px);display:flex;flex-direction:column;border-radius:18px;border:1px solid #2b3139;background:linear-gradient(180deg,#0f151d,#090d13);box-shadow:0 30px 80px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.05);color:#e8ecf1;font-family:'Plus Jakarta Sans',system-ui,sans-serif;overflow:hidden;transform:translateY(6px);animation:ajgUp .18s ease forwards}
  @keyframes ajgUp{to{transform:translateY(0)}}
  .ajg-h{display:flex;align-items:center;gap:10px;padding:14px 16px 12px;border-bottom:1px solid #1b222c}
  .ajg-h b{flex:1;font:800 15px 'Chakra Petch',sans-serif;color:#eef4fb;letter-spacing:.02em}
  .ajg-x{width:30px;height:30px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;cursor:pointer;font-size:13px}
  .ajg-x:hover{border-color:#C9A84B;color:#E8B84B}
  .ajg-body{display:flex;min-height:0;flex:1 1 auto}
  .ajg-rail{flex:0 0 150px;border-right:1px solid #1b222c;padding:10px 8px;display:flex;flex-direction:column;gap:4px;background:rgba(0,0,0,.18)}
  .ajg-tab{display:flex;align-items:center;gap:9px;height:38px;padding:0 11px;border-radius:10px;border:1px solid transparent;background:transparent;color:#aeb9c6;cursor:pointer;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;text-align:left}
  .ajg-tab:hover{background:rgba(255,255,255,.04);color:#eaf0f6}
  .ajg-tab.on{background:rgba(232,184,75,.12);border-color:rgba(232,184,75,.4);color:#E8B84B}
  .ajg-panel{flex:1 1 auto;min-width:0;overflow:auto;padding:12px 16px 14px;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .ajg-panel::-webkit-scrollbar{width:8px}.ajg-panel::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .ajg-t{font:800 9.5px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#7d8794;margin:10px 0 8px}
  .ajg-t:first-child{margin-top:2px}
  .ajg-row{display:grid;grid-template-columns:38px 1fr auto 1fr;align-items:center;gap:10px;padding:7px 0;border-bottom:1px dashed rgba(255,255,255,.05)}
  .ajg-row:last-of-type{border-bottom:0}
  .ajg-lbl{font:600 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;color:#cdd7e2;white-space:nowrap}
  .ajg-tgl{width:38px;height:22px;border-radius:12px;border:1px solid #2b3139;background:#12161c;cursor:pointer;position:relative;padding:0}
  .ajg-tgl i{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#8b95a1;transition:left .14s,background .14s}
  .ajg-tgl.on{background:rgba(232,184,75,.22);border-color:rgba(232,184,75,.5)}.ajg-tgl.on i{left:18px;background:#E8B84B}
  .ajg-tgl-ph{width:38px;height:22px}
  .ajg-sws{display:inline-flex;gap:6px}
  .ajg-sw{width:26px;height:26px;border-radius:8px;border:2px solid rgba(255,255,255,.18);cursor:pointer;padding:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.4)}
  .ajg-sw:hover{border-color:#fff}
  .ajg-sld{display:inline-flex;align-items:center;gap:8px;min-width:120px}
  .ajg-sld input{-webkit-appearance:none;appearance:none;flex:1 1 auto;min-width:70px;height:4px;border-radius:3px;background:#2b3139;outline:none;cursor:pointer}
  .ajg-sld input::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:15px;height:15px;border-radius:50%;background:#E8B84B;border:2px solid #0b0f15;cursor:grab}
  .ajg-sld input::-moz-range-thumb{width:15px;height:15px;border-radius:50%;background:#E8B84B;border:2px solid #0b0f15;cursor:grab}
  .ajg-sld em{font:700 11px 'IBM Plex Mono',monospace;color:#9aa7b5;font-style:normal;width:36px;text-align:right}
  .ajg-seg{display:flex;gap:6px;margin:0 0 6px;flex-wrap:wrap}
  .ajg-seg button{height:30px;padding:0 12px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;cursor:pointer;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif}
  .ajg-seg button:hover{border-color:#C9A84B}.ajg-seg button.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .ajg-hint{font:500 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#7d8794;margin:8px 0 2px;line-height:1.4}
  .ajg-f{display:flex;justify-content:flex-end;gap:8px;padding:11px 16px;border-top:1px solid #1b222c}
  .ajg-b{height:34px;padding:0 16px;border-radius:9px;border:1px solid #c79426;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .ajg-b.ghost{background:#12161c;color:#cdd7e2;border-color:#2b3139}.ajg-b.ghost:hover{border-color:#C9A84B;color:#E8B84B}
  .ajg-pal{position:fixed;z-index:10070;width:224px;display:grid;grid-template-columns:repeat(8,1fr);gap:6px;padding:9px;border-radius:12px;border:1px solid #2b3139;background:#0d1117;box-shadow:0 18px 44px rgba(0,0,0,.6)}
  .ajg-pc{width:100%;aspect-ratio:1/1;border-radius:6px;border:2px solid transparent;cursor:pointer;padding:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.4)}
  .ajg-pc:hover{border-color:rgba(255,255,255,.7)}.ajg-pc.on{border-color:#fff}
  .ajg-custom{position:relative;width:100%;aspect-ratio:1/1;border-radius:6px;border:2px dashed #3a4654;display:grid;place-items:center;color:#9aa7b5;font:800 14px 'Plus Jakarta Sans',sans-serif;cursor:pointer;overflow:hidden}
  .ajg-custom input{position:absolute;inset:0;opacity:0;cursor:pointer;width:100%;height:100%}
  @media(max-width:560px){.ajg-rail{flex-basis:54px}.ajg-tab span{display:none}.ajg-tab{justify-content:center;padding:0}.ajg-row{grid-template-columns:38px 1fr auto;gap:8px}.ajg-sld{grid-column:2/4}}
  `;
  document.head.appendChild(st);
}
