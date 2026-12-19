/* niveles/liquidez-dex.js · Liquidez REAL on chain de cada moneda, medida por los MISMOS caminos que usa el contrato
 * de Spot 2.0 para comprar y vender: PancakeSwap V2 (getAmountsOut) y PancakeSwap V3 (QuoterV2.quoteExactInput) con
 * las mismas rutas candidatas. No se consulta ningún agregador ni se inventa nada: si ni V2 ni V3 cotizan una ruta,
 * esa moneda NO se puede operar desde la plataforma y no se ofrece.
 *
 * Qué devuelve por moneda (id del catálogo PARES):
 *   { ok, impacto, salida, venue, ruta, precioUsdt }
 *   impacto = desplazamiento de precio de una compra de REF_USDT (300 USDT) frente al precio marginal (compra de
 *             1 USDT), por la MEJOR ruta de cada tamaño, en fracción (0.012 = 1.2 %). Incluye el fee del pool.
 *   venue   = 2 (V2) o 3 (V3): por dónde saldría hoy la compra de 300 USDT.
 *   ok = false cuando no hay ruta o el impacto es absurdo (> MAX_IMPACTO).
 *
 * Todas las cotizaciones van en lotes por Multicall3 (eth_call) a un RPC público de BSC, sin pasar por la wallet.
 * El quoter de V3 no es "view" pero dentro de un eth_call funciona igual. Caché 10 min (memoria + localStorage).
 *
 * También exporta candidatasV2/candidatasV3/pathV3 para que contrato.js construya las rutas candidatas que el
 * contrato evalúa on chain al operar (mismas rutas = misma medida).
 */
import { PARES } from './config.js?v=2';
import { EXTRA } from './tokens-bsc-extra.js?v=2';

const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.binance.org', 'https://rpc.ankr.com/bsc'];
export const ROUTER_V2 = '0x10ED43C718714eb63d5aA57B78B54704E256024E';   // PancakeSwap V2 Router
export const QUOTER_V3 = '0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997';   // PancakeSwap V3 QuoterV2 (oficial BSC)
const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11';          // Multicall3
export const USDT = '0x55d398326f99059fF775485246999027B3197955';
export const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
export const REF_USDT = 300;          // tamaño de referencia de la compra que se mide
export const MAX_IMPACTO = 0.10;      // por encima de esto la moneda se considera NO operable (10 % en 300 USDT)
const FEES_DIRECTO = [100, 500, 2500, 10000];   // fee tiers de V3 para from->to directo
const FEES_VIA = [500, 2500, 10000];            // fee tiers del tramo WBNB->to (USDT->WBNB va por el pool 500)
const FEE_USDT_WBNB = 500;
const LOTE = 110;                      // cotizaciones por eth_call (gas acotado)
const TTL = 10 * 60e3, CLAVE = 'df-liquidez-dex-v2';
let _ethers = null, _mem = null, _memTs = 0, _prom = null;

async function ethers() { if (!_ethers) _ethers = await import('../vendor/ethers-6.13.4.min.js?v=126'); return _ethers; }

/* ── Dirección BSC de una moneda del catálogo (tokens.js + tokens-bsc-extra.js; BTC = BTCB, BNB = WBNB) ── */
let _mon = null;
async function monedas() { if (!_mon) { try { _mon = (await import('../tokens.js?v=125')).MONEDAS; } catch (_) { _mon = {}; } } return _mon; }
export async function direccionDe(id) {
  const M = await monedas(); const alias = id === 'BTC' ? 'BTCB' : id;
  const m = M[alias] || M[id] || Object.values(M).find((x) => x && (x.simbolo === alias || x.simbolo === id));
  if (m) {
    if (m.address === null) return { address: WBNB, decimals: 18, nativo: true };
    if (/^0x[0-9a-fA-F]{40}$/.test(String(m.address || ''))) return { address: m.address, decimals: +m.decimals || 18 };
  }
  const e = EXTRA[id]; if (e) return { address: e.address, decimals: +e.decimals || 18 };
  return null;
}
/* Ids del catálogo con dirección en BSC (tokens.js o extra): lo que puede llegar a operarse. */
export async function idsConDireccion() {
  const out = [];
  for (const p of PARES) if ((p.grupo || 'cripto') === 'cripto' && await direccionDe(p.id)) out.push(p.id);
  return out;
}

