/* trend-plus.js: SEGUNDA OPINION de linea de tendencia. MODULO INDEPENDIENTE.
 *
 * Cuando ya hay una linea principal (o una tendencia dominante), este modulo traza la linea de la
 * direccion OPUESTA, con el MISMO lenguaje visual de la principal: banda tenue, dos bordes, central
 * punteada y una LUZ FLUIDA que la recorre. No es una "linea sola": es la otra frontera de la
 * estructura (si la principal es el soporte que sube, esta es la resistencia; y al reves), en el
 * color contrario, para que se lea como una opinion alternativa.
 *
 * Es solo visual: NO toca la linea principal ni su maquina de estados. catalyst.js envuelve la
 * llamada en try/catch, asi que un fallo aqui jamas congela la grafica.
 *
 * Deteccion robusta: una envolvente de minimos cuadrados sobre los pivotes del lado opuesto,
 * anclada al extremo reciente y desplazada lo justo para envolver. Sale SIEMPRE que exista un
 * escenario opuesto discernible, tanto en ACCIONES como en cripto; no se fuerza si no lo hay.
 *
 * Exports:
 *   segundaLinea(velas, tipoPrimaria)      -> { tipo, m, b, iA, pts } | null   (direccion OPUESTA)
 *   dibujarTrendPlus(g, W, H, ctx)          -> dibuja la segunda linea (banda + bordes + luz)
 */

const VERDE = '43,245,158', ROJO = '255,77,110';

/* Pivotes recientes: minimos locales (soporte) o maximos locales (resistencia), ventana +-R. */
function pivotes(v, sop, i0, R) {
  const n = v.length, out = [];
  for (let i = Math.max(i0, R); i <= n - 1; i++) {
    const lo = Math.max(0, i - R), hi = Math.min(n - 1, i + R); let es = true;
    for (let k = lo; k <= hi; k++) { if (k === i) continue; if (sop ? v[k].low < v[i].low : v[k].high > v[i].high) { es = false; break; } }
    if (es) out.push({ i, p: sop ? v[i].low : v[i].high });
  }
  return out;
}

/* Tendencia dominante reciente (si no hay linea principal de la que tomar el sentido). */
const dominante = (v) => { const n = v.length, k = Math.min(60, n - 1); return v[n - 1].close >= v[n - 1 - k].close ? 'alcista' : 'bajista'; };

/* Envolvente ROBUSTA en una direccion: recta de minimos cuadrados sobre los pivotes de ese lado,
   anclada al ultimo extremo y desplazada SOLO lo justo para que quede de envolvente (toca el
   extremo que mas sobresale, el resto del lado correcto). Siempre devuelve recta si hay 2+ pivotes;
   no exige que los pivotes sean monotonos ni que haya 2 toques exactos. */
function envolvente(v, dir, win) {
  const n = v.length, sop = dir === 'alcista', i0 = Math.max(0, n - (win || 70));
  const P = pivotes(v, sop, i0 + 2, 2);
  if (P.length < 2) return null;
  const last = sop ? v[n - 1].low : v[n - 1].high;
  // pendiente por minimos cuadrados sobre los pivotes + el ultimo extremo (ancla al presente)
  const Q = P.concat([{ i: n - 1, p: last }]);
  let sx = 0, sy = 0, sxx = 0, sxy = 0; const m0 = Q.length;
  for (const q of Q) { sx += q.i; sy += q.p; sxx += q.i * q.i; sxy += q.i * q.p; }
  const den = (m0 * sxx - sx * sx) || 1, m = (m0 * sxy - sx * sy) / den;
  // intercepto: ancla en el ultimo extremo; luego desplaza hacia afuera solo lo necesario
  let b = last - m * (n - 1);
  for (const q of P) { const line = m * q.i + b; if (sop ? q.p < line : q.p > line) b = q.p - m * q.i; }
  return { tipo: dir, m, b, iA: P[0].i, pts: P };
}

/* Mejor segunda linea en la direccion OPUESTA a la principal (o a la dominante si no hay principal),
   re-anclada cerca del precio. Devuelve algo siempre que exista un escenario opuesto valido; null si
   no se ha dado (no se inventa). Funciona igual en acciones y en cripto. */
export function segundaLinea(velas, tipoPrimaria) {
  const v = velas, n = v ? v.length : 0; if (n < 30) return null;
  const base = tipoPrimaria || dominante(v), dir = base === 'alcista' ? 'bajista' : 'alcista';
  const ref = Math.abs(v[n - 1].close) || 1, px = v[n - 1].close;
  let atr = 0, c = 0; for (let i = Math.max(1, n - 20); i < n; i++) { atr += Math.abs(v[i].high - v[i].low); c++; } atr = c ? atr / c : ref * 0.01;
  const pegada = atr * 2;                              // termina pegada al precio (no se dispara)
  const tol = Math.max(atr * 6, ref * 0.06);           // margen maximo relevante
  const cand = [];
  for (const win of [40, 50, 70, 90, 120]) {
    const L = envolvente(v, dir, win); if (!L) continue;
    const sp = (n - 1) - L.iA; if (sp < 12) continue;                 // tramo con cuerpo
    const d = Math.abs(L.m * (n - 1) + L.b - px); if (d > tol) continue;
    cand.push({ L, sp, d });
  }
  if (!cand.length) return null;
  // preferimos las que terminan PEGADAS al precio (abrazan la estructura, no se van por arriba/abajo);
  // entre esas, la que mas historia recoge (mas fuerza). Si ninguna queda pegada, la menos lejana.
  const pegadas = cand.filter((x) => x.d <= pegada);
  if (pegadas.length) { pegadas.sort((a, b) => b.sp - a.sp); return pegadas[0].L; }
  cand.sort((a, b) => a.d - b.d);
  return cand[0].L;
}

