/* estrategia.js · Sweep Reversal — lógica y dibujo de las fases.
 *
 * Se engancha al shell (sweep.js) por registrarEstrategia: el shell llama dibujar(g,W,H,S) cada frame
 * sobre el canvas fx. El estado de la estrategia se recalcula SOLO cuando llegan velas nuevas.
 *
 * FASE 1 (TF 1h–4h): detecta el máximo y el mínimo del rango (NO del día anterior: el extremo real que
 *   deja el precio) y los marca como niveles de liquidez. El usuario puede ARRASTRAR cada etiqueta (precio
 *   y tiempo) y puede AÑADIR sus propios niveles (máx encima del precio, mín debajo): todo eso se guarda en
 *   S.nivOver (overrides de los detectados) y S.custom (niveles propios), y el sistema reacciona a ellos.
 *   Se dibuja por TIEMPO (no por índice), así sobrevive a que la ventana de velas cambie.
 *   La etiqueta del mínimo evita la marca de agua (esquina inferior izquierda).
 *   (Barrido + FVG + posición en las fases 2 y 3; el estado ya detecta barrido y rechazo.)
 */

let API = null, _at = -1, ST = null, _rango = null;

export function iniciar(api) {
  API = api;
  if (API && API.registrar) API.registrar(dibujar);
}

function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function dec(p) { const a = Math.abs(p); return a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.1 ? 5 : 6; }
function fmt(p) { return p.toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) }); }

/* ── evaluar: detecta el rango (máx/mín reales) + aplica overrides + niveles propios + barrido/rechazo ── */
function evaluar(S) {
  const v = S.velas; if (!v || v.length < 20) return null;
  const n = v.length, tf = S.tf;
  const esFase1 = ['4h', '3h', '2h', '1h'].indexOf(tf) >= 0;
  const key = (S.activo.id || '') + '|' + tf;
  // Detección del rango (la MISMA de siempre): extremos de una ventana de formación, excluyendo las últimas vivas.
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
  const base = (_rango && _rango.key === key) ? _rango : null;
  // Override del usuario (arrastre): si movió la etiqueta, mandan sus valores.
  const ov = S.nivOver || {};
  const hi = ov.hi ? ov.hi.price : (base ? base.hi : null);
  const lo = ov.lo ? ov.lo.price : (base ? base.lo : null);
  const hiTime = ov.hi ? ov.hi.time : (base ? base.hiTime : null);
  const loTime = ov.lo ? ov.lo.time : (base ? base.loTime : null);
  // Niveles EFECTIVOS: el rango (si hay) + los que el usuario añadió. El barrido/rechazo reacciona a TODOS.
  const maxs = [], mins = [];
  if (hi != null) maxs.push({ kind: 'hi', price: hi, time: hiTime });
  if (lo != null) mins.push({ kind: 'lo', price: lo, time: loTime });
  (S.custom || []).forEach((c, i) => { (c.side === 'max' ? maxs : mins).push({ kind: 'c' + i, price: c.price, time: c.time, custom: true }); });
  const last = v[n - 1];
  let sweepHi = false, sweepLo = false, rechazoHi = false, rechazoLo = false;
  const desde = Math.max(0, n - 15);
  for (const L of maxs) { let tocó = false; for (let i = desde; i < n; i++) if (v[i].high > L.price) tocó = true; if (tocó) { sweepHi = true; if (last.close < L.price) rechazoHi = true; } }
  for (const L of mins) { let tocó = false; for (let i = desde; i < n; i++) if (v[i].low < L.price) tocó = true; if (tocó) { sweepLo = true; if (last.close > L.price) rechazoLo = true; } }
  const hayRango = hi != null && lo != null;
  return { esFase1, hayRango, hi, lo, hiTime, loTime, maxs, mins, sweepHi, sweepLo, rechazoHi, rechazoLo, lado: rechazoHi ? 'short' : rechazoLo ? 'long' : null };
}

function confirmaciones(st) {
  if (!API || !API.marcar) return;
  API.marcar('liq', !!(st && st.esFase1 && st.hi != null));
  API.marcar('ses', !!(API.enSesion ? API.enSesion() : false));
  API.marcar('sweep', !!(st && (st.sweepHi || st.sweepLo)));
  API.marcar('bos', !!(st && (st.rechazoHi || st.rechazoLo)));
}

