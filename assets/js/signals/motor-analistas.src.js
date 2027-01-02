/* assets/js/signals/motor-analistas.js — Simulador comun: aplica un setup a las velas y puntua cada señal.
   Sin DOM ni red: lo usan el navegador (analistas.js) y el banco de pruebas en node por igual.

   SEÑALES ANTICIPADAS. El analista publica la señal en el momento en que APARECE el setup, con la entrada en un
   nivel concreto (orden limite), su stop y su objetivo. Nadie tiene que cazar el precio: la señal sale antes.
     pending   publicada, esperando que el precio llegue a la entrada (si no llega en `espera` velas: cancelled, no puntua)
     active    la entrada se toco: la operacion esta en marcha
     won/lost  objetivo o stop tocados (ambos en la misma vela: lost, conservador)
     expired   activa sin tocar ninguno en `caduca`: caduca sin puntuar
     cancelled la entrada nunca se toco: no puntua */
import { SETUPS } from './setups.js?v=30';
import { computar as computarVerdict } from '../../../modules/veredicto/smart-trend.js?v=2';   // MISMO nucleo (y misma version) que la seccion The Verdict
import { evaluarVelas as evaluarStrend, DEFAULTS as STREND_DEF } from '../../../modules/strendbot/estrategia.js?v=23';   // motor S-Trend 2.0 (SuperTrend): el mismo indicador que la seccion S-Trend y el Radar

export const RRB = 1.5;            // objetivo a 1,5 veces el riesgo, en todos los analistas
export const MIN_MUESTRA = 1;      // el % de acierto se muestra desde la primera señal puntuada (antes 10; el usuario quiere verlo desde el principio)
export const MS = { '5m': 5 * 60000, '15m': 15 * 60000 };
/* Por temporalidad: velas que se espera la entrada, cuanto dura la operacion activa antes de caducar,
   separacion minima entre dos señales del mismo analista y maximo al dia. */
export const PARAMS = {
  '5m':  { espera: 864, caduca: 72 * 3600000, caducaActiva: 48 * 3600000, espacio: 60 * 60000, maxDia: 12, vivasPorLado: 3, dias: 14, calienta: 260 },   // 3 vivas por lado a la vez, 1 h entre señales del mismo lado, tope 6 por lado y dia (el dia UTC se agotaba antes de la mañana de Mexico);   // 2 largos y 2 cortos al dia (26 dic: 1+1 daba 50 % / 2/dia; 2+2 da 49 % / 3,9/dia); activa hasta objetivo o stop (tope 48 h); relevo apagado: sustituir una pendiente valida por un hueco mas nuevo la retiraba sin motivo (probado, sin ganancia)   // 14 dias de 5 m
  '15m': { espera: 12, caduca: 24 * 3600000, espacio: 3 * 3600000, maxDia: 2, dias: 30, calienta: 120 }    // 30 dias de 15 m; espera 12 velas (3 h) para el limite del pullback; tope 2/dia y 3 h entre señales: la combinacion mas CONSISTENTE mes a mes (ver RECETA)
};

/* Avanza una señal con la vela j. Devuelve true si la señal termino (won/lost/expired/cancelled).
   Modos de entrada (los fija el setup):
     market   entra al cierre de la vela de publicacion (señales de reaccion: barrido, VWAP, compresion)
     limit    orden en un nivel: entra cuando el precio lo toca
     confirm  zona (FVG, order block): la señal se publica al formarse la zona, con la entrada prevista en su borde;
              entra cuando una vela toca la zona y cierra de vuelta fuera de ella (la confirmacion), al precio de ese
              cierre. Si el precio atraviesa la zona hasta el stop antes de confirmar, se cancela sin puntuar. */
