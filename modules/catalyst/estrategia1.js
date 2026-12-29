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
import { swings, tendencia, calcularATR } from '../../assets/js/niveles/motor.js?v=2';
import { detectarTendencia, lineaEnDir, setupBajista, setupAlcista, bordear, tendenciaDominante, lineaRegresion, lineaPorPivotes, relevante } from './deteccion.js?v=11';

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
  Object.assign(S1, { fase: 'leyendo', dir: null, nuevo: null, linea: null, trazo: 0, tfLinea: null, rotura: null, confirm: null, confirmAt: null, _usadoHasta: 0, entrada: null, _piv: null, _geo: null, hover: null, drag: null, card: { pos: null, min: false, anim: null, rect: null, btn: null }, _cap: null, _capEntrada: null, _bandP: 0, _fuera: null, _directo: false, _hintT0: null, _hintDone: false, _hintLang: false, _hintBtn: null });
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


/* La DETECCION de la linea (lineaDireccion, lineaRegresion, lineaEnDir, setupBajista,
   setupAlcista, tendenciaDominante, relevante, esPlana) vive ahora en el modulo COMPARTIDO
   deteccion.js, para que acciones y cripto usen EXACTAMENTE la misma logica y una mejora
   beneficie a los dos mercados a la vez. Aqui solo queda lo propio del motor/estado. */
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

/* Una linea de tendencia esta DEGENERADA cuando se apoya en un tramo minimo (se clava en
   una esquina) o cuando su pendiente se dispara (recorre varias veces el rango de precio):
   en ambos casos se ve como la diagonal fea y poco representativa que molestaba. Cuando pasa,
   se prefiere una regresion limpia sobre toda la estructura. */
function lineaDegenerada(v, L) {
  if (!L || !L.pts || L.pts.length < 2 || !isFinite(L.m)) return true;
  const n = v.length; if (n < 20) return false;
  let iMin = n, iMax = 0; for (const p of L.pts) { if (p.i < iMin) iMin = p.i; if (p.i > iMax) iMax = p.i; }
  const spanRel = (iMax - iMin) / n;
  let hi = -Infinity, lo = Infinity; for (const c of v) { if (c.h > hi) hi = c.h; if (c.l < lo) lo = c.l; }
  const rango = Math.max(1e-9, hi - lo);
  const pendRel = Math.abs(L.m) * (n - 1) / rango;
  return spanRel < 0.22 || pendRel > 1.6;
}

/* Traza y CONGELA la linea de la temporalidad actual. En 1h arranca el procedimiento; en
   15m, tras la confirmacion, valida que la nueva tendencia corresponda. ma20: array crudo. */
/* Recorta la recta del Trend Shift cuando ancla DEMASIADO atras (cruzaba toda la grafica) y la
   RE-AJUSTA sobre la ventana RECIENTE en su misma direccion, para que descanse sobre el precio de
   AHORA, como la traza un trader. Si ya es reciente (ancla <= CAP) no se toca. En mercados laterales
   los fallbacks del detector (regresion/forzada de 120-160 velas) la dibujaban de un extremo de la
   pantalla al otro; esto lo corrige sin cambiar la deteccion de direccion ni afectar a otros modulos. */
