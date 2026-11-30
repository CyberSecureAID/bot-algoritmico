/* estrategia1.js — ESTRATEGIA 1 de Catalyst: Cambio de tendencia (Bollinger, temporalidad Hora).
 *
 * REQUISITOS (diapositiva), en este orden y sin saltarse ninguno. El motor NO los revela
 * al usuario: el analista solo dice que hacer, cuantas condiciones faltan y en que punto va.
 *
 *  1. LINEA DE TENDENCIA bordeando la mayor cantidad de puntos de la tendencia previa:
 *     por ENCIMA de los maximos si es bajista, por DEBAJO de los minimos si es alcista
 *     (3, 4 o mas puntos). MISMO motor que Smart Pools (swings + lineaPorExtremos) y la
 *     misma animacion de izquierda a derecha. Se proyecta hasta el borde derecho y queda
 *     RIGIDA (anclada por tiempo). Es una ZONA de 3 lineas (estilo Order Block Liquidity,
 *     transversal): banda tenue + dos bordes + central punteada; una LUZ FLUIDA la recorre
 *     de izquierda a derecha. Editable: origen, salida, mover banda, ensanchar/estrechar.
 *  2. RUPTURA: el CIERRE cruza la zona en la direccion del cambio (vale en el dia o en
 *     salto). Desde ese punto la zona queda cortada y el tramo posterior invierte la luz.
 *  3. MEDIA DE 20 (la central de la Bollinger genuina: SMA 20 ± 2 desviaciones): tras la
 *     ruptura, una vela del COLOR del cambio que cruza la media y cierra al otro lado. Se
 *     exige que el precio viniera del otro lado de la media (cruce real), no que ya
 *     estuviera encima. Esa vela se encapsula y su recuadro va a zona limpia (arrastrable,
 *     minimizable, siempre unido por la punteada).
 *  4. Cartel arriba: ir a 15m, con el tiempo perdido (tope 1 h; se quita al pasar a 15m).
 *  5. En 15m: la zona nueva debe CORRESPONDER (misma direccion nueva) y el precio estar del
 *     lado correcto de su media de 20 ("tendencia totalmente alcista/bajista").
 *  6. Solo con TODO cumplido: LONG (call) si el cambio es al alza; SHORT (put) a la baja.
 */
import { swings, tendencia, calcularTendencia, calcularATR } from '../../assets/js/niveles/motor.js?v=2';

export const S1 = { fase: 'leyendo', dir: null, nuevo: null, linea: null, trazo: 0, tfLinea: null, rotura: null, confirm: null, confirmAt: null, _usadoHasta: 0, estilo: { rgb: null, grosor: 1, inten: 1, oculto: false }, _fuera: null, _directo: false, _anim: null, _sym: null, _piv: null, _geo: null, hover: null, drag: null,
  card: { pos: null, min: false, anim: null, rect: null, btn: null }, _cap: null };

/* Detector de línea para CRIPTO, inyectado desde catalyst.js con el módulo independiente
   linea-cripto.js. Si está puesto y el activo es cripto, se usa en vez de la detección de
   acciones: así cripto y acciones son dos módulos de línea separados e independientes. */
let _detCripto = null;
export function s1SetDetectorCripto(fn) { _detCripto = (typeof fn === 'function') ? fn : null; }

const aMotor = (velas) => velas.map((c) => ({ t: c.time, o: c.open, h: c.high, l: c.low, c: c.close }));
const idxDe = (velas, t) => { let lo = 0, hi = velas.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (velas[m].time === t) return m; if (velas[m].time < t) lo = m + 1; else hi = m - 1; } return -1; };

export function s1Reset() {
  Object.assign(S1, { fase: 'leyendo', dir: null, nuevo: null, linea: null, trazo: 0, tfLinea: null, rotura: null, confirm: null, confirmAt: null, _usadoHasta: 0, entrada: null, _piv: null, _geo: null, hover: null, drag: null, card: { pos: null, min: false, anim: null, rect: null, btn: null }, _cap: null, _capEntrada: null, _bandP: 0, _fuera: null, _directo: false });
  if (S1._anim) cancelAnimationFrame(S1._anim); S1._anim = null;
}

/* Valor de la linea en el indice i. Anclada por TIEMPO: sobrevive a recargas de velas. */
export function s1Valor(velas, i) {
  const L = S1.linea; if (!L) return null;
  const iA = idxDe(velas, L.tA); if (iA < 0) return null;
  return L.pA + L.m * (i - iA);
}

/* Puntos que la linea TOCA (3, 4 o mas): pivotes del lado de la linea a menos de una tolerancia. */
function puntosTocados(velas, L) {
  const piv = S1._piv; if (!piv) return [];
  const lado = L.tipo === 'bajista' ? piv.altos : piv.bajos;
  const iA = idxDe(velas, L.tA); if (iA < 0) return [];
  const tol = (Math.abs(L.pA) || 1) * 0.003 + Math.abs(L.m) * 6;
  return lado.map((p) => ({ i: idxDe(velas, p.t), p: p.p, t: p.t })).filter((p) => p.i >= 0 && Math.abs((L.pA + L.m * (p.i - iA)) - p.p) <= tol).map((p) => p.t);
}


/* Recta envolvente en una direccion CONOCIDA, directamente sobre los EXTREMOS LOCALES de las
   velas recientes (no depende del ZigZag, que excluye el tramo en curso: justo el que importa al
   validar en 15m). Para 'alcista' es un SOPORTE que asciende dejando los minimos por encima; para
   'bajista' una RESISTENCIA que desciende dejando los maximos por debajo. Toca el maximo de puntos. */
