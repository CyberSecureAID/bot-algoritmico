/* modules/spot/contrato.js — Cableado on chain de la seccion Spot al contrato SpotDF 2.0.
   ──────────────────────────────────────────────────────────────────────────────
   NO custodial: los fondos salen de la wallet del usuario y vuelven a su wallet en la
   misma transaccion. El usuario aprueba (approve) el token UNA sola vez (ilimitado) y
   desde ahi cada apertura o cierre es UNA firma. Pagando con BNB siempre es una firma.

   SPOT 2.0 (implementacion actual 0xBf2924DC65C4340D5F4421A9cd36Dc356bf0223b tras el proxy 0x18f8d4BCE71CF169Abf3fd7ba799b76069B0CfC6; NO usar 0x474e5cCF… OZ 4.9, es incompatible con el proxy):
   - Sin comisiones (ni apertura ni sobre ganancia). Sin ordenes limite, sin keeper, sin TP/SL.
   - Ruteo PancakeSwap V2 + V3: este front cotiza TODAS las rutas candidatas (V2 directa / via
     WBNB / via USDT; V3 por fee tier directo y via WBNB) en UNA llamada Multicall3, manda al
     contrato la mejor V2 y las 2 mejores V3, y el CONTRATO vuelve a cotizarlas on chain y
     ejecuta por la que mas saca (abrirLong2 / abrirShort2 / cerrar2 con struct Rutas).
   - impacto(): antes de pedir la firma se le pregunta al propio contrato cuanto mueve el
     precio esta operacion. Si es un desastre (>= UMBRAL_BPS, 1,5 %) sale el aviso del Bot 5
     (assets/js/aviso-impacto.js) con precio de llenado, perdida inmediata y precio de salida
     recomendado; el usuario decide (o lo silencia para esa moneda). Como vive aqui, aplica
     igual en Spot, movil y en todas las secciones de Analisis que operan desde la grafica.

   VELOCIDAD: todas las LECTURAS van por RPC publico de BSC (lector / Multicall3), NO por el
   provider inyectado de la wallet. Solo FIRMAR pasa por la wallet.

   Seguridad de este front: el contrato valida minOut (anti slippage) y los extremos de cada
   ruta, asi que un ruteo mal calculado aqui hace REVERTIR la tx, no pierde fondos.
   resolverToken() SOLO usa direcciones verificadas (tokens.js + tokens-bsc-extra.js, lista
   oficial de PancakeSwap) y devuelve null cuando no puede resolverla. */

import { MONEDAS } from '../../assets/js/tokens.js?v=125';
import { cuentaActual, proveedorActivo } from '../../assets/js/wallet.js?v=130';
import { EXTRA } from '../../assets/js/niveles/tokens-bsc-extra.js?v=2';
import { candidatasV2, candidatasV3, multicall, ROUTER_V2, QUOTER_V3 } from '../../assets/js/niveles/liquidez-dex.js?v=5';
import { avisoImpacto, avisoSilenciado, UMBRAL_BPS } from '../../assets/js/aviso-impacto.js?v=2';

export const SPOT_ADDR = '0x18f8d4BCE71CF169Abf3fd7ba799b76069B0CfC6';   // proxy NUEVO (23 dic 2026). El anterior 0xfC3c…73c11 quedó retirado: su slot apuntaba a un intermediario no verificado.   // proxy SpotDF (verificado)
const USDT = '0x55d398326f99059fF775485246999027B3197955';              // USDT BSC (18 dec)
const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
const RPC = 'https://bsc-rpc.publicnode.com';                            // lector (solo lectura)

