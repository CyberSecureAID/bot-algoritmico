/* maxmin-dia.js — Máximo y mínimo del DÍA (etiquetas H/L premium). MÓDULO INDEPENDIENTE.
 *
 * Se dibuja sobre el canvas fx y NO toca ninguna otra parte de Catalyst: así se puede trabajar
 * aquí sin romper la línea de tendencia ni las bandas. Es autocontenido (trae su propio
 * `redondeado`, su tornasol y su gradiente); un error aquí jamás congela la gráfica porque
 * catalyst.js envuelve cada capa de dibujo en try/catch.
 *
 * Contrato: dibujarMaxMinDia(g, W, H, { velas, serie, chart })
 *   - velas: array {time, high, low, ...} del chart
 *   - serie/chart: la serie y el chart de lightweight-charts (para pasar precio/tiempo a píxeles)
 */

const TORNA = ['#f6d98f', '#f0b2de', '#bfa6f2', '#8ec8ff', '#7af0d2'];   // iridiscente de la etiqueta Premium de Análisis
function redondeado(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
function gradTorna(g, x0, y0, x1b, y1b, off) {
  let grad; try { grad = g.createLinearGradient(x0, y0, x1b, y1b); } catch (_) { return '#f6d98f'; }
  const N = TORNA.length, o = ((off % 1) + 1) % 1;
  for (let s = 0; s <= 8; s++) { const p = s / 8, idx = ((Math.floor((p + o) * N) % N) + N) % N; grad.addColorStop(p, TORNA[idx]); }
  return grad;
}

/* Día LOCAL (el que ve el usuario en el eje): el rango cubre todo el día actual y se ancla la
   etiqueta a la VELA del extremo. H sobre el máximo, L bajo el mínimo, línea punteada vertical
   hasta un puntico en el extremo, latido de luz hacia la etiqueta y, al llegar, tornasol Premium. */
export function dibujarMaxMinDia(g, W, H, ctx) {
  const v = ctx && ctx.velas, serie = ctx && ctx.serie, chart = ctx && ctx.chart;
  if (!g || !v || !v.length || !serie || !chart) return;
  // Dia de BOLSA (UTC), el mismo que usan las velas diarias de Binance. Asi "ayer" es el mismo dia
  // en 1H, 2h o diaria (antes, con la hora local, el corte del dia variaba por zona horaria y no
  // coincidia con lo que marca la vela diaria).
  const dk = (t) => { const d = new Date(t * 1000); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); };
  const n = v.length, dLast = dk(v[n - 1].time);
  /* ══════════════════════════════════════════════════════════════
     DIA ANTERIOR (PDH/PDL), no el de hoy.

     Antes se tomaba el maximo y minimo del DIA EN CURSO (dLast). Al
     abrir el dia ese maximo/minimo era la propia vela reciente: en 1h
     las etiquetas caian sobre la vela de la misma hora y no informaban
     de ningun nivel. El maximo y el minimo del dia ANTERIOR si son
     niveles de referencia reales (PDH/PDL), que es lo que se espera.

     dPrev = el ultimo dia distinto al de la vela mas reciente. Se recorre
     hacia atras: se saltan las velas de hoy (d > dPrev), se acumulan las
     de ayer (d === dPrev) y se para al llegar a antier (d < dPrev).
     ══════════════════════════════════════════════════════════════ */
  let dPrev = null;
  for (let i = n - 1; i >= 0; i--) { const d = dk(v[i].time); if (d !== dLast) { dPrev = d; break; } }
  if (dPrev == null) return;                         // solo hay un dia de datos: nada que dibujar
  let hi = -Infinity, lo = Infinity, iHi = -1, iLo = -1;
  for (let i = n - 1; i >= 0; i--) { const d = dk(v[i].time); if (d > dPrev) continue; if (d < dPrev) break; if (v[i].high > hi) { hi = v[i].high; iHi = i; } if (v[i].low < lo) { lo = v[i].low; iLo = i; } }
  if (iHi < 0 || iLo < 0) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const dec = (p) => { const a = Math.abs(p); return a >= 1 ? 2 : a >= 0.1 ? 4 : a >= 0.01 ? 5 : a >= 0.0001 ? 6 : 8; };
  const marca = (price, idx, etq, arriba) => {
    let x, yP; try { x = ts.timeToCoordinate(v[idx].time); yP = serie.priceToCoordinate(price); } catch (_) { return; }
    if (yP == null) return;
    if (x == null) x = 2;   // la vela de ayer quedo fuera de vista: etiqueta de referencia pegada al borde izquierdo
    const txt = price.toLocaleString('en-US', { minimumFractionDigits: dec(price), maximumFractionDigits: dec(price) });
    g.save();
    g.font = '800 11px "IBM Plex Mono",monospace';
    const tw = g.measureText(txt).width, dotR = 7.5, padL = 7, gap = 5, padR = 9, ph = 21, pw = padL + dotR * 2 + gap + tw + padR, GAP = 30;
    let lx = Math.max(3, Math.min(W - pw - 3, x - pw / 2));
    let ly = arriba ? (yP - GAP - ph) : (yP + GAP);
    ly = Math.max(3, Math.min(H - ph - 3, ly));
    const labEdgeY = arriba ? (ly + ph) : ly;
    // 1) línea punteada VERTICAL de la etiqueta al extremo de la vela
    g.strokeStyle = 'rgba(210,218,228,.5)'; g.lineWidth = 1.1; g.setLineDash([2, 4]);
    g.beginPath(); g.moveTo(x, labEdgeY); g.lineTo(x, yP); g.stroke(); g.setLineDash([]);
    // 2) puntico en el extremo de la vela
    g.save(); g.shadowColor = 'rgba(234,241,255,.9)'; g.shadowBlur = 7; g.fillStyle = '#eaf1ff'; g.beginPath(); g.arc(x, yP, 2.6, 0, 6.2832); g.fill(); g.restore();
    // 3) latido: del puntico hacia la etiqueta; "llega" (0..1) crece al acercarse a la etiqueta
    const DUR = 1500, t = (now % DUR) / DUR, e = t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const py = yP + (labEdgeY - yP) * e, llega = Math.max(0, (e - .7) / .3);
    g.save(); g.shadowColor = 'rgba(180,200,255,.95)'; g.shadowBlur = 10; g.fillStyle = 'rgba(255,255,255,.96)'; g.beginPath(); g.arc(x, py, 2.3, 0, 6.2832); g.fill(); g.restore();
    /* ── Del MISMO puntico, una linea punteada HORIZONTAL hacia la DERECHA (nunca a la izquierda)
       hasta el eje de precio, con una pildora TORNASOL que muestra el precio nitido y el mismo
       latido viajando hacia ella. Asi el nivel de ayer queda marcado tambien en la barra de precio. */
    g.save();
    g.font = '800 11px "IBM Plex Mono",monospace';
    const rtw = g.measureText(txt).width, rpadX = 8, rph = 20, rpw = rtw + rpadX * 2;
    const rpx = W - rpw - 3;                                   // pegada al eje de precio (borde derecho)
    const rpy = Math.max(3, Math.min(H - rph - 3, yP - rph / 2));
    const rLineEnd = Math.max(x + 4, rpx - 2);                 // termina justo antes de la pildora
    // 1) linea punteada horizontal del puntico a la pildora (solo hacia la derecha)
    g.strokeStyle = 'rgba(210,218,228,.5)'; g.lineWidth = 1.1; g.setLineDash([2, 4]);
    g.beginPath(); g.moveTo(x, yP); g.lineTo(rLineEnd, yP); g.stroke(); g.setLineDash([]);
    // 2) latido horizontal: del puntico hacia la pildora (mismo DUR/easing que el vertical)
    const hx = x + (rLineEnd - x) * e;
    g.save(); g.shadowColor = 'rgba(180,200,255,.95)'; g.shadowBlur = 10; g.fillStyle = 'rgba(255,255,255,.96)'; g.beginPath(); g.arc(hx, yP, 2.3, 0, 6.2832); g.fill(); g.restore();
    // 3) pildora TORNASOL con el precio (fondo oscuro + borde tornasol + texto claro + sombra 3D)
    redondeado(g, rpx, rpy, rpw, rph, 6); g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 2; g.fillStyle = 'rgba(13,18,25,.98)'; g.fill(); g.restore();
    g.save(); redondeado(g, rpx + 1, rpy + 1, rpw - 2, rph - 2, 5); g.strokeStyle = gradTorna(g, rpx, rpy, rpx + rpw, rpy + rph, now / 2600); g.lineWidth = 1.6; g.globalAlpha = 0.5 + 0.5 * llega; g.stroke(); g.restore();
    g.fillStyle = '#eef3f8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, rpx + rpw / 2, rpy + rph / 2 + .5);
    g.restore();
    // 4) etiqueta: fondo oscuro + halo tornasol que crece cuando llega el latido
    redondeado(g, lx, ly, pw, ph, 7); g.save(); g.shadowColor = 'rgba(150,130,230,' + (.5 * llega).toFixed(3) + ')'; g.shadowBlur = 16 * llega; g.fillStyle = 'rgba(13,18,25,.97)'; g.fill(); g.restore();
    // borde tornasol (más vivo al llegar el latido)
    g.save(); redondeado(g, lx + 1, ly + 1, pw - 2, ph - 2, 6); g.strokeStyle = gradTorna(g, lx, ly, lx + pw, ly + ph, now / 2600); g.lineWidth = 1.6; g.globalAlpha = 0.35 + 0.65 * llega; g.stroke(); g.restore();
    // circulito tornasol con la letra H/L (SIEMPRE visible)
    const cx = lx + padL + dotR, cy = ly + ph / 2;
    g.beginPath(); g.arc(cx, cy, dotR, 0, 6.2832); g.fillStyle = gradTorna(g, cx - dotR, cy - dotR, cx + dotR, cy + dotR, now / 2200); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = .8; g.beginPath(); g.arc(cx, cy, dotR, 0, 6.2832); g.stroke();
    g.fillStyle = '#12161d'; g.font = '900 11px "Saira Condensed","IBM Plex Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(etq, cx, cy + .5);
    // precio
    g.fillStyle = '#e8ecf1'; g.font = '800 11px "IBM Plex Mono",monospace'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, cx + dotR + gap, cy + .5);
    g.restore();
  };
  marca(hi, iHi, 'H', true);
  marca(lo, iLo, 'L', false);
}
