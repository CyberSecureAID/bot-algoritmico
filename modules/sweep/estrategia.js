/* estrategia.js · Sweep Reversal — lógica y dibujo de las fases.
 *
 * Se engancha al shell (sweep.js) por registrarEstrategia: el shell llama dibujar(g,W,H,S) cada frame
 * sobre el canvas fx. El estado de la estrategia se recalcula SOLO cuando llegan velas nuevas.
 *
 * FASE 1 (TF 1h–4h): marca el máximo y el mínimo del rango como niveles FIJOS (liquidez). El rango se
 *   calcula UNA vez por (moneda + temporalidad) y se queda fijo: no se reorganiza en cada refresco. Se
 *   dibuja por TIEMPO (no por índice), así sobrevive a que la ventana de velas cambie. Línea punteada a
 *   la derecha hasta el eje + etiqueta de precio, sin animación.
 *   (Barrido + FVG en las fases 2 y 3, próxima entrega; el estado ya detecta barrido y rechazo.)
 */

let API = null, _at = -1, ST = null, _rango = null;

export function iniciar(api) {
  API = api;
  if (API && API.registrar) API.registrar(dibujar);
}

function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function dec(p) { const a = Math.abs(p); return a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.1 ? 5 : 6; }
function fmt(p) { return p.toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) }); }

/* ── evaluar: rango FIJO por (moneda+TF) + barrido/rechazo sobre las velas vivas ── */
function evaluar(S) {
  const v = S.velas; if (!v || v.length < 20) return null;
  const n = v.length, tf = S.tf;
  const esFase1 = ['4h', '3h', '2h', '1h'].indexOf(tf) >= 0;
  const key = (S.activo.id || '') + '|' + tf;
  if (!_rango || _rango.key !== key) {
    const LIVE = 10, LB = Math.min(n - LIVE, 60);
    _rango = null;
    if (LB >= 8) {
      const ini = n - LIVE - LB, fin = n - LIVE;
      let hi = -Infinity, lo = Infinity, iHi = -1, iLo = -1;
      for (let i = ini; i < fin; i++) { if (v[i].high > hi) { hi = v[i].high; iHi = i; } if (v[i].low < lo) { lo = v[i].low; iLo = i; } }
      if (iHi >= 0 && iLo >= 0) _rango = { key, hi, lo, hiTime: v[iHi].time, loTime: v[iLo].time };
    }
  }
  if (!_rango || _rango.key !== key) return { esFase1, lado: null };
  const { hi, lo, hiTime, loTime } = _rango;
  const last = v[n - 1]; let sweepHi = false, sweepLo = false;
  for (let i = Math.max(0, n - 15); i < n; i++) { if (v[i].high > hi) sweepHi = true; if (v[i].low < lo) sweepLo = true; }
  const rechazoHi = sweepHi && last.close < hi;   // barrió el máximo y volvió dentro → sesgo corto
  const rechazoLo = sweepLo && last.close > lo;   // barrió el mínimo y volvió dentro → sesgo largo
  return { esFase1, hi, lo, hiTime, loTime, sweepHi, sweepLo, rechazoHi, rechazoLo, lado: rechazoHi ? 'short' : rechazoLo ? 'long' : null };
}

function confirmaciones(st) {
  if (!API || !API.marcar) return;
  API.marcar('liq', !!(st && st.esFase1 && st.hi != null));
  API.marcar('ses', !!(API.enSesion ? API.enSesion() : false));
  API.marcar('sweep', !!(st && (st.sweepHi || st.sweepLo)));
  API.marcar('bos', !!(st && (st.rechazoHi || st.rechazoLo)));
}

