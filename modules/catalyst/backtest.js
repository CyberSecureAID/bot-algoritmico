/* backtest.js — Backtest de la estrategia "Rebote en punto medio" de Catalyst con el MISMO motor
 * de produccion (estrategia-rebote.js) sobre velas REALES de Binance (spot, via feed-shim).
 *
 * Que hace: por cada moneda baja el historico de 1D, 1h y 15m, recorre la hora vela a vela
 * reconstruyendo EXACTAMENTE lo que veria Catalyst en ese momento (400 velas de cada temporalidad,
 * dia en curso parcial), llama a rEvaluar y, cuando el motor dice "confirmada", registra la señal
 * y mide que paso despues:
 *   - stop  = cierre horario a traves del punto medio (la invalidacion que dice Jesus)
 *   - R     = distancia de la entrada al stop
 *   - 1R/2R = si el precio alcanzo entrada + 1R / + 2R (o menos en PUT) ANTES del stop, en 72 h
 *   - si en la misma vela se tocan stop y objetivo, cuenta como stop (conservador)
 * Y calcula, para cada filtro candidato, el acierto CON y SIN el filtro, para ver cual ayuda.
 *
 * No toca el motor ni el producto. Solo lectura de datos publicos. Los numeros son del pasado y
 * no garantizan nada hacia adelante.
 */
import { rReset, rEvaluar } from './estrategia-rebote.js?v=5';

const $ = (id) => document.getElementById(id);
const BIN = 'https://api.binance.com';          // feed-shim lo reescribe al espejo abierto
const H = 3600, D = 86400;
const VENTANA = 400;                            // velas por temporalidad, como en produccion
const HORIZONTE = 72;                           // horas para resolver la señal

async function klines(sym, interval, startMs, endMs) {
  const out = [];
  let desde = startMs;
  for (let guard = 0; guard < 400 && desde < endMs; guard++) {
    const r = await fetch(`${BIN}/api/v3/klines?symbol=${sym}&interval=${interval}&limit=1000&startTime=${desde}&endTime=${endMs}`);
    if (r.status === 429 || r.status === 418) { await new Promise((ok) => setTimeout(ok, 15000)); guard--; continue; }
    if (!r.ok) throw new Error(`${sym} ${interval} HTTP ${r.status}`);
    const j = await r.json();
    if (!Array.isArray(j) || !j.length) break;
    for (const k of j) out.push({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] });
    desde = j[j.length - 1][0] + 1;
    if (j.length < 1000) break;
    await new Promise((ok) => setTimeout(ok, 120));   // respeto al limite de peso de Binance
  }
  return out;
}

/* Velas diarias "como las veria Catalyst" en la hora i: dias completos anteriores + el dia en curso
   construido con las horas transcurridas. */
function diarioEn(d1, h1, i, idxDia) {
  const tH = h1[i].time, inicioDia = tH - (tH % D);
  const nComp = idxDia(inicioDia);                      // dias completos con time < inicioDia
  const base = d1.slice(Math.max(0, nComp - (VENTANA - 1)), nComp);
  // dia en curso
  let o = null, h = -Infinity, l = Infinity, c = null, v = 0;
  for (let k = i; k >= 0 && h1[k].time >= inicioDia; k--) { o = h1[k].open; h = Math.max(h, h1[k].high); l = Math.min(l, h1[k].low); if (c == null) c = h1[k].close; v += h1[k].volume; }
  if (o != null) base.push({ time: inicioDia, open: o, high: h, low: l, close: c, volume: v });
  return base;
}

function atrH(v, p) { let s = 0, c = 0; for (let i = Math.max(1, v.length - p); i < v.length; i++) { s += Math.max(v[i].high - v[i].low, Math.abs(v[i].high - v[i - 1].close), Math.abs(v[i].low - v[i - 1].close)); c++; } return c ? s / c : 0; }

