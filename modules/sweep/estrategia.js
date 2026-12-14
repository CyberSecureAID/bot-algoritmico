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

/* ── Tendencia simple (EMA20 + pendiente de la media) para que el analista hable con criterio. ── */
function tendencia(v) {
  const n = (v || []).length; if (n < 25) return 'lateral';
  let k = 2 / 21, e = v[n - 20].close; for (let i = n - 19; i < n; i++) e = v[i].close * k + e * (1 - k);
  const sma = (off) => { let s = 0; for (let i = n - 20 - off; i < n - off; i++) s += v[i].close; return s / 20; };
  const now = sma(0), prev = sma(10), last = v[n - 1].close;
  if (last > e && now > prev) return 'alcista';
  if (last < e && now < prev) return 'bajista';
  return 'lateral';
}

/* ── analista: COACH de trading en vivo, bilingüe. Reacciona a FVG, tendencia y a las herramientas que usa
   el usuario (indicador / línea de tendencia). Da indicaciones claras: activar FVG, lado por tendencia,
   FVG grandes, stop un poco por fuera del borde, take profit 1:2. ── */
function narrar(st) {
  if (!API || !API.analista) return;
  const S = API.S || {};
  const enSes = API.enSesion ? API.enSesion() : false;
  let fvg = { bull: [], bear: [] }; try { fvg = detectarFVG(S.velas || []); } catch (_) {}
  const tend = tendencia(S.velas || []); S._tend = tend;   // expone la tendencia para el botón "Muéstrame"
  const esEUR = !!(S.activo && S.activo.id === 'EUR'), esFase1 = ['1h', '2h', '3h', '4h'].indexOf(S.tf) >= 0;
  const ctx = {
    showFvg: !!S.showFvg, tend: tend,
    nBull: fvg.bull.length, nBear: fvg.bear.length,
    indic: !!(S._capa && S._capa.hayActivos && S._capa.hayActivos()),
    lineaTend: (NIV.dibujos || []).some((d) => d.tipo === 'linea' || d.tipo === 'canal'),
    offStrat: !(esEUR && esFase1)   // fuera de la estrategia: cripto, otra divisa o TF que no es 1H-4H
  };
  API.analista(lectura(st, enSes, ctx));
}

