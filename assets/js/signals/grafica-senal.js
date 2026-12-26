/* assets/js/signals/grafica-senal.js — Grafica de UNA señal, embebida en la ventana "View full signal".
   Velas de 5 o 15 m del activo, el contexto del analista (series de la libreria) y las posiciones pintadas por ESTE modulo
   en un lienzo propio (sin la herramienta de posicion de Analysis: nada se escribe en N ni en localStorage).
   Librería: la lightweight-charts local de la plataforma. Ejes: precio.js (uniformes). */
import { EJE_LC, formatoLC } from '../precio.js?v=3';

const LIB = new URL('../../../modules/trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = () => rej(new Error('chart lib')); document.head.appendChild(s); }); }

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
        if (m.forma === 'rombo') return;   // los rombos (The Verdict) se pintan en el lienzo propio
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

  /* Posiciones: dibujo PROPIO de este modulo sobre un lienzo encima de las velas. No se usa la herramienta de posicion
     de Analysis (barra.js / dibujo.js): aqui no hay interaccion, ni botones de copiar, ni etiquetas en el eje de precios,
     ni rayas punteadas hasta el eje. Solo la caja (rojo = riesgo, verde = objetivo), la linea de entrada y la chapa L/S. */
  const ultimaT = velas[velas.length - 1].time * 1000;
  const delante = s.vivo || s.viva || !s.hasta;
  let activa = s.estado === 'active';
  // Colocacion: una AL LADO de otra, nunca encima. La mas cercana a activarse va pegada al precio; cuanto mas lejos la
  // entrada, mas a la derecha. Ancho fijo ANCHO_POS velas y HUECO_POS entre cajas.
  let todas = [{ e: s.e, tp: s.tp, sl: s.sl, lado: s.lado, t: s.t, estado: s.estado, tFill: s.tFill, yo: true }].concat((s.otras || []).map((o) => ({ ...o, yo: false })));
  /* Evaluacion EN VIVO con cada vela nueva (la en curso incluida): una pendiente cuya entrada toca el precio pasa a activa;
     una activa que toca el stop o el objetivo desaparece de la grafica en ese momento. Nada vulnerado se queda dibujado. */
  const evaluar = (c) => {
    if (!delante) return;
    todas = todas.filter((o) => {
      const long = o.lado === 'Long';
      if (o.estado === 'pending') { const toca = long ? c.low <= o.e : c.high >= o.e; if (!toca) return true; o.estado = 'active'; o.tFill = c.time * 1000; if (o.yo) { s.estado = 'active'; s.tFill = o.tFill; activa = true; } }
      if (o.estado === 'active') { const sl = long ? c.low <= o.sl : c.high >= o.sl, tp = long ? c.high >= o.tp : c.low <= o.tp; if (sl || tp) { if (o.yo) { s.estado = sl ? 'lost' : 'won'; activa = false; } return false; } }
      return true;
    });
  };
  const ranking = () => { const px = velas[velas.length - 1].close; return todas.map((o, n) => ({ n, d: Math.abs(o.e - px) / px })).sort((a, b) => a.d - b.d).map((x, pos) => [x.n, pos]); };
  const slotDe = (pos, uT) => { const a = uT + VELA * (2 + pos * (ANCHO_POS + HUECO_POS)); return [a, a + VELA * ANCHO_POS]; };
  const capa = document.createElement('canvas'); capa.className = 'sg-capa-pos'; capa.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:6'; host.appendChild(capa);
  const fmtP = (v) => v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : v >= 10 ? v.toFixed(2) : v.toFixed(4);
  const redondea = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
  const etiqueta = (g, xRight, y, txt, bg, fg) => { g.save(); g.font = '700 10px "IBM Plex Mono", monospace'; const w = g.measureText(txt).width + 12; const x = xRight - w - 6; g.fillStyle = bg; redondea(g, x, y - 8, w, 16, 4); g.fill(); g.fillStyle = fg; g.textBaseline = 'middle'; g.fillText(txt, x + 6, y + 0.5); g.restore(); };
  const X = (tMs) => { try { const ts = chart.timeScale(); const n = velas.length - 1; return ts.logicalToCoordinate(n + (tMs - ultimaT) / VELA); } catch (_) { return null; } };
  const Y = (p) => { try { return serie.priceToCoordinate(p); } catch (_) { return null; } };
  const nubes = (s.marcas || []).filter((m) => m.tipo === 'nube');
  const rombos = (s.marcas || []).filter((m) => m.tipo === 'marca' && m.forma === 'rombo');
  const velaEn = (tMs) => { const t = Math.floor(tMs / 1000); let lo = 0, hi = velas.length - 1; while (lo < hi) { const md = (lo + hi) >> 1; if (velas[md].time < t) lo = md + 1; else hi = md; } return velas[lo] && velas[lo].time === t ? velas[lo] : null; };
  /* Rombos de The Verdict: cuelgan del extremo de la vela que los dispara (abajo en long, arriba en short), con la punta
     estirada hacia fuera; la etiqueta LONG/SHORT solo en el primero de cada racha. */
  const pintarRombos = (g) => {
    for (const m of rombos) {
      const v = velaEn(m.t); if (!v) continue; const x = X(m.t); if (x == null) continue; const abajo = m.pos === 'below'; const yv = Y(abajo ? v.low : v.high); if (yv == null) continue;
      const b = 5, corto = 6, largo = 11; const yc = abajo ? yv + 12 : yv - 12;
      g.save(); g.fillStyle = m.color; g.globalAlpha = 0.95;
      g.beginPath(); g.moveTo(x, yc - (abajo ? corto : largo)); g.lineTo(x + b, yc); g.lineTo(x, yc + (abajo ? largo : corto)); g.lineTo(x - b, yc); g.closePath(); g.fill();
      g.strokeStyle = m.color; g.globalAlpha = 0.5; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(x, yv); g.lineTo(x, abajo ? yc - corto : yc + corto); g.stroke(); g.setLineDash([]);
      if (m.texto) { const txt = tx(m.texto); g.globalAlpha = 1; g.font = '800 9px "IBM Plex Mono", monospace'; const w = g.measureText(txt).width + 10; const yl = abajo ? yc + largo + 3 : yc - largo - 17; redondea(g, x - w / 2, yl, w, 14, 3); g.fillStyle = m.color; g.fill(); g.fillStyle = abajo ? '#04210f' : '#ffe11a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x, yl + 7.5); }
      g.restore();
    }
  };
  const pintarNube = (g, plotR) => {
    for (const m of nubes) {
      const A = m.a.map(([t, v]) => [X(t), Y(v)]).filter((q) => q[0] != null && q[1] != null), B = m.b.map(([t, v]) => [X(t), Y(v)]).filter((q) => q[0] != null && q[1] != null);
      const n = Math.min(A.length, B.length); if (n < 2) continue;
      for (let q = 1; q < n; q++) { const up = A[q][1] <= B[q][1]; g.fillStyle = `rgba(${up ? m.colorUp : m.colorDn},${m.alfa != null ? m.alfa : .1})`; g.beginPath(); g.moveTo(A[q - 1][0], A[q - 1][1]); g.lineTo(A[q][0], A[q][1]); g.lineTo(B[q][0], B[q][1]); g.lineTo(B[q - 1][0], B[q - 1][1]); g.closePath(); g.fill(); }
      const traza = (P, col) => { g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); P.forEach((q, idx) => idx ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.stroke(); };
      traza(A, `rgba(${m.colorUp},.55)`); traza(B, `rgba(${m.colorDn},.55)`);
    }
  };
  /* Caja de una posicion pendiente o resuelta: [xa,xb] en tiempo, entrada e, objetivo tp, stop sl. */
  const pintarCaja = (g, o, xa, xb, principal) => {
    const x0 = X(xa), x1 = X(xb), ye = Y(o.e), yt = Y(o.tp), ys = Y(o.sl); if (x0 == null || x1 == null || ye == null || yt == null || ys == null) return;
    const w = Math.max(6, x1 - x0); const al = principal ? 1 : 0.62;
    g.save(); g.globalAlpha = al;
    g.fillStyle = 'rgba(255,91,110,.22)'; g.fillRect(x0, Math.min(ye, ys), w, Math.abs(ys - ye));
    g.fillStyle = 'rgba(46,232,106,.22)'; g.fillRect(x0, Math.min(ye, yt), w, Math.abs(yt - ye));
    g.strokeStyle = 'rgba(255,91,110,.9)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, ys); g.lineTo(x0 + w, ys); g.stroke();
    g.strokeStyle = 'rgba(46,232,106,.9)'; g.beginPath(); g.moveTo(x0, yt); g.lineTo(x0 + w, yt); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = principal ? 1.6 : 1.1; g.beginPath(); g.moveTo(x0, ye); g.lineTo(x0 + w, ye); g.stroke();
    // Chapa L / S a la derecha de la caja, sobre la entrada.
    const long = o.lado === 'Long'; const bg = long ? '#2ee86a' : '#ff5b6e'; const r = principal ? 9 : 7;
    g.fillStyle = bg; redondea(g, x0 + w + 3, ye - r, 2 * r, 2 * r, 4); g.fill();
    g.fillStyle = '#04210f'; g.font = `800 ${principal ? 11 : 9}px "IBM Plex Mono", monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(long ? 'L' : 'S', x0 + w + 3 + r, ye + 0.5);
    g.restore();
  };
  const pintar = () => {
    const W = host.clientWidth, H = host.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (capa.width !== Math.round(W * d) || capa.height !== Math.round(H * d)) { capa.width = Math.round(W * d); capa.height = Math.round(H * d); }
    const g = capa.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    if (!velas.length) return;
    let plotR = W, plotB = H; try { plotR = chart.timeScale().width() || W; const pn = chart.panes(); plotB = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) {}
    g.save(); g.beginPath(); g.rect(0, 0, plotR, plotB); g.clip();
    pintarNube(g, plotR); pintarRombos(g);
    if (!s.sinPosicion) {
      const uT = velas[velas.length - 1].time * 1000; const pz = Object.fromEntries(ranking());
      todas.forEach((o, n) => {
        if (o.yo && activa) return;   // la activa se pinta aparte, estilo Trading Demo
        if (o.estado === 'active' && !o.yo) { const [a, b] = [o.tFill || uT, uT + VELA * 6]; pintarCaja(g, o, a, b, false); return; }   // otra ya activa: caja corta desde donde se llenó
        if (!delante && o.yo) { pintarCaja(g, o, s.t, s.hasta || uT, true); return; }
        if (o.yo && !activa && (s.estado === 'won' || s.estado === 'lost')) return;   // resuelta mientras se miraba: fuera
        const [a, b] = slotDe(pz[n], uT); pintarCaja(g, o, a, b, !!o.yo);
      });
    }
    g.restore();
    if (!activa) return;
    let ey, ty, sy, my; try { ey = Y(s.e); ty = Y(s.tp); sy = Y(s.sl); my = Y(velas[velas.length - 1].close); } catch (_) { return; }
    if (ey == null) return;
    const long = s.lado === 'Long'; const mark = velas[velas.length - 1].close; const pct = (long ? (mark - s.e) / s.e : (s.e - mark) / s.e) * 100; const lev = s.lev || 1; const verde = pct >= 0; const col = verde ? '#2ee86a' : '#ff5b6e';
    const gp = 0.5 + 0.5 * Math.sin(performance.now() / 600);
    if (my != null) { g.fillStyle = verde ? 'rgba(46,232,106,.08)' : 'rgba(255,91,110,.08)'; const a = Math.min(ey, my), b = Math.max(ey, my); g.fillRect(0, a, plotR, b - a); }
    g.save(); g.strokeStyle = col; g.lineWidth = 1.8; g.shadowColor = verde ? 'rgba(46,232,106,.95)' : 'rgba(255,91,110,.95)'; g.shadowBlur = 5 + 9 * gp; g.beginPath(); g.moveTo(0, ey); g.lineTo(plotR, ey); g.stroke(); g.restore();
    const linea = (y, c2, txt) => { if (y == null) return; g.save(); g.setLineDash([7, 4]); g.strokeStyle = c2; g.lineWidth = 1.5; g.shadowColor = c2; g.shadowBlur = 3 + 6 * gp; g.beginPath(); g.moveTo(0, y); g.lineTo(plotR - 4, y); g.stroke(); g.setLineDash([]); g.restore(); etiqueta(g, plotR - 2, y, txt, c2, '#04210f'); };
    linea(ty, '#2ee86a', 'TP ' + fmtP(s.tp)); linea(sy, '#ff5b6e', 'SL ' + fmtP(s.sl));
    const signo = pct >= 0 ? '+' : ''; etiqueta(g, plotR - 2, ey, `${long ? 'LONG' : 'SHORT'} ${lev}x  ${signo}${pct.toFixed(2)}% (${signo}${(pct * lev).toFixed(1)}%)`, col, '#04210f');
  };
  try { evaluar(velas[velas.length - 1]); } catch (_) {}   // la vela en curso ya pudo tocar algo desde que el analista calculo
  let raf = 0;
  const loop = () => { raf = requestAnimationFrame(loop); try { pintar(); } catch (_) {} };
  loop();

  /* Vela en vivo: refresco ligero cada 20 s (sin WebSocket: una grafica pequeña dentro de una ventana). */
  const timer = s.hasta ? 0 : setInterval(async () => {
    try {
      const last = velas[velas.length - 1]; const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(s.sym)}&interval=${IV}&startTime=${last.time * 1000}&limit=3`);
      if (!r.ok) return; const d = await r.json();
      for (const x of d) { const c = { time: Math.floor(+x[0] / 1000), open: +x[1], high: +x[2], low: +x[3], close: +x[4], volume: +x[5] }; if (c.time > velas[velas.length - 1].time) velas.push(c); else if (c.time === velas[velas.length - 1].time) velas[velas.length - 1] = c; else continue; evaluar(c); serie.update(c);
    }
    } catch (_) {}
  }, 20000);

  return {
    destruir() {
      clearInterval(timer); cancelAnimationFrame(raf);
      try { chart.remove(); } catch (_) {}
    }
  };
}
