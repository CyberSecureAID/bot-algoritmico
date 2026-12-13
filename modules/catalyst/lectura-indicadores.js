/* lectura-indicadores.js — El analista LEE los indicadores que el usuario tenga encendidos.
 *
 * No son textos fijos: cada nota se CALCULA de los datos (posicion del precio respecto a la media,
 * pendiente, cruces recientes, %B y anchura de Bollinger, ratio de volumen) y se interpreta EN
 * FUNCION del setup que esta en marcha (lado CALL/PUT, estrategia, nivel de referencia). Asi, si el
 * usuario enciende la media de 200, el volumen o la de 40, Jesus habla de ellos con criterio.
 *
 *   leerIndicadores(ctx) -> [{ id, nombre, es, en, sesgo }]
 *   ctx = { velas, lin: [[key, arr, ser], ...] (arrays alineados por indice con `velas`),
 *           visibles: { ma20, ma40, ma100, ma200, bb }, volOn, lado: 'call'|'put'|null,
 *           estr: 'cambio-alza'|'rebote'|..., tf, nivel (precio de referencia del setup o null) }
 *
 * Cada nota es corta (una o dos frases), en espanol sin guiones largos y en ingles.
 */

const fmt = (p) => {
  if (p == null || !isFinite(p)) return '—';
  const a = Math.abs(p);
  return p.toLocaleString('en-US', { maximumFractionDigits: a >= 100 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 7 });
};
const pct = (x) => (Math.abs(x) * 100).toFixed(2) + '%';

/* Ultimo valor no nulo de un array {time,value} y su indice. */
function ultimo(arr) {
  if (!arr) return null;
  for (let i = arr.length - 1; i >= 0; i--) if (arr[i] && arr[i].value != null) return { i, v: arr[i].value };
  return null;
}
/* Pendiente relativa de la media en las ultimas `k` velas. */
function pendiente(arr, k) {
  const u = ultimo(arr); if (!u || u.i - k < 0) return 0;
  const a = arr[u.i - k]; if (!a || a.value == null) return 0;
  return (u.v - a.value) / u.v;
}
/* ¿El cierre cruzo la media en las ultimas `k` velas? Devuelve { hace, sentido } o null. */
function cruce(velas, arr, k) {
  const n = velas.length;
  for (let i = n - 1; i >= Math.max(1, n - k); i--) {
    const a = arr[i - 1], b = arr[i]; if (!a || !b || a.value == null || b.value == null) continue;
    if (velas[i - 1].close == null || velas[i].close == null) continue;
    const pa = velas[i - 1].close - a.value, pb = velas[i].close - b.value;
    if (pa < 0 && pb >= 0) return { hace: n - 1 - i, sentido: 'arriba' };
    if (pa > 0 && pb <= 0) return { hace: n - 1 - i, sentido: 'abajo' };
  }
  return null;
}