function lectura(st, enSes, ctx) {
  ctx = ctx || {};
  const P = (x) => fmt(x);
  const T = ctx.tend || 'lateral';
  const trendEs = T === 'alcista' ? 'alcista' : T === 'bajista' ? 'bajista' : 'lateral';
  const trendEn = T === 'alcista' ? 'bullish' : T === 'bajista' ? 'bearish' : 'ranging';
  // Nota reactiva a las herramientas que el usuario tiene puestas.
  const herrEs = ctx.indic ? ' Veo que tienes un indicador activo: úsalo para confirmar la dirección.' : ctx.lineaTend ? ' Veo tu línea de tendencia: deja que su inclinación confirme el sesgo.' : '';
  const herrEn = ctx.indic ? ' I can see you have an indicator on: use it to confirm the direction.' : ctx.lineaTend ? ' I can see your trend line: let its slope confirm the bias.' : '';
  // Guía de FVG según la tendencia (indicaciones claras, como pidió el usuario).
  const guiaEs = () => {
    if (!ctx.showFvg) return ['Activa el botón de FVG: te marca los desequilibrios, que son tus zonas de entrada.', 'Determina la tendencia con la línea de tendencia o una media móvil.'];
    const s = ['Fíjate en los FVG más GRANDES: son los que dan mejor oportunidad.'];
    if (T === 'bajista') s.push('La tendencia es bajista: busca FVG ROJOS (encima del precio) para entrar en SHORT.');
    else if (T === 'alcista') s.push('La tendencia es alcista: busca FVG VERDES (debajo del precio) para entrar en LONG.');
    else s.push('La tendencia está lateral: espera a que se defina, o confírmala con la línea de tendencia o una media móvil.');
    s.push('Coloca el stop un poco por FUERA del borde del FVG (no justo en la línea) y el take profit a 1:2.');
    return s;
  };
  const guiaEn = () => {
    if (!ctx.showFvg) return ['Turn on the FVG button: it marks the imbalances, which are your entry zones.', 'Read the trend with the trend-line tool or a moving average.'];
    const s = ['Look at the BIGGER FVGs: those give the better opportunity.'];
    if (T === 'bajista') s.push('Trend is bearish: hunt RED FVGs (above price) to go SHORT.');
    else if (T === 'alcista') s.push('Trend is bullish: hunt GREEN FVGs (below price) to go LONG.');
    else s.push('Trend is ranging: wait for it to pick a side, or confirm with the trend-line tool or a moving average.');
    s.push('Put the stop a little OUTSIDE the FVG edge (not right on the line) and take profit at 1:2.');
    return s;
  };
  let es, en;
  if (!st) {
    es = { v: 'Analizando', lead: 'Leyendo el precio y marcando la liquidez del rango.' + herrEs, steps: guiaEs(), risk: '' };
    en = { v: 'Reading', lead: 'Reading price and mapping the range liquidity.' + herrEn, steps: guiaEn(), risk: '' };
  } else if (st.lado === 'short') {
    es = { v: 'Entrada corta', lead: 'El máximo en ' + P(st.hi) + ' fue barrido y el precio rechazó al rango: se tomó la liquidez de arriba. Tendencia ' + trendEs + '.' + herrEs, steps: ['Baja a 15m (5m en cripto) y activa FVG si no lo tienes.', 'Busca el FVG ROJO más grande que dejó la caída.', 'Vende en el retroceso a ese FVG; stop un poco por encima de ' + P(st.hi) + ', objetivo 1:2.'], risk: 'Se invalida si el precio cierra de nuevo por encima de ' + P(st.hi) + '.' };
    en = { v: 'Short entry', lead: 'The high at ' + P(st.hi) + ' was swept and price rejected back in: liquidity above was taken. Trend ' + trendEn + '.' + herrEn, steps: ['Drop to 15m (5m on crypto) and turn on FVG if it is off.', 'Find the biggest RED FVG the drop left behind.', 'Sell on the retrace into it; stop a touch above ' + P(st.hi) + ', target 1:2.'], risk: 'Invalid if price closes back above ' + P(st.hi) + '.' };
  } else if (st.lado === 'long') {
    es = { v: 'Entrada larga', lead: 'El mínimo en ' + P(st.lo) + ' fue barrido y el precio rechazó al rango: se tomó la liquidez de abajo. Tendencia ' + trendEs + '.' + herrEs, steps: ['Baja a 15m (5m en cripto) y activa FVG si no lo tienes.', 'Busca el FVG VERDE más grande que dejó el impulso.', 'Compra en el retroceso a ese FVG; stop un poco por debajo de ' + P(st.lo) + ', objetivo 1:2.'], risk: 'Se invalida si el precio cierra de nuevo por debajo de ' + P(st.lo) + '.' };
    en = { v: 'Long entry', lead: 'The low at ' + P(st.lo) + ' was swept and price rejected back in: liquidity below was taken. Trend ' + trendEn + '.' + herrEn, steps: ['Drop to 15m (5m on crypto) and turn on FVG if it is off.', 'Find the biggest GREEN FVG the push left behind.', 'Buy on the retrace into it; stop a touch below ' + P(st.lo) + ', target 1:2.'], risk: 'Invalid if price closes back below ' + P(st.lo) + '.' };
  } else if (st.sweepHi || st.sweepLo) {
    const lvl = st.sweepHi ? P(st.hi) : P(st.lo);
    es = { v: 'Barrido en curso', lead: 'El precio está tomando ' + (st.sweepHi ? 'el máximo' : 'el mínimo') + ' en ' + lvl + '. Esto es caza de liquidez, aún no es la entrada.' + herrEs, steps: ['Espera el cierre de vuelta dentro del rango que confirme el rechazo.'].concat(guiaEs()), risk: 'Si el precio cierra y se mantiene más allá del nivel, el rango se rompió: a un lado.' };
    en = { v: 'Sweep in progress', lead: 'Price is taking the ' + (st.sweepHi ? 'high' : 'low') + ' at ' + lvl + '. This is the liquidity grab, not the entry yet.' + herrEn, steps: ['Wait for the close back inside the range that confirms the rejection.'].concat(guiaEn()), risk: 'If price closes and holds beyond the level, the range broke: stand aside.' };
  } else if (ctx.offStrat) {
    // FUERA de la estrategia (cripto, otra divisa o TF que no es 1H-4H): no se fuerza la estrategia; se guía
    // a operar FVG a favor de la tendencia. Pulsa "Muéstrame" y te marco la mejor entrada al momento.
    es = { v: trendEs === 'alcista' ? 'Sesgo alcista' : trendEs === 'bajista' ? 'Sesgo bajista' : 'Fuera de estrategia', lead: 'Esta no es la temporalidad/activo ideal de la estrategia (va mejor en EUR/USD de 1H a 4H). Pero si quieres operar aquí, hazlo A FAVOR de la tendencia, que se ve ' + trendEs + '.' + herrEs, steps: guiaEs().concat(['O pulsa "Muéstrame" y te marco la mejor entrada en la gráfica.']), risk: 'Arriesga solo lo que estés dispuesto a perder; nada de esto garantiza beneficio.' };
    en = { v: trendEn === 'bullish' ? 'Bullish bias' : trendEn === 'bearish' ? 'Bearish bias' : 'Off-strategy', lead: 'This is not the strategy’s ideal timeframe/pair (it works best on EUR/USD, 1H to 4H). But if you want to trade here, do it WITH the trend, which looks ' + trendEn + '.' + herrEn, steps: guiaEn().concat(['Or press “Show me” and I will mark the best entry on the chart.']), risk: 'Risk only what you can afford to lose; none of this guarantees profit.' };
  } else {
    const leadEs = (st.hayRango ? 'Rango marcado: máximo ' + P(st.hi) + ', mínimo ' + P(st.lo) + '. ' : '') + 'La tendencia se ve ' + trendEs + '.' + herrEs;
    const leadEn = (st.hayRango ? 'Range mapped: high ' + P(st.hi) + ', low ' + P(st.lo) + '. ' : '') + 'The trend looks ' + trendEn + '.' + herrEn;
    es = { v: trendEs === 'alcista' ? 'Sesgo alcista' : trendEs === 'bajista' ? 'Sesgo bajista' : 'Rango', lead: leadEs, steps: guiaEs(), risk: 'Opera a favor de la tendencia y dentro de la ventana de sesión; sin barrido no hay entrada.' };
    en = { v: trendEn === 'bullish' ? 'Bullish bias' : trendEn === 'bearish' ? 'Bearish bias' : 'Range', lead: leadEn, steps: guiaEn(), risk: 'Trade with the trend and inside the session window; no sweep, no entry.' };
  }
  if (!enSes) {
    es.lead += ' Ahora estamos fuera de la ventana de Londres y Nueva York: menos probabilidad de un barrido limpio.';
    en.lead += ' We are outside the London and New York window right now: a clean sweep is less likely.';
  }
  return { es, en };
}

