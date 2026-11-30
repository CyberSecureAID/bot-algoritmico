/* trend-plus.js: SEGUNDA OPINION de linea de tendencia. MODULO INDEPENDIENTE.
 *
 * Dibuja sobre el canvas fx una segunda linea de tendencia en la direccion OPUESTA a la principal,
 * con el mismo espiritu de deteccion (envolvente sobre los pivotes recientes + que quede relevante,
 * cerca del precio), SIN tocar la linea principal ni su maquina de estados. Es solo visual: una
 * opinion alternativa que el usuario pide con el boton Trend+. catalyst.js envuelve la llamada en
 * try/catch, asi que un fallo aqui jamas congela la grafica.
 *
 * Exports:
 *   segundaLinea(velas, tipoPrimaria)   -> { tipo, m, b, pts } | null   (direccion OPUESTA a la principal)
 *   dibujarTrendPlus(g, W, H, ctx)       -> dibuja la segunda linea (discontinua, con su color y chip)
 */

const VERDE = '43,245,158', ROJO = '255,77,110';

function redondeado(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }

/* Envolvente en una direccion conocida (mismo criterio que la deteccion principal): soporte
   ascendente (alcista) o resistencia descendente (bajista) que roza el maximo de extremos recientes. */
function envolvente(v, dir, win) {
  const n = v.length, i0 = Math.max(0, n - (win || 90)), sop = dir === 'alcista', R = 2, ext = [];
  for (let i = i0 + R; i <= n - 1; i++) {
    const tope = Math.min(n - 1, i + R); let es = true;
    for (let k = i - R; k <= tope; k++) { if (k === i) continue; if (sop ? v[k].low < v[i].low : v[k].high > v[i].high) { es = false; break; } }
    if (es) ext.push({ i, p: sop ? v[i].low : v[i].high });
  }
  const u = v[n - 1]; if (!ext.length || ext[ext.length - 1].i !== n - 1) ext.push({ i: n - 1, p: sop ? u.low : u.high });
  if (ext.length < 2) return null;
  const ref = Math.abs(v[n - 1].close) || 1, tolLado = ref * 0.0012, tolToca = ref * 0.0035;
  let best = null;
  for (let a = 0; a < ext.length; a++) for (let b = a + 1; b < ext.length; b++) {
    const m = (ext[b].p - ext[a].p) / ((ext[b].i - ext[a].i) || 1);
    if (sop ? m <= 0 : m >= 0) continue;
    const val = (i) => ext[a].p + m * (i - ext[a].i);
    let ok = true, toca = 0;
    for (const q of ext) { const d = q.p - val(q.i); if (sop ? d < -tolLado : d > tolLado) { ok = false; break; } if (Math.abs(d) <= tolToca) toca++; }
    if (!ok) continue;
    const tramo = ext[b].i - ext[a].i;
    if (!best || toca > best.toca || (toca === best.toca && tramo > best.tramo)) best = { m, i0: ext[a].i, p0: ext[a].p, toca, tramo };
  }
  if (!best || best.toca < 2) return null;
  const b = best.p0 - best.m * best.i0;
  return { tipo: dir, m: best.m, b, pts: [{ i: best.i0, p: best.p0 }, { i: n - 1, p: best.m * (n - 1) + b }] };
}

const dominante = (v) => { const n = v.length, k = Math.min(60, n - 1); return v[n - 1].close >= v[n - 1 - k].close ? 'alcista' : 'bajista'; };

/* Mejor linea en la direccion OPUESTA a la principal (o a la dominante si no hay principal), que
   quede RELEVANTE (cerca del precio) y que sea una tendencia de verdad (no casi plana). null si no
   hay un escenario opuesto valido: no se fuerza algo que no se ha dado. */