/* ── analista: lectura en vivo BILINGÜE (es/en), profesional y sin guiones largos ── */
function narrar(st) {
  if (!API || !API.analista) return;
  const enSes = API.enSesion ? API.enSesion() : false;
  API.analista(lectura(st, enSes));
}
/* Devuelve { es:{v,t}, en:{v,t} }. El shell pinta el idioma activo (S.lang) y permite cambiarlo. */
function lectura(st, enSes) {
  const P = (x) => fmt(x);
  let es, en;
  if (!st) {
    es = { v: 'Analizando', t: 'Leyendo el mercado y marcando la liquidez del rango.' };
    en = { v: 'Reading', t: 'Reading the market and mapping the range liquidity.' };
  } else if (!st.esFase1) {
    es = { v: 'Temporalidad de ejecución', t: 'Estás en una temporalidad baja. La liquidez del rango se marca en 1H a 4H. Aquí se busca el desequilibrio (FVG) que deja el barrido y se entra con el stop al otro lado del extremo barrido y objetivo 1:2.' };
    en = { v: 'Execution timeframe', t: 'This is a lower timeframe. Range liquidity is mapped on the 1H to 4H chart. Here you look for the imbalance (FVG) left by the sweep and enter with the stop beyond the swept extreme and a 1:2 target.' };
  } else if (st.lado === 'short') {
    es = { v: 'Sesgo corto', t: 'El precio barrió el máximo en ' + P(st.hi) + ' y regresó dentro del rango. Se tomó liquidez por encima. Baja a 15m (5m en cripto), busca el FVG y una venta, con el stop sobre el máximo barrido y objetivo 1:2.' };
    en = { v: 'Short bias', t: 'Price swept the high at ' + P(st.hi) + ' and closed back inside the range. Liquidity was taken above. Drop to 15m (5m on crypto), find the FVG and a short, with the stop above the swept high and a 1:2 target.' };
  } else if (st.lado === 'long') {
    es = { v: 'Sesgo largo', t: 'El precio barrió el mínimo en ' + P(st.lo) + ' y regresó dentro del rango. Se tomó liquidez por debajo. Baja a 15m (5m en cripto), busca el FVG y una compra, con el stop bajo el mínimo barrido y objetivo 1:2.' };
    en = { v: 'Long bias', t: 'Price swept the low at ' + P(st.lo) + ' and closed back inside the range. Liquidity was taken below. Drop to 15m (5m on crypto), find the FVG and a long, with the stop below the swept low and a 1:2 target.' };
  } else if (st.sweepHi || st.sweepLo) {
    es = { v: 'Barrido', t: 'El precio está alcanzando ' + (st.sweepHi ? 'el máximo' : 'el mínimo') + ' del rango. Espera el rechazo, un cierre de vuelta dentro, antes de bajar de temporalidad.' };
    en = { v: 'Sweep', t: 'Price is reaching the ' + (st.sweepHi ? 'high' : 'low') + ' of the range. Wait for the rejection, a close back inside, before dropping to the lower timeframe.' };
  } else if (st.hayRango) {
    es = { v: 'Rango', t: 'Rango marcado. Máximo en ' + P(st.hi) + ' y mínimo en ' + P(st.lo) + '. A la espera de que el precio barra un lado y lo rechace.' };
    en = { v: 'Range', t: 'Range marked. High at ' + P(st.hi) + ' and low at ' + P(st.lo) + '. Waiting for price to sweep one side and reject it.' };
  } else {
    es = { v: 'Escaneo', t: 'Pásate a 1H a 4H para que la estrategia marque la liquidez del rango.' };
    en = { v: 'Scan', t: 'Switch to 1H to 4H so the strategy can mark the range liquidity.' };
  }
  if (!enSes) {
    es.t += ' Nota: ahora estamos fuera de la ventana de Londres y Nueva York.';
    en.t += ' Heads up: we are outside the London and New York session window right now.';
  }
  return { es, en };
}

/* ── nivel: punto en la vela del extremo (por TIEMPO) + línea punteada a la derecha + etiqueta.
   Evita la marca de agua y REGISTRA su rectángulo en S._lvlHit para poder arrastrarla. ── */