const ABI_SPOT = [
  'function abrirLong2(tuple(address coin, address input, uint256 pagar, tuple(address[] v2, bytes[] v3) aUsdt, uint256 minUsdt, tuple(address[] v2, bytes[] v3) aCoin, uint256 minCoin, uint256 floorOut, uint256 deadline) q) payable returns (uint256)',
  'function abrirShort2(tuple(address coin, address input, uint256 pagar, tuple(address[] v2, bytes[] v3) aUsdt, uint256 minUsdt, tuple(address[] v2, bytes[] v3) aCoin, uint256 minCoin, uint256 floorOut, uint256 deadline) q) payable returns (uint256)',
  'function cerrar2(uint256 id, tuple(address[] v2, bytes[] v3) r, uint256 minOut, uint256 deadline)',
  'function impacto(uint256 amountIn, address from, address to, tuple(address[] v2, bytes[] v3) r) returns (uint256 bps, uint256 salida, uint8 venue)',
  'function posicionInfo(uint256 id) view returns (tuple(address user, address coin, bool esShort, uint256 qty, uint256 costo, uint256 refQty, uint256 floorOut, uint40 t, bool abierta))',
  'function posicionesDe(address w) view returns (uint256[])',
  'function setFloor(uint256 id, uint256 floorOut)',
  'event Abierta(uint256 indexed id, address indexed user, address indexed coin, bool esShort, uint256 costoUsdt, uint256 qty, uint256 refQty)',
  'event SwapPor(uint8 venue, address indexed from, address indexed to, uint256 entrada, uint256 salida)'
];
const ABI_ROUTER = ['function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[])'];
const ABI_QUOTER = ['function quoteExactInput(bytes path, uint256 amountIn) returns (uint256 amountOut, uint160[] sqrtPriceX96AfterList, uint32[] initializedTicksCrossedList, uint256 gasEstimate)'];
const ABI_ERC20 = [
  'function approve(address spender, uint256 amount) returns (bool)',
  'function allowance(address owner, address spender) view returns (uint256)',
  'function decimals() view returns (uint8)',
  'function balanceOf(address) view returns (uint256)'
];

let _ethers = null;
async function E() {
  if (!_ethers) _ethers = await import('../../assets/js/vendor/ethers-6.13.4.min.js?v=129');
  return _ethers;
}
/* Lector: provider SOLO lectura por RPC publico de BSC (no pasa por MetaMask). staticNetwork
   evita el viaje de deteccion de red. Es lo que hace rapidas las cotizaciones y lecturas. */
let _lector = null;
async function lector() {
  const ethers = await E();
  if (!_lector) _lector = new ethers.JsonRpcProvider(RPC, 56, { staticNetwork: true });
  return _lector;
}
/* Signer FRESCO en cada operacion (ligado a la cuenta y la red del momento: nunca viejo). */
async function _signer() {
  const ethers = await E();
  const prov = new ethers.BrowserProvider(proveedorActivo ? (proveedorActivo() || window.ethereum) : window.ethereum);
  return prov.getSigner();
}
/* Precalentar al conectar la wallet: adelanta la carga de ethers (archivo pesado) y abre el
   lector, que es lo que antes tardaba segundos al tocar Long/Short. */
export async function precalentar() { try { await E(); await lector(); } catch (_) {} }

/* ── Firma para el KEEPER (autorizar ordenes TP/SL/limite sin gas) ──
   El usuario firma un mensaje con su wallet; el keeper verifica que la firma sea del
   dueno real de la posicion on chain antes de aceptar la orden. No mueve fondos. */
export async function firmarMensaje(mensaje) {
  const s = await _signer();
  return s.signMessage(mensaje);
}
export async function cuentaFirmante() {
  const s = await _signer();
  return s.getAddress();
}

/* coin de la grafica -> { address, decimals } en BSC, SOLO si es una direccion verificada. */
export function resolverToken(par) {
  if (!par) return null;
  const esDir = (x) => typeof x === 'string' && /^0x[0-9a-fA-F]{40}$/.test(x);
  if (esDir(par.addr)) return { address: par.addr, decimals: +par.decimals || 18 };
  if (esDir(par.address)) return { address: par.address, decimals: +par.decimals || 18 };
  const coin = par.coin || par.id;
  const alias = coin === 'BTC' ? 'BTCB' : coin;           // en BSC, BTC es BTCB
  const m = MONEDAS[alias] || MONEDAS[coin];
  if (m && esDir(m.address)) return { address: m.address, decimals: +m.decimals || 18 };
  if (m && m.address === null) return { address: WBNB, decimals: 18 };   // BNB nativo -> WBNB on chain
  const ex = EXTRA[coin] || EXTRA[alias];                                   // lista oficial de PancakeSwap (verificada)
  if (ex && esDir(ex.address)) return { address: ex.address, decimals: +ex.decimals || 18 };
  return null;
}
export function operableOnchain(par) { return !!resolverToken(par); }

