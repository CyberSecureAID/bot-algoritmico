/* datos-opciones.js — Cadena de OPCIONES (contratos del broker) para el panel Overview.
 *
 * FUENTE PÚBLICA Y DIRECTA: Cboe (cdn.cboe.com/api/global/delayed_quotes).
 * SIN token, SIN registro, SIN worker, SIN proxy, SIN límites de plan. Es el MISMO JSON público de
 * cotizaciones retrasadas (~15 min) que usan las herramientas de opciones en el navegador. Cboe lo
 * sirve con CORS abierto (Access-Control-Allow-Origin: *), así que el navegador lo deja pedir directo.
 * Un solo fetch trae TODA la cadena (todas las expiraciones y strikes); filtramos aquí la expiración
 * que se mira y unos pocos strikes alrededor del precio. Se cachea en memoria por símbolo.
 *
 * El contrato viene en el campo "option" como símbolo OCC, p.ej. "AAPL251219C00300000":
 *   raíz(largo variable) + YYMMDD + C/P + strike*1000 (8 díg). Se parsea desde el FINAL, que es fijo.
 *
 * RESPALDO opcional (invisible): si Cboe fallara y el usuario YA tuviera un token de Market Data
 * guardado de antes, se usa ese como segunda vía. No se pide token a nadie: Cboe no lo necesita.
 */

const CBOE = 'https://cdn.cboe.com/api/global/delayed_quotes/options';
const STRIKES = 12;   // strikes alrededor del precio por expiración

// Los índices usan prefijo "_" en Cboe (p.ej. _SPX). Las acciones/ETF (SPY, AVGO, TSLA, AAPL, NVDA) no.
const INDICES = { SPX: 1, SPXW: 1, NDX: 1, RUT: 1, VIX: 1, DJX: 1, XSP: 1, XEO: 1, OEX: 1 };
const archivoDe = (s) => (INDICES[s] ? '_' + s : s);

export const tieneToken = () => true; // Cboe no necesita token; se mantiene por compatibilidad del panel.

function fetchTO(u, ms = 12000) {
  const ac = new AbortController();
  const t = setTimeout(() => { try { ac.abort(); } catch (_) {} }, ms);
  // GET simple, sin cabeceras personalizadas: así NO hay preflight y el CORS abierto de Cboe basta.
  return fetch(u, { cache: 'no-store', signal: ac.signal }).finally(() => clearTimeout(t));
}

// Parse OCC: "AAPL251219C00300000" -> { exp:'2025-12-19', tipo:'C', strike:300 }. Robusto al largo de la raíz.
function parseOCC(sym) {
  if (!sym || sym.length < 16) return null;
  const strike = parseInt(sym.slice(-8), 10) / 1000;
  const tipo = sym.charAt(sym.length - 9);
  const yy = sym.slice(-15, -13), mm = sym.slice(-13, -11), dd = sym.slice(-11, -9);
  if (!(strike > 0) || (tipo !== 'C' && tipo !== 'P') || !/^\d{6}$/.test(yy + mm + dd)) return null;
  return { exp: '20' + yy + '-' + mm + '-' + dd, tipo, strike };
}

/* Toda la cadena de un símbolo desde Cboe. Cache en memoria 10 min: cambiar de expiración NO re-pide. */
const _cb = {};
async function cbTraer(sym) {
  const c = _cb[sym]; if (c && !c.error && Date.now() - c.ts < 10 * 60e3) return c;
  const u = `${CBOE}/${encodeURIComponent(archivoDe(sym))}.json`;
  let j;
  try {
    const r = await fetchTO(u);
    if (r.status === 404) return { error: 'vacio' };
    if (!r.ok) return { error: 'http', code: r.status };
    j = await r.json().catch(() => null);
  } catch (_) { return { error: 'red' }; }
  const d = j && j.data;
  if (!d || !Array.isArray(d.options) || !d.options.length) return { error: 'formato' };
  const precio = +d.current_price || +d.close || +d.prev_day_close || 0;
  const porExp = new Map();  // exp -> Map(strike -> { strike, call, put })
  for (const o of d.options) {
    const p = parseOCC(o.option); if (!p) continue;
    let m = porExp.get(p.exp); if (!m) { m = new Map(); porExp.set(p.exp, m); }
    let F = m.get(p.strike); if (!F) { F = { strike: p.strike, call: null, put: null }; m.set(p.strike, F); }
    const lado = {
      bid: +o.bid || 0, ask: +o.ask || 0,
      last: (+o.last_trade_price || +o.last || 0), vol: +o.volume || 0
    };
    if (p.tipo === 'C') F.call = lado; else F.put = lado;
  }
  if (!porExp.size) return { error: 'formato' };
  const res = { precio, porExp, ts: Date.now() };
  _cb[sym] = res;
  return res;
}

