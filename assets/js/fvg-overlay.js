/* fvg-overlay.js — Detección y dibujo de FVG (Fair Value Gaps / desequilibrios de 3 velas).
 *
 * Es un PORTADO EXACTO de lo que ya funciona en Sweep Reversal (modules/sweep/estrategia.js:
 * detectarFVG + banda), extraído a un módulo compartido para reusarlo en Catalyst y Reaction Zones
 * SIN TOCAR Sweep. Mismo algoritmo, mismos colores, misma caja con latido lento.
 *
 * Uso:
 *   const fvg = detectarFVG(velas);                 // { bull:[{bottom,top,time,t2}], bear:[...] }
 *   dibujarFVG(g, W, H, chart, serie, fvg, lang);   // pinta las cajas sobre el canvas overlay
 *
 * 'chart' y 'serie' son los de lightweight-charts (chart.timeScale(), serie.priceToCoordinate),
 * idénticos a los que usan Sweep, Catalyst y Reaction.
 */

export function detectarFVG(v) {
  const n = v.length, out = { bull: [], bear: [] };
  if (n < 3) return out;
  const desde = Math.max(1, n - 500);  // toda la historia cargada: un FVG antiguo que el precio sigue respetando vale igual que uno nuevo
  let avgR = 0, cR = 0; for (let i = Math.max(0, n - 40); i < n; i++) { const r = v[i].high - v[i].low; if (r > 0) { avgR += r; cR++; } }
  const minAncho = (cR ? avgR / cR : 0) * 0.22;   // ancho mínimo del hueco: filtra los "muy estrechitos"
  for (let i = desde; i < n - 1; i++) {
    const a = v[i - 1], c = v[i + 1];
    if (a.high < c.low) {                 // hueco alcista (gap up): zona [fondo=a.high, techo=c.low], precio por ENCIMA
      const g0 = a.high, g1 = c.low; if ((g1 - g0) < minAncho) continue;
      let roto = false;
      for (let j = i + 2; j < n; j++) if (v[j].close < g1) { roto = true; break; }   // una vela CIERRA bajo el techo (borde cercano) = mitigado
      if (!roto) out.bull.push({ bottom: g0, top: g1, time: v[i].time, t2: c.time });
    } else if (a.low > c.high) {          // hueco bajista (gap down): zona [fondo=c.high, techo=a.low], precio por DEBAJO
      const g0 = c.high, g1 = a.low; if ((g1 - g0) < minAncho) continue;
      let roto = false;
      for (let j = i + 2; j < n; j++) if (v[j].close > g0) { roto = true; break; }   // una vela CIERRA sobre el fondo (borde cercano) = mitigado
      if (!roto) out.bear.push({ bottom: g0, top: g1, time: v[i].time, t2: c.time });
    }
  }
  return { bull: out.bull.slice(-10), bear: out.bear.slice(-10) };   // los más recientes sin mitigar, sin saturar
}

function banda(g, W, H, chart, serie, z, bull) {
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  let xc, x2, yT, yB, x1 = W; try { xc = ts.timeToCoordinate(z.time); x2 = ts.timeToCoordinate(z.t2); yT = serie.priceToCoordinate(z.top); yB = serie.priceToCoordinate(z.bottom); x1 = ts.width() || W; } catch (_) { return; }
  if (yT == null || yB == null) return; if (xc == null) xc = 2;
  const paso = (x2 != null && x2 > xc) ? (x2 - xc) : 6;
  const start = Math.max(0, xc + paso * 0.6);   // arranca a la DERECHA de la vela central para que no se tape tras su cuerpo
  const fin = x1 - 2; if (fin <= start) return;
  const y = Math.min(yT, yB), h = Math.max(2, Math.abs(yB - yT)), rgb = bull ? '46,232,106' : '255,91,110';
  g.save();
  // relleno con degradado vertical
  let grad; try { grad = g.createLinearGradient(0, y, 0, y + h); grad.addColorStop(0, `rgba(${rgb},.06)`); grad.addColorStop(.5, `rgba(${rgb},.28)`); grad.addColorStop(1, `rgba(${rgb},.06)`); } catch (_) { grad = `rgba(${rgb},.2)`; }
  g.fillStyle = grad; g.fillRect(start, y, fin - start, h);
  // Resplandor SUTIL y fluido (latido lento), nada de neón agresivo.
  const pulso = 0.5 + 0.5 * Math.sin(Date.now() / 420);
  g.shadowColor = `rgba(${rgb},${(0.28 + 0.22 * pulso).toFixed(3)})`; g.shadowBlur = 4 + 5 * pulso;
  g.strokeStyle = `rgba(${rgb},${(0.4 + 0.22 * pulso).toFixed(3)})`; g.lineWidth = 1;
  g.beginPath(); g.moveTo(start, y); g.lineTo(fin, y); g.moveTo(start, y + h); g.lineTo(fin, y + h); g.stroke();
  g.shadowBlur = 0;
  g.fillStyle = `rgba(${rgb},.9)`; g.font = '800 8px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('FVG', start + 4, y + h / 2);
  g.textBaseline = 'alphabetic'; g.restore();
}

export function dibujarFVG(g, W, H, chart, serie, fvg) {
  if (!fvg || !chart || !serie) return;
  (fvg.bull || []).forEach((z) => banda(g, W, H, chart, serie, z, true));
  (fvg.bear || []).forEach((z) => banda(g, W, H, chart, serie, z, false));
}
