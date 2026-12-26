/* assets/js/signals/grafica-senal.js — Grafica de UNA señal, embebida en la ventana "View full signal".
   A secas: velas de 5 o 15 m (segun el analista) del activo y la operacion pintada con la herramienta de posicion larga/corta DE LA
   CASA (niveles/barra.js + dibujo.js, las mismas de Chart, Smart Pools, Reaction, Strendbot). Sin
   indicadores, sin lista de seguimiento, sin barra de herramientas visible. No se persiste nada:
   la posicion se marca `_replay` (efimera, como las del bar replay) y la seccion es 'signals'.
   Librería: la lightweight-charts local de la plataforma. Ejes: precio.js (uniformes). */
import { montarBarra } from '../niveles/barra.js?v=77';
import { N } from '../niveles/estado.js?v=1';
import { EJE_LC, formatoLC } from '../precio.js?v=3';

const LIB = new URL('../../../modules/trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = () => rej(new Error('chart lib')); document.head.appendChild(s); }); }

/* Geometria para la barra: copia de geoBar() de Chart (precio <-> pixel, vela <-> pixel). */
function geoDe(chart, serie, body, nV) {
  if (!chart || !serie || !body || !nV) return null;
  let ts; try { ts = chart.timeScale(); } catch (_) { return null; }
  const W = body.clientWidth, H = body.clientHeight;
  let x1; try { x1 = ts.width(); } catch (_) { x1 = W; } if (!(x1 > 0)) x1 = W;
  let y1 = H; try { const pn = chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) { y1 = H; } if (!(y1 > 0)) y1 = H;
  let vr; try { vr = ts.getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return null;
  const iA = Math.max(0, Math.min(nV - 1, Math.ceil(vr.from))), iB = Math.max(0, Math.min(nV - 1, iA + 1));
  let paso, b; const xA = ts.logicalToCoordinate(iA), xB = ts.logicalToCoordinate(iB);
  if (xA == null || xB == null || iB === iA) { paso = (ts.options().barSpacing) || 7; b = (xA != null) ? xA - paso * iA : 0; } else { paso = (xB - xA) / (iB - iA); b = xA - paso * iA; }
  if (!(paso > 0)) paso = 7;
  const pri = 0.5 - b / paso, ancho = x1 / paso, fin = pri + ancho;
  const pMax = serie.coordinateToPrice(0), pMin = serie.coordinateToPrice(y1);
  if (pMax == null || pMin == null) return null;
  const Y = (pp) => { const c = serie.priceToCoordinate(pp); return (c == null) ? (y1 * (pMax - pp) / ((pMax - pMin) || 1)) : c; };
  return { W, H, x1, y1, pMin, pMax, Y, ancho, paso, fin };
}

/* host: caja (position:relative) donde va la grafica. s: { sym:'BTCUSDT', lado:'Long'|'Short', t(ms), e, tp, sl }.
   Devuelve { destruir }. */
export async function montarGraficaSenal(host, s, opts = {}) {
  const LC = await lib();
  host.innerHTML = ''; host.style.position = 'relative';
  const cv = document.createElement('div'); cv.style.cssText = 'position:absolute;inset:0'; host.appendChild(cv);
  const chart = LC.createChart(cv, Object.assign({}, EJE_LC(), {
    width: host.clientWidth, height: host.clientHeight, autoSize: true,
    grid: { vertLines: { visible: false }, horzLines: { visible: true, color: 'rgba(255,255,255,.05)' } },
    crosshair: { mode: 0 }, handleScroll: true, handleScale: true,
    localization: { locale: 'en' }
  }));
  const serie = chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e', priceLineVisible: true, lastValueVisible: true });
  try { serie.applyOptions({ priceFormat: formatoLC(s.e) }); } catch (_) {}
  // Aire arriba y abajo para que entren el stop y el objetivo de la caja (las capas de contexto no entran en la escala).
  try { chart.priceScale('right').applyOptions({ scaleMargins: { top: 0.18, bottom: 0.18 } }); } catch (_) {}


  /* Velas: desde 60 antes de la señal hasta ahora (15 m), por Binance (el shim lo enruta al espejo). */
  const IV = s.iv === '5m' ? '5m' : '15m'; const VELA = (IV === '5m' ? 5 : 15) * 60 * 1000; // Ventana de velas: señal VIVA = las ultimas 260 velas (casi un dia en 5 m), se publicara cuando se publicara; resuelta = 60 velas antes de la señal.
  const desde = (s.vivo || s.viva || !s.hasta) ? Math.min(s.t - 60 * VELA, Date.now() - 260 * VELA) : s.t - 60 * VELA;
  // Señal ya resuelta (s.hasta = cuando toco objetivo o stop): se enseña hasta un rato despues de resolverse, sin vela en vivo.
  const hasta = s.hasta ? s.hasta + 30 * VELA : Date.now();
  let velas = [];
  // Velas ya en memoria (el analista las acaba de leer): la ventana abre al instante, sin volver a pedirlas.
  if (Array.isArray(s.velas) && s.velas.length) { for (const x of s.velas) { if (+x[0] < desde || +x[0] > hasta) continue; velas.push({ time: Math.floor(+x[0] / 1000), open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }); } }
  try {
    let start = velas.length ? velas[velas.length - 1].time * 1000 + VELA : desde;
    for (let n = 0; n < 6 && start < hasta; n++) {
      const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(s.sym)}&interval=${IV}&startTime=${start}&limit=1000`);
      if (!r.ok) throw new Error('klines ' + r.status);
      const d = await r.json(); if (!d.length) break;
      for (const x of d) { if (+x[0] > hasta) break; velas.push({ time: Math.floor(+x[0] / 1000), open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }); }
      start = +d[d.length - 1][0] + VELA; if (d.length < 1000) break;
    }
  } catch (e) { host.innerHTML = `<div style="position:absolute;inset:0;display:grid;place-items:center;font:11px 'IBM Plex Mono',monospace;color:#8a93a0;text-align:center;padding:16px">Market data could not be loaded.<br>${String(e.message || e)}</div>`; return { destruir() {} }; }
  if (!velas.length) { host.innerHTML = `<div style="position:absolute;inset:0;display:grid;place-items:center;font:11px 'IBM Plex Mono',monospace;color:#8a93a0">No market data.</div>`; return { destruir() {} }; }
  serie.setData(velas);
  // La propia señal (entrada, stop, objetivo) si entra en la escala: una linea invisible con esos tres precios sobre las ultimas velas.
  try { if (!s.sinPosicion && s.e && s.sl && s.tp && velas.length > 3) { const inv = chart.addSeries(LC.LineSeries, { color: 'rgba(0,0,0,0)', lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false }); const n = velas.length; const vals = [s.sl, s.e, s.tp].concat((s.otras || []).flatMap((o) => [o.sl, o.tp])); const lo = Math.min(...vals), hi = Math.max(...vals); inv.setData([{ time: velas[n - 3].time, value: lo }, { time: velas[n - 2].time, value: s.e }, { time: velas[n - 1].time, value: hi }]); } } catch (_) {}
  /* Marcas del analisis (ventana Ver analisis): zonas, lineas y etiquetas de la estructura en la que se apoya la entrada.
     Se pintan con series de la propia libreria, debajo de las velas, sin tocar la herramienta de posicion. */
  const ES = s.lang === 'es'; const tx = (t) => (t && typeof t === 'object') ? (ES ? t.es : t.en) : (t || '');
  const marcadores = []; const t0 = velas[0].time;
  (s.marcas || []).forEach((m) => {
    try {
      if (m.tipo === 'zona') {
        const d0 = Math.max(t0, Math.floor(m.desde / 1000)); const d1 = m.hasta ? Math.floor(m.hasta / 1000) : Infinity; const pts = velas.filter((v) => v.time >= d0 && v.time <= d1).map((v) => ({ time: v.time, value: m.hi }));
        if (!pts.length) return;
        // Sin 'hasta', la zona nace a la izquierda y se proyecta hacia la derecha sin cortarse (huecos, bloques); con 'hasta' es una caja cerrada (sesiones).
        if (!m.hasta) { const paso = VELA / 1000; let tt = velas[velas.length - 1].time; for (let n = 1; n <= 400; n++) { tt += paso; pts.push({ time: tt, value: m.hi }); } }
        const z = chart.addSeries(LC.BaselineSeries, { baseValue: { type: 'price', price: m.lo }, topLineColor: `rgba(${m.color},.9)`, topFillColor1: `rgba(${m.color},${m.alfa != null ? m.alfa : .22})`, topFillColor2: `rgba(${m.color},${m.alfa != null ? m.alfa : .22})`, bottomLineColor: 'transparent', bottomFillColor1: 'transparent', bottomFillColor2: 'transparent', lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
        z.setData(pts);
        const z2 = chart.addSeries(LC.LineSeries, { color: `rgba(${m.color},.9)`, lineWidth: 1, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
        z2.setData(pts.map((x) => ({ time: x.time, value: m.lo })));
      } else if (m.tipo === 'serie') {
        const l = chart.addSeries(LC.LineSeries, { color: m.color, lineWidth: m.ancho || 1, lineStyle: m.punteada ? 2 : 0, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, autoscaleInfoProvider: () => null });
        l.setData(m.pts.map(([t, v]) => ({ time: Math.floor(t / 1000), value: v })).filter((x, i2, arr) => x.time >= t0 && (i2 === 0 || x.time > arr[i2 - 1].time)));
      } else if (m.tipo === 'leyenda') { /* solo leyenda */
      } else if (m.tipo === 'marca') {
        if (Math.floor(m.t / 1000) < t0) return; marcadores.push({ time: Math.floor(m.t / 1000), position: m.pos === 'above' ? 'aboveBar' : 'belowBar', color: m.color, shape: m.pos === 'above' ? 'arrowDown' : 'arrowUp', text: tx(m.texto) });
      }
    } catch (e) { console.warn('[grafica-senal] marca', e); }
  });
  if (s.disparo != null) {
    try { serie.createPriceLine({ price: s.disparo, color: '#e8b84b', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: ES ? 'Disparo' : 'Trigger' }); } catch (_) {}
  }
  if (marcadores.length) { try { if (LC.createSeriesMarkers) LC.createSeriesMarkers(serie, marcadores.sort((a, b) => a.time - b.time)); else if (serie.setMarkers) serie.setMarkers(marcadores.sort((a, b) => a.time - b.time)); } catch (_) {} }
  // Vista: en la ventana viva se deja aire a la derecha para que la caja de la posicion no se pegue al eje de precios.
  const delanteV = s.vivo || s.viva || !s.hasta;
  const ANCHO_POS = 9, HUECO_POS = 3;   // cajas de posicion: ancho y hueco entre ellas, en velas
  const margenPos = 2 + (1 + (s.otras || []).length) * (ANCHO_POS + HUECO_POS) + 4;
  const margenDer = s.sinPosicion ? 14 : delanteV ? Math.max(24, margenPos) : 12;
  try { chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, velas.length - (delanteV ? 130 : 110)), to: velas.length + margenDer }); } catch (_) { chart.timeScale().fitContent(); }

  /* Barra de la casa, sin herramientas visibles: solo pinta la posicion. */
  const prevSec = N.seccion; N.seccion = 'signals';
  const barra = montarBarra(host);
  // Sin boton de copiar precio en las posiciones de este modulo (la señal ya da los niveles para copiar). dibujo.js
  // registra los botones en N._copyHits; aqui se desvian a una lista sombra (clics anulados) y se tapan al pintar.
  let fondoHost = null; const copiasSombra = []; const copiasFalsas = []; copiasFalsas.push = (...h) => { copiasSombra.push(...h); return 0; };
  const copiasPrev = Object.getOwnPropertyDescriptor(N, '_copyHits');
  try { Object.defineProperty(N, '_copyHits', { configurable: true, get: () => copiasFalsas, set: () => { copiasSombra.length = 0; } }); } catch (_) {}
  try { if (barra && barra._tools) barra._tools.style.display = 'none'; } catch (_) {}
  // Solo la grafica y el lienzo de la posicion: cualquier otro control que cuelgue la barra (paleta, deslizadores) se oculta.
  const ocultarExtras = () => { try { [...host.children].forEach((el) => { if (el !== cv && !el.classList.contains('sg-capa-pos') && !(el.tagName === 'CANVAS' && el.classList.contains('nv-cvh'))) el.style.display = 'none'; }); } catch (_) {} };
  ocultarExtras();
  try { N.herr = 'cursor'; N.sel = -1; N.dib = null; } catch (_) {}
  const velasB = () => velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume }));
  const ultimaT = velas[velas.length - 1].time * 1000;
  // Caja compacta: arranca en la señal (como mucho 30 velas atras) y se proyecta 18 velas por delante del precio; con el
  // margen derecho de arriba queda aire entre la caja y el eje de precios, no pegada ni estirada.
  // Señal viva (pendiente o activa): la caja va DELANTE del precio, desde las ultimas velas hacia la derecha, porque la
  // operacion esta por delante. Señal resuelta: la caja ocupa el tramo real, de la publicacion a la resolucion.
  const delante = s.vivo || s.viva || !s.hasta;
  // Activa: la caja arranca donde se activo la entrada (ahi se quedo fija) y sigue hacia la derecha.
  const activa = s.estado === 'active';
  // Colocacion de las posiciones vivas (esta y las demas del analista): una AL LADO de otra, nunca encima. La mas cercana a
  // activarse va pegada al precio; cuanto mas lejos la entrada, mas a la derecha. Ancho fijo ANCHO_POS velas y HUECO_POS entre cajas.
  const todas = [{ e: s.e, tp: s.tp, sl: s.sl, lado: s.lado, t: s.t, yo: true }].concat((s.otras || []).map((o) => ({ ...o, yo: false })));
  const ranking = () => { const px = velas[velas.length - 1].close; return todas.map((o, n) => ({ n, d: Math.abs(o.e - px) / px })).sort((a, b) => a.d - b.d).map((x, pos) => [x.n, pos]); };
  const slotDe = (pos, uT) => { const a = uT + VELA * (2 + pos * (ANCHO_POS + HUECO_POS)); return [a, a + VELA * ANCHO_POS]; };
  const posiciones = Object.fromEntries(ranking());
  const [tIni0, tFin0] = slotDe(posiciones[0], ultimaT);
  const tIni = (s.estado === 'active' && s.tFill) ? s.tFill : delante ? tIni0 : s.t;
  const tFinCaja = delante ? ((s.estado === 'active' && s.tFill) ? ultimaT + VELA * 18 : tFin0) : s.hasta;
  const otras = todas.slice(1).map((o, idx) => { const [a, b] = slotDe(posiciones[idx + 1], ultimaT); return { tipo: o.lado === 'Long' ? 'poslarga' : 'poscorta', pts: [{ t: a, p: o.e }, { t: b, p: o.tp }], pTarget: o.tp, pStop: o.sl, grosor: 1, intensidad: 0.6, oculto: true, _replay: true, _sig: true }; });
  const dib = (s.sinPosicion || activa) ? null : { tipo: s.lado === 'Long' ? 'poslarga' : 'poscorta', pts: [{ t: tIni, p: s.e }, { t: tFinCaja, p: s.tp }], pTarget: s.tp, pStop: s.sl, grosor: 2, intensidad: 1, oculto: s.minimizada !== false, _replay: true, _sig: true };
  /* Posicion ACTIVA, dibujada como en Trading Demo: banda entre la entrada y el precio (verde en ganancia, roja en perdida),
     linea de entrada con brillo, TP y SL punteados con su etiqueta y la tachuela LONG/SHORT con apalancamiento y resultado. */
  const capa = document.createElement('canvas'); capa.className = 'sg-capa-pos'; capa.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:6'; host.appendChild(capa);
  const fmtP = (v) => v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v >= 10 ? v.toFixed(2) : v.toFixed(4);
  const redondea = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const etiqueta = (g, xRight, y, txt, bg, fg) => { g.save(); g.font = '700 10px "IBM Plex Mono", monospace'; const w = g.measureText(txt).width + 12; const x = xRight - w - 6; g.fillStyle = bg; redondea(g, x, y - 8, w, 16, 4); g.fill(); g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(txt, x + 6, y + 0.5); g.restore(); return x; };
  const pintarActiva = () => {
    const W = host.clientWidth, H = host.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (capa.width !== Math.round(W * d) || capa.height !== Math.round(H * d)) { capa.width = Math.round(W * d); capa.height = Math.round(H * d); }
    const g = capa.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    if (copiasSombra.length) {
      // Donde dibujo.js pinto el boton de copiar se vuelve a poner la grafica de debajo (bandas incluidas), copiando
      // los pixeles del lienzo principal de lightweight-charts: asi no queda ni boton ni hueco.
      try {
        const src = cv.querySelector('table canvas, canvas'); if (src && src.width > 0) {
          const r0 = host.getBoundingClientRect(), r1 = src.getBoundingClientRect(); const k = src.width / r1.width; const ox = r1.left - r0.left, oy = r1.top - r0.top;
          // El lienzo de la grafica es transparente: primero el fondo real (del contenedor), luego los pixeles de la grafica.
          if (!fondoHost) { let el = host; while (el && el !== document.body) { const c = getComputedStyle(el).backgroundColor; if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') { fondoHost = c; break; } el = el.parentElement; } fondoHost = fondoHost || '#0b0e13'; }
          for (const h of copiasSombra) { const x = h.x - 1, y = h.y, w = h.w + 2, hh = h.h; g.fillStyle = fondoHost; g.fillRect(x, y, w, hh); g.drawImage(src, (x - ox) * k, (y - oy) * k, w * k, hh * k, x, y, w, hh); }
        }
      } catch (_) {}
    }
    if (!activa || !velas.length) return;
    let ey, ty, sy, my, plotR; try { ey = serie.priceToCoordinate(s.e); ty = serie.priceToCoordinate(s.tp); sy = serie.priceToCoordinate(s.sl); my = serie.priceToCoordinate(velas[velas.length - 1].close); plotR = chart.timeScale().width(); } catch (_) { return; }
    if (ey == null) return; plotR = plotR || W;
    const long = s.lado === 'Long'; const mark = velas[velas.length - 1].close; const pct = (long ? (mark - s.e) / s.e : (s.e - mark) / s.e) * 100; const lev = s.lev || 1; const verde = pct >= 0; const col = verde ? '#2ee86a' : '#ff5b6e';
    const gp = 0.5 + 0.5 * Math.sin(performance.now() / 600);
    if (my != null) { g.fillStyle = verde ? 'rgba(46,232,106,.08)' : 'rgba(255,91,110,.08)'; const a = Math.min(ey, my), b = Math.max(ey, my); g.fillRect(0, a, plotR, b - a); }
    g.save(); g.strokeStyle = col; g.lineWidth = 1.8; g.shadowColor = verde ? 'rgba(46,232,106,.95)' : 'rgba(255,91,110,.95)'; g.shadowBlur = 5 + 9 * gp; g.beginPath(); g.moveTo(0, ey); g.lineTo(plotR, ey); g.stroke(); g.restore();
    const linea = (y, c2, txt) => { if (y == null) return; g.save(); g.setLineDash([7, 4]); g.strokeStyle = c2; g.lineWidth = 1.5; g.shadowColor = c2; g.shadowBlur = 3 + 6 * gp; g.beginPath(); g.moveTo(0, y); g.lineTo(plotR - 4, y); g.stroke(); g.setLineDash([]); g.restore(); etiqueta(g, plotR - 2, y, txt, c2, '#04210f'); };
    linea(ty, '#2ee86a', 'TP ' + fmtP(s.tp)); linea(sy, '#ff5b6e', 'SL ' + fmtP(s.sl));
    const signo = pct >= 0 ? '+' : ''; etiqueta(g, plotR - 2, ey, `${long ? 'LONG' : 'SHORT'} ${lev}x  ${signo}${pct.toFixed(2)}% (${signo}${(pct * lev).toFixed(1)}%)`, col, '#04210f');
  };
  let raf = 0, puesto = false;
  const loop = () => {
    raf = requestAnimationFrame(loop);
    try { pintarActiva(); } catch (_) {}
    const g = geoDe(chart, serie, host, velas.length); if (!g || !barra) return;
    try { barra.redibujar(g, velasB(), s.sym); } catch (_) {}
    if ((raf & 63) === 0) ocultarExtras();
    if (!puesto) { puesto = true; N.dibujos = (N.dibujos || []).filter((d) => d && !d._sig); for (const o of otras) N.dibujos.push(o); if (dib) N.dibujos.push(dib); }
  };
  loop();

  /* Vela en vivo: refresco ligero cada 20 s (sin WebSocket: una grafica pequeña dentro de una ventana). */
  const timer = s.hasta ? 0 : setInterval(async () => {
    try {
      const last = velas[velas.length - 1]; const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(s.sym)}&interval=${IV}&startTime=${last.time * 1000}&limit=3`);
      if (!r.ok) return; const d = await r.json();
      for (const x of d) { const c = { time: Math.floor(+x[0] / 1000), open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }; if (c.time > velas[velas.length - 1].time) velas.push(c); else if (c.time === velas[velas.length - 1].time) velas[velas.length - 1] = c; else continue; serie.update(c);
      // La caja de una señal viva avanza con el precio: siempre pegada a las ultimas velas hasta que la entrada se active.
      if (delante) { const uT = velas[velas.length - 1].time * 1000; const pz = Object.fromEntries(ranking()); if (dib && s.estado !== 'active') { const [a, b] = slotDe(pz[0], uT); dib.pts[0].t = a; dib.pts[1].t = b; } otras.forEach((o, idx) => { const [a, b] = slotDe(pz[idx + 1], uT); o.pts[0].t = a; o.pts[1].t = b; }); }
    }
    } catch (_) {}
  }, 20000);

  return {
    destruir() {
      clearInterval(timer); cancelAnimationFrame(raf);
      try { N.dibujos = (N.dibujos || []).filter((d) => d && !d._sig); } catch (_) {}
      try { barra && barra.desmontar && barra.desmontar(); } catch (_) {}
      try { delete N._copyHits; if (copiasPrev) Object.defineProperty(N, '_copyHits', copiasPrev); else N._copyHits = []; } catch (_) {}
      try { chart.remove(); } catch (_) {}
      N.seccion = prevSec;
    }
  };
}