export function segundaLinea(velas, tipoPrimaria) {
  const n = velas ? velas.length : 0; if (n < 30) return null;
  const base = tipoPrimaria || dominante(velas), dir = base === 'alcista' ? 'bajista' : 'alcista';
  const ref = Math.abs(velas[n - 1].close) || 1, px = velas[n - 1].close, lejos = ref * 0.02;
  for (const win of [60, 90, 45, 120]) {
    const L = envolvente(velas, dir, win); if (!L) continue;
    const sp = L.pts[L.pts.length - 1].i - L.pts[0].i; if (sp < 15) continue;
    if (Math.abs(L.m) * sp < ref * 0.004) continue;               // casi plana: no es tendencia de verdad
    if (Math.abs(L.m * (n - 1) + L.b - px) <= lejos) return L;     // relevante: cerca del precio
  }
  return null;
}

export function dibujarTrendPlus(g, W, H, ctx) {
  const v = ctx && ctx.velas, serie = ctx && ctx.serie, chart = ctx && ctx.chart, L = ctx && ctx.linea;
  if (!g || !v || !v.length || !serie || !chart || !L || !L.pts || L.pts.length < 2) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  const now = (ctx && ctx.now) || (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const n = v.length, iA = L.pts[0].i, iB = n - 1;
  const XI = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const xA = XI(iA), xB = XI(iB), yA = Y(L.m * iA + L.b), yB = Y(L.m * iB + L.b);
  if (xA == null || xB == null || yA == null || yB == null || xB === xA) return;
  const k = (yB - yA) / (xB - xA);
  const x0 = Math.max(2, xA), y0 = yA + k * (x0 - xA), xE = W, yE = yA + k * (xE - xA);
  const rgb = L.tipo === 'bajista' ? ROJO : VERDE;
  // 1) linea DISCONTINUA (asi se distingue de la principal, que es solida)
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.setLineDash([8, 6]); g.strokeStyle = `rgba(${rgb},.7)`; g.lineWidth = 2;
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(xE, yE); g.stroke(); g.setLineDash([]); g.restore();
  // 2) iluminacion (cometa) que la recorre
  const period = 3600, frac = ((now % period) / period), headX = x0 + frac * (xE - x0), tail = 150, segs = 64;
  g.save(); g.lineCap = 'round'; g.shadowColor = `rgba(${rgb},.9)`; g.shadowBlur = 10; g.lineWidth = 2.4;
  for (let s = 0; s < segs; s++) {
    const t1 = s / segs, t2 = (s + 1) / segs, mx = x0 + (xE - x0) * (t1 + t2) / 2, dd = Math.abs(mx - headX); if (dd > tail) continue;
    const a = 1 - dd / tail; g.strokeStyle = `rgba(${rgb},${(0.12 + 0.8 * a * a).toFixed(3)})`;
    g.beginPath(); g.moveTo(x0 + (xE - x0) * t1, y0 + (yE - y0) * t1); g.lineTo(x0 + (xE - x0) * t2, y0 + (yE - y0) * t2); g.stroke();
  }
  g.restore();
  // 3) ancla
  g.save(); g.shadowColor = `rgba(${rgb},.8)`; g.shadowBlur = 8; g.fillStyle = `rgba(${rgb},.95)`; g.beginPath(); g.arc(x0, y0, 4, 0, 6.2832); g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.4; g.beginPath(); g.arc(x0, y0, 4, 0, 6.2832); g.stroke(); g.restore();
  // 4) chip "2ND" en el extremo derecho (el color y la pendiente dicen la direccion)
  const txt = '2ND';
  g.save(); g.font = '800 10px "IBM Plex Mono",monospace'; const tw = g.measureText(txt).width;
  const bx = Math.max(3, Math.min(W - tw - 15, xE - tw - 15)), by = Math.max(3, Math.min(H - 20, yE - 8));
  g.fillStyle = 'rgba(13,18,25,.92)'; redondeado(g, bx, by, tw + 12, 17, 6); g.fill();
  g.strokeStyle = `rgba(${rgb},.65)`; g.lineWidth = 1; redondeado(g, bx + .5, by + .5, tw + 11, 16, 6); g.stroke();
  g.fillStyle = `rgba(${rgb},1)`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, bx + 6, by + 9); g.restore();
}