export function avanzar(s, k, j, P, enCurso = false) {
  const long = s.lado === 'Long', o = k[j][1], h = k[j][2], l = k[j][3], c = k[j][4], t = k[j][0];
  if (s.estado === 'pending') {
    if (j - s.i > P.espera) { s.estado = 'cancelled'; s.tFin = t; return true; }
    if (s.modo === 'limit') {
      const toca = long ? l <= s.e : h >= s.e; if (!toca) return false;
      s.estado = 'active'; s.tFill = t;
      if (long ? l <= s.sl : h >= s.sl) { s.estado = 'lost'; s.tFin = t; return true; }   // misma vela hasta el stop: perdida (conservador)
      return false;
    }
    // confirm: zona [lo, hi] (decide por CIERRE: con la vela en curso no se decide)
    if (enCurso) return false;
    const z = s.zona;
    if (long ? l <= s.sl : h >= s.sl) { s.estado = 'cancelled'; s.tFin = t; return true; }   // la zona no aguanto antes de confirmar
    const toca = long ? (l <= z.hi && l >= z.lo - 0.1 * (s.atr || 0)) : (h >= z.lo && h <= z.hi + 0.1 * (s.atr || 0));
    const cierraFuera = long ? (c > z.hi && c > o) : (c < z.lo && c < o);
    if (!(toca && cierraFuera)) return false;
    s.estado = 'active'; s.tFill = t; s.e = c; const riesgo = Math.abs(s.e - s.sl); s.tp = long ? s.e + RRB * riesgo : s.e - RRB * riesgo;
    return false;
  }
  if (s.estado === 'active') {
    if (t - s.tFill > (P.caducaActiva || P.caduca)) { s.estado = 'expired'; s.tFin = t; return true; }   // activa: corre hasta objetivo o stop (tope de seguridad caducaActiva)
    const tp = long ? h >= s.tp : l <= s.tp, sl = long ? l <= s.sl : h >= s.sl;
    if (sl) { s.estado = 'lost'; s.tFin = t; return true; }
    if (tp) { s.estado = 'won'; s.tFin = t; return true; }
    return false;
  }
  return true;
}

// Convierte la propuesta del setup en una señal completa y la recorre hasta su fin (o hasta la ultima vela cerrada).
function armar(x, k, i, p, P, S) {
  const t = k[i][0];
  const modo = x.modo || (x.entrada != null ? 'limit' : x.zona ? 'confirm' : 'market');
  const e = modo === 'market' ? k[i][4] : modo === 'limit' ? x.entrada : (x.lado === 'Long' ? x.zona.hi : x.zona.lo);   // en confirm: entrada PREVISTA (borde de la zona)
  const riesgo = Math.abs(e - x.stop); if (!(riesgo > 0) || riesgo / e < 0.0006) return null;   // riesgo minimo 0,06 %: huecos microscopicos fuera
  const rr = (S && S.rrb) || RRB;   // objetivo por setup; por defecto 1.5. Pullback usa 1:2.
  const tp = x.lado === 'Long' ? e + rr * riesgo : e - rr * riesgo;
  const s = { t, i, lado: x.lado, modo, e, sl: x.stop, tp, zona: x.zona || null, atr: p.a ? p.a[i] : 0, estado: modo === 'market' ? 'active' : 'pending', tFill: modo === 'market' ? t : null, tFin: null, ref: x.ref || null, iv: S.iv, pub: k[i][4], rrbNum: rr };
  // Se recorre TAMBIEN la vela en curso: un toque de la entrada, del stop o del objetivo ya ocurrio aunque la vela no haya cerrado
  // (maximos y minimos solo crecen). Lo que depende del cierre (modo confirm) espera a que cierre.
  for (let j = i + 1; j < k.length; j++) { if (avanzar(s, k, j, P, j === k.length - 1)) break; }
  return s;
}

