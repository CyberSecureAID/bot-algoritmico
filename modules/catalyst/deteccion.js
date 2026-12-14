/* deteccion.js — PRIMITIVAS de deteccion de linea de tendencia, COMPARTIDAS por acciones
 * (estrategia1.js), cripto (linea-cripto.js) y la segunda opinion (trend-plus.js).
 *
 * Antes estas funciones estaban DUPLICADAS, identicas, en el motor de acciones y en el de cripto.
 * Aqui viven una sola vez: una mejora (p.ej. reconocer una tendencia bajista que se rompe) beneficia
 * a los dos mercados a la vez, y la segunda linea del Trend+ usa EXACTAMENTE la misma deteccion que
 * la principal (no un trazo aparte). Son funciones PURAS: no tocan S1 ni ningun estado; reciben las
 * velas en formato motor ({t,o,h,l,c}), la direccion y el ATR, y devuelven {tipo,m,b,pts} o null.
 */
import { calcularTendencia } from '../../assets/js/niveles/motor.js?v=2';

/* Recta envolvente en una direccion CONOCIDA sobre los EXTREMOS LOCALES recientes. Para 'alcista'
   es un SOPORTE que asciende dejando los minimos por encima; para 'bajista' una RESISTENCIA que
   desciende dejando los maximos por debajo. Toca el maximo de puntos. Devuelve sus pts (los toques). */
export function lineaDireccion(velas, dir, atr, win) {
  const n = velas.length, i0 = Math.max(0, n - (win || 80)), sop = dir === 'alcista', R = 2;
  const ext = [];
  for (let i = i0 + R; i <= n - 1; i++) {
    const tope = Math.min(n - 1, i + R); let es = true;
    for (let k = i - R; k <= tope; k++) { if (k === i) continue; if (sop ? velas[k].l < velas[i].l : velas[k].h > velas[i].h) { es = false; break; } }
    if (es) ext.push({ i, p: sop ? velas[i].l : velas[i].h });
  }
  const u = velas[n - 1]; const ultimo = { i: n - 1, p: sop ? u.l : u.h };   // la vela en curso tambien cuenta
  if (!ext.length || ext[ext.length - 1].i !== n - 1) ext.push(ultimo);
  if (ext.length < 2) return null;
  const ref = Math.abs(velas[n - 1].c) || 1;
  const tolLado = (atr || ref * 0.002) * 0.45 + ref * 0.0008;
  const tolToca = (atr || ref * 0.002) * 1.1 + ref * 0.0015;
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
  const usados = ext.filter((q) => Math.abs((best.m * q.i + b) - q.p) <= tolToca).sort((x, y) => x.i - y.i);
  return { tipo: dir, m: best.m, b, pts: (usados.length >= 2 ? usados : [{ i: best.i0, p: best.p0 }, ext[ext.length - 1]]) };
}

/* Linea por REGRESION de los extremos sobre una ventana (lows para soporte alcista, highs para
   resistencia bajista), desplazada para BORDEAR. Capta la PENDIENTE GLOBAL del tramo aunque el casco
   corto prefiera una recta plana con mas toques. Devuelve {tipo,m,b,pts} o null si el signo no cuadra. */
export function lineaRegresion(v, dir, win) {
  const n = v.length, W = Math.min(n, win || 170), s0 = n - W, sop = dir === 'alcista';
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = s0; i < n; i++) { const x = i - s0, y = sop ? v[i].l : v[i].h; sx += x; sy += y; sxy += x * y; sxx += x * x; }
  const den = W * sxx - sx * sx; if (!den) return null;
  const m = (W * sxy - sx * sy) / den; if (sop ? m <= 0 : m >= 0) return null;
  let b = (sy - m * sx) / W, off = 0;
  for (let i = s0; i < n; i++) { const d = (sop ? v[i].l : v[i].h) - (m * (i - s0) + b); if (sop ? d < off : d > off) off = d; }
  b += off;
  const bAbs = b - m * s0;
  return { tipo: dir, m, b: bAbs, pts: [{ i: s0, p: m * s0 + bAbs }, { i: n - 1, p: m * (n - 1) + bAbs }] };
}