/* Recorre una moneda y devuelve sus señales resueltas. */
async function correrMoneda(sym, meses, log) {
  const endMs = Date.now(), startMs = endMs - meses * 30 * D * 1000 - 420 * D * 1000;   // 420 dias extra para tener 400 velas diarias de arranque
  log(`${sym}: bajando 1D`); const d1 = await klines(sym, '1d', startMs, endMs);
  const startH = endMs - (meses * 30 + 20) * D * 1000;
  log(`${sym}: bajando 1h`); const h1 = await klines(sym, '1h', startH, endMs);
  log(`${sym}: bajando 15m`); const m15 = await klines(sym, '15m', startH, endMs);
  if (h1.length < VENTANA + HORIZONTE + 24 || d1.length < 60) { log(`${sym}: historico insuficiente, se salta`); return []; }
  // indices rapidos
  const tiemposD = d1.map((x) => x.time);
  const idxDia = (t) => { let lo = 0, hi = tiemposD.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tiemposD[m] < t) lo = m + 1; else hi = m; } return lo; };
  const tiemposM = m15.map((x) => x.time);
  const idxM = (t) => { let lo = 0, hi = tiemposM.length; while (lo < hi) { const m = (lo + hi) >> 1; if (tiemposM[m] <= t) lo = m + 1; else hi = m; } return lo; };

  const señales = []; let abiertaHasta = -1, ultimaFase = '';
  const i0 = Math.max(VENTANA, h1.findIndex((x) => x.time >= (endMs / 1000 - meses * 30 * D)));
  for (let i = i0; i < h1.length - 1; i++) {
    if (i <= abiertaHasta) continue;                          // una señal a la vez, como operaria una persona
    const hs = h1.slice(i - VENTANA + 1, i + 1);
    const ds = diarioEn(d1, h1, i, idxDia);
    const nm = idxM(h1[i].time + H - 1); const ms = m15.slice(Math.max(0, nm - VENTANA), nm);
    rReset(); const R = rEvaluar({ d1: ds, h1: hs, m15: ms });
    const fase = R.fase;
    if (fase === 'confirmada' && ultimaFase !== 'confirmada' && R.entrada) {
      const up = R.lado === 'call', ma = R.maDia, tol = R.tol, entrada = R.entrada.price;
      const stop = up ? ma - tol : ma + tol; const r = Math.abs(entrada - stop);
      if (r > 0) {
        // resolver hacia delante
        let res = 'abierta', hit1 = false, hit2 = false, barras = 0, mfe = 0, salida = null;
        for (let j = i + 1; j < Math.min(h1.length, i + 1 + HORIZONTE); j++) {
          barras++;
          const w = h1[j];
          const fav = up ? (w.high - entrada) / r : (entrada - w.low) / r; mfe = Math.max(mfe, fav);
          const stopHit = up ? w.close < stop : w.close > stop;
          const t2 = up ? w.high >= entrada + 2 * r : w.low <= entrada - 2 * r;
          const t1 = up ? w.high >= entrada + r : w.low <= entrada - r;
          if (stopHit) { res = 'stop'; salida = w.close; break; }      // misma vela con objetivo: conservador, stop
          if (t1) hit1 = true;
          if (t2) { hit2 = true; res = 'objetivo2R'; salida = up ? entrada + 2 * r : entrada - 2 * r; break; }
        }
        if (res === 'abierta') { const w = h1[Math.min(h1.length - 1, i + HORIZONTE)]; salida = w.close; res = 'tiempo'; }
        const resultR = res === 'stop' ? -1 : res === 'objetivo2R' ? 2 : (up ? (salida - entrada) / r : (entrada - salida) / r);
        // rasgos para los filtros candidatos (calculados en el momento de la señal, sin mirar el futuro)
        const vh = hs[hs.length - 1]; let sv = 0, cv = 0; for (let k = hs.length - 21; k < hs.length - 1; k++) { sv += hs[k].volume; cv++; }
        const volRatio = cv && sv ? vh.volume / (sv / cv) : 1;
        const d20 = ds.slice(-20).reduce((s, x) => s + x.close, 0) / Math.min(20, ds.length);
        let diasLado = 0; for (let k = ds.length - 1; k >= 0 && k >= ds.length - 10; k--) { const m = ds.slice(Math.max(0, k - 19), k + 1); const mm = m.reduce((s, x) => s + x.close, 0) / m.length; if (up ? ds[k].close > mm : ds[k].close < mm) diasLado++; else break; }
        const a14 = atrH(hs, 14); let toqueLimpio = true;
        for (let k = hs.length - 6; k < hs.length; k++) { if (hs[k] && (hs[k].high - hs[k].low) > a14 * 2) toqueLimpio = false; }
        // 15m: minimo/maximo mas alto/bajo que el del toque (segunda confirmacion)
        const m3 = ms.slice(-8); const extremoToque = up ? Math.min(...hs.slice(-6).map((x) => x.low)) : Math.max(...hs.slice(-6).map((x) => x.high));
        const m15Estructura = m3.length ? (up ? Math.min(...m3.map((x) => x.low)) > extremoToque : Math.max(...m3.map((x) => x.high)) < extremoToque) : false;
        const distMa200 = (() => { if (hs.length < 200) return null; const m = hs.slice(-200).reduce((s, x) => s + x.close, 0) / 200; return (entrada - m) / m; })();
        señales.push({ sym, time: h1[i].time, lado: R.lado, entrada, stop, r, ma, res, hit1, hit2, resultR: +resultR.toFixed(2), mfe: +mfe.toFixed(2), barras,
          horaUTC: new Date(h1[i].time * 1000).getUTCHours(), volRatio: +volRatio.toFixed(2), diasLado, toqueLimpio, m15Estructura,
          ma200Favor: distMa200 == null ? null : (up ? distMa200 > 0 : distMa200 < 0), claridadDia: +R.claridadDia.toFixed(2), claridadHora: +R.claridadHora.toFixed(2) });
        abiertaHasta = i + barras;
      }
    }
    ultimaFase = fase;
    if ((i - i0) % 200 === 0) { log(`${sym}: ${Math.round(((i - i0) / (h1.length - i0)) * 100)}% · ${señales.length} señales`); await new Promise((ok) => setTimeout(ok, 0)); }
  }
  log(`${sym}: listo, ${señales.length} señales`);
  return señales;
}