/* Arma el resultado estándar del panel desde la cadena completa ya parseada. */
function armar(sym, chain, expIdx) {
  const { precio, porExp } = chain;
  const hoy = new Date().toISOString().slice(0, 10);
  const fechas = [...porExp.keys()].filter((f) => f >= hoy).sort();
  if (!fechas.length) return { ok: false, error: 'vacio' };
  const idx = Math.max(0, Math.min(expIdx || 0, fechas.length - 1)), fecha = fechas[idx];
  let filas = [...porExp.get(fecha).values()].sort((a, b) => a.strike - b.strike);
  // recorta a STRIKES alrededor del precio (centrado en el ATM)
  if (precio > 0 && filas.length > STRIKES) {
    let k = 0; for (let i = 1; i < filas.length; i++) if (Math.abs(filas[i].strike - precio) < Math.abs(filas[k].strike - precio)) k = i;
    const half = Math.floor(STRIKES / 2);
    let a = Math.max(0, k - half), b = Math.min(filas.length, a + STRIKES); a = Math.max(0, b - STRIKES);
    filas = filas.slice(a, b);
  }
  if (!filas.length) return { ok: false, error: 'vacio' };
  return { ok: true, symbol: sym, precio, fechas, expIdx: idx, filas, ts: Date.now() };
}

/* ───────────── Respaldo opcional: Market Data (solo si ya hay token guardado) ───────────── */
const MD = 'https://api.marketdata.app';
const mdToken = () => { try { return (localStorage.getItem('catalyst_md_token') || '').trim(); } catch (_) { return ''; } };
const _mdExp = {};
async function mdExpiraciones(sym, tok) {
  const c = _mdExp[sym]; if (c && Date.now() - c.ts < 6 * 3600e3) return { fechas: c.fechas };
  try {
    const r = await fetchTO(`${MD}/v1/options/expirations/${encodeURIComponent(sym)}/?token=${encodeURIComponent(tok)}`);
    if (r.status === 401 || r.status === 403) return { error: 'token' };
    const j = await r.json().catch(() => null);
    if (!j || !Array.isArray(j.expirations) || !j.expirations.length) return { error: 'formato' };
    _mdExp[sym] = { fechas: j.expirations, ts: Date.now() };
    return { fechas: j.expirations };
  } catch (_) { return { error: 'red' }; }
}
async function mdCadena(sym, expIdx) {
  const tok = mdToken(); if (!tok) return { ok: false, error: 'red' };
  const ex = await mdExpiraciones(sym, tok);
  if (ex.error) return { ok: false, error: ex.error };
  const fechas = ex.fechas, idx = Math.max(0, Math.min(expIdx || 0, fechas.length - 1)), fecha = fechas[idx];
  let j;
  try {
    const r = await fetchTO(`${MD}/v1/options/chain/${encodeURIComponent(sym)}/?expiration=${encodeURIComponent(fecha)}&strikeLimit=${STRIKES}&token=${encodeURIComponent(tok)}`);
    if (r.status === 401 || r.status === 403) return { ok: false, error: 'token' };
    j = await r.json().catch(() => null);
    if (!r.ok && r.status !== 203) return { ok: false, error: 'http', code: r.status };
  } catch (_) { return { ok: false, error: 'red' }; }
  if (!j || !Array.isArray(j.optionSymbol) || !j.optionSymbol.length) return { ok: false, error: 'vacio' };
  const n = j.optionSymbol.length, num = (arr, i) => (Array.isArray(arr) ? +arr[i] || 0 : 0);
  const precio = (Array.isArray(j.underlyingPrice) && +j.underlyingPrice[0]) || 0;
  const strikes = new Map();
  for (let i = 0; i < n; i++) {
    const strike = num(j.strike, i); if (!(strike > 0)) continue;
    const tipo = (j.side && j.side[i] === 'put') ? 'P' : 'C';
    let F = strikes.get(strike); if (!F) { F = { strike, call: null, put: null }; strikes.set(strike, F); }
    const lado = { bid: num(j.bid, i), ask: num(j.ask, i), last: num(j.last, i), vol: num(j.volume, i) };
    if (tipo === 'C') F.call = lado; else F.put = lado;
  }
  const filas = [...strikes.values()].sort((a, b) => a.strike - b.strike);
  if (!filas.length) return { ok: false, error: 'vacio' };
  return { ok: true, symbol: sym, precio, fechas, expIdx: idx, filas, ts: Date.now() };
}

/* Cadena de UNA expiración (índice expIdx; 0 = la más próxima). Cboe primero; Market Data solo de respaldo
   si Cboe falla Y el usuario ya tenía token. Mismo formato de salida en ambos casos. */
export async function cadenaOpciones(sym, expIdx) {
  const chain = await cbTraer(sym);
  if (!chain.error) {
    const r = armar(sym, chain, expIdx);
    if (r.ok) return r;
    if (!mdToken()) return r;             // Cboe sin filas y sin token -> error de Cboe
  }
  if (mdToken()) { const md = await mdCadena(sym, expIdx); if (md.ok || !chain.error) return md; }
  return { ok: false, error: chain.error || 'red' };
}