/* Mejor linea en una direccion CONOCIDA: casco corto, casco largo, motor (zigzag) y por ultimo
   regresion. Nunca devuelve el signo contrario. */
export function lineaEnDir(v, zzC, dir, atr) {
  const coh = (Lx) => Lx && Lx.pts && Lx.pts.length && (dir === 'bajista' ? Lx.m < 0 : Lx.m > 0);
  for (const win of [80, 140]) { const Lx = lineaDireccion(v, dir, atr, win); if (coh(Lx)) return { ...Lx, tipo: dir }; }
  const Lc = calcularTendencia(v, zzC, { dir }); if (coh(Lc)) return { ...Lc, tipo: dir };
  const Lr = lineaRegresion(v, dir, 170); if (coh(Lr)) return Lr;
  const Lr2 = lineaRegresion(v, dir, Math.min(v.length, 230)); if (coh(Lr2)) return Lr2;
  return null;
}

/* ── LINEA POR PIVOTES (bordeado tipo "casco"): conocida la DIRECCION, reconstruye la geometria
   apoyandola en los PIVOTES DE SWING de ese sentido (minimos para soporte alcista, maximos para
   resistencia bajista). Elige el par de pivotes cuya recta deja a TODOS los demas del lado correcto
   y TOCA la mayor cantidad, prefiriendo el tramo mas ancho: asi la linea descansa sobre 3-4 pivotes
   repartidos y NUNCA es una secante que corta la estructura ni un tramo corto pegado al precio.
   COMPARTIDA (cripto ya la usaba en su modulo; ahora tambien acciones): es la que evita que la linea
   se clave en UN pivote viejo + la vela en curso ("se apoyaba en un solo punto"). Devuelve
   {tipo,m,b,pts,_bordeada} o null si no hay apoyo de 3+ pivotes decente (entonces manda el camino
   anterior). zzC = zigzag {altos:[{i,p}], bajos:[{i,p}]}; si viene pobre, usa extremos locales (R=2). */
export function lineaPorPivotes(v, zzC, dir, atr) {
  const n = v.length, sop = dir === 'alcista', R = 2;
  const ref = Math.abs(v[n - 1].c) || 1;
  let U = [];
  const src = sop ? (zzC && zzC.bajos) : (zzC && zzC.altos);
  if (src && src.length) U = src.map((q) => ({ i: q.i, p: q.p }));
  if (U.length < 3) {
    const F = [];
    for (let i = R; i <= n - 1 - R; i++) { let es = true; const top = Math.min(n - 1, i + R);
      for (let k = i - R; k <= top; k++) { if (k === i) continue; if (sop ? v[k].l < v[i].l : v[k].h > v[i].h) { es = false; break; } }
      if (es) F.push({ i, p: sop ? v[i].l : v[i].h }); }
    if (F.length > U.length) U = F;
  }
  if (U.length < 3) return null;
  const tolLado = Math.max((atr || ref * 0.003) * 0.7, ref * 0.0025);
  const tolToca = Math.max((atr || ref * 0.003) * 1.3, ref * 0.004);
  const ajuste = (P) => {
    if (P.length < 3) return null;
    const maxViol = Math.max(1, Math.round(P.length * 0.2));
    let best = null;
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
      const m = (P[b].p - P[a].p) / ((P[b].i - P[a].i) || 1);
      if (sop ? m <= 0 : m >= 0) continue;
      const val = (i) => P[a].p + m * (i - P[a].i);
      let viol = 0, toca = 0, ok = true;
      for (const q of P) { const d = q.p - val(q.i);
        if (sop ? d < -tolLado : d > tolLado) { if (++viol > maxViol) { ok = false; break; } }
        if (Math.abs(d) <= tolToca) toca++; }
      if (!ok) continue;
      const span = P[b].i - P[a].i, score = toca * 1000 + span - viol * 500;
      if (!best || score > best.score) best = { m, i0: P[a].i, p0: P[a].p, toca, span, score };
    }
    if (!best || best.toca < 2) return null;   // 2 pivotes es una tendencia (el usuario pide 2-3 mínimo); 3 se prefiere vía score
    // CASI PLANA / LATERAL: si el recorrido total de la recta (pendiente x tramo) es menor que ~1.2 ATR
    // o 0.35% del precio, no es una tendencia: no se traza (p.ej. EUR en 1m, que es una linea plana con
    // ruido de 1 tick). Evita inventar una "tendencia" donde solo hay lateral.
    if (Math.abs(best.m) * best.span < Math.max((atr || ref * 0.003) * 1.2, ref * 0.0035)) return null;
    const bAbs = best.p0 - best.m * best.i0;
    const pts = P.filter((q) => Math.abs((best.m * q.i + bAbs) - q.p) <= tolToca).sort((x, y) => x.i - y.i);
    if (pts.length < 2 || pts[pts.length - 1].i - pts[0].i < Math.min(36, n * 0.14)) return null;   // los 2+ puntos deben estar repartidos, no pegados
    return { tipo: dir, m: best.m, b: bAbs, pts, toca: best.toca, span: best.span };
  };
  // Ventanas de la MAS RECIENTE a la mas amplia: se toma la PRIMERA con apoyo valido (2+ pivotes).
  // Asi la linea refleja la tendencia ACTUAL (pegada al precio) y no un tramo viejo con mas toques
  // historicos, que la anclaba al pico de hace semanas y la dejaba flotando por encima de los maximos
  // recientes mas bajos (lo que el usuario veia en QQQ: linea lejos del precio, "de un solo punto").
  // Una ventana mayor solo entra si la reciente NO da una recta valida.
  let best = null;
  for (const W of [50, 80, 120, 170, 240]) {
    const Lw = ajuste(U.filter((q) => q.i >= n - W));
    if (Lw) { best = Lw; break; }
  }
  return best ? { tipo: best.tipo, m: best.m, b: best.b, pts: best.pts, _bordeada: true } : null;
}