/* ── Rutas V3: path = token(20) | fee(3) | token(20) [| fee | token] ── */
export function pathV3(E, tokens, fees) {
  const tipos = [], vals = [];
  tokens.forEach((t, i) => { tipos.push('address'); vals.push(t); if (i < fees.length) { tipos.push('uint24'); vals.push(fees[i]); } });
  return E.solidityPacked(tipos, vals);
}
/* Candidatas V3 para un swap from->to: directas por cada fee tier y, si ninguno de los dos es WBNB, vía WBNB. */
export function candidatasV3(E, from, to) {
  const f = from.toLowerCase(), t = to.toLowerCase(), out = [];
  FEES_DIRECTO.forEach((fee) => out.push({ path: pathV3(E, [from, to], [fee]), desc: 'V3 ' + fee }));
  if (f !== WBNB.toLowerCase() && t !== WBNB.toLowerCase()) {
    const feeIn = (f === USDT.toLowerCase()) ? FEE_USDT_WBNB : 2500;
    FEES_VIA.forEach((fee) => out.push({ path: pathV3(E, [from, WBNB, to], [feeIn, fee]), desc: 'V3 via WBNB ' + fee }));
  }
  return out;
}
/* Candidatas V2 para from->to: directa y vía WBNB / USDT según corresponda. */
export function candidatasV2(from, to) {
  const f = from.toLowerCase(), t = to.toLowerCase(), out = [[from, to]];
  if (f !== WBNB.toLowerCase() && t !== WBNB.toLowerCase()) out.push([from, WBNB, to]);
  if (f !== USDT.toLowerCase() && t !== USDT.toLowerCase()) out.push([from, USDT, to]);
  return out;
}

function leerCache() { try { const o = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (o && Date.now() - o.ts < TTL) return o.datos; } catch (_) {} return null; }
function guardarCache(d) { try { localStorage.setItem(CLAVE, JSON.stringify({ ts: Date.now(), datos: d })); } catch (_) {} }

/* Ejecuta { target, callData }[] por Multicall3.tryAggregate, en lotes (el primero en serie para elegir RPC, el
   resto en paralelo). Devuelve returnData[] alineado (null si esa llamada falló). */
export async function multicall(E, calls) {
  const mc = new E.Interface(['function tryAggregate(bool requireSuccess, (address target, bytes callData)[] calls) view returns ((bool success, bytes returnData)[])']);
  const lotes = []; for (let i = 0; i < calls.length; i += LOTE) lotes.push(calls.slice(i, i + LOTE));
  if (!lotes.length) return [];
  let err = null;
  for (const rpc of RPCS) {
    try {
      const p = new E.JsonRpcProvider(rpc, 56, { staticNetwork: true });
      const uno = async (l) => { const rw = await p.call({ to: MULTICALL, data: mc.encodeFunctionData('tryAggregate', [false, l]) }); return mc.decodeFunctionResult('tryAggregate', rw)[0]; };
      const r0 = await uno(lotes[0]);
      const resto = await Promise.all(lotes.slice(1).map(uno));
      return [r0].concat(resto).flat().map((r) => (r.success && r.returnData && r.returnData !== '0x') ? r.returnData : null);
    } catch (e) { err = e; }
  }
  throw err || new Error('sin RPC');
}