/* Rutas candidatas entre dos tokens, cotizadas TODAS en una sola llamada (Multicall3, por el lector):
   V2 (directa, via WBNB, via USDT) y V3 (fee tiers 100/500/2500/10000 directo y via WBNB). Devuelve la
   struct Rutas que espera el contrato: la MEJOR ruta V2 y las 2 mejores V3 (el contrato vuelve a
   cotizar on chain y ejecuta por la que mas saca), mas la mejor salida estimada. null si no hay pool. */
async function rutasPara(ethers, from, to, amountIn) {
  if (from.toLowerCase() === to.toLowerCase() || !(amountIn > 0n)) return null;
  const iV2 = new ethers.Interface(ABI_ROUTER), iV3 = new ethers.Interface(ABI_QUOTER);
  const v2 = candidatasV2(from, to), v3 = candidatasV3(ethers, from, to);
  const calls = v2.map((path) => ({ target: ROUTER_V2, callData: iV2.encodeFunctionData('getAmountsOut', [amountIn, path]) }))
    .concat(v3.map((c) => ({ target: QUOTER_V3, callData: iV3.encodeFunctionData('quoteExactInput', [c.path, amountIn]) })));
  let res;
  try { res = await multicall(ethers, calls); }
  catch (e) { try { console.error('[spot] cotización de rutas (RPC):', e); } catch (_) {} const er = new Error('Could not quote the swap routes right now (BSC RPC). Try again in a moment.'); er.causa = e; throw er; }
  let mejorV2 = null; const outsV3 = [];
  res.forEach((rd, i) => {
    if (!rd) return;
    try {
      if (i < v2.length) { const a = iV2.decodeFunctionResult('getAmountsOut', rd)[0]; const o = a[a.length - 1]; if (o > 0n && (!mejorV2 || o > mejorV2.out)) mejorV2 = { path: v2[i], out: o }; }
      else { const o = iV3.decodeFunctionResult('quoteExactInput', rd)[0]; if (o > 0n) outsV3.push({ path: v3[i - v2.length].path, out: o }); }
    } catch (_) {}
  });
  outsV3.sort((x, y) => (y.out > x.out ? 1 : y.out < x.out ? -1 : 0));
  const topV3 = outsV3.slice(0, 2);
  if (!mejorV2 && !topV3.length) return null;
  let out = mejorV2 ? mejorV2.out : 0n, venue = mejorV2 ? 2 : 0;
  if (topV3.length && topV3[0].out > out) { out = topV3[0].out; venue = 3; }
  return { v2: mejorV2 ? mejorV2.path : [], v3: topV3.map((x) => x.path), out, venue };
}
const conSlippage = (out, bps) => out - (out * BigInt(Math.max(0, Math.min(5000, bps | 0))) / 10000n);
const soloRutas = (r) => ({ v2: r.v2, v3: r.v3 });

/* Impacto de precio segun el PROPIO contrato (impacto(): compra grande vs compra de amountIn/1000 por la
   mejor ruta de cada tamaño, en puntos base). Se pregunta por eth_call al lector. Si el RPC falla, se
   sigue sin aviso con la salida estimada aqui (el contrato igual protege con minOut). */
async function impactoContrato(ethers, prov, amountIn, from, to, r) {
  try {
    const c = new ethers.Contract(SPOT_ADDR, ABI_SPOT, prov);
    const x = await c.impacto.staticCall(amountIn, from, to, soloRutas(r));
    const salida = BigInt(x.salida ?? x[1]);
    return { bps: Number(x.bps ?? x[0]), salida: salida > 0n ? salida : r.out, venue: Number(x.venue ?? x[2]) || r.venue };
  } catch (_) { return { bps: null, salida: r.out, venue: r.venue }; }
}

/* Aviso inteligente (Bot 5) SOLO si el impacto es un desastre y la moneda no esta silenciada. Resuelve
   false si el usuario cancela. tipo: 'compra' (abre long / recompra de short), 'venta' (cierra long),
   'short' (abre short: la cotizacion fija la entrada). */