function notaMedia(key, nombre, ctx, up, lado) {
  const arr = ctx.lin[key]; const u = ultimo(arr); if (!u) return null;
  const px = ctx.velas[ctx.velas.length - 1].close, ma = u.v;
  const d = (px - ma) / ma, arriba = d >= 0;
  const pend = pendiente(arr, key === 'ma200' ? 20 : key === 'ma100' ? 15 : 10);
  const sube = pend > 0.0008, baja = pend < -0.0008;
  const cr = cruce(ctx.velas, arr, 4);
  const P = fmt(ma), D = pct(d);
  const pendES = sube ? 'subiendo' : baja ? 'bajando' : 'plana', pendEN = sube ? 'rising' : baja ? 'falling' : 'flat';
  let es, en, sesgo = 'neutro';

  // confluencia con el nivel del setup (p.ej. punto medio diario del Rebote)
  if (ctx.nivel != null && Math.abs(ma - ctx.nivel) / ctx.nivel <= 0.004) {
    return {
      id: key, nombre, sesgo: 'favor',
      es: `la ${nombre} (${P}) coincide con el nivel del setup: el ${lado} tiene doble apoyo ahí.`,
      en: `the ${nombre} (${P}) sits right on the setup level: the ${lado} has double support there.`
    };
  }
  if (cr && cr.hace <= 2) {
    const aFavor = lado ? ((cr.sentido === 'arriba') === up) : null;
    sesgo = aFavor == null ? 'neutro' : aFavor ? 'favor' : 'contra';
    const hES = cr.hace === 0 ? 'en esta vela' : cr.hace === 1 ? 'hace una vela' : `hace ${cr.hace} velas`;
    const hEN = cr.hace === 0 ? 'on this candle' : cr.hace === 1 ? 'one candle ago' : `${cr.hace} candles ago`;
    es = `el precio cruzó la ${nombre} ${cr.sentido === 'arriba' ? 'al alza' : 'a la baja'} ${hES} (${P}).` + (aFavor == null ? '' : aFavor ? ` Va con el ${lado}.` : ` Va en contra del ${lado}: ojo.`);
    en = `price crossed ${cr.sentido === 'arriba' ? 'above' : 'below'} the ${nombre} ${hEN} (${P}).` + (aFavor == null ? '' : aFavor ? ` That backs the ${lado}.` : ` That cuts against the ${lado}: careful.`);
    return { id: key, nombre, es, en, sesgo };
  }
  if (!lado) {
    es = `el precio va ${arriba ? 'por encima' : 'por debajo'} de la ${nombre} (${P}, ${D}) y la media viene ${pendES}.`;
    en = `price is ${arriba ? 'above' : 'below'} the ${nombre} (${P}, ${D}) and the average is ${pendEN}.`;
    return { id: key, nombre, es, en, sesgo };
  }
  const aFavor = arriba === up;
  if (aFavor && (up ? sube : baja)) {
    sesgo = 'favor';
    es = `la ${nombre} va ${pendES} ${up ? 'por debajo' : 'por encima'} del precio (${P}, a ${D}): ${up ? 'soporte' : 'techo'} dinámico a favor del ${lado}.`;
    en = `the ${nombre} is ${pendEN} ${up ? 'below' : 'above'} price (${P}, ${D} away): dynamic ${up ? 'support' : 'ceiling'} backing the ${lado}.`;
  } else if (aFavor) {
    es = `el precio aguanta ${up ? 'por encima' : 'por debajo'} de la ${nombre} (${P}, ${D}), pero la media aún viene ${pendES}: apoyo a medias.`;
    en = `price holds ${up ? 'above' : 'below'} the ${nombre} (${P}, ${D}), but the average is still ${pendEN}: only partial backing.`;
  } else if (Math.abs(d) <= 0.012) {
    sesgo = 'contra';
    es = `la ${nombre} está a ${D} (${P}) ${up ? 'por encima' : 'por debajo'}: es el primer obstáculo del ${lado}. Que la cruce con cuerpo, no con mecha.`;
    en = `the ${nombre} is ${D} ${up ? 'above' : 'below'} (${P}): the first obstacle for the ${lado}. It must cross it with a body, not a wick.`;
  } else {
    sesgo = 'contra';
    es = `el precio va ${up ? 'por debajo' : 'por encima'} de la ${nombre} (${P}, ${D}) y la media viene ${pendES}: el ${lado} pelea contra ella.`;
    en = `price is ${up ? 'below' : 'above'} the ${nombre} (${P}, ${D}) with the average ${pendEN}: the ${lado} is fighting it.`;
  }
  return { id: key, nombre, es, en, sesgo };
}

/* Par de medias (20/40 corto plazo, 100/200 largo plazo), tal como las lee el colega. */
function notaPar(kA, kB, etqES, etqEN, ctx, up, lado) {
  const a = ultimo(ctx.lin[kA]), b = ultimo(ctx.lin[kB]); if (!a || !b) return null;
  const alc = a.v > b.v;
  const cr = cruce(ctx.lin[kA].map((p) => ({ close: p.value })), ctx.lin[kB], 6);   // cruce de la rapida sobre la lenta
  const nA = kA.replace('ma', 'MA '), nB = kB.replace('ma', 'MA ');
  let sesgo = 'neutro';
  if (lado) sesgo = (alc === up) ? 'favor' : 'contra';
  const recES = cr && cr.hace <= 3 ? ` (cruzaron hace ${cr.hace <= 1 ? 'nada' : cr.hace + ' velas'})` : '';
  const recEN = cr && cr.hace <= 3 ? ` (they crossed ${cr.hace <= 1 ? 'just now' : cr.hace + ' candles ago'})` : '';
  const es = `${nA} ${alc ? 'por encima' : 'por debajo'} de ${nB}: ${etqES} ${alc ? 'alcista' : 'bajista'}${recES}.` + (lado ? (sesgo === 'favor' ? ` Acompaña al ${lado}.` : ` No acompaña al ${lado} todavía.`) : '');
  const en = `${nA} ${alc ? 'above' : 'below'} ${nB}: ${etqEN} ${alc ? 'bullish' : 'bearish'}${recEN}.` + (lado ? (sesgo === 'favor' ? ` It supports the ${lado}.` : ` It does not support the ${lado} yet.`) : '');
  return { id: kA + kB, nombre: nA.replace(' ', ' ') + '/' + nB.replace('MA ', ''), es, en, sesgo };
}

