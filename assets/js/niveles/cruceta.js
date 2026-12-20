/* cruceta.js — CRUCETA UNIFORME para toda la seccion de analisis.
 *
 * Una sola implementacion para TODAS las graficas (canvas propias y Lightweight
 * Charts): linea punteada BLANCA en forma de X que sigue al cursor, etiqueta de
 * precio AMARILLA pegada al eje derecho y etiqueta de fecha AMARILLA abajo en el
 * eje de tiempo. Asi la cruceta es identica en todos lados y, al vivir en un solo
 * sitio, no se revierte ni se desincroniza de un servicio a otro.
 *
 * El servicio solo aporta su GEOMETRIA; el aspecto lo pone este modulo.
 *
 *   pintarCruceta(crossCanvas, mainCanvas, geo, cursor)
 *     crossCanvas : canvas de capa propia (position:absolute; pointer-events:none)
 *     mainCanvas  : canvas de la grafica (para medir tamano y DPR)
 *     geo = { x1, y1, mDer, pMin, pMax, yTime?, priceAt?(cy), timeAt?(cx), fmt(p), fmtFecha(t) }
 *            x1   : ancho util (donde empieza el eje de precios)
 *            y1   : alto util (donde empieza el eje de tiempo)
 *            mDer : ancho del eje derecho de precios
 *            yTime: y donde arranca la franja de fecha (por defecto y1)
 *            priceAt: (cy)->precio exacto (LC). Si falta, se interpola con pMin/pMax lineal.
 *            timeAt : (cx)->timestamp(seg) bajo el cursor, o null si no hay vela ahi.
 *            fmt    : formatea el precio. fmtFecha: formatea el timestamp.
 *     cursor = { x, y } en px CSS, o null para borrar la cruz.
 *
 *   cursorDeEje(x, y, geo) -> 'ns-resize' | 'ew-resize' | 'crosshair'
 *     El cursor que debe mostrar la grafica: flecha vertical sobre el eje de
 *     precios, horizontal sobre el eje de fecha, cruceta en el area de ploteo.
 */

// Color de la linea del cursor: lo decide el usuario en los Ajustes de grafica (compartidos). Por defecto, el
// blanco al 72 % de siempre, asi que sin tocar nada se ve igual que antes.
import { colGrid } from '../ajustes-grafica.js?v=5';

function redondeado(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export function pintarCruceta(cross, mainCv, geo, cursor) {
  if (!cross || !mainCv || !geo) return;
  const W = mainCv.clientWidth, H = mainCv.clientHeight; if (!W || !H) return;
  const d = Math.min(2, window.devicePixelRatio || 1);
  if (cross.width !== Math.round(W * d) || cross.height !== Math.round(H * d)) { cross.width = Math.round(W * d); cross.height = Math.round(H * d); cross.style.width = W + 'px'; cross.style.height = H + 'px'; }
  const g = cross.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (!cursor) return;
  const x1 = geo.x1, y1 = geo.y1, yTime = (geo.yTime != null ? geo.yTime : y1), mDer = geo.mDer || Math.max(44, W - x1);
  const cx = cursor.x, cy = cursor.y;
  if (!(cx < x1 && cy < y1 && cx > 0 && cy > 0)) return;
  const pCur = geo.priceAt ? geo.priceAt(cy) : (geo.pMin + (geo.pMax - geo.pMin) * ((y1 - cy) / y1));
  // X punteada (color/intensidad del usuario; por defecto blanca al 72 %)
  let colCur = 'rgba(255,255,255,.72)'; try { colCur = colGrid().cursor || colCur; } catch (_) {}
  g.save(); g.strokeStyle = colCur; g.lineWidth = 1; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, yTime); g.stroke();
  g.beginPath(); g.moveTo(0, cy); g.lineTo(x1, cy); g.stroke(); g.restore(); g.setLineDash([]);
  // etiqueta de PRECIO (derecha) amarilla
  if (pCur != null && isFinite(pCur)) {
    const fmt = geo.fmt || ((p) => String(Math.round(p)));
    g.fillStyle = '#E8B84B'; redondeado(g, x1 + 2, cy - 9, mDer - 4, 18, 4); g.fill();
    g.fillStyle = '#0b0e12'; g.font = 'bold 10px ui-monospace,monospace'; g.textAlign = 'left'; g.fillText(fmt(pCur), x1 + 6, cy + 3.5);
  }
  // etiqueta de FECHA (abajo) amarilla
  const t = geo.timeAt ? geo.timeAt(cx) : null;
  if (t != null && geo.fmtFecha) {
    const ht = geo.fmtFecha(t); g.font = 'bold 9px ui-monospace,monospace'; const hw = g.measureText(ht).width + 12;
    g.fillStyle = '#E8B84B'; redondeado(g, Math.max(2, Math.min(x1 - hw, cx - hw / 2)), yTime + 3, hw, 15, 4); g.fill();
    g.fillStyle = '#0b0e12'; g.textAlign = 'center'; g.fillText(ht, Math.max(2 + hw / 2, Math.min(x1 - hw / 2, cx)), yTime + 13.5);
  }
  g.textAlign = 'left';
}

export function cursorDeEje(x, y, geo) {
  if (!geo) return 'crosshair';
  const x1 = geo.x1, y1 = geo.y1, yTime = (geo.yTime != null ? geo.yTime : y1);
  if (x > x1 && y < (geo.yTime != null ? geo.yTime : y1)) return 'ns-resize';   // eje de precios (derecha): flecha vertical
  if (y > yTime && x < x1) return 'ew-resize';                                   // eje de fecha (abajo): flecha horizontal
  return 'crosshair';
}
