/* estrategia-rebote.js — Motor BIDIRECCIONAL de "Rebote en punto medio" (estrategias 3 y 4).
 *
 * Es la MISMA jugada en espejo, igual que Cambio de tendencia (1 y 2):
 *   · rebote-alza  (CALL): DIARIO alcista, HORA bajista (correccion). El precio CAE al punto medio
 *     diario (media movil de 20 = banda media de Bollinger), lo RESPETA como soporte y rebota -> CALL.
 *   · rebote-baja  (PUT) : DIARIO bajista, HORA alcista (rebote). El precio SUBE al punto medio diario,
 *     lo RESPETA como resistencia y cae -> PUT.
 *
 * Multi-temporalidad SIN duplicar proveedores: catalyst.js pide Diario/Hora/15m con D.velas, que ya
 * CACHEA por (simbolo, TF) con su TTL. Este modulo solo RECIBE esas velas y las LEE; no pide datos.
 *
 * El estado R es DERIVADO de los datos en cada evaluacion (no una maquina con transiciones que se
 * pueda quedar enganchada): asi nunca se bloquea en una fase vieja. Contrato:
 *   rEvaluar({ d1, h1, m15, lado }) -> R     (velas {time,open,high,low,close})
 *   rDibujar(g, W, H, serie, chart) dibuja la MM20 diaria + estado sobre el canvas fx.
 */

export const R = {
  fase: 'leyendo',   // leyendo | lejos | vigilar | toque | rebote | confirmada | roto
  lado: null,        // 'call' | 'put'
  dirDia: null, dirHora: null,
  maDia: null,       // punto medio diario (MM20) = la linea de referencia del rebote
  tol: null,         // tolerancia de "toque" (en precio)
  dist: null,        // distancia relativa del precio al MM20 (+ arriba / - abajo)
  precio: null,
  claridadDia: 0, claridadHora: 0,
  entrada: null,     // { price } cuando hay confirmacion
  _sym: null
};

export function rReset() {
  Object.assign(R, { fase: 'leyendo', dirDia: null, dirHora: null, maDia: null, tol: null, dist: null, precio: null, claridadDia: 0, claridadHora: 0, entrada: null });
}

/* ATR simple sobre velas {high,low,close}. */
function atr(v, p) {
  const n = v.length; if (n < 2) return 0;
  let s = 0, c = 0;
  for (let i = Math.max(1, n - p); i < n; i++) {
    const tr = Math.max(v[i].high - v[i].low, Math.abs(v[i].high - v[i - 1].close), Math.abs(v[i].low - v[i - 1].close));
    s += tr; c++;
  }
  return c ? s / c : 0;
}

/* SMA de los cierres a indice i (periodo p). */
function smaAt(v, i, p) { if (i < p - 1) return null; let s = 0; for (let k = i - p + 1; k <= i; k++) s += v[k].close; return s / p; }

/* Tendencia "claramente alcista/bajista en Bollinger" en una temporalidad: la banda media (MM20)
   es la columna vertebral de Bollinger; una tendencia clara = la MM20 tiene PENDIENTE y el precio
   se mantiene de ese lado la mayor parte del tramo reciente. Devuelve dir, la MM20 actual y una
   claridad 0..1 (cuanto de "claramente" lo es). */
function tendenciaBB(v) {
  const n = v.length; if (n < 25) return { dir: null, ma: null, claridad: 0 };
  const maNow = smaAt(v, n - 1, 20), maAgo = smaAt(v, n - 11, 20);
  if (maNow == null || maAgo == null) return { dir: null, ma: maNow, claridad: 0 };
  const pend = (maNow - maAgo) / maNow;                 // pendiente relativa de la MM20 en ~10 velas
  // fraccion de las ultimas 20 velas con cierre por encima de SU MM20 (posicion del precio)
  let arriba = 0, tot = 0;
  for (let i = n - 20; i < n; i++) { const m = smaAt(v, i, 20); if (m == null) continue; tot++; if (v[i].close > m) arriba++; }
  const fracArriba = tot ? arriba / tot : 0.5;
  const UP = 0.0015;                                    // umbral de pendiente "clara" (~0.15% en 10 velas)
  let dir = null, claridad = 0;
  if (pend > UP && fracArriba >= 0.6) { dir = 'alcista'; claridad = Math.min(1, (pend / (UP * 3)) * 0.6 + (fracArriba - 0.6) / 0.4 * 0.4); }
  else if (pend < -UP && fracArriba <= 0.4) { dir = 'bajista'; claridad = Math.min(1, (-pend / (UP * 3)) * 0.6 + (0.4 - fracArriba) / 0.4 * 0.4); }
  return { dir, ma: maNow, claridad, pend, fracArriba };
}

/* ¿La HORA viene en la direccion de la correccion (contra el fondo) acercandose al MM20? Devuelve
   una claridad 0..1 por la pendiente de la MM20 horaria en el sentido contrario al diario. */
