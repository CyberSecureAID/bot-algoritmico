/* indicadores.js · Confluence — CEREBRO de confluencia.
 *
 * No reinventa cálculos: usa la librería compartida (modules/indicadores/libreria.js, los 50 indicadores
 * reales con sus fórmulas). Aquí solo se LEE la dirección (alcista/bajista/neutral) de CUALQUIER indicador
 * y se arma el veredicto de confluencia entre los que el usuario tenga puestos (2 o 3). Así el analista puede
 * razonar sobre cualquier combinación (RSI+MACD, ATR+VWAP, Estocástico+CCI, lo que sea).
 *
 * La lectura se hace en la ÚLTIMA VELA CERRADA (n-1), no en la que se está formando: así el veredicto es
 * ESTABLE y no parpadea en cada tick. */
import { calcular, buscarInd, cfgInicial, nombreInd } from '../indicadores/libreria.js?v=8';

export { buscarInd, cfgInicial, nombreInd };

function ultIdx(a) { if (!a) return -1; for (let i = a.length - 1; i >= 0; i--) if (a[i] != null) return i; return -1; }
function sube(a, i) { return (a && a[i] != null && a[i - 1] != null) ? a[i] > a[i - 1] : false; }
function baja(a, i) { return (a && a[i] != null && a[i - 1] != null) ? a[i] < a[i - 1] : false; }
function cruzaArriba(a, b, i) { return (a && b && a[i] != null && b[i] != null && a[i - 1] != null && b[i - 1] != null) ? (a[i] > b[i] && a[i - 1] <= b[i - 1]) : false; }
function cruzaAbajo(a, b, i) { return (a && b && a[i] != null && b[i] != null && a[i - 1] != null && b[i - 1] != null) ? (a[i] < b[i] && a[i - 1] >= b[i - 1]) : false; }

/* Lee la dirección de UN indicador ya calculado (r = salida de calcular()).
   Devuelve { dir:-1|0|1, fuerte:bool, zona:'ob'|'os'|'mid'|null, texto:{es,en} }.
   Funciona para cualquier oscilador (serie/serie2/hist + rango/ref) y para overlays (precio vs línea). */
export function dirInd(def, r, velas, lang) {
  const es = lang === 'es';
  const n = Math.max(1, velas.length - 2);   // ÚLTIMA VELA CERRADA (estable)
  const nom = def.nom;
  // ── overlay (va sobre el precio): dirección = precio contra la línea principal ──
  if (def.tipo === 'ovl') {
    const ln = (r.lineas && r.lineas[0] && r.lineas[0].data) || null; const i = ultIdx(ln);
    if (i < 1) return vacio(nom, es);
    const px = velas[Math.min(i, velas.length - 1)].close, lv = ln[i], arriba = px >= lv, lnSube = sube(ln, i);
    const dir = arriba && lnSube ? 1 : (!arriba && !lnSube ? -1 : 0);
    const t = es ? `el precio está ${arriba ? 'por encima' : 'por debajo'} de ${nom}${lnSube ? ' y la media sube' : ' y la media baja'}`
                 : `price is ${arriba ? 'above' : 'below'} ${nom}${lnSube ? ' and the line is rising' : ' and the line is falling'}`;
    return { dir, fuerte: false, zona: null, texto: t };
  }
  // ── oscilador ──
  const S = r.serie, S2 = r.serie2, H = r.hist;
  const i = ultIdx(S != null ? S : H); if (i < 1) return vacio(nom, es);
  const rango = def.rango, ref = def.ref || [];
  let zona = null, obNivel = null, osNivel = null;
  // Dos o más niveles (líneas paralelas) = zonas de sobreventa/sobrecompra, tengan rango acotado (RSI, Estocástico)
  // o no (CCI, CMO…). Así, ajustar esas líneas hace al indicador más o menos sensible y eso SÍ cambia la lectura.
  if (ref.length >= 2) { osNivel = Math.min(ref[0], ref[1]); obNivel = Math.max(ref[0], ref[1]); const v = S[i]; zona = v >= obNivel ? 'ob' : v <= osNivel ? 'os' : 'mid'; }
  const cUp = cruzaArriba(S, S2, i), cDn = cruzaAbajo(S, S2, i);
  const sSube = sube(S, i), sBaja = baja(S, i);
  const hSube = sube(H, i), hPos = H && H[i] != null && H[i] > 0, hNeg = H && H[i] != null && H[i] < 0;
  let dir = 0, fuerte = false;
  if (cUp) { dir = 1; fuerte = true; }
  else if (cDn) { dir = -1; fuerte = true; }
  else if (zona === 'os' && sSube) { dir = 1; fuerte = true; }
  else if (zona === 'ob' && sBaja) { dir = -1; fuerte = true; }
  else if (H != null && S == null) { dir = (hPos && hSube) ? 1 : (hNeg && !hSube) ? -1 : 0; }
  else if (S2 != null && S[i] != null && S2[i] != null) { const sep = S[i] - S2[i]; dir = (sep > 0 && sSube) ? 1 : (sep < 0 && sBaja) ? -1 : 0; }
  else if (ref.length === 1) { dir = (S[i] > ref[0] && sSube) ? 1 : (S[i] < ref[0] && sBaja) ? -1 : 0; }
  else { dir = sSube ? 1 : sBaja ? -1 : 0; }
  return { dir, fuerte, zona, texto: textoOsc(nom, { cUp, cDn, zona, sSube, hPos, hNeg, hSube, S2: S2 != null }, es) };
}
function vacio(nom, es) { return { dir: 0, fuerte: false, zona: null, texto: es ? `${nom} aún sin lectura` : `${nom} has no read yet` }; }
function textoOsc(nom, s, es) {
  if (s.cUp) return es ? `${nom} se cruza al alza` : `${nom} is crossing up`;
  if (s.cDn) return es ? `${nom} se cruza a la baja` : `${nom} is crossing down`;
  if (s.zona === 'os') return es ? `${nom} está en sobreventa${s.sSube ? ' y rebotando' : ''}` : `${nom} is oversold${s.sSube ? ' and bouncing' : ''}`;
  if (s.zona === 'ob') return es ? `${nom} está en sobrecompra${!s.sSube ? ' y girando' : ''}` : `${nom} is overbought${!s.sSube ? ' and turning down' : ''}`;
  if (s.hPos != null && (s.hPos || s.hNeg)) return es ? `${nom} ${s.hPos ? 'con histograma verde' + (s.hSube ? ' creciendo' : '') : 'con histograma rojo' + (!s.hSube ? ' creciendo' : '')}` : `${nom} ${s.hPos ? 'with a green histogram' + (s.hSube ? ' rising' : '') : 'with a red histogram' + (!s.hSube ? ' deepening' : '')}`;
  return es ? `${nom} ${s.sSube ? 'subiendo' : 'bajando'}` : `${nom} ${s.sSube ? 'rising' : 'falling'}`;
}

