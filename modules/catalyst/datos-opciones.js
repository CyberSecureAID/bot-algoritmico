/* datos-opciones.js — Cadena de OPCIONES (contratos del broker) para el panel Overview.
 *
 * SIN worker, SIN Cloudflare, SIN proxy: se pide DIRECTO desde el navegador a Market Data
 * (marketdata.app), que manda cabecera CORS (Access-Control-Allow-Origin: *), asi que el navegador
 * si lo deja. Gratis con un token propio (registro gratuito, sin pago, como la clave de Twelve Data
 * de las velas). El usuario pega su token en el panel (localStorage catalyst_md_token).
 *
 * CUIDADO con el plan gratis: 100 creditos/dia, y cada CONTRATO devuelto gasta 1 credito. Por eso NO
 * se pide la cadena entera: se pide UNA expiracion (la que se mira) con pocos strikes alrededor del
 * precio (strikeLimit). La lista de expiraciones es aparte y se cachea (cambia poco). Asi una vista
 * cuesta ~20 creditos y, con la cache del panel, re-abrir no vuelve a gastar.
 *
 * Respuesta de Market Data: JSON con s:'ok' y arrays paralelos (uno por campo), un indice por
 * contrato: optionSymbol[], side[], strike[], expiration[] (epoch seg), bid[], ask[], last[],
 * underlyingPrice[], volume[]...
 */

const BASE = 'https://api.marketdata.app';
const STRIKES = 12;   // strikes alrededor del precio por expiracion (menos = menos creditos)
const token = () => { try { return (localStorage.getItem('catalyst_md_token') || '').trim(); } catch (_) { return ''; } };
export const tieneToken = () => !!token();

function fetchTO(u, ms = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => { try { ac.abort(); } catch (_) {} }, ms);
  return fetch(u, { cache: 'no-store', signal: ac.signal }).finally(() => clearTimeout(t));
}

/* Lista de expiraciones (barata). Se cachea 6 h por simbolo: cambiar de expiracion no re-pide. */
const _exp = {};
async function expiraciones(sym, tok) {
  const c = _exp[sym]; if (c && Date.now() - c.ts < 6 * 3600e3) return { fechas: c.fechas };
  try {
    const r = await fetchTO(`${BASE}/v1/options/expirations/${encodeURIComponent(sym)}/?token=${encodeURIComponent(tok)}`);
    if (r.status === 401 || r.status === 403) return { error: 'token' };
    const j = await r.json().catch(() => null);
    if (!j || !Array.isArray(j.expirations) || !j.expirations.length) return { error: (j && j.s === 'no_data') ? 'vacio' : 'formato' };
    _exp[sym] = { fechas: j.expirations, ts: Date.now() };
    return { fechas: j.expirations };
  } catch (_) { return { error: 'red' }; }
}

/* Cadena de UNA expiracion (la de indice expIdx; 0 = la mas proxima). Devuelve TODAS las fechas para
   el selector y las filas (strikes) de esa expiracion. */
export async function cadenaOpciones(sym, expIdx) {
  const tok = token(); if (!tok) return { ok: false, error: 'notoken' };
  const ex = await expiraciones(sym, tok);
  if (ex.error) return { ok: false, error: ex.error };
  const fechas = ex.fechas, idx = Math.max(0, Math.min(expIdx || 0, fechas.length - 1)), fecha = fechas[idx];
  let j;
  try {
    const u = `${BASE}/v1/options/chain/${encodeURIComponent(sym)}/?expiration=${encodeURIComponent(fecha)}&strikeLimit=${STRIKES}&token=${encodeURIComponent(tok)}`;
    const r = await fetchTO(u);
    if (r.status === 401 || r.status === 403) return { ok: false, error: 'token' };
    j = await r.json().catch(() => null);
    if (!r.ok && r.status !== 203) return { ok: false, error: 'http', code: r.status };
  } catch (_) { return { ok: false, error: 'red' }; }
  if (!j) return { ok: false, error: 'red' };
  if (j.s === 'no_data' || (Array.isArray(j.optionSymbol) && !j.optionSymbol.length)) return { ok: false, error: 'vacio' };
  if (!Array.isArray(j.optionSymbol) || !j.optionSymbol.length) return { ok: false, error: 'formato' };
  const n = j.optionSymbol.length;
  const precio = (Array.isArray(j.underlyingPrice) && +j.underlyingPrice[0]) || 0;
  const num = (arr, i) => (Array.isArray(arr) ? +arr[i] || 0 : 0);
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