/* ── The Verdict (analista Argos): señales del indicador Smart Trend de la seccion The Verdict (mismo nucleo, mismos ajustes
   por defecto). Cada racha empieza con una ETIQUETA (k = 0) y sigue con ROMBOS (k >= 1): se entra a mercado en la etiqueta
   y en los cuatro rombos siguientes (cinco entradas por racha). Stop en la media blanca de 200 (la invalidacion de la tendencia:
   extremo de la vela o la blanca, el que quede MAS alla; nunca por dentro de la blanca); objetivo 1:1.5 si el stop es estrecho
   (entrada pegada a la blanca) o 1:1 si es ancho. Una etiqueta CONTRARIA cierra todo lo abierto al cierre de esa vela (en ganancia o en perdida,
   lo que haya) y abre en el nuevo sentido. */
export const VELAS_VERDICT = 3000;   // las mismas que carga la seccion The Verdict: asi la EMA 200 y las señales coinciden con lo que ve el usuario alli
export function simularVerdict(k0, S, P, C) {
  const k = k0.length > VELAS_VERDICT ? k0.slice(-VELAS_VERDICT) : k0;
  const velas = k.map((x) => ({ time: x[0], open: x[1], high: x[2], low: x[3], close: x[4] }));
  const res = computarVerdict(velas, C);   // señales con i, side, k (indice en la racha)
  const out = []; let abiertas = [];
  const n = k.length; const sen = res.senales.filter((x) => x.i < n - 1);
  // Punta del rombo en precio: el rombo cuelga del extremo de la vela a una distancia visible; aqui es un ATR(14) (minimo 0,08 %).
  const atrV = (() => { const a = new Array(n).fill(0); let s0 = 0; for (let j = 1; j < n; j++) { const tr = Math.max(k[j][2] - k[j][3], Math.abs(k[j][2] - k[j - 1][4]), Math.abs(k[j][3] - k[j - 1][4])); s0 = j <= 14 ? s0 + tr : s0; a[j] = j < 14 ? tr : j === 14 ? s0 / 14 : (a[j - 1] * 13 + tr) / 14; } return a; })();   // la etiqueta/rombo exige vela CERRADA
  const porI = {}; for (const x of sen) (porI[x.i] = porI[x.i] || []).push(x);
  /* ORDENES DE RETROCESO (26 dic): dos veces al dia, a la hora de Nueva York (ventana de la mañana desde las 09:30 y de la
     tarde desde las 14:30), Argos deja una orden LIMIT a favor de la tendencia que mandan las etiquetas, en la zona de
     posible reaccion: a C.retDist (0,5 %) de la media blanca de 200, del lado del precio. Si el precio ya esta mas cerca
     que eso de la blanca, la orden va al precio de esa vela. Stop un poco mas alla de la blanca (C.retStop, 0,1 %),
     objetivo 1:1. Una etiqueta contraria cancela la orden (o cierra la operacion si ya se lleno) y se abre al otro lado.
     Caduca a las 24 h sin tocarse. Es independiente del conteo de 5 por racha. */
  const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const nyDe = (ms) => { const q = {}; for (const x of NY.formatToParts(new Date(ms))) q[x.type] = x.value; return { dia: `${q.year}-${q.month}-${q.day}`, min: (+q.hour % 24) * 60 + (+q.minute) }; };
  const slots = C.retSlots || [[9 * 60 + 30, 'am'], [14 * 60 + 30, 'pm']]; const hechos = {}; let pendientes = []; let dirActual = 0;
  const cierra = (s, j, precio, motivo) => { const long = s.lado === 'Long'; const r = long ? (precio - s.e) / s.riesgoAbs : (s.e - precio) / s.riesgoAbs; s.rMult = +Math.max(-1, Math.min(s.rrbNum || 1, r)).toFixed(3); s.estado = r >= 0 ? 'won' : 'lost'; s.tFin = k[j][0]; s.motivo = motivo; };
  for (let j = 1; j < n; j++) {
    const t = k[j][0], h = k[j][2], l = k[j][3], c = k[j][4];
    // 1) lo abierto: stop u objetivo tocados (la vela en curso tambien cuenta)
    for (const s of abiertas) { const long = s.lado === 'Long'; const sl = long ? l <= s.sl : h >= s.sl, tp = long ? h >= s.tp : l <= s.tp; if (sl) cierra(s, j, s.sl, 'stop'); else if (tp) cierra(s, j, s.tp, 'objetivo'); else if (t - s.tFill > (P.caducaActiva || 48 * 3600000)) cierra(s, j, c, 'tiempo'); }
    abiertas = abiertas.filter((s) => s.estado === 'active');
    // 1b) ordenes de retroceso pendientes: se llenan al tocar la entrada (misma vela hasta el stop: perdida), caducan a las 24 h
    for (const s of pendientes) {
      const long = s.lado === 'Long';
      if (t - s.t > (C.retCaduca || 24 * 3600000)) { s.estado = 'cancelled'; s.tFin = t; s.motivo = 'tiempo'; continue; }
      const toca = long ? l <= s.e : h >= s.e; if (!toca) continue;
      s.estado = 'active'; s.tFill = t; abiertas.push(s);
      if (long ? l <= s.sl : h >= s.sl) cierra(s, j, s.sl, 'stop');
    }
    pendientes = pendientes.filter((s) => s.estado === 'pending'); abiertas = abiertas.filter((s) => s.estado === 'active');
    // 2) señales de esta vela (ya cerrada)
    for (const x of (porI[j] || [])) {
      const lado = x.side === 'long' ? 'Long' : 'Short'; dirActual = lado === 'Long' ? 1 : -1;
      if (P.inicio && t < P.inicio) continue;
      if (x.k === 0) { for (const s of abiertas) if (s.lado !== lado) cierra(s, j, c, 'contraria'); abiertas = abiertas.filter((s) => s.estado === 'active'); for (const s of pendientes) if (s.lado !== lado) { s.estado = 'cancelled'; s.tFin = t; s.motivo = 'contraria'; } pendientes = pendientes.filter((s) => s.estado === 'pending'); }
      if (x.k > (C.maxRacha || 5) - 1) continue;   // cinco entradas por racha: etiqueta + cuatro rombos
      const long = lado === 'Long'; const e = c; const pad = Math.max((C.padAtr || 1.0) * (atrV[j] || 0), (C.padStop || 0.0008) * e);
      // STOP = invalidacion de la tendencia: la media blanca de 200. NUNCA por dentro de ella (un retroceso a la blanca no
      // debe sacarte). Se toma el extremo de la vela o la blanca, el que quede MAS alla (26 dic, correccion de Argos).
      const w = res.blanca[j];
      let sl = long ? l - pad : h + pad;
      if (w != null) sl = long ? Math.min(sl, w * (1 - (C.retStop || 0.001))) : Math.max(sl, w * (1 + (C.retStop || 0.001)));
      const riesgo = Math.abs(e - sl);
      if (!(riesgo > 0) || riesgo / e < 0.0006) continue;
      // REGLA (26 dic): objetivo SEGUN la distancia del stop a la blanca. Stop estrecho (entrada pegada a la blanca) -> 1:1.5;
      // stop ancho (rombo lejos de la blanca) -> 1:1. Umbral C.rrUmbral (1 % del precio por defecto).
      const rr = (riesgo / e) <= (C.rrUmbral || 0.01) ? (C.rrCerca || 1.5) : (C.rrLejos || 1);
      const tp = long ? e + rr * riesgo : e - rr * riesgo;
      const s = { t, i: j, lado, modo: 'market', e, sl, tp, zona: null, atr: 0, estado: 'active', tFill: t, tFin: null, ref: { k: x.k, run: x.run, etiqueta: x.k === 0 }, iv: S.iv, pub: c, riesgoAbs: riesgo, rrbNum: rr };
      out.push(s); abiertas.push(s);
    }
    // 3) orden de retroceso del turno (mañana / tarde de Nueva York), una por turno, a favor de la tendencia de las etiquetas
    if (!(P.inicio && t < P.inicio) && dirActual && j < n - 1 && res.blanca[j] != null) {
      const ny = nyDe(t);
      for (const [minSlot, nombre] of slots) {
        const clave = ny.dia + nombre; if (hechos[clave] || ny.min < minSlot || ny.min > minSlot + 120) continue;   // el turno abre 2 h; se publica en la primera vela que cumpla
        const long = dirActual === 1; const w = res.blanca[j]; const dist = C.retDist || 0.005;
        const sl = long ? w * (1 - (C.retStop || 0.001)) : w * (1 + (C.retStop || 0.001));   // stop un poco mas alla de la blanca
        const nivel = long ? w * (1 + dist) : w * (1 - dist);   // zona de reaccion: a 0,5 % de la blanca, del lado del precio
        const yaCerca = long ? c <= nivel : c >= nivel;   // el precio ya esta mas cerca de la blanca que la zona: la orden va al precio
        const e = yaCerca ? c : nivel;
        const riesgo = Math.abs(e - sl);
        if (long ? c < sl : c > sl) continue;   // el precio ya esta al otro lado de la blanca: no hay retroceso que esperar; se reintenta en la siguiente vela del turno
        if (!(riesgo > 0) || riesgo / e < (C.retMinRiesgo || 0.003)) continue;   // pegado a la blanca el stop seria ridiculo: se espera a que el precio se separe
        hechos[clave] = true;
        const tp = long ? e + riesgo : e - riesgo;
        const s = { t, i: j, lado: long ? 'Long' : 'Short', modo: 'limit', e, sl, tp, zona: null, atr: 0, estado: 'pending', tFill: null, tFin: null, ref: { retroceso: true, turno: nombre, blanca: w }, iv: S.iv, pub: c, riesgoAbs: riesgo, rrbNum: 1 };
        out.push(s); pendientes.push(s);
      }
    }
  }
  const won = out.filter((s) => s.estado === 'won').length, lost = out.filter((s) => s.estado === 'lost').length;
  return { señales: out, won, lost, expired: 0, cancelled: 0, hit: won + lost ? won / (won + lost) : 0, prep: { a: new Array(n).fill(0), st: res } };
}

/* ── S-Trend 2.0 (analistas de la casa nuevos): señales del indicador SuperTrend de la seccion S-Trend
   (modules/strendbot/estrategia.js, evaluarVelas). Trabaja en 45m: recibe velas de 15m y las agrega x3.
   Cada ciclo (giro a giro de la linea amarilla) genera: la MADRE en el giro, una ENTRADA DE REACCION por cada
   toque a la linea de reaccion (q.toques) y una DIARIA forzada los dias sin toque si el precio esta a <=6% del amarillo.
   Salida en DOS velocidades: la MADRE (la del giro) corre toda la tendencia y sale en el amarillo (se engorda);
   cada entrada AÑADIDA (toque + diaria) sale antes, al perder la LINEA DE REACCION (verde/roja), que trailea mas
   cerca. Salir todo en el amarillo (lejano) devolvia casi toda la ganancia y era la causa de los meses en rojo.
   Sin take profit fijo, sin break-even. El riesgo (R) se mide contra el amarillo de la entrada. Verificado contra
   el backtest de 7 meses por moneda (DOGE, LINK, SOL, XRP, ADA, AAVE). */
function agregarTF(k, tfMs) {
  const m = new Map();
  for (const r of k) { const b = Math.floor(r[0] / tfMs) * tfMs; let x = m.get(b); if (!x) { x = { time: b, open: r[1], high: r[2], low: r[3], close: r[4] }; m.set(b, x); } else { x.high = Math.max(x.high, r[2]); x.low = Math.min(x.low, r[3]); x.close = r[4]; } }
  return [...m.values()].sort((a, b) => a.time - b.time);
}
export function simularStrend(k0, S, P, C) {
  const tfMs = C.tfMs || 2700000;   // 45m
  const v = agregarTF(k0, tfMs); const n = v.length;
  if (n < 50) return { señales: [], won: 0, lost: 0, expired: 0, cancelled: 0, hit: 0, prep: { a: [], st: null } };
  const st = evaluarStrend(v, C.in || STREND_DEF.in); const up = st.up, dn = st.dn, rx = st.rx, poss = st.poss;
  const maxDist = C.maxDist || 0.06, coste = C.coste || 0.001, out = [];
  const unaOp = (ei, to, long, ref) => {
    const e = v[ei].close, yl0 = long ? up[ei] : dn[ei]; if (yl0 == null) return;
    const risk = Math.abs(e - yl0), rf = risk / e; if (!(rf > 0) || rf > 0.5 || rf < 0.0006) return;
    let exit = null, exitIdx = to, motivo = 'contraria'; const fin = to == null ? n - 1 : to;
    // SALIDA en dos velocidades: la MADRE (la del giro) corre toda la tendencia y sale en el amarillo (se engorda);
    // cada entrada AÑADIDA (toque a la reaccion / diaria) sale antes, en la LINEA DE REACCION (verde/roja), para
    // bloquear la ganancia en vez de devolverla. El amarillo solo (mult 19) queda lejos y era la causa de los meses
    // en rojo. El riesgo (unidad R) se mide contra el amarillo de la entrada (yl0). Si no hay reaccion, cae al amarillo.
    const esMadre = ref && ref.madre;
    for (let j = ei + 1; j <= fin; j++) { const ylj = long ? up[j] : dn[j]; const stj = esMadre ? ylj : ((rx[j] != null) ? rx[j] : ylj); if (stj == null) continue; if (long ? v[j].low <= stj : v[j].high >= stj) { exit = stj; exitIdx = j; motivo = esMadre ? 'amarillo' : 'reaccion'; break; } }
    const t = v[ei].time;
    if (exit == null) {
      if (to == null) { out.push({ t, i: ei, lado: long ? 'Long' : 'Short', modo: 'market', e, sl: yl0, tp: null, zona: null, atr: 0, estado: 'active', tFill: t, tFin: null, ref, iv: S.iv, pub: e, riesgoAbs: risk, rrbNum: null }); return; }
      exit = v[to].close; exitIdx = to; motivo = 'contraria';
    }
    const r = ((long ? (exit - e) : (e - exit)) / risk) - coste / rf; const rMult = +Math.max(-1, r).toFixed(3);
    out.push({ t, i: ei, lado: long ? 'Long' : 'Short', modo: 'market', e, sl: yl0, tp: null, zona: null, atr: 0, estado: rMult >= 0 ? 'won' : 'lost', tFill: t, tFin: v[exitIdx].time, motivo, ref, iv: S.iv, pub: e, riesgoAbs: risk, rrbNum: null, rMult });
  };
  for (const q of poss) {
    const long = q.side === 'long';
    unaOp(q.i, q.to, long, { madre: true, run: q.i });
    if (C.soloMadre) continue;   // flag opcional: si se activa, SOLO la operacion del giro (la madre), sin re-entradas. Ahora va en false: seguimiento de tendencia completo (madre + reacciones), la mesa cierra cada mes en verde.
    const tocadas = new Set((q.toques || []).map((idx) => Math.floor(v[idx].time / 86400000)));
    for (const idx of (q.toques || [])) unaOp(idx, q.to, long, { toque: true, run: q.i });
    const fin = q.to == null ? n - 1 : q.to; const vistos = new Set();
    for (let j = q.i + 1; j < fin; j++) { const day = Math.floor(v[j].time / 86400000); if (tocadas.has(day) || vistos.has(day)) continue; const yl = long ? up[j] : dn[j]; if (yl == null) continue; if (Math.abs(v[j].close - yl) / v[j].close > maxDist) continue; vistos.add(day); unaOp(j, q.to, long, { diaria: true, run: q.i }); }
  }
  // ORDENES LIMITE PENDIENTES VIVAS (1-2 al dia, las accionables que el usuario copia): mientras la tendencia del
  // SuperTrend este activa, el analista deja una o dos entradas ESPERANDO dentro del rango valido, con el stop en el
  // amarillo (up/dn). El rango va desde el amarillo hasta un 6% del amarillo; el 6% es el MAXIMO del rango (lo mas
  // extendido que se puede tomar), NO donde tiene que estar el precio. Las entradas se colocan a una fraccion de la
  // distancia amarillo->precio (quedan a 1-5% del amarillo, por debajo del precio en long / encima en short: son
  // ordenes que esperan el retroceso). Toda moneda con tendencia activa publica a diario. No cuentan en won/lost.
  if (!C.sinPendiente) {
    const j = n - 1;
    // Direccion ACTUAL del SuperTrend en la ultima vela (up o dn activo), NO la del ultimo ciclo de poss (puede estar
    // "stale"). Asi la orden va a favor de la tendencia vigente y sobrevive el filtro de direccion del front.
    const long = up[j] != null ? true : (dn[j] != null ? false : null);
    const yl = long === true ? up[j] : (long === false ? dn[j] : null);
    const px = v[j].close;
    if (long !== null && yl != null && px != null && yl > 0) {
      const pd = long ? (px / yl - 1) : (1 - px / yl);   // distancia actual del precio al amarillo (fraccion)
      if (pd > 0.003) {                                  // hay separacion para esperar un retroceso (si no, el precio ya esta pegado al amarillo, sin entrada sensata)
        const cap = Math.min(pd, maxDist);               // las entradas nunca mas alla del 6% ni mas lejos que el precio actual
        const runI = poss.length ? poss[poss.length - 1].i : j;
        for (const d of [cap * 0.9, cap * 0.5]) {        // dos entradas REPARTIDAS en el rango: una cerca del precio (0.9 del rango, ~5.4% si el rango es 6%) que llena con un retroceso pequeno, y otra mas profunda (0.5, ~3%) de respaldo. Ambas por debajo del precio (long) / encima (short), stop en el amarillo.
          if (d < 0.002) continue;                       // demasiado pegada al amarillo: se descarta (queda solo la otra)
          const e = long ? yl * (1 + d) : yl * (1 - d);
          const risk = Math.abs(e - yl); const rf = risk / e;
          if (!(rf > 0.0006 && rf < 0.5)) continue;
          out.push({ t: v[j].time, i: j, lado: long ? 'Long' : 'Short', modo: 'limit', e, sl: yl, tp: null, zona: null, atr: 0, estado: 'pending', tFill: null, tFin: null, ref: { diaria: true, run: runI, viva: true }, iv: S.iv, pub: px, riesgoAbs: risk, rrbNum: null });
        }
      }
    }
  }
  out.sort((a, b) => a.t - b.t);
  const won = out.filter((s) => s.estado === 'won').length, lost = out.filter((s) => s.estado === 'lost').length;
  return { señales: out, won, lost, expired: 0, cancelled: 0, hit: won + lost ? won / (won + lost) : 0, prep: { a: new Array(n).fill(0), st } };
}

export function simular(k, setupId, opts = {}) {
  const S = SETUPS[setupId];
  if (S.motor === 'strend') return simularStrend(k, S, Object.assign({}, PARAMS[S.iv], opts.params || {}), Object.assign({}, S.cfg || {}, opts.cfg || {}));
  if (S.motor === 'verdict') return simularVerdict(k, S, Object.assign({}, PARAMS[S.iv], opts.params || {}), Object.assign({}, S.cfg || {}, opts.cfg || {})); const P = Object.assign({}, PARAMS[S.iv], opts.params || {}); const C = Object.assign({}, S.cfg || {}, opts.cfg || {}); const p = S.prep(k);
  const out = []; let ultima = null, porDia = {}, viva = null; const vivas = { Long: [], Short: [] }, ultimaLado = {};
  // porLado (setups de zonas, como el FVG): una señal viva POR LADO (un largo y un corto a la vez), tope diario por lado y
  // sin espacio minimo entre lados distintos. El setup recibe en C._lados los lados que ahora mismo admiten señal.
  const porLado = !!S.porLado;
  for (let i = P.calienta; i < k.length - 1; i++) {   // la ultima vela puede estar sin cerrar: no se usa
    const t = k[i][0], dia = Math.floor(t / 86400000);
    if (P.inicio && t < P.inicio) continue;   // reset: nada se publica antes del lanzamiento; en la primera vela posterior el pool de huecos vivos entra entero
    if (porLado) {
      // Hasta P.vivasPorLado señales vivas (pendientes o activas) por lado a la vez. Sin tope diario ni espacio minimo:
      // el analista publica cuando hay cupo y un hueco vivo sin publicar (varios en la misma vela si hace falta), y calla
      // mientras sus señales sigan vivas y no aparezca un hueco nuevo. El setup recibe en C._lados los lados con cupo.
      for (const L of ['Long', 'Short']) { vivas[L] = (vivas[L] || []).filter((v) => !(v.tFin != null && t >= v.tFin)); }
      const tope = P.vivasPorLado || 1;
      // Relevo: si un lado esta lleno pero alguna de sus señales sigue PENDIENTE y lejos, un hueco claramente mas cercano
      // (a menos del 60 % de esa distancia) la releva: la lejana se retira sin puntuar y entra la cercana. Nunca se toca
      // una señal ya activa (entrada llenada): esa corre a TP o SL.
      const c = k[i][4]; const pendiente = (v) => (v.tFill == null || v.tFill > t) && (v.tFin == null || v.tFin > t);
      const dist = (v) => Math.abs(v.e - c) / c;
      let guard = 0;
      while (guard++ < 2 * tope) {
        const lim = {}; const relevo = {};
        const libres = ['Long', 'Short'].filter((L) => {
          if (vivas[L].length < tope) return true;
          const pend = vivas[L].filter(pendiente); if (!pend.length) return false;
          const lejana = pend.reduce((a, b) => (dist(a) >= dist(b) ? a : b)); lim[L] = dist(lejana) * 0.6; relevo[L] = lejana; return true;
        });
        if (!libres.length) break;
        C._lados = libres; C._maxDistLado = lim;
        const x = S.senal(k, i, p, C); C._maxDistLado = null; if (!x || libres.indexOf(x.lado) < 0) break;
        const s = armar(x, k, i, p, P, S); if (!s) continue;
        if (relevo[x.lado]) { const v = relevo[x.lado]; v.estado = 'cancelled'; v.tFin = t; v.motivo = 'relevo'; vivas[x.lado] = vivas[x.lado].filter((w) => w !== v); }
        out.push(s); ultima = s; ultimaLado[s.lado] = s; porDia[dia] = (porDia[dia] || 0) + 1;
        if (s.estado === 'pending' || s.estado === 'active') vivas[s.lado].push(s);
      }
      continue;
    } else {
      if (viva) { if (viva.tFin != null && t >= viva.tFin) viva = null; else continue; }   // una señal a la vez (pendiente o activa) hasta que termine
      if ((porDia[dia] || 0) >= P.maxDia) continue;
      if (ultima && t - ultima.t < P.espacio) continue;
    }
    const x = S.senal(k, i, p, C); if (!x) continue;
    const s = armar(x, k, i, p, P, S); if (!s) continue;
    out.push(s); ultima = s; porDia[dia] = (porDia[dia] || 0) + 1;
    if (s.estado === 'pending' || s.estado === 'active') viva = s;
  }
  const won = out.filter((s) => s.estado === 'won').length, lost = out.filter((s) => s.estado === 'lost').length;
  const dias = Math.max(1, (k[k.length - 1][0] - k[0][0]) / 86400000);
  return { señales: out, won, lost, expired: out.filter((s) => s.estado === 'expired').length, cancelled: out.filter((s) => s.estado === 'cancelled').length, hit: won + lost ? won / (won + lost) : 0, porDia: out.length / dias, expectR: won + lost ? (won * ((S && S.rrb) || RRB) - lost) / (won + lost) : 0, prep: p };
}