function recortarReciente(v, L) {
  if (!L || !L.pts || !L.pts.length) return L;
  const n = v.length, CAP = 80;
  if ((n - 1) - L.pts[0].i <= CAP) return L;                                    // ya es reciente (lineaPorPivotes la apoyo bien): no se toca
  // Pivotes swing RECIENTES del lado de la linea (maximos si resistencia bajista, minimos si soporte alcista).
  const sop = L.tipo === 'alcista', R = 2, i0 = Math.max(R, n - CAP), piv = [];
  for (let i = i0 + R; i < n - R; i++) {
    let es = true;
    for (let k = i - R; k <= i + R; k++) { if (k === i) continue; if (sop ? v[k].l < v[i].l : v[k].h > v[i].h) { es = false; break; } }
    if (es) piv.push({ i, p: sop ? v[i].l : v[i].h });
  }
  if (piv.length < 2) return L;                                                 // sin swings recientes claros: se respeta lo detectado (no inventar)
  // Recta que DESCANSA sobre los 2-3 pivotes MAS RECIENTES (como la traza un trader). Antes era una
  // regresion sobre TODAS las velas de la ventana, que FLOTABA por encima/por debajo del precio
  // (salia una diagonal que no tocaba nada): ese era el bug de "se proyecta pesimo".
  const use = piv.slice(-3);
  let sx = 0, sy = 0, sxx = 0, sxy = 0; const k = use.length;
  for (const q of use) { sx += q.i; sy += q.p; sxx += q.i * q.i; sxy += q.i * q.p; }
  const den = k * sxx - sx * sx;
  const m = den === 0 ? 0 : (k * sxy - sx * sy) / den;
  const b = (sy - m * sx) / k;
  if (!isFinite(m) || !isFinite(b)) return L;
  return { ...L, m, b, pts: [{ i: use[0].i, p: m * use[0].i + b }, { i: n - 1, p: m * (n - 1) + b }], _recortada: true };
}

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
  // DETECCION DE TENDENCIA, UNICA Y COMPARTIDA para cripto y acciones (identica, "dos caras de la misma
  // moneda"): direccion ROBUSTA y reciente (pendiente de la MM + estructura, no se deja engañar por un
  // rebote menor dentro de una bajada clara), linea CENTRAL por 2-3 pivotes de swing reales en esa
  // direccion (o regresion central si no hay pivotes limpios, para que una tendencia clara nunca quede
  // sin linea), SIN bordear por fuera: las dos lineas externas (la banda) absorben la inconsistencia.
  // En la validacion 15m la direccion es la YA CONFIRMADA (S1.nuevo) y no se voltea. Si todo esta plano,
  // sin linea.
  if (cripto && _detCripto) L = _detCripto(v, zzC, atr, { cont15, nuevo: S1.nuevo });   // cripto usa la MISMA deteccion (inyectada)
  else L = detectarTendencia(v, zzC, atr, { cont15, nuevo: S1.nuevo });
  L = recortarReciente(v, L);   // si la recta anclaba demasiado atras (cruzaba toda la grafica), se re-apoya en la ventana reciente
  if (!L || !L.pts || !L.pts.length) {
    // setup EN CURSO en esta temporalidad: una lectura puntual sin linea NO lo cancela (se conserva la
    // congelada); s1Evaluar la suelta (reArmar) cuando la señal madura. Solo se borra si no habia nada en marcha.
    if (S1.linea && S1.tfLinea === tf && S1.fase !== 'leyendo' && S1.fase !== 'sinSetup') return;
    S1.linea = null; if (tf === '1h') S1.fase = 'leyendo'; return;
  }
  const iA = L.pts[0].i;
  const linea = { tipo: L.tipo, m: L.m, tA: velas[iA].time, pA: L.m * iA + L.b, ptsT: [], band: null, manual: false };
  linea.ptsT = puntosTocados(velas, linea); if (linea.ptsT.length < 2) linea.ptsT = L.pts.map((p) => velas[p.i].time);
  const dinamico = anyTf || tf === '1h';   // con "alerta en cualquier temporalidad" la dinamica corre en la TF actual
  if (dinamico) {
    /* Cambio de tendencia BIDIRECCIONAL: una linea BAJISTA arma el giro al ALZA (el precio la
       rompe hacia arriba -> CALL) y una linea ALCISTA arma el giro a la BAJA (el precio la rompe
       hacia abajo -> PUT). Una vez armada (o editada a mano), la linea se CONGELA: NO se vuelve a
       interpretar, porque si se ajustara el precio nunca la romperia. */
    /* Una linea ARMADA (fase != leyendo/sinSetup) se CONGELA: el procedimiento (rotura -> confirmada
       -> valida) corre sobre ELLA en s1Evaluar, que la SUELTA (reArmar) cuando la señal madura. NO se
       vuelve a detectar mientras el setup esta en curso: la ruptura ESPERADA es el precio rompiendo la
       linea (hacia ARRIBA en una resistencia bajista = CALL; hacia ABAJO en un soporte alcista = PUT),
       y reinterpretar en ese instante cambiaria la direccion justo con la señal, matando el flujo (el
       analista se quedaba "leyendo" para siempre, sin marcar la estrategia que SI se estaba cumpliendo).
       Vale igual para alza y baja: son la misma estrategia. Solo se re-detecta en reposo. */
    const congelada = S1.linea && S1.tfLinea === tf && (S1.linea.manual || S1.linea.m !== 0) && S1.fase !== 'leyendo' && S1.fase !== 'sinSetup';
    if (congelada) { /* linea fija: s1Evaluar maneja rotura/confirmada/valida y la libera al terminar */ }
    else {
      // en reposo (leyendo / sinSetup): se arma la tendencia recien detectada
      S1.linea = linea; S1.tfLinea = tf; S1.dir = L.tipo; S1.nuevo = null; S1.rotura = null; S1.confirm = null; S1.confirmAt = null; S1.entrada = null; S1._directo = false;
      S1.fase = (linea.m !== 0) ? 'linea' : 'sinSetup';       // bajista = giro al alza; alcista = giro a la baja; ambas arman
      S1.card = { pos: null, min: false, anim: null, rect: null, btn: null }; traza();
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
  const B = S1._hintBtn;   // toggle de idioma del aviso (si esta visible): tiene prioridad
  if (B && x >= B.x - 2 && x <= B.x + B.w + 2 && y >= B.y - 2 && y <= B.y + B.h + 2) return 'hintLang';
  const C = S1.card;
  if (!C.min && !C.anim && C.btn && Math.hypot(x - C.btn.x, y - C.btn.y) < 9) return 'cardBtn';
  if (!C.min && !C.anim && dentro(x, y, C.rect)) return 'card';
  if (C.min && !C.anim && dentro(x, y, S1._cap)) return 'cap';
  const g = S1._geo; if (!g || S1.trazo <= 0) return null;   // interactiva en cuanto existe (antes exigia trazo>=1: durante la animacion no se podia agarrar)
  if (Math.hypot(x - g.hxA, y - g.hyA) < 14) return 'A';     // extremos: zona de agarre mas amplia (antes 11)
  if (Math.hypot(x - g.xE, y - g.yE) < 14) return 'E';
  if (x < g.hxA - 8 || x > g.xE + 8) return null;
  const d = distSeg(x, y, g.xA, g.yA, g.xE, g.yE);
  const grab = Math.max(g.band, 12);                         // MINIMO 12px de zona agarrable aunque la banda sea fina (antes solo g.band, 6-16): por eso costaba atinarle a la linea
  if (Math.abs(d - g.band) <= 6) return 'borde';
  if (d < grab) return 'banda';
  return null;
}
export function s1DragStart(x, y, chart, serie, velas) {
  const h = s1Hover(x, y); if (!h) return false;
  if (h === 'hintLang') { S1._hintLang = !S1._hintLang; S1._hintT0 = performance.now(); return true; }   // cambia idioma del aviso (ES/EN) y reinicia sus 15s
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
        g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 10; redondeado(g, 0, 0, w, h, 8); g.fillStyle = 'rgba(5,6,8,.94)'; g.fill(); g.restore();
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
  try { dibujarHintS1(g, geo, W, H); } catch (_) {}   // aviso de 10s: "puedes reajustar la linea desde los extremos" (se dibuja al entrar a Catalyst con la tendencia proyectada)
  g.restore();
}
/* Aviso guia (una vez por activacion de la estrategia, ~10s): un punto sobre la linea automatica,
   un conector punteado curvo y un recuadro redondeado que invita a reajustar la proyeccion arrastrando
   los extremos. En ingles. Se desvanece al final y luego no vuelve (hasta re-entrar / s1Reset). */
function dibujarHintS1(g, geo, W, H) {
  if (S1._hintDone || !geo) { S1._hintBtn = null; return; }
  const now = performance.now();
  if (!S1._hintT0) S1._hintT0 = now;
  const el = now - S1._hintT0;
  if (el > 15000) { S1._hintDone = true; S1._hintBtn = null; return; }   // 15 segundos
  let a = 1;                                            // aparece y se desvanece suave
  if (el < 300) a = el / 300; else if (el > 13500) a = Math.max(0, (15000 - el) / 1500);
  const { xA, yA } = geo;
  const es = !!S1._hintLang;
  const C = '232,184,75';                               // dorado DecFreedom
  const bw = 240, bh = 50;
  // Recuadro A LA IZQUIERDA y ARRIBA (franja despejada sobre las velas), nunca encima de la linea.
  let bx = xA - bw - 36; if (bx < 12) bx = 12;
  let by = Math.max(12, Math.min(yA - bh - 20, H - bh - 12)); if (by < 12) by = 12;
  const ax = xA, ay = yA;                               // ancla: extremo izquierdo de la linea
  g.save(); g.globalAlpha = a;
  // conector LEVEMENTE PANDEADO (curva suave) del recuadro hasta la linea
  const fromX = bx + bw, fromY = by + bh * 0.6;
  const cx = (fromX + ax) / 2, cy = Math.min(fromY, ay) - 30;   // control por encima -> pandeo hacia arriba
  g.strokeStyle = `rgba(${C},.82)`; g.setLineDash([3, 4]); g.lineWidth = 1.3;
  g.beginPath(); g.moveTo(fromX, fromY); g.quadraticCurveTo(cx, cy, ax, ay); g.stroke(); g.setLineDash([]);
  g.fillStyle = `rgb(${C})`; g.beginPath(); g.arc(ax, ay, 3, 0, 6.2832); g.fill();
  // recuadro
  g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 12; redondeado(g, bx, by, bw, bh, 10); g.fillStyle = 'rgba(10,13,18,.96)'; g.fill(); g.restore();
  redondeado(g, bx, by, bw, bh, 10); g.strokeStyle = `rgba(${C},.55)`; g.lineWidth = 1; g.stroke();
  g.fillStyle = `rgb(${C})`; redondeado(g, bx + 6, by + 8, 3, bh - 16, 2); g.fill();   // barra lateral
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillStyle = `rgb(${C})`; g.font = '800 8px "Saira Condensed","IBM Plex Mono",monospace'; g.fillText(es ? 'LINEA DE TENDENCIA' : 'AUTO TREND LINE', bx + 16, by + 16);
  g.fillStyle = 'rgba(221,229,237,.95)'; g.font = '600 11px "Plus Jakarta Sans",system-ui,sans-serif';
  if (es) { g.fillText('¿No te convence? Arrastra', bx + 16, by + 31); g.fillText('los extremos para ajustarla.', bx + 16, by + 44); }
  else { g.fillText('Not quite right? Drag the', bx + 16, by + 31); g.fillText('end points to reshape it.', bx + 16, by + 44); }
  // toggle de idioma (esquina superior derecha): muestra el idioma AL QUE cambiarias
  const lw = 22, lh = 15, lx = bx + bw - lw - 8, ly = by + 7;
  redondeado(g, lx, ly, lw, lh, 4); g.fillStyle = `rgba(${C},.16)`; g.fill(); g.strokeStyle = `rgba(${C},.6)`; g.lineWidth = 0.8; redondeado(g, lx, ly, lw, lh, 4); g.stroke();
  g.fillStyle = `rgb(${C})`; g.font = '800 8.5px "IBM Plex Mono",monospace'; g.textAlign = 'center'; g.fillText(es ? 'EN' : 'ES', lx + lw / 2, ly + 10.5); g.textAlign = 'left';
  g.restore();
  S1._hintBtn = { x: lx, y: ly, w: lw, h: lh };          // rect del toggle (coords de pantalla) para el hit-test del clic
}
function redondeado(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }
