/* datos-opciones.js — Cadena de OPCIONES (los contratos del broker) para el panel Overview.
 *
 * SIN worker, SIN Cloudflare, SIN proxy: se pide DIRECTO desde el navegador a Market Data
 * (marketdata.app), que es un proveedor pensado para front-end y manda cabecera CORS
 * (Access-Control-Allow-Origin: *), asi que el navegador si lo deja. Es gratis con un token
 * propio (registro gratuito, sin pago, igual que la clave de Twelve Data que ya usamos para las
 * velas). El usuario pega su token en el panel (o en localStorage catalyst_md_token).
 *
 * Por que no CBOE/Yahoo/Nasdaq directo: ninguno manda CORS para el navegador (bloquean la
 * peticion de otro dominio), por eso salia "Chain unavailable". Market Data si lo permite.
 *
 * Respuesta de Market Data: JSON con s:'ok' y arrays paralelos (uno por campo), un indice por
 * contrato: optionSymbol[], side[], strike[], expiration[] (epoch seg), bid[], ask[], last[],
 * underlyingPrice[], volume[]...
 */

const BASE = 'https://api.marketdata.app';
const token = () => { try { return (localStorage.getItem('catalyst_md_token') || '').trim(); } catch (_) { return ''; } };
export const tieneToken = () => !!token();

function fetchTO(u, ms = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => { try { ac.abort(); } catch (_) {} }, ms);
  return fetch(u, { cache: 'no-store', signal: ac.signal }).finally(() => clearTimeout(t));
}

export async function cadenaOpciones(symbol) {
  const tok = token();
  if (!tok) return { ok: false, error: 'notoken' };
  let j;
  try {
    // strikeLimit acota los strikes alrededor del precio (los que de verdad se operan) y mantiene
    // la respuesta liviana; el token va como parametro (sin cabecera => sin preflight).
    const u = `${BASE}/v1/options/chain/${encodeURIComponent(symbol)}/?strikeLimit=22&token=${encodeURIComponent(tok)}`;
    const r = await fetchTO(u);
    if (r.status === 401 || r.status === 403) return { ok: false, error: 'token' };     // token malo
    j = await r.json().catch(() => null);
    if (!r.ok && r.status !== 203) return { ok: false, error: 'http', code: r.status };  // 203 = dato retrasado, valido
  } catch (_) { return { ok: false, error: 'red' }; }
  if (!j) return { ok: false, error: 'red' };
  if (j.s === 'no_data' || (Array.isArray(j.optionSymbol) && !j.optionSymbol.length)) return { ok: false, error: 'vacio' };
  if (j.s && j.s !== 'ok' && j.s !== 'cached') return { ok: false, error: (j.errmsg && /token|auth|unauthor/i.test(j.errmsg)) ? 'token' : 'formato' };
  if (!Array.isArray(j.optionSymbol) || !j.optionSymbol.length) return { ok: false, error: 'formato' };
  const n = j.optionSymbol.length;
  const precio = (Array.isArray(j.underlyingPrice) && +j.underlyingPrice[0]) || 0;
  const num = (arr, i) => (Array.isArray(arr) ? +arr[i] || 0 : 0);
  const exps = new Map();
  for (let i = 0; i < n; i++) {
    const expU = num(j.expiration, i); if (!expU) continue;
    const d = new Date(expU * 1000);
    const fecha = `${d.getUTCFullYear()}-${('0' + (d.getUTCMonth() + 1)).slice(-2)}-${('0' + d.getUTCDate()).slice(-2)}`;
    const strike = num(j.strike, i); if (!(strike > 0)) continue;
    const tipo = (j.side && j.side[i] === 'put') ? 'P' : 'C';
    let E = exps.get(fecha); if (!E) { E = { fecha, strikes: new Map() }; exps.set(fecha, E); }
    let F = E.strikes.get(strike); if (!F) { F = { strike, call: null, put: null }; E.strikes.set(strike, F); }
    const lado = { bid: num(j.bid, i), ask: num(j.ask, i), last: num(j.last, i), vol: num(j.volume, i) };
    if (tipo === 'C') F.call = lado; else F.put = lado;
  }
  const lista = [...exps.values()]
    .map((E) => ({ fecha: E.fecha, filas: [...E.strikes.values()].sort((a, b) => a.strike - b.strike) }))
    .filter((E) => E.filas.length)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  if (!lista.length) return { ok: false, error: 'vacio' };
  return { ok: true, symbol, precio, exps: lista, ts: Date.now() };
}