function notaBollinger(ctx, up, lado) {
  const A = ctx.lin.bbA, B = ctx.lin.bbB; const ua = ultimo(A), ub = ultimo(B); if (!ua || !ub) return null;
  const px = ctx.velas[ctx.velas.length - 1].close, hi = ua.v, lo = ub.v, mid = (hi + lo) / 2;
  if (!(hi > lo)) return null;
  const pb = (px - lo) / (hi - lo);                       // %B: 0 banda baja, 1 banda alta
  // anchura actual vs media de las ultimas 50 (compresion / expansion)
  let s = 0, c = 0;
  for (let i = Math.max(0, A.length - 50); i < A.length; i++) { if (A[i].value == null || B[i].value == null) continue; const m = (A[i].value + B[i].value) / 2; if (m > 0) { s += (A[i].value - B[i].value) / m; c++; } }
  const wNow = (hi - lo) / mid, wAvg = c ? s / c : wNow, rel = wAvg > 0 ? wNow / wAvg : 1;
  let es, en, sesgo = 'neutro';
  const compES = rel < 0.7 ? ' Bandas estrechas: compresión, viene un movimiento amplio.' : rel > 1.4 ? ' Bandas abiertas: volatilidad alta, hay recorrido.' : '';
  const compEN = rel < 0.7 ? ' Narrow bands: compression, a wide move is coming.' : rel > 1.4 ? ' Wide bands: high volatility, there is room to move.' : '';
  if (pb <= 0.1) {
    sesgo = up ? 'favor' : 'contra';
    es = `el precio está pegado a la banda baja de Bollinger (${fmt(lo)}).` + (lado ? (up ? ` La corrección va estirada: el rebote hacia el medio es lo probable, a favor del ${lado}.` : ` Ya cayó mucho sin respirar: el ${lado} puede quedarse sin recorrido, espera un pullback.`) : '') + compES;
    en = `price is pinned to the lower Bollinger band (${fmt(lo)}).` + (lado ? (up ? ` The pullback is stretched: a bounce toward the middle is likely, backing the ${lado}.` : ` It already fell a lot without a breather: the ${lado} may run out of room, wait for a pullback.`) : '') + compEN;
  } else if (pb >= 0.9) {
    sesgo = up ? 'contra' : 'favor';
    es = `el precio está pegado a la banda alta de Bollinger (${fmt(hi)}).` + (lado ? (up ? ` Ya subió mucho sin respirar: el ${lado} puede quedarse sin recorrido, espera un pullback.` : ` El rebote va estirado: el rechazo hacia el medio es lo probable, a favor del ${lado}.`) : '') + compES;
    en = `price is pinned to the upper Bollinger band (${fmt(hi)}).` + (lado ? (up ? ` It already rose a lot without a breather: the ${lado} may run out of room, wait for a pullback.` : ` The bounce is stretched: a rejection toward the middle is likely, backing the ${lado}.`) : '') + compEN;
  } else {
    const zonaES = pb > 0.6 ? 'la mitad alta' : pb < 0.4 ? 'la mitad baja' : 'el centro', zonaEN = pb > 0.6 ? 'the upper half' : pb < 0.4 ? 'the lower half' : 'the middle';
    es = `el precio va por ${zonaES} de las bandas de Bollinger (${fmt(lo)} a ${fmt(hi)}).` + compES;
    en = `price runs through ${zonaEN} of the Bollinger bands (${fmt(lo)} to ${fmt(hi)}).` + compEN;
  }
  return { id: 'bb', nombre: 'Bollinger', es, en, sesgo };
}