function lineaDireccion(velas, dir, atr, win) {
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
/* Linea por REGRESION de los extremos sobre una ventana larga (lows para soporte alcista,
   highs para resistencia bajista), desplazada para BORDEAR. Ultimo recurso cuando el casco corto
   falla (p.ej. una subida clara que consolida arriba: el casco de 80 no halla soporte, pero los
   minimos de todo el tramo si ascienden). Devuelve {tipo,m,b,pts} o null si el signo no cuadra. */
function lineaRegresion(v, dir, win) {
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
/* Mejor linea en una direccion CONOCIDA: casco corto, casco largo, motor, y por ultimo regresion.
   Nunca devuelve el signo contrario: si no hay nada en `dir`, devuelve null (y el que llama prueba
   la otra direccion solo entonces). */
function lineaEnDir(v, zzC, dir, atr) {
  const coh = (Lx) => Lx && Lx.pts && Lx.pts.length && (dir === 'bajista' ? Lx.m < 0 : Lx.m > 0);
  for (const win of [80, 140]) { const Lx = lineaDireccion(v, dir, atr, win); if (coh(Lx)) return { ...Lx, tipo: dir }; }
  const Lc = calcularTendencia(v, zzC, { dir }); if (coh(Lc)) return { ...Lc, tipo: dir };
  const Lr = lineaRegresion(v, dir, 170); if (coh(Lr)) return Lr;
  const Lr2 = lineaRegresion(v, dir, Math.min(v.length, 230)); if (coh(Lr2)) return Lr2;
  return null;
}

/* ¿Hay un SETUP bajista valido para la estrategia 1? Una RESISTENCIA descendente real (la
   tendencia bajista que el precio rompera hacia arriba), no una consolidacion de 3 picos: el tramo
   debe cubrir bastantes velas y caer de verdad respecto al ATR. Devuelve la linea bajista o null. */
function setupBajista(v, zzC, atr) {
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
  // ── NO DETECTAR EL PASADO: si el precio YA esta por encima de esta resistencia (la rompio) y
  // ademas el fondo (donde la bajada toco suelo) quedo lejos atras, esa bajada es PASADO: su
  // ruptura ocurrio hace mucho y el precio se fue arriba. Dibujarla seria una tendencia bajista
  // vieja muy por debajo del precio actual (lo que el usuario veia "atrasado"). Se descarta para
  // que el detector lea la tendencia ACTUAL (normalmente alcista -> sin escenario). OJO: un setup
  // pendiente (precio AUN por debajo de la resistencia, suelo reciente) NO se descarta: es justo
  // lo que la estrategia quiere cazar, aunque el suelo tenga algunas velas.
  const lvAhora = bear.m * (n - 1) + bear.b;
  if (v[n - 1].c > lvAhora && ((n - 1) - iLow) > 45) return null;
  return { ...bear, tipo: 'bajista' };
}

/* ¿Hay un SETUP alcista valido? ESPEJO EXACTO del bajista: un SOPORTE ascendente real (la
   tendencia alcista que el precio rompera hacia ABAJO), para el giro a la baja (PUT). El soporte
   se traza bajo los minimos ANTES del techo reciente (el maximo mas alto de las ultimas ~110),
   para que una caida posterior no estorbe el trazo. Devuelve la linea alcista o null. */
function setupAlcista(v, zzC, atr) {
  const n = v.length; if (n < 30) return null;
  const W = Math.min(110, n); let iHigh = n - 1; for (let i = n - W; i < n; i++) if (v[i].h > v[iHigh].h) iHigh = i;
  const corte = iHigh + 1, vPre = corte >= 25 ? v.slice(0, corte) : v;
  const bull = lineaDireccion(vPre, 'alcista', atr, Math.min(vPre.length, 130)) || lineaRegresion(vPre, 'alcista', Math.min(vPre.length, 180));
  if (!bull || !bull.pts || bull.pts.length < 2 || bull.m <= 0) return null;
  const sp = bull.pts[bull.pts.length - 1].i - bull.pts[0].i;
  if (sp < 20) return null;                               // tramo corto: consolidacion, no uptrend
  if (Math.abs(bull.m) * sp < (atr || 1) * 1.2) return null;   // casi plana: no es una subida real
  // NO DETECTAR EL PASADO: si el precio YA esta por DEBAJO de este soporte (lo rompio) y el techo
  // quedo lejos atras, esa subida es pasado; se descarta. Un setup pendiente (precio AUN por encima
  // del soporte, techo reciente) NO se descarta: es justo lo que la estrategia a la baja quiere cazar.
  const lvAhora = bull.m * (n - 1) + bull.b;
  if (v[n - 1].c < lvAhora && ((n - 1) - iHigh) > 45) return null;
  return { ...bull, tipo: 'alcista' };
}

/* ── ANCLAR ATRAS: la linea no solo se apoya en los puntos de ADELANTE. Una vez fijada su
   trayectoria, se busca hacia atras el pivote mas antiguo (un MAXIMO para la bajista, un MINIMO
   para la alcista) que caiga sobre esa MISMA recta (dentro de tolerancia) y se toma como ancla,
   igual que cuando el usuario arrastra la linea hacia atras para pillar ese punto que coincide.
   No cambia la pendiente ni los valores de la linea (la dinamica es identica): solo la ancla mas
   atras y abraza ese toque, asi la linea queda mejor validada y se dibuja desde ahi. */
function anclarAtras(v, L) {
  if (!L || !L.pts || L.pts.length < 2 || !isFinite(L.m) || !isFinite(L.b)) return L;
  // v viene en formato del motor: claves cortas .h .l .c (no .high/.low/.close).
  const baj = L.m < 0, i0 = L.pts[0].i, R = 2;
  const ref = Math.abs(v[v.length - 1].c) || 1;
  // tolerancia generosa (como la de "toque"): al proyectar la recta muchas velas hacia atras se
  // acumula algo de error, y es un ajuste visual (el usuario lo mide a ojo), asi que basta con que
  // el pivote quede cerca de la trayectoria para abrazarlo.
  const tol = Math.max((S1._atr || ref * 0.003) * 1.3, ref * 0.003);
  const val = (i) => L.m * i + L.b;
  let mejor = -1;
  for (let i = Math.max(R, i0 - 160); i < i0 - R; i++) {
    let es = true; const top = Math.min(v.length - 1, i + R);
    for (let k = i - R; k <= top; k++) { if (k === i) continue; if (baj ? v[k].h > v[i].h : v[k].l < v[i].l) { es = false; break; } }
    if (!es) continue;
    if (Math.abs((baj ? v[i].h : v[i].l) - val(i)) <= tol) { mejor = i; break; }   // el mas antiguo que cuadra
  }
  return mejor < 0 ? L : { ...L, pts: [{ i: mejor, p: val(mejor) }, ...L.pts] };
}

/* Traza y CONGELA la linea de la temporalidad actual. En 1h arranca el procedimiento; en
   15m, tras la confirmacion, valida que la nueva tendencia corresponda. ma20: array crudo. */
export function s1Cargar(velas, tf, sym, ma20, soft, anyTf, cripto) {
  const traza = () => { if (soft) { S1.trazo = 1; if (S1._anim) { cancelAnimationFrame(S1._anim); S1._anim = null; } } else animarTrazo(); };
  if (!velas || velas.length < 40) return;
  if (S1._sym !== sym) { s1Reset(); S1._sym = sym; }
  const v = aMotor(velas);
  const atr = calcularATR(v), zz = swings(v, atr), tnd = tendencia(v, zz);
  S1._atr = atr;
  // Solo pivotes CONFIRMADOS: el extremo en curso puede ser la propia vela que rompe.
  const zzC = { ...zz, altos: zz.altos.filter((p) => !p.enCurso), bajos: zz.bajos.filter((p) => !p.enCurso) };
  S1._piv = { altos: zzC.altos.map((p) => ({ t: velas[p.i].time, p: p.p })), bajos: zzC.bajos.map((p) => ({ t: velas[p.i].time, p: p.p })) };
  /* La linea sigue la tendencia DOMINANTE real (no "la que toca mas puntos", que elegia una
     bajista falsa sobre 3 picos de consolidacion en una subida clara). Tras la ruptura, manda la
     direccion ya detectada del cambio (S1.nuevo), para validar bien en 15m. */
  let L;
  // SOLO el paso normal 1h -> 15m usa la direccion ya detectada (S1.nuevo) para validar en 15m.
  // En todo lo demas (incluido "cualquier temporalidad") se re-detecta desde cero: se prefiere un
  // SETUP bajista real (la bajada que romper al alza); si no hay, soporte alcista (dormido).
  const cont15 = tf === '15m' && !anyTf && S1.nuevo && (S1.fase === 'confirmada' || S1.fase === 'valida' || S1.fase === 'noCorresponde');
  if (cripto && _detCripto) {
    // CRIPTO: la deteccion vive en su PROPIO modulo independiente (linea-cripto.js), afinado
    // para cripto (fallback multifactor + anclaje lejano). Trabajar en el NO afecta a acciones.
    L = _detCripto(v, zzC, atr, { cont15, nuevo: S1.nuevo });
  } else {
    // ACCIONES: deteccion propia, BIDIRECCIONAL. Giro al alza (resistencia bajista -> CALL) o giro
    // a la baja (soporte alcista -> PUT). Se prueba primero el setup al alza (intacto) y luego el
    // espejo a la baja; si ninguno, la mejor linea en cada sentido.
    if (cont15) {
      L = lineaEnDir(v, zzC, S1.nuevo, atr) || lineaEnDir(v, zzC, S1.nuevo === 'alcista' ? 'bajista' : 'alcista', atr);
    } else {
      L = setupBajista(v, zzC, atr) || setupAlcista(v, zzC, atr) || lineaEnDir(v, zzC, 'alcista', atr) || lineaEnDir(v, zzC, 'bajista', atr);
    }
    L = anclarAtras(v, L);   // si hay un pivote atras que coincide con la trayectoria, se abraza
  }
  if (!L || !L.pts || !L.pts.length) { S1.linea = null; if (tf === '1h') S1.fase = 'leyendo'; return; }
  const iA = L.pts[0].i;
  const linea = { tipo: L.tipo, m: L.m, tA: velas[iA].time, pA: L.m * iA + L.b, ptsT: [], band: null, manual: false };
  linea.ptsT = puntosTocados(velas, linea); if (linea.ptsT.length < 2) linea.ptsT = L.pts.map((p) => velas[p.i].time);
  const dinamico = anyTf || tf === '1h';   // con "alerta en cualquier temporalidad" la dinamica corre en la TF actual
  if (dinamico) {
    /* Cambio de tendencia BIDIRECCIONAL: una linea BAJISTA arma el giro al ALZA (el precio la
       rompe hacia arriba -> CALL) y una linea ALCISTA arma el giro a la BAJA (el precio la rompe
       hacia abajo -> PUT). Una vez armada (o editada a mano), la linea se CONGELA: NO se vuelve a
       interpretar, porque si se ajustara el precio nunca la romperia. */
    let congelada = S1.linea && S1.tfLinea === tf && (S1.linea.manual || S1.linea.m !== 0) && S1.fase !== 'leyendo';
    // Pero una linea bajista ARMADA (fase 'linea', aun sin romper en regla) que el precio ya dejo
    // muy ATRAS (la rompio hace rato y se fue para arriba: queda a "kilometros" por DEBAJO del precio)
    // NO es una resistencia por delante: esta vieja. Se SUELTA para re-leer la tendencia ACTUAL, en
    // vez de quedar fija "detectando el pasado". Una MANUAL o una en pleno giro (rotura/confirmada/
    // valida) NO se suelta: ahi el procedimiento esta en curso.
    if (congelada && S1.linea && !S1.linea.manual && S1.linea.m !== 0 && S1.fase === 'linea') {
      const iA0 = idxDe(velas, S1.linea.tA), nn0 = velas.length, bajaL = S1.linea.m < 0;
      if (iA0 >= 0) {
        const lv0 = S1.linea.pA + S1.linea.m * ((nn0 - 1) - iA0);
        const lejos = Math.max((S1._atr || 0) * 5, Math.abs(velas[nn0 - 1].close) * 0.01);
        // vieja si el precio dejo la linea MUY atras en el sentido de la ruptura (alza: muy por
        // encima de la resistencia; baja: muy por debajo del soporte): se suelta para re-leer.
        if (bajaL ? velas[nn0 - 1].close > lv0 + lejos : velas[nn0 - 1].close < lv0 - lejos) congelada = false;
      }
    }
    if (congelada) { /* linea fija: el procedimiento corre sobre ella, el precio la rompe */ }
    else {
      /* Al RE-LEER tras consumir una señal (ya hubo un giro este dia: _usadoHasta>0), una resistencia
         bajista valida tiene que estar por DELANTE del precio (por encima): es la que el precio
         rompera subiendo. Si la recien detectada queda por DEBAJO del precio actual, es una linea
         vieja anclada sobre datos ya gastados que aun quedan en la ventana (p.ej. la bajada anterior):
         NO se congela, se sigue leyendo hasta que se forme una resistencia de verdad delante (cuando
         una bajada nueva madura, el detector ya la ancla sobre lo reciente). En la PRIMERA lectura del
         dia (_usadoHasta===0) NO se descarta: ahi un precio por encima de la linea puede ser un giro
         recien ocurrido que el usuario acaba de abrir, y el detonante lo caza. Una linea ya congelada
         se rompe con normalidad (gap incluido): en esa rotura manda "congelada" y este bloque no corre. */
      const nn = velas.length, lvN = linea.pA + linea.m * ((nn - 1) - iA), cN = velas[nn - 1].close, bajaN = linea.m < 0;
      const bandN = (S1._bandP > 0) ? S1._bandP : Math.max((S1._atr || 0) * 0.5, Math.abs(cN) * 0.0008);
      // tras consumir una señal, una linea valida debe estar POR DELANTE del precio en su sentido
      // (resistencia por encima para el alza; soporte por debajo para la baja). Si quedo del otro
      // lado, es vieja: se suelta y se sigue leyendo.
      if (linea.m !== 0 && (S1._usadoHasta || 0) > 0 && (bajaN ? cN > lvN + bandN : cN < lvN - bandN)) {
        S1.linea = null; S1.tfLinea = tf; S1.nuevo = null; S1.rotura = null; S1.confirm = null; S1.confirmAt = null; S1.entrada = null; S1._directo = false; S1.fase = 'leyendo';
      } else {
        S1.linea = linea; S1.tfLinea = tf; S1.dir = L.tipo; S1.nuevo = null; S1.rotura = null; S1.confirm = null; S1.confirmAt = null; S1.entrada = null; S1._directo = false;
        S1.fase = (linea.m !== 0) ? 'linea' : 'sinSetup';     // bajista = giro al alza; alcista = giro a la baja; ambas arman
        S1.card = { pos: null, min: false, anim: null, rect: null, btn: null }; traza();
      }
    }
  } else if (tf === '15m' && (S1.fase === 'confirmada' || S1.fase === 'valida' || S1.fase === 'noCorresponde')) {
    S1.linea = linea; S1.tfLinea = '15m';
    // 5. tendencia "totalmente" en la nueva direccion: zona del mismo tipo Y precio del lado correcto de su media 20
    const n = velas.length, m = ma20 && ma20[n - 1] && ma20[n - 1].value, c = velas[n - 1].close;
    const ladoOk = (m == null) ? true : (S1.nuevo === 'alcista' ? c > m : c < m);
    S1.fase = (L.tipo === S1.nuevo && ladoOk) ? 'valida' : 'noCorresponde';
    // la ENTRADA va en el MISMO horario en que se cumplio en la hora: la vela de 15m que contiene ese momento
    S1.entrada = null;
    if (S1.fase === 'valida' && S1.confirm) {
      /* La vela de 15m del momento exacto en que se cumplio la hora: si la vela de la hora
         sigue formandose, el instante en que se detecto; si ya cerro, la primera vela de 15m
         de esa hora que cierra por encima del nivel que la hora cruzo (si ninguna, la ultima). */
      const C = S1.confirm, h0 = C.evT != null ? C.evT : C.time, h1 = h0 + 3600, nv = C.evNivel != null ? C.evNivel : C.nivel;
      let k = -1;
      if (C.live && S1.confirmAt) { const tAt = Math.floor(S1.confirmAt / 1000); for (let i = 0; i < n; i++) { if (velas[i].time <= tAt) k = i; else break; } }
      else { for (let i = 0; i < n; i++) { if (velas[i].time < h0) continue; if (velas[i].time >= h1) break; k = i; if (nv != null && velas[i].close > nv) break; } }
      if (k < 0) { for (let i = 0; i < n; i++) { if (velas[i].time <= h0) k = i; else break; } }
      if (k < 0) k = n - 1;
      const e = velas[k]; S1.entrada = { time: e.time, high: e.high, low: e.low, price: e.close };
    }
    traza();
  } else {
    S1.linea = linea; S1.tfLinea = tf; traza();   // otra temporalidad: se proyecta la linea
    S1._fuera = s1FueraEval(velas, ma20, L.tipo, tf);   // y se vigila la ruptura de la media 20 aqui
  }
  if (dinamico || tf === '15m') S1._fuera = null;   // donde corre la dinamica no aplica el aviso "fuera"
}

/* Vigilancia LIGERA fuera de la dinamica (cualquier temporalidad que elija el usuario):
   proyecta la linea y avisa si el precio ROMPE la media 20 en la direccion de la linea, SIN
   mandar a 15m (no es la temporalidad del procedimiento). Devuelve {dir, roto, cruce, hace} o null. */
export function s1FueraEval(velas, ma20, tipo, tf) {
  if (!velas || !velas.length || !ma20) return null;
  const n = velas.length, alc = tipo === 'alcista';
  const m = (i) => (ma20[i] && ma20[i].value);
  const mN = m(n - 1); if (mN == null) return null;
  const c = velas[n - 1];
  const roto = alc ? c.close > mN : c.close < mN;            // el precio esta del lado de la tendencia
  // cruce mas reciente (vino del otro lado y cerro a este)
  let cruce = -1;
  for (let i = Math.max(1, n - 60); i < n; i++) { const mi = m(i), mp = m(i - 1); if (mi == null) continue; const aqui = alc ? velas[i].close > mi : velas[i].close < mi; const antes = mp != null && (alc ? (velas[i - 1].close <= mp || velas[i].open <= mi) : (velas[i - 1].close >= mp || velas[i].open >= mi)); if (aqui && antes) cruce = i; }
  return { dir: tipo, roto, cruce, hace: cruce >= 0 ? (n - 1) - cruce : null, tf };
}

/* COPIA de animarTrazo de Smart Pools: 1100 ms, suave al final como si la mano frenara. */
function animarTrazo() {
  if (S1._anim) cancelAnimationFrame(S1._anim);
  S1.trazo = 0; const ini = performance.now(), dura = 1100;
  const paso = (t) => { const p = Math.min(1, (t - ini) / dura); S1.trazo = 1 - Math.pow(1 - p, 3); if (p < 1) S1._anim = requestAnimationFrame(paso); else { S1.trazo = 1; S1._anim = null; } };
  S1._anim = requestAnimationFrame(paso);
}

/* Evalua RUPTURA (2) y CONFIRMACION (3) en 1h, con la zona congelada o ajustada.
   Se recorre en cada tic: la confirmacion es SIEMPRE la vela mas reciente que cumple
   (incluida la que se esta formando), para avisar antes de que cierre. */
export function s1Evaluar(velas, ma20, tf, anyTf) {
  const dinamico = anyTf || tf === '1h';
  if (!S1.linea || !dinamico || S1.tfLinea !== tf || !velas.length || !ma20) return S1.fase;
  // La estrategia 1 SOLO se arma con linea BAJISTA (giro al alza desde una bajada). Con linea
  // alcista no hay escenario: dormido, no hay ruptura ni confirmacion ni long.
  // Linea PLANA -> sin escenario. BAJISTA (m<0) -> giro al ALZA (CALL); ALCISTA (m>0) -> giro a la BAJA (PUT).
  if (S1.linea.m === 0) { if (S1.fase !== 'sinSetup') { S1.fase = 'sinSetup'; S1.rotura = null; S1.confirm = null; S1.confirmAt = null; S1.entrada = null; } return S1.fase; }
  const baja = S1.linea.m > 0;
  const n = velas.length, iA = idxDe(velas, S1.linea.tA); if (iA < 0) return S1.fase;
  /* ── RE-ARMAR: la estrategia NUNCA se queda enfrascada. Una confirmacion ya cumplida se limpia
     cuando (a) el precio cerro de vuelta por DEBAJO de la media con claridad (la jugada al alza se
     acabo) o (b) quedo vieja (>=12 velas): se borra la señal consumida (no se repite) y se SUELTA
     la linea gastada para volver a trazar una FRESCA y cazar una ruptura NUEVA mas tarde el mismo
     dia (p.ej. otra bajada que se forma despues y se rompe al alza). Sin soltarla, la linea
     congelada del giro anterior se quedaba fija para siempre y la estrategia no veia el siguiente
     escenario. Una linea MANUAL (la dibujo el usuario) NO se suelta: es un nivel suyo, se respeta;
     solo se limpia la señal consumida y el detonante por transicion ya evita repetir la vieja.
     Se comprueba al entrar y tambien tras detectar, para no mostrar una entrada vieja ni un instante. */
  const reArmar = () => {
    if (!((S1.fase === 'confirmada') || (S1.fase === 'valida' && S1._directo)) || !S1.confirm) return false;
    const mm = (i) => (ma20[i] && ma20[i].value);
    const margen = (S1._bandP > 0) ? S1._bandP : Math.max((S1._atr || 0) * 0.25, 1e-9);
    const ev = S1.confirm.ev != null ? S1.confirm.ev : S1.confirm.i;
    let maduro = false;
    for (let i = ev + 1; i < n; i++) { const mi = mm(i); if (mi != null && (baja ? velas[i].close > mi + margen : velas[i].close < mi - margen)) { maduro = true; break; } }
    if (!(maduro || ((n - 1) - ev) >= 12)) return false;
    S1._usadoHasta = Math.max(S1._usadoHasta || 0, ev);
    S1.rotura = null; S1.confirm = null; S1.confirmAt = null; S1.entrada = null; S1.nuevo = null; S1._directo = false;
    S1.card = { pos: null, min: false, anim: null, rect: null, btn: null };
    if (S1.linea && S1.linea.manual) { S1.fase = 'linea'; }                       // nivel manual: se queda fijo
    else { S1.linea = null; S1.tfLinea = null; S1.fase = 'leyendo'; }             // auto: se suelta, se traza de nuevo
    return true;
  };
  if (reArmar()) return S1.fase;
  let iUlt = iA; S1.linea.ptsT.forEach((t) => { const i = idxDe(velas, t); if (i > iUlt) iUlt = i; });
  /* El ULTIMO punto de la zona cuenta como llegada: si la zona va por debajo y el precio la
     toca ahi y la respeta, esa vela ya es el detonante (no hace falta que vuelva). */
  const desde = Math.max(iA + 1, iUlt, 1, (S1._usadoHasta || 0) + 1);
  /* Tolerancia = la banda que se ve dibujada (en precio). Antes de tener geometria, 0.35 ATR. */
  const tol = (S1._bandP > 0) ? S1._bandP : Math.max((S1._atr || 0) * 0.35, Math.abs(velas[n - 1].close) * 0.0008);
  if (!S1.rotura) {
    /* DETONANTE (estrategia 1 = giro al alza): la linea es una RESISTENCIA bajista y el precio
       venia por DEBAJO (asi es una bajada: los cierres quedan bajo la resistencia descendente).
       La ruptura es la TRANSICION de estar en/bajo la linea a CERRAR por encima (linea + banda).
       Mirar la transicion, y no solo "cierra por encima", cubre por igual los tres casos y evita
       el unico falso: (a) ruptura gradual (la diapositiva), (b) SALTO/hueco de apertura que cruza
       la linea de una vez (la vela anterior cerraba por debajo, la del gap cierra arriba: sigue
       siendo una transicion, no hace falta que "toque" la banda), (c) una linea ya ROTA y gastada
       sobre la que el precio se quedo por encima NO vuelve a dispararse (no hubo transicion: la
       vela anterior ya estaba arriba), asi la estrategia no se queda enfrascada repitiendo una
       ruptura vieja ya consumida. */
    const cruzado = (i) => { const lv = s1Valor(velas, i); if (lv == null) return null; return baja ? velas[i].close < lv - tol : velas[i].close > lv + tol; };
    let prev = (desde - 1 >= 0) ? (cruzado(desde - 1) || false) : false;   // relacion de la vela anterior (false si no hay)
    for (let i = desde; i < n; i++) {
      const cr = cruzado(i); if (cr == null) continue; const c = velas[i], lv = s1Valor(velas, i);
      if (cr && prev === false) { S1.nuevo = baja ? 'bajista' : 'alcista'; S1.rotura = { time: c.time, price: lv, i, at: performance.now() }; S1.fase = 'rotura'; break; }
      prev = cr;
    }
  }
  if (S1.rotura) {
    /* CONFIRMACION: vela verde que CRUZA la media de 20 y cierra por encima (venia de abajo).
       Se queda con la MAS RECIENTE, incluida la que se esta formando ahora mismo. El cruce
       puede darse un poco ANTES de la ruptura (la media va retrasada): se mira desde 14 velas
       antes del detonante. El momento en que "se cumple la hora" es el ULTIMO de los dos
       hechos (ruptura o cruce) y de ahi cuenta el tiempo perdido. */
    const m = (i) => (ma20[i] && ma20[i].value);
    let best = -1, nivel = null;
    for (let i = Math.max(S1.rotura.i - 14, 1, (S1._usadoHasta || 0) + 1); i < n; i++) {
      const c = velas[i], mi = m(i); if (mi == null) continue;
      // al alza: vela VERDE que cierra por ENCIMA de la media 20; a la baja: vela ROJA que cierra por DEBAJO.
      if (!(baja ? (c.close < c.open && c.close < mi) : (c.close > c.open && c.close > mi))) continue;
      /* Cruce real y RECIENTE: esta vela abre o pincha del lado contrario de la media, o alguna de
         las dos anteriores cerro del lado contrario (el cruce pudo darse una vela antes). */
      let cruza = baja ? (c.open >= mi || c.high >= mi) : (c.open <= mi || c.low <= mi);
      for (let j = i - 1; j >= Math.max(1, i - 2) && !cruza; j--) { const mj = m(j); if (mj != null && (baja ? velas[j].close >= mj : velas[j].close <= mj)) cruza = true; }
      if (!cruza) continue;
      best = i; nivel = mi;
    }
    if (best < 0) {
      if (S1.confirm) { S1.confirm = null; S1.confirmAt = null; S1.entrada = null; }
      S1.fase = 'rotura';
    } else {
      const c = velas[best], iR = S1.rotura.i, ahora = Date.now();
      const tC = best === n - 1 ? ahora : (c.time + 3600) * 1000, tR = iR === n - 1 ? ahora : (velas[iR].time + 3600) * 1000;
      const ultimoEsRotura = iR > best;                                   // el hecho mas reciente
      const live = ultimoEsRotura ? iR === n - 1 : best === n - 1;
      const evT = ultimoEsRotura ? velas[iR].time : c.time, evNivel = ultimoEsRotura ? S1.rotura.price : nivel;
      if (!S1.confirm || S1.confirm.time !== c.time || S1.confirm.evT !== evT) {
        S1.confirm = { time: c.time, i: best, high: c.high, low: c.low, live, nivel, evT, evNivel, ev: Math.max(best, iR), hace: (n - 1) - Math.max(best, iR), haceR: (n - 1) - iR };
        S1.confirmAt = Math.max(tC, tR);
        S1.card.pos = null; S1.card.min = false; S1.card.anim = null;
      } else { Object.assign(S1.confirm, { i: best, high: c.high, low: c.low, live, nivel, evNivel, ev: Math.max(best, iR), hace: (n - 1) - Math.max(best, iR), haceR: (n - 1) - iR }); if (live) S1.confirmAt = Math.min(S1.confirmAt, ahora); }
      if (anyTf) { S1.fase = 'valida'; S1._directo = true; S1.nuevo = baja ? 'bajista' : 'alcista'; const e = velas[best]; S1.entrada = { time: e.time, high: e.high, low: e.low, price: e.close }; }
      else { S1.fase = 'confirmada'; S1._directo = false; }
    }
  }
  reArmar();
  return S1.fase;
}

/* Segundos de tiempo perdido desde la confirmacion mientras se sigue en 1h (tope 1h). */
export function s1TiempoPerdido(tf) {
  if (S1.fase !== 'confirmada' || tf !== '1h' || !S1.confirmAt) return null;
  return Math.max(0, Math.min(3599, Math.floor((Date.now() - S1.confirmAt) / 1000)));
}

/* ── ZONA LIMPIA: donde poner un rotulo sin tapar el precio (mide velas y media 20 en ±130px). */
export function zonaLimpia(velas, chart, serie, ma20, H, x1, tx, w, h, prefer) {
  const ts = chart.timeScale(); let minY = H, maxY = 0;
  for (let i = 0; i < velas.length; i++) {
    let cx; try { cx = ts.logicalToCoordinate(i); } catch (_) { cx = null; } if (cx == null || cx < tx - 130 || cx > tx + 130) continue;
    let yh, yl; try { yh = serie.priceToCoordinate(velas[i].high); yl = serie.priceToCoordinate(velas[i].low); } catch (_) { continue; }
    if (yh != null && yh < minY) minY = yh; if (yl != null && yl > maxY) maxY = yl;
    const m = ma20 && ma20[i] && ma20[i].value; if (m != null) { let ym; try { ym = serie.priceToCoordinate(m); } catch (_) { ym = null; } if (ym != null) { if (ym < minY) minY = ym; if (ym > maxY) maxY = ym; } }
  }
  const EJE = 26, cabeArriba = minY - 12 >= h + 8, cabeAbajo = (H - EJE) - maxY - 12 >= h + 8;
  const usaArriba = prefer === 'arriba' ? (cabeArriba || !cabeAbajo) : (!cabeAbajo && cabeArriba);
  const y = usaArriba ? Math.max(6, minY - 22 - h) : Math.min(H - EJE - h - 4, maxY + 22);
  const x = Math.max(6, Math.min(x1 - w - 6, tx - w / 2 + 44));
  return { x, y, arriba: usaArriba };
}

/* ── LADO LIMPIO: coloca un rotulo A UN LADO del punto (derecha si cabe, si no izquierda),
   a la altura del punto si ese hueco esta libre de velas y media 20; si no, justo encima o
   debajo de lo ocupado en esa franja. Devuelve {x, y, lado:'der'|'izq'}. */
export function ladoLimpio(velas, chart, serie, ma20, H, x1, tx, ty, w, h) {
  const ts = chart.timeScale(), EJE = 26, GAP = 58;
  const ocupado = (x0, xw) => { let minY = H, maxY = 0; for (let i = 0; i < velas.length; i++) { let cx; try { cx = ts.logicalToCoordinate(i); } catch (_) { cx = null; } if (cx == null || cx < x0 - 6 || cx > x0 + xw + 6) continue; let yh, yl; try { yh = serie.priceToCoordinate(velas[i].high); yl = serie.priceToCoordinate(velas[i].low); } catch (_) { continue; } if (yh != null && yh < minY) minY = yh; if (yl != null && yl > maxY) maxY = yl; const m = ma20 && ma20[i] && ma20[i].value; if (m != null) { let ym; try { ym = serie.priceToCoordinate(m); } catch (_) { ym = null; } if (ym != null) { if (ym < minY) minY = ym; if (ym > maxY) maxY = ym; } } } return { minY, maxY }; };
  const cands = [];
  if (tx + GAP + w <= x1 - 6) cands.push({ x: tx + GAP, lado: 'der' });
  if (tx - GAP - w >= 6) cands.push({ x: tx - GAP - w, lado: 'izq' });
  if (!cands.length) cands.push({ x: Math.max(6, Math.min(x1 - w - 6, tx - w / 2)), lado: 'der' });
  for (const c of cands) {
    const o = ocupado(c.x, w), y0 = Math.max(6, Math.min(H - EJE - h - 4, ty - h / 2));
    if (o.maxY < o.minY || y0 + h < o.minY - 8 || y0 > o.maxY + 8) return { x: c.x, y: y0, lado: c.lado };   // libre a la altura del punto
    const arriba = o.minY - 14 - h, abajo = o.maxY + 14;
    if (arriba >= 6 && (ty - (arriba + h) <= (abajo - ty) || abajo + h > H - EJE - 4)) return { x: c.x, y: arriba, lado: c.lado };
    if (abajo + h <= H - EJE - 4) return { x: c.x, y: abajo, lado: c.lado };
    if (arriba >= 6) return { x: c.x, y: arriba, lado: c.lado };
  }
  const z = zonaLimpia(velas, chart, serie, ma20, H, x1, tx, w, h, 'arriba'); return { x: z.x, y: z.y, lado: 'der' };
}

/* Geometria de la zona en pixeles (se guarda para la edicion). */
function geometria(velas, chart, serie, x1) {
  const L = S1.linea; if (!L) return null;
  const ts = chart.timeScale();
  const XI = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const iA = idxDe(velas, L.tA); if (iA < 0) return null;
  const iB = velas.length - 1;
  const xA = XI(iA), xB = XI(iB), yA = Y(L.pA), yB = Y(L.pA + L.m * (iB - iA));
  if (xA == null || xB == null || yA == null || yB == null || xB === xA) return null;
  const k = (yB - yA) / (xB - xA);
  const xE = x1, yE = yA + k * (xE - xA);              // SALIDA: borde derecho (hacia el infinito)
  if (L.band == null) { let b = 9; try { const h = Math.abs(Y(velas[iB].high) - Y(velas[iB].low)); if (isFinite(h)) b = Math.max(6, Math.min(16, h * 0.6)); } catch (_) {} L.band = b; }
  const hxA = Math.max(10, xA), hyA = yA + k * (hxA - xA);
  try { const p0 = serie.coordinateToPrice(yA), p1 = serie.coordinateToPrice(yA + L.band); if (p0 != null && p1 != null && isFinite(p0 - p1)) S1._bandP = Math.abs(p0 - p1); } catch (_) {}
  return { xA, yA, xE, yE, k, band: L.band, iA, hxA, hyA };
}

/* ── EDICION e interaccion ───────────────────────────────────────────────────────── */
const distSeg = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1; let t = ((px - ax) * dx + (py - ay) * dy) / L2; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); };
const dentro = (x, y, r) => !!r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
/* Que hay bajo el cursor: 'cardBtn' (el menos), 'card' (recuadro), 'cap' (capsula), 'A', 'E', 'borde', 'banda' o null. */
export function s1Hover(x, y) {
  const C = S1.card;
  if (!C.min && !C.anim && C.btn && Math.hypot(x - C.btn.x, y - C.btn.y) < 9) return 'cardBtn';
  if (!C.min && !C.anim && dentro(x, y, C.rect)) return 'card';
  if (C.min && !C.anim && dentro(x, y, S1._cap)) return 'cap';
  const g = S1._geo; if (!g || S1.trazo < 1) return null;
  if (Math.hypot(x - g.hxA, y - g.hyA) < 11) return 'A';
  if (Math.hypot(x - g.xE, y - g.yE) < 11) return 'E';
  if (x < g.hxA - 6 || x > g.xE + 6) return null;
  const d = distSeg(x, y, g.xA, g.yA, g.xE, g.yE);
  if (Math.abs(d - g.band) <= 5) return 'borde';
  if (d < g.band) return 'banda';
  return null;
}
export function s1DragStart(x, y, chart, serie, velas) {
  const h = s1Hover(x, y); if (!h) return false;
  const C = S1.card;
  if (h === 'cardBtn') { C.anim = { tipo: 'min', t0: performance.now(), dur: 260, from: { ...C.rect } }; return true; }   // minimizar: se encoge dentro de la capsula
  if (h === 'cap') { C.min = false; C.anim = { tipo: 'max', t0: performance.now(), dur: 260 }; return true; }            // la capsula lo vuelve a sacar
  if (h === 'card') { S1.drag = { tipo: 'card', dx: x - C.rect.x, dy: y - C.rect.y }; return true; }                   // arrastrar a donde se quiera
  const L = S1.linea, g = S1._geo;
  if (h === 'A' && g.xA < 10 && velas && chart) {
    let iA2 = null; try { const l = chart.timeScale().coordinateToLogical(g.hxA); iA2 = l == null ? null : Math.round(l); } catch (_) {}
    const iA = idxDe(velas, L.tA);
    if (iA2 != null && iA >= 0 && iA2 > iA && iA2 < velas.length - 2) { L.pA = L.pA + L.m * (iA2 - iA); L.tA = velas[iA2].time; }
  }
  S1.drag = { tipo: h, x0: x, y0: y, pA0: L.pA, m0: L.m, tA0: L.tA, band0: L.band, geo0: { ...g } };
  return true;
}
export function s1DragMove(x, y, chart, serie, velas) {
  const d = S1.drag, L = S1.linea; if (!d) return;
  if (d.tipo === 'card') { S1.card.pos = { x: x - d.dx, y: y - d.dy }; return; }
  if (!L) return;
  const ts = chart.timeScale();
  const P = (yy) => { try { return serie.coordinateToPrice(yy); } catch (_) { return null; } };
  const I = (xx) => { try { const l = ts.coordinateToLogical(xx); return l == null ? null : Math.round(l); } catch (_) { return null; } };
  const g0 = d.geo0, n = velas.length;
  if (d.tipo === 'banda') { const p1 = P(y), p0 = P(d.y0); if (p1 != null && p0 != null) L.pA = d.pA0 + (p1 - p0); }
  else if (d.tipo === 'borde') { const dc = distSeg(x, y, g0.xA, g0.yA, g0.xE, g0.yE); L.band = Math.max(4, Math.min(40, dc)); }
  else if (d.tipo === 'E') { const iE = I(g0.xE), pE = P(y), iA = idxDe(velas, L.tA); if (iE != null && pE != null && iA >= 0 && iE > iA) L.m = (pE - L.pA) / (iE - iA); }
  else if (d.tipo === 'A') {
    let iA = I(x); const pA = P(y), iE = I(g0.xE); if (iA == null || pA == null || iE == null) return;
    iA = Math.max(0, Math.min(n - 2, iA)); if (iE <= iA + 2) return;
    const pE = d.pA0 + d.m0 * (iE - idxDe(velas, d.tA0));
    L.tA = velas[iA].time; L.pA = pA; L.m = (pE - pA) / (iE - iA);
  }
  L.manual = true;
}
export function s1DragEnd(velas) {
  if (!S1.drag) return false;
  const era = S1.drag.tipo; S1.drag = null; const L = S1.linea;
  if (era === 'card' || !L) return true;
  const pts = puntosTocados(velas, L); if (pts.length) L.ptsT = pts;
  /* La zona cambio de sitio: el procedimiento se vuelve a leer sobre la zona nueva. */
  if (S1.tfLinea === '1h') { S1.rotura = null; S1.confirm = null; S1.confirmAt = null; S1.entrada = null; S1.nuevo = null; S1.fase = 'linea'; S1.card = { pos: null, min: false, anim: null, rect: null, btn: null }; }
  return true;
}