/* ¿Hay un SETUP bajista valido para la estrategia 1? Una RESISTENCIA descendente real (la tendencia
   bajista que el precio rompera hacia arriba), no una consolidacion de 3 picos: el tramo debe cubrir
   bastantes velas y caer de verdad respecto al ATR. Devuelve la linea bajista o null. */
export function setupBajista(v, zzC, atr) {
  const n = v.length; if (n < 30) return null;
  // la resistencia bajista se traza sobre los maximos ANTES del fondo reciente (el minimo mas bajo
  // de las ultimas ~110 velas), para que un rebote posterior no estorbe el trazo.
  const W = Math.min(110, n); let iLow = n - 1; for (let i = n - W; i < n; i++) if (v[i].l < v[iLow].l) iLow = i;
  const corte = iLow + 1, vPre = corte >= 25 ? v.slice(0, corte) : v;
  const bear = lineaDireccion(vPre, 'bajista', atr, Math.min(vPre.length, 130)) || lineaRegresion(vPre, 'bajista', Math.min(vPre.length, 180));
  if (!bear || !bear.pts || bear.pts.length < 2 || bear.m >= 0) return null;
  const sp = bear.pts[bear.pts.length - 1].i - bear.pts[0].i;
  if (sp < 20) return null;                               // tramo corto: consolidacion, no downtrend
  if (Math.abs(bear.m) * sp < (atr || 1) * 1.2) return null;   // casi plana: no es una bajada real
  // NO DETECTAR EL PASADO: si el precio YA esta por encima de esta resistencia (la rompio) y el fondo
  // quedo lejos atras, esa bajada es PASADO; se descarta. Un setup pendiente (fondo reciente) NO.
  const lvAhora = bear.m * (n - 1) + bear.b;
  if (v[n - 1].c > lvAhora && ((n - 1) - iLow) > 45) return null;
  return { ...bear, tipo: 'bajista' };
}

/* ¿Hay un SETUP alcista valido? ESPEJO EXACTO del bajista: un SOPORTE ascendente real (la tendencia
   alcista que el precio rompera hacia ABAJO), para el giro a la baja (PUT). */