function contraHora(h1, quiereHora) {
  const t = tendenciaBB(h1);
  // tendencia horaria explicita en el sentido de la correccion
  if (t.dir === quiereHora) return Math.max(0.5, t.claridad);
  // o, mas suave, la MM20 horaria con pendiente en ese sentido aunque no sea "claramente"
  const n = h1.length, maNow = smaAt(h1, n - 1, 20), maAgo = smaAt(h1, n - 7, 20);
  if (maNow == null || maAgo == null) return 0;
  const pend = (maNow - maAgo) / maNow;
  if (quiereHora === 'bajista' && pend < 0) return Math.min(0.5, -pend / 0.002 * 0.5);
  if (quiereHora === 'alcista' && pend > 0) return Math.min(0.5, pend / 0.002 * 0.5);
  return 0;
}

/* ¿En 15m ya EMPEZO a rebotar en la direccion de fondo? Cuenta las ultimas velas de 15m que van a
   favor del fondo (verdes al alza / rojas a la baja) y pide que el cierre reciente gire. */
function rebotando15(m15, dirFondo) {
  if (!m15 || m15.length < 6) return false;
  const n = m15.length, up = dirFondo === 'alcista';
  let favor = 0; for (let i = n - 3; i < n; i++) { if (up ? m15[i].close >= m15[i].open : m15[i].close <= m15[i].open) favor++; }
  const giro = up ? m15[n - 1].close > m15[n - 3].close : m15[n - 1].close < m15[n - 3].close;   // cierre girando a favor
  return favor >= 2 && giro;
}

/* Evaluacion: TODO se deriva de los datos. */
export function rEvaluar(ctx) {
  const d1 = ctx && ctx.d1, h1 = ctx && ctx.h1, m15 = ctx && ctx.m15;
  R.entrada = null;
  if (!d1 || !h1 || d1.length < 25 || h1.length < 25) { R.fase = 'leyendo'; R.lado = null; R.dirDia = null; R.maDia = null; return R; }

  const tD = tendenciaBB(d1);
  R.dirDia = tD.dir; R.maDia = tD.ma; R.claridadDia = tD.claridad;
  // BIDIRECCIONAL: el DIARIO manda el sentido. Diario alcista -> CALL (rebote en el soporte);
  // diario bajista -> PUT (rechazo en la resistencia). Sin direccion diaria clara, no hay escenario.
  const lado = tD.dir === 'alcista' ? 'call' : tD.dir === 'bajista' ? 'put' : null;
  R.lado = lado;
  if (!lado) { R.fase = 'leyendo'; return R; }

  const quiereHora = lado === 'call' ? 'bajista' : 'alcista';    // la correccion es contraria al fondo
  const up = lado === 'call';                                     // sentido del rebote esperado (hacia arriba en CALL)
  R.claridadHora = contraHora(h1, quiereHora);
  const cl = (tendenciaBB(h1)).dir; R.dirHora = cl;

  const ma = tD.ma;
  const uh = h1[h1.length - 1];
  const precio = uh.close; R.precio = precio;
  const atrH = atr(h1, 14);
  const tol = Math.max(atrH * 0.5, ma * 0.0015); R.tol = tol;
  R.dist = (precio - ma) / ma;

  // 2) ¿El precio CERRO a traves del MM20 en contra del rebote? (no lo respeto) -> setup roto.
  //    CALL: un cierre por DEBAJO del MM20 (perdio el soporte). PUT: un cierre por ENCIMA.
  const cerroThrough = up ? (precio < ma - tol) : (precio > ma + tol);
  // ¿Hubo TOQUE reciente del MM20? CALL: algun minimo recientes llego al MM20; PUT: algun maximo.
  let toco = false;
  for (let i = Math.max(0, h1.length - 6); i < h1.length; i++) {
    if (up ? (h1[i].low <= ma + tol) : (h1[i].high >= ma - tol)) { toco = true; break; }
  }
  // respeta = toco pero el cierre actual sigue del lado correcto (por encima en CALL, por debajo en PUT)
  const respeta = toco && (up ? precio >= ma - tol * 0.2 : precio <= ma + tol * 0.2) && !cerroThrough;

  if (cerroThrough) { R.fase = 'roto'; return R; }

  // 3) ¿La HORA viene en la correccion (acercandose al MM20)? Si el fondo es claro pero la hora aun no
  //    corrige lo suficiente, es 'lejos' o 'vigilar' segun la distancia.
  const cerca = Math.abs(precio - ma) <= tol * 2.2;         // a tiro de toque
  const aproxima = up ? (precio > ma) : (precio < ma);      // el precio esta del lado de partida (va hacia el MM20)

  if (respeta) {
    // 4) Toco y respeta: ¿ya hay vela de confirmacion en HORA en la direccion de fondo?
    const velaConf = up ? (uh.close > uh.open && uh.close > ma) : (uh.close < uh.open && uh.close < ma);
    if (velaConf && rebotando15(m15, up ? 'alcista' : 'bajista')) { R.fase = 'confirmada'; R.entrada = { price: precio }; return R; }
    if (rebotando15(m15, up ? 'alcista' : 'bajista')) { R.fase = 'rebote'; return R; }
    R.fase = 'toque'; return R;                              // toco y respeta, aun sin rebote confirmado
  }

  if (cerca) { R.fase = 'vigilar'; return R; }               // cerca del MM20, aun sin tocar
  if (aproxima && R.claridadHora > 0) { R.fase = 'vigilar'; return R; }
  R.fase = 'lejos'; return R;                                // fondo OK pero el precio aun lejos del MM20
}

