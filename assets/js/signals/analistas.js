/* assets/js/signals/analistas.js — Analistas de la casa (DecFreedom Analysts).
   Cada analista es una REGLA DETERMINISTA sobre velas publicas de 15 minutos de Binance SPOT.
   No hay servidor ni base de datos: cualquier navegador que descargue las mismas velas obtiene
   exactamente las mismas señales, el mismo historial y el mismo conteo de ganadas y perdidas.
   Reglas de producto (del usuario):
     - Un analista por moneda. Temporalidad 15 m (no es scalping: la operacion dura horas, mediana ~3 h,
       p90 ~8 h en 50 dias de prueba). RRB fijo 1:1.5 (el objetivo esta a 1,5 veces el riesgo).
     - Maximo 2 señales al dia por analista, sin solaparse (no abre otra hasta resolver la anterior).
     - Nunca publica "esperar": si no hay setup, no hay señal.
     - Se puntua solo: objetivo tocado = ganada; stop tocado = perdida; si la misma vela toca ambos,
       perdida (conservador). Si en 48 h no toca ninguno, caduca (no puntua, queda inactiva).
     - El % de acierto solo se muestra con al menos MIN_MUESTRA señales puntuadas: 2 de 2 no es un 100 %.
   Velas: arrays [t, o, h, l, c, v] en orden ascendente. Solo se usan velas CERRADAS. */

export const RRB = 1.5;
export const MAX_DIA = 2;
export const CADUCA_MS = 48 * 60 * 60 * 1000;
export const MIN_MUESTRA = 10;
export const INTERVALO = '15m';
export const VELA_MS = 15 * 60 * 1000;
const ESPACIO_MS = 4 * 60 * 60 * 1000;   // separacion minima entre dos señales del mismo analista

/* ── Indicadores (sobre arrays de cierres u otros) ── */
export function ema(src, n) { const k = 2 / (n + 1); const out = new Array(src.length).fill(NaN); let e = NaN; for (let i = 0; i < src.length; i++) { const v = src[i]; e = isNaN(e) ? v : v * k + e * (1 - k); out[i] = i < n - 1 ? NaN : e; } return out; }
export function sma(src, n) { const out = new Array(src.length).fill(NaN); let s = 0; for (let i = 0; i < src.length; i++) { s += src[i]; if (i >= n) s -= src[i - n]; if (i >= n - 1) out[i] = s / n; } return out; }
export function rsi(c, n = 14) { const out = new Array(c.length).fill(NaN); let g = 0, l = 0; for (let i = 1; i < c.length; i++) { const d = c[i] - c[i - 1]; const up = Math.max(d, 0), dn = Math.max(-d, 0); if (i <= n) { g += up; l += dn; if (i === n) { g /= n; l /= n; out[i] = 100 - 100 / (1 + (l === 0 ? 1e9 : g / l)); } } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; out[i] = 100 - 100 / (1 + (l === 0 ? 1e9 : g / l)); } } return out; }
export function atr(k, n = 14) { const tr = k.map((x, i) => i === 0 ? x[2] - x[3] : Math.max(x[2] - x[3], Math.abs(x[2] - k[i - 1][4]), Math.abs(x[3] - k[i - 1][4]))); const out = new Array(k.length).fill(NaN); let a = 0; for (let i = 0; i < k.length; i++) { if (i < n) { a += tr[i]; if (i === n - 1) { a /= n; out[i] = a; } } else { a = (a * (n - 1) + tr[i]) / n; out[i] = a; } } return out; }
export function bollinger(c, n = 20, m = 2) { const mid = sma(c, n); const up = [], lo = []; for (let i = 0; i < c.length; i++) { if (isNaN(mid[i])) { up.push(NaN); lo.push(NaN); continue; } let s = 0; for (let j = i - n + 1; j <= i; j++) s += (c[j] - mid[i]) ** 2; const sd = Math.sqrt(s / n); up.push(mid[i] + m * sd); lo.push(mid[i] - m * sd); } return { mid, up, lo }; }
export function vwapDiario(k) { const out = new Array(k.length).fill(NaN); let dia = -1, pv = 0, vv = 0; for (let i = 0; i < k.length; i++) { const d = Math.floor(k[i][0] / 86400000); if (d !== dia) { dia = d; pv = 0; vv = 0; } const tp = (k[i][2] + k[i][3] + k[i][4]) / 3; pv += tp * k[i][5]; vv += k[i][5]; out[i] = vv ? pv / vv : NaN; } return out; }
const maxN = (arr, i, n) => { let m = -Infinity; for (let j = i - n; j < i; j++) m = Math.max(m, arr[j]); return m; };
const minN = (arr, i, n) => { let m = Infinity; for (let j = i - n; j < i; j++) m = Math.min(m, arr[j]); return m; };