async function avisarSiImpacta({ bps, coin, tipo, precioFill, precioMercado, precioEntrada }) {
  if (bps == null || bps < UMBRAL_BPS || avisoSilenciado(coin)) return { seguir: true, mostrado: false };
  const imp = bps / 10000;
  const recomendado = tipo === 'venta' ? (precioEntrada > 0 ? precioEntrada * (1 + imp) : precioFill * (1 + imp))
    : tipo === 'short' ? precioFill / (1 + imp) : precioFill * (1 + imp);
  const ok = await avisoImpacto({ coin, tipo, impactoPct: bps / 100, precioFill, precioMercado: precioMercado || precioFill / (1 + imp), precioEntrada, recomendado });
  return { seguir: !!ok, mostrado: true };
}
const CANCELADO = 'You cancelled the trade.';

/* Guardia de precio: compara el precio MARGINAL del pool on chain (el precio de la primera unidad, sin el
   impacto de esta operacion) contra el precio REAL del grafico (refPrice). Si se alejan demasiado, el pool esta
   mal valorado o manipulado y la operacion te clavaria (como paso con ZKC): se BLOQUEA. La PROFUNDIDAD
   (impacto por tamaño) es otra cosa: esa la avisa el Bot 5 y el usuario decide. Por eso el precio se corrige
   por el impacto medido (bps) antes de comparar: una moneda fina pero bien valorada pasa al aviso, no al bloqueo. */
const DESV_MAX = 0.05;   // 5%: las monedas liquidas quedan < 1%; un pool podrido se dispara.
function _guardPrecio(ethers, out, usdtWei, refPrice, coinDec, bps) {
  if (!(refPrice > 0) || !(out > 0n)) return;
  const coinOut = Number(ethers.formatUnits(out, coinDec)); if (!(coinOut > 0)) return;
  const pxFill = Number(ethers.formatUnits(usdtWei, 18)) / coinOut;             // USD por moneda que pagarias
  const pxOnchain = pxFill / (1 + (bps > 0 ? bps / 10000 : 0));                  // precio marginal del pool
  const dev = Math.abs(pxOnchain - refPrice) / refPrice;
  if (dev > DESV_MAX) { const e = new Error('POOL_MALO'); e.pxOnchain = pxOnchain; e.pxRef = refPrice; throw e; }
}

/* Error claro cuando una moneda no tiene pool en PancakeSwap (para distinguirlo y abrir
   vista previa en vez de bloquear). */
export const SIN_POOL = 'NO_POOL';

/* allowance se LEE por el lector (rapido); el approve (si hace falta) se FIRMA por la wallet.
   Permiso ILIMITADO una sola vez por token: la primera operacion con esa moneda pide approve y
   las siguientes ya no (el usuario pidio el minimo de firmas). El contrato solo puede mover lo
   que el propio usuario ordena en cada tx firmada (no hay keeper ni terceros en 2.0). */
async function _aprobarSiHace(ethers, tokenAddr, monto, cuenta, signer, prov) {
  const read = new ethers.Contract(tokenAddr, ABI_ERC20, prov);
  const act = await read.allowance(cuenta, SPOT_ADDR);
  if (act < monto) {
    const w = new ethers.Contract(tokenAddr, ABI_ERC20, signer);
    const tx = await w.approve(SPOT_ADDR, ethers.MaxUint256); await tx.wait();
  }
}

/* ── Abrir a mercado (long o short) sobre el par EN PANTALLA. No cambia de moneda.
   pagar: 'USDT' o 'BNB'. monto: cantidad en esa moneda. Una firma (dos solo la primera vez que
   se usa un token, por el approve). Devuelve { hash, tx, costoUsdt, coin, decimals }. ── */
