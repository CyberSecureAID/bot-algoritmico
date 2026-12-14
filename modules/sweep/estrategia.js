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

import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';   // para saber si hay posición proyectada (confirmaciones)

let API = null, _at = -1, ST = null;

export function iniciar(api) {
  API = api;
  if (API && API.registrar) API.registrar(dibujar);
  // expone la detección de FVG al shell, para proyectar operaciones (Single/Double) sobre los desequilibrios
  if (API && API.S) API.S._fvgFn = (v) => { try { return detectarFVG(v); } catch (_) { return { bull: [], bear: [] }; } };
}

function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function dec(p) { const a = Math.abs(p); return a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.1 ? 5 : 6; }
function fmt(p) { return p.toLocaleString('en-US', { minimumFractionDigits: dec(p), maximumFractionDigits: dec(p) }); }

/* ── evaluar: el máximo y el mínimo del rango. REGLA CLAVE: en TF alta (1H-4H) se calculan y se CONGELAN
   (S.nivFijo); en TF menor NO se recalculan, se usan los congelados, para que el mismo máx/mín marcado en
   1H se mantenga EXACTO al bajar a 5m/15m (no cambia, no desaparece). El arrastre del usuario siempre manda.
   El barrido/rechazo se mide SIEMPRE contra el nivel activo (congelado incluido). ── */
function evaluar(S) {
  const v = S.velas; if (!v || v.length < 20) return null;
  const n = v.length, tf = S.tf, last = v[n - 1];
  const esFase1 = ['4h', '3h', '2h', '1h'].indexOf(tf) >= 0;
  let hi, lo, hiTime, loTime;
  if (esFase1 || !S.nivFijo) {
    // TF alta (o aún no hay nivel): extremos REALES del tramo. Se CONGELAN para las TF menores.
    const lb = Math.min(n, 80), ini = n - lb;
    let hiB = -Infinity, loB = Infinity, iHi = ini, iLo = ini;
    for (let i = ini; i < n; i++) { if (v[i].high > hiB) { hiB = v[i].high; iHi = i; } if (v[i].low < loB) { loB = v[i].low; iLo = i; } }
    hi = hiB; lo = loB; hiTime = v[iHi].time; loTime = v[iLo].time;
    S.nivFijo = { hi, lo, hiTime, loTime };   // TF alta recalcula cada vez; TF menor se queda con esto
  } else {
    // TF menor: usa el nivel CONGELADO de la TF alta (no se recalcula, no desaparece)
    const f = S.nivFijo; hi = f.hi; lo = f.lo; hiTime = f.hiTime; loTime = f.loTime;
  }
  // El arrastre del usuario SIEMPRE manda, en cualquier TF
  const ov = S.nivOver || {};
  if (ov.hi) { hi = ov.hi.price; if (ov.hi.time != null) hiTime = ov.hi.time; }
  if (ov.lo) { lo = ov.lo.price; if (ov.lo.time != null) loTime = ov.lo.time; }
  // Barrido + rechazo RELATIVO al nivel activo: una mecha reciente lo atraviesa y el cierre vuelve dentro.
  const lb2 = Math.min(n, 6); let recHi = -Infinity, recLo = Infinity;
  for (let i = Math.max(0, n - lb2); i < n; i++) { if (v[i].high > recHi) recHi = v[i].high; if (v[i].low < recLo) recLo = v[i].low; }
  const sweepHi = (recHi > hi) && (last.close < hi);
  const sweepLo = (recLo < lo) && (last.close > lo);
  return { esFase1, hayRango: true, hi, lo, hiTime, loTime, sweepHi, sweepLo, rechazoHi: sweepHi, rechazoLo: sweepLo, lado: sweepHi ? 'short' : sweepLo ? 'long' : null };
}