/* ── nivel: la línea CLÁSICA de máx/mín (punteada + etiqueta a la izquierda + precio en el eje derecho).
   Mismo look de siempre. Acepta estilo por nivel (color, grosor, animación) y estado "seleccionado".
   Registra su rectángulo en S._lvlHit para arrastrar y para abrir su barra de ajustes. ── */
function _h2r(hex) { const n = parseInt(String(hex || '#ff5b6e').replace('#', ''), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); }
function nivel(g, W, H, S, price, t, etq, hex, kind, opts) {
  const serie = S.serie, chart = S.chart; if (!serie || !chart) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  let x, yP; try { x = ts.timeToCoordinate(t); yP = serie.priceToCoordinate(price); } catch (_) { return; }
  if (yP == null) return; if (x == null) x = 2;
  let x1 = W; try { x1 = ts.width() || W; } catch (_) {}
  opts = opts || {};
  const rgb = _h2r(hex), grosor = opts.grosor || 1.4, anim = opts.anim !== false, sel = !!opts.sel;
  g.save();
  if (anim) { const pulso = 0.5 + 0.5 * Math.sin(Date.now() / 520); g.shadowColor = `rgba(${rgb},${(0.5 + 0.35 * pulso).toFixed(3)})`; g.shadowBlur = 6 + 7 * pulso; }
  else { g.shadowColor = `rgba(${rgb},.5)`; g.shadowBlur = 6; }
  g.strokeStyle = `rgba(${rgb},.75)`; g.lineWidth = grosor; g.setLineDash([3, 4]);
  g.beginPath(); g.moveTo(x, yP); g.lineTo(x1 - 2, yP); g.stroke(); g.setLineDash([]);
  g.fillStyle = `rgba(${rgb},1)`; g.beginPath(); g.arc(x, yP, 3, 0, 6.2832); g.fill();
  g.shadowBlur = 0;
  g.font = '800 10px "IBM Plex Mono",monospace';
  const txt = fmt(price), tw = Math.max(g.measureText(txt).width, g.measureText(etq).width * 0.9), pw = tw + 20, ph = 30;
  const plotBot = H - 28;   // por encima del eje de fechas
  const fueraArriba = yP < 8, fueraAbajo = yP > plotBot - 2;   // precio fuera del rango visible
  let lx, ly;
  if (fueraArriba || fueraAbajo) {
    // Nivel fuera de la ventana visible: la etiqueta va PEGADA A LA DERECHA (antes del eje), arriba o abajo,
    // no colapsada en la esquina superior izquierda (ese era el bug). Así se sigue viendo bien.
    lx = Math.max(3, x1 - pw - 10);
    ly = fueraAbajo ? (plotBot - ph - 2) : 6;
  } else {
    lx = Math.max(3, x - pw - 4); ly = Math.max(3, Math.min(plotBot - ph - 2, yP - ph / 2));
    // Evitar la marca de agua (logo), esquina inferior izquierda.
    const wmL = 44, wmR = 250, wmTop = H - 80, wmBot = H - 24;
    if (lx < wmR && lx + pw > wmL && ly < wmBot && ly + ph > wmTop) { const arriba = wmTop - ph - 8; if (arriba >= 3) ly = arriba; else lx = wmR + 8; }
  }
  rr(g, lx, ly, pw, ph, 7); g.fillStyle = 'rgba(13,18,25,.96)'; g.fill();
  rr(g, lx + 1, ly + 1, pw - 2, ph - 2, 6); g.strokeStyle = sel ? '#ffffff' : `rgba(${rgb},.6)`; g.lineWidth = sel ? 1.8 : 1.2; g.stroke();
  g.fillStyle = `rgba(${rgb},1)`; g.font = '800 8px "Saira Condensed",sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(etq, lx + 10, ly + 12);
  g.fillStyle = '#eef3f8'; g.font = '800 12px "IBM Plex Mono",monospace'; g.fillText(fmt(price), lx + 10, ly + 25);
  const rpw = g.measureText(txt).width + 14, rph = 18, rpx = W - rpw - 3, rpy = Math.max(3, Math.min(H - rph - 3, yP - rph / 2));
  rr(g, rpx, rpy, rpw, rph, 5); g.fillStyle = `rgba(${rgb},1)`; g.fill();
  g.fillStyle = '#0b0e12'; g.font = '800 10px "IBM Plex Mono",monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, rpx + rpw / 2, rpy + rph / 2 + .5);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.restore();
  // Registro para arrastrar / seleccionar: la etiqueta de la izquierda es el "agarre".
  if (kind && S._lvlHit) S._lvlHit.push({ kind, rect: { x: lx, y: ly, w: pw, h: ph }, color: hex, price, time: t });
}