export async function abrirMercadoSpot({ par, lado, pagar = 'USDT', monto, slippageBps = 100, floorOut = 0, deadlineSeg = 300, refPrice = 0 }) {
  const ethers = await E();
  const cuenta = cuentaActual && cuentaActual();
  if (!cuenta) throw new Error('Connect your wallet first.');
  const tok = resolverToken(par);
  if (!tok) throw new Error('This coin is not tradeable on-chain yet.');
  if (!(monto > 0)) throw new Error('Enter an amount first.');
  const prov = await lector();
  const dl = BigInt(Math.floor(Date.now() / 1000) + Math.max(60, deadlineSeg));
  const floorWei = floorOut > 0 ? ethers.parseUnits(Number(floorOut).toFixed(8), lado === 'short' ? tok.decimals : 18) : 0n;
  const simbolo = (par && (par.simbolo || par.coin || par.id)) || 'this coin';

  let aUsdt = { v2: [], v3: [] }, minUsdt, pagarWei, input, usdtEst, overrides = {};
  if (pagar === 'BNB') {
    const valueWei = ethers.parseUnits(Number(monto).toFixed(18), 18);
    const rb = await rutasPara(ethers, WBNB, USDT, valueWei);
    if (!rb) throw new Error('No BNB to USDT route right now.');
    aUsdt = soloRutas(rb); minUsdt = conSlippage(rb.out, slippageBps); usdtEst = rb.out;
    input = ethers.ZeroAddress; pagarWei = 0n; overrides = { value: valueWei };   // TODO el BNB es capital: abrir es gratis
  } else {
    pagarWei = ethers.parseUnits(Number(monto).toFixed(8), 18);                   // USDT 18 dec en BSC
    minUsdt = pagarWei; usdtEst = pagarWei; input = USDT;
  }
  // Rutas USDT -> coin cotizadas aqui (una Multicall) y luego el impacto segun el contrato.
  const r = await rutasPara(ethers, USDT, tok.address, usdtEst);
  if (!r) throw new Error(SIN_POOL);
  const imp = await impactoContrato(ethers, prov, usdtEst, USDT, tok.address, r);
  _guardPrecio(ethers, imp.salida, usdtEst, refPrice, tok.decimals, imp.bps);    // bloquea si el pool esta MAL VALORADO (5 % sobre el precio marginal)
  const coinOut = Number(ethers.formatUnits(imp.salida, tok.decimals));
  const fill = coinOut > 0 ? Number(ethers.formatUnits(usdtEst, 18)) / coinOut : 0;
  const av = await avisarSiImpacta({ bps: imp.bps, coin: simbolo, tipo: lado === 'short' ? 'short' : 'compra', precioFill: fill, precioMercado: refPrice });
  if (!av.seguir) throw new Error(CANCELADO);

  const signer = await _signer();
  if (pagar !== 'BNB') await _aprobarSiHace(ethers, USDT, pagarWei, cuenta, signer, prov);
  const spot = new ethers.Contract(SPOT_ADDR, ABI_SPOT, signer);
  const q = {
    coin: tok.address, input, pagar: pagarWei,
    aUsdt, minUsdt,
    aCoin: soloRutas(r), minCoin: lado === 'short' ? 0n : conSlippage(imp.salida, slippageBps),
    floorOut: floorWei, deadline: dl
  };
  const tx = lado === 'short' ? await spot.abrirShort2(q, overrides) : await spot.abrirLong2(q, overrides);
  // Se devuelve EN CUANTO la tx se ENVIA (no se espera a minar): la UI registra la posicion al
  // instante y el minado se confirma en segundo plano con env.tx.wait() + idDeRecibo().
  try { registrarTokenVisto(tok.address, simbolo, tok.decimals); } catch (_) {}
  return { hash: tx.hash, tx, costoUsdt: Number(ethers.formatUnits(usdtEst, 18)), coin: tok.address, decimals: tok.decimals, venue: imp.venue, impactoBps: imp.bps };
}

/* Tras minar la apertura, saca el id de posicion on chain del recibo (evento Abierta). */
export async function idDeRecibo(rec) {
  try {
    const ethers = await E();
    const iface = new ethers.Interface(ABI_SPOT);
    for (const lg of (rec.logs || [])) { try { const pl = iface.parseLog(lg); if (pl && pl.name === 'Abierta') return Number(pl.args.id); } catch (_) {} }
  } catch (_) {}
  return null;
}

/* ── Ordenes limite: RETIRADAS en Spot 2.0 (decision de producto: sin keeper ni TP/SL automaticos).
   Se conservan los nombres exportados para que los importadores viejos no rompan. ── */
const SIN_LIMITES = 'Limit orders are not available: Spot 2.0 only executes market orders that you sign yourself.';
export async function crearLimiteSpot() { throw new Error(SIN_LIMITES); }
export async function cancelarLimiteSpot() { throw new Error(SIN_LIMITES); }
export async function ordenLimiteInfo() { return null; }
export async function misLimitesSpot() { return []; }

