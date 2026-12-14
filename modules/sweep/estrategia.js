/* estrategia.js · Sweep Reversal — lógica y dibujo de las 3 fases.
 *
 * Se engancha al shell (sweep.js) por el hook registrarEstrategia: el shell llama dibujar(g,W,H,S)
 * cada frame sobre el canvas fx, y esta capa recomputa el estado SOLO cuando llegan velas nuevas
 * (S._fetchAt cambia), no en cada frame. No toca la gráfica ni el shell: solo lee S.velas / S.chart.
 *
 * FASE 1 (TF 1h–4h): marca el máximo y el mínimo del rango de formación como niveles FIJOS (liquidez).
 *   Línea punteada hacia la DERECHA hasta el eje, etiqueta con el precio, sin animación. (Barrido y FVG
 *   en las fases 2 y 3 — próxima entrega; el hook y el estado ya quedan listos.)
 */

let API = null, _at = -1, ST = null;

export function iniciar(api) {
  API = api;
  if (API && API.registrar) API.registrar(dibujar);
}

/* ── redondeado + píldora (estilo de las etiquetas de la plataforma) ── */
function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function dec(p) { const a = Math.abs(p); return a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.1 ? 5 : 6; }
function fmt(p) { return p.toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) }); }

/* ── evaluar: calcula el estado de la estrategia a partir de S.velas y S.tf ── */
function evaluar(S) {
  const v = S.velas; if (!v || v.length < 20) return null;
  const n = v.length, tf = S.tf;
  const esFase1 = ['4h', '3h', '2h', '1h'].indexOf(tf) >= 0;
  // Rango de FORMACIÓN: ventana estable que deja fuera las últimas velas "vivas" (donde puede ocurrir el
  // barrido). Así el nivel no se reorganiza con cada vela nueva (se marca y se queda), como pide la estrategia.
  const LIVE = 10, LB = Math.min(n - LIVE, 60);
  if (LB < 8) return null;
  const ini = n - LIVE - LB, fin = n - LIVE;
  let hi = -Infinity, lo = Infinity, iHi = -1, iLo = -1;
  for (let i = ini; i < fin; i++) { if (v[i].high > hi) { hi = v[i].high; iHi = i; } if (v[i].low < lo) { lo = v[i].low; iLo = i; } }
  if (iHi < 0 || iLo < 0) return null;
  // ¿barrido? (preliminar, para la fase 2): alguna de las velas vivas superó el nivel y volvió dentro.
  let sweepHi = false, sweepLo = false; const last = v[n - 1];
  for (let i = fin; i < n; i++) { if (v[i].high > hi) sweepHi = true; if (v[i].low < lo) sweepLo = true; }
  const rechazoHi = sweepHi && last.close < hi;   // barrió el máximo y cerró por debajo → sesgo corto
  const rechazoLo = sweepLo && last.close > lo;   // barrió el mínimo y cerró por encima → sesgo largo
  return { esFase1, hi, lo, iHi, iLo, sweepHi, sweepLo, rechazoHi, rechazoLo, lado: rechazoHi ? 'short' : rechazoLo ? 'long' : null };
}

/* ── confirmaciones (panel derecho) ── */
function confirmaciones(S, st) {
  if (!API || !API.marcar) return;
  API.marcar('liq', !!(st && st.esFase1));
  API.marcar('ses', !!(API.enSesion ? API.enSesion() : false));
  API.marcar('sweep', !!(st && (st.sweepHi || st.sweepLo)));
  API.marcar('bos', !!(st && (st.rechazoHi || st.rechazoLo)));
  // fvg / entry / tp se marcan en las fases 2-3 (próxima entrega)
}