function nivel(g, W, H, S, price, t, etq, color, kind) {
  const serie = S.serie, chart = S.chart; if (!serie || !chart) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  let x, yP; try { x = ts.timeToCoordinate(t); yP = serie.priceToCoordinate(price); } catch (_) { return; }
  if (yP == null) return; if (x == null) x = 2;
  let x1 = W; try { x1 = ts.width() || W; } catch (_) {}
  g.save();
  g.shadowColor = color.replace('A', '.85'); g.shadowBlur = 10;   // iluminación del nivel (como Reaction Zones)
  g.strokeStyle = color.replace('A', '.7'); g.lineWidth = 1.4; g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(x, yP); g.lineTo(x1 - 2, yP); g.stroke(); g.setLineDash([]);
  g.fillStyle = color.replace('A', '1'); g.beginPath(); g.arc(x, yP, 3, 0, 6.2832); g.fill();
  g.shadowBlur = 0;
  g.font = '800 10px "IBM Plex Mono",monospace';
  const txt = fmt(price), tw = Math.max(g.measureText(txt).width, g.measureText(etq).width * 0.9), pw = tw + 20, ph = 30;
  let lx = Math.max(3, x - pw - 4), ly = Math.max(3, Math.min(H - ph - 3, yP - ph / 2));
  // Evitar la marca de agua (logo), esquina inferior izquierda: left:56 bottom:30 alto~40.
  const wmL = 44, wmR = 250, wmTop = H - 80, wmBot = H - 24;
  if (lx < wmR && lx + pw > wmL && ly < wmBot && ly + ph > wmTop) {
    const arriba = wmTop - ph - 8;
    if (arriba >= 3) ly = arriba;                    // sube la etiqueta por encima del logo
    else lx = wmR + 8;                               // si no cabe arriba, la corre a la derecha del logo
  }
  rr(g, lx, ly, pw, ph, 7); g.fillStyle = 'rgba(13,18,25,.96)'; g.fill();
  rr(g, lx + 1, ly + 1, pw - 2, ph - 2, 6); g.strokeStyle = color.replace('A', '.6'); g.lineWidth = 1.2; g.stroke();
  g.fillStyle = color.replace('A', '1'); g.font = '800 8px "Saira Condensed",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(etq, lx + 10, ly + 12);
  g.fillStyle = '#eef3f8'; g.font = '800 12px "IBM Plex Mono",monospace'; g.fillText(fmt(price), lx + 10, ly + 25);
  let _xDel = null;
  if (kind && kind[0] === 'c') {   // niveles propios: botón × para borrarlo
    const xs = lx + pw - 10, yx = ly + 9;
    g.strokeStyle = '#cfd8e2'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(xs - 3, yx - 3); g.lineTo(xs + 3, yx + 3); g.moveTo(xs + 3, yx - 3); g.lineTo(xs - 3, yx + 3); g.stroke();
    _xDel = { kind: 'x' + kind.slice(1), rect: { x: xs - 8, y: yx - 8, w: 17, h: 17 } };
  }
  const rpw = g.measureText(txt).width + 14, rph = 18, rpx = W - rpw - 3, rpy = Math.max(3, Math.min(H - rph - 3, yP - rph / 2));
  rr(g, rpx, rpy, rpw, rph, 5); g.fillStyle = color.replace('A', '1'); g.fill();
  g.fillStyle = '#0b0e12'; g.font = '800 10px "IBM Plex Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, rpx + rpw / 2, rpy + rph / 2 + .5);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.restore();
  // registro para arrastrar: la etiqueta de la izquierda es el "agarre".
  if (kind && S._lvlHit) S._lvlHit.push({ kind, rect: { x: lx, y: ly, w: pw, h: ph }, color });
  if (_xDel && S._lvlHit) S._lvlHit.push(_xDel);   // la × se empuja al FINAL: gana sobre el "agarre" en el hit-test
}

/* ── FVG (desequilibrio de 3 velas): hueco sin rellenar. Debajo del precio = alcista (verde),
   encima = bajista (rojo). Se detecta sobre la dinámica real del precio, no se inventa. ── */