/* Tendencia predominante por EMA50 vs EMA200 (o pendiente de EMA50 si faltan datos). */
export function tendencia(velas) {
  const c = velas.map((v) => v.close), n = c.length - 2; if (n < 2) return 0;
  const ema = (p) => { const k = 2 / (p + 1); let e = c[0]; const o = []; for (let i = 0; i < c.length; i++) { e = i ? c[i] * k + e * (1 - k) : c[i]; o[i] = e; } return o; };
  const e50 = ema(50), e200 = ema(Math.min(200, Math.floor(c.length / 2)));
  if (e50[n] > e200[n] * 1.001) return 1;
  if (e50[n] < e200[n] * 0.999) return -1;
  return 0;
}

/* Lee TODAS las ranuras activas y arma el veredicto de confluencia.
   slots = [{ def, cfg }]  (2 o 3).  Devuelve el estado para el analista y los paneles. */
export function leerConfluencia(slots, velas, lang) {
  if (!slots || !slots.length) return null;
  // Cada ranura puede traer SUS PROPIAS velas (su temporalidad). Si no, se usa 'velas' (la gráfica grande).
  const lecturas = [];
  for (const s of slots) {
    const vv = (s.velas && s.velas.length >= 40) ? s.velas : velas;
    if (!vv || vv.length < 40) continue;
    const r = calcular(s.def, vv, s.cfg); const d = dirInd(s.def, r, vv, lang);
    lecturas.push({ id: s.def.id, nom: s.def.nom, def: s.def, r, dir: d.dir, fuerte: d.fuerte, zona: d.zona, texto: d.texto });
  }
  if (!lecturas.length) return null;
  const bull = lecturas.filter((l) => l.dir > 0).length;
  const bear = lecturas.filter((l) => l.dir < 0).length;
  const fuertesBull = lecturas.filter((l) => l.dir > 0 && l.fuerte).length;
  const fuertesBear = lecturas.filter((l) => l.dir < 0 && l.fuerte).length;
  // Confluencia: basta con 2 en la misma dirección. 3 = más fuerza.
  let veredicto = 'neutral';
  if (bull >= 2 && bull > bear) veredicto = 'bull';
  else if (bear >= 2 && bear > bull) veredicto = 'bear';
  const tend = tendencia((velas && velas.length >= 40) ? velas : ((slots[0] && slots[0].velas) || []));
  return { lecturas, bull, bear, fuertesBull, fuertesBear, veredicto, fuerza: Math.max(bull, bear), tend, total: slots.length };
}
