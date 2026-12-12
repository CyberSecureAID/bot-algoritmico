/* trend-plus.js: SEGUNDA OPINION de linea de tendencia. MODULO INDEPENDIENTE.
 *
 * El boton Trend+ dibuja la linea de la direccion OPUESTA a la principal (si la principal es el
 * soporte que sube, esta es la resistencia; y al reves), con el MISMO lenguaje visual de la principal:
 * se PROYECTA con animacion de izquierda a derecha, es una banda (no una linea sola) con sus TOQUES
 * marcados, y la recorre una luz fluida. Usa EXACTAMENTE la misma deteccion que la principal
 * (deteccion.js -> lineaDireccion, multi-toque): NO es un trazo pegado por encima con un solo punto.
 *
 * Es solo visual: NO toca la linea principal ni su maquina de estados. catalyst.js envuelve la
 * llamada en try/catch, asi que un fallo aqui jamas congela la grafica.
 *
 * Exports:
 *   segundaLinea(velas, tipoPrimaria)   -> { tipo, m, b, pts } | null   (direccion OPUESTA, multi-toque)
 *   dibujarTrendPlus(g, W, H, ctx)       -> dibuja la segunda linea (banda + toques + luz + animacion)
 */
import { lineaDireccion, lineaRegresion, relevante, tendenciaDominante } from './deteccion.js?v=10';

const VERDE = '43,245,158', ROJO = '255,77,110';
const aMotor = (v) => v.map((c) => ({ t: c.time, o: c.open, h: c.high, l: c.low, c: c.close }));

/* Recta por los EXTREMOS de un lado (lows si sop, highs si no), CUALQUIER pendiente, desplazada para
   bordear. Es el OTRO borde de la estructura: ultimo recurso para que el click en Trend+ SIEMPRE
   muestre la segunda opinion aunque el mercado sea una tendencia limpia de un solo sentido. */
function rectaExtremos(v, sop, win) {
  const n = v.length, W = Math.min(n, win || 90), s0 = n - W, R = 2, piv = [];
  for (let i = s0 + R; i <= n - 1; i++) {
    const tope = Math.min(n - 1, i + R); let es = true;
    for (let k = i - R; k <= tope; k++) { if (k === i) continue; if (sop ? v[k].l < v[i].l : v[k].h > v[i].h) { es = false; break; } }
    if (es) piv.push({ i, p: sop ? v[i].l : v[i].h });
  }
  if (piv.length < 2) return null;
  let sx = 0, sy = 0, sxy = 0, sxx = 0; const m0 = piv.length;
  for (const q of piv) { sx += q.i; sy += q.p; sxy += q.i * q.p; sxx += q.i * q.i; }
  const den = m0 * sxx - sx * sx; if (!den) return null;
  const m = (m0 * sxy - sx * sy) / den;
  let b = (sy - m * sx) / m0, off = 0;
  for (const q of piv) { const d = q.p - (m * q.i + b); if (sop ? d < off : d > off) off = d; }
  b += off;
  const toca = piv.filter((q) => Math.abs((m * q.i + b) - q.p) <= Math.max(1e-9, Math.abs(b || 1) * 0.004)).sort((x, y) => x.i - y.i);
  return { m, b, pts: toca.length >= 2 ? toca : [piv[0], piv[piv.length - 1]] };
}

/* Mejor linea MULTI-TOQUE en la direccion opuesta a la principal (o a la dominante), cerca del precio.
   Usa lineaDireccion (la misma que la principal): recta que toca 2, 3 o mas pivotes del lado opuesto.
   Solo cae a regresion si ningun casco multi-toque quedo cerca del precio. null si no hay escenario. */
