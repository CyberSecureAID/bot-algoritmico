/* niveles/dibujo.js — Herramientas de dibujo de Smart Levels.
   Convierte coordenadas (tiempo/precio <-> pixeles) y pinta cada
   herramienta del usuario (líneas, fibonacci, posiciones, texto,
   marcadores, regla…). Extraído de niveles.js sin cambiar la lógica. */

import { N } from './estado.js?v=1';
import { fmt, redondeado, _hex2rgb } from './util.js?v=4';
import { calcularATR } from './motor.js?v=2';

export const DIB_FIBS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

/* CONFIGURACIONES de Fibonacci (presets). Cada una: niveles (f), colores vivos por nivel, etiquetas a la
   DERECHA (SL/Entry/TP; null = muestra el número), y franjas (rellenos entre niveles). Nombres épicos salvo el
   estándar. Se despliegan en una ventanita al lado del botón de Fibonacci (como las líneas de tendencia). */
const _FC = { rojo: '#ff2748', amar: '#ffe23a', verde: '#22ff6e', naranja: '#ffa62a', gris: '#cdd7e6', teal: '#2ee8c6', azul: '#49b6ff', verdeClaro: '#86ffb0' };
export const FIB_PRESETS = [
  // Retrocesos de Fibonacci (nivel 1 = primer clic, nivel 0 = segundo). Nombres por el tipo de setup.
  { id: 'estandar', grupo: 'FIBONACCI', nombre: 'Standard', niveles: [1, 0.786, 0.618, 0.5, 0.382, 0.236, 0],
    colores: [_FC.rojo, _FC.naranja, _FC.amar, _FC.verde, _FC.teal, _FC.azul, _FC.gris], etiquetas: null, franjas: true },
  { id: 'halcon', grupo: 'FIBONACCI', nombre: 'Dual Entry', niveles: [1, 0.786, 0.618, 0],
    colores: [_FC.rojo, _FC.amar, _FC.amar, _FC.verde], etiquetas: ['SL', 'Entry 2', 'Entry 1', 'TP'], franjas: true },
  { id: 'titan', grupo: 'FIBONACCI', nombre: 'Pro Grid', niveles: [1.243, 1, 0.79, 0.59, 0.18, 0],
    colores: [_FC.rojo, _FC.rojo, _FC.amar, _FC.amar, _FC.verde, _FC.verde], etiquetas: ['SL 2', 'SL 1', 'Entry 2', 'Entry 1', 'TP1', 'TP2'], franjas: true },
  { id: 'lobo', grupo: 'FIBONACCI', nombre: 'Deep Entry', niveles: [1, 0.83, 0.618, 0],
    colores: [_FC.rojo, _FC.naranja, _FC.naranja, _FC.verde], etiquetas: ['SL', 'Entry 2', 'Entry 1', 'TP'], franjas: true },
  { id: 'fenix', grupo: 'FIBONACCI', nombre: 'Dual Target', niveles: [1, 0.83, 0.618, 0.32, 0],
    colores: [_FC.rojo, _FC.naranja, _FC.naranja, _FC.verde, _FC.verde], etiquetas: ['SL', 'Entry 2', 'Entry 1', 'TP1', 'TP2'], franjas: true },
  { id: 'espartano', grupo: 'FIBONACCI', nombre: 'Triple Entry', niveles: [1, 0.786, 0.65, 0.5, 0],
    colores: [_FC.rojo, _FC.amar, _FC.amar, _FC.amar, _FC.verde], etiquetas: ['SL', 'Entry 3', 'Entry 2', 'Entry 1', 'TP'], franjas: true },
  // Cuadrículas de Gann (nivel 0 = primer clic; proyecta hacia abajo con fondo). No son Fibonacci.
  { id: 'gann1', grupo: 'GANN', nombre: 'Gann Setup', inicioEn0: true, fondo: true, niveles: [0, 0.255, 0.535, 1.2],
    colores: [_FC.rojo, _FC.amar, _FC.amar, _FC.verde], etiquetas: ['SL', 'Entry 2', 'Entry 1', 'TP'], franjas: true },
  { id: 'gann2', grupo: 'GANN', nombre: 'Gann Range', inicioEn0: true, fondo: true, niveles: [0, 0.255, 0.535, 0.835],
    colores: [_FC.amar, _FC.amar, _FC.amar, _FC.amar], etiquetas: null, franjas: true },
];
export const fibPreset = (id) => FIB_PRESETS.find((p) => p.id === id) || FIB_PRESETS[0];
export const _tfMs = () => {
  const v = N.velas;
  if (!v || v.length < 2) return 3600000;
  return (v[v.length - 1].t - v[v.length - 2].t) || 3600000;
};
// dato (t,p) → pantalla (x,y)
export function dibAxy(pt) {
  const g = N._geo; if (!g || !N.velas.length) return { x: 0, y: 0 };
  const i = (pt.t - N.velas[0].t) / _tfMs();
  const pri = g.fin - g.ancho;
  return { x: (i - pri) * g.paso + g.paso / 2, y: g.Y(pt.p) };
}
// pantalla (x,y) → dato (t,p), con imán opcional al OHLC de la vela
export function dibXYa(x, y, iman) {
  const g = N._geo; if (!g || !N.velas.length) return { t: 0, p: 0 };
  const pri = g.fin - g.ancho;
  const iF = (x - g.paso / 2) / g.paso + pri;
  if (iman && N.imant) {
    const i = Math.max(0, Math.min(N.velas.length - 1, Math.round(iF)));
    const v = N.velas[i];
    let p = v.c, best = Infinity;
    [v.o, v.h, v.l, v.c].forEach((c) => { const dd = Math.abs(g.Y(c) - y); if (dd < best) { best = dd; p = c; } });
    if (best <= 18) return { t: N.velas[0].t + i * _tfMs(), p };
  }
  return { t: N.velas[0].t + iF * _tfMs(), p: g.pMin + (g.pMax - g.pMin) * ((g.y1 - y) / g.y1) };
}

/* Etiqueta de precio pegada al borde IZQUIERDO de una linea de la posicion,
   al estilo de Reaction Zones. Solo se usa en Multichart (N.seccion==='multi'). */
function _tagPrecio(g, xBorde, y, precio, col) {
  if (precio == null || !isFinite(precio)) return;
  const txt = fmt(precio);
  g.save();
  g.font = '700 10px "IBM Plex Mono", ui-monospace, monospace';
  const tw = g.measureText(txt).width, pad = 6, w = tw + pad * 2, h = 15;
  const x = Math.max(2, xBorde - w - 3);
  g.fillStyle = col; redondeado(g, x, y - h / 2, w, h, 4); g.fill();
  g.fillStyle = '#0b0f16'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText(txt, x + pad, y + 0.5);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.restore();
}

/* Luz fluida que recorre un tramo recto (misma idea que la linea de Catalyst):
   un realce que viaja a velocidad constante en pixeles, con cabeza y cola suaves. */
function luzCanal(g, x0, y0, x1, y1, rgb, fase) {
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < 2) return;
  const per = Math.max(1200, len / 110 * 1000);                 // ~110 px/s
  const h = (((performance.now() + fase) % per) / per) * 1.5 - 0.25;
  const tail = Math.min(0.9, 160 / len), lead = tail * 0.22;
  const grd = g.createLinearGradient(x0, y0, x1, y1);
  const st = (p, a) => grd.addColorStop(Math.max(0, Math.min(1, p)), `rgba(${rgb},${a})`);
  st(0, 0); st(h - tail, 0); st(h, 0.9); st(h + lead, 0); st(1, 0);
  g.save(); g.lineCap = 'round'; g.shadowColor = `rgba(${rgb},.8)`; g.shadowBlur = 8;
  g.strokeStyle = grd; g.lineWidth = 2; g.setLineDash([]);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.restore();
}