function confirmaciones(st) {
  if (!API || !API.marcar) return;
  const S = API.S || {};
  // 1) Liquidez marcada (el máx/mín existe; se mantiene en toda temporalidad)
  API.marcar('liq', !!(st && st.hi != null));
  // 2) Ventana de sesión (Londres / Nueva York)
  API.marcar('ses', !!(API.enSesion ? API.enSesion() : false));
  // 3) Barrido de liquidez y 4) cambio de estructura (rechazo de vuelta al rango)
  API.marcar('sweep', !!(st && (st.sweepHi || st.sweepLo)));
  API.marcar('bos', !!(st && (st.rechazoHi || st.rechazoLo)));
  // 5) Desequilibrio (FVG) en el lado del setup
  let fvgOk = false;
  try { const f = detectarFVG(S.velas || []); if (st && st.lado === 'short') fvgOk = f.bear.length > 0; else if (st && st.lado === 'long') fvgOk = f.bull.length > 0; else fvgOk = (f.bull.length + f.bear.length) > 0; } catch (_) {}
  API.marcar('fvg', fvgOk);
  // 6) Entrada 1:2 proyectada (hay una posición larga/corta en la gráfica)
  const pos = (NIV.dibujos || []).filter((d) => d.tipo === 'poslarga' || d.tipo === 'poscorta');
  API.marcar('entry', pos.length > 0);
  // 7) Take profit alcanzado (el precio llegó al objetivo de alguna posición)
  let tpOk = false; const px = (S.velas && S.velas.length) ? S.velas[S.velas.length - 1].close : null;
  if (px != null) for (const d of pos) { if (d.pTarget == null) continue; if (d.tipo === 'poslarga' && px >= d.pTarget) tpOk = true; if (d.tipo === 'poscorta' && px <= d.pTarget) tpOk = true; }
  API.marcar('tp', tpOk);
}

/* ── analista: lectura en vivo BILINGÜE (es/en), profesional y sin guiones largos ── */
function narrar(st) {
  if (!API || !API.analista) return;
  const enSes = API.enSesion ? API.enSesion() : false;
  API.analista(lectura(st, enSes));
}
/* Devuelve { es:{v,lead,steps[],risk}, en:{...} }. El shell pinta el idioma activo (S.lang).
   Lectura de profesional: estado claro + pasos numerados + invalidación. */