/* ── DIBUJO sobre el canvas fx: la MM20 DIARIA (linea de referencia del rebote) con su banda de
   tolerancia, una etiqueta con el estado, y, si hay entrada, su marca. Horizontal porque el MM20
   diario apenas se mueve dentro del dia. No depende del TF que se este viendo. */
const TORNA = ['#f6d98f', '#f0b2de', '#bfa6f2', '#8ec8ff', '#7af0d2'];
function gradTorna(g, x0, y0, x1b, y1b, off) {
  let grad; try { grad = g.createLinearGradient(x0, y0, x1b, y1b); } catch (_) { return '#8ec8ff'; }
  const N = TORNA.length, o = ((off % 1) + 1) % 1;
  for (let s = 0; s <= 8; s++) { const p = s / 8, idx = ((Math.floor((p + o) * N) % N) + N) % N; grad.addColorStop(p, TORNA[idx]); }
  return grad;
}
export function rDibujar(g, W, H, serie, chart, x1) {
  if (!g || !serie || R.maDia == null) return;
  let y; try { y = serie.priceToCoordinate(R.maDia); } catch (_) { return; }
  if (y == null) return;
  const xEnd = (x1 || W) - 2;
  const up = R.lado === 'call';
  const col = R.fase === 'confirmada' ? (up ? '46,232,106' : '255,91,110')
            : R.fase === 'roto' ? '150,160,172'
            : '140,200,255';
  let yTol = 10; try { const yb = serie.priceToCoordinate(R.maDia + R.tol); if (yb != null) yTol = Math.abs(y - yb); } catch (_) {}
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());

  // banda de tolerancia (sutil)
  g.save();
  g.fillStyle = `rgba(${col},.07)`;
  g.fillRect(0, y - yTol, xEnd, yTol * 2);
  // la linea del punto medio (MM20 diaria), punteada tornasol animada
  g.strokeStyle = gradTorna(g, 0, y, xEnd, y, now / 3000); g.lineWidth = 1.8;
  g.setLineDash([7, 6]); g.lineDashOffset = -((now / 40) % 13);
  g.beginPath(); g.moveTo(0, y + 0.5); g.lineTo(xEnd, y + 0.5); g.stroke(); g.setLineDash([]);
  g.restore();

  // etiqueta a la izquierda con el nivel y el estado
  const txtNivel = 'Daily MA20  ' + R.maDia.toLocaleString('en-US', { maximumFractionDigits: R.maDia >= 100 ? 2 : 4 });
  const estEN = { leyendo: 'waiting for setup', lejos: 'price still far', vigilar: 'approaching the level', toque: 'touched & respected -> go 15m', rebote: 'bounce starting on 15m', confirmada: (up ? 'CALL confirmation' : 'PUT confirmation'), roto: 'level broken -> idea off' };
  const et = estEN[R.fase] || '';
  g.save();
  g.font = '800 10.5px "IBM Plex Mono",monospace';
  const w1 = g.measureText(txtNivel).width, w2 = g.measureText(et).width, pw = Math.max(w1, w2) + 18, ph = 34;
  let ly = y - ph - 7; if (ly < 4) ly = y + 7; ly = Math.max(4, Math.min(H - ph - 4, ly));
  g.fillStyle = 'rgba(13,18,25,.95)';
  g.beginPath(); g.rect(6, ly, pw, ph); g.fill();
  g.strokeStyle = `rgba(${col},.55)`; g.lineWidth = 1.2; g.strokeRect(6.5, ly + 0.5, pw - 1, ph - 1);
  g.fillStyle = '#eef3f8'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText(txtNivel, 15, ly + 15);
  g.fillStyle = `rgb(${col})`; g.font = '700 9.5px "IBM Plex Mono",monospace';
  g.fillText(et, 15, ly + 28);
  g.restore();

  // marca de entrada (confirmada): un triangulo en la direccion del rebote junto al borde derecho
  if (R.fase === 'confirmada') {
    g.save(); g.fillStyle = `rgb(${col})`; g.shadowColor = `rgba(${col},.9)`; g.shadowBlur = 8;
    const ax = xEnd - 16, ay = y + (up ? 16 : -16), s = 7;
    g.beginPath();
    if (up) { g.moveTo(ax, ay - s); g.lineTo(ax - s, ay + s); g.lineTo(ax + s, ay + s); }
    else { g.moveTo(ax, ay + s); g.lineTo(ax - s, ay - s); g.lineTo(ax + s, ay - s); }
    g.closePath(); g.fill(); g.restore();
  }
}