/* ── Estadistica ── */
function stats(arr) {
  const n = arr.length; if (!n) return { n: 0, p1: 0, p2: 0, exp: 0, stop: 0 };
  const p1 = arr.filter((s) => s.hit1).length / n, p2 = arr.filter((s) => s.hit2).length / n;
  const exp = arr.reduce((s, x) => s + x.resultR, 0) / n, stop = arr.filter((s) => s.res === 'stop').length / n;
  return { n, p1, p2, exp, stop };
}
const pc = (x) => (x * 100).toFixed(0) + '%';
const fR = (x) => (x >= 0 ? '+' : '') + x.toFixed(2) + 'R';
function fila(nombre, st, nota) { const col = st.exp > 0.15 ? '#2ee86a' : st.exp < -0.1 ? '#ff5b6e' : '#E8B84B'; return `<tr><td>${nombre}</td><td>${st.n}</td><td>${pc(st.p1)}</td><td>${pc(st.p2)}</td><td>${pc(st.stop)}</td><td style="color:${col};font-weight:700">${fR(st.exp)}</td><td class="nota">${nota || ''}</td></tr>`; }
const CAB = '<tr><th>Grupo</th><th>Señales</th><th>Llegó a 1R</th><th>Llegó a 2R</th><th>Stop</th><th>Expectativa (2R)</th><th></th></tr>';