/* ── LUZ FLUIDA a lo largo de un tramo (misma cometa que la linea principal / el VWAP Pro). */
function luzTramo(g, x0, y0, x1, y1, rgb, width, glow, fase) {
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < 2) return;
  const per = Math.max(1200, len / 110 * 1000);
  let h = (((performance.now() + fase) % per) / per);
  h = h * 1.5 - 0.25;
  const tail = Math.min(0.9, 160 / len), lead = tail * 0.22;
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  const st = (p, a) => gr.addColorStop(Math.max(0, Math.min(1, p)), `rgba(${rgb},${a.toFixed(3)})`);
  const ini = h - tail, fin = h + lead;
  st(0, 0); st(ini, 0); st(h, 0.95); st(fin, 0); st(1, 0);
  g.save(); g.lineCap = 'round'; g.shadowColor = `rgba(${rgb},.8)`; g.shadowBlur = glow; g.strokeStyle = gr; g.lineWidth = width; g.setLineDash([]);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.restore();
}

export function dibujarTrendPlus(g, W, H, ctx) {
  const v = ctx && ctx.velas, serie = ctx && ctx.serie, chart = ctx && ctx.chart, L = ctx && ctx.linea;
  if (!g || !v || !v.length || !serie || !chart || !L) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  const n = v.length;
  const XI = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const val = (i) => L.m * i + L.b;
  const iA = Math.max(0, Math.min(n - 2, L.iA | 0)), iB = n - 1;
  const xA = XI(iA), xB = XI(iB), yA = Y(val(iA)), yB = Y(val(iB));
  if (xA == null || xB == null || yA == null || yB == null || xB === xA) return;
  const k = (yB - yA) / (xB - xA);
  const x1 = (ctx && ctx.x1) || W;
  const x0 = Math.max(2, xA), y0 = yA + k * (x0 - xA), xE = x1, yE = yA + k * (xE - xA);
  // ancho de banda en pixeles, derivado de la vela (como la principal), un pelin mas fino
  let band = 8; try { const h = Math.abs(Y(v[iB].high) - Y(v[iB].low)); if (isFinite(h)) band = Math.max(6, Math.min(15, h * 0.55)); } catch (_) {}
  const rgb = L.tipo === 'bajista' ? ROJO : VERDE;
  const now = (ctx && ctx.now) || performance.now();
  const pulse = 0.5 + 0.5 * Math.sin(now / 1000 * 2.2);
  g.save();
  // 1) banda translucida (un punto mas tenue que la principal: es una segunda opinion)
  g.fillStyle = `rgba(${rgb},${(0.045 + 0.018 * pulse).toFixed(3)})`;
  g.beginPath(); g.moveTo(x0, y0 - band); g.lineTo(xE, yE - band); g.lineTo(xE, yE + band); g.lineTo(x0, y0 + band); g.closePath(); g.fill();
  // 2) bordes sutiles y central punteada (estatica; la luz es la que fluye)
  g.setLineDash([]); g.strokeStyle = `rgba(${rgb},.28)`; g.lineWidth = 1;
  g.beginPath(); g.moveTo(x0, y0 - band); g.lineTo(xE, yE - band); g.moveTo(x0, y0 + band); g.lineTo(xE, yE + band); g.stroke();
  g.setLineDash([7, 6]); g.strokeStyle = `rgba(${rgb},.5)`; g.lineWidth = 1.3; g.beginPath(); g.moveTo(x0, y0); g.lineTo(xE, yE); g.stroke(); g.setLineDash([]);
  // 3) LUZ FLUIDA que recorre las 3 lineas
  luzTramo(g, x0, y0, xE, yE, rgb, 2.1, 9, 0);
  luzTramo(g, x0, y0 - band, xE, yE - band, rgb, 1.1, 5, 700);
  luzTramo(g, x0, y0 + band, xE, yE + band, rgb, 1.1, 5, 1400);
  // 4) ancla (el color y la posicion dicen la direccion; sin etiqueta sobre los precios)
  g.save(); g.shadowColor = `rgba(${rgb},.8)`; g.shadowBlur = 8; g.fillStyle = `rgb(${rgb})`; g.beginPath(); g.arc(x0, y0, 4, 0, 6.2832); g.fill(); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.3; g.beginPath(); g.arc(x0, y0, 4, 0, 6.2832); g.stroke(); g.restore();
  g.restore();
}