/* ── LUZ FLUIDA a lo largo de un tramo: un gradiente continuo (sin placas) con una cabeza
   que viaja y una cola suave, a velocidad constante en pixeles. `inv` la hace ir de
   derecha a izquierda. COPIA del espiritu de la cometa del VWAP Pro, sobre una recta. */
function luzTramo(g, x0, y0, x1, y1, rgb, width, glow, inv, fase, alphaBase) {
  const len = Math.hypot(x1 - x0, y1 - y0); if (len < 2) return;
  const per = Math.max(1200, len / 110 * 1000);                     // ~110 px/s
  let h = (((performance.now() + fase) % per) / per);               // 0..1 a lo largo del tramo
  h = h * 1.5 - 0.25; if (inv) h = 1 - h;                            // entra antes del inicio y sale despues del final
  const tail = Math.min(0.9, 160 / len), lead = tail * 0.22;
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  const st = (p, a) => gr.addColorStop(Math.max(0, Math.min(1, p)), `rgba(${rgb},${a.toFixed(3)})`);
  const a0 = alphaBase, ini = inv ? h + tail : h - tail, fin = inv ? h - lead : h + lead;
  if (!inv) { st(0, a0); st(ini, a0); st(h, 0.95); st(fin, a0); st(1, a0); }
  else { st(0, a0); st(fin, a0); st(h, 0.95); st(ini, a0); st(1, a0); }
  g.save(); g.lineCap = 'round'; g.shadowColor = `rgba(${rgb},.8)`; g.shadowBlur = glow; g.strokeStyle = gr; g.lineWidth = width; g.setLineDash([]);
  g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.restore();
}

