/* linea-cripto.js — DETECCIÓN de la línea de tendencia ESPECÍFICA de CRIPTO / FOREX / ORO.
 *
 * Módulo TOTALMENTE INDEPENDIENTE del motor de acciones (estrategia1.js). Aquí vive SOLO la
 * lógica de DETECCIÓN (dónde va la línea, su dirección, su anclaje) afinada para el mercado
 * cripto, que es mucho más volátil y 24/7 que las acciones. Se puede trabajar y afinar esto
 * sin tocar ni una línea de las acciones, y al revés.
 *
 * Lo que NO está aquí (y es compartido, idéntico para cripto y acciones, a propósito): el
 * DIBUJO de la zona, la ANIMACIÓN (luz que recorre la línea), la EDICIÓN en tiempo real
 * (arrastre de origen/salida/banda) y la MÁQUINA DE ESTADOS de la estrategia (línea -> ruptura
 * -> media 20 -> confirmación -> validación 15m). Todo eso sigue en estrategia1.js, así la
 * línea de cripto se ve y se edita EXACTAMENTE igual que la de acciones.
 *
 * estrategia1.js recibe esta función por inyección (s1SetDetectorCripto) y la usa en vez de su
 * detección propia SOLO cuando el activo es cripto. Este archivo no importa estrategia1.js:
 * así son dos módulos de verdad independientes, cableados por catalyst.js.
 *
 * Contrato: detectarLineaCripto(v, zzC, atr, ctx) -> L {tipo,m,b,pts} | null
 *   v    = velas en formato motor ({t,o,h,l,c}), ya mapeadas por estrategia1.js
 *   zzC  = zigzag de pivotes confirmados {altos:[{i,p}], bajos:[{i,p}]}
 *   atr  = ATR de la ventana
 *   ctx  = { cont15:bool, nuevo:'alcista'|'bajista'|null } estado de la máquina compartida
 */
import { lineaRegresion, lineaEnDir, setupBajista, setupAlcista, tendenciaDominante, relevante, esPlana } from './deteccion.js?v=7';

/* ── ANCLAR ATRÁS (afinado para cripto): busca hasta ~260 velas atrás el pico/valle alineado
   con la trayectoria para abrazarlo y darle más fuerza a la línea (el "punto bajo de más a la
   izquierda" que pedía el usuario con Solana). No cambia pendiente ni valores. atr por parámetro
   (no depende de ningún estado compartido). */
function anclarAtrasC(v, L, atr) {
  if (!L || !L.pts || L.pts.length < 2 || !isFinite(L.m) || !isFinite(L.b)) return L;
  const baj = L.m < 0, i0 = L.pts[0].i, R = 2;
  const ref = Math.abs(v[v.length - 1].c) || 1;
  const tol = Math.max((atr || ref * 0.003) * 1.6, ref * 0.0035);
  const val = (i) => L.m * i + L.b;
  let mejor = -1;
  for (let i = Math.max(R, i0 - 260); i < i0 - R; i++) {
    let es = true; const top = Math.min(v.length - 1, i + R);
    for (let k = i - R; k <= top; k++) { if (k === i) continue; if (baj ? v[k].h > v[i].h : v[k].l < v[i].l) { es = false; break; } }
    if (!es) continue;
    if (Math.abs((baj ? v[i].h : v[i].l) - val(i)) <= tol) { mejor = i; break; }
  }
  return mejor < 0 ? L : { ...L, pts: [{ i: mejor, p: val(mejor) }, ...L.pts] };
}

/* ── LINEA POR PIVOTES (bordeado tipo "casco"): conocida la DIRECCION, se reconstruye la
   geometria apoyandola en los PIVOTES DE SWING de ese sentido (minimos para soporte alcista,
   maximos para resistencia bajista). Se elige el par de pivotes cuya recta deja a TODOS los
   demas del lado correcto (soporte por debajo, resistencia por encima) y TOCA la mayor cantidad,
   prefiriendo el tramo mas ancho. Asi la linea descansa sobre 3-4 pivotes repartidos y por
   construccion NUNCA es una secante que corta la estructura ni un tramo corto pegado al precio.
   Devuelve {tipo,m,b,pts} o null si no hay un apoyo de pivotes decente (entonces manda el camino
   anterior). */