let _fvg = null, _fvgAt = -1;
function detectarFVG(v) {
  const n = v.length, last = v[n - 1].close, out = { bull: [], bear: [] };
  const desde = Math.max(1, n - 90);   // solo los recientes
  for (let i = desde; i < n - 1; i++) {
    const a = v[i - 1], c = v[i + 1];
    if (a.high < c.low) {                 // hueco alcista: techo de la izquierda bajo el piso de la derecha
      const g0 = a.high, g1 = c.low; let rellenado = false;
      for (let j = i + 2; j < n; j++) if (v[j].low <= g0) { rellenado = true; break; }   // si un mínimo posterior cruzó el hueco entero, ya se rellenó
      if (!rellenado) out.bull.push({ bottom: g0, top: g1, time: v[i].time, t2: c.time });   // ancla a la vela CENTRAL (+ la de la derecha)
    } else if (a.low > c.high) {          // hueco bajista
      const g0 = c.high, g1 = a.low; let rellenado = false;
      for (let j = i + 2; j < n; j++) if (v[j].high >= g1) { rellenado = true; break; }
      if (!rellenado) out.bear.push({ bottom: g0, top: g1, time: v[i].time, t2: c.time });
    }
  }
  // clasifica por posición respecto al precio actual y limita el número para no saturar
  out.bull = out.bull.filter((z) => z.top <= last).slice(-6);
  out.bear = out.bear.filter((z) => z.bottom >= last).slice(-6);
  return out;
}
function banda(g, W, H, S, z, bull) {
  const serie = S.serie, chart = S.chart; let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  let xc, x2, yT, yB, x1 = W; try { xc = ts.timeToCoordinate(z.time); x2 = ts.timeToCoordinate(z.t2); yT = serie.priceToCoordinate(z.top); yB = serie.priceToCoordinate(z.bottom); x1 = ts.width() || W; } catch (_) { return; }
  if (yT == null || yB == null) return; if (xc == null) xc = 2;
  const paso = (x2 != null && x2 > xc) ? (x2 - xc) : 6;
  const start = Math.max(0, xc + paso * 0.6);   // arranca a la DERECHA de la vela central para que no se tape tras su cuerpo
  const fin = x1 - 2; if (fin <= start) return;
  const y = Math.min(yT, yB), h = Math.max(2, Math.abs(yB - yT)), rgb = bull ? '46,232,106' : '255,91,110';
  g.save();
  // relleno con iluminación (degradado vertical + resplandor), como las zonas de Reaction Zones
  let grad; try { grad = g.createLinearGradient(0, y, 0, y + h); grad.addColorStop(0, `rgba(${rgb},.05)`); grad.addColorStop(.5, `rgba(${rgb},.24)`); grad.addColorStop(1, `rgba(${rgb},.05)`); } catch (_) { grad = `rgba(${rgb},.18)`; }
  g.shadowColor = `rgba(${rgb},.5)`; g.shadowBlur = 12;   // iluminación suave
  g.fillStyle = grad; g.fillRect(start, y, fin - start, h);
  g.shadowBlur = 0;
  g.strokeStyle = `rgba(${rgb},.6)`; g.lineWidth = 1; g.beginPath(); g.moveTo(start, y); g.lineTo(fin, y); g.moveTo(start, y + h); g.lineTo(fin, y + h); g.stroke();
  g.fillStyle = `rgba(${rgb},1)`; g.font = '800 8px "Saira Condensed",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('FVG', start + 4, y + h / 2);
  g.textBaseline = 'alphabetic'; g.restore();
}
function dibujarFVG(g, W, H, S) {
  if (!_fvg) return;
  _fvg.bull.forEach((z) => banda(g, W, H, S, z, true));
  _fvg.bear.forEach((z) => banda(g, W, H, S, z, false));
}

function dibujar(g, W, H, S) {
  if (!S.velas || !S.velas.length || !S.chart || !S.serie) return;
  if (S._fetchAt !== _at) { _at = S._fetchAt; ST = evaluar(S); confirmaciones(ST); narrar(ST); }
  else if (S._lvlDirty) { ST = evaluar(S); confirmaciones(ST); narrar(ST); S._lvlDirty = false; }   // el usuario movió/añadió un nivel: recalcula sin esperar velas
  if (S.showFvg && (_fvg == null || S._fetchAt !== _fvgAt)) { _fvgAt = S._fetchAt; try { _fvg = detectarFVG(S.velas); } catch (_) { _fvg = null; } }
  S._lvlHit = [];
  const ROJO = 'rgba(255,91,110,A)', VERDE = 'rgba(46,232,106,A)';
  if (S.showFvg) { try { dibujarFVG(g, W, H, S); } catch (_) {} }   // bandas FVG debajo de los niveles
  if (ST && ST.esFase1 && ST.hi != null) nivel(g, W, H, S, ST.hi, ST.hiTime, 'LIQUIDITY', ROJO, 'hi');
  if (ST && ST.esFase1 && ST.lo != null) nivel(g, W, H, S, ST.lo, ST.loTime, 'LIQUIDITY', VERDE, 'lo');
  // niveles propios del usuario (máx rojo arriba / mín verde abajo): SIEMPRE se dibujan, aunque ST sea nulo.
  (S.custom || []).forEach((c, i) => nivel(g, W, H, S, c.price, c.time, c.side === 'max' ? 'MAX' : 'MIN', c.side === 'max' ? ROJO : VERDE, 'c' + i));
}