function pintar(S) {
  const tot = stats(S);
  $('bt-res').innerHTML = `
    <h2>Resultado global</h2>
    <p class="lead">${S.length} señales. Llegó a 1R el <b>${pc(tot.p1)}</b>, a 2R el <b>${pc(tot.p2)}</b>, stop el <b>${pc(tot.stop)}</b>. Expectativa por señal apuntando a 2R: <b style="color:${tot.exp > 0 ? '#2ee86a' : '#ff5b6e'}">${fR(tot.exp)}</b>.
    ${tot.exp > 0 ? 'Positiva: con stop en el punto medio y objetivo a 2R la estrategia ganó en este periodo.' : 'Negativa en este periodo: tal cual, sin filtros, no compensa. Mira los filtros de abajo.'}</p>
    <h2>Por lado</h2><table>${CAB}${fila('CALL (fondo alcista)', stats(S.filter((s) => s.lado === 'call')))}${fila('PUT (fondo bajista)', stats(S.filter((s) => s.lado === 'put')))}</table>
    <h2>Filtros candidatos (con vs sin)</h2>
    <p class="lead">Cada filtro se evalúa con lo que se sabía en el momento de la señal. Si "con" mejora claramente a "sin" y deja suficientes señales, vale la pena hacerlo obligatorio.</p>
    <table>${CAB}
      ${fila('Volumen en la vela de confirmación ≥ 1.2x media', stats(S.filter((s) => s.volRatio >= 1.2)))}${fila('&nbsp;&nbsp;sin ese volumen', stats(S.filter((s) => s.volRatio < 1.2)))}
      ${fila('Fondo diario fuerte (≥ 5 días del lado de su MM20)', stats(S.filter((s) => s.diasLado >= 5)))}${fila('&nbsp;&nbsp;fondo joven (< 5 días)', stats(S.filter((s) => s.diasLado < 5)))}
      ${fila('Toque limpio (sin vela > 2 ATR en la llegada)', stats(S.filter((s) => s.toqueLimpio)))}${fila('&nbsp;&nbsp;llegada con vela de pánico', stats(S.filter((s) => !s.toqueLimpio)))}
      ${fila('15m con estructura (mínimo/máximo más alto/bajo que el toque)', stats(S.filter((s) => s.m15Estructura)))}${fila('&nbsp;&nbsp;sin estructura en 15m', stats(S.filter((s) => !s.m15Estructura)))}
      ${fila('MA 200 horaria a favor', stats(S.filter((s) => s.ma200Favor === true)))}${fila('&nbsp;&nbsp;MA 200 horaria en contra', stats(S.filter((s) => s.ma200Favor === false)))}
      ${fila('Diario muy claro (claridad ≥ 0.6)', stats(S.filter((s) => s.claridadDia >= 0.6)))}${fila('&nbsp;&nbsp;diario menos claro', stats(S.filter((s) => s.claridadDia < 0.6)))}
    </table>
    <h2>Por hora UTC de la señal</h2>
    <table>${CAB}${[0, 4, 8, 12, 16, 20].map((h) => fila(`${String(h).padStart(2, '0')}:00 a ${String(h + 3).padStart(2, '0')}:59`, stats(S.filter((s) => s.horaUTC >= h && s.horaUTC < h + 4)))).join('')}</table>
    <h2>Por moneda</h2>
    <table>${CAB}${[...new Set(S.map((s) => s.sym))].map((sym) => fila(sym, stats(S.filter((s) => s.sym === sym)))).join('')}</table>
    <h2>Señales (${S.length})</h2>
    <div class="scroll"><table><tr><th>Fecha UTC</th><th>Moneda</th><th>Lado</th><th>Entrada</th><th>Stop</th><th>Resultado</th><th>R</th><th>MFE</th><th>Horas</th><th>Vol</th><th>Días fondo</th></tr>
    ${S.slice().reverse().map((s) => `<tr><td>${new Date(s.time * 1000).toISOString().slice(0, 16).replace('T', ' ')}</td><td>${s.sym}</td><td>${s.lado.toUpperCase()}</td><td>${s.entrada}</td><td>${s.stop.toPrecision(6)}</td><td>${s.res}</td><td style="color:${s.resultR > 0 ? '#2ee86a' : '#ff5b6e'}">${fR(s.resultR)}</td><td>${s.mfe}R</td><td>${s.barras}</td><td>${s.volRatio}x</td><td>${s.diasLado}</td></tr>`).join('')}</table></div>`;
  $('bt-csv').style.display = S.length ? '' : 'none';
  $('bt-csv').onclick = () => {
    const cols = ['sym', 'time', 'lado', 'entrada', 'stop', 'r', 'ma', 'res', 'hit1', 'hit2', 'resultR', 'mfe', 'barras', 'horaUTC', 'volRatio', 'diasLado', 'toqueLimpio', 'm15Estructura', 'ma200Favor', 'claridadDia', 'claridadHora'];
    const csv = [cols.join(',')].concat(S.map((s) => cols.map((c) => c === 'time' ? new Date(s.time * 1000).toISOString() : s[c]).join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' })); a.download = `catalyst-rebote-backtest-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
  };
}

/* ── UI ── */
const DEFAULT = 'BTCUSDT,ETHUSDT,BNBUSDT,SOLUSDT,XRPUSDT,ADAUSDT,DOGEUSDT,AVAXUSDT,LINKUSDT,DOTUSDT,MATICUSDT,LTCUSDT,BCHUSDT,ATOMUSDT,UNIUSDT,APTUSDT,ARBUSDT,OPUSDT,NEARUSDT,FILUSDT';
$('bt-syms').value = DEFAULT;
$('bt-run').onclick = async () => {
  const syms = $('bt-syms').value.split(/[\s,]+/).map((x) => x.trim().toUpperCase()).filter(Boolean);
  const meses = Math.max(1, Math.min(24, +$('bt-meses').value || 6));
  const logEl = $('bt-log'); logEl.textContent = ''; $('bt-run').disabled = true; $('bt-res').innerHTML = '';
  const log = (t) => { logEl.textContent = t + '\n' + logEl.textContent.split('\n').slice(0, 14).join('\n'); };
  const todas = [];
  for (const sym of syms) {
    try { const s = await correrMoneda(sym, meses, log); todas.push(...s); pintar(todas); }
    catch (err) { log(`${sym}: error ${err.message}`); }
  }
  log(`Terminado: ${todas.length} señales en ${syms.length} monedas, ${meses} meses.`);
  $('bt-run').disabled = false;
};
