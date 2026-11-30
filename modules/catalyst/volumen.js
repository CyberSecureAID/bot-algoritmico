/* volumen.js: indicador de VOLUMEN de Catalyst. MODULO INDEPENDIENTE (separado del VWAP a proposito,
 * para que trabajar en el volumen no pueda romper el VWAP ni la linea de tendencia). Dibuja sobre el
 * canvas fx; catalyst.js envuelve la llamada en try/catch, asi que un fallo aqui jamas congela la grafica.
 *
 * HOVER estilo "libro de ordenes de una sola vela": al pasar el cursor por la zona de volumen, la barra
 * bajo el cursor y sus vecinas se AGRANDAN (efecto piano, de izquierda a derecha) y sale un tooltip con
 * el volumen REAL de esa vela. En cripto se muestra el desglose comprador/vendedor (taker buy/sell de
 * Binance: s.buy, venta = volume - buy); en acciones, el total (coloreado por el sentido de la vela).
 *
 * Export: dibujarVolumen(g, W, H, ctx)
 *   ctx = { velas, chart, cfg, now, taxH, logo, cursor, lang }
 */

const V_UP = '46,232,106', V_DN = '255,91,110';

function fmtVol(n) {
  n = +n || 0; const a = Math.abs(n);
  if (a >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (a >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return a >= 1 ? n.toFixed(0) : n.toFixed(2);
}
function redondeado(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

export function dibujarVolumen(g, W, H, ctx) {
  const cfg = (ctx && ctx.cfg) || {}; if (!cfg.volOn) return;
  const v = ctx && ctx.velas, chart = ctx && ctx.chart;
  if (!g || !v || !v.length || !chart) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  const X = (t) => { try { const c = ts.timeToCoordinate(t); return c == null ? null : c; } catch (_) { return null; } };
  let taxH = 0; try { taxH = (ctx && ctx.taxH) || ts.height() || 0; } catch (_) {}
  const base = H - (taxH > 0 ? taxH : 24) - 1, logo = (ctx && ctx.logo) || null, cur = (ctx && ctx.cursor) || null;
  const cU = cfg.volUp || V_UP, cD = cfg.volDn || V_DN, es = (ctx && ctx.lang) === 'es';
  // ancho de barra por el espaciado del chart
  let bw = 6; { const a = X(v[v.length - 1].time), b = v.length > 1 ? X(v[v.length - 2].time) : null; if (a != null && b != null) bw = Math.max(2, Math.min(26, Math.abs(a - b) * 0.66)); }
  // barras visibles + maximo de volumen a la vista
  const vis = []; let maxV = 0;
  for (let i = 0; i < v.length; i++) { const x = X(v[i].time); if (x == null || x < -40 || x > W + 40) continue; vis.push({ i, x }); if (v[i].volume > maxV) maxV = v[i].volume; }
  if (!vis.length || maxV <= 0) return;
  const zona = Math.min(H * 0.17, 120);
  // barra bajo el cursor (solo si el cursor esta en la BANDA de volumen, no en toda la grafica)
  let hoverI = -1, hoverX = null;
  if (cur && cur.y > base - zona - 16 && cur.y < base + 6) {
    let best = 1e9; for (const o of vis) { const d = Math.abs(o.x - cur.x); if (d < best) { best = d; hoverI = o.i; hoverX = o.x; } }
    if (best > bw * 2.4) { hoverI = -1; hoverX = null; }
  }
  // BARRAS (con efecto piano: la del cursor y sus vecinas se agrandan y se iluminan)
  g.save();
  for (const o of vis) {
    const s = v[o.i], x = o.x, up = s.close >= s.open;
    const h0 = Math.max(1, (s.volume / maxV) * zona);
    let zoom = 1; if (hoverI >= 0) { const d = Math.abs(o.i - hoverI); zoom = 1 + Math.max(0, 1 - d / 4) * 0.95; }
    const w = bw * zoom; let h = h0 * zoom; if (hoverI >= 0 && Math.abs(o.i - hoverI) <= 1) h = Math.max(h, zona * 0.42); const top = base - h;   // la barra bajo el cursor se agranda de verdad (efecto piano)
    let aMul = 1; if (logo && x > logo.x - 8 && x < logo.x + logo.w + 8 && top < logo.y + logo.h + 4) aMul = 0.05;   // no tapar el logo
    const lit = (o.i === hoverI) ? 0.45 : (hoverI >= 0 && Math.abs(o.i - hoverI) <= 3 ? 0.18 * (1 - Math.abs(o.i - hoverI) / 4) : 0);
    if (s.buy != null) {   // CRIPTO: comprador (verde) apilado sobre vendedor (rojo), como un mini libro de ordenes
      const bf = Math.max(0, Math.min(1, s.buy / (s.volume || 1))), hB = h * bf, hS = h - hB;
      g.fillStyle = `rgba(${cD},${(0.26 * aMul + lit * aMul).toFixed(3)})`; g.fillRect(x - w / 2, base - hS, w, hS);
      g.fillStyle = `rgba(${cU},${(0.3 * aMul + lit * aMul).toFixed(3)})`; g.fillRect(x - w / 2, base - h, w, hB);
    } else {               // ACCIONES: total, coloreado por el sentido de la vela
      const c0 = up ? cU : cD; g.fillStyle = `rgba(${c0},${(0.28 * aMul + lit * aMul).toFixed(3)})`; g.fillRect(x - w / 2, top, w, h);
    }
    if (o.i === hoverI && aMul > 0.5) { g.save(); g.shadowColor = `rgba(${up ? cU : cD},.9)`; g.shadowBlur = 7; g.fillStyle = `rgba(${up ? cU : cD},.65)`; g.fillRect(x - w / 2, top, w, Math.min(3, h)); g.restore(); }
  }
  g.restore();
  // TOOLTIP de la barra bajo el cursor: volumen real de esa vela (total + compra/venta en cripto)
  if (hoverI >= 0 && hoverX != null) {
    const s = v[hoverI], up = s.close >= s.open;
    const filas = [[es ? 'Volumen' : 'Volume', fmtVol(s.volume), '#eaecef']];
    if (s.buy != null) { const sell = Math.max(0, s.volume - s.buy); filas.push([es ? 'Compra' : 'Buy', fmtVol(s.buy), `rgb(${cU})`], [es ? 'Venta' : 'Sell', fmtVol(sell), `rgb(${cD})`]); }
    g.save(); g.font = '600 10.5px "IBM Plex Mono",monospace';
    let tw = 0; for (const [k, val] of filas) tw = Math.max(tw, g.measureText(k).width + g.measureText(val).width + 22);
    const pad = 9, bwt = tw + pad * 2, bht = filas.length * 15 + pad * 2 - 3;
    let bx = hoverX + bw + 8; if (bx + bwt > W - 4) bx = hoverX - bw - 8 - bwt; bx = Math.max(4, bx);
    let by = base - zona - bht - 8; by = Math.max(4, by);
    g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 10; g.fillStyle = 'rgba(12,17,24,.97)'; redondeado(g, bx, by, bwt, bht, 7); g.fill(); g.shadowBlur = 0;
    g.strokeStyle = `rgba(${up ? cU : cD},.5)`; g.lineWidth = 1; redondeado(g, bx, by, bwt, bht, 7); g.stroke();
    g.textBaseline = 'middle';
    filas.forEach(([k, val, col], idx) => { const ly = by + pad + idx * 15 + 4; g.textAlign = 'left'; g.fillStyle = 'rgba(150,160,172,.9)'; g.fillText(k, bx + pad, ly); g.textAlign = 'right'; g.fillStyle = col; g.fillText(val, bx + bwt - pad, ly); });
    g.restore();
  }
}
