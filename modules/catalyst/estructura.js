/* estructura.js: LECTURA DE ESTRUCTURA compartida por los analistas (acciones y cripto).
 *
 * Mira los pivotes recientes y dice que hace el precio AHORA (minimos/maximos, compresion / rango /
 * tendencia, posicion respecto a la media 20 y al rango). Solo describe lo que ve, SIN inventar un
 * setup. Es la red de seguridad para que NINGUN analista deje al cliente en el aire cuando no hay
 * una linea limpia: siempre hay algo veraz que decir sobre el precio.
 *
 * fraseEstructura habla en el lenguaje de cada mercado: 'cripto' -> LONG / SHORT; 'acciones' (opciones)
 * -> CALL / PUT. Siempre enmarca el plan en riesgo-beneficio 1:2. Sin guiones largos.
 */

/* Clasifica la estructura reciente: tipo de movimiento + posicion respecto a la media 20 y al rango. */
export function leerEstructura(velas, ma20) {
  const n = velas ? velas.length : 0; if (n < 30) return null;
  const R = 3, W = Math.min(70, n), s0 = n - W, lows = [], highs = [];
  for (let i = s0 + R; i < n - R; i++) {
    let lo = true, hi = true;
    for (let k = i - R; k <= i + R; k++) { if (k === i) continue; if (velas[k].low < velas[i].low) lo = false; if (velas[k].high > velas[i].high) hi = false; }
    if (lo) lows.push(velas[i].low); if (hi) highs.push(velas[i].high);
  }
  const tramo = (a) => a.length >= 2 ? (a[a.length - 1] - a[0]) / (Math.abs(a[0]) || 1) : 0;
  const TH = 0.0015, tLow = tramo(lows), tHigh = tramo(highs);
  const subLow = tLow > TH, bajaLow = tLow < -TH, subHigh = tHigh > TH, bajaHigh = tHigh < -TH;
  let tipo;
  if (subLow && subHigh) tipo = 'subida'; else if (bajaLow && bajaHigh) tipo = 'bajada';
  else if (subLow && bajaHigh) tipo = 'compresion'; else if (bajaLow && subHigh) tipo = 'expansion';
  else tipo = 'rango';
  const px = velas[n - 1].close, mLast = (ma20 && ma20[n - 1] && ma20[n - 1].value) || null;
  const relMa = mLast ? ((px - mLast) / mLast) * 100 : null;
  let hi = -Infinity, lo = Infinity; for (let i = s0; i < n; i++) { if (velas[i].high > hi) hi = velas[i].high; if (velas[i].low < lo) lo = velas[i].low; }
  const rPos = (hi > lo) ? (px - lo) / (hi - lo) : 0.5, zona = rPos > 0.66 ? 'alta' : rPos < 0.34 ? 'baja' : 'media';
  return { tipo, relMa, zona };
}

/* Frase bilingue de la estructura (sin guiones largos): que hace el precio + un plan 1:2 segun el
   caso. `mercado` elige el vocabulario: 'acciones' habla de CALL / PUT; cualquier otro, de long / short. */
export function fraseEstructura(e, sym, tfD, mercado) {
  if (!e) return null;
  const acc = mercado === 'acciones';
  const largoEn = acc ? 'a CALL' : 'a long', largoEs = acc ? 'un CALL' : 'un largo';
  const cortoEn = acc ? 'a PUT' : 'a short', cortoEs = acc ? 'un PUT' : 'un corto';
  const maEn = e.relMa == null ? '' : ` Price sits ${Math.abs(e.relMa).toFixed(2)}% ${e.relMa >= 0 ? 'above' : 'below'} the 20 MA`;
  const maEs = e.relMa == null ? '' : ` El precio va ${Math.abs(e.relMa).toFixed(2)}% ${e.relMa >= 0 ? 'por encima' : 'por debajo'} de la media 20`;
  const zEn = e.zona === 'alta' ? ', near the top of the recent range' : e.zona === 'baja' ? ', near the bottom of the recent range' : ', in the middle of the recent range';
  const zEs = e.zona === 'alta' ? ', cerca del techo del rango reciente' : e.zona === 'baja' ? ', cerca del piso del rango reciente' : ', en el medio del rango reciente';
  const M = {
    subida: { en: `${sym} is trending up on ${tfD}: higher highs and higher lows.`, es: `${sym} viene subiendo en ${tfD}: máximos y mínimos más altos.`, pEn: `I would wait for a pullback into the 20 MA to join the move with ${largoEn}, risk 1:2, not chase it up here.`, pEs: `Yo esperaría un retroceso a la media 20 para sumarme con ${largoEs}, riesgo 1:2, no perseguirlo aquí arriba.` },
    bajada: { en: `${sym} is trending down on ${tfD}: lower highs and lower lows.`, es: `${sym} viene bajando en ${tfD}: máximos y mínimos más bajos.`, pEn: `I would wait for a bounce into the 20 MA for ${cortoEn} with 1:2 risk, not sell into the hole.`, pEs: `Yo esperaría un rebote a la media 20 para ${cortoEs} con riesgo 1:2, no vender en el hueco.` },
    compresion: { en: `${sym} is compressing on ${tfD}: higher lows but lower highs, buyers and sellers squeezing together.`, es: `${sym} está en compresión en ${tfD}: mínimos más altos pero máximos más bajos, compradores y vendedores se aprietan.`, pEn: `The clean move comes when one side gives way. I will call the side the moment it breaks; the break and its retest is the 1:2 entry.`, pEs: `El movimiento limpio llega cuando un lado cede. Te canto el lado en cuanto rompa; la ruptura y su retest es la entrada 1:2.` },
    expansion: { en: `${sym} is expanding on ${tfD}: wider swings, lower lows and higher highs. Choppy and risky.`, es: `${sym} está en expansión en ${tfD}: swings más amplios, mínimos más bajos y máximos más altos. Errático y arriesgado.`, pEn: `I would stay patient and let the range settle before risking a 1:2.`, pEs: `Yo tendría paciencia y dejaría que el rango se ordene antes de arriesgar un 1:2.` },
    rango: { en: `${sym} is ranging on ${tfD}: no clear direction, highs and lows roughly flat.`, es: `${sym} está en rango en ${tfD}: sin dirección clara, máximos y mínimos van parejos.`, pEn: `In a range the edges pay: I would watch the floor for ${largoEn} or the ceiling for ${cortoEn}, 1:2, and skip the middle.`, pEs: `En rango pagan los bordes: yo vigilaría el piso para ${largoEs} o el techo para ${cortoEs}, 1:2, y me saltaría el medio.` }
  }[e.tipo] || null;
  if (!M) return null;
  return { en: `${M.en}${maEn}${zEn}. ${M.pEn}`, es: `${M.es}${maEs}${zEs}. ${M.pEs}` };
}