export function setupAlcista(v, zzC, atr) {
  const n = v.length; if (n < 30) return null;
  const W = Math.min(110, n); let iHigh = n - 1; for (let i = n - W; i < n; i++) if (v[i].h > v[iHigh].h) iHigh = i;
  const corte = iHigh + 1, vPre = corte >= 25 ? v.slice(0, corte) : v;
  const bull = lineaDireccion(vPre, 'alcista', atr, Math.min(vPre.length, 130)) || lineaRegresion(vPre, 'alcista', Math.min(vPre.length, 180));
  if (!bull || !bull.pts || bull.pts.length < 2 || bull.m <= 0) return null;
  const sp = bull.pts[bull.pts.length - 1].i - bull.pts[0].i;
  if (sp < 20) return null;                               // tramo corto: consolidacion, no uptrend
  if (Math.abs(bull.m) * sp < (atr || 1) * 1.2) return null;   // casi plana: no es una subida real
  const lvAhora = bull.m * (n - 1) + bull.b;
  if (v[n - 1].c < lvAhora && ((n - 1) - iHigh) > 45) return null;
  return { ...bull, tipo: 'alcista' };
}

/* Tendencia DOMINANTE multifactor: pendiente de cierres + minimos/maximos ascendentes o descendentes
   + movimiento neto -> score -> alcista/bajista. No se deja llevar por 3 puntos. */
export function tendenciaDominante(v) {
  const n = v.length; if (n < 24) return 'alcista';
  const W = Math.min(90, n), s0 = n - W;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = s0; i < n; i++) { const x = i - s0, y = v[i].c; sx += x; sy += y; sxy += x * y; sxx += x * x; }
  const den = W * sxx - sx * sx, mean = sy / W || 1;
  const pend = den ? (((W * sxy - sx * sy) / den) / mean) * W * 100 : 0;
  const R = 3, locales = (alto) => { const out = []; for (let i = s0 + R; i < n - R; i++) { let e = true; for (let k = i - R; k <= i + R; k++) { if (k === i) continue; if (alto ? v[k].h > v[i].h : v[k].l < v[i].l) { e = false; break; } } if (e) out.push(alto ? v[i].h : v[i].l); } return out; };
  const lows = locales(false), highs = locales(true);
  const sube = (a) => a.length >= 2 ? (a[a.length - 1] - a[0]) : 0;
  let score = 0;
  if (pend > 1.2) score += 2; else if (pend < -1.2) score -= 2;
  if (sube(lows) > 0) score += 1; else if (sube(lows) < 0) score -= 1;
  if (sube(highs) > 0) score += 1; else if (sube(highs) < 0) score -= 1;
  score += (v[n - 1].c >= v[s0].c) ? 1 : -1;
  return score >= 0 ? 'alcista' : 'bajista';
}

export const esPlana = (Lx, atrF) => Lx && Lx.pts && Lx.pts.length >= 2 && Math.abs(Lx.m) * ((Lx.pts[Lx.pts.length - 1].i - Lx.pts[0].i) || 1) < atrF * 0.35;

/* DIRECCION ROBUSTA Y RECIENTE: la tendencia que un humano ve AHORA. Pesa fuerte la PENDIENTE DE LA
   MEDIA MOVIL reciente (si la MM20 apunta abajo es bajista, si apunta arriba es alcista), confirmada
   por la regresion de cierres y el cambio neto reciente. No se deja engañar por un rebote menor dentro
   de una bajada clara (el caso que reportaba el usuario: MM20 y Bollinger bajando y aun asi marcaba
   alcista). Mira la estructura RECIENTE (~35 velas), no un tramo viejo. */
export function direccionRobusta(v) {
  const n = v.length; if (n < 25) return 'alcista';
  const c = v.map((x) => x.c), ref = Math.abs(c[n - 1]) || 1;
  const ma = (i, p) => { let s = 0, cnt = 0; for (let k = Math.max(0, i - p + 1); k <= i; k++) { s += c[k]; cnt++; } return s / cnt; };
  const P = Math.min(20, n - 1);
  const slopeMA = ma(n - 1, P) - ma(Math.max(P, n - 1 - 12), P);   // MM20 ahora vs hace 12 velas (señal principal)
  const W = Math.min(35, n - 1);
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = n - W; i < n; i++) { const x = i - (n - W), y = c[i]; sx += x; sy += y; sxy += x * y; sxx += x * x; }
  const den = W * sxx - sx * sx, slopeReg = den ? (W * sxy - sx * sy) / den : 0;   // regresion de cierres reciente
  const net = c[n - 1] - c[n - 1 - W];                                              // cambio neto reciente
  const umb = ref * 0.0003;
  let score = 0;
  if (slopeMA < -umb) score -= 2; else if (slopeMA > umb) score += 2;              // la pendiente de la MM manda
  if (slopeReg < 0) score -= 1; else if (slopeReg > 0) score += 1;
  if (net < 0) score -= 1; else if (net > 0) score += 1;
  return score < 0 ? 'bajista' : (score > 0 ? 'alcista' : (slopeMA < 0 ? 'bajista' : 'alcista'));
}