/* ── analista: lectura en vivo (verdict + texto), sin guiones ── */
function narrar(st) {
  if (!API || !API.analista) return;
  const enSes = API.enSesion ? API.enSesion() : false;
  let verdict = 'Range', txt = '';
  if (!st) { API.analista('Reading', 'Reading the market.'); return; }
  if (!st.esFase1) {
    verdict = 'Lower TF';
    txt = 'You are on a lower timeframe. The range liquidity is marked on the 1h to 4h chart. Here you look for the fair value gap left after a sweep, and you enter with the stop beyond the swept extreme and a 1:2 target.';
  } else if (st.lado === 'short') {
    verdict = 'Short bias';
    txt = 'Price swept the high at ' + fmt(st.hi) + ' and came back inside. Liquidity was taken above the range. Drop to 15m (5m on crypto) to find the fair value gap and a short, with the stop above the swept high and a 1:2 target.';
  } else if (st.lado === 'long') {
    verdict = 'Long bias';
    txt = 'Price swept the low at ' + fmt(st.lo) + ' and came back inside. Liquidity was taken below the range. Drop to 15m (5m on crypto) to find the fair value gap and a long, with the stop below the swept low and a 1:2 target.';
  } else if (st.sweepHi || st.sweepLo) {
    verdict = 'Sweep';
    txt = 'Price is reaching ' + (st.sweepHi ? 'above the high' : 'below the low') + ' of the range. Wait for the rejection, a close back inside, before you drop to the lower timeframe.';
  } else if (st.hi != null) {
    verdict = 'Range';
    txt = 'Range marked. High at ' + fmt(st.hi) + ' and low at ' + fmt(st.lo) + '. Waiting for price to sweep one side and reject it.';
  } else {
    verdict = 'Scan';
    txt = 'Move to the 1h to 4h chart so the strategy can mark the range liquidity.';
  }
  if (!enSes) txt += ' Heads up: we are outside the London and New York session window right now.';
  API.analista(verdict, txt);
}

/* ── nivel: punto en la vela del extremo (por TIEMPO) + línea punteada a la derecha + etiqueta ── */
function nivel(g, W, H, S, price, t, etq, color) {
  const serie = S.serie, chart = S.chart; if (!serie || !chart) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  let x, yP; try { x = ts.timeToCoordinate(t); yP = serie.priceToCoordinate(price); } catch (_) { return; }
  if (yP == null) return; if (x == null) x = 2;
  let x1 = W; try { x1 = ts.width() || W; } catch (_) {}
  g.save();
  g.strokeStyle = color.replace('A', '.55'); g.lineWidth = 1.2; g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(x, yP); g.lineTo(x1 - 2, yP); g.stroke(); g.setLineDash([]);
  g.fillStyle = color.replace('A', '1'); g.beginPath(); g.arc(x, yP, 2.8, 0, 6.2832); g.fill();
  g.font = '800 10px "IBM Plex Mono",monospace';
  const txt = fmt(price), tw = Math.max(g.measureText(txt).width, g.measureText(etq).width * 0.9), pw = tw + 20, ph = 30;
  let lx = Math.max(3, x - pw - 4), ly = Math.max(3, Math.min(H - ph - 3, yP - ph / 2));
  rr(g, lx, ly, pw, ph, 7); g.fillStyle = 'rgba(13,18,25,.96)'; g.fill();
  rr(g, lx + 1, ly + 1, pw - 2, ph - 2, 6); g.strokeStyle = color.replace('A', '.6'); g.lineWidth = 1.2; g.stroke();
  g.fillStyle = color.replace('A', '1'); g.font = '800 8px "Saira Condensed",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(etq, lx + 10, ly + 12);
  g.fillStyle = '#eef3f8'; g.font = '800 12px "IBM Plex Mono",monospace'; g.fillText(fmt(price), lx + 10, ly + 25);
  const rpw = g.measureText(txt).width + 14, rph = 18, rpx = W - rpw - 3, rpy = Math.max(3, Math.min(H - rph - 3, yP - rph / 2));
  rr(g, rpx, rpy, rpw, rph, 5); g.fillStyle = color.replace('A', '1'); g.fill();
  g.fillStyle = '#0b0e12'; g.font = '800 10px "IBM Plex Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, rpx + rpw / 2, rpy + rph / 2 + .5);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.restore();
}

function dibujar(g, W, H, S) {
  if (!S.velas || !S.velas.length || !S.chart || !S.serie) return;
  if (S._fetchAt !== _at) { _at = S._fetchAt; ST = evaluar(S); confirmaciones(ST); narrar(ST); }
  if (!ST || !ST.esFase1 || ST.hi == null) return;
  const ROJO = 'rgba(255,91,110,A)', VERDE = 'rgba(46,232,106,A)';
  nivel(g, W, H, S, ST.hi, ST.hiTime, '1H LIQUIDITY', ROJO);
  nivel(g, W, H, S, ST.lo, ST.loTime, '1H LIQUIDITY', VERDE);
}