export function segundaLinea(velas, tipoPrimaria) {
  if (!velas || velas.length < 30) return null;
  const v = aMotor(velas), n = v.length, px = v[n - 1].c, ref = Math.abs(px) || 1;
  let atr = 0, cc = 0; for (let i = Math.max(1, n - 20); i < n; i++) { atr += Math.abs(v[i].h - v[i].l); cc++; } atr = cc ? atr / cc : ref * 0.01;
  const base = tipoPrimaria || tendenciaDominante(v), dir = base === 'alcista' ? 'bajista' : 'alcista';
  const pegada = atr * 2.5, tol = Math.max(atr * 6, ref * 0.06);
  const cand = [];
  for (const win of [55, 80, 40, 110]) {
    const L = lineaDireccion(v, dir, atr, win);
    if (!L || !L.pts || L.pts.length < 2) continue;
    const d = Math.abs(L.m * (n - 1) + L.b - px); if (d > tol) continue;
    cand.push({ L, d, toca: L.pts.length, sp: (L.pts[L.pts.length - 1].i - L.pts[0].i) });
  }
  let best = null;
  if (cand.length) {
    const peg = cand.filter((c) => c.d <= pegada), pool = peg.length ? peg : cand;
    pool.sort((a, b) => b.toca - a.toca || b.sp - a.sp);   // mas toques (linea mas validada), luego mas tramo
    best = pool[0].L;
  } else {
    const Lr = lineaRegresion(v, dir, Math.min(n, 110));    // casco fallo: regresion en el sentido opuesto
    if (Lr && Math.abs(Lr.m * (n - 1) + Lr.b - px) <= tol) best = Lr;
  }
  if (best) return relevante(v, best, atr);   // que refleje la estructura actual, no una vieja fuera de pantalla
  // OTRO borde de la estructura (cualquier pendiente): en una tendencia limpia el sentido opuesto no
  // existe como tal, pero el click debe mostrar algo util -> la otra frontera, con el color opuesto.
  const sop = dir === 'alcista';
  const Le = rectaExtremos(v, sop, Math.min(n, 90));
  return Le ? { tipo: dir, m: Le.m, b: Le.b, pts: Le.pts } : null;
}

/* ── LUZ FLUIDA a lo largo de un tramo (misma cometa que la linea principal / el VWAP Pro). */
function luzTramo(g, x0, y0, x1, y1, rgb, width, glow, fase, now) {
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < 2) return;
  const per = Math.max(1200, len / 110 * 1000);
  let h = ((((now || 0) + fase) % per) / per);
  h = h * 1.5 - 0.25;
  const tail = Math.min(0.9, 160 / len), lead = tail * 0.22;
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  const st = (p, a) => gr.addColorStop(Math.max(0, Math.min(1, p)), `rgba(${rgb},${a.toFixed(3)})`);
  st(0, 0); st(h - tail, 0); st(h, 0.95); st(h + lead, 0); st(1, 0);
  g.save(); g.lineCap = 'round'; g.shadowColor = `rgba(${rgb},.8)`; g.shadowBlur = glow; g.strokeStyle = gr; g.lineWidth = width; g.setLineDash([]);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.restore();
}

/* Estado de la ANIMACION de proyeccion (una linea a la vez). La clave cambia con la linea / el activo
   / cada vez que se re-activa el boton, asi la proyeccion se vuelve a animar cuando toca. */
let _anim = { key: '', t0: 0 };