/* REGRESION CENTRO: recta por los EXTREMOS recientes (lows para soporte alcista, highs para resistencia
   bajista) SIN desplazar a bordear: es la CENTRAL del canal (los extremos quedan a ambos lados; la banda
   absorbe). Fallback cuando no hay 2-3 pivotes limpios, para que una tendencia clara SIEMPRE tenga linea.
   Rechaza lo casi plano. Solo en la direccion dada (no voltea). */
export function regresionCentro(v, dir, atr) {
  const n = v.length, sop = dir === 'alcista', ref = Math.abs(v[n - 1].c) || 1;
  for (const W of [45, 70, 110, 160]) {
    const s0 = Math.max(0, n - W), WW = n - s0; if (WW < 20) continue;
    let sx = 0, sy = 0, sxy = 0, sxx = 0;
    for (let i = s0; i < n; i++) { const x = i - s0, y = sop ? v[i].l : v[i].h; sx += x; sy += y; sxy += x * y; sxx += x * x; }
    const den = WW * sxx - sx * sx; if (!den) continue;
    const m = (WW * sxy - sx * sy) / den;
    if (sop ? m <= 0 : m >= 0) continue;                                           // soporte sube, resistencia baja
    if (Math.abs(m) * WW < Math.max((atr || ref * 0.003) * 1.2, ref * 0.0035)) continue;   // casi plana: no es tendencia
    const bAbs = (sy - m * sx) / WW - m * s0;
    return { tipo: dir, m, b: bAbs, pts: [{ i: s0, p: m * s0 + bAbs }, { i: n - 1, p: m * (n - 1) + bAbs }] };
  }
  return null;
}

/* DETECCION DE TENDENCIA, UNICA Y COMPARTIDA (acciones y cripto, para que sean identicas):
   1) direccion = la robusta reciente (o la ya confirmada en la validacion 15m), 2) linea por 2-3 pivotes
   de swing REALES en esa direccion (la central, por los picos), 3) si no hay pivotes limpios, regresion
   central en esa direccion para que una tendencia clara nunca quede sin linea. NUNCA voltea de direccion
   ni borda por fuera. Si todo esta plano/lateral, null (sin linea). */
/* GARANTIA FINAL: si el precio tiene un RECORRIDO NETO claro en la ventana (lo que un humano llama "hay
   tendencia"), SIEMPRE se traza una recta de la estructura en esa direccion, aunque los pivotes y la
   regresion "limpios" hayan fallado por casos limite (tramo que se aplana al final, pocos pivotes de swing,
   ruido). Solo el LATERAL de verdad (recorrido neto < ~3 ATR o 1.2%) queda sin linea. Es la red que hace
   que "una tendencia clara nunca se quede sin deteccion", general para acciones y cripto. Central (por los
   extremos), no borda por fuera. */
export function lineaForzada(v, atr) {
  const n = v.length; if (n < 30) return null;
  const ref = Math.abs(v[n - 1].c) || 1;
  const Wn = Math.min(160, n);
  const prom = (a, b) => { let s = 0, k = 0; for (let i = Math.max(0, a); i < b; i++) { s += v[i].c; k++; } return k ? s / k : v[n - 1].c; };
  const net = prom(n - 10, n) - prom(n - Wn, n - Wn + 10);                    // media de los ultimos 10 vs los primeros 10 de la ventana
  if (Math.abs(net) < Math.max((atr || ref * 0.003) * 3, ref * 0.012)) return null;   // lateral de verdad: sin linea
  const dir = net < 0 ? 'bajista' : 'alcista', sop = dir === 'alcista';
  const W = Math.min(120, n), s0 = n - W;                                     // la recta sobre la estructura RECIENTE (pegada al precio)
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = s0; i < n; i++) { const x = i - s0, y = sop ? v[i].l : v[i].h; sx += x; sy += y; sxy += x * y; sxx += x * x; }
  const den = W * sxx - sx * sx; let m = den ? (W * sxy - sx * sy) / den : (net / Wn);
  if (sop ? m <= 0 : m >= 0) m = net / Wn;                                    // si los extremos no cuadran con la direccion neta, usar la pendiente neta
  const bAbs = (sy - m * sx) / W - m * s0;
  return { tipo: dir, m, b: bAbs, pts: [{ i: s0, p: m * s0 + bAbs }, { i: n - 1, p: m * (n - 1) + bAbs }] };
}