/* ── Setups. Cada uno devuelve, para la vela i (cerrada), null o { lado:'Long'|'Short', stop } ── */
export const SETUPS = {
  /* Tendencia + retroceso: EMA21 sobre EMA55, el precio volvio a cerrar por encima de la EMA21 tras
     haber cerrado por debajo, RSI en zona sana. Stop a 2 ATR. Probado el 25 dic 2026 sobre 50 dias de velas
     15m reales (467 señales): 46 % de acierto global, entre 44 y 48 % en cada una de las cinco monedas, con el
     equilibrio en 40 % para RRB 1:1.5. Es una ventaja modesta y honesta, no una promesa. */
  pullback: {
    nombre: 'Trend pullback', prep: (k) => { const c = k.map((x) => x[4]); return { e21: ema(c, 21), e55: ema(c, 55), r: rsi(c, 14), a: atr(k, 14) }; },
    senal: (k, i, p) => {
      if (isNaN(p.e55[i]) || isNaN(p.a[i])) return null;
      const c = k[i][4], c1 = k[i - 1][4];
      if (p.e21[i] > p.e55[i] && c1 < p.e21[i - 1] && c > p.e21[i] && p.r[i] > 42 && p.r[i] < 66) return { lado: 'Long', stop: c - 2.0 * p.a[i] };
      if (p.e21[i] < p.e55[i] && c1 > p.e21[i - 1] && c < p.e21[i] && p.r[i] < 58 && p.r[i] > 34) return { lado: 'Short', stop: c + 2.0 * p.a[i] };
      return null;
    }
  },
  /* Ruptura con volumen: cierre por encima del maximo de 24 velas con volumen 1,5x la media. Stop 1 ATR. */
  ruptura: {
    nombre: 'Volume breakout', prep: (k) => ({ a: atr(k, 14), v: sma(k.map((x) => x[5]), 20), h: k.map((x) => x[2]), l: k.map((x) => x[3]) }),
    senal: (k, i, p) => {
      if (i < 30 || isNaN(p.a[i]) || isNaN(p.v[i - 1])) return null;
      const c = k[i][4];
      if (k[i][5] > 1.5 * p.v[i - 1] && c > maxN(p.h, i, 24)) return { lado: 'Long', stop: c - 1.0 * p.a[i] };
      if (k[i][5] > 1.5 * p.v[i - 1] && c < minN(p.l, i, 24)) return { lado: 'Short', stop: c + 1.0 * p.a[i] };
      return null;
    }
  },
  /* Reversion en Bollinger: la vela anterior cerro fuera de la banda con RSI extremo y esta vuelve
     dentro. Stop en el extremo de la vela anterior (mas 0,2 ATR de aire). */
  bandas: {
    nombre: 'Bollinger reversal', prep: (k) => { const c = k.map((x) => x[4]); return { b: bollinger(c, 20, 2), r: rsi(c, 14), a: atr(k, 14) }; },
    senal: (k, i, p) => {
      if (isNaN(p.b.lo[i - 1]) || isNaN(p.a[i])) return null;
      const c = k[i][4], c1 = k[i - 1][4];
      if (c1 < p.b.lo[i - 1] && p.r[i - 1] < 30 && c > p.b.lo[i]) return { lado: 'Long', stop: k[i - 1][3] - 0.2 * p.a[i] };
      if (c1 > p.b.up[i - 1] && p.r[i - 1] > 70 && c < p.b.up[i]) return { lado: 'Short', stop: k[i - 1][2] + 0.2 * p.a[i] };
      return null;
    }
  },
  /* Recuperacion del VWAP diario con las EMA9/21 a favor. Stop 1 ATR. */
  vwap: {
    nombre: 'VWAP reclaim', prep: (k) => { const c = k.map((x) => x[4]); return { w: vwapDiario(k), e9: ema(c, 9), e21: ema(c, 21), a: atr(k, 14) }; },
    senal: (k, i, p) => {
      if (isNaN(p.e21[i]) || isNaN(p.a[i]) || isNaN(p.w[i - 1])) return null;
      const c = k[i][4], c1 = k[i - 1][4];
      if (c1 < p.w[i - 1] && c > p.w[i] && p.e9[i] > p.e21[i]) return { lado: 'Long', stop: c - 1.0 * p.a[i] };
      if (c1 > p.w[i - 1] && c < p.w[i] && p.e9[i] < p.e21[i]) return { lado: 'Short', stop: c + 1.0 * p.a[i] };
      return null;
    }
  },
  /* Envolvente en tendencia: vela envolvente alcista con precio sobre la EMA50 (o bajista debajo).
     Stop en el extremo de la envolvente. */
  envolvente: {
    nombre: 'Trend engulfing', prep: (k) => { const c = k.map((x) => x[4]); return { e50: ema(c, 50), a: atr(k, 14) }; },
    senal: (k, i, p) => {
      if (isNaN(p.e50[i]) || isNaN(p.a[i])) return null;
      const o = k[i][1], c = k[i][4], o1 = k[i - 1][1], c1 = k[i - 1][4];
      const cuerpo = Math.abs(c - o), cuerpo1 = Math.abs(c1 - o1);
      if (cuerpo < 0.6 * p.a[i] || cuerpo1 === 0) return null;
      if (c > o && c1 < o1 && c > o1 && o < c1 && c > p.e50[i]) return { lado: 'Long', stop: Math.min(k[i][3], k[i - 1][3]) - 0.1 * p.a[i] };
      if (c < o && c1 > o1 && c < o1 && o > c1 && c < p.e50[i]) return { lado: 'Short', stop: Math.max(k[i][2], k[i - 1][2]) + 0.1 * p.a[i] };
      return null;
    }
  }
};