function dibujarUno(g, d, x1, y1, sel) {
  const col = d.color || '#22d3ee';
  const rgb = d.rgb || '34,211,238';
  const gr = d.grosor || 2;
  const dash = d.punteado ? [7, 5] : [];
  const A = d.pts[0] ? dibAxy(d.pts[0]) : null;
  const B = d.pts[1] ? dibAxy(d.pts[1]) : null;
  g.lineJoin = 'round'; g.lineCap = 'round'; g.textAlign = 'left';
  const anclas = (arr) => { if (!sel) return; arr.forEach((P) => { g.fillStyle = '#fff'; g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); g.arc(P.x, P.y, 4.5, 0, 6.283); g.fill(); g.stroke(); }); };

  if (d.tipo === 'linea') {
    if (!A || !B) return;
    g.shadowColor = `rgba(${rgb},.55)`; g.shadowBlur = 6;
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash);
    g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke();
    g.setLineDash([]); g.shadowBlur = 0;
    [A, B].forEach((P) => { g.fillStyle = col; g.beginPath(); g.arc(P.x, P.y, 3, 0, 6.283); g.fill(); });
    anclas([A, B]);
  } else if (d.tipo === 'flecha') {
    /* FLECHAS con estilos REALMENTE distintos:
       normal=línea+punta con glow · thin=fina · wide=gorda con iluminación · marker=BLOQUE (rectángulo+punta) ·
       sharp=CÓNICA (fina en la cola, se engorda hacia la punta) · double=doble punta. */
    if (!A || !B) return;
    const est = d.flechaEstilo || 'normal';
    const ux = B.x - A.x, uy = B.y - A.y, len = Math.hypot(ux, uy) || 1, ex = ux / len, ey = uy / len, px = -ey, py = ex;   // unitario + perpendicular
    g.save(); g.fillStyle = col; g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
    // cabeza triangular con apex en P y base a 'headLen' hacia (bx,by); devuelve el punto base M
    const cabeza = (P, bx, by, baseHalf, headLen) => { const M = { x: P.x + bx * headLen, y: P.y + by * headLen }; g.beginPath(); g.moveTo(P.x, P.y); g.lineTo(M.x + px * baseHalf, M.y + py * baseHalf); g.lineTo(M.x - px * baseHalf, M.y - py * baseHalf); g.closePath(); g.fill(); return M; };
    const linea = (hasta, w, glow) => { g.shadowColor = glow ? `rgba(${rgb},.6)` : 'transparent'; g.shadowBlur = glow || 0; g.lineWidth = Math.max(1, w); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(A.x + ex * hasta, A.y + ey * hasta); g.stroke(); g.shadowBlur = 0; };
    if (est === 'thin') {                         // FINA: hilo + punta pequeña y afilada
      const hl = Math.min(len * 0.5, 9 + gr); linea(len - hl * 0.6, Math.max(0.8, gr * 0.6), 0); cabeza(B, -ex, -ey, 3.5 + gr * 0.5, hl);
    } else if (est === 'wide') {                  // GORDA con iluminación
      const hl = Math.min(len * 0.6, 17 + gr * 1.8); linea(len - hl * 0.85, Math.max(3.4, gr * 2.4), 9); cabeza(B, -ex, -ey, 9 + gr * 1.4, hl);
    } else if (est === 'marker') {                // BLOQUE: rectángulo recto + punta de flecha normal
      const hl = Math.min(len * 0.55, 15 + gr), w = Math.max(3, gr * 1.5), M = { x: B.x - ex * hl, y: B.y - ey * hl };
      g.beginPath(); g.moveTo(A.x + px * w, A.y + py * w); g.lineTo(M.x + px * w, M.y + py * w); g.lineTo(M.x - px * w, M.y - py * w); g.lineTo(A.x - px * w, A.y - py * w); g.closePath(); g.fill();
      cabeza(B, -ex, -ey, w + 6 + gr, hl);
    } else if (est === 'sharp') {                 // CÓNICA: fina en la cola, se engorda hacia la punta, cabeza grande
      const hl = Math.min(len * 0.6, 16 + gr * 1.4), w0 = Math.max(0.6, gr * 0.4), w1 = Math.max(2.6, gr * 1.9), M = { x: B.x - ex * hl, y: B.y - ey * hl };
      g.beginPath(); g.moveTo(A.x + px * w0, A.y + py * w0); g.lineTo(M.x + px * w1, M.y + py * w1); g.lineTo(M.x - px * w1, M.y - py * w1); g.lineTo(A.x - px * w0, A.y - py * w0); g.closePath(); g.fill();
      cabeza(B, -ex, -ey, w1 + 7 + gr, hl);
    } else if (est === 'double') {                // DOBLE punta (en los dos extremos)
      const hl = Math.min(len * 0.4, 12 + gr * 1.2); linea(len, Math.max(1.6, gr), 5);
      cabeza(B, -ex, -ey, 7 + gr, hl); cabeza(A, ex, ey, 7 + gr, hl);
    } else {                                      // normal: línea + punta + glow suave
      const hl = Math.min(len * 0.5, 12 + gr * 1.3); linea(len - hl * 0.55, Math.max(1.6, gr * 1.1), 6); cabeza(B, -ex, -ey, 7 + gr, hl);
    }
    g.restore();
    anclas([A, B]);
  } else if (d.tipo === 'canal') {
    /* CANAL PARALELO: la misma linea compuesta de Catalyst (banda + dos bordes
       solidos + central punteada), pero trazada A MANO por el usuario (2 puntos).
       Color por pendiente: sube -> verde, baja -> rojo (igual que Catalyst). El
       semiancho de la banda sale del ATR de las velas (como en Catalyst), con un
       respaldo por rango visible si aun no hay ATR. */
    if (!A || !B) return;
    const geo = N._geo;
    let bandPx = 20;
    if (geo && geo.pMax > geo.pMin && geo.y1) {
      // Ancho EDITABLE: si el usuario lo ajusto (d.ancho, en PRECIO) se respeta; si
      // no, sale del ATR como en Catalyst y se guarda para poder estirarlo a mano.
      if (!(d.ancho > 0)) {
        let bp = 0;
        try { const atr = calcularATR(N.velas || []); if (atr > 0) bp = atr * 0.55; } catch (_) {}
        if (!(bp > 0)) bp = (geo.pMax - geo.pMin) * 0.028;
        d.ancho = bp;
      }
      bandPx = Math.max(6, Math.min(300, d.ancho * geo.y1 / (geo.pMax - geo.pMin)));
    }
    const sube = B.y <= A.y;                           // en pantalla la Y va invertida
    const crgb = sube ? '43,245,158' : '255,77,110';
    // TRAZO: al crearlo se dibuja de izquierda a derecha una vez (como en Catalyst).
    const now = performance.now(), dt = d._t0 ? (now - d._t0) : 1e9;
    const prog = dt < 0 ? 1 : Math.min(1, dt / 450);
    const Bx = A.x + (B.x - A.x) * prog, By = A.y + (B.y - A.y) * prog;
    g.save();
    // banda (zona) tenue
    g.fillStyle = `rgba(${crgb},.08)`;
    g.beginPath(); g.moveTo(A.x, A.y - bandPx); g.lineTo(Bx, By - bandPx); g.lineTo(Bx, By + bandPx); g.lineTo(A.x, A.y + bandPx); g.closePath(); g.fill();
    // dos bordes solidos
    g.strokeStyle = `rgba(${crgb},.75)`; g.lineWidth = Math.max(1.2, gr); g.setLineDash([]);
    g.beginPath(); g.moveTo(A.x, A.y - bandPx); g.lineTo(Bx, By - bandPx); g.moveTo(A.x, A.y + bandPx); g.lineTo(Bx, By + bandPx); g.stroke();
    // central punteada
    g.setLineDash([7, 6]); g.strokeStyle = `rgba(${crgb},.6)`; g.lineWidth = 1.4; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(Bx, By); g.stroke(); g.setLineDash([]);
    g.restore();
    if (prog >= 1) {
      // LUZ FLUIDA recorriendo las 3 lineas (central + 2 bordes), como la linea de Catalyst
      luzCanal(g, A.x, A.y, B.x, B.y, crgb, 0);
      luzCanal(g, A.x, A.y - bandPx, B.x, B.y - bandPx, crgb, 700);
      luzCanal(g, A.x, A.y + bandPx, B.x, B.y + bandPx, crgb, 1400);
      [A, B].forEach((P) => { g.fillStyle = `rgb(${crgb})`; g.beginPath(); g.arc(P.x, P.y, 3, 0, 6.283); g.fill(); });
      // TIRADOR DE ANCHO: cuadradito en el borde superior, al centro. Se arrastra
      // en vertical para estirar/encoger la banda (editable, como Catalyst).
      d._band = { ax: A.x, ay: A.y, bx: B.x, by: B.y, px: bandPx };   // bordes para arrastrar el ancho desde la propia linea
      { const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2 - bandPx; d._wHandle = { x: mx, y: my };
        g.fillStyle = '#0b0f16'; g.strokeStyle = `rgb(${crgb})`; g.lineWidth = 1.6;
        redondeado(g, mx - 4.5, my - 4.5, 9, 9, 2.5); g.fill(); g.stroke(); }
      anclas([A, B]);
    } else {
      d._wHandle = null; d._band = null;
      g.fillStyle = `rgb(${crgb})`; g.beginPath(); g.arc(Bx, By, 3.5, 0, 6.283); g.fill();   // cabeza del trazo
    }
  } else if (d.tipo === 'info' || d.tipo === 'ext' || d.tipo === 'angulo') {
    if (!A || !B) return;
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash); g.shadowColor = `rgba(${rgb},.55)`; g.shadowBlur = 6;
    if (d.tipo === 'ext') {   // LÍNEA EXTENDIDA: infinita por los dos lados
      const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, k = 4000 / L;
      g.beginPath(); g.moveTo(A.x - dx * k, A.y - dy * k); g.lineTo(B.x + dx * k, B.y + dy * k); g.stroke();
      g.setLineDash([]); g.shadowBlur = 0; anclas([A, B]); return;
    }
    g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.setLineDash([]); g.shadowBlur = 0;
    [A, B].forEach((P) => { g.fillStyle = col; g.beginPath(); g.arc(P.x, P.y, 3, 0, 6.283); g.fill(); });
    g.font = 'bold 10px ui-monospace,monospace';
    if (d.tipo === 'info') {   // LÍNEA DE INFORMACIÓN: Δprecio, Δ%, barras y tiempo entre los dos puntos
      const p0 = d.pts[0].p, p1 = d.pts[1].p, dp = p1 - p0, pct = p0 ? dp / p0 * 100 : 0;
      const bars = Math.round((d.pts[1].t - d.pts[0].t) / (_tfMs() || 1)), ms = Math.abs(d.pts[1].t - d.pts[0].t);
      const dur = ms >= 864e5 ? (ms / 864e5).toFixed(1) + 'd' : ms >= 36e5 ? (ms / 36e5).toFixed(1) + 'h' : Math.round(ms / 6e4) + 'm';
      const txt = `${dp >= 0 ? '+' : ''}${fmt(dp)}  (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)  ·  ${bars} bars  ·  ${dur}`;
      const tw = g.measureText(txt).width + 24, mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;   // +holgura: la barra NO monta el texto
      g.fillStyle = 'rgba(8,12,18,.92)'; g.strokeStyle = col; g.lineWidth = 1; redondeado(g, mx - tw / 2, my - 24, tw, 18, 5); g.fill(); g.stroke();
      g.fillStyle = dp >= 0 ? '#2ee86a' : '#ff5b6e'; g.textAlign = 'center'; g.fillText(txt, mx, my - 11); g.textAlign = 'left';
    } else {   // ÁNGULO DE TENDENCIA: horizontal de referencia + arco + grados
      const ang = Math.atan2(A.y - B.y, B.x - A.x), deg = ang * 180 / Math.PI, r = Math.min(60, Math.hypot(B.x - A.x, B.y - A.y) * 0.5);
      g.strokeStyle = `rgba(${rgb},.5)`; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(A.x + Math.sign(B.x - A.x || 1) * r * 1.4, A.y); g.stroke(); g.setLineDash([]);
      g.beginPath(); g.arc(A.x, A.y, r, B.x >= A.x ? -ang : Math.PI, B.x >= A.x ? 0 : Math.PI - ang, B.x >= A.x ? false : true); g.stroke();
      const txt = `${deg.toFixed(1)}°`, tw = g.measureText(txt).width + 18;
      g.fillStyle = col; redondeado(g, A.x + (B.x >= A.x ? r + 6 : -r - 6 - tw), A.y - 20, tw, 16, 4); g.fill(); g.fillStyle = '#04121a'; g.fillText(txt, A.x + (B.x >= A.x ? r + 11 : -r - 1 - tw), A.y - 8);
    }
    anclas([A, B]);
  } else if (d.tipo === 'hray') {   // RAYO HORIZONTAL: desde el punto hacia la derecha
    if (!A) return;
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(d.punteado === false ? [] : [7, 4]);
    g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(x1, A.y); g.stroke(); g.setLineDash([]);
    g.fillStyle = col; g.beginPath(); g.arc(A.x, A.y, 3, 0, 6.283); g.fill();
    g.font = 'bold 9px ui-monospace,monospace'; const et = fmt(d.pts[0].p); const tw = g.measureText(et).width + 18;
    g.fillStyle = col; redondeado(g, x1 - tw - 2, A.y - 8, tw, 16, 4); g.fill(); g.fillStyle = '#04121a'; g.fillText(et, x1 - tw + 3, A.y + 3.5);
    anclas([A]);
  } else if (d.tipo === 'cruzl') {   // CRUCE DE LÍNEAS: horizontal + vertical por el punto
    if (!A) return;
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(d.punteado === false ? [] : [7, 4]);
    g.beginPath(); g.moveTo(0, A.y); g.lineTo(x1, A.y); g.moveTo(A.x, 0); g.lineTo(A.x, y1); g.stroke(); g.setLineDash([]);
    g.font = 'bold 9px ui-monospace,monospace'; const et = fmt(d.pts[0].p); const tw = g.measureText(et).width + 18;
    g.fillStyle = col; redondeado(g, x1 - tw - 2, A.y - 8, tw, 16, 4); g.fill(); g.fillStyle = '#04121a'; g.fillText(et, x1 - tw + 3, A.y + 3.5);
    anclas([A]);
  } else if (d.tipo === 'regresion') {   // TENDENCIA DE REGRESIÓN: recta de mínimos cuadrados sobre los cierres del tramo + bandas ±2σ
    if (!A || !B) return;
    const t0 = Math.min(d.pts[0].t, d.pts[1].t), t1 = Math.max(d.pts[0].t, d.pts[1].t);
    const vs = (N.velas || []).filter((v) => v.t >= t0 && v.t <= t1);
    if (vs.length < 3) { g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.setLineDash([]); anclas([A, B]); return; }
    const n = vs.length; let sx = 0, sy = 0, sxx = 0, sxy = 0; vs.forEach((v, i) => { sx += i; sy += v.c; sxx += i * i; sxy += i * v.c; });
    const m = (n * sxy - sx * sy) / ((n * sxx - sx * sx) || 1), b = (sy - m * sx) / n;
    let ss = 0; vs.forEach((v, i) => { const e = v.c - (m * i + b); ss += e * e; }); const sd = Math.sqrt(ss / n) * 2;
    const P = (i, off) => dibAxy({ t: vs[i].t, p: m * i + b + off });
    const lin = (off, w, dsh) => { const a = P(0, off), z = P(n - 1, off); g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dsh); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(z.x, z.y); g.stroke(); g.setLineDash([]); return [a, z]; };
    const up = P(0, sd), uz = P(n - 1, sd), lo = P(0, -sd), lz = P(n - 1, -sd);
    g.fillStyle = `rgba(${rgb},.08)`; g.beginPath(); g.moveTo(up.x, up.y); g.lineTo(uz.x, uz.y); g.lineTo(lz.x, lz.y); g.lineTo(lo.x, lo.y); g.closePath(); g.fill();
    d._reg = { m: lin(0, gr, []), u: lin(sd, 1, [5, 4]), l: lin(-sd, 1, [5, 4]) };
    g.font = 'bold 9px ui-monospace,monospace';   // etiqueta CON fondo (antes flotaba sobre las velas = texto montado)
    { const et = `${m >= 0 ? '+' : ''}${fmt(m)}/bar · ±2σ`, tw = g.measureText(et).width + 14, ex = d._reg.m[1].x + 6, ey = d._reg.m[1].y;
      g.fillStyle = 'rgba(8,12,18,.92)'; g.strokeStyle = col; g.lineWidth = 1; redondeado(g, ex, ey - 8, tw, 16, 4); g.fill(); g.stroke();
      g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(et, ex + tw / 2, ey + 0.5); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; }
    anclas([A, B]);
  } else if (d.tipo === 'plano') {   // PLANO SUPERIOR/INFERIOR: línea inclinada A→B + línea plana al precio de A
    if (!A || !B) return;
    g.fillStyle = `rgba(${rgb},.08)`; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.lineTo(B.x, A.y); g.closePath(); g.fill();
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.moveTo(A.x, A.y); g.lineTo(B.x, A.y); g.stroke(); g.setLineDash([]);
    anclas([A, B]);
  } else if (d.tipo === 'horq' || d.tipo === 'schiff' || d.tipo === 'mschiff') {   // TRIDENTES (Andrews / Schiff / Schiff modificado)
    const C = d.pts[2] ? dibAxy(d.pts[2]) : null; if (!A || !B) return;
    const Bc = B, Cc = C || B;
    let O = { x: A.x, y: A.y };
    if (d.tipo === 'schiff') O = { x: A.x, y: (A.y + B.y) / 2 };
    if (d.tipo === 'mschiff') O = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    const M = { x: (Bc.x + Cc.x) / 2, y: (Bc.y + Cc.y) / 2 }, dx = M.x - O.x, dy = M.y - O.y, L = Math.hypot(dx, dy) || 1, k = 3000 / L;
    const ray = (P0) => [{ x: P0.x, y: P0.y }, { x: P0.x + dx * k, y: P0.y + dy * k }];
    const lines = [ray(O), ray(Bc), ray(Cc)]; d._horq = lines;
    g.fillStyle = `rgba(${rgb},.07)`; g.beginPath(); g.moveTo(lines[1][0].x, lines[1][0].y); g.lineTo(lines[1][1].x, lines[1][1].y); g.lineTo(lines[2][1].x, lines[2][1].y); g.lineTo(lines[2][0].x, lines[2][0].y); g.closePath(); g.fill();
    g.strokeStyle = `rgba(${rgb},.7)`; g.lineWidth = 1; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(Bc.x, Bc.y); g.lineTo(Cc.x, Cc.y); g.stroke(); g.setLineDash([]);
    g.strokeStyle = col; lines.forEach((Ln, i) => { g.lineWidth = i === 0 ? gr : Math.max(1, gr - 0.8); g.beginPath(); g.moveTo(Ln[0].x, Ln[0].y); g.lineTo(Ln[1].x, Ln[1].y); g.stroke(); });
    anclas(C ? [A, B, C] : [A, B]);
  } else if (d.tipo === 'rayo') {
    if (!A) return;
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(d.punteado === false ? [] : [7, 4]);
    g.beginPath(); g.moveTo(0, A.y); g.lineTo(x1, A.y); g.stroke(); g.setLineDash([]);
    g.font = 'bold 9px ui-monospace,monospace';
    const et = fmt(d.pts[0].p); const tw = g.measureText(et).width + 18;
    g.fillStyle = col; redondeado(g, x1 - tw - 2, A.y - 8, tw, 16, 4); g.fill();
    g.fillStyle = '#04121a'; g.fillText(et, x1 - tw + 3, A.y + 3.5);
    anclas([{ x: A.x, y: A.y }]);
  } else if (d.tipo === 'vert') {
    if (!A) return;
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(d.punteado === false ? [] : [7, 4]);
    g.beginPath(); g.moveTo(A.x, 0); g.lineTo(A.x, y1); g.stroke(); g.setLineDash([]);
    anclas([{ x: A.x, y: A.y }]);
  } else if (d.tipo === 'rect') {
    if (!A || !B) return;
    const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y), w = Math.abs(B.x - A.x), h = Math.abs(B.y - A.y);
    g.fillStyle = `rgba(${rgb},.10)`; g.fillRect(x, y, w, h);
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash); g.strokeRect(x, y, w, h); g.setLineDash([]);
    anclas([A, B]);
  } else if (d.tipo === 'circulo') {
    if (!A || !B) return;
    const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y), w = Math.abs(B.x - A.x), h = Math.abs(B.y - A.y);
    g.fillStyle = `rgba(${rgb},.10)`; g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash);
    g.beginPath(); g.arc(x + w / 2, y + h / 2, Math.max(1, Math.min(w, h) / 2), 0, 6.283); g.fill(); g.stroke(); g.setLineDash([]);
    anclas([A, B]);
  } else if (d.tipo === 'elipse') {   // óvalo = rectángulo con bordes MUY redondeados (píldora)
    if (!A || !B) return;
    const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y), w = Math.max(1, Math.abs(B.x - A.x)), h = Math.max(1, Math.abs(B.y - A.y));
    g.fillStyle = `rgba(${rgb},.10)`; g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash);
    redondeado(g, x, y, w, h, Math.min(w, h) / 2); g.fill(); g.stroke(); g.setLineDash([]);
    anclas([A, B]);
  } else if (d.tipo === 'triangulo') {
    if (!A || !B) return;
    const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y), w = Math.abs(B.x - A.x), h = Math.abs(B.y - A.y);
    g.fillStyle = `rgba(${rgb},.10)`; g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash);
    g.beginPath(); g.moveTo(x + w / 2, y); g.lineTo(x, y + h); g.lineTo(x + w, y + h); g.closePath(); g.fill(); g.stroke(); g.setLineDash([]);
    anclas([A, B]);
  } else if (d.tipo === 'curva' || d.tipo === 'dcurva') {   // curva (3 puntos): simple o doble (S)
    const C = d.pts[2] ? dibAxy(d.pts[2]) : null; if (!A || !B) return;
    const E = C || B, sm = [], NS = 24;
    let c1 = null, c2 = null;
    if (d.tipo === 'dcurva' && C) {   // S: controles a 1/4 y 3/4 de A->E, desplazados en sentidos OPUESTOS según B
      const dx = E.x - A.x, dy = E.y - A.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
      const amp = ((B.x - A.x) * nx + (B.y - A.y) * ny) * 1.6;
      c1 = { x: A.x + dx * 0.25 + nx * amp, y: A.y + dy * 0.25 + ny * amp };
      c2 = { x: A.x + dx * 0.75 - nx * amp, y: A.y + dy * 0.75 - ny * amp };
    }
    for (let i = 0; i <= NS; i++) { const t = i / NS, mt = 1 - t;
      if (c1) sm.push({ x: mt * mt * mt * A.x + 3 * mt * mt * t * c1.x + 3 * mt * t * t * c2.x + t * t * t * E.x, y: mt * mt * mt * A.y + 3 * mt * mt * t * c1.y + 3 * mt * t * t * c2.y + t * t * t * E.y });
      else sm.push({ x: mt * mt * A.x + 2 * mt * t * B.x + t * t * E.x, y: mt * mt * A.y + 2 * mt * t * B.y + t * t * E.y }); }
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash); g.shadowColor = `rgba(${rgb},.4)`; g.shadowBlur = 4;
    g.beginPath(); sm.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); g.setLineDash([]); g.shadowBlur = 0;
    d._poly = sm; anclas(C ? [A, B, C] : [A, B]);
  } else if (d.tipo === 'arco') {   // arco circular por 3 puntos (pasa por B)
    const C = d.pts[2] ? dibAxy(d.pts[2]) : null; if (!A || !B) return;
    let sm = [];
    if (C) {
      const ax = A.x, ay = A.y, bx = B.x, by = B.y, cx = C.x, cy = C.y, d2 = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
      if (Math.abs(d2) < 1e-6) sm = [A, B, C];
      else {
        const ux = ((ax * ax + ay * ay) * (by - cy) + (bx * bx + by * by) * (cy - ay) + (cx * cx + cy * cy) * (ay - by)) / d2;
        const uy = ((ax * ax + ay * ay) * (cx - bx) + (bx * bx + by * by) * (ax - cx) + (cx * cx + cy * cy) * (bx - ax)) / d2;
        const r = Math.hypot(ax - ux, ay - uy), a0 = Math.atan2(ay - uy, ax - ux), a1 = Math.atan2(cy - uy, cx - ux);
        const samp = (f, t) => { const s = []; for (let i = 0; i <= 22; i++) { const a = f + (t - f) * i / 22; s.push({ x: ux + r * Math.cos(a), y: uy + r * Math.sin(a) }); } return s; };
        let t1 = a1; while (t1 <= a0) t1 += 6.2832; let t2 = a1; while (t2 >= a0) t2 -= 6.2832;
        const s1 = samp(a0, t1), s2 = samp(a0, t2);
        sm = (Math.hypot(s1[11].x - bx, s1[11].y - by) <= Math.hypot(s2[11].x - bx, s2[11].y - by)) ? s1 : s2;   // el sentido que pasa por B
      }
    } else sm = [A, B];
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash); g.shadowColor = `rgba(${rgb},.4)`; g.shadowBlur = 4;
    g.beginPath(); sm.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); g.setLineDash([]); g.shadowBlur = 0;
    d._poly = sm; anclas(C ? [A, B, C] : [A, B]);
  } else if (d.tipo === 'rrect') {   // rectángulo rotado: borde A->B, C fija el ancho perpendicular
    const C = d.pts[2] ? dibAxy(d.pts[2]) : null; if (!A || !B) return;
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash); g.fillStyle = `rgba(${rgb},.10)`;
    if (C) {
      const dx = B.x - A.x, dy = B.y - A.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, hh = (C.x - B.x) * nx + (C.y - B.y) * ny;
      const p = [{ x: A.x, y: A.y }, { x: B.x, y: B.y }, { x: B.x + nx * hh, y: B.y + ny * hh }, { x: A.x + nx * hh, y: A.y + ny * hh }];
      g.beginPath(); p.forEach((q, i) => i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y)); g.closePath(); g.fill(); g.stroke();
      d._poly = [p[0], p[1], p[2], p[3], p[0]];
    } else { g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); d._poly = [A, B]; }
    g.setLineDash([]); anclas(C ? [A, B, C] : [A, B]);
  } else if (d.tipo === 'poli') {   // polilínea: un vértice por clic
    if (d.pts.length < 2) { if (A) { g.fillStyle = col; g.beginPath(); g.arc(A.x, A.y, 3, 0, 6.283); g.fill(); } return; }
    const P = d.pts.map((pt) => dibAxy(pt));
    g.strokeStyle = col; g.lineWidth = gr; g.setLineDash(dash); g.shadowColor = `rgba(${rgb},.4)`; g.shadowBlur = 4;
    g.beginPath(); P.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); g.setLineDash([]); g.shadowBlur = 0;
    d._poly = P; anclas(P);
  } else if (d.tipo === 'rangoia') {   // AI Range: franja vertical (dos líneas) que la IA analiza
    if (!A || !B) return;
    const xL = Math.min(A.x, B.x), xR = Math.max(A.x, B.x);
    g.fillStyle = 'rgba(167,139,250,.08)'; g.fillRect(xL, 0, xR - xL, y1);
    g.save(); g.strokeStyle = '#a78bfa'; g.lineWidth = 1.6; g.shadowColor = 'rgba(167,139,250,.6)'; g.shadowBlur = 6;
    g.beginPath(); g.moveTo(A.x, 0); g.lineTo(A.x, y1); g.moveTo(B.x, 0); g.lineTo(B.x, y1); g.stroke(); g.restore();
    g.fillStyle = '#c9b6ff'; g.font = '700 10px ui-monospace,monospace'; g.textAlign = 'center';
    g.fillText('✦ AI RANGE', (xL + xR) / 2, 12); g.textAlign = 'left';
    d._fx0 = xL; d._fx1 = xR; d._fy0 = 0; d._fy1 = y1;
    anclas([A, B]);
  } else if (d.tipo === 'fib') {
    if (!A || !B) return;
    const p0 = d.pts[0].p, p1 = d.pts[1].p;
    const niveles = d.niveles || DIB_FIBS;
    const etiquetas = d.etiquetas || null;   // SL/Entry/TP a la derecha; null = número
    const x = Math.min(A.x, B.x), w = Math.abs(B.x - A.x) || (x1 - x), xR = x + w;
    const colAt = (k) => d.colores ? (d.colores[k] || col) : col;
    const al = (d.intensidad != null) ? d.intensidad : 1;
    // inicioEn0 (Gann): nivel 0 = PRIMER punto, crece hacia el SEGUNDO. Fib normal: nivel 1 = primer punto, 0 = segundo.
    const ys = niveles.map((f) => N._geo.Y(d.inicioEn0 ? (p0 + (p1 - p0) * f) : (p1 + (p0 - p1) * f)));
    // Límites REALES dibujados (incluye niveles fuera de [0,1] como 1.243): para agarrar/estirar todo el rango.
    const _ysF = ys.filter((v) => Number.isFinite(v));
    d._fx0 = x; d._fx1 = xR;
    d._fy0 = _ysF.length ? Math.min.apply(null, _ysF) : null;
    d._fy1 = _ysF.length ? Math.max.apply(null, _ysF) : null;
    // Iluminación que respira (lenta, suave; no neón): halo base visible + sube y baja despacio.
    const _ph = 0.5 + 0.5 * Math.sin(performance.now() / 560);
    const _glow = 2.6 + _ph * 4, _glowA = (0.34 + _ph * 0.4).toFixed(3);
    // FONDO (Gann): capa oscura MUY tenue tras la cuadrícula (no tapa las velas).
    if (d.fondo) {
      g.globalAlpha = al; g.fillStyle = 'rgba(8,11,17,.11)'; g.fillRect(x, d._fy0, w, d._fy1 - d._fy0); g.globalAlpha = 1;
    }
    // FRANJAS vivas: la zona que va hacia el TP en VERDE claro, la del SL en ROJO, entre entradas su propio color.
    if (d.franjas !== false) {
      for (let k = 0; k < niveles.length - 1; k++) {
        const y0b = ys[k], y1b = ys[k + 1]; if (y0b == null || y1b == null) continue;
        let fill = colAt(k);
        if (etiquetas) {
          const up = etiquetas[k] || '', lo = etiquetas[k + 1] || '';
          if (/TP/i.test(lo)) fill = _FC.verdeClaro;      // entrada -> take profit
          else if (/SL/i.test(up)) fill = _FC.rojo;       // entrada -> stop loss
        }
        g.globalAlpha = al; g.fillStyle = `rgba(${_hex2rgb(fill)},.08)`; g.fillRect(x, Math.min(y0b, y1b), w, Math.abs(y1b - y0b)); g.globalAlpha = 1;
      }
    }
    // LÍNEAS con iluminación que respira + etiqueta al lado DERECHO (label SL/Entry/TP, o el % en Standard). Sin número encima.
    niveles.forEach((f, k) => {
      const yf = ys[k], cc = colAt(k); if (yf == null) return;
      g.save(); g.globalAlpha = al; g.strokeStyle = cc; g.lineWidth = 1.5;
      g.shadowColor = `rgba(${_hex2rgb(cc)},${_glowA})`; g.shadowBlur = _glow;
      g.beginPath(); g.moveTo(x, yf); g.lineTo(xR, yf); g.stroke(); g.restore();
      const lab = etiquetas ? (etiquetas[k] || '') : `${(f * 100).toFixed(1).replace(/\.0$/, '')}%`;
      if (lab) {
        g.save(); g.font = '800 9px ui-monospace,monospace'; const tw = g.measureText(lab).width;
        g.shadowColor = `rgba(${_hex2rgb(cc)},${_glowA})`; g.shadowBlur = _glow + 1;
        g.fillStyle = cc; redondeado(g, xR + 3, yf - 7.5, tw + 10, 15, 3.5); g.fill();
        g.shadowBlur = 0; g.fillStyle = '#0b0e12'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(lab, xR + 8, yf + 0.5);
        g.restore(); g.textBaseline = 'alphabetic';
      }
    });
    // Diagonal punteada del nivel 1 (primer punto) a la proyección del 0 (segundo): sale del 1 y llega al 0.
    g.save(); g.strokeStyle = `rgba(${rgb},.6)`; g.lineWidth = 1; g.setLineDash([5, 4]);
    g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke(); g.setLineDash([]); g.restore();
    anclas([A, B]);
  } else if (d.tipo === 'brush') {
    if (d.pts.length < 2) { if (A) { g.fillStyle = col; g.beginPath(); g.arc(A.x, A.y, gr * 0.7, 0, 6.283); g.fill(); } return; }
    const est = d.brushEstilo || 'basic';
    const P = d.pts.map((pt) => dibAxy(pt));
    g.lineJoin = 'round'; g.lineCap = 'round';
    if (est === 'line') {                                    // trazo RECTO: segmentos rectos; nuevo vértice al cambiar de dirección
      const simp = [P[0]]; let last = P[0];
      for (let k = 1; k < P.length - 1; k++) {
        const a = Math.atan2(P[k].y - last.y, P[k].x - last.x), b = Math.atan2(P[k + 1].y - P[k].y, P[k + 1].x - P[k].x);
        let da = Math.abs(a - b); if (da > Math.PI) da = 6.2832 - da;
        if (da > 0.35 && Math.hypot(P[k].x - last.x, P[k].y - last.y) > 8) { simp.push(P[k]); last = P[k]; }
      }
      simp.push(P[P.length - 1]);
      g.strokeStyle = col; g.lineWidth = gr + 0.4; g.beginPath(); simp.forEach((p, k) => k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke();
    } else if (est === 'highlighter') {                      // resaltador: grueso y translúcido
      g.save(); g.globalAlpha = 0.3; g.strokeStyle = col; g.lineWidth = Math.max(10, gr * 4); g.lineCap = 'butt';
      g.beginPath(); P.forEach((p, k) => k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); g.restore();
    } else if (est === 'double') {                           // doble línea paralela
      const off = Math.max(3, gr + 2);
      [-off, off].forEach((s) => { g.strokeStyle = col; g.lineWidth = Math.max(1, gr * 0.8); g.beginPath(); P.forEach((p, k) => k ? g.lineTo(p.x, p.y + s) : g.moveTo(p.x, p.y + s)); g.stroke(); });
    } else if (est === 'smooth') {                           // estabilizado: MUY refinado, casi sin temblor
      let S = P;
      // 1) más pasadas de promediado ponderado (quita el temblor fino de la mano)
      for (let pass = 0; pass < 9; pass++) S = S.map((p, k) => (k === 0 || k === S.length - 1) ? p : { x: (S[k - 1].x + p.x * 2 + S[k + 1].x) / 4, y: (S[k - 1].y + p.y * 2 + S[k + 1].y) / 4 });
      g.shadowColor = `rgba(${rgb},.4)`; g.shadowBlur = 3; g.strokeStyle = col; g.lineWidth = gr + 0.4;
      // 2) curvas cuadráticas por los puntos medios (trazo continuo y liso, sin esquinas)
      g.beginPath();
      if (S.length < 3) { S.forEach((p, k) => k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); }
      else { g.moveTo(S[0].x, S[0].y); for (let k = 1; k < S.length - 1; k++) { const mx = (S[k].x + S[k + 1].x) / 2, my = (S[k].y + S[k + 1].y) / 2; g.quadraticCurveTo(S[k].x, S[k].y, mx, my); } g.lineTo(S[S.length - 1].x, S[S.length - 1].y); }
      g.stroke(); g.shadowBlur = 0;
    } else {                                                 // 'basic': trazo libre
      g.shadowColor = `rgba(${rgb},.4)`; g.shadowBlur = 4; g.strokeStyle = col; g.lineWidth = gr + 0.4;
      g.beginPath(); P.forEach((p, k) => k ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)); g.stroke(); g.shadowBlur = 0;
    }
  } else if (d.tipo === 'marca') {
    if (!A) return;
    const rr = Math.max(13, d.tam ? d.tam + 6 : 15);
    // relleno translúcido del color + borde sólido del mismo color (se ve llamativo sin tapar)
    g.save();
    g.shadowColor = `rgba(${rgb},.5)`; g.shadowBlur = 8;
    g.fillStyle = `rgba(${rgb},.32)`; g.beginPath(); g.arc(A.x, A.y, rr, 0, 6.283); g.fill();
    g.restore();
    g.strokeStyle = col; g.lineWidth = 2.4; g.beginPath(); g.arc(A.x, A.y, rr, 0, 6.283); g.stroke();
    // número dentro, siempre legible: relleno del color + halo oscuro de contraste
    const nn = String(d._n || 1);
    g.font = `900 ${Math.round(rr * 1.2)}px "Chakra Petch", system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = Math.max(3, rr * 0.34);
    g.strokeStyle = 'rgba(11,15,22,.92)'; g.strokeText(nn, A.x, A.y + rr * 0.06);
    g.fillStyle = col; g.fillText(nn, A.x, A.y + rr * 0.06);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    if (sel) { g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(A.x, A.y, rr + 4, 0, 6.283); g.stroke(); }
  } else if (d.tipo === 'texto') {
    if (!A) return;
    const fs = d.tam || 15;
    g.font = `bold ${fs}px "Plus Jakarta Sans", system-ui, sans-serif`;
    const tw = g.measureText(d.txt || '…').width;
    const bh = fs + 10, by = A.y - Math.round(fs * 0.82);
    d._w = tw + 14; d._fs = fs;
    g.fillStyle = 'rgba(11,15,22,.82)'; redondeado(g, A.x - 5, by, tw + 14, bh, 6); g.fill();
    g.strokeStyle = `rgba(${rgb},.55)`; g.lineWidth = 1; redondeado(g, A.x - 5, by, tw + 14, bh, 6); g.stroke();
    g.fillStyle = col; g.textAlign = 'left'; g.fillText(d.txt || '…', A.x + 2, A.y + Math.round(fs * 0.30));
    if (sel) { g.strokeStyle = '#fff'; g.lineWidth = 1.4; redondeado(g, A.x - 5, by, tw + 14, bh, 6); g.stroke(); }
  } else if (d.tipo === 'regla') {
    if (!A || !B) return;
    const alza = d.pts[1].p >= d.pts[0].p;
    const cc = alza ? '#2ee86a' : '#ff3b52', crgb = alza ? '46,232,106' : '255,59,82';
    const x = Math.min(A.x, B.x), y = Math.min(A.y, B.y), w = Math.abs(B.x - A.x), h = Math.abs(B.y - A.y);
    g.fillStyle = `rgba(${crgb},.12)`; g.fillRect(x, y, w, h);
    g.strokeStyle = cc; g.lineWidth = 1.4; g.setLineDash([5, 4]); g.strokeRect(x, y, w, h); g.setLineDash([]);
    g.strokeStyle = cc; g.lineWidth = 1.6; g.beginPath(); g.moveTo(A.x, A.y); g.lineTo(B.x, B.y); g.stroke();
    anclas([A, B]);
    // ── Datos DENTRO de la proyección: pegados al extremo, tarjeta bonita ──
    const dp = ((d.pts[1].p - d.pts[0].p) / d.pts[0].p) * 100;
    const velas = Math.abs(Math.round((d.pts[1].t - d.pts[0].t) / _tfMs()));
    const dias = Math.abs(d.pts[1].t - d.pts[0].t) / 86400000;
    const tTxt = dias >= 1 ? `${dias.toFixed(dias < 10 ? 1 : 0)} d` : `${Math.round(dias * 24)} h`;
    tarjetaMedida(g, x, y, w, h, alza, cc, crgb, `${dp >= 0 ? '+' : ''}${dp.toFixed(2)}%`,
      [['VELAS', String(velas)], ['TIEMPO', tTxt]], x1, y1);
  } else if (d.tipo === 'poslarga' || d.tipo === 'poscorta') {
    if (!A || !B) return;
    const largo = d.tipo === 'poslarga';
    const pe = d.pts[0].p;
    // Default de tamaño RELATIVO a lo visible: un 1% fijo en EUR/forex salia gigantesco (TP/SL fuera de
    // pantalla, imposible de editar). Se limita a ~12% del rango visible; en cripto 1% < 12% de la vista,
    // asi que queda igual que antes. Solo aplica cuando la posicion no trae pTarget/pStop propios.
    const _vr = (N._geo && N._geo.pMax > N._geo.pMin) ? (N._geo.pMax - N._geo.pMin) : Math.abs(pe) * 0.02;
    const _off = Math.min(Math.abs(pe) * 0.01, _vr * 0.12) || Math.abs(pe) * 0.01;
    const pT = (d.pTarget != null) ? d.pTarget : pe + (largo ? _off : -_off);
    const pS = (d.pStop != null) ? d.pStop : pe - (largo ? _off : -_off) * 0.5;
    const ye = A.y, yt = N._geo.Y(pT), ys = N._geo.Y(pS);
    const x = Math.min(A.x, B.x), w = Math.abs(B.x - A.x) || 130;
    /* ── Mantener la posicion VISIBLE al cambiar de temporalidad ──
       La caja se ancla al TIEMPO; al bajar/subir la temporalidad la ventana cargada
       cubre otro tramo y la caja se iba fuera del plot: solo quedaban las etiquetas
       del eje. Pero los niveles (entrada/TP/SL) son referencias de PRECIO y deben
       verse SIEMPRE. Se recorta el dibujo al plot [0,x1]; si la caja queda del todo
       fuera, las lineas se extienden a lo ancho (sin el relleno pesado). El caso
       normal (caja dentro) queda EXACTAMENTE igual: bxL=x, bxR=x+w. */
    /* Caja fuera del plot por la DERECHA (posición proyectada por delante del precio, p. ej. las de un analista, al volver
       a entrar con la vista por defecto): antes se extendían las líneas a TODO lo ancho y la gráfica quedaba rayada de lado
       a lado. Ahora se dibuja solo un tramo corto pegado al borde derecho (los niveles siguen visibles ahí y en el eje).
       Caja fuera por la IZQUIERDA (ya quedó atrás en el tiempo): se mantiene el comportamiento de siempre. */
    /* [CAMBIO] Caja fuera por la DERECHA: antes solo quedaba un tramo corto con las 3 rayas y los botones de copiar,
       sin relleno ni tiradores: parecia una herramienta rota ("tres rayas de colores", no se podia editar). Ahora la
       caja se PEGA al borde derecho con su ancho completo, con zonas y tiradores, y se edita como cualquier otra
       (la geometria real queda en d._pos, que es lo que usa interaccion.js para agarrarla). */
    const _fueraIzq = (x + w < 2), _fueraDer = (x > x1 - 2), _fuera = _fueraIzq;
    const _wVis = Math.max(40, Math.min(w, Math.round(x1 * 0.6)));
    const bxL = _fueraDer ? Math.max(0, x1 - _wVis) : (_fueraIzq ? 0 : Math.max(0, Math.min(x, x1)));
    const bxR = _fueraIzq ? x1 : (_fueraDer ? x1 : Math.max(0, Math.min(x + w, x1)));
    const bw = bxR - bxL;
    const gr = d.grosor || 2, inten = d.intensidad != null ? d.intensidad : 1;
    const cT = d.cTarget || '#2ee86a', cE = d.cEntry || '#eaecef', cS = d.cStop || '#ff3b52';
    const rgbT = _hex2rgb(cT), rgbS = _hex2rgb(cS);
    // zonas de ganancia/riesgo (intensidad ajustable). Si la caja quedo fuera de vista
    // no se rellena (seria tinta por toda la grafica); solo se dejan las lineas.
    if (!_fuera) {
      g.fillStyle = `rgba(${rgbT},${(0.16 * inten).toFixed(3)})`; g.fillRect(bxL, Math.min(ye, yt), bw, Math.abs(yt - ye));
      g.fillStyle = `rgba(${rgbS},${(0.16 * inten).toFixed(3)})`; g.fillRect(bxL, Math.min(ye, ys), bw, Math.abs(ys - ye));
    }
    // 3 líneas: objetivo, entrada, stop (color y grosor propios). En Multichart,
    // cada una lleva su etiqueta de precio a la izquierda, como en Reaction Zones.
    [[cT, yt, pT], [cE, ye, pe], [cS, ys, pS]].forEach((r) => {
      g.strokeStyle = r[0]; g.lineWidth = sel ? gr + 0.6 : gr; g.beginPath(); g.moveTo(bxL, r[1]); g.lineTo(bxR, r[1]); g.stroke();
      if (sel && !_fuera) { g.fillStyle = '#fff'; g.strokeStyle = r[0]; g.lineWidth = 2; [bxL, bxR].forEach((xx) => { g.beginPath(); g.arc(xx, r[1], 4, 0, 6.283); g.fill(); g.stroke(); }); }
    });
    // Rayas PUNTEADAS hasta el borde del plot. La ETIQUETA de precio (TP/EN/SL) va
    // en el EJE de la derecha, igual que Reaction Zones; pero dibujarHerramientas
    // recorta el lienzo al plot (clip a x1), asi que la etiqueta se pinta DESPUES,
    // fuera del recorte (ver el segundo pase en dibujarHerramientas). Aqui solo se
    // dejan las rayas dentro del plot y se guardan los datos de cada nivel.
    [['TP', pT, yt, cT], ['EN', pe, ye, cE], ['SL', pS, ys, cS]].forEach(([lab, pr, yy, col]) => {
      g.setLineDash([2, 3]); g.lineWidth = 1; g.strokeStyle = `rgba(${_hex2rgb(col)},.85)`;
      g.beginPath(); g.moveTo(bxR, yy); g.lineTo(x1 - 22, yy); g.stroke(); g.setLineDash([]);   // deja hueco para el boton de copiar
      // Boton de COPIAR el precio, DENTRO de la grafica (a la izquierda del eje), para no chocar
      // con la barra vertical de precios. Igual que la X de entry del clic derecho. Se guarda su
      // region clicable; el clic lo atiende barra.js.
      iconoCopiar(g, x1 - 12, yy, col);
      N._copyHits.push({ x: x1 - 22, y: yy - 9, w: 21, h: 18, p: fmt(pr).replace(/,/g, '') });
    });
    d._ejeTPSL = [['TP', pT, yt, cT], ['EN', pe, ye, cE], ['SL', pS, ys, cS]];
    d._pos = { x: bxL, w: bw, yt, ye, ys };   // geometria DIBUJADA (recortada al plot): es la que usa interaccion.js para agarrar lineas, zonas y bordes
    const gPct = ((pT - pe) / pe) * 100, rPct = ((pS - pe) / pe) * 100;
    const rr = Math.abs(rPct) > 0 ? Math.abs(gPct / rPct) : 0;
    const acc = largo ? '#2ee86a' : '#ff3b52', accRGB = largo ? '46,232,106' : '255,59,82';

    // ── Mini-cuadro cuando está oculta (clic para volver a mostrar) ──
    if (d.oculto) {
      const mp = _anclaTarjeta(d.cardPos, bxL, bw, yt, ye, ys, 20, 20, x1, y1);
      g.save(); g.shadowColor = `rgba(${accRGB},.55)`; g.shadowBlur = 9;
      g.fillStyle = acc; redondeado(g, mp.cx, mp.cy, 20, 20, 6); g.fill(); g.restore();
      g.fillStyle = '#0b0f16'; g.font = '800 12px "Chakra Petch",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(largo ? 'L' : 'S', mp.cx + 10, mp.cy + 10.5); g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      d._miniBtn = { x: mp.cx, y: mp.cy, w: 20, h: 20 }; d._hideBtn = d._arrL = d._arrR = null;
      g.shadowBlur = 0; g.globalAlpha = 1; return;
    }
    d._miniBtn = null;

    // ── Tarjeta de presentación ──
    const cw = 226, ch = 140;
    const cyMid = (Math.min(yt, ye, ys) + Math.max(yt, ye, ys)) / 2;
    const ap = _anclaTarjeta(d.cardPos, bxL, bw, yt, ye, ys, cw, ch, x1, y1);
    const cx = ap.cx, cy = ap.cy;
    g.save(); g.shadowColor = 'rgba(0,0,0,.62)'; g.shadowBlur = 22;
    g.fillStyle = 'rgba(12,16,23,.97)'; redondeado(g, cx, cy, cw, ch, 16); g.fill(); g.restore();
    g.strokeStyle = `rgba(${accRGB},.45)`; g.lineWidth = 1.2; redondeado(g, cx, cy, cw, ch, 16); g.stroke();
    g.fillStyle = acc; redondeado(g, cx, cy + 14, 4, ch - 28, 2); g.fill();
    g.textAlign = 'left';
    g.fillStyle = acc; g.font = '800 11px "Chakra Petch", system-ui, sans-serif';
    g.fillText(largo ? 'LONG POSITION' : 'SHORT POSITION', cx + 16, cy + 23);
    // botón Hide (arriba a la derecha)
    const hb = { x: cx + cw - 30, y: cy + 10, w: 20, h: 16 };
    g.fillStyle = 'rgba(255,255,255,.07)'; redondeado(g, hb.x, hb.y, hb.w, hb.h, 5); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 1.3;
    g.beginPath(); g.moveTo(hb.x + 5, hb.y + 8); g.lineTo(hb.x + 15, hb.y + 8); g.stroke();   // icono "menos" (hide)
    d._hideBtn = hb;
    const colX = cx + 16;
    // TAKE PROFIT
    g.fillStyle = '#79838f'; g.font = 'bold 9px "Plus Jakarta Sans", system-ui, sans-serif'; g.fillText('TAKE PROFIT', colX, cy + 46);
    g.save(); g.shadowColor = 'rgba(46,232,106,.65)'; g.shadowBlur = 14;
    g.fillStyle = cT; g.font = '800 29px "Chakra Petch", system-ui, sans-serif';
    g.fillText(`+${Math.abs(gPct).toFixed(2)}%`, colX, cy + 75); g.restore();
    // STOP LOSS (rojo intenso)
    g.fillStyle = '#79838f'; g.font = 'bold 9px "Plus Jakarta Sans", system-ui, sans-serif'; g.fillText('STOP LOSS', colX, cy + 99);
    g.save(); g.shadowColor = `rgba(${rgbS},.65)`; g.shadowBlur = 14;
    g.fillStyle = cS; g.font = '800 25px "Chakra Petch", system-ui, sans-serif';
    g.fillText(`−${Math.abs(rPct).toFixed(2)}%`, colX, cy + 125); g.restore();
    // R:R a la derecha, divisor bien separado del número
    const rx = cx + cw - 42, divX = cx + cw - 78;
    g.strokeStyle = 'rgba(255,255,255,.09)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(divX, cy + 40); g.lineTo(divX, cy + ch - 34); g.stroke();
    g.textAlign = 'center';
    g.fillStyle = '#79838f'; g.font = 'bold 9px "Plus Jakarta Sans", system-ui, sans-serif'; g.fillText('R : R', rx, cy + 58);
    g.save(); g.shadowColor = 'rgba(232,184,75,.55)'; g.shadowBlur = 12;
    g.fillStyle = '#E8B84B'; g.font = '800 30px "Chakra Petch", system-ui, sans-serif';
    g.fillText(rr.toFixed(1), rx, cy + 90); g.restore();
    // flechas ← → debajo del R:R para reubicar la tarjeta
    const ay2 = cy + ch - 20;
    const alF = { x: rx - 24, y: ay2 - 9, w: 18, h: 18 }, arF = { x: rx + 6, y: ay2 - 9, w: 18, h: 18 };
    [[alF, -1], [arF, 1]].forEach((f) => {
      g.fillStyle = 'rgba(255,255,255,.06)'; redondeado(g, f[0].x, f[0].y, 18, 18, 5); g.fill();
      g.strokeStyle = '#aeb6bf'; g.lineWidth = 1.6; g.beginPath();
      const mx = f[0].x + 9, my = f[0].y + 9;
      if (f[1] < 0) { g.moveTo(mx + 3, my - 4); g.lineTo(mx - 3, my); g.lineTo(mx + 3, my + 4); }
      else { g.moveTo(mx - 3, my - 4); g.lineTo(mx + 3, my); g.lineTo(mx - 3, my + 4); }
      g.stroke();
    });
    d._arrL = alF; d._arrR = arF;
    g.textAlign = 'left';
  }
  g.shadowBlur = 0; g.globalAlpha = 1;
}

/* Ancla de la tarjeta/mini según el lado elegido (der/izq/arriba/abajo) */
function _anclaTarjeta(pos, x, w, yt, ye, ys, cw, ch, x1, y1) {
  const yTop = Math.min(yt, ye, ys), yBot = Math.max(yt, ye, ys), cyMid = (yTop + yBot) / 2;
  let cx, cy;
  pos = pos || 'der';
  if (pos === 'izq') { cx = x - cw - 12; cy = cyMid - ch / 2; }
  else if (pos === 'arriba') { cx = x + w / 2 - cw / 2; cy = yTop - ch - 10; }
  else if (pos === 'abajo') { cx = x + w / 2 - cw / 2; cy = yBot + 10; }
  else { cx = x + w + 12; cy = cyMid - ch / 2; }   // 'der' por defecto
  cx = Math.max(4, Math.min(x1 - cw - 4, cx));
  cy = Math.max(4, Math.min(y1 - ch - 4, cy));
  return { cx, cy };
}

/* Tarjeta de la regla, pegada a la proyección (arriba si sube, abajo si baja) */
function tarjetaMedida(g, x, y, w, h, alza, cc, crgb, pct, pills, x1, y1) {
  const cw = 194, chh = 86;
  let cx = x + w / 2 - cw / 2; cx = Math.max(4, Math.min(x1 - cw - 4, cx));
  let cy = alza ? y - chh - 8 : y + h + 8;
  if (cy < 4) cy = y + h + 8; if (cy + chh > y1 - 4) cy = Math.max(4, y - chh - 8);
  g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 20;
  g.fillStyle = 'rgba(12,16,23,.97)'; redondeado(g, cx, cy, cw, chh, 15); g.fill(); g.restore();
  g.strokeStyle = `rgba(${crgb},.5)`; g.lineWidth = 1.2; redondeado(g, cx, cy, cw, chh, 15); g.stroke();
  g.fillStyle = cc; redondeado(g, cx, cy + 13, 4, chh - 26, 2); g.fill();   // franja de acento
  // Porcentaje ENORME con luz del color
  g.save();
  g.shadowColor = `rgba(${crgb},.8)`; g.shadowBlur = 16;
  g.fillStyle = cc; g.font = '800 44px "Chakra Petch", system-ui, sans-serif'; g.textAlign = 'left';
  g.fillText(pct, cx + 16, cy + 50); g.restore();
  // Pastillas de velas / tiempo, con la etiqueta y el valor bien separados
  let px = cx + 16; const py = cy + 60;
  pills.forEach((p) => {
    g.font = 'bold 13px "Plus Jakarta Sans", system-ui, sans-serif';
    const wLab = (() => { g.font = 'bold 8px "Plus Jakarta Sans", system-ui, sans-serif'; return g.measureText(p[0]).width; })();
    g.font = 'bold 13px "Plus Jakarta Sans", system-ui, sans-serif';
    const wVal = g.measureText(p[1]).width;
    const wv = wLab + wVal + 28;   // etiqueta + separación + valor + margen
    g.fillStyle = 'rgba(255,255,255,.06)'; redondeado(g, px, py, wv, 22, 7); g.fill();
    g.textAlign = 'left';
    g.fillStyle = '#79838f'; g.font = 'bold 8px "Plus Jakarta Sans", system-ui, sans-serif';
    g.fillText(p[0], px + 10, py + 14.5);
    g.fillStyle = '#eef2f6'; g.font = 'bold 13px "Plus Jakarta Sans", system-ui, sans-serif';
    g.fillText(p[1], px + 10 + wLab + 8, py + 15);
    px += wv + 8;
  });
}

/* Icono de copiar (dos hojas) en una pastilla oscura, centrado en (cx, cy). */
function iconoCopiar(g, cx, cy, col) {
  g.save();
  g.fillStyle = 'rgba(11,15,22,.92)'; redondeado(g, cx - 9, cy - 9, 18, 18, 5); g.fill();
  g.strokeStyle = `rgba(${_hex2rgb(col)},.5)`; g.lineWidth = 1; redondeado(g, cx - 9, cy - 9, 18, 18, 5); g.stroke();
  g.strokeStyle = col; g.lineWidth = 1.2; g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(cx - 4, cy + 1); g.lineTo(cx - 4, cy - 5); g.lineTo(cx + 2, cy - 5); g.stroke();   // hoja trasera (esquina visible)
  g.beginPath(); redondeado(g, cx - 2, cy - 2, 7, 7, 1.5); g.stroke();   // hoja delantera
  g.restore();
}

export function dibujarHerramientas(g, x1, y1) {
  const lista = N.dibujos || [];
  N._copyHits = [];   // regiones clicables del boton de copiar precio (se reconstruyen en cada repintado)
  if (!lista.length && !N.dib && !N.gomaBox) return;
  g.save();
  g.beginPath(); g.rect(0, 0, x1, y1); g.clip();
  let _mk = 0; lista.forEach((d) => { if (d.tipo === 'marca') d._n = ++_mk; });
  lista.forEach((d, i) => dibujarUno(g, d, x1, y1, i === N.sel));
  if (N.dib) dibujarUno(g, N.dib, x1, y1, false);
  if (N.gomaBox) {
    const b = N.gomaBox;
    g.fillStyle = 'rgba(255,59,82,.12)'; g.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
    g.strokeStyle = 'rgba(255,80,100,.9)'; g.lineWidth = 1.4; g.setLineDash([6, 4]);
    g.strokeRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); g.setLineDash([]);
  }
  g.restore();
  // Segundo pase SIN el recorte del plot: las etiquetas TP/EN/SL de las posiciones
  // manuales (poslarga/poscorta) van en el EJE de precios, a la derecha de x1, igual
  // que Reaction Zones. Dentro del clip a x1 se borraban. Solo corre si hay posicion.
  { const W = (N._geo && N._geo.W) || (x1 + 66), mDer = Math.max(44, W - x1 - 4);
    const conEje = (N.dibujos || []).concat(N.dib ? [N.dib] : []).filter((d) => (d.tipo === 'poslarga' || d.tipo === 'poscorta') && d._ejeTPSL && !d.sinEje);
    if (conEje.length && (W - x1) > 10) {
      g.save(); g.beginPath(); g.rect(x1, 0, W - x1, y1); g.clip();
      g.font = '800 9px ui-monospace, monospace'; g.textAlign = 'left';
      conEje.forEach((d) => d._ejeTPSL.forEach(([lab, pr, yy, col]) => {
        g.fillStyle = col; redondeado(g, x1 + 2, yy - 8, mDer, 16, 4); g.fill();
        g.fillStyle = '#0b0e12'; g.fillText(`${lab} ${fmt(pr)}`, x1 + 5, yy + 3);
      }));
      g.restore();
    }
  }
  g.textAlign = 'left';
}

/* Persistencia de los dibujos del usuario en localStorage.
   La clave es SECCIÓN + par: así los dibujos de Reaction NO aparecen en
   Confluence/Smart/Heat (antes la clave era solo el par y las secciones
   compartían el mismo dibujo). N.seccion lo pone cada sección al abrir. */
function claveDib() { return (N.seccion || 'base') + '|' + (N.par || ''); }
export function guardarDib() {
  try {
    const m = JSON.parse(localStorage.getItem('cco-dibujos') || '{}');
    m[claveDib()] = (N.dibujos || []).filter((d) => !(d && d._replay));   // las posiciones DEMO del bar replay son efímeras: nunca se persisten
    localStorage.setItem('cco-dibujos', JSON.stringify(m));
  } catch (_) {}
}
export function cargarDib() {
  try {
    const m = JSON.parse(localStorage.getItem('cco-dibujos') || '{}');
    N.dibujos = (Array.isArray(m[claveDib()]) ? m[claveDib()] : []).filter((d) => !(d && d._replay));
  } catch (_) { N.dibujos = []; }
}
