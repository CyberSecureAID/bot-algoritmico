/* datos.js · Sweep Reversal
   Capa de datos FINA sobre la de Catalyst (modules/catalyst/datos.js): reutiliza TODO su fetch
   (EUR/USD por Twelve Data / FMP / Alpha Vantage y cripto por Binance / espejo data-api.binance.vision),
   sus logos, su ticker, su caché y su agregación. Aquí SOLO se añaden las temporalidades que esta sección
   usa y que no son nativas del proveedor: 3h, 45m, 10m y 2m, agregando por tiempo desde su intervalo base
   REAL. No se inventa dato: cada vela agregada se arma con velas base reales (mismo criterio que Catalyst). */
import * as CD from '../catalyst/datos.js?v=24';
// Re-exports EXPLÍCITOS de lo que usa la sección (evita cualquier ambigüedad de `export *` + velas propia).
export const cargarLogosCripto = CD.cargarLogosCripto;
export const logoCriptoUrl = CD.logoCriptoUrl;
export const logoCriptoFb = CD.logoCriptoFb;
export const ticker = CD.ticker;

const BASE_SEC = { '1h': 3600, '15m': 900, '5m': 300, '1m': 60 };
// Temporalidad extra -> intervalo base nativo (que Catalyst SÍ trae) + segundos del cubo de tiempo.
const EXTRA = {
  '3h':  { base: '1h',  sec: 10800 },
  '45m': { base: '15m', sec: 2700 },
  '10m': { base: '5m',  sec: 600 },
  '2m':  { base: '1m',  sec: 120 }
};

/* MISMA agregación que Catalyst (función `agregar`): cubos de tiempo alineados, OHLC real
   (open de la primera, high/low extremos, close de la última, volumen y buy sumados). */
function agregar(base, sec) {
  if (!base || !base.length) return base;
  const out = [], mapa = new Map();
  for (const v of base) {
    const b = Math.floor(v.time / sec) * sec;
    let g = mapa.get(b);
    if (!g) { g = { time: b, open: v.open, high: v.high, low: v.low, close: v.close, volume: v.volume || 0, buy: v.buy }; mapa.set(b, g); out.push(g); }
    else { g.high = Math.max(g.high, v.high); g.low = Math.min(g.low, v.low); g.close = v.close; g.volume += (v.volume || 0); if (v.buy != null) g.buy = (g.buy || 0) + v.buy; }
  }
  return out.sort((a, b2) => a.time - b2.time);
}

/* velas: las 4 temporalidades extra se agregan desde su base; el resto va DIRECTO a Catalyst
   (así EUR/USD y cripto, caché, rotación de proveedores y "no inventar velas" se heredan tal cual). */
export async function velas(symbol, tf, limit = 500, esCripto) {
  const ex = EXTRA[tf];
  if (!ex) return CD.velas(symbol, tf, limit, esCripto);
  const mult = Math.max(1, Math.round(ex.sec / BASE_SEC[ex.base]));
  const r = await CD.velas(symbol, ex.base, Math.min(6000, (limit + 2) * mult), esCripto);   // hasta 6000 velas base: mucha más historia tras paginar
  if (!r || !r.velas || !r.velas.length) return r || { velas: [], noData: true };
  const arr = agregar(r.velas, ex.sec).slice(-limit);
  return { velas: arr, demo: false, agg: true };
}