/* Relacion riesgo-beneficio de una señal cualquiera (entrada, objetivo, stop). Devuelve "1:1.5". */
export function rrb(entrada, objetivo, stop) {
  const riesgo = Math.abs(entrada - stop), premio = Math.abs(objetivo - entrada);
  if (!(riesgo > 0) || !(premio > 0)) return null;
  const r = premio / riesgo;
  return '1:' + (Math.abs(r - Math.round(r)) < 0.05 ? String(Math.round(r)) : r.toFixed(1));
}

/* Estado de una señal frente a las velas posteriores a su apertura. Entrada = cierre de la vela de
   señal, la señal queda activa desde la vela siguiente. */
export function resolver(s, k, desde) {
  const long = s.lado === 'Long';
  for (let j = desde; j < k.length; j++) {
    const h = k[j][2], l = k[j][3];
    if (k[j][0] - s.t > CADUCA_MS) return { estado: 'expired', tFin: k[j][0] };
    const tp = long ? h >= s.tp : l <= s.tp;
    const sl = long ? l <= s.sl : h >= s.sl;
    if (tp && sl) return { estado: 'lost', tFin: k[j][0] };   // misma vela: conservador
    if (sl) return { estado: 'lost', tFin: k[j][0] };
    if (tp) return { estado: 'won', tFin: k[j][0] };
  }
  return { estado: 'active', tFin: null };
}

/* Simula un analista sobre las velas: devuelve señales con su resultado y el resumen. */
export function simular(k, setupId, opts = {}) {
  const S = SETUPS[setupId]; const p = S.prep(k);
  const maxDia = opts.maxDia ?? MAX_DIA, espacio = opts.espacio ?? ESPACIO_MS;
  const out = []; let ultima = null, porDia = {}, abierta = null;
  for (let i = 60; i < k.length - 1; i++) {   // la ultima vela puede estar sin cerrar: no se usa
    if (abierta && abierta.estado === 'active') { const r = resolver(abierta, k, i); if (r.estado !== 'active') { abierta.estado = r.estado; abierta.tFin = r.tFin; abierta = null; } else continue; }
    const t = k[i][0], dia = Math.floor(t / 86400000);
    if ((porDia[dia] || 0) >= maxDia) continue;
    if (ultima && t - ultima.t < espacio) continue;
    const x = S.senal(k, i, p); if (!x) continue;
    const e = k[i][4]; const riesgo = Math.abs(e - x.stop); if (!(riesgo > 0) || riesgo / e < 0.0008) continue;  // riesgo minimo 0,08 %
    const tp = x.lado === 'Long' ? e + RRB * riesgo : e - RRB * riesgo;
    const s = { t, i, lado: x.lado, e, sl: x.stop, tp, estado: 'active', tFin: null };
    const r = resolver(s, k, i + 1); s.estado = r.estado; s.tFin = r.tFin;
    out.push(s); ultima = s; porDia[dia] = (porDia[dia] || 0) + 1; if (s.estado === 'active') abierta = s;
  }
  const won = out.filter((s) => s.estado === 'won').length, lost = out.filter((s) => s.estado === 'lost').length;
  const dias = Math.max(1, (k[k.length - 1][0] - k[0][0]) / 86400000);
  return { señales: out, won, lost, expired: out.filter((s) => s.estado === 'expired').length, hit: won + lost ? won / (won + lost) : 0, porDia: out.length / dias, expectR: won + lost ? (won * RRB - lost) / (won + lost) : 0 };
}

