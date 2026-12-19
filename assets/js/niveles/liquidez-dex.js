/* niveles/liquidez-dex.js · Liquidez REAL on chain de cada moneda, medida por el MISMO camino que usa el contrato
 * de Spot para comprar y vender: el router de PancakeSwap V2 (getAmountsOut) con las mismas rutas candidatas
 * (directa USDT->coin o USDT->WBNB->coin). No se consulta ningún agregador ni se inventa nada: si el router no
 * cotiza una ruta, esa moneda NO se puede operar desde la plataforma y no se ofrece.
 *
 * Qué devuelve por moneda (id del catálogo PARES):
 *   { ok, impacto, salida, ruta }
 *   impacto = desplazamiento de precio de una compra de REF_USDT (p. ej. 300 USDT) frente al precio marginal
 *             (una compra de 1 USDT), en fracción (0.012 = 1.2 %). Es lo que el usuario "pierde" por liquidez
 *             al entrar; al salir pasa lo mismo, así que ida y vuelta ≈ 2x. Incluye el fee del pool.
 *   ok = false cuando no hay ruta o el impacto es absurdo (> MAX_IMPACTO): no se puede operar con sentido.
 *
 * Se piden TODAS las cotizaciones en UNA o dos llamadas con Multicall3 (agregación de eth_call) por un RPC
 * público de BSC, sin pasar por la wallet. Caché 10 min en memoria y en localStorage (por sesión del navegador).
 */
import { PARES } from './config.js?v=2';

const RPCS = ['https://bsc-rpc.publicnode.com', 'https://bsc-dataseed.binance.org', 'https://rpc.ankr.com/bsc'];
const ROUTER = '0x10ED43C718714eb63d5aA57B78B54704E256024E';   // PancakeSwap V2 (el mismo del contrato de Spot)
const MULTICALL = '0xcA11bde05977b3631167028862bE2a173976CA11'; // Multicall3 (misma dirección en BSC)
const USDT = '0x55d398326f99059fF775485246999027B3197955';
const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
export const REF_USDT = 300;          // tamaño de referencia de la compra que se mide
export const MAX_IMPACTO = 0.10;      // por encima de esto la moneda se considera NO operable (10 % en 300 USDT)
const TTL = 10 * 60e3, CLAVE = 'df-liquidez-dex-v1';
let _ethers = null, _mem = null, _memTs = 0, _prom = null;

async function ethers() { if (!_ethers) _ethers = await import('../vendor/ethers-6.13.4.min.js?v=126'); return _ethers; }

/* Dirección BSC de una moneda del catálogo (misma resolución que Spot: BTC = BTCB, BNB = WBNB). */
let _mon = null;
async function monedas() { if (!_mon) { try { _mon = (await import('../tokens.js?v=125')).MONEDAS; } catch (_) { _mon = {}; } } return _mon; }
export async function direccionDe(id) {
  const M = await monedas(); const alias = id === 'BTC' ? 'BTCB' : id;
  const m = M[alias] || M[id] || Object.values(M).find((x) => x && (x.simbolo === alias || x.simbolo === id)); if (!m) return null;   // tambien por simbolo (p. ej. MATIC -> POL)
  if (m.address === null) return { address: WBNB, decimals: 18, nativo: true };
  if (/^0x[0-9a-fA-F]{40}$/.test(String(m.address || ''))) return { address: m.address, decimals: +m.decimals || 18 };
  return null;
}

function leerCache() { try { const o = JSON.parse(localStorage.getItem(CLAVE) || 'null'); if (o && Date.now() - o.ts < TTL) return o.datos; } catch (_) {} return null; }
function guardarCache(d) { try { localStorage.setItem(CLAVE, JSON.stringify({ ts: Date.now(), datos: d })); } catch (_) {} }