function lectura(st, enSes) {
  const P = (x) => fmt(x);
  let es, en;
  if (!st) {
    es = { v: 'Analizando', lead: 'Leyendo el precio y marcando la liquidez del rango.', steps: [], risk: '' };
    en = { v: 'Reading', lead: 'Reading price and mapping the range liquidity.', steps: [], risk: '' };
  } else if (st.lado === 'short') {
    es = { v: 'Entrada corta', lead: 'El máximo en ' + P(st.hi) + ' fue barrido y el precio rechazó de vuelta al rango. Se tomó la liquidez de arriba.', steps: ['Baja a 15m (5m en cripto).', 'Marca el FVG (desequilibrio de 3 velas) que dejó la caída.', 'Vende en el retroceso hacia ese FVG.', 'Stop justo encima del máximo barrido (' + P(st.hi) + '); objetivo a 1:2.'], risk: 'Se invalida si el precio vuelve a cerrar por encima de ' + P(st.hi) + '.' };
    en = { v: 'Short entry', lead: 'The high at ' + P(st.hi) + ' was swept and price rejected back into the range. Liquidity above was taken.', steps: ['Drop to 15m (5m on crypto).', 'Mark the FVG (3-candle imbalance) left by the drop.', 'Sell on the retrace into that FVG.', 'Stop just above the swept high (' + P(st.hi) + '); target at 1:2.'], risk: 'Invalid if price closes back above ' + P(st.hi) + '.' };
  } else if (st.lado === 'long') {
    es = { v: 'Entrada larga', lead: 'El mínimo en ' + P(st.lo) + ' fue barrido y el precio rechazó de vuelta al rango. Se tomó la liquidez de abajo.', steps: ['Baja a 15m (5m en cripto).', 'Marca el FVG (desequilibrio de 3 velas) que dejó el impulso.', 'Compra en el retroceso hacia ese FVG.', 'Stop justo debajo del mínimo barrido (' + P(st.lo) + '); objetivo a 1:2.'], risk: 'Se invalida si el precio vuelve a cerrar por debajo de ' + P(st.lo) + '.' };
    en = { v: 'Long entry', lead: 'The low at ' + P(st.lo) + ' was swept and price rejected back into the range. Liquidity below was taken.', steps: ['Drop to 15m (5m on crypto).', 'Mark the FVG (3-candle imbalance) left by the push.', 'Buy on the retrace into that FVG.', 'Stop just below the swept low (' + P(st.lo) + '); target at 1:2.'], risk: 'Invalid if price closes back below ' + P(st.lo) + '.' };
  } else if (st.sweepHi || st.sweepLo) {
    const lvl = st.sweepHi ? P(st.hi) : P(st.lo);
    es = { v: 'Barrido en curso', lead: 'El precio está tomando ' + (st.sweepHi ? 'el máximo' : 'el mínimo') + ' del rango en ' + lvl + '. Esto es la caza de liquidez, no la entrada.', steps: ['No hagas nada todavía: una mecha más allá del nivel no basta.', 'Espera un cierre de vuelta dentro del rango que confirme el rechazo.', 'Solo entonces baja a 15m (5m en cripto) a buscar la entrada.'], risk: 'Si el precio cierra y se mantiene más allá del nivel, el rango se rompió: a un lado.' };
    en = { v: 'Sweep in progress', lead: 'Price is taking the ' + (st.sweepHi ? 'high' : 'low') + ' of the range at ' + lvl + '. This is the liquidity grab, not the entry.', steps: ['Do nothing yet: a wick beyond the level is not enough.', 'Wait for a close back inside the range to confirm the rejection.', 'Only then drop to 15m (5m on crypto) to hunt the entry.'], risk: 'If price closes and holds beyond the level, the range broke: stand aside.' };
  } else if (!st.esFase1) {
    // TF de ejecución SIN setup todavía: los niveles de la TF alta SIGUEN marcados aquí (congelados).
    es = { v: 'Temporalidad de ejecución', lead: 'Estás en la temporalidad de ejecución. El máximo (' + P(st.hi) + ') y el mínimo (' + P(st.lo) + ') de 1H a 4H se mantienen marcados aquí: esa es tu liquidez de referencia.', steps: ['Espera a que el precio barra uno de esos niveles y cierre de vuelta dentro.', 'Marca el FVG que deje ese movimiento.', 'Entra en el retroceso al FVG, con stop al otro lado del nivel barrido y objetivo 1:2.'], risk: 'Sin barrido de la liquidez marcada no hay entrada: es solo ruido.' };
    en = { v: 'Execution timeframe', lead: 'You are on the execution timeframe. The 1H to 4H high (' + P(st.hi) + ') and low (' + P(st.lo) + ') stay marked here: that is your reference liquidity.', steps: ['Wait for price to sweep one of those levels and close back inside.', 'Mark the FVG that move leaves behind.', 'Enter on the retrace into the FVG, stop beyond the swept level, 1:2 target.'], risk: 'Without a sweep of the marked liquidity there is no entry: it is just noise.' };
  } else if (st.hayRango) {
    es = { v: 'Rango marcado', lead: 'El rango de liquidez de 1H a 4H está fijado: máximo ' + P(st.hi) + ', mínimo ' + P(st.lo) + '. El precio está dentro.', steps: ['Vigila los dos extremos: ahí está la liquidez en reposo.', 'Espera a que el precio ATRAVIESE un extremo (el barrido), no que solo lo toque.', 'La señal válida es una vela que cierre de vuelta DENTRO del rango tras el barrido.'], risk: 'Sin operación mientras el precio esté a mitad del rango. Aquí la paciencia es la ventaja.' };
    en = { v: 'Range mapped', lead: 'The 1H to 4H liquidity range is set: high ' + P(st.hi) + ', low ' + P(st.lo) + '. Price is inside it.', steps: ['Watch both edges: that is where resting liquidity sits.', 'Wait for price to push THROUGH an edge (the sweep), not just tag it.', 'The valid signal is a candle closing back INSIDE the range after the sweep.'], risk: 'No trade while price sits mid-range. Patience here is the edge.' };
  } else {
    es = { v: 'Escaneando', lead: 'Aún no hay estructura suficiente para marcar el rango.', steps: ['Ponte en 1H o 4H para que se forme el máximo y el mínimo.', 'Dale tiempo a que construya un extremo claro arriba y abajo.'], risk: '' };
    en = { v: 'Scanning', lead: 'Not enough structure yet to mark the range.', steps: ['Switch to 1H or 4H so the range high and low can form.', 'Give it time to build a clear high and low.'], risk: '' };
  }
  if (!enSes) {
    es.lead += ' Ahora estamos fuera de la ventana de Londres y Nueva York: menos probabilidad de un barrido limpio.';
    en.lead += ' We are outside the London and New York window right now: a clean sweep is less likely.';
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
  // relleno con degradado vertical
  let grad; try { grad = g.createLinearGradient(0, y, 0, y + h); grad.addColorStop(0, `rgba(${rgb},.06)`); grad.addColorStop(.5, `rgba(${rgb},.28)`); grad.addColorStop(1, `rgba(${rgb},.06)`); } catch (_) { grad = `rgba(${rgb},.2)`; }
  g.fillStyle = grad; g.fillRect(start, y, fin - start, h);
  // Resplandor SUTIL y fluido reciclado de Reaction Zones (latido lento), nada de neón agresivo.
  const pulso = 0.5 + 0.5 * Math.sin(Date.now() / 420);
  g.shadowColor = `rgba(${rgb},${(0.28 + 0.22 * pulso).toFixed(3)})`; g.shadowBlur = 4 + 5 * pulso;
  g.strokeStyle = `rgba(${rgb},${(0.4 + 0.22 * pulso).toFixed(3)})`; g.lineWidth = 1;
  g.beginPath(); g.moveTo(start, y); g.lineTo(fin, y); g.moveTo(start, y + h); g.lineTo(fin, y + h); g.stroke();
  g.shadowBlur = 0;
  g.fillStyle = `rgba(${rgb},.9)`; g.font = '800 8px "Saira Condensed",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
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
  if (S._fetchAt !== _at) { _at = S._fetchAt; ST = evaluar(S); confirmaciones(ST); narrar(ST); S._ST = ST; }
  else if (S._lvlDirty) { ST = evaluar(S); confirmaciones(ST); narrar(ST); S._lvlDirty = false; S._ST = ST; }   // el usuario movió/añadió un nivel: recalcula sin esperar velas
  if (S.showFvg && (_fvg == null || S._fetchAt !== _fvgAt)) { _fvgAt = S._fetchAt; try { _fvg = detectarFVG(S.velas); } catch (_) { _fvg = null; } }
  S._lvlHit = [];
  const ROJO = 'rgba(255,91,110,A)', VERDE = 'rgba(46,232,106,A)';
  if (S.showFvg) { try { dibujarFVG(g, W, H, S); } catch (_) {} }   // bandas FVG debajo de los niveles
  // Los niveles de liquidez se dibujan en TODA temporalidad (en TF menor son los CONGELADOS de la TF alta).
  if (ST && ST.hi != null) nivel(g, W, H, S, ST.hi, ST.hiTime, 'LIQUIDITY', ROJO, 'hi');
  if (ST && ST.lo != null) nivel(g, W, H, S, ST.lo, ST.loTime, 'LIQUIDITY', VERDE, 'lo');
  // (Los máx/mín que añade el usuario son ahora líneas REALES del sistema universal: las dibuja y edita la
  //  barra compartida, no este módulo. Aquí solo se pintan los niveles DETECTADOS por la estrategia.)
}
