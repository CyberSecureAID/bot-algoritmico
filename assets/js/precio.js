/* assets/js/precio.js · EL formato de precio y EL eje de precios de toda la plataforma (uniformidad entre secciones).
 *
 * Regla de decimales (la misma en el eje, en la cabecera, en la cruceta y en las listas):
 *   >= 1000 → 0 (46,548 · 1,554)      100–1000 → 2 (452.10)      10–100 → 3 (59.590)
 *   1–10    → 4 (1.0834, divisas)     0.1–1    → 5               0.01–0.1 → 6          menos → 8
 *
 * lightweight-charts:  chart = LC.createChart(el, { ...EJE_LC(), ...tusOpciones })  y  serie.applyOptions(formatoLC(ultimoPrecio)).
 * canvas propio:       pintarEjePrecio(g, { x1, y1, W, H, mDer, pMin, pMax, Y, precio, sube }) pinta la franja derecha completa
 *                      (borde, marcas "bonitas" y la etiqueta del precio actual) con la misma tipografía y colores que el eje de
 *                      lightweight-charts, para que Liquidity Pools, Reaction Zones, Prediction, Smart Pools o Heat Pools se vean
 *                      igual que Chart, Sweep o Catalyst.
 */
export const EJE = { texto: '#8b95a1', borde: '#232b35', fuente: 'IBM Plex Mono, ui-monospace, monospace', tam: 10, fondo: '#0b0e12', up: '#2ee86a', dn: '#ff5b6e', oro: '#E8B84B' };

export function decimales(p) {
  const a = Math.abs(+p || 0);
  if (a >= 1000) return 0; if (a >= 100) return 2; if (a >= 10) return 3; if (a >= 1) return 4;
  if (a >= 0.1) return 5; if (a >= 0.01) return 6; return 8;
}
export function fmtPrecio(p) {
  if (!isFinite(+p)) return '—';
  const d = decimales(p);
  return (+p).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: d });   // sin ceros de cola: 0,4235 no 0,42350; 59.59 no 59.590
}
/* priceFormat de lightweight-charts para una serie cuyo último precio es `p`. */
export function formatoLC(p) { const d = decimales(p); return { type: 'price', precision: d, minMove: d === 0 ? 1 : Math.pow(10, -d) }; }
/* Opciones de eje/tipografía comunes para createChart (se mezclan antes de las propias de cada sección). */
export function EJE_LC() {
  return {
    layout: { background: { type: 'solid', color: 'transparent' }, textColor: EJE.texto, fontFamily: EJE.fuente, fontSize: EJE.tam, attributionLogo: false },
    rightPriceScale: { borderColor: EJE.borde, scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: EJE.borde, timeVisible: true, secondsVisible: false }
  };
}

/* Marcas "bonitas" (1, 2, 2.5, 5 × 10^k) entre pMin y pMax, unas `n` de ellas. */
export function ticks(pMin, pMax, n = 7) {
  if (!(pMax > pMin)) return [];
  const bruto = (pMax - pMin) / Math.max(2, n), mag = Math.pow(10, Math.floor(Math.log10(bruto)));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= bruto) || mag * 10;
  const out = []; for (let v = Math.ceil(pMin / paso) * paso; v <= pMax + paso * 1e-9; v += paso) out.push(+v.toFixed(10));
  return out;
}

/* Pinta la franja del eje de precios en un canvas propio. Devuelve nada; dibuja fondo, borde, marcas (y sus guías
   finas sobre el gráfico si `guias`), y la etiqueta del precio actual (verde/rojo según `sube`, u oro si no se indica).
   `evitar`: lista de y donde NO poner marcas (etiquetas propias de la sección). */
export function pintarEjePrecio(g, o) {
  const { x1, W, H, pMin, pMax, Y } = o, mDer = o.mDer != null ? o.mDer : (W - x1), y1 = o.y1 != null ? o.y1 : H;
  g.save();
  g.fillStyle = o.fondo || EJE.fondo; g.fillRect(x1, 0, mDer, H);
  g.strokeStyle = EJE.borde; g.lineWidth = 1; g.beginPath(); g.moveTo(x1 + .5, 0); g.lineTo(x1 + .5, H); g.stroke();
  g.font = `${EJE.tam}px ${EJE.fuente}`; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const yP = (o.precio > 0) ? Y(o.precio) : null, evitar = o.evitar || [];
  // Densidad de marcas = la de lightweight-charts (S Trend 2.0, el modelo): ~una etiqueta cada 40 px.
  ticks(pMin, pMax, o.n || Math.max(5, Math.round(y1 / 40))).forEach((p) => {
    const y = Y(p); if (y < 8 || y > y1 - 4) return;
    if (yP != null && Math.abs(y - yP) < 12) return;
    if (evitar.some((e) => Math.abs(e - y) < 12)) return;
    if (o.guias !== false) { g.strokeStyle = o.guia || 'rgba(255,255,255,.04)'; g.beginPath(); g.moveTo(0, Math.round(y) + .5); g.lineTo(x1, Math.round(y) + .5); g.stroke(); }
    g.fillStyle = EJE.texto; g.fillText(fmtPrecio(p), x1 + 6, y + 3.5);
  });
  if (yP != null && yP > -10 && yP < y1 + 10) {
    const col = o.sube == null ? EJE.oro : (o.sube ? EJE.up : EJE.dn);
    g.fillStyle = col; _rr(g, x1 + 1, yP - 9, mDer - 2, 18, 3); g.fill();
    g.fillStyle = '#071018'; g.font = `bold ${EJE.tam}px ${EJE.fuente}`; g.fillText(fmtPrecio(o.precio), x1 + 6, yP + 3.5);
  }
  g.restore();
}
function _rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
/* Aplica SOLO la tipografía y el borde del eje a un chart ya creado (sin tocar su fondo ni su cuadrícula). */
export function aplicarEjeLC(chart) {
  // Mismo texto, misma letra, mismo borde y el MISMO formato de número (miles con coma, decimales según magnitud) en todas las gráficas lightweight-charts.
  try { chart.applyOptions({ layout: { textColor: EJE.texto, fontFamily: EJE.fuente, fontSize: EJE.tam }, rightPriceScale: { borderColor: EJE.borde }, timeScale: { borderColor: EJE.borde }, localization: { priceFormatter: (p) => fmtPrecio(p) } }); } catch (_) {}
}