function notaVolumen(ctx, up, lado) {
  const v = ctx.velas, n = v.length; if (n < 25 || v[n - 1].volume == null) return null;
  // ultima vela CERRADA frente a la media de 20 (la viva se mide aparte, prorrateada no: se avisa)
  const i = n - 2; let s = 0, c = 0;
  for (let k = i - 20; k < i; k++) { if (k < 0 || v[k].volume == null) continue; s += v[k].volume; c++; }
  const med = c ? s / c : 0; if (!(med > 0)) return null;
  const r = v[i].volume / med, verde = v[i].close >= v[i].open;
  const dirOk = lado ? (verde === up) : null;
  const R = r.toFixed(1) + 'x';
  let es, en, sesgo = 'neutro';
  if (r >= 1.5) {
    sesgo = dirOk == null ? 'neutro' : dirOk ? 'favor' : 'contra';
    es = `la última vela cerrada trae ${R} el volumen medio y es ${verde ? 'verde' : 'roja'}.` + (dirOk == null ? '' : dirOk ? ` El movimiento va con respaldo real, a favor del ${lado}.` : ` Ese volumen entra en contra del ${lado}: no lo ignores.`);
    en = `the last closed candle carries ${R} the average volume and it is ${verde ? 'green' : 'red'}.` + (dirOk == null ? '' : dirOk ? ` The move has real backing, in favor of the ${lado}.` : ` That volume comes in against the ${lado}: do not ignore it.`);
  } else if (r <= 0.6) {
    es = `volumen bajo (${R} de la media): el movimiento no convence todavía. Espera a que entre volumen antes de fiarte.`;
    en = `low volume (${R} of average): the move is not convincing yet. Wait for volume to show up before trusting it.`;
  } else {
    es = `volumen normal (${R} de la media), sin sorpresas: manda la estructura del precio.`;
    en = `normal volume (${R} of average), no surprises: price structure leads.`;
  }
  return { id: 'vol', nombre: 'Volume', es, en, sesgo };
}

/* Worden Stochastics (%K y su línea ROJA %D): el analista interactúa con él en CUALQUIER estrategia,
   no solo en Magnet. Lee la zona (sobrecompra/sobreventa/media), el cruce reciente de %K con la roja,
   y lo relaciona con el lado del setup. */
function notaWorden(ctx, up, lado) {
  const K = ctx.lin.wK, D = ctx.lin.wS; const uk = ultimo(K), ud = ultimo(D); if (!uk || !ud) return null;
  const k = uk.v, d = ud.v, Kv = k.toFixed(0), Dv = d.toFixed(0);
  let cr = null;
  for (let i = K.length - 1; i >= Math.max(1, K.length - 4); i--) {
    const k0 = K[i] && K[i].value, d0 = D[i] && D[i].value, k1 = K[i - 1] && K[i - 1].value, d1 = D[i - 1] && D[i - 1].value;
    if (k0 == null || d0 == null || k1 == null || d1 == null) continue;
    if (k1 <= d1 && k0 > d0) { cr = { hace: K.length - 1 - i, sentido: 'arriba' }; break; }
    if (k1 >= d1 && k0 < d0) { cr = { hace: K.length - 1 - i, sentido: 'abajo' }; break; }
  }
  const zonaES = k >= 80 ? 'sobrecompra' : k <= 20 ? 'sobreventa' : 'zona media', zonaEN = k >= 80 ? 'overbought' : k <= 20 ? 'oversold' : 'mid-range';
  let es, en, sesgo = 'neutro';
  if (cr && cr.hace <= 2) {
    const aFavor = lado ? ((cr.sentido === 'arriba') === up) : null;
    sesgo = aFavor == null ? 'neutro' : aFavor ? 'favor' : 'contra';
    const hES = cr.hace === 0 ? 'ahora' : cr.hace === 1 ? 'hace una vela' : `hace ${cr.hace} velas`;
    const hEN = cr.hace === 0 ? 'now' : cr.hace === 1 ? 'one candle ago' : `${cr.hace} candles ago`;
    es = `el Worden %K (${Kv}) cruzó su línea roja (${Dv}) ${cr.sentido === 'arriba' ? 'al alza' : 'a la baja'} ${hES}, desde ${zonaES}.` + (aFavor == null ? '' : aFavor ? ` Confirma el ${lado}: úsalo de disparador.` : ` Va en contra del ${lado}: no fuerces la entrada.`);
    en = `Worden %K (${Kv}) crossed its red line (${Dv}) ${cr.sentido === 'arriba' ? 'up' : 'down'} ${hEN}, from ${zonaEN}.` + (aFavor == null ? '' : aFavor ? ` It confirms the ${lado}: use it as the trigger.` : ` It cuts against the ${lado}: do not force the entry.`);
    return { id: 'worden', nombre: 'Worden', es, en, sesgo };
  }
  if (k >= 80) { sesgo = lado ? (up ? 'contra' : 'favor') : 'neutro'; es = `el Worden está en sobrecompra (%K ${Kv}).` + (lado ? (up ? ` El ${lado} va estirado; espera a que %K cruce la roja a la baja o se enfríe.` : ` Apoya un giro a la baja: favorece el ${lado} si %K cruza la roja.`) : ''); en = `Worden is overbought (%K ${Kv}).` + (lado ? (up ? ` The ${lado} is stretched; wait for %K to cross the red line down or cool off.` : ` It backs a turn down: favors the ${lado} if %K crosses the red line.`) : ''); }
  else if (k <= 20) { sesgo = lado ? (up ? 'favor' : 'contra') : 'neutro'; es = `el Worden está en sobreventa (%K ${Kv}).` + (lado ? (up ? ` Apoya un rebote: favorece el ${lado} si %K cruza la roja al alza.` : ` El ${lado} va estirado; espera a que %K cruce la roja al alza o se enfríe.`) : ''); en = `Worden is oversold (%K ${Kv}).` + (lado ? (up ? ` It backs a bounce: favors the ${lado} if %K crosses the red line up.` : ` The ${lado} is stretched; wait for %K to cross the red line up or cool off.`) : ''); }
  else { const sube = k > d; if (lado) sesgo = (sube === up) ? 'favor' : 'contra'; es = `el Worden va por zona media (%K ${Kv}, roja ${Dv}): %K ${sube ? 'por encima' : 'por debajo'} de su señal, momentum ${sube ? 'al alza' : 'a la baja'}.`; en = `Worden is mid-range (%K ${Kv}, red ${Dv}): %K ${sube ? 'above' : 'below'} its signal, momentum ${sube ? 'up' : 'down'}.`; }
  return { id: 'worden', nombre: 'Worden', es, en, sesgo };
}