function lineaPorPivotes(v, zzC, dir, atr) {
  const n = v.length, sop = dir === 'alcista', R = 2;
  const ref = Math.abs(v[n - 1].c) || 1;
  // Universo de pivotes = SWINGS MAYORES del zigzag (filtran ruido por amplitud): los puntos que un
  // humano uniria con la regla. Si el zigzag viene pobre, se completan con extremos locales (R=2).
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
  const tolLado = Math.max((atr || ref * 0.003) * 0.7, ref * 0.0025);   // un swing puede sobrepasar un poco
  const tolToca = Math.max((atr || ref * 0.003) * 1.3, ref * 0.004);    // "toca" el pivote
  const ajuste = (P) => {   // mejor recta que bordea los pivotes P tocando 3+, tolerando ~20% fuera (ruido)
    if (P.length < 3) return null;
    const maxViol = Math.max(1, Math.round(P.length * 0.2));
    let best = null;
    for (let a = 0; a < P.length; a++) for (let b = a + 1; b < P.length; b++) {
      const m = (P[b].p - P[a].p) / ((P[b].i - P[a].i) || 1);
      if (sop ? m <= 0 : m >= 0) continue;                 // soporte asciende; resistencia desciende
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
    // CASI PLANA / LATERAL: si el recorrido total (pendiente x tramo) es menor que ~1.2 ATR o 0.35% del
    // precio, no es tendencia: no se traza (p.ej. EUR/cripto en lateral). No se inventa una tendencia.
    if (Math.abs(best.m) * best.span < Math.max((atr || ref * 0.003) * 1.2, ref * 0.0035)) return null;
    const bAbs = best.p0 - best.m * best.i0;
    const pts = P.filter((q) => Math.abs((best.m * q.i + bAbs) - q.p) <= tolToca).sort((x, y) => x.i - y.i);
    if (pts.length < 2 || pts[pts.length - 1].i - pts[0].i < Math.min(36, n * 0.14)) return null;   // los 2+ puntos repartidos, no pegados
    return { tipo: dir, m: best.m, b: bAbs, pts, toca: best.toca, span: best.span };
  };
  // Se prueban varias VENTANAS, de la mas RECIENTE a la mas amplia: el trend ACTUAL se apoya en los
  // pivotes recientes (la linea mas accionable, pegada al precio de ahora), no en un tramo viejo lejano.
  // Se toma la PRIMERA ventana con apoyo decente (3+ pivotes); una ventana mayor solo gana si suma
  // apoyos claramente (2+ toques mas).
  // Ventanas de la MAS RECIENTE a la mas amplia: se toma la PRIMERA con apoyo valido (2+ pivotes), para
  // que la linea sea la tendencia ACTUAL pegada al precio, no un tramo viejo con mas toques historicos
  // que la ancla al pico lejano y la deja flotando sobre los maximos recientes.
  let best = null;
  for (const W of [50, 80, 120, 170, 240]) {
    const Lw = ajuste(U.filter((q) => q.i >= n - W));
    if (Lw) { best = Lw; break; }
  }
  // _bordeada: ya descansa sobre los pivotes con su tolerancia (como un trendline a mano, con algun
  // wick asomando). s1Cargar NO debe re-bordearla estricto (despejar cada wick la colapsaria al wick
  // mas extremo y la volveria degenerada). Solo la linea de pivotes cripto lleva este flag.
  return best ? { tipo: best.tipo, m: best.m, b: best.b, pts: best.pts, _bordeada: true } : null;
}

/* ── DETECTOR cripto. Mismo procedimiento que la estrategia (giro al alza: se prefiere una
   bajista real que el precio romperá), con DOS refuerzos propios de cripto:
   1) FALLBACK multifactor: si no hubo línea o salió casi plana, se traza por la tendencia
      dominante (varios factores). Así SIEMPRE hay línea cuando hay tendencia real, nunca "sin
      línea". No se fuerza recta en un lateral de verdad (si el fallback también sale plano, se
      descarta: no "tirar la línea como quiera por encima de lo que haya").
   2) ANCLAJE LEJANO (~260 velas) para abrazar el pico/valle alineado de más atrás. */
export function detectarLineaCripto(v, zzC, atr, ctx) {
  ctx = ctx || {};
  let L;
  if (ctx.cont15 && ctx.nuevo) {
    // validación 15m: se sigue la dirección ya detectada del cambio (sin fallback: aquí no se re-inventa)
    L = lineaEnDir(v, zzC, ctx.nuevo, atr) || lineaEnDir(v, zzC, ctx.nuevo === 'alcista' ? 'bajista' : 'alcista', atr);
  } else {
    L = setupBajista(v, zzC, atr) || setupAlcista(v, zzC, atr) || lineaEnDir(v, zzC, 'alcista', atr) || lineaEnDir(v, zzC, 'bajista', atr);
    const nV = v.length, atrF = (atr || Math.abs(v[nV - 1].c) * 0.002);
    if (!L || !L.pts || !L.pts.length || esPlana(L, atrF)) {
      const dir = tendenciaDominante(v), alt = dir === 'alcista' ? 'bajista' : 'alcista';
      const Lf = lineaEnDir(v, zzC, dir, atr) || lineaRegresion(v, dir, Math.min(nV, 170)) || lineaEnDir(v, zzC, alt, atr) || lineaRegresion(v, alt, Math.min(nV, 170));
      if (Lf && Lf.pts && Lf.pts.length && !esPlana(Lf, atrF)) L = Lf;
    }
  }
  if (!L) return null;
  // REFUERZO: con la DIRECCION ya fijada (la que el usuario confirmo correcta), la geometria se
  // reconstruye BORDEANDO los pivotes de swing de ese sentido. Si hay un apoyo de pivotes decente,
  // se usa (y se saltan relevante/anclarAtras, que colapsaban la linea en un tramo corto o una
  // secante). Si no, se mantiene exactamente el camino anterior.
  // CLAVE 15m: en la validacion (cont15) la direccion es la YA CONFIRMADA (ctx.nuevo) y NO se voltea.
  // Si se volteaba a la opuesta, la linea quedaba al reves y el paso de 15m daba 'noCorresponde' (sin
  // entrada) aunque 1h mandara ir a 15m. Fuera de cont15 (deteccion inicial) si manda la estructura real.
  const dirP = (ctx.cont15 && ctx.nuevo) ? ctx.nuevo : L.tipo;
  const Lp = lineaPorPivotes(v, zzC, dirP, atr);
  if (Lp) return Lp;
  if (!(ctx.cont15 && ctx.nuevo)) {
    // Si en la direccion detectada NO hay trendline de pivotes limpia pero en la OPUESTA si (3+ apoyos),
    // esa es la tendencia real de la estructura actual: se usa (evita un soporte/resistencia degenerado
    // pegado al precio cuando el mercado va al reves). Solo en la deteccion inicial, nunca en validacion.
    const Lp2 = lineaPorPivotes(v, zzC, dirP === 'alcista' ? 'bajista' : 'alcista', atr);
    if (Lp2) return Lp2;
  }
  // Sin apoyo de 2-3 pivotes de swing REALES en ninguna dirección: NO hay tendencia que trazar.
  // Antes se forzaba una línea anclada a un solo punto (anclarAtrasC) o una regresión, y eso es lo
  // que el usuario reportaba como "detección desde un solo punto". Mejor sin línea que una falsa:
  // estrategia1 pondrá S1.linea = null y el analista dirá que no hay tendencia clara.
  return null;
}