/* Mide todas las monedas cripto del catálogo que tengan dirección en BSC. */
export async function liquidez(force) {
  if (!force && _mem && Date.now() - _memTs < TTL) return _mem;
  if (!force) { const c = leerCache(); if (c) { _mem = c; _memTs = Date.now(); return c; } }
  if (_prom) return _prom;
  _prom = (async () => {
    const E = await ethers();
    const iface = new E.Interface(['function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[])']);
    const mc = new E.Interface(['function tryAggregate(bool requireSuccess, (address target, bytes callData)[] calls) view returns ((bool success, bytes returnData)[])']);
    const ids = PARES.filter((p) => (p.grupo || 'cripto') === 'cripto').map((p) => p.id);
    const items = []; for (const id of ids) { const d = await direccionDe(id); if (d) items.push({ id, d }); }
    const chico = E.parseUnits('1', 18), ref = E.parseUnits(String(REF_USDT), 18);
    const calls = [], meta = [];
    for (const it of items) {
      const to = it.d.address;
      const rutas = to.toLowerCase() === WBNB.toLowerCase() ? [[USDT, WBNB]] : [[USDT, to], [USDT, WBNB, to]];
      for (const ruta of rutas) for (const [tam, k] of [[chico, 'chico'], [ref, 'ref']]) {
        calls.push({ target: ROUTER, callData: iface.encodeFunctionData('getAmountsOut', [tam, ruta]) });
        meta.push({ id: it.id, ruta, k, dec: it.d.decimals });
      }
    }
    let res = null, err = null;
    for (const rpc of RPCS) {
      try {
        const prov = new E.JsonRpcProvider(rpc, 56, { staticNetwork: true });
        const data = mc.encodeFunctionData('tryAggregate', [false, calls]);
        const raw = await prov.call({ to: MULTICALL, data });
        res = mc.decodeFunctionResult('tryAggregate', raw)[0]; break;
      } catch (e) { err = e; }
    }
    if (!res) { _prom = null; throw err || new Error('sin RPC'); }
    const porId = {};
    res.forEach((r, i) => {
      const m = meta[i]; if (!r.success || !r.returnData || r.returnData === '0x') return;
      let out; try { const a = iface.decodeFunctionResult('getAmountsOut', r.returnData)[0]; out = a[a.length - 1]; } catch (_) { return; }
      const o = (porId[m.id] = porId[m.id] || {}); const key = m.ruta.join('>'); (o[key] = o[key] || {})[m.k] = Number(E.formatUnits(out, m.dec));
    });
    const datos = {};
    for (const it of items) {
      const o = porId[it.id] || {}; let mejor = null;
      for (const key in o) { const q = o[key]; if (!(q.chico > 0) || !(q.ref > 0)) continue; if (!mejor || q.ref > mejor.ref) mejor = { key, ...q }; }
      if (!mejor) { datos[it.id] = { ok: false, impacto: null, motivo: 'sin ruta' }; continue; }
      const pxChico = 1 / mejor.chico, pxRef = REF_USDT / mejor.ref;   // USDT por unidad de moneda
      const impacto = Math.max(0, pxRef / pxChico - 1);
      datos[it.id] = { ok: impacto <= MAX_IMPACTO, impacto, salida: mejor.ref, ruta: mejor.key, precioUsdt: pxChico };
    }
    _mem = datos; _memTs = Date.now(); guardarCache(datos); _prom = null;
    return datos;
  })();
  return _prom;
}

/* Etiqueta corta para la interfaz: 'alta' (<0.5 %), 'media' (<2 %), 'baja' (<= MAX), 'no' (no operable). */
export function nivelDe(info) {
  if (!info || info.impacto == null) return 'no';
  if (!info.ok) return 'no';
  if (info.impacto < 0.005) return 'alta'; if (info.impacto < 0.02) return 'media'; return 'baja';
}
export const fmtImpacto = (f) => (f == null ? '—' : (f * 100).toFixed(f < 0.1 ? 2 : 1) + '%');   // siempre el numero tal cual, sin simbolos delante