export function leerIndicadores(ctx) {
  if (!ctx || !ctx.velas || ctx.velas.length < 25) return [];
  const lin = {}; (ctx.lin || []).forEach(([k, arr]) => { lin[k] = arr; });
  const c = Object.assign({}, ctx, { lin });
  const vis = ctx.visibles || {};
  const up = ctx.lado === 'call', lado = ctx.lado ? (ctx.cripto ? (up ? 'LONG' : 'SHORT') : (up ? 'CALL' : 'PUT')) : null;
  const out = [];
  const push = (nota) => { if (nota) out.push(nota); };
  if (ctx.volOn) push(notaVolumen(c, up, lado));
  if (vis.ma200) push(notaMedia('ma200', 'MA 200', c, up, lado));
  if (vis.ma100 && vis.ma200) push(notaPar('ma100', 'ma200', 'largo plazo', 'long term', c, up, lado));
  else if (vis.ma100) push(notaMedia('ma100', 'MA 100', c, up, lado));
  if (vis.ma40 && vis.ma20) push(notaPar('ma20', 'ma40', 'corto plazo', 'short term', c, up, lado));
  else if (vis.ma40) push(notaMedia('ma40', 'MA 40', c, up, lado));
  if (vis.bb) push(notaBollinger(c, up, lado));
  if (vis.worden) push(notaWorden(c, up, lado));
  return out.slice(0, 6);
}

/* Resumen de confluencia: cuantas notas van a favor y cuantas en contra del lado (para el cierre). */
export function balanceIndicadores(notas, lado, lang, cripto) {
  if (!notas || !notas.length || !lado) return '';
  const f = notas.filter((n) => n.sesgo === 'favor').length, k = notas.filter((n) => n.sesgo === 'contra').length;
  const L = cripto ? (lado === 'call' ? 'LONG' : 'SHORT') : (lado === 'call' ? 'CALL' : 'PUT'), es = lang === 'es';
  if (!f && !k) return '';
  if (f && !k) return es ? `Todo lo que añadiste acompaña al ${L}: confluencia limpia, mejor entrada.` : `Everything you added lines up with the ${L}: clean confluence, a better entry.`;
  if (k && !f) return es ? `Lo que tienes encendido va en contra del ${L}: pide más confirmación.` : `What you have on goes against the ${L}: ask for more confirmation.`;
  return es ? `Lecturas mixtas (${f} a favor, ${k} en contra): que mande el procedimiento, no un indicador suelto.` : `Mixed readings (${f} for, ${k} against): let the procedure lead, not a single indicator.`;
}