/* ── Mide todas las monedas cripto del catálogo que tengan dirección en BSC ── */
export async function liquidez(force) {
  if (!force && _mem && Date.now() - _memTs < TTL) return _mem;
  if (!force) { const c = leerCache(); if (c) { _mem = c; _memTs = Date.now(); return c; } }
  if (_prom) return _prom;
  _prom = (async () => {
    const E = await ethers();
    const iV2 = new E.Interface(['function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[])']);
    const iV3 = new E.Interface(['function quoteExactInput(bytes path, uint256 amountIn) returns (uint256 amountOut, uint160[] sqrtPriceX96AfterList, uint32[] initializedTicksCrossedList, uint256 gasEstimate)']);
    const items = []; for (const id of await idsConDireccion()) { const d = await direccionDe(id); if (d) items.push({ id, d }); }
    const chico = E.parseUnits('1', 18), ref = E.parseUnits(String(REF_USDT), 18);
    const calls = [], meta = [];
    for (const it of items) {
      const to = it.d.address;
      const v2 = candidatasV2(USDT, to), v3 = candidatasV3(E, USDT, to);
      for (const [tam, k] of [[chico, 'chico'], [ref, 'ref']]) {
        v2.forEach((ruta) => { calls.push({ target: ROUTER_V2, callData: iV2.encodeFunctionData('getAmountsOut', [tam, ruta]) }); meta.push({ id: it.id, key: 'V2 ' + ruta.length, venue: 2, k, dec: it.d.decimals, tipo: 'v2' }); });
        v3.forEach((c) => { calls.push({ target: QUOTER_V3, callData: iV3.encodeFunctionData('quoteExactInput', [c.path, tam]) }); meta.push({ id: it.id, key: c.desc, venue: 3, k, dec: it.d.decimals, tipo: 'v3' }); });
      }
    }
    let res; try { res = await multicall(E, calls); } catch (e) { _prom = null; throw e; }
    const porId = {};
    res.forEach((rd, i) => {
      if (!rd) return; const m = meta[i]; let out;
      try { if (m.tipo === 'v2') { const a = iV2.decodeFunctionResult('getAmountsOut', rd)[0]; out = a[a.length - 1]; } else { out = iV3.decodeFunctionResult('quoteExactInput', rd)[0]; } } catch (_) { return; }
      const o = (porId[m.id] = porId[m.id] || {}); (o[m.key] = o[m.key] || { venue: m.venue })[m.k] = Number(E.formatUnits(out, m.dec));
    });
    const datos = {};
    for (const it of items) {
      const o = porId[it.id] || {}; let mejorRef = null, mejorChico = null;
      for (const key in o) { const q = o[key]; if (q.ref > 0 && (!mejorRef || q.ref > mejorRef.ref)) mejorRef = { key, ...q }; if (q.chico > 0 && (!mejorChico || q.chico > mejorChico.chico)) mejorChico = { key, ...q }; }
      if (!mejorRef || !mejorChico) { datos[it.id] = { ok: false, impacto: null, motivo: 'sin ruta' }; continue; }
      const pxChico = 1 / mejorChico.chico, pxRef = REF_USDT / mejorRef.ref;   // USDT por unidad de moneda
      const impacto = Math.max(0, pxRef / pxChico - 1);
      datos[it.id] = { ok: impacto <= MAX_IMPACTO, impacto, salida: mejorRef.ref, venue: mejorRef.venue, ruta: mejorRef.key, precioUsdt: pxChico };
    }
    _mem = datos; _memTs = Date.now(); guardarCache(datos); _prom = null;
    return datos;
  })();
  return _prom;
}

/* Etiqueta corta para la interfaz: 'alta' (<0.5 %), 'media' (<2 %), 'baja' (<= MAX), 'no' (no operable). */
export function nivelDe(info) {
  if (!info || info.impacto == null || !info.ok) return 'no';
  if (info.impacto < 0.005) return 'alta'; if (info.impacto < 0.02) return 'media'; return 'baja';
}
export const fmtImpacto = (f) => (f == null ? '—' : (f * 100).toFixed(f < 0.1 ? 2 : 1) + '%');
