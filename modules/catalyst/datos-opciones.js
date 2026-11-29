/* datos-opciones.js — Cadena de OPCIONES (los contratos del broker) para el panel Overview.
 *
 * Fuente: datos RETRASADOS y PUBLICOS de CBOE (cdn.cboe.com), sin clave. Es el mismo dato que
 * publica la bolsa de opciones para su propia web, asi que es real (con unos minutos de retraso).
 * El front los pide directo. Es dinero de verdad: si el navegador bloquea la peticion (CORS) o la
 * red falla, NO se inventa ningun precio; el panel lo dice con claridad y no muestra una cadena
 * falsa. Si el navegador llegara a bloquear a CBOE, la via robusta es un proxy de una linea en el
 * worker (keeper), que pide a CBOE del lado del servidor y lo devuelve sin problema de CORS.
 *
 * Simbolo OCC de cada contrato: RAIZ + AAMMDD + (C|P) + STRIKE*1000 a 8 digitos.
 * Ej. "AAPL261219C00150000" = AAPL, 2026-12-19, Call, strike 150.000.
 */

/* El navegador NO puede pedir la cadena a CBOE directo (otro dominio, lo bloquea CORS; no es por
   el fin de semana). Por eso, por DEFECTO se pide al WORKER (keeper), que trae la cadena de CBOE
   del lado del servidor y la devuelve con cabecera CORS. Hay que añadir al worker la ruta
   /opciones?sym=XXX (una funcion de pocas lineas). El usuario puede apuntar a otro origen desde
   Ajustes con localStorage catalyst_opt_base, usando {sym} como marcador del simbolo. */
const WORKER = 'https://decfreedom-keeper.yamicelanvivesqui.workers.dev/opciones?sym={sym}';
const base = () => { try { return (localStorage.getItem('catalyst_opt_base') || '').trim(); } catch (_) { return ''; } };
const url = (s) => (base() || WORKER).replace('{sym}', encodeURIComponent(s));

function parseOCC(sym) {
  const s = String(sym || '').toUpperCase();
  if (s.length < 16) return null;
  const strike = +s.slice(-8) / 1000;
  const tipo = s.slice(-9, -8);
  const yy = s.slice(-15, -13), mm = s.slice(-13, -11), dd = s.slice(-11, -9);
  if (!/^\d{6}$/.test(yy + mm + dd) || (tipo !== 'C' && tipo !== 'P') || !(strike > 0)) return null;
  return { strike, tipo, exp: `20${yy}-${mm}-${dd}` };
}

/* fetch con timeout para no colgar el panel esperando la red. */
function fetchTO(u, ms = 8000) {
  const ac = new AbortController();
  const t = setTimeout(() => { try { ac.abort(); } catch (_) {} }, ms);
  return fetch(u, { cache: 'no-store', signal: ac.signal }).finally(() => clearTimeout(t));
}

export async function cadenaOpciones(symbol) {
  let j;
  try {
    const r = await fetchTO(url(symbol));
    if (!r.ok) return { ok: false, error: 'http', code: r.status };
    j = await r.json();
  } catch (_) { return { ok: false, error: 'red' }; }
  const d = j && (j.data || j);
  const arr = d && (d.options || d.data || null);
  if (!Array.isArray(arr) || !arr.length) return { ok: false, error: 'vacio' };
  const precio = +d.current_price || +d.close || +d.last || 0;
  const exps = new Map();
  for (const o of arr) {
    const p = parseOCC(o.option || o.symbol || o.optionSymbol); if (!p) continue;
    let E = exps.get(p.exp); if (!E) { E = { fecha: p.exp, strikes: new Map() }; exps.set(p.exp, E); }
    let F = E.strikes.get(p.strike); if (!F) { F = { strike: p.strike, call: null, put: null }; E.strikes.set(p.strike, F); }
    const lado = { bid: +o.bid || 0, ask: +o.ask || 0, last: +(o.last_trade_price != null ? o.last_trade_price : o.last) || 0, vol: +o.volume || 0 };
    if (p.tipo === 'C') F.call = lado; else F.put = lado;
  }
  const lista = [...exps.values()]
    .map((E) => ({ fecha: E.fecha, filas: [...E.strikes.values()].sort((a, b) => a.strike - b.strike) }))
    .filter((E) => E.filas.length)
    .sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
  if (!lista.length) return { ok: false, error: 'vacio' };
  return { ok: true, symbol, precio, exps: lista, ts: Date.now() };
}