/* Decimales reales del token on chain (p.coin viene de posicionInfo como direccion). */
async function _decimalsToken(ethers, prov, addr) {
  try { const erc = new ethers.Contract(addr, ABI_ERC20, prov); return Number(await erc.decimals()) || 18; } catch (_) { return 18; }
}
/* ── Guarda de SALIDA (la que faltaba, y es la causa del desastre tipo ZKC) ──
   Al ABRIR ya se bloquea un pool mal valorado (_guardPrecio). Al CERRAR tambien hay que mirar:
   el minOut de cierre sale del PROPIO pool, asi que si el pool esta podrido/iliquido, la venta
   NO revierte y te clava un precio pesimo. Aqui se compara el precio IMPLICITO que da el pool al
   cerrar contra el precio REAL de mercado (refPrice). Si el pool paga mucho menos (long) o cobra
   mucho mas (short) que el mercado, NO se cierra en silencio: se lanza POOL_MALO_SALIDA para que
   el front AVISE y deje decidir. Con forzar=true (el usuario confirmo) se salta, para NUNCA
   atrapar a quien de verdad necesita salir aunque la moneda se haya desplomado. */
const TOL_SALIDA = 0.05;   // 5% peor que el mercado dispara el aviso (antes 12%)
function _guardSalida(ethers, esShort, out, p, refPrice, coinDec, forzar, bps) {
  if (forzar || !(refPrice > 0) || !(out > 0n)) return;
  const k = 1 + (bps > 0 ? bps / 10000 : 0);                 // se descuenta el impacto por tamaño: aqui se vigila la VALORACION del pool
  if (!esShort) {
    const coinQty = Number(ethers.formatUnits(p.qty, coinDec)); if (!(coinQty > 0)) return;
    const usdtOut = Number(ethers.formatUnits(out, 18));
    const poolPx = usdtOut / coinQty * k;                   // USDT por moneda que te paga el pool (precio marginal)
    if (poolPx < refPrice * (1 - TOL_SALIDA)) _lanzaSalida(poolPx, refPrice);
  } else {
    const usdtIn = Number(ethers.formatUnits(p.costo, 18));
    const coinOut = Number(ethers.formatUnits(out, coinDec)); if (!(coinOut > 0)) return;
    const poolPx = usdtIn / coinOut / k;                    // USDT por moneda que te cobra el pool al recomprar (precio marginal)
    if (poolPx > refPrice * (1 + TOL_SALIDA)) _lanzaSalida(poolPx, refPrice);
  }
}
function _lanzaSalida(poolPx, mercado) {
  const e = new Error('POOL_MALO_SALIDA');
  e.recibes = poolPx; e.mercado = mercado;
  e.desvPct = mercado > 0 ? Math.abs(poolPx - mercado) / mercado * 100 : 0;
  throw e;
}

/* ── Cerrar a mercado una posicion on chain (la firma SOLO su dueño). Lee por el lector, cotiza V2+V3,
   pregunta el impacto al contrato (aviso del Bot 5 si es un desastre), aprueba el activo a entregar si hace
   falta (una vez, ilimitado) y llama a cerrar2 con minOut anti slippage. refPrice = precio real de mercado
   para la guarda de salida; forzar salta la guarda si el usuario ya confirmo. ── */