export function detectarTendencia(v, zzC, atr, ctx) {
  ctx = ctx || {};
  // Validacion 15m: SOLO la direccion ya confirmada (no voltea ni busca la otra: debe confirmar la MISMA).
  if (ctx.cont15 && ctx.nuevo) return lineaPorPivotes(v, zzC, ctx.nuevo, atr) || regresionCentro(v, ctx.nuevo, atr) || lineaForzadaDir(v, ctx.nuevo, atr) || null;
  const dir = direccionRobusta(v);
  // 1) direccion robusta reciente (la que un humano ve AHORA): es la que manda cuando SI hay linea.
  let L = lineaPorPivotes(v, zzC, dir, atr) || regresionCentro(v, dir, atr);
  if (L) return L;
  // 2) si esa direccion no tiene estructura (p.ej. un pullback joven que voltea la señal reciente pero
  //    aun no forma tendencia contraria), se busca en la OTRA: la tendencia ESTABLECIDA que el precio va
  //    a romper (una subida clara da SOPORTE -> PUT; una bajada clara da RESISTENCIA -> CALL).
  const otra = dir === 'alcista' ? 'bajista' : 'alcista';
  L = lineaPorPivotes(v, zzC, otra, atr) || regresionCentro(v, otra, atr);
  // Un setup PENDIENTE (precio cerca de la linea, a punto de romperla) SI vale. Pero si el precio ya
  // quedo MUY por fuera, ese setup esta CONSUMIDO: es una linea vieja (p.ej. un soporte alcista que el
  // precio ya rompio hace rato y proyecta hacia arriba mientras el mercado cae). No se dibuja: mejor la
  // linea FORZADA, que sigue el recorrido neto real (una bajada da linea bajista). Solo afecta a este
  // paso 2; el camino normal (paso 1, direccion robusta con estructura) no cambia.
  if (L && !lineaYaRota(v, L, atr)) return L;
  // 3) GARANTIA: si hay recorrido neto claro, SIEMPRE una linea (solo el lateral de verdad queda sin ella).
  return lineaForzada(v, atr) || L || null;
}
/* ¿La linea (un setup a romper) ya fue rota hace rato? Si el precio quedo >1.2 ATR al lado de la ruptura
   es un setup PASADO/consumido, no uno pendiente: dibujarlo confunde (linea vieja contra el mercado). */
function lineaYaRota(v, L, atr) {
  if (!L || L.m == null || L.b == null || !v.length) return false;
  const n = v.length, px = v[n - 1].c, lv = L.m * (n - 1) + L.b, tol = 1.2 * (atr || 0);
  if (L.tipo === 'alcista') return px < lv - tol;   // soporte ascendente ya roto a la baja
  if (L.tipo === 'bajista') return px > lv + tol;   // resistencia descendente ya rota al alza
  return false;
}

/* lineaForzada pero en una direccion IMPUESTA (para la validacion 15m, que no debe voltear). */
export function lineaForzadaDir(v, dir, atr) {
  const n = v.length; if (n < 30) return null;
  const sop = dir === 'alcista', W = Math.min(120, n), s0 = n - W, ref = Math.abs(v[n - 1].c) || 1;
  let sx = 0, sy = 0, sxy = 0, sxx = 0;
  for (let i = s0; i < n; i++) { const x = i - s0, y = sop ? v[i].l : v[i].h; sx += x; sy += y; sxy += x * y; sxx += x * x; }
  const den = W * sxx - sx * sx; if (!den) return null;
  let m = (W * sxy - sx * sy) / den;
  const net = v[n - 1].c - v[s0].c;
  if (sop ? m <= 0 : m >= 0) m = net / W;                                     // si los extremos no cuadran, pendiente de cierres
  if (sop ? m <= 0 : m >= 0) return null;                                     // ni asi cuadra la direccion impuesta: nada
  const bAbs = (sy - m * sx) / W - m * s0;
  return { tipo: dir, m, b: bAbs, pts: [{ i: s0, p: m * s0 + bAbs }, { i: n - 1, p: m * (n - 1) + bAbs }] };
}