export function dibujarTrendPlus(g, W, H, ctx) {
  const velas = ctx && ctx.velas, serie = ctx && ctx.serie, chart = ctx && ctx.chart, L = ctx && ctx.linea;
  if (!g || !velas || !velas.length || !serie || !chart || !L || !L.pts || L.pts.length < 2) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  const n = velas.length;
  const XI = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const val = (i) => L.m * i + L.b;
  const iA = Math.max(0, Math.min(n - 2, L.pts[0].i | 0)), iB = n - 1;
  const xA = XI(iA), xB = XI(iB), yA = Y(val(iA)), yB = Y(val(iB));
  if (xA == null || xB == null || yA == null || yB == null || xB === xA) return;
  const k = (yB - yA) / (xB - xA);
  const x1 = (ctx && ctx.x1) || W;
  const x0 = Math.max(2, xA), y0 = yA + k * (x0 - xA), xF = x1, yF = yA + k * (xF - xA);
  const now = (ctx && ctx.now) || performance.now();
  // animacion de proyeccion izquierda -> derecha (como la principal): la linea "se traza" al aparecer
  const key = iA + ':' + L.m.toFixed(5) + ':' + ((ctx && ctx.sym) || '') + ':' + ((ctx && ctx.gen) || 0);
  if (key !== _anim.key) { _anim.key = key; _anim.t0 = now; }
  const prog = Math.min(1, (now - _anim.t0) / 460);
  const xE = x0 + (xF - x0) * prog, yE = y0 + (yF - y0) * prog;
  let band = 8; try { const hh = Math.abs(Y(velas[iB].high) - Y(velas[iB].low)); if (isFinite(hh)) band = Math.max(6, Math.min(15, hh * 0.55)); } catch (_) {}
  const rgb = L.tipo === 'bajista' ? ROJO : VERDE;
  const pulse = 0.5 + 0.5 * Math.sin(now / 1000 * 2.2);
  g.save();
  // 1) banda translucida (un punto mas tenue que la principal: es una segunda opinion)
  g.fillStyle = `rgba(${rgb},${(0.045 + 0.018 * pulse).toFixed(3)})`;
  g.beginPath(); g.moveTo(x0, y0 - band); g.lineTo(xE, yE - band); g.lineTo(xE, yE + band); g.lineTo(x0, y0 + band); g.closePath(); g.fill();
  // 2) bordes sutiles y central punteada
  g.setLineDash([]); g.strokeStyle = `rgba(${rgb},.28)`; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0, y0 - band); g.lineTo(xE, yE - band); g.moveTo(x0, y0 + band); g.lineTo(xE, yE + band); g.stroke();
  g.setLineDash([7, 6]); g.strokeStyle = `rgba(${rgb},.5)`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(xE, yE); g.stroke(); g.setLineDash([]);
  if (prog >= 1) {
    // 3) LUZ FLUIDA que recorre las 3 lineas (cuando ya se proyecto entera)
    luzTramo(g, x0, y0, xF, yF, rgb, 2.1, 9, 0, now);
    luzTramo(g, x0, y0 - band, xF, yF - band, rgb, 1.1, 5, 700, now);
    luzTramo(g, x0, y0 + band, xF, yF + band, rgb, 1.1, 5, 1400, now);
  } else {
    // mientras se proyecta: una cabeza brillante en la punta que avanza
    g.save(); g.shadowColor = `rgba(${rgb},.9)`; g.shadowBlur = 10; g.fillStyle = `rgb(${rgb})`; g.beginPath(); g.arc(xE, yE, 3.4, 0, 6.2832); g.fill(); g.restore();
  }
  // 4) TOQUES reales (los pivotes que la linea bordea): marcador de precision, solo los ya proyectados
  for (const pt of L.pts) {
    const xi = XI(pt.i), yi = Y(val(pt.i)); if (xi == null || yi == null) continue;
    if (xi > xE + 2) continue;   // aun no proyectado hasta ahi
    const rx = Math.round(xi), ry = Math.round(yi);
    g.beginPath(); g.arc(rx, ry, 3.2, 0, 6.2832); g.fillStyle = 'rgba(8,11,16,.92)'; g.fill();
    g.beginPath(); g.arc(rx, ry, 2.1, 0, 6.2832); g.fillStyle = `rgb(${rgb})`; g.fill();
    g.beginPath(); g.arc(rx, ry, 0.8, 0, 6.2832); g.fillStyle = 'rgba(255,255,255,.94)'; g.fill();
  }
  // 5) ancla (el color y la posicion dicen la direccion; sin etiqueta sobre los precios)
  g.save(); g.shadowColor = `rgba(${rgb},.8)`; g.shadowBlur = 8; g.fillStyle = `rgb(${rgb})`; g.beginPath(); g.arc(x0, y0, 4, 0, 6.2832); g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.3; g.beginPath(); g.arc(x0, y0, 4, 0, 6.2832); g.stroke(); g.restore();
  g.restore();
}