export async function cerrarMercadoSpot({ id, slippageBps = 100, deadlineSeg = 300, refPrice = 0, forzar = false }) {
  const ethers = await E();
  const cuenta = cuentaActual && cuentaActual();
  if (!cuenta) throw new Error('Connect your wallet first.');
  const prov = await lector();
  const spotR = new ethers.Contract(SPOT_ADDR, ABI_SPOT, prov);       // posicionInfo por lector
  const p = await spotR.posicionInfo(id);
  if (!p.abierta) throw new Error('Position already closed.');
  const coinDec = await _decimalsToken(ethers, prov, p.coin);
  const sim = _resolverSimbolo(p.coin).simbolo;
  const dl = BigInt(Math.floor(Date.now() / 1000) + Math.max(60, deadlineSeg));

  let r, imp, tokenAEntregar, montoAEntregar;
  if (!p.esShort) {
    r = await rutasPara(ethers, p.coin, USDT, p.qty);
    if (!r) throw new Error('No liquidity route to close.');
    imp = await impactoContrato(ethers, prov, p.qty, p.coin, USDT, r);
    const qty = Number(ethers.formatUnits(p.qty, coinDec)), usdtOut = Number(ethers.formatUnits(imp.salida, 18));
    const entrada = qty > 0 ? Number(ethers.formatUnits(p.costo, 18)) / qty : 0;
    const av = await avisarSiImpacta({ bps: imp.bps, coin: sim, tipo: 'venta', precioFill: qty > 0 ? usdtOut / qty : 0, precioMercado: refPrice, precioEntrada: entrada });
    if (!av.seguir) throw new Error(CANCELADO);
    _guardSalida(ethers, false, imp.salida, p, refPrice, coinDec, forzar || av.mostrado, imp.bps);   // si ya vio el aviso con las cifras, no se le pregunta dos veces
    tokenAEntregar = p.coin; montoAEntregar = p.qty;
  } else {
    r = await rutasPara(ethers, USDT, p.coin, p.costo);
    if (!r) throw new Error('No liquidity route to close.');
    imp = await impactoContrato(ethers, prov, p.costo, USDT, p.coin, r);
    const coinOut = Number(ethers.formatUnits(imp.salida, coinDec)), usdtIn = Number(ethers.formatUnits(p.costo, 18));
    const refQty = Number(ethers.formatUnits(p.refQty, coinDec));
    const av = await avisarSiImpacta({ bps: imp.bps, coin: sim, tipo: 'compra', precioFill: coinOut > 0 ? usdtIn / coinOut : 0, precioMercado: refPrice, precioEntrada: refQty > 0 ? usdtIn / refQty : 0 });
    if (!av.seguir) throw new Error(CANCELADO);
    _guardSalida(ethers, true, imp.salida, p, refPrice, coinDec, forzar || av.mostrado, imp.bps);
    tokenAEntregar = USDT; montoAEntregar = p.costo;
  }
  const signer = await _signer();
  await _aprobarSiHace(ethers, tokenAEntregar, montoAEntregar, cuenta, signer, prov);
  const spot = new ethers.Contract(SPOT_ADDR, ABI_SPOT, signer);      // cerrar por firma
  const tx = await spot.cerrar2(id, soloRutas(r), conSlippage(imp.salida, slippageBps), dl);
  // Se devuelve al ENVIAR la tx; el minado se confirma en segundo plano con env.tx.wait().
  return { hash: tx.hash, tx, venue: imp.venue, impactoBps: imp.bps };
}

/* Posiciones on chain del usuario (ids). Lectura por el lector. */
export async function misPosicionesSpot() {
  try {
    const ethers = await E();
    const cuenta = cuentaActual && cuentaActual();
    if (!cuenta) return [];
    const spot = new ethers.Contract(SPOT_ADDR, ABI_SPOT, await lector());
    const ids = await spot.posicionesDe(cuenta);
    return ids.map((x) => Number(x));
  } catch (_) { return []; }
}

/* ── Tokens vistos (operados): para que el balance reconozca monedas recien compradas que
   no estan en la lista fija (ej. ZKC). Se guardan al abrir y se consultan por el lector. ── */
const LS_TOK = 'sp-tokens-vistos';
export function registrarTokenVisto(addr, simbolo, decimals) {
  if (!/^0x[0-9a-fA-F]{40}$/.test(String(addr || ''))) return;
  const a = String(addr).toLowerCase();
  if (a === USDT.toLowerCase() || a === WBNB.toLowerCase()) return;      // ya los cuenta el balance base
  try {
    const l = JSON.parse(localStorage.getItem(LS_TOK) || '[]');
    if (!Array.isArray(l) || !l.some((t) => String(t.addr || '').toLowerCase() === a)) {
      const nl = (Array.isArray(l) ? l : []).concat([{ addr, sim: String(simbolo || 'TOKEN').slice(0, 10), dec: +decimals || 18 }]);
      localStorage.setItem(LS_TOK, JSON.stringify(nl.slice(-40)));
    }
  } catch (_) {}
}
export async function saldosVistos(cuenta) {
  try {
    if (!cuenta) return [];
    let l = []; try { l = JSON.parse(localStorage.getItem(LS_TOK) || '[]'); } catch (_) {}
    if (!Array.isArray(l)) l = [];
    // WBNB SIEMPRE se consulta: el usuario puede tener saldo (residuo de swaps) y la wallet lo
    // muestra aparte del BNB nativo; si no lo contamos, el balance no cuadra con MetaMask.
    const lista = [{ addr: WBNB, sim: 'WBNB', dec: 18 }].concat(l);
    const ethers = await E(); const prov = await lector();
    const out = [];
    await Promise.all(lista.map(async (t) => {
      try {
        const erc = new ethers.Contract(t.addr, ABI_ERC20, prov);
        const raw = await erc.balanceOf(cuenta);
        if (!(raw > 0n)) return;
        const bal = Number(ethers.formatUnits(raw, t.dec || 18));
        let px = 0; try { const r = await rutasPara(ethers, t.addr, USDT, ethers.parseUnits('1', t.dec || 18)); if (r) px = Number(ethers.formatUnits(r.out, 18)); } catch (_) {}
        out.push({ sim: t.sim || 'TOKEN', addr: t.addr, bal, usd: bal * px, px });
      } catch (_) {}
    }));
    return out;
  } catch (_) { return []; }
}