/* RELEVANCIA: la linea debe reflejar la ESTRUCTURA ACTUAL, no una subida/bajada vieja muy inclinada
   que ya quedo lejos del precio y se dispara fuera de pantalla. Si, proyectada a la vela actual, cae
   MUY lejos del precio, se vuelve a trazar la MISMA direccion sobre una ventana RECIENTE. Si nada
   reciente queda cerca del precio, se deja la que habia (no se inventa un escenario que no se ha dado). */
export function relevante(v, L, atr) {
  if (!L || !L.pts || L.pts.length < 2 || !isFinite(L.m) || !isFinite(L.b)) return L;
  const n = v.length, px = v[n - 1].c, ref = Math.abs(px) || 1;
  const lvNow = L.m * (n - 1) + L.b;
  const lejos = Math.max((atr || ref * 0.003) * 3, ref * 0.015);
  if (Math.abs(lvNow - px) <= lejos) return L;
  const dir = L.tipo;
  for (const win of [40, 55, 70]) {
    const Lr = lineaDireccion(v, dir, atr, win);
    if (Lr && Lr.pts && Lr.pts.length >= 2 && (dir === 'alcista' ? Lr.m > 0 : Lr.m < 0) && Math.abs(Lr.m * (n - 1) + Lr.b - px) <= lejos) return { ...Lr, tipo: dir };
  }
  return L;
}

/* GARANTIA ANTI-CRUCE: una linea de tendencia NUNCA debe atravesar la estructura (las velas). Se
   desplaza el intercepto para que quede POR FUERA: un SOPORTE (alcista) por DEBAJO de todos los
   minimos, una RESISTENCIA (bajista) por ENCIMA de todos los maximos, tocando el extremo mas
   ajustado. Asi no cruza las velas y sigue siendo rompible por el extremo reciente (el desplazamiento
   SIEMPRE aleja la linea del precio, nunca la acerca, por lo que jamas crea una ruptura falsa). */
export function bordear(v, L, start) {
  if (!L || !isFinite(L.m)) return L;
  const n = v.length, sop = L.tipo === 'alcista';
  const b0 = (L.b != null) ? L.b : (L.p0 != null ? L.p0 - L.m * (L.i0 || 0) : 0);
  // Se borda SOLO desde el inicio de la linea (su primer pivote): las velas ANTERIORES no
  // pertenecen a la trayectoria y no deben arrastrar el intercepto. Dentro de ese tramo, la
  // linea se aleja hasta que NINGUNA vela la cruza (resistencia por encima de los maximos,
  // soporte por debajo de los minimos), tocando el extremo mas ajustado.
  const i0 = Math.max(0, start != null ? start : (L.pts && L.pts.length ? L.pts[0].i : 0));
  let off = 0;
  for (let i = i0; i < n; i++) { const d = (sop ? v[i].l : v[i].h) - (L.m * i + b0); if (sop ? d < off : d > off) off = d; }
  if (off === 0) return (L.b != null) ? L : { ...L, b: b0 };     // ya bordea: nada que mover
  const b = b0 + off, ref = Math.abs(v[n - 1].c) || 1, tol = ref * 0.004;
  const toca = [];
  for (let i = i0; i < n; i++) { const e = sop ? v[i].l : v[i].h; if (Math.abs((L.m * i + b) - e) <= tol) toca.push({ i, p: e }); }
  const pts = toca.length >= 2 ? toca
    : (L.pts && L.pts.length ? [{ i: L.pts[0].i, p: L.m * L.pts[0].i + b }, { i: n - 1, p: L.m * (n - 1) + b }] : L.pts);
  return { ...L, b, pts };
}