/* ── Los cinco analistas de la casa. Misma regla, una moneda cada uno. ── */
export const DIAS_PREVIOS = 7;   // dias anteriores al lanzamiento cuyas señales resueltas rellenan el feed vacio (no puntuan)
export const INICIO = Date.UTC(2026, 11, 25, 18, 0);   // lanzamiento: el historial empieza aqui, desde cero (nada anterior cuenta)
export const DIAS_HISTORIAL = 60;                      // y se conserva en ventana rodante de 60 dias
export const ANALISTAS = [
  { id: 'atlas',  n: 'Atlas',  ini: 'AT', coin: 'BTC', sym: 'BTCUSDT', setup: 'pullback', bio: 'Bitcoin desk. Trend pullbacks on the 15 minute chart, one idea at a time.' },
  { id: 'nova',   n: 'Nova',   ini: 'NV', coin: 'ETH', sym: 'ETHUSDT', setup: 'pullback', bio: 'Ethereum desk. Same discipline: trend, pullback, defined risk.' },
  { id: 'helios', n: 'Helios', ini: 'HL', coin: 'SOL', sym: 'SOLUSDT', setup: 'pullback', bio: 'Solana desk. Fast market, strict rules.' },
  { id: 'tide',   n: 'Tide',   ini: 'TD', coin: 'XRP', sym: 'XRPUSDT', setup: 'pullback', bio: 'XRP desk. Patient entries, fixed 1:1.5 reward to risk.' },
  { id: 'forge',  n: 'Forge',  ini: 'FG', coin: 'BNB', sym: 'BNBUSDT', setup: 'pullback', bio: 'BNB desk. Trend first, then the pullback.' }
];

const fmtP = (v) => v >= 1000 ? v.toLocaleString('en-US', { maximumFractionDigits: 1 }) : v >= 10 ? v.toFixed(2) : v.toFixed(4);
/* Textos de la señal, escritos desde los valores de los indicadores de esa vela. */
export function textos(s, k, p, coin) {
  const i = s.i, long = s.lado === 'Long';
  const r = Math.round(p.r[i]), e21 = fmtP(p.e21[i]), e55 = fmtP(p.e55[i]);
  const title = `${coin} ${long ? 'pullback' : 'rally'} into the 21 EMA in a${long ? 'n up' : ' down'}trend`;
  const short = long
    ? `Uptrend (21 EMA ${e21} above 55 EMA ${e55}). Price dipped under the 21 EMA and closed back above it with RSI ${r}. Long from ${fmtP(s.e)}, stop 2 ATR below, target at 1.5R.`
    : `Downtrend (21 EMA ${e21} below 55 EMA ${e55}). Price popped over the 21 EMA and closed back under it with RSI ${r}. Short from ${fmtP(s.e)}, stop 2 ATR above, target at 1.5R.`;
  const full = `${short} Invalidation: a touch of ${fmtP(s.sl)} closes the idea as a loss. Target ${fmtP(s.tp)} is 1.5 times the risk. Valid for 48 hours from the signal candle; if neither level is touched it expires with no score. One position at a time and at most two ideas a day on ${coin}.`;
  const title_es = `${coin}: ${long ? 'retroceso' : 'rebote'} a la EMA 21 en tendencia ${long ? 'alcista' : 'bajista'}`;
  const short_es = long
    ? `Tendencia alcista (EMA 21 ${e21} sobre EMA 55 ${e55}). El precio bajó de la EMA 21 y volvió a cerrar por encima con RSI ${r}. Long desde ${fmtP(s.e)}, stop a 2 ATR por debajo, objetivo a 1,5 R.`
    : `Tendencia bajista (EMA 21 ${e21} bajo EMA 55 ${e55}). El precio subió sobre la EMA 21 y volvió a cerrar por debajo con RSI ${r}. Short desde ${fmtP(s.e)}, stop a 2 ATR por encima, objetivo a 1,5 R.`;
  const full_es = `${short_es} Invalidación: tocar ${fmtP(s.sl)} cierra la idea como pérdida. El objetivo ${fmtP(s.tp)} está a 1,5 veces el riesgo. Válida 48 horas desde la vela de la señal; si no toca ninguno de los dos niveles, caduca sin puntuar. Una posición a la vez y como máximo dos ideas al día en ${coin}.`;
  return { title, short, full, title_es, short_es, full_es };
}