/* ── dibujar un nivel de liquidez: punto en la vela extrema + línea punteada a la DERECHA + píldora ── */
function nivel(g, W, H, S, price, idx, etq, color) {
  const serie = S.serie, chart = S.chart; if (!serie || !chart) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  let x, yP; try { x = ts.timeToCoordinate(S.velas[idx].time); yP = serie.priceToCoordinate(price); } catch (_) { return; }
  if (yP == null) return; if (x == null) x = 2;
  let x1 = W; try { x1 = ts.width() || W; } catch (_) {}
  // línea punteada horizontal del punto hacia la derecha (hasta el eje de precios)
  g.save();
  g.strokeStyle = color.replace('ALPHA', '.55'); g.lineWidth = 1.2; g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(x, yP); g.lineTo(x1 - 2, yP); g.stroke(); g.setLineDash([]);
  // punto en la vela del extremo
  g.fillStyle = color.replace('ALPHA', '1'); g.beginPath(); g.arc(x, yP, 2.8, 0, 6.2832); g.fill();
  // etiqueta oscura a la izquierda (estilo tarjeta): "1H LIQUIDITY" + precio
  g.font = '800 10px "IBM Plex Mono",monospace';
  const txt = fmt(price), sub = etq, tw = Math.max(g.measureText(txt).width, g.measureText(sub).width * 0.9), pw = tw + 20, ph = 30;
  let lx = Math.max(3, x - pw - 4), ly = Math.max(3, Math.min(H - ph - 3, yP - ph / 2));
  rr(g, lx, ly, pw, ph, 7); g.fillStyle = 'rgba(13,18,25,.96)'; g.fill();
  rr(g, lx + 1, ly + 1, pw - 2, ph - 2, 6); g.strokeStyle = color.replace('ALPHA', '.6'); g.lineWidth = 1.2; g.stroke();
  g.fillStyle = color.replace('ALPHA', '1'); g.font = '800 8px "Saira Condensed",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.fillText(sub, lx + 10, ly + 12);
  g.fillStyle = '#eef3f8'; g.font = '800 12px "IBM Plex Mono",monospace'; g.fillText('$' + txt, lx + 10, ly + 25);
  // píldora de precio en el eje derecho
  const rpw = g.measureText('$' + txt).width + 14, rph = 18, rpx = W - rpw - 3, rpy = Math.max(3, Math.min(H - rph - 3, yP - rph / 2));
  rr(g, rpx, rpy, rpw, rph, 5); g.fillStyle = color.replace('ALPHA', '1'); g.fill();
  g.fillStyle = '#0b0e12'; g.font = '800 10px "IBM Plex Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('$' + txt, rpx + rpw / 2, rpy + rph / 2 + .5);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.restore();
}

/* ── analista: lectura en vivo (verdict + texto), estilo Catalyst ── */
function narrar(S, st) {
  if (!API || !API.analista) return;
  const enSes = API.enSesion ? API.enSesion() : false;
  let verdict = 'RANGE', txt = '';
  if (!st) { API.analista('—', 'Reading the market…'); return; }
  if (!st.esFase1) {
    verdict = 'LOWER TF';
    txt = 'You are on a lower timeframe. The range liquidity is marked on the <b>1h–4h</b> chart; the idea here is to find the <b>fair value gap</b> left after a sweep, and enter with the stop beyond the swept extreme and a 1:2 target.';
  } else if (st.lado === 'short') {
    verdict = 'SHORT BIAS';
    txt = 'Price <b>swept the high</b> at ' + fmt(st.hi) + ' and rejected it — liquidity taken above the range. Drop to <b>15m</b> (5m on crypto) to find the fair value gap and a <b>short</b>: stop above the swept high, target 1:2.';
  } else if (st.lado === 'long') {
    verdict = 'LONG BIAS';
    txt = 'Price <b>swept the low</b> at ' + fmt(st.lo) + ' and rejected it — liquidity taken below the range. Drop to <b>15m</b> (5m on crypto) to find the fair value gap and a <b>long</b>: stop below the swept low, target 1:2.';
  } else if (st.sweepHi || st.sweepLo) {
    verdict = 'SWEEP';
    txt = 'Price is reaching ' + (st.sweepHi ? 'above the high' : 'below the low') + ' of the range. Wait for the <b>rejection</b> (a close back inside) before dropping to the lower timeframe.';
  } else {
    verdict = 'RANGE';
    txt = 'Range marked — high ' + fmt(st.hi) + ', low ' + fmt(st.lo) + '. Waiting for price to sweep one side and reject it.';
  }
  if (!enSes) txt += ' <b>Heads up:</b> we are outside the London / New York session window right now.';
  API.analista(verdict, txt);
}

/* ── dibujar (cada frame) ── */
function dibujar(g, W, H, S) {
  if (!S.velas || !S.velas.length || !S.chart || !S.serie) return;
  if (S._fetchAt !== _at) { _at = S._fetchAt; ST = evaluar(S); confirmaciones(S, ST); narrar(S, ST); }
  if (!ST || !ST.esFase1) return;   // la marca del rango es para 1h–4h (fase 1)
  const ROJO = 'rgba(255,91,110,ALPHA)', VERDE = 'rgba(46,232,106,ALPHA)';
  nivel(g, W, H, S, ST.hi, ST.iHi, '1H LIQUIDITY', ROJO);
  nivel(g, W, H, S, ST.lo, ST.iLo, '1H LIQUIDITY', VERDE);
}