/* ── FVG (desequilibrio de 3 velas): hueco sin rellenar. Debajo del precio = alcista (verde),
   encima = bajista (rojo). Se detecta sobre la dinámica real del precio, no se inventa. ── */
let _fvg = null, _fvgAt = -1, _fvgLast = null;
/* MITIGACIÓN: un FVG se QUITA cuando el precio lo ATRAVIESA y SIGUE DE LARGO (una vela CIERRA más allá del
   borde lejano), no cuando solo lo toca. Alcista roto si cierra por debajo del fondo; bajista roto si cierra
   por encima del techo. Así deja de hacer ruido en cuanto el precio ya no lo va a respetar. */
function detectarFVG(v) {
  const n = v.length, out = { bull: [], bear: [] };
  const desde = Math.max(1, n - 90);   // solo los recientes
  for (let i = desde; i < n - 1; i++) {
    const a = v[i - 1], c = v[i + 1];
    if (a.high < c.low) {                 // hueco alcista (gap up): [fondo=a.high, techo=c.low]
      const g0 = a.high, g1 = c.low; let roto = false;
      for (let j = i + 2; j < n; j++) if (v[j].close < g0) { roto = true; break; }   // cerró por DEBAJO del fondo = atravesado
      if (!roto) out.bull.push({ bottom: g0, top: g1, time: v[i].time, t2: c.time });
    } else if (a.low > c.high) {          // hueco bajista (gap down): [fondo=c.high, techo=a.low]
      const g0 = c.high, g1 = a.low; let roto = false;
      for (let j = i + 2; j < n; j++) if (v[j].close > g1) { roto = true; break; }   // cerró por ENCIMA del techo = atravesado
      if (!roto) out.bear.push({ bottom: g0, top: g1, time: v[i].time, t2: c.time });
    }
  }
  return { bull: out.bull.slice(-6), bear: out.bear.slice(-6) };   // los más recientes, sin saturar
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
  if (S.showFvg) {   // recalcula en VIVO: al cerrar/actualizar la vela, los FVG atravesados se quitan al momento
    const vv = S.velas, lst = vv[vv.length - 1];
    if (_fvg == null || S._fetchAt !== _fvgAt || !_fvgLast || _fvgLast.t !== lst.time || _fvgLast.c !== lst.close) {
      _fvgAt = S._fetchAt; _fvgLast = { t: lst.time, c: lst.close };
      try { _fvg = detectarFVG(vv); } catch (_) { _fvg = null; }
    }
  } else { _fvg = null; _fvgLast = null; }
  S._lvlHit = [];
  if (S.showFvg) { try { dibujarFVG(g, W, H, S); } catch (_) {} }   // bandas FVG debajo de los niveles
  // Niveles de liquidez (clásicos), en TODA temporalidad. Estilo por nivel + estado seleccionado + ocultar.
  const est = S.nivEstilo || {}, estH = est.hi || {}, estL = est.lo || {}, hide = S.nivHide || {};
  if (ST && ST.hi != null && !hide.hi) nivel(g, W, H, S, ST.hi, ST.hiTime, 'LIQUIDITY', estH.color || '#ff5b6e', 'hi', { grosor: estH.grosor, anim: estH.anim, sel: S.nivSel === 'hi' });
  if (ST && ST.lo != null && !hide.lo) nivel(g, W, H, S, ST.lo, ST.loTime, 'LIQUIDITY', estL.color || '#2ee86a', 'lo', { grosor: estL.grosor, anim: estL.anim, sel: S.nivSel === 'lo' });
  // Niveles que AÑADE el usuario: misma línea clásica, cada uno con su color/grosor/animación.
  (S.nivCustom || []).forEach((c) => nivel(g, W, H, S, c.price, c.time, 'LEVEL', c.color, c.id, { grosor: c.grosor, anim: c.anim, sel: S.nivSel === c.id }));
}