/* Velas 15m de Binance SPOT desde `desde` hasta ahora (paginadas de 1000), solo cerradas, con cache local.
   El shim reescribe api.binance.com al espejo abierto. */
async function klinesDesde(sym, desde) {
  const KEY = 'sg-k15:' + sym; let cache = null;
  try { cache = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (_) {}
  let arr = (cache && cache.desde === desde && Array.isArray(cache.k)) ? cache.k : [];
  let start = arr.length ? arr[arr.length - 1][0] + VELA_MS : desde;
  const ahora = Date.now();
  for (let n = 0; n < 40 && start < ahora - VELA_MS; n++) {
    const r = await fetch(`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${INTERVALO}&startTime=${start}&limit=1000`);
    if (!r.ok) throw new Error('klines ' + r.status);
    const d = await r.json(); if (!d.length) break;
    for (const x of d) { const t = +x[0]; if (t + VELA_MS > ahora) break; arr.push([t, +x[1], +x[2], +x[3], +x[4], +x[5]]); }
    start = +d[d.length - 1][0] + VELA_MS;
    if (d.length < 1000) break;
  }
  try { localStorage.setItem(KEY, JSON.stringify({ desde, k: arr })); } catch (_) {}
  return arr;
}

/* Carga los cinco analistas: señales con textos, estado y resumen. Nunca lanza: si una moneda falla,
   ese analista llega con `error`. */
export async function cargarAnalistas() {
  const desde = Math.max(INICIO, Date.now() - DIAS_HISTORIAL * 86400000);
  // Ademas del historial oficial (desde el lanzamiento), se traen DIAS_PREVIOS dias anteriores: sus señales ya
  // resueltas sirven SOLO para que el feed no se vea vacio cuando no hay señales activas. No cuentan en el record.
  const desdePrevias = Math.max(INICIO - DIAS_PREVIOS * 86400000, Date.now() - DIAS_HISTORIAL * 86400000);
  return Promise.all(ANALISTAS.map(async (a) => {
    try {
      const k = await klinesDesde(a.sym, desdePrevias - 70 * VELA_MS);   // 70 velas extra para calentar los indicadores
      const S = SETUPS[a.setup]; const p = S.prep(k);
      const sim = simular(k, a.setup);
      const señales = sim.señales.filter((s) => s.t >= desde).map((s) => ({ ...s, ...textos(s, k, p, a.coin), rrb: '1:' + RRB, coin: a.coin, analista: a.id }));
      const previas = sim.señales.filter((s) => s.t < desde && s.t >= desdePrevias && (s.estado === 'won' || s.estado === 'lost')).slice(-12)
        .map((s) => ({ ...s, ...textos(s, k, p, a.coin), rrb: '1:' + RRB, coin: a.coin, analista: a.id, previa: true }));
      const won = señales.filter((s) => s.estado === 'won').length, lost = señales.filter((s) => s.estado === 'lost').length;
      const sem = Date.now() - 7 * 86400000;
      const rSemana = señales.filter((s) => s.t >= sem).reduce((acc, s) => acc + (s.estado === 'won' ? RRB : s.estado === 'lost' ? -1 : 0), 0);
      const ultimo = k.length ? k[k.length - 1][4] : null;
      const puntuadas = won + lost;
      return { ...a, señales, previas, won, lost, puntuadas, hit: puntuadas >= MIN_MUESTRA ? Math.round(100 * won / puntuadas) : null, rSemana, ultimo, velas: k.length };
    } catch (e) { return { ...a, señales: [], previas: [], won: 0, lost: 0, puntuadas: 0, hit: null, rSemana: 0, ultimo: null, velas: 0, error: String(e && e.message || e) }; }
  }));
}