/* ── Sincronizacion de posiciones ABIERTAS on chain -> vista local ──
   Lee de la cadena las posiciones abiertas del usuario (p. ej. abiertas desde otro dispositivo o
   antes de limpiar el navegador) para que el front las anada al motor con su chainId (posicion
   REAL, no vista previa). Solo LECTURA (por el lector rapido). */
function _resolverSimbolo(coin) {
  const a = String(coin || '').toLowerCase();
  if (a === WBNB.toLowerCase()) return { simbolo: 'BNB', parId: 'BNB' };
  try {
    for (const k of Object.keys(MONEDAS)) {
      const m = MONEDAS[k];
      if (m && m.address && String(m.address).toLowerCase() === a) {
        const parId = (k === 'BTCB') ? 'BTC' : (k === 'WBNB' ? 'BNB' : k);
        return { simbolo: parId, parId };
      }
    }
  } catch (_) {}
  try { for (const k of Object.keys(EXTRA)) if (String(EXTRA[k].address).toLowerCase() === a) return { simbolo: k, parId: k }; } catch (_) {}
  try {
    const l = JSON.parse(localStorage.getItem(LS_TOK) || '[]');
    const t = Array.isArray(l) && l.find((x) => String(x.addr || '').toLowerCase() === a);
    if (t && t.sim) { const s = String(t.sim).slice(0, 10); return { simbolo: s, parId: s }; }
  } catch (_) {}
  const s = a.slice(0, 6); return { simbolo: s, parId: s };
}

/* Detalle de UNA posicion on chain listo para el motor (entrada, monto, lado, simbolo). Devuelve
   null si esta cerrada o no se puede leer. entrada se deriva de costo/qty (long) o costo/refQty
   (short), con los decimales reales de la moneda. */
export async function posicionDetalle(id) {
  try {
    const ethers = await E();
    const prov = await lector();
    const spot = new ethers.Contract(SPOT_ADDR, ABI_SPOT, prov);
    const p = await spot.posicionInfo(id);
    if (!p || !p.abierta) return null;
    const dec = await _decimalsToken(ethers, prov, p.coin);
    const costo = Number(ethers.formatUnits(p.costo, 18));              // USDT 18 dec
    const esShort = !!p.esShort;
    let entrada = 0, qty = 0;
    if (!esShort) { qty = Number(ethers.formatUnits(p.qty, dec)); entrada = qty > 0 ? costo / qty : 0; }
    else { const ref = Number(ethers.formatUnits(p.refQty, dec)); entrada = ref > 0 ? costo / ref : 0; qty = ref; }
    if (!(entrada > 0) || !(costo > 0)) return null;
    const s = _resolverSimbolo(p.coin);
    return { chainId: Number(id), coin: p.coin, lado: esShort ? 'short' : 'long', amount: costo, entrada, qty, parId: s.parId, simbolo: s.simbolo };
  } catch (_) { return null; }
}

/* Todas las posiciones ABIERTAS del usuario on chain, con su detalle (para reconciliar la vista). */
export async function posicionesAbiertasDetalle() {
  try {
    const ids = await misPosicionesSpot();
    if (!ids.length) return [];
    const out = await Promise.all(ids.map((id) => posicionDetalle(id)));
    return out.filter(Boolean);
  } catch (_) { return []; }
}
