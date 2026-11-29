/* indicadores.js — Matemática de los indicadores de Catalyst.
 *
 * Fórmulas ESTÁNDAR, idénticas a las de cualquier plataforma seria (TC2000
 * incluido) para medias y Bollinger. El Worden Stochastics es propio de TC2000;
 * aquí va una aproximación muy cercana (estocástico suavizado con línea de señal).
 *
 * Todas reciben un array de velas [{time,open,high,low,close,volume}] y devuelven
 * arrays alineados por índice ({time,value}), con null donde aún no hay datos
 * suficientes (lightweight-charts los ignora y no dibuja esos puntos).
 */

/* Media móvil simple de `p` periodos sobre el cierre. */
export function sma(velas, p) {
  const out = []; let suma = 0;
  for (let i = 0; i < velas.length; i++) {
    suma += velas[i].close;
    if (i >= p) suma -= velas[i - p].close;
    out.push(i >= p - 1 ? { time: velas[i].time, value: suma / p } : { time: velas[i].time, value: null });
  }
  return out;
}

/* Bollinger: media de `p` (por defecto 20) ± `k` desviaciones (por defecto 2).
   Devuelve { media, alta, baja }. */
/* Fuente de precio (como en TradingView): cierre por defecto, o apertura/maximo/minimo/volumen/
   (H+L)/2, (H+L+C)/3, (O+H+L+C)/4, (H+L+C)/4. */
function fuentePrecio(v, src) {
  switch (src) {
    case 'open': return v.map((c) => c.open);
    case 'high': return v.map((c) => c.high);
    case 'low': return v.map((c) => c.low);
    case 'volume': return v.map((c) => c.volume || 0);
    case 'hl2': return v.map((c) => (c.high + c.low) / 2);
    case 'hlc3': return v.map((c) => (c.high + c.low + c.close) / 3);
    case 'ohlc4': return v.map((c) => (c.open + c.high + c.low + c.close) / 4);
    case 'hlc4': return v.map((c) => (c.high + c.low + c.close) / 4);
    default: return v.map((c) => c.close);
  }
}
/* Media movil de la base de Bollinger: SMA (por defecto), EMA, SMMA/RMA (Wilder), WMA, VWMA. */
function mediaMovil(src, p, tipo, vol) {
  const n = src.length, out = new Array(n).fill(null);
  if (tipo === 'EMA' || tipo === 'SMMA' || tipo === 'RMA') {
    const a = tipo === 'EMA' ? 2 / (p + 1) : 1 / p; let prev = null, sum = 0;
    for (let i = 0; i < n; i++) {
      if (i < p - 1) { sum += src[i]; continue; }
      if (prev == null) { sum += src[i]; prev = sum / p; } else prev = src[i] * a + prev * (1 - a);
      out[i] = prev;
    }
  } else if (tipo === 'WMA') {
    const den = p * (p + 1) / 2;
    for (let i = p - 1; i < n; i++) { let s = 0; for (let j = 0; j < p; j++) s += src[i - j] * (p - j); out[i] = s / den; }
  } else if (tipo === 'VWMA') {
    for (let i = p - 1; i < n; i++) { let sv = 0, sw = 0; for (let j = i - p + 1; j <= i; j++) { sv += src[j] * (vol[j] || 0); sw += (vol[j] || 0); } out[i] = sw ? sv / sw : null; }
  } else {
    let sum = 0; for (let i = 0; i < n; i++) { sum += src[i]; if (i >= p) sum -= src[i - p]; if (i >= p - 1) out[i] = sum / p; }
  }
  return out;
}
/* Bollinger. Por DEFECTO identico a antes (SMA 20 de cierre, desviacion poblacional, k=2): no se
   toca el calculo estandar. Los parametros extra (tipo de MA, fuente, compensacion) solo actuan si
   el usuario los cambia en la ventana de ajustes. */
export function bollinger(velas, p = 20, k = 2, maType = 'SMA', source = 'close', offset = 0) {
  const src = fuentePrecio(velas, source), vol = velas.map((c) => c.volume || 0);
  const mm = mediaMovil(src, p, maType, vol);
  const media = [], alta = [], baja = [];
  for (let i = 0; i < velas.length; i++) {
    const t = velas[i].time, m = mm[i];
    if (m == null) { media.push({ time: t, value: null }); alta.push({ time: t, value: null }); baja.push({ time: t, value: null }); continue; }
    let s = 0; for (let j = i - p + 1; j <= i; j++) { const d = src[j] - m; s += d * d; }
    const sd = Math.sqrt(s / p);
    media.push({ time: t, value: m }); alta.push({ time: t, value: m + k * sd }); baja.push({ time: t, value: m - k * sd });
  }
  if (!offset) return { media, alta, baja };
  const corre = (arr) => arr.map((q, i) => ({ time: q.time, value: (i - offset >= 0 && i - offset < arr.length) ? arr[i - offset].value : null }));
  return { media: corre(media), alta: corre(alta), baja: corre(baja) };
}

/* Estocástico tipo Worden: %K sobre `n` (14), suavizado `s` (3), y una línea
   de señal (la "línea roja") %D = media de %K sobre `d` (3). Valores 0..100. */
export function worden(velas, n = 14, s = 3, d = 3) {
  const kCrudo = [];
  for (let i = 0; i < velas.length; i++) {
    if (i < n - 1) { kCrudo.push(null); continue; }
    let hi = -Infinity, lo = Infinity;
    for (let j = i - n + 1; j <= i; j++) { if (velas[j].high > hi) hi = velas[j].high; if (velas[j].low < lo) lo = velas[j].low; }
    const rango = hi - lo;
    kCrudo.push(rango === 0 ? 50 : ((velas[i].close - lo) / rango) * 100);
  }
  const suav = (arr, per) => arr.map((_, i) => {
    let sum = 0, c = 0;
    for (let j = i - per + 1; j <= i; j++) { if (j >= 0 && arr[j] != null) { sum += arr[j]; c++; } }
    return c === per ? sum / c : null;
  });
  const k = suav(kCrudo, s);           // %K suavizado (línea principal)
  const señal = suav(k.map((x) => (x == null ? null : x)), d); // %D (línea roja / señal)
  return {
    k: velas.map((v, i) => ({ time: v.time, value: k[i] })),
    señal: velas.map((v, i) => ({ time: v.time, value: señal[i] }))
  };
}

/* Tendencia por cruce de medias, para los textos de cada estrategia.
   Devuelve 'alcista' | 'bajista' | 'plana' comparando dos medias en la última vela. */
export function tendenciaCruce(velas, corta, larga) {
  const a = sma(velas, corta), b = sma(velas, larga);
  const va = a[a.length - 1] && a[a.length - 1].value;
  const vb = b[b.length - 1] && b[b.length - 1].value;
  if (va == null || vb == null) return 'plana';
  const dif = (va - vb) / vb;
  if (dif > 0.0008) return 'alcista';
  if (dif < -0.0008) return 'bajista';
  return 'plana';
}