/* ── Dibujo sobre el canvas fx ─────────────────────────────────────────────────────── */
export function s1Dibujar(g, W, H, velas, chart, serie, x1, ma20) {
  const L = S1.linea; if (!L || !velas.length || !chart || !serie) { S1._geo = null; return; }
  const ts = chart.timeScale();
  const X = (t) => { try { const c = ts.timeToCoordinate(t); return c == null ? null : c; } catch (_) { return null; } };
  const XI = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  const geo = geometria(velas, chart, serie, x1); S1._geo = geo; if (!geo) return;
  const { xA, yA, xE, yE, k, band, iA } = geo;
  // COLOR POR PENDIENTE (en vivo, tambien al arrastrar): extremo izquierdo mas bajo que el
  // derecho (la linea sube) -> verde (alcista); izquierdo mas alto -> rojo (bajista).
  const alc = L.m >= 0;
  const _es = S1.estilo || {}, oc = !!_es.oculto, gro = _es.grosor || 1, inten = _es.inten || 1;
  const rgb = _es.rgb || (alc ? '43,245,158' : '255,77,110');
  const T = performance.now() / 1000, pulse = 0.5 + 0.5 * Math.sin(T * 2.2);
  const xT = xA + (xE - xA) * S1.trazo, yT = yA + (yE - yA) * S1.trazo;
  const hv = S1.drag ? S1.drag.tipo : S1.hover;
  // punto de RUPTURA sobre la linea (donde el precio la parte en dos)
  let xR = null, yR = null;
  if (S1.rotura && S1.tfLinea === '1h') { const x = X(S1.rotura.time); if (x != null && x > xA && x < xE) { xR = x; yR = yA + k * (x - xA); } }
  const CUT = 4;   // corte visible en la ruptura
  g.save();
  if (!oc) {
  // banda (zona), partida en dos si hay ruptura
  const banda = (x0, y0, x1b, y1b) => { g.beginPath(); g.moveTo(x0, y0 - band); g.lineTo(x1b, y1b - band); g.lineTo(x1b, y1b + band); g.lineTo(x0, y0 + band); g.closePath(); g.fill(); };
  g.fillStyle = `rgba(${rgb},${Math.min(0.32, ((hv === 'banda' ? 0.1 : 0.055) + 0.02 * pulse) * inten).toFixed(3)})`;
  if (xR == null || xT <= xR) banda(xA, yA, xT, yT);
  else { banda(xA, yA, xR - CUT, yR - k * CUT); banda(xR + CUT, yR + k * CUT, xT, yT); }
  // bordes solidos sutiles y central punteada (estatica: la luz es la que fluye)
  const tramos = (xR == null || xT <= xR) ? [[xA, yA, xT, yT, false]] : [[xA, yA, xR - CUT, yR - k * CUT, false], [xR + CUT, yR + k * CUT, xT, yT, true]];
  for (const [x0, y0, x1b, y1b] of tramos) {
    g.strokeStyle = `rgba(${rgb},${hv === 'borde' ? 0.7 : 0.3})`; g.lineWidth = (hv === 'borde' ? 1.5 : 1) * gro; g.setLineDash([]);
    g.beginPath(); g.moveTo(x0, y0 - band); g.lineTo(x1b, y1b - band); g.moveTo(x0, y0 + band); g.lineTo(x1b, y1b + band); g.stroke();
    g.setLineDash([7, 6]); g.strokeStyle = `rgba(${rgb},0.55)`; g.lineWidth = 1.4 * gro; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1b, y1b); g.stroke(); g.setLineDash([]);
  }
  // LUZ FLUIDA que recorre las 3 lineas; tras la ruptura, el tramo posterior va al reves
  if (S1.trazo >= 1) for (const [x0, y0, x1b, y1b, inv] of tramos) {
    luzTramo(g, x0, y0, x1b, y1b, rgb, 2.2, 10, inv, 0, 0.0);
    luzTramo(g, x0, y0 - band, x1b, y1b - band, rgb, 1.2, 5, inv, 700, 0.0);
    luzTramo(g, x0, y0 + band, x1b, y1b + band, rgb, 1.2, 5, inv, 1400, 0.0);
  }
  if (S1.trazo < 1) { g.fillStyle = `rgb(${rgb})`; g.beginPath(); g.arc(xT, yT, 3.5, 0, 6.2832); g.fill(); }
  else {
    /* PUNTOS DE TOQUE afilados: marcador de precision en vez de un circulo blando. Coordenada
       redondeada (borde nitido), halo oscuro fino que lo separa del fondo, nucleo de color y un
       punto central claro que clava el toque exacto. Se lee limpio y preciso sobre las velas. */
    L.ptsT.forEach((t) => { const i = idxDe(velas, t); if (i < 0) return; const x = XI(i), y = Y(L.pA + L.m * (i - iA)); if (x == null || y == null) return;
      const rx = Math.round(x), ry = Math.round(y);
      g.beginPath(); g.arc(rx, ry, 3.4, 0, 6.2832); g.fillStyle = 'rgba(8,11,16,.92)'; g.fill();
      g.beginPath(); g.arc(rx, ry, 2.3, 0, 6.2832); g.fillStyle = `rgb(${rgb})`; g.fill();
      g.beginPath(); g.arc(rx, ry, 0.9, 0, 6.2832); g.fillStyle = 'rgba(255,255,255,.94)'; g.fill(); });
    const manija = (x, y, on) => { g.save(); g.shadowColor = `rgba(${rgb},.9)`; g.shadowBlur = on ? 14 : 6; g.fillStyle = on ? `rgb(${rgb})` : 'rgba(11,15,22,.95)'; g.strokeStyle = `rgb(${rgb})`; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, on ? 6.5 : 5, 0, 6.2832); g.fill(); g.stroke(); g.restore(); };
    manija(geo.hxA, geo.hyA, hv === 'A'); manija(Math.min(xE, x1 - 4), yE, hv === 'E');
  }
  }
  // ── VELA DE CONFIRMACION: capsula adaptativa (color de la vela) + recuadro en zona limpia
  //    (arrastrable, minimizable, SIEMPRE unido por la punteada)
  S1._cap = null; S1.card.rect = null; S1.card.btn = null;
  if (S1.confirm && S1.tfLinea === '1h') {
    const x = X(S1.confirm.time), yH = Y(S1.confirm.high), yL = Y(S1.confirm.low);
    if (x != null && yH != null && yL != null) {
      const alz = S1.nuevo === 'alcista', cb = alz ? '43,245,158' : '255,91,110';
      let bs = 7; try { bs = ts.options().barSpacing || 7; } catch (_) {}
      const cw = Math.max(12, bs * 1.1), pad = 7, cx0 = x - cw / 2 - pad, cy0 = yH - pad, cwt = cw + pad * 2, ch = (yL - yH) + pad * 2, r = cwt / 2;
      S1._cap = { x: cx0, y: cy0, w: cwt, h: ch };
      const capOn = hv === 'cap';
      g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 10; g.shadowOffsetY = 4; g.fillStyle = `rgba(${cb},${capOn ? .2 : .13})`; redondeado(g, cx0, cy0, cwt, ch, r); g.fill(); g.restore();
      g.save(); g.shadowColor = `rgba(${cb},${capOn ? .5 : .35})`; g.shadowBlur = capOn ? 10 : 7; g.strokeStyle = `rgba(${cb},.95)`; g.lineWidth = 1.6; redondeado(g, cx0, cy0, cwt, ch, r); g.stroke(); g.restore();
      g.fillStyle = `rgba(${cb},${capOn ? .22 : .13})`; redondeado(g, cx0, cy0, cwt, ch, r); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.8; redondeado(g, cx0 + 2, cy0 + 2, cwt - 4, ch - 4, Math.max(2, r - 2)); g.stroke();
      // recuadro
      const eyebrow = 'CONFIRMATION', t1 = alz ? 'Bullish confirmation candle' : 'Bearish confirmation candle', t2 = S1.confirm.live ? 'Forming right now, conditions showing' : ((S1.confirm.hace || 0) <= 1 ? 'Every hourly condition is met' : `Fired ${S1.confirm.hace} candles ago, still holds`), t3 = 'Go to 15m now to validate';
      g.font = 'bold 10.5px "IBM Plex Mono",monospace'; const w1 = g.measureText(t1).width;
      g.font = '9.5px "IBM Plex Mono",monospace'; const w2 = Math.max(g.measureText(t2).width, g.measureText(t3).width);
      const w = Math.max(w1, w2) + 44, h = 58;
      let bx, by;
      if (S1.card.pos) { bx = Math.max(2, Math.min(x1 - w - 2, S1.card.pos.x)); by = Math.max(2, Math.min(H - h - 2, S1.card.pos.y)); }
      else { const z = ladoLimpio(velas, chart, serie, ma20, H, x1, x, (yH + yL) / 2, w, h); bx = z.x; by = z.y; }   // A UN LADO, no recto hacia arriba
      // animacion de minimizar (se encoge hacia la capsula) / restaurar (crece desde la capsula)
      let sc = 1, cxC = cx0 + cwt / 2, cyC = cy0 + ch / 2, ox = bx, oy = by, visible = !S1.card.min;
      const an = S1.card.anim;
      if (an) {
        const p = Math.min(1, (performance.now() - an.t0) / an.dur), e = an.tipo === 'min' ? Math.pow(p, 1.6) : 1 - Math.pow(1 - p, 2.2);
        const s = an.tipo === 'min' ? 1 - e : e; sc = Math.max(0.02, s);
        ox = bx + (cxC - bx) * (1 - s); oy = by + (cyC - by) * (1 - s); visible = true;
        if (p >= 1) { if (an.tipo === 'min') S1.card.min = true; S1.card.anim = null; visible = an.tipo !== 'min'; if (!visible) { S1.card.rect = null; S1.card.btn = null; } }
      }
      if (visible) {
        // conector punteado: del extremo de la capsula al borde mas cercano del recuadro (NUNCA se suelta)
        const rect = { x: ox, y: oy, w: w * sc, h: h * sc };
        const der = rect.x >= cx0 + cwt, izq = rect.x + rect.w <= cx0, arriba = !der && !izq && rect.y + rect.h <= cy0, abajo = !der && !izq && rect.y >= cy0 + ch;
        const ax = der ? cx0 + cwt : (izq ? cx0 : x), ay = (der || izq) ? cy0 + ch / 2 : (arriba ? cy0 : (abajo ? cy0 + ch : cy0 + ch / 2));
        const ex = der ? rect.x : (izq ? rect.x + rect.w : Math.max(rect.x, Math.min(rect.x + rect.w, ax)));
        const ey = (der || izq) ? Math.max(rect.y, Math.min(rect.y + rect.h, ay)) : (arriba ? rect.y + rect.h : (abajo ? rect.y : rect.y + rect.h / 2));
        g.strokeStyle = `rgba(${cb},.75)`; g.setLineDash([3, 4]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(ax, ay); g.lineTo(ex, ey); g.stroke(); g.setLineDash([]);
        g.fillStyle = `rgb(${cb})`; g.beginPath(); g.arc(ax, ay, 2.5, 0, 6.2832); g.fill();
        g.save(); g.translate(ox, oy); g.scale(sc, sc); g.globalAlpha = Math.min(1, 0.25 + sc);
        g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; redondeado(g, 0, 0, w, h, 8); g.fillStyle = 'rgba(9,15,22,.94)'; g.fill(); g.restore();
        redondeado(g, 0, 0, w, h, 8); g.strokeStyle = `rgba(${cb},${hv === 'card' ? .95 : .6})`; g.lineWidth = 1; g.stroke();
        g.fillStyle = `rgba(${cb},.95)`; redondeado(g, 5, 7, 3, h - 14, 2); g.fill();
        g.textAlign = 'left'; g.fillStyle = 'rgba(175,190,205,.92)'; g.font = '800 7.5px "Saira Condensed","IBM Plex Mono",monospace'; g.fillText(eyebrow, 15, 13);
        g.fillStyle = `rgb(${cb})`; g.font = 'bold 10.5px "IBM Plex Mono",monospace'; g.fillText(t1, 15, 27);
        g.fillStyle = '#c7cdd6'; g.font = '9.5px "IBM Plex Mono",monospace'; g.fillText(t2, 15, 40); g.fillText(t3, 15, 52);
        // boton "menos" arriba a la derecha
        const bxn = w - 12, byn = 12, on = hv === 'cardBtn';
        g.beginPath(); g.arc(bxn, byn, 6.5, 0, 6.2832); g.fillStyle = on ? `rgba(${cb},.35)` : 'rgba(255,255,255,.06)'; g.fill(); g.strokeStyle = `rgba(${cb},${on ? 1 : .6})`; g.lineWidth = 1; g.stroke();
        g.strokeStyle = on ? '#fff' : `rgb(${cb})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(bxn - 3.5, byn); g.lineTo(bxn + 3.5, byn); g.stroke();
        g.restore();
        if (!an) { S1.card.rect = { x: ox, y: oy, w, h }; S1.card.btn = { x: ox + w - 12, y: oy + 12 }; }
      }
    }
  }
  // ── ENTRADA (15m validado): la vela del MISMO horario en que se cumplio la hora, encapsulada
  S1._capEntrada = null;
  if (S1.entrada && S1.fase === 'valida') {
    const x = X(S1.entrada.time), yH = Y(S1.entrada.high), yL = Y(S1.entrada.low);
    if (x != null && yH != null && yL != null) {
      const cb = S1.nuevo === 'alcista' ? '46,232,106' : '255,91,110';
      let bs = 7; try { bs = ts.options().barSpacing || 7; } catch (_) {}
      const cw = Math.max(12, bs * 1.1), pad = 7, cx0 = x - cw / 2 - pad, cy0 = yH - pad, cwt = cw + pad * 2, ch = (yL - yH) + pad * 2, r = cwt / 2;
      S1._capEntrada = { x: cx0, y: cy0, w: cwt, h: ch, cx: x, cy: (yH + yL) / 2 };
      // menos neon, mas sombra 3D: una sombra oscura desplazada (relieve) + un brillo suave
      g.save(); g.shadowColor = 'rgba(0,0,0,.65)'; g.shadowBlur = 12; g.shadowOffsetY = 5; g.fillStyle = `rgba(${cb},.18)`; redondeado(g, cx0, cy0, cwt, ch, r); g.fill(); g.restore();
      g.save(); g.shadowColor = `rgba(${cb},.4)`; g.shadowBlur = 8; g.strokeStyle = `rgba(${cb},.95)`; g.lineWidth = 1.8; redondeado(g, cx0, cy0, cwt, ch, r); g.stroke(); g.restore();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 0.8; redondeado(g, cx0 + 2, cy0 + 2, cwt - 4, ch - 4, Math.max(2, r - 2)); g.stroke();
    }
  }
  g.restore();
}
function redondeado(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }

/* ── El analista: coherente con lo que se ve. Dice que hacer, cuantas condiciones faltan
   (sin nombrarlas) y en que punto del procedimiento va. */
export function s1Mensaje(sym) {
  // ACCIONES = opciones: CALL al alza (long), PUT a la baja (short). Se explica en lenguaje llano
  // para quien no es experto. `baja` dirige el texto en espejo segun el sentido detectado.
  const baja = S1.nuevo === 'bajista', lado = baja ? 'put' : 'call', pos = baja ? 'SHORT' : 'LONG', opt = baja ? 'PUT' : 'CALL';
  const dirEn = baja ? 'down' : 'up', dirEs = baja ? 'a la baja' : 'al alza';
  const glEn = baja ? 'a PUT (it profits if the stock falls)' : 'a CALL (it profits if the stock rises)';
  const glEs = baja ? 'un PUT (gana si la acción baja)' : 'un CALL (gana si la acción sube)';
  // Recencia (sin revelar nada): cuantas velas de 1h hace que se completo. "en vivo" / "ahora" / "hace N velas".
  const hc = S1.confirm ? (S1.confirm.hace || 0) : 0, viva = S1.confirm && S1.confirm.live;
  const recEn = viva ? 'on the candle forming right now' : (hc <= 1 ? 'just now' : `${hc} candles ago`);
  const recEs = viva ? 'en la vela que se forma ahora mismo' : (hc <= 1 ? 'ahora mismo' : `hace ${hc} velas`);
  // Temporalidad de la DINAMICA (1h por defecto; en "cualquier temporalidad" la que mira el usuario).
  // Se nombra SIEMPRE como temporalidad ("the 1h timeframe" / "la temporalidad de 1h"), nunca "en la
  // hora" sola, que se leia como "espera una hora".
  const tfD = (S1.tfLinea || '1h').toUpperCase();
  const M = {
    leyendo:       { escena: 'vigilar', prox: .12, t: ['No valid entry now', 'Sin entrada válida ahora'], x: [`No entry worth taking on ${sym} (${tfD}) right now. The moment a setup forms I will give you the exact level and the side, CALL or PUT.`, `Ahora mismo no hay entrada que valga la pena en ${sym} (${tfD}). En cuanto se arme un escenario te doy el nivel exacto y el lado, CALL o PUT.`], d: ['Stay out for now.', 'Mantente fuera por ahora.'] },
    sinSetup:      { escena: 'vigilar', prox: .08, t: ['No trend to trade yet', 'Sin tendencia que operar aún'], x: [`${sym} has no clear trend here, so there is nothing to trade. This play catches the REVERSAL of a trend, up or down, so I will wait for one to set up and tell you the side.`, `${sym} no tiene una tendencia clara aquí, así que no hay nada que operar. Esta jugada caza el GIRO de una tendencia, al alza o a la baja, así que espero a que se forme una y te digo el lado.`], d: ['Wait for a trend to form.', 'Espera a que se forme una tendencia.'] },
    linea:         { escena: 'vigilar', prox: .25, t: [`${tfD} · ${dirEn} turn forming`, `${tfD} · giro ${dirEs} formándose`], x: [`A turn ${dirEn} is setting up on ${sym} (${tfD}), pointing to a ${opt}. Not an entry yet — a couple of conditions still have to land. I will tell you as each one does. ~25%.`, `Se está formando un giro ${dirEs} en ${sym} (${tfD}), apuntando a un ${opt}. Aún no es entrada: faltan un par de condiciones. Te aviso según caiga cada una. ~25%.`], d: ['Wait. Nothing to do yet.', 'Espera. Nada que hacer aún.'] },
    rotura:        { escena: 'cerca', prox: .5, t: [`${tfD} · 1 condition to go`, `${tfD} · falta 1 condición`], x: [`First trigger on ${sym} (${tfD}): the turn ${dirEn} is underway. One condition left; it is not an entry yet. Get ready for a ${opt}. ~50%.`, `Primer detonante en ${sym} (${tfD}): el giro ${dirEs} está en marcha. Falta una condición; aún no es entrada. Prepárate para un ${opt}. ~50%.`], d: ['Stay sharp. Do not act yet.', 'Atento. No actúes todavía.'] },
    confirmada:    { escena: 'listo', prox: .8,
      t: [viva ? `${tfD} set · forming right now` : (hc <= 1 ? `${tfD} set · last step on 15m` : `${tfD} set · ${hc} candles ago`),
          viva ? `${tfD} listo · se forma ahora` : (hc <= 1 ? `${tfD} listo · último paso en 15m` : `${tfD} listo · hace ${hc} velas`)],
      x: [`Everything on the ${tfD} timeframe is set on ${sym} (${recEn}) for a ${opt}, exactly as you see it. One step left: switch to 15m and validate it there. If it holds, that is your ${opt} (${pos}).`,
          `Todo en ${tfD} está listo en ${sym} (${recEs}) para un ${opt}, tal como lo ves. Falta un paso: cambia a 15m y valídalo allí. Si aguanta, es tu ${opt} (${pos}).`],
      d: ['Switch to 15m now.', 'Cambia a 15m ahora.'] },
    noCorresponde: { escena: 'vigilar', prox: .55, t: ['15m does not agree yet', '15m no corresponde aún'], x: [`The hour is done on ${sym}, but 15m does not agree with the ${dirEn} move yet. Do not force it; wait for 15m to confirm.`, `La hora está hecha en ${sym}, pero 15m aún no acompaña el movimiento ${dirEs}. No lo fuerces; espera a que 15m confirme.`], d: ['Wait for 15m to agree.', 'Espera a que 15m coincida.'] },
    valida:        { escena: 'entra', prox: 1, t: [`Validated · ${opt} ${pos}`, `Validado · ${opt} ${pos}`], x: [`This is it on ${sym}: every condition is met for a ${opt} (${pos}). Take the ${opt} now — that is ${glEn}.`, `Es el momento en ${sym}: todas las condiciones se cumplen para un ${opt} (${pos}). Toma el ${opt} ahora: es ${glEs}.`], d: [`Take the ${opt} now.`, `Toma el ${opt} ahora.`] }
  };
  // fuera de la hora sin confirmacion: el procedimiento vive en 1h, se le dice sin revelar nada mas.
  // Si el usuario eligio OTRA temporalidad, ademas se avisa de la ruptura de la media 20 AHI,
  // sin mandar a 15m (el sistema entiende que no es la temporalidad de la dinamica).
  const fuera = !!S1._fuera;   // solo cuando corre la vigilancia fuera de la dinamica (sin anyTf)
  const F = S1._fuera, tfTxt = (S1.tfLinea || '').toUpperCase();
  let m;
  if (fuera && F && (F.roto || F.cruce >= 0)) {
    const alcF = F.dir === 'alcista', sideEn = alcF ? 'above' : 'below', sideEs = alcF ? 'por encima de' : 'por debajo de';
    const rec = (F.cruce >= 0 && F.hace != null) ? (F.hace <= 1 ? 'just broke it' : `broke it ${F.hace} candles ago`) : 'and holding';
    const recE = (F.cruce >= 0 && F.hace != null) ? (F.hace <= 1 ? 'la acaba de romper' : `la rompió hace ${F.hace} velas`) : 'y se sostiene';
    m = { escena: 'cerca', prox: .55,
      t: [`20 MA broken on ${tfTxt}`, `Media 20 rota en ${tfTxt}`],
      x: [`On ${sym} the price is ${sideEn} the 20 MA here on ${tfTxt} (${rec}), in line with the trend line. This is not the strategy timeframe (the full setup runs on 1h, go there to follow it), but the move lines up. Keep an eye on it.`,
          `En ${sym} el precio está ${sideEs} la media 20 aquí en ${tfTxt} (${recE}), en línea con la línea de tendencia. Esta no es la temporalidad de la estrategia (el procedimiento corre en 1h, ve allí para seguirlo), pero el movimiento coincide. Mantente atento.`],
      d: ['Watch. Not the strategy timeframe.', 'Vigila. No es la temporalidad de la estrategia.'] };
  } else if (fuera) {
    m = { escena: 'vigilar', prox: .2, t: [`On ${tfTxt} · 20 MA not broken yet`, `En ${tfTxt} · media 20 sin romper`], x: [`On ${sym} the price has not broken the 20 MA in the trend direction here on ${tfTxt}. The full procedure runs on the 1h chart; go there to follow it.`, `En ${sym} el precio aún no rompe la media 20 en la dirección de la tendencia aquí en ${tfTxt}. El procedimiento completo corre en la gráfica de 1h; ve allí para seguirlo.`], d: ['Watch, or go back to 1h.', 'Vigila, o vuelve a 1h.'] };
  } else {
    m = (M[S1.fase] || M.leyendo);
  }
  return { escena: m.escena, prox: m.prox, lado, nivel: null, entrada: (S1.fase === 'valida' && S1.entrada) ? S1.entrada : null, titulo: { en: m.t[0], es: m.t[1] }, txt: { en: m.x[0], es: m.x[1] }, hacer: { en: m.d[0], es: m.d[1] } };
}
