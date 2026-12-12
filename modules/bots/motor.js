/**
 * GRIDBOT: capa de contrato + matemática de rejilla (para la web)
 * ================================================================
 *
 * Habla con el contrato GridBot desplegado en BSC. Usa `ethers` (desde CDN, sin
 * build) SOLO en esta parte, porque `crearRejilla` lleva una estructura con
 * arrays anidados y codificarla a mano es donde se cuelan errores.
 *
 * NO custodia nada: el usuario firma cada acción con su wallet. El capital vive
 * en su wallet; el bot solo tiene el permiso (allowance) para operar el par.
 *
 * Lo que vive en la wallet del usuario: su capital de trading.
 * Lo único que deja en el contrato: un tanque de BNB para gas (retirable).
 */

// La librería vive en ESTE repositorio. Carga directa: sin CDN, sin esperas,
// sin nada externo que pueda quedarse colgado y dejar la app en 'Cargando…'.
import * as ethers from './ethers.min.js';
import * as wallet from './wallet.js';

// ⚠️ IMPORTANTE: cambia esta dirección por la de tu PROXY de GridBotV2 recién desplegado.
// (La de abajo es el contrato V1 viejo; con el V2 ya no sirve.)
export const GRIDBOT = '0x4e86430BC2260FE359d1Ea7Eef8B595fB241F93B';
export const WBNB    = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
const RPCS = [
  'https://bsc-dataseed.binance.org',
  'https://bsc-dataseed1.defibit.io',
  'https://bsc-dataseed1.ninicoin.io',
  'https://bsc-dataseed2.binance.org'
];

const ABI = [
  // --- bots (V11) ---
  'function crearRejilla((address base,address quote,uint256 ordenQuote,uint256 ordenBase,(uint128 minOutCompra,uint128 minOutVenta,uint8 estado)[] niveles,uint16 slippageBps,uint32 cooldownSeg,uint128 tpUnitOut,uint128 slUnitOut,uint24 feeTier,uint8 modo,uint16 objetivoBps,uint16 factorBps,uint256 compraInicialQuote,uint16 margenBps,uint256 botId,uint256 intervalo,uint32 comprasMax)) payable',
  'function ejecutar(bytes32,uint256)',
  'function cerrarAhora(bytes32)',
  'function claveBot(address,address,address,uint256) pure returns (bytes32)',
  'function misRejillas(address) view returns (bytes32[])',
  'function duenoDe(bytes32) view returns (address)',
  // --- cobro de bots (V11) ---
  'function pagarMes() payable',
  'function costoBotBNB() view returns (uint256)',
  'function owner() view returns (address)', 'function owner2() view returns (address)',
  // errores personalizados del contrato y sus librerias: con ellos ethers pone el nombre en e.reason
  'error LimiteBots()', 'error NoAutorizado()', 'error NoPagado()', 'error Vacio()', 'error Cfg()', 'error Polvora()',
  'function costoBotUSD() view returns (uint256)',
  'function alDia(address) view returns (bool)',
  'function botsAbiertos(address) view returns (uint32)',
  'function pagadoHasta(address) view returns (uint40)',
  'function maxBots() view returns (uint256)',
  // --- gas del usuario ---
  'function gasSaldo(address) view returns (uint256)',
  'function gasMinOp() view returns (uint256)',
  'function depositarGas() payable',
  'function retirarGas(uint256)',
  // --- multi-dex (salud) ---
  'function numDexes() view returns (uint256)',
  'function dexes(uint256) view returns (address router,address quoter,string nombre,bool activo,uint32 fallos,uint40 ultimoUso)',
  'event Ejecutado(address indexed usuario, bytes32 indexed clave, uint256 indice, bool compra, uint256 entrada, uint256 salida)',
  'event RejillaCreada(address indexed u, address indexed base, address indexed quote, bytes32 clave, bool nueva, bool cobrada)'
]

const ERC20 = [
  'function approve(address,uint256) returns (bool)',
  'function allowance(address,address) view returns (uint256)',
  'function balanceOf(address) view returns (uint256)'
];

/* PancakeSwap V2 Factory + par, para leer el precio spot de las reservas. */
const FACTORY = '0xcA143Ce32Fe78f1f7019d7d551a6402fC5350c73';
const ROUTER_V2 = '0x10ED43C718714eb63d5aA57B78B54704E256024E'; // solo para precios/rutas de referencia; los swaps van por V3
const ROUTER_V2_ABI = ['function getAmountsOut(uint256 amountIn, address[] path) view returns (uint256[])'];
const QUOTER_V3 = '0xB048Bbc1Ee6b733FFfCFb9e9CeF7375518e25997';
const QUOTER_ABI = ['function quoteExactInputSingle((address tokenIn,address tokenOut,uint256 amountIn,uint24 fee,uint160 sqrtPriceLimitX96)) returns (uint256 amountOut,uint160 sqrtPriceX96After,uint32 initializedTicksCrossed,uint256 gasEstimate)'];
const FEE_TIERS = [500, 2500, 100, 10000];
// Prueba los pools V3 y devuelve el fee tier con mejor cotización (más profundo). 0 = no hay pool.
export async function mejorFeeTier(tokenIn, tokenOut, amountIn) {
  const q = new ethers.Contract(QUOTER_V3, QUOTER_ABI, lector());
  let best = 0, bestOut = 0n;
  for (const fee of FEE_TIERS) {
    try {
      const r = await q.quoteExactInputSingle.staticCall({ tokenIn, tokenOut, amountIn, fee, sqrtPriceLimitX96: 0 });
      if (r[0] > bestOut) { bestOut = r[0]; best = fee; }
    } catch (_) {}
  }
  return best;
}
const FAC_ABI = ['function getPair(address,address) view returns (address)'];
const PAIR_ABI = ['function getReserves() view returns (uint112,uint112,uint32)', 'function token0() view returns (address)'];

/* ================================================================== */
/* Proveedores y contratos                                             */
/* ================================================================== */

let _rpc = null;
function lector() {
  if (!_rpc) _rpc = new ethers.JsonRpcProvider(RPCS[0], 56, { staticNetwork: true });
  return _rpc;
}

/** Precio de gas actual de la red (wei). Para estimar el coste real por operación. */
export async function precioGasWei() {
  try { const fd = await lector().getFeeData(); return fd.gasPrice || 0n; } catch (_) { return 0n; }
}

/** Proveedor inyectado (MetaMask u otro). */
function inyectado() {
  // Usa el proveedor con el que el usuario conectó (WalletConnect o inyectado),
  // no window.ethereum directo (que puede ser otra wallet o estar vacío).
  try { const p = wallet.proveedorActivo && wallet.proveedorActivo(); if (p) return p; } catch (_) {}
  if (typeof window !== 'undefined' && window.ethereum) return window.ethereum;
  throw new Error('No hay wallet');
}

async function firmante() {
  const bp = new ethers.BrowserProvider(inyectado());
  return bp.getSigner();
}

function cLee()  { return new ethers.Contract(GRIDBOT, ABI, lector()); }
/* Lecturas resistentes: si un RPC falla o limita, rota al siguiente. */
let _rpcIdx = 0;
const _provCache = {};
function provRPC(i) { const u = RPCS[i % RPCS.length]; if (!_provCache[u]) _provCache[u] = new ethers.JsonRpcProvider(u, 56, { staticNetwork: true }); return _provCache[u]; }
async function leeGB(fnFirma, args) {
  let err;
  for (let k = 0; k < RPCS.length; k++) {
    try {
      const c = new ethers.Contract(GRIDBOT, ABI, provRPC(_rpcIdx));
      return await c[fnFirma](...args);
    } catch (e) { err = e; _rpcIdx = (_rpcIdx + 1) % RPCS.length; await new Promise((r) => setTimeout(r, 220)); }
  }
  throw err;
}

/* ═══════════════ V13: LECTURA DE BOTS DIRECTA DEL STORAGE ═══════════════
   El contrato V13 no expone resumen()/modoDe()/nivelesDe(); el dato del bot
   vive en el mapping privado `rejillas` (slot 14 del proxy). Se lee crudo con
   getStorage y se arma aqui. Es SOLO LECTURA: no toca fondos ni el contrato.
   El mapa de slots/offsets viene del storageLayout real del contrato. */
const _REJ_SLOT = 14n;
function _baseRej(clave) {
  return BigInt(ethers.keccak256(ethers.concat([clave, ethers.zeroPadValue(ethers.toBeHex(_REJ_SLOT), 32)])));
}
async function _slot(base, n) {
  const pos = ethers.toBeHex(base + BigInt(n), 32); let err;
  for (let i = 0; i < RPCS.length; i++) {
    try { return await provRPC(_rpcIdx).getStorage(GRIDBOT, pos); }
    catch (e) { err = e; _rpcIdx = (_rpcIdx + 1) % RPCS.length; await new Promise(r => setTimeout(r, 160)); }
  }
  throw err;
}
function _campo(word, off, size, signed) {
  let v = (BigInt(word) >> BigInt(off * 8)) & ((1n << BigInt(size * 8)) - 1n);
  if (signed && v >= (1n << BigInt(size * 8 - 1))) v -= (1n << BigInt(size * 8));
  return v;
}
const _REJ_CEROS = { activa:false, base:'0x0000000000000000000000000000000000000000', quote:'0x0000000000000000000000000000000000000000', niveles:0, totalOps:0, posicionBase:0n, costeQuote:0n, ordenQuote:0n, ordenBase:0n, comprasHechas:0, ventasHechas:0, ciclos:0, gananciaQuote:0n, gasSaldoWei:0n, creadaEn:0, ultimaOpEn:0, intervalo:0n, comprasMax:0 };

async function cEscribe() { return new ethers.Contract(GRIDBOT, ABI, await firmante()); }
/* Estima el gas con 35% de margen sobre el MISMO contrato que recibe (bot, WBNB, token).
   Si la estimacion falla por un hipo de red, se envia sin gasLimit y la wallet estima ella.
   Si la tx revierte de verdad, se lanza el motivo y no se envia (no se gasta gas en balde).
   Smart account (EIP-7702): la tx va por el Delegation Manager y gasta unos 100-150k mas.
   NO se dobla el gas: MetaMask comprueba el costo MAXIMO (valor + gasLimit x precio) y con
   el doble exigia el doble de BNB libre y deshabilitaba el boton aunque el costo real cupiera. */
async function gasMargen(contrato, metodo, args = [], overrides = {}) {
  let est = null;
  try { est = await contrato[metodo].estimateGas(...args, overrides); }
  catch (e) {
    const esRevert = !!(e && (e.code === 'CALL_EXCEPTION' || e.revert || e.reason ||
      /execution reverted/i.test(e.shortMessage || e.message || '')));
    if (esRevert) throw e;
    est = null;
  }
  if (est == null) return contrato[metodo](...args, overrides);
  let gasLimit = est * 135n / 100n;
  if (await _esSmartAccount(contrato.runner)) gasLimit = est * 135n / 100n + 150000n;
  return contrato[metodo](...args, { ...overrides, gasLimit });
}

/* Gas seguro para un approve de token. Un approve normal gasta ~46k, pero si la wallet
   es una smart account (EIP-7702) MetaMask enruta la transacción por el Delegation
   Manager, que necesita mucho más gas; con el límite fijo bajo de antes se quedaba sin
   gas y la revocación o aprobación fallaba. Estimamos con margen y, si la wallet tiene
   código desplegado (smart account), garantizamos un mínimo holgado. Las wallets
   normales (EOA sin código) no se ven afectadas. */
async function gasAprobar(t, spender, monto) {
  let gasLimit;
  try { const est = await t.approve.estimateGas(spender, monto); gasLimit = est * 160n / 100n; }
  catch (_) { gasLimit = 120000n; }
  if ((await _esSmartAccount(t.runner)) && gasLimit < 600000n) gasLimit = 600000n;
  return t.approve(spender, monto, { gasLimit });
}

/* ¿La wallet (EOA) tiene código desplegado? Señal de smart account (EIP-7702 / MetaMask
   Smart Account): MetaMask enruta la transacción por el Delegation Manager, que gasta
   bastante más que una tx normal, y por eso la estimación justa se quedaba sin gas. */
async function _esSmartAccount(runner) {
  try { const addr = await runner.getAddress(); const code = await lector().getCode(addr); return !!(code && code !== '0x'); }
  catch (_) { return false; }
}
/* Igual que _esSmartAccount pero para la wallet conectada ahora, con cache de 1 min
   por direccion: se consulta en la cotizacion del swap (en cada tecleo) y en el
   pre-vuelo de los bots, y no hace falta pedir getCode cada vez. */
let _saCache = { addr: '', val: false, t: 0 };
async function _esSmartActual() {
  try {
    const s = await firmante(); const addr = (await s.getAddress()).toLowerCase();
    if (_saCache.addr === addr && Date.now() - _saCache.t < 60000) return _saCache.val;
    const v = await _esSmartAccount(s); _saCache = { addr, val: v, t: Date.now() }; return v;
  } catch (_) { return false; }
}
export async function esSmartAccountActual() { return _esSmartActual(); }
/** Espera el recibo con nuestro RPC fiable; el de MetaMask a veces no lo devuelve. */
async function esperar(tx) {
  try { if (typeof window !== 'undefined' && window._onTxProcesando) window._onTxProcesando(); } catch (_) {}
  const hash = tx.hash;
  for (let intento = 0; intento < 6; intento++) {
    const rpc = RPCS[intento % RPCS.length];
    try {
      const prov = new ethers.JsonRpcProvider(rpc, 56, { staticNetwork: true });
      const rec = await prov.waitForTransaction(hash, 1, 20000);
      if (rec) { if (rec.status === 0) throw new Error('La transacción se envió pero no se completó en la red (revirtió). Revisa el saldo y el gas, e inténtalo de nuevo.'); return rec; }
    } catch (e) { if (e && /revirt/i.test(e.message || '')) throw e; }
    await new Promise((r) => setTimeout(r, 1500));   // pausa entre reintentos (nunca bucle apretado)
  }
  // último recurso: el proveedor de la propia wallet
  try { const rec = await tx.wait(); if (rec && rec.status === 0) throw new Error('La transacción no se completó en la red.'); return rec || null; }
  catch (e) { if (e && /revirt|no se completó/i.test(e.message || '')) throw e; return null; }
}

/* Espera por ESTADO: con smart accounts MetaMask puede reemplazar la transaccion por otra con
   hash distinto; esperar solo el hash dejaba la pantalla colgada aunque el bot ya existia. Se
   corre el recibo (esperar) contra un sondeo del contrato cada 3 s, hasta 3 minutos. */
async function esperarEstado(tx, comprobar) {
  const inicio = Date.now();
  const sondeo = (async () => {
    while (Date.now() - inicio < 180000) {
      await new Promise((r) => setTimeout(r, 3000));
      try { if (await comprobar()) return true; } catch (_) {}
    }
    return false;
  })();
  const recibo = esperar(tx).then(() => true).catch((e) => { if (e && /revirt|no se completó/i.test(e.message || '')) throw e; return false; });
  const primero = await Promise.race([recibo, sondeo]);
  if (primero && await comprobar().catch(() => false)) return true;
  if (await sondeo) return true;
  throw new Error('The transaction was not confirmed in time. Check your wallet activity before trying again.');
}

/* Pre-vuelo de BNB nativo: antes de firmar, comprobar que queda BNB para el costo del bot
   ($2.50 + 5% de colchon) y para el gas. `aGastarWei` es lo que la operacion va a sacar de
   BNB nativo ANTES del cobro (p. ej. el Cash Out envuelve BNB en WBNB). Lanza un error claro. */
const GAS_RESERVA_WEI = 2000000000000000n;   // 0.002 BNB
export async function preVueloBNB(cuenta, aGastarWei = 0n, incluirCosto = true) {
  if (!cuenta) return;
  let costo = 0n;
  if (incluirCosto) { try { costo = await leeGB('costoBotBNB', []); } catch (_) {} }
  const necesario = (incluirCosto ? costo + costo / 20n : 0n) + GAS_RESERVA_WEI + aGastarWei;
  const saldo = await saldoNativoBNB(cuenta);
  if (saldo < necesario) {
    const f = (w) => Number(ethers.formatEther(w)).toLocaleString('en-US', { maximumFractionDigits: 5 });
    const partes = [];
    if (aGastarWei > 0n) partes.push(f(aGastarWei) + ' BNB to convert');
    if (incluirCosto) partes.push(f(costo + costo / 20n) + ' BNB for the bot fee ($2.50)');
    partes.push(f(GAS_RESERVA_WEI) + ' BNB reserved for gas');
    throw new Error('Not enough BNB. You have ' + f(saldo) + ' BNB and this needs ' + f(necesario) + ' BNB: ' + partes.join(' + ') + '. Add BNB or reduce the amount.');
  }
}

/** Dirección de un token; si es BNB nativo (address null), usa WBNB. */
export function dirDe(moneda) {
  return moneda.address ?? WBNB;
}

export function claveBot(usuario, base, quote, botId) {
  if (!botId || botId === 0n || botId === 0) return claveDe(usuario, base, quote);
  return ethers.solidityPackedKeccak256(['address', 'address', 'address', 'uint256'], [usuario, base, quote, BigInt(botId)]);
}
export function claveDe(usuario, base, quote) {
  return ethers.solidityPackedKeccak256(['address', 'address', 'address'], [usuario, base, quote]);
}

/* ================================================================== */
/* Lecturas                                                            */
/* ================================================================== */

export async function resumen(usuario, base, quote) {
  const k = await leeGB('claveBot', [usuario, base, quote, 0]);
  return resumenK(k);
}
export async function nivelesDe(clave) {
  const base = _baseRej(clave);
  const len = Number(BigInt(await _slot(base, 14)));
  if (!len || len > 200) return [];
  const dataStart = BigInt(ethers.keccak256(ethers.toBeHex(base + _REJ_SLOT, 32)));
  const idx = []; for (let i = 0; i < len; i++) idx.push(i);
  return Promise.all(idx.map(async (i) => {
    const s0 = await _slot(dataStart, i * 2), s1 = await _slot(dataStart, i * 2 + 1);
    return { minOutCompra: _campo(s0,0,16), minOutVenta: _campo(s0,16,16), estado: Number(_campo(s1,0,1)) };
  }));
}
export async function pathsDe(clave)                { return leeGB('pathsDe', [clave]); }
export async function misRejillas(usuario)          { return leeGB('misRejillas', [usuario]); }
export async function gasSaldo(usuario)             { return cLee().gasSaldo(usuario); }
export async function gasMinOp()                    { try { return await cLee().gasMinOp(); } catch { return 0n; } }
export async function cotizar(amountIn, path) {
  const r = new ethers.Contract(ROUTER_V2, ROUTER_V2_ABI, lector());
  const o = await r.getAmountsOut(amountIn, path);
  return o[o.length - 1];
}

/** Historial real de operaciones del bot (evento Ejecutado). Devuelve
 *  [{compra, precio, bloque, i}] en orden. Ventana de bloques acotada para RPCs. */
/** Convierte números de bloque en fechas.
 *  Pide UN bloque de referencia y calcula el resto por diferencia. BSC produce
 *  un bloque cada ~0,75 s desde la actualización Maxwell, pero lo medimos en
 *  vivo con dos bloques reales para no depender de suposiciones. */
let _refBloque = null;
export async function tiempoDeBloque(bloques) {
  if (!Array.isArray(bloques) || bloques.length === 0) return {};
  try {
    if (!_refBloque) {
      const p = lector();
      const ahora = await p.getBlockNumber();
      const [b1, b2] = await Promise.all([p.getBlock(ahora), p.getBlock(Math.max(1, ahora - 20000))]);
      if (!b1 || !b2) return {};
      const seg = (Number(b1.timestamp) - Number(b2.timestamp)) / (b1.number - b2.number);
      _refBloque = { n: b1.number, t: Number(b1.timestamp), seg: seg > 0 ? seg : 0.75 };
    }
    const r = {};
    for (const b of bloques) {
      const d = Number(b) - _refBloque.n;
      r[b] = Math.round(_refBloque.t + d * _refBloque.seg);
    }
    return r;
  } catch (_) { return {}; }
}

export async function operacionesDe(usuario, base, quote, decB, decQ, desdeBloques = 45000) {
  const c = cLee();
  let k; try { k = await c.clave(usuario, base, quote); } catch { k = claveDe(usuario, base, quote); }
  let latest = 0; try { latest = await lector().getBlockNumber(); } catch {}
  const from = latest > desdeBloques ? latest - desdeBloques : 0;
  // Los servidores públicos de BSC no siempre admiten leer eventos. Probamos
  // varios y con rangos cada vez más cortos; si ninguno responde, devolvemos
  // vacío y la web lo dice claramente en vez de fingir que no hay operaciones.
  let logs = [];
  let conseguido = false;
  const rangos = [desdeBloques, 10000, 3000];
  for (let i = 0; i < RPCS.length && !conseguido; i++) {
    const cc = new ethers.Contract(GRIDBOT, ABI, provRPC(i));
    for (const r of rangos) {
      const desde = latest > r ? latest - r : 0;
      try {
        logs = await cc.queryFilter(cc.filters.Ejecutado(usuario, k), desde, latest || 'latest');
        conseguido = true;
        break;
      } catch (_) {}
    }
  }
  if (!conseguido) return { error: 'sin-historial', ops: [] };
  const ops = logs.map((l) => {
    const a = l.args, compra = a.compra;
    const inH = Number(ethers.formatUnits(a.entrada, compra ? decQ : decB));
    const outH = Number(ethers.formatUnits(a.salida, compra ? decB : decQ));
    const precio = compra ? (outH > 0 ? inH / outH : NaN) : (inH > 0 ? outH / inH : NaN);
    return { compra, precio, bloque: l.blockNumber, i: Number(a.indice) };
  }).filter((x) => isFinite(x.precio) && x.precio > 0);

  // Le ponemos fecha a cada una para poder pintarla en su vela exacta.
  try {
    const fechas = await tiempoDeBloque([...new Set(ops.map((o) => o.bloque))]);
    ops.forEach((o) => { o.tiempo = fechas[o.bloque] || 0; });
  } catch (_) {}
  return { error: null, ops };
}

export async function allowance(tokenAddr, duenio) {
  const t = new ethers.Contract(tokenAddr, ERC20, lector());
  return t.allowance(duenio, GRIDBOT);
}
export async function balanceToken(tokenAddr, duenio) {
  let err;
  for (let i = 0; i < RPCS.length; i++) {
    try { const t = new ethers.Contract(tokenAddr, ERC20, provRPC(_rpcIdx)); const r = await t.balanceOf(duenio); return r; }
    catch (e) { err = e; _rpcIdx = (_rpcIdx + 1) % RPCS.length; await new Promise(r => setTimeout(r, 160)); }
  }
  throw err;
}
/** ¿Esta dirección es el WBNB (o sea, la moneda es BNB)? */
export function esBNB(tokenAddr) { return (tokenAddr || '').toLowerCase() === WBNB.toLowerCase(); }
/** Saldo NATIVO de BNB (no WBNB). */
export async function saldoNativoBNB(duenio) {
  let err;
  for (let i = 0; i < RPCS.length; i++) {
    try { const r = await provRPC(_rpcIdx).getBalance(duenio); return r; }
    catch (e) { err = e; _rpcIdx = (_rpcIdx + 1) % RPCS.length; await new Promise(r => setTimeout(r, 160)); }
  }
  throw err;
}
/** Saldo "real" para mostrar: nativo si es BNB, ERC20 si no. */
export async function saldoParaMostrar(tokenAddr, duenio) {
  return esBNB(tokenAddr) ? saldoNativoBNB(duenio) : balanceToken(tokenAddr, duenio);
}
/** Para Cash Out: si es BNB, cuenta NATIVO + WBNB juntos (todo lo que puedes vender). */
export async function saldoCashDisponible(tokenAddr, duenio) {
  if (esBNB(tokenAddr)) {
    const [nat, wr] = await Promise.all([saldoNativoBNB(duenio), balanceToken(WBNB, duenio)]);
    return nat + wr;
  }
  return balanceToken(tokenAddr, duenio);
}
/** Envuelve BNB nativo -> WBNB (para que el bot pueda venderlo). */
export async function envolverBNB(montoWei) {
  const abi = ['function deposit() payable'];
  const c = new ethers.Contract(WBNB, abi, await firmante());
  const tx = await gasMargen(c, 'deposit', [], { value: montoWei });
  return esperar(tx);
}
/** Desenvuelve WBNB -> BNB nativo (al suspender, devuelve el BNB tal cual). */
export async function desenvolverBNB(montoWei) {
  const abi = ['function withdraw(uint256) external'];
  const c = new ethers.Contract(WBNB, abi, await firmante());
  const tx = await gasMargen(c, 'withdraw', [montoWei]);
  return esperar(tx);
}

/* ================================================================== */
/* Rutas de swap (directa o vía WBNB)                                  */
/* ================================================================== */

async function unaRuta(entra, sale, montoPrueba) {
  const directa = [entra, sale];
  try { if ((await cotizar(montoPrueba, directa)) > 0n) return directa; } catch (_) {}
  const w = WBNB.toLowerCase();
  if (entra.toLowerCase() === w || sale.toLowerCase() === w) return directa;
  return [entra, WBNB, sale];
}

/** Devuelve {compra: [quote..base], venta: [base..quote]} usando sondas de 1 unidad. */
export async function resolverRutas(base, quote, decBase, decQuote) {
  const compra = await unaRuta(quote, base, ethers.parseUnits('1', decQuote));
  const venta  = await unaRuta(base, quote, ethers.parseUnits('1', decBase));
  return { compra, venta };
}

/** Precio spot directo desde las reservas de un pool (sin impacto). */
async function precioDirecto(inTok, outTok, decIn, decOut) {
  const fac = new ethers.Contract(FACTORY, FAC_ABI, lector());
  const pair = await fac.getPair(inTok, outTok);
  if (!pair || pair === ethers.ZeroAddress) return null;
  const pc = new ethers.Contract(pair, PAIR_ABI, lector());
  const [r0, r1] = await pc.getReserves();
  const t0 = (await pc.token0()).toLowerCase();
  const [rIn, rOut] = t0 === inTok.toLowerCase() ? [r0, r1] : [r1, r0];
  if (rIn === 0n) return null;
  const inH = Number(ethers.formatUnits(rIn, decIn));
  const outH = Number(ethers.formatUnits(rOut, decOut));
  return inH > 0 ? outH / inH : null;
}

/** Precio spot del par (quote por 1 base): directo o vía WBNB. Sin impacto. */
export async function precioSpot(base, quote, decBase, decQuote) {
  const d = await precioDirecto(base, quote, decBase, decQuote);
  if (d && isFinite(d) && d > 0) return d;
  const bw = await precioDirecto(base, WBNB, decBase, 18);
  const wq = await precioDirecto(WBNB, quote, 18, decQuote);
  return (bw && wq) ? bw * wq : null;
}

/** Precio actual del par (spot por reservas; respaldo por cotización). */
export async function precioPar(base, quote, decBase, decQuote, rutas) {
  const r = rutas || await resolverRutas(base, quote, decBase, decQuote);
  let precio = null;
  try { precio = await precioSpot(base, quote, decBase, decQuote); } catch (_) {}
  if (!(precio > 0)) {
    try { const q = await cotizar(ethers.parseUnits('1', decBase), r.venta); precio = Number(ethers.formatUnits(q, decQuote)); } catch (_) {}
  }
  return { precio, rutas: r };
}

/* ================================================================== */
/* Matemática de la rejilla                                            */
/* ================================================================== */

/** Precio de cada nivel según el modo (aritmético o geométrico). */
function preciosNiveles(pMin, pMax, n, modo) {
  const out = [];
  if (n === 1) return [pMin];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    out.push(modo === 'geo' ? pMin * Math.pow(pMax / pMin, t) : pMin + (pMax - pMin) * t);
  }
  return out;
}

/** Escala un BigInt por un ratio decimal, con 9 cifras de precisión. */
function porRatio(valor, ratio) {
  const r = BigInt(Math.max(0, Math.round(ratio * 1e9)));
  return (valor * r) / 1_000_000_000n;
}

/** Convierte un número humano a unidades del token (recorta decimales). */
function aBI(numeroHumano, dec) {
  const s = Number(numeroHumano);
  if (!isFinite(s) || s <= 0) return 0n;
  return ethers.parseUnits(s.toFixed(Math.min(dec, 18)), dec);
}

/**
 * Construye el ConfigIn listo para crearRejilla.
 * Acepta `totalQuoteHumano` (inversión total; el bot la reparte) o bien
 * `ordenQuoteHumano`/`ordenBaseHumano` explícitos.
 * @param p.base,p.quote,p.decBase,p.decQuote,p.pMin,p.pMax,p.niveles,p.modo
 * @param p.slippageBps,p.cooldownSeg,p.tpPrecio,p.slPrecio,p.rutas
 */
const FEE_VUELTA = 0.0015;  // comisión aproximada por vuelta en V3 (0.05%x2 + colchón)
const GAS_OP_USD = 0.012;   // ~coste de gas por operación en BSC (para no crear cuadrículas que el gas se coma)
export async function construirConfig(p) {
  const rutas = p.rutas || await resolverRutas(p.base, p.quote, p.decBase, p.decQuote);
  const { precio: Pnow } = await precioPar(p.base, p.quote, p.decBase, p.decQuote, rutas);
  if (!(Pnow > 0)) throw new Error('No se pudo leer el precio del par');

  // Blindaje anti-contradicción: si el usuario fijó "ganancia por cuadrícula",
  // el número de cuadrículas se DERIVA del rango para que la separación sea ese %.
  // Así no puede pedir 10% por cuadrícula Y 500 cuadrículas a la vez.
  let nivObjetivo = p.niveles;
  const margenPct = p.margenPct || 0;
  if (margenPct > 0 && p.margenModo !== 'rango') {
    const sp = margenPct + FEE_VUELTA;
    nivObjetivo = Math.max(2, Math.min(100, Math.round(Math.log(Number(p.pMax) / Number(p.pMin)) / Math.log(1 + sp))));
    // Blindaje gas: cada cuadrícula debe rendir más que el gas de su vuelta.
    // maxGrids = capital * margen / (2 * gasPorOperación)
    const maxPorGas = Math.max(2, Math.floor(Number(p.totalQuoteHumano) * margenPct / (2 * GAS_OP_USD)));
    if (nivObjetivo > maxPorGas) nivObjetivo = maxPorGas;
  }
  // SIEMPRE geométrico: todas las cuadrículas separadas al MISMO % (paso constante).
  const precios = preciosNiveles(Number(p.pMin), Number(p.pMax), nivObjetivo, 'geo');
  const nLevels = precios.length;
  const pasoPct = Math.pow(Number(p.pMax) / Number(p.pMin), 1 / (nLevels - 1)) - 1;

  // Capital por cuadrícula: igual en todas. El REPARTO entre comprar-ahora (ventas de
  // arriba) y reservar (compras de abajo) es PROPORCIONAL a cuántas cuadrículas caen a
  // cada lado de la entrada (lo decide dónde está Pnow), no 50/50.
  let ordenQuoteHumano = p.ordenQuoteHumano;
  let ordenBaseHumano  = p.ordenBaseHumano;
  if (p.totalQuoteHumano) {
    ordenQuoteHumano = Number(p.totalQuoteHumano) / nLevels;
    ordenBaseHumano  = (ordenQuoteHumano / Pnow) * 0.985; // pequeño colchón: el inventario cubre todas las ventas
  }
  if (!(ordenQuoteHumano > 0 && ordenBaseHumano > 0)) throw new Error('Falta el tamaño de orden');

  // Detecta el mejor pool V3 de este par (cada moneda vive en un fee tier distinto).
  const feeTier = await mejorFeeTier(p.quote, p.base, aBI(ordenQuoteHumano, p.decQuote));
  if (!feeTier) throw new Error('Esta moneda no tiene pool en PancakeSwap V3. Prueba con otra.');

  const niveles = precios.map((Pi) => ({
    minOutCompra: aBI(ordenQuoteHumano / Pi, p.decBase),   // dispara COMPRA cuando el precio baja a Pi
    minOutVenta:  aBI(ordenBaseHumano * Pi, p.decQuote),   // dispara VENTA cuando el precio sube a Pi
    estado: Pi < Pnow ? 1 : 2   // ABAJO de la entrada = compra limit · ARRIBA = venta (el contrato compra su inventario al crear)
  }));

  const nSell = precios.filter((Pi) => Pi >= Pnow).length;
  const nBuy  = nLevels - nSell;

  const tpUnitOut = p.tpPrecio > 0 ? aBI(ordenBaseHumano * Number(p.tpPrecio), p.decQuote) : 0n;
  const slUnitOut = p.slPrecio > 0 ? aBI(ordenBaseHumano * Number(p.slPrecio), p.decQuote) : 0n;

  return {
    base: p.base, quote: p.quote,
    ordenQuote: aBI(ordenQuoteHumano, p.decQuote),
    ordenBase:  aBI(ordenBaseHumano, p.decBase),
    niveles,
    slippageBps: p.slippageBps || 0,
    cooldownSeg: p.cooldownSeg || 0,
    tpUnitOut, slUnitOut,
    feeTier,   // pool V3 detectado automáticamente para este par
    modo: 0, objetivoBps: 0, factorBps: 0, compraInicialQuote: 0n,
    margenBps: Math.round((p.margenPct || 0) * 10000),
    _Pnow: Pnow, _pasoPct: pasoPct, _nSell: nSell, _nBuy: nBuy,
    _ordenQuoteHumano: ordenQuoteHumano, _ordenBaseHumano: ordenBaseHumano, _precios: precios
  };
}

/** Config del BOT ACUMULADOR (V15): compra progresiva hacia abajo, promedia y vende TODO a
 *  promedio+objetivo. La escalera la arma AcumLib ON-CHAIN (paso uniforme desde el promedio),
 *  así que aquí solo mandamos capital total, fracción inicial, paso, factor progresivo y objetivo.
 *  Mapa ConfigIn -> AcumLib: compraInicialQuote=montoQuote total, factorBps=paso(escalón),
 *  margenBps=factor(progresivo), comprasMax=iniBps(fracción inicial), objetivoBps=take-profit. */
export async function construirConfigAcumulador(p) {
  const rutas = p.rutas || await resolverRutas(p.base, p.quote, p.decBase, p.decQuote);
  const { precio: Pnow } = await precioPar(p.base, p.quote, p.decBase, p.decQuote, rutas);
  if (!(Pnow > 0)) throw new Error('No se pudo leer el precio del par');

  const total = Number(p.totalQuoteHumano);
  const n = p.niveles;                 // número de escalones de recompra
  const iniPct = p.iniPct;             // fracción comprada a mercado al abrir (0..1)
  const factor = p.factorPct;          // progresivo: +X% de volumen por nivel al bajar
  if (!(total > 0 && n >= 1)) throw new Error('Revisa capital y número de compras');

  const pMin = Number(p.pMin);
  if (!(pMin > 0 && pMin < Pnow)) throw new Error('El mínimo debe ser menor que el precio actual');

  // El paso se deriva del límite inferior: el nivel más hondo (~pMin) cae a Pnow*(1 - n*paso).
  let pasoBps = Math.round(((1 - pMin / Pnow) / n) * 10000);
  pasoBps = Math.max(1, Math.min(pasoBps, Math.floor(9999 / n)));   // AcumLib exige paso>0 y paso*n<10000
  let iniBps = Math.round(iniPct * 10000);
  iniBps = Math.max(1, Math.min(iniBps, 9999));                     // AcumLib exige 0<iniBps<10000
  const factorBps = Math.max(0, Math.round(factor * 10000));
  const objBps = Math.round(p.objetivoPct * 10000);

  const feeTier = await mejorFeeTier(p.quote, p.base, aBI(total / n, p.decQuote));
  if (!feeTier) throw new Error('Esta moneda no tiene pool en PancakeSwap V3. Prueba con otra.');

  // Niveles "vacíos": AcumLib los arma on-chain; solo cuenta la CANTIDAD (n).
  const niveles = Array.from({ length: n }, () => ({ minOutCompra: 0n, minOutVenta: 0n, estado: 0 }));
  // Precios de disparo aprox. para mostrar en la UI (trigger_k = Pnow*(1-(k+1)*paso)).
  const paso = pasoBps / 10000;
  const precios = Array.from({ length: n }, (_, k) => Pnow * (1 - (k + 1) * paso));

  return {
    base: p.base, quote: p.quote,
    ordenQuote: 1n, ordenBase: 1n,                 // no usados por AcumLib (el contrato exige >0)
    niveles,
    slippageBps: p.slippageBps || 100, cooldownSeg: p.cooldownSeg || 0,
    tpUnitOut: 0n, slUnitOut: 0n,
    feeTier,
    modo: 1,
    objetivoBps: objBps,                           // take-profit %
    factorBps: pasoBps,                            // AcumLib: PASO (escalón)
    compraInicialQuote: aBI(total, p.decQuote),    // AcumLib: montoQuote TOTAL
    margenBps: factorBps,                          // AcumLib: FACTOR progresivo
    comprasMax: iniBps,                            // AcumLib: iniBps (fracción inicial)
    botId: 0, intervalo: 0,
    _Pnow: Pnow, _compraInicial: total * iniPct, _ordenQuote: total * (1 - iniPct) / n, _precios: precios,
    _promedioEstimado: Pnow * (1 - ((n + 1) / 2) * paso)   // aprox. si se llenan todos los niveles
  };
}

/* ================================================================== */
/* Escrituras (el usuario firma)                                       */
/* ================================================================== */

/** Aprueba al GridBot para gastar un token, por un MONTO LIMITADO (no ilimitado).
 *  `montoBI` es la cantidad en unidades del token (BigInt). Un permiso finito evita
 *  que la wallet muestre el aviso rojo de "permiso ilimitado". */
export async function aprobarToken(tokenAddr, montoBI) {
  const s = await firmante();
  const t = new ethers.Contract(tokenAddr, ERC20, s);
  /* [AUDITORÍA] Si por un fallo alguien llamara sin cantidad, esto pedía
     permiso ILIMITADO sobre el token. Hoy todas las llamadas pasan su
     cantidad, así que nunca ocurre, pero un permiso ilimitado es de las
     cosas que más dinero han costado en cripto: mejor que sea imposible
     por diseño y no por costumbre. */
  if (typeof montoBI !== 'bigint' || montoBI <= 0n) {
    throw new Error('Permiso sin cantidad: no se aprueban permisos ilimitados.');
  }
  const tx = await gasAprobar(t, GRIDBOT, montoBI);
  return esperar(tx);
}

/** Revoca el permiso: pone el allowance del token a 0 para el GridBot. */
export async function revocarToken(tokenAddr) {
  const s = await firmante();
  const t = new ethers.Contract(tokenAddr, ERC20, s);
  const tx = await gasAprobar(t, GRIDBOT, 0n);
  return esperar(tx);
}

export async function estaActivo(cuenta) {
  try { return await cLee().alDia(cuenta); } catch (_) { return true; }
}
/** Estado de la suscripcion de bots, leido del contrato en el momento (sin cache):
    { pagadoHasta (segundos unix), ahora (timestamp del ultimo bloque), alDia } o null. */
export async function estadoSuscripcion(cuenta) {
  if (!cuenta) return null;
  try {
    const [hasta, alDia, bloque, o1, o2] = await Promise.all([leeGB('pagadoHasta', [cuenta]), leeGB('alDia', [cuenta]).catch(() => null), lector().getBlock('latest').catch(() => null), leeGB('owner', []).catch(() => ''), leeGB('owner2', []).catch(() => '')]);
    const c = String(cuenta).toLowerCase();
    const esOwner = [o1, o2].some((a) => a && String(a).toLowerCase() === c);
    return { pagadoHasta: Number(hasta), alDia: alDia == null ? null : !!alDia, esOwner, ahora: Number(bloque && bloque.timestamp) || Math.floor(Date.now() / 1000) };
  } catch (_) { return null; }
}
export async function precioSub() {
  try { return await cLee().costoBotBNB(); } catch (_) { return 0n; }
}
export async function suscribir() {
  const bot = await cEscribe();
  const cuenta = await bot.runner.getAddress();
  const precio = await bot.costoBotBNB();
  await preVueloBNB(cuenta, 0n, true);
  const antes = await leeGB('pagadoHasta', [cuenta]).catch(() => -1n);
  const tx = await gasMargen(bot, 'pagarMes', [], { value: precio });
  if (antes < 0n) return esperar(tx);
  return esperarEstado(tx, async () => (await leeGB('pagadoHasta', [cuenta])) > antes);
}

/* ─────────────────────────────────────────────────────────────────
   COMPRA LÍMITE (basada en PRECIO, no en tiempo).
   Espejo de construirConfigCashOut, pero para comprar: un solo nivel
   de compra (estado 1) al precio objetivo. El keeper lo dispara SOLO
   cuando el precio llega a ese nivel (nada de comprar a mercado).
   ───────────────────────────────────────────────────────────────── */
export async function construirConfigCompraLimit(p) {
  const rutas = p.rutas || await resolverRutas(p.base, p.quote, p.decBase, p.decQuote);
  const { precio: Pnow } = await precioPar(p.base, p.quote, p.decBase, p.decQuote, rutas);
  if (!(Pnow > 0)) throw new Error('No se pudo leer el precio del par');

  const montoQuote = Number(p.montoQuote);          // cuánto gastar (quote)
  if (!(montoQuote > 0)) throw new Error('Indica cuánto quieres comprar');
  const targetPrice = Number(p.targetPrice);        // precio objetivo (humano)
  if (!(targetPrice > 0)) throw new Error('Indica el precio de compra');

  const feeTier = await mejorFeeTier(p.quote, p.base, aBI(montoQuote, p.decQuote));
  if (!feeTier) throw new Error('Esta moneda no tiene pool en PancakeSwap V3. Prueba con otra.');

  // Base que recibiría al gastar montoQuote al precio objetivo EXACTO.
  // El nivel solo se cumple cuando el precio baja a tu objetivo (ni antes ni a
  // mercado). La tolerancia del swap la da slippageBps, no el disparo.
  const baseObjetivo = montoQuote / targetPrice;
  const niveles = [{ minOutCompra: aBI(baseObjetivo, p.decBase), minOutVenta: 0n, estado: 1 }];

  let ordenQuote = aBI(montoQuote, p.decQuote); if (ordenQuote <= 0n) ordenQuote = 1n;

  return {
    base: p.base, quote: p.quote,
    ordenQuote, ordenBase: 0n,
    niveles,
    slippageBps: p.slippageBps || 50, cooldownSeg: 0,   // 0.5% de holgura para el swap
    tpUnitOut: 0n, slUnitOut: 0n,
    feeTier,
    modo: 0,                                          // grid: un solo nivel de compra por precio
    objetivoBps: 0, factorBps: 0,
    compraInicialQuote: 0n,
    margenBps: 0,
    _Pnow: Pnow, _montoQuote: montoQuote, _targetPrice: targetPrice
  };
}

/** Config del BOT CASH OUT (modo 2): vende una cantidad que YA tienes, al objetivo. */
export async function construirConfigDCA(p) {
  const rutas = p.rutas || await resolverRutas(p.base, p.quote, p.decBase, p.decQuote);
  const { precio: Pnow } = await precioPar(p.base, p.quote, p.decBase, p.decQuote, rutas);
  if (!(Pnow > 0)) throw new Error('No se pudo leer el precio del par');

  const montoQuote = Number(p.montoQuote);          // $ (quote) por compra
  if (!(montoQuote > 0)) throw new Error('Indica cuánto comprar en cada compra');
  const intervalo = Math.floor(Number(p.intervalo));// segundos entre compras
  if (!(intervalo > 0)) throw new Error('Indica cada cuánto comprar');
  const comprasMax = Math.floor(Number(p.comprasMax) || 0);   // 0 = infinito

  const feeTier = await mejorFeeTier(p.quote, p.base, aBI(montoQuote, p.decQuote));
  if (!feeTier) throw new Error('Esta moneda no tiene pool en PancakeSwap V3. Prueba con otra.');

  let ordenQuote = aBI(montoQuote, p.decQuote); if (ordenQuote <= 0n) ordenQuote = 1n;

  return {
    base: p.base, quote: p.quote,
    ordenQuote, ordenBase: 0n,
    // El modo 3 (DCA) compra por TIEMPO, no por niveles: no usa ninguno. Pero el contrato
    // exige niveles.length > 0. Metemos un nivel "fantasma" inerte (el keeper del DCA usa
    // comprarDCA, nunca ejecutar, así que este nivel jamás se toca).
    niveles: [{ minOutCompra: 0n, minOutVenta: 0n, estado: 0 }],
    slippageBps: p.slippageBps || 0, cooldownSeg: 0,
    tpUnitOut: 0n, slUnitOut: 0n,
    feeTier,
    modo: 3,
    // V15: take-profit OPCIONAL. objetivoBps=0 => desactivado (solo compra programada).
    // >0 => DcaLib vende todo a promedio+objetivo (con la salvaguarda del promedio).
    objetivoBps: Math.round((p.objetivoPct || 0) * 10000), factorBps: 0,
    compraInicialQuote: 0n,
    margenBps: 0,
    intervalo, comprasMax,
    _Pnow: Pnow, _montoQuote: montoQuote, _intervalo: intervalo, _comprasMax: comprasMax, _takeProfitPct: p.objetivoPct || 0
  };
}

export async function construirConfigCashOut(p) {
  /* V15 (CashOutLib): el contrato vende la MITAD al abrir, guarda la otra mitad como posicion,
     recompra en caidas con la reserva (n niveles separados paso%) y vende todo al llegar a
     coste + objetivo. Mapeo de campos (GridBotV15.crearRejilla -> CashOutLib.Abrir):
       compraInicialQuote -> montoBase (cantidad de la moneda que se compromete)
       objetivoBps        -> obj (objetivo de ganancia)
       factorBps          -> paso (separacion entre niveles)
       niveles.length     -> n (numero de niveles)
     Antes se mandaba un solo nivel con obj=0 y paso=0: el contrato revertia con Cfg(). */
  const rutas = p.rutas || await resolverRutas(p.base, p.quote, p.decBase, p.decQuote);
  const { precio: Pnow } = await precioPar(p.base, p.quote, p.decBase, p.decQuote, rutas);
  if (!(Pnow > 0)) throw new Error('Could not read the pair price');

  const cantidad = Number(p.cantidadBase);
  if (!(cantidad > 0)) throw new Error('Enter how much you want to commit');
  const objPct = Number(p.objetivoPct);
  if (!(objPct > 0)) throw new Error('Choose a target gain above 0%');
  const n = Math.max(1, Math.round(Number(p.niveles) || 5));
  const pasoPct = Number(p.pasoPct) || 2;
  const objetivoBps = Math.round(objPct * 100), pasoBps = Math.round(pasoPct * 100);
  if (!(pasoBps > 0) || pasoBps * n >= 10000) throw new Error('Levels times spacing must stay below 100%');
  if (objetivoBps > 65535) throw new Error('Target too high');

  const valorActual = cantidad * Pnow;
  const feeTier = await mejorFeeTier(p.base, p.quote, aBI(cantidad, p.decBase));
  if (!feeTier) throw new Error('This coin has no PancakeSwap V3 pool. Try another one.');

  const montoBase = aBI(cantidad, p.decBase);
  if (montoBase <= 1n) throw new Error('Amount too small');
  const niveles = Array.from({ length: n }, () => ({ minOutCompra: 0n, minOutVenta: 0n, estado: 0 }));   // el contrato arma la escalera
  let ordenQuote = aBI(valorActual, p.decQuote); if (ordenQuote <= 0n) ordenQuote = 1n;

  return {
    base: p.base, quote: p.quote,
    ordenQuote, ordenBase: montoBase,
    niveles,
    slippageBps: p.slippageBps || 0, cooldownSeg: 0,
    tpUnitOut: 0n, slUnitOut: 0n,
    feeTier,
    modo: 2,
    objetivoBps, factorBps: pasoBps,
    compraInicialQuote: montoBase,
    margenBps: 0,
    _Pnow: Pnow, _valorActual: valorActual, _objetivoPct: objPct, _niveles: n, _pasoPct: pasoPct
  };
}

/* RETIRO DE BOTS (diciembre 2026): ya no se crean bots nuevos desde ninguna interfaz (seccion Bots,
   app antigua, movil, "set position" de las herramientas). Cerrar, retirar gas e historial siguen. */
export const BOTS_RETIRADOS = true;
export async function crearRejilla(config) {
  if (BOTS_RETIRADOS) { const e = new Error('Los bots se han retirado de DecFreedom: ya no se pueden crear bots nuevos. Puedes cerrar los que tengas y retirar tu gas. / Bots have been retired from DecFreedom: new bots can no longer be created. You can close the ones you have and withdraw your gas.'); e.code = 'BOTS_RETIRADOS'; throw e; }
  const c = {
    base: config.base, quote: config.quote,
    ordenQuote: config.ordenQuote, ordenBase: config.ordenBase,
    niveles: config.niveles,
    slippageBps: config.slippageBps, cooldownSeg: config.cooldownSeg,
    tpUnitOut: config.tpUnitOut, slUnitOut: config.slUnitOut,
    feeTier: config.feeTier ?? 500,
    modo: config.modo ?? 0,
    objetivoBps: config.objetivoBps ?? 0,
    factorBps: config.factorBps ?? 0,
    compraInicialQuote: config.compraInicialQuote ?? 0n,
    margenBps: config.margenBps ?? 0,
    botId: config.botId ?? 0,
    intervalo: config.intervalo ?? 0,
    comprasMax: config.comprasMax ?? 0
  };
  const bot = await cEscribe();
  // V14: el cobro ($2.50) va DENTRO de crearRejilla => apertura ATÓMICA (una sola
  // firma). Mandamos el costo + 2% de colchón por si el oráculo se movió entre la
  // lectura y la firma; el contrato DEVUELVE lo que sobre en la misma transacción.
  // El costo ($2.50 en BNB) se lee por RPC resiliente: leeGB rota por TODOS los
  // nodos con reintentos. Si NO se puede leer, ABORTAMOS con mensaje claro.
  // ANTES: se leia con bot.costoBotBNB() (provider del wallet, con hipos) y si
  // fallaba, el catch dejaba value=0 => crearRejilla revertia (NoPagado) SIN
  // cobrar, de forma intermitente. Esa era la causa del "fallo al abrir".
  // Mandamos +5% de colchon; el contrato DEVUELVE lo que sobra en la MISMA tx.
  let costo = 0n;
  try { costo = await leeGB('costoBotBNB', []); } catch (_) {}
  if (costo <= 0n) { await new Promise((r) => setTimeout(r, 400)); try { costo = await leeGB('costoBotBNB', []); } catch (_) {} }
  if (costo <= 0n) throw new Error('No se pudo leer el costo del bot ahora mismo (red). Intenta de nuevo en unos segundos.');
  const value = costo + costo / 20n;
  const cuenta = await bot.runner.getAddress();
  await preVueloBNB(cuenta, 0n, true);
  const antes = await misRejillas(cuenta).then((l) => l.length).catch(() => -1);
  const tx = await gasMargen(bot, 'crearRejilla', [c], { value });
  if (antes < 0) return esperar(tx);
  return esperarEstado(tx, async () => (await misRejillas(cuenta)).length > antes);
}

export async function cerrarAhora(base, quote) {
  const bot = await cEscribe(); const tx = await gasMargen(bot, 'cerrarAhora', [base, quote]); return esperar(tx);
}
export async function resumenK(clave) {
  const base = _baseRej(clave);
  const w13 = await _slot(base, 13);
  if (_campo(w13, 2, 1) === 0n) return { ..._REJ_CEROS };           // bot cerrado: 1 sola lectura
  const [w0,w1,w4,w5,w6,w7,w9,w12,w14,w16,w17] = await Promise.all([0,1,4,5,6,7,9,12,14,16,17].map(n => _slot(base, n)));
  const cH = Number(_campo(w12,16,4)), vH = Number(_campo(w12,20,4));
  /* Si la lectura falla, gasW queda en null (dato desconocido), NO en 0: con 0 la tarjeta
     pintaba "Not enough gas" en rojo por un hipo de RPC aunque el gas estuviera cargado. */
  let gasW = null;
  try { const d = await leeGB('duenoDe', [clave]); gasW = await leeGB('gasSaldo', [d]); } catch (_) {}
  return {
    activa: true,
    base: ethers.getAddress(ethers.toBeHex(_campo(w0,0,20), 20)),
    quote: ethers.getAddress(ethers.toBeHex(_campo(w1,0,20), 20)),
    ordenQuote: _campo(w4,0,32), ordenBase: _campo(w5,0,32),
    posicionBase: _campo(w6,0,32), costeQuote: _campo(w7,0,32),
    gananciaQuote: _campo(w9,0,32,true),
    creadaEn: Number(_campo(w12,0,8)), ultimaOpEn: Number(_campo(w12,8,8)),
    comprasHechas: cH, ventasHechas: vH, ciclos: Number(_campo(w12,24,4)), totalOps: cH + vH,
    niveles: Number(_campo(w14,0,32)),
    intervalo: _campo(w16,0,32), comprasMax: Number(_campo(w17,0,4)),
    gasSaldoWei: gasW
  };
}

/* Historial COMPLETO del usuario, leído de la cadena (eventos Ejecutado).
   Devuelve las operaciones de TODOS sus bots y órdenes en una sola consulta,
   ya con par, precio, cantidad y fecha, ordenadas de la más reciente a la más
   antigua y limitadas (sin scroll infinito: el dato completo vive en la cadena).
   Cada op trae `clave` para que la web sepa si fue una orden manual o un bot. */
export async function historialDe(usuario, desdeBloques = 60000, maxOps = 60) {
  let latest = 0; try { latest = await lector().getBlockNumber(); } catch {}
  // 1) Todos los eventos Ejecutado del usuario (sin filtrar por clave).
  //    Algunos RPC públicos devuelven la consulta VACÍA aunque sí hay datos;
  //    por eso probamos varios y nos quedamos con el que SÍ traiga operaciones.
  let logs = [], ok = false;
  const rangos = [desdeBloques, 20000, 6000];
  for (let i = 0; i < RPCS.length; i++) {
    const cc = new ethers.Contract(GRIDBOT, ABI, provRPC(i));
    for (const r of rangos) {
      const desde = latest > r ? latest - r : 0;
      try {
        const res = await cc.queryFilter(cc.filters.Ejecutado(usuario), desde, latest || 'latest');
        ok = true;
        if (res && res.length) { logs = res; break; }   // datos: nos quedamos con estos
      } catch (_) {}
    }
    if (logs.length) break;                              // ya tenemos operaciones
  }
  if (!ok) return { error: 'sin-historial', ops: [] };
  if (!logs.length) return { error: null, ops: [] };

  // 2) Mapa clave -> {base, quote} leyendo el resumen de cada clave distinta.
  const claves = [...new Set(logs.map((l) => String(l.args.clave)))];
  const porClave = {};
  await Promise.all(claves.map(async (k) => {
    try { const R = await resumenK(k); if (R) porClave[k] = { base: R.base, quote: R.quote }; } catch (_) {}
  }));

  // 3) Decimales de cada token que aparece.
  const tokens = [...new Set(Object.values(porClave).flatMap((p) => [String(p.base).toLowerCase(), String(p.quote).toLowerCase()]))];
  const dec = {};
  await Promise.all(tokens.map(async (t) => { try { dec[t] = (await infoToken(t)).decimals; } catch (_) { dec[t] = 18; } }));

  // 4) Fechas de los bloques.
  let fechas = {};
  try { fechas = await tiempoDeBloque([...new Set(logs.map((l) => l.blockNumber))]); } catch (_) {}

  // 5) Construir las operaciones legibles.
  const ops = logs.map((l) => {
    const a = l.args, clave = String(a.clave), compra = a.compra;
    const par = porClave[clave]; if (!par) return null;
    const dB = dec[String(par.base).toLowerCase()] ?? 18, dQ = dec[String(par.quote).toLowerCase()] ?? 18;
    const inH = Number(ethers.formatUnits(a.entrada, compra ? dQ : dB));
    const outH = Number(ethers.formatUnits(a.salida, compra ? dB : dQ));
    const precio = compra ? (outH > 0 ? inH / outH : NaN) : (inH > 0 ? outH / inH : NaN);
    const cantidad = compra ? outH : inH;          // cantidad del activo base movida
    const recibido = compra ? outH : outH;         // lo que recibe (base en compra, quote en venta)
    return { clave, compra, precio, cantidad, quote: compra ? inH : outH, base: par.base, quoteAddr: par.quote, bloque: l.blockNumber, tiempo: fechas[l.blockNumber] || 0 };
  }).filter((x) => x && isFinite(x.precio) && x.precio > 0);

  ops.sort((x, y) => (y.tiempo || y.bloque) - (x.tiempo || x.bloque));
  return { error: null, ops: ops.slice(0, maxOps), total: ops.length };
}
async function _cerrarPorClave(clave) {
  const bot = await cEscribe();
  const tx = await gasMargen(bot, 'cerrarAhora(bytes32)', [clave]);
  /* misRejillas (clavesDe) NUNCA se vacia al cerrar: la clave queda registrada. Sondear que la
     clave "desaparezca" no se cumplia jamas y la pantalla se quedaba en "procesando" 3 minutos
     aunque el bot ya estaba cerrado. Lo que cambia al cerrar es r.activa (slot 13). */
  return esperarEstado(tx, async () => !(await _activaK(clave)));
}
/* Solo el flag activa del bot (1 lectura de storage). */
async function _activaK(clave) { return _campo(await _slot(_baseRej(clave), 13), 2, 1) !== 0n; }
export async function cerrarAhoraK(clave) { return _cerrarPorClave(clave); }
export async function cancelarRejillaK(clave) { return _cerrarPorClave(clave); }
export async function cancelarRejilla(base, quote) {
  const bot = await cEscribe();
  const cuenta = wallet.cuentaActual();
  const clave = await bot.claveBot(cuenta, base, quote, 0);
  return _cerrarPorClave(clave);
}
export async function activarRejilla(base, quote, activa) {
  return true; /* V11: activacion/pausa por pago mensual */
}
export async function setTPSL(base, quote, tpUnitOut, slUnitOut) {
  return true; /* V11: TP/SL se define al crear la rejilla */
}
export async function ajustarSlippage(base, quote, bps) {
  const bot = await cEscribe(); const tx = await bot.ajustarSlippage(base, quote, bps); return esperar(tx);
}
export async function ajustarCooldown(base, quote, seg) {
  const bot = await cEscribe(); const tx = await bot.ajustarCooldown(base, quote, seg); return esperar(tx);
}

/** Recarga el tanque de gas (BNB) del usuario. */
export async function depositarGas(bnbHumano) {
  const bot = await cEscribe();
  const tx = await gasMargen(bot, 'depositarGas', [], { value: ethers.parseEther(String(bnbHumano)) });
  return esperar(tx);
}
export async function retirarGas(bnbHumano) {
  const bot = await cEscribe();
  const tx = await gasMargen(bot, 'retirarGas', [ethers.parseEther(String(bnbHumano))]);
  return esperar(tx);
}

/* ================================================================== */
/* Utilidades de formato para la UI                                    */
/* ================================================================== */

export const fmt = ethers.formatUnits;
export const parse = ethers.parseUnits;
export const fmtBNB = ethers.formatEther;
export const checksum = ethers.getAddress;

/* ================================================================== */
/* SWAP: contrato independiente de intercambio (tarifa fija al owner) */
/* ================================================================== */
/* V11: el swap ahora lo hace el GridBot V11 (comisión porcentual 0.10%, multi-DEX
   con fallback automático, envuelve/desenvuelve BNB<->WBNB, reparte 20% al staking). */
export const SWAP = GRIDBOT;  // mismo contrato GridBot V11
const SWAP_ABI = [
  'function swap(address tokenIn,address tokenOut,uint24 feeTier,uint256 amountIn,uint256 minOut) payable returns (uint256)',
  'function feeBps() view returns (uint256)'
];
const NATIVO = '0x0000000000000000000000000000000000000000';

/** ¿Es BNB nativo para el swap? (null o address(0)). */
export function esNativoSwap(addr) { return !addr || addr.toLowerCase() === NATIVO; }

/** Tarifa fija del swap (en wei de BNB). */
export async function tarifaSwap() {
  return 0n;  // V11 no cobra tarifa fija; la comisión es porcentual (0.10%) dentro del swap.
}

/** Permiso del token hacia el contrato de SWAP (distinto al del bot). */
export async function allowanceSwap(tokenAddr, duenio) {
  const t = new ethers.Contract(tokenAddr, ERC20, lector());
  return t.allowance(duenio, SWAP);
}
/** Aprueba el token para el contrato de SWAP con un límite concreto (revocable).
 *  Se aprueba un monto finito (no ilimitado) para evitar el aviso de la wallet. */
export async function aprobarSwap(tokenAddr, montoBI) {
  const t = new ethers.Contract(tokenAddr, ERC20, await firmante());
  const monto = (montoBI && montoBI > 0n) ? montoBI : ethers.parseUnits('200', 18);
  const tx = await gasAprobar(t, SWAP, monto);
  return esperar(tx);
}
/** Revoca el permiso del token para el SWAP (allowance a 0). */
export async function revocarSwap(tokenAddr) {
  const t = new ethers.Contract(tokenAddr, ERC20, await firmante());
  const tx = await gasAprobar(t, SWAP, 0n);
  return esperar(tx);
}

/** Cotiza el swap por V3 (elige el mejor feeTier). null si no hay pool.
 *  inAddr/outAddr: null o address(0) = BNB nativo (se cotiza con WBNB). */
export async function cotizarSwap({ inAddr, outAddr, amountInBI, slippageBps = 50 }) {
  if (!(amountInBI > 0n)) return null;
  const qIn  = esNativoSwap(inAddr)  ? WBNB : inAddr;
  const qOut = esNativoSwap(outAddr) ? WBNB : outAddr;
  if (qIn.toLowerCase() === qOut.toLowerCase()) return null;
  const q = new ethers.Contract(QUOTER_V3, QUOTER_ABI, lector());
  let best = 0, bestOut = 0n;
  for (const fee of FEE_TIERS) {
    try {
      const r = await q.quoteExactInputSingle.staticCall({ tokenIn: qIn, tokenOut: qOut, amountIn: amountInBI, fee, sqrtPriceLimitX96: 0 });
      if (r[0] > bestOut) { bestOut = r[0]; best = fee; }
    } catch (_) {}
  }
  if (!best || bestOut === 0n) return null;
  // El GridBot V11 cobra ~0.10% de comisión sobre la entrada; la salida real baja otro tanto.
  // Se descuenta la comisión (10 bps) + el slippage elegido, para que el swap no revierta.
  const feeBps = 10n;
  const netFactor = 10000n - feeBps;
  const outNeto = bestOut * netFactor / 10000n;
  // Colchón de holgura: subido a 1.0% (antes 0.3%). En smart account EIP-7702 la confirmación
  // lleva varios segundos (revisar alerta, soy consciente, confirmar) y el precio del BNB se mueve
  // en ese rato; con el colchón viejo la salida rozaba el mínimo → cartel "probable que falle" y
  // fallos intermitentes. Con 1.0% la salida queda cómodamente por encima del mínimo.
  let colchon = 100n;
  try { if (await _esSmartActual()) colchon = 200n; } catch (_) {}   // smart account: la firma tarda y el precio se mueve
  const minOut = outNeto - (outNeto * (BigInt(slippageBps) + colchon) / 10000n);
  return { amountOut: outNeto, minOut, fee: best };
}

/** Ejecuta el swap. inAddr/outAddr: null o address(0) = BNB nativo.
 *  El contrato cobra la tarifa fija en BNB al owner y hace el intercambio. */
export async function ejecutarSwap({ inAddr, outAddr, amountInBI, minOut, fee }) {
  const c = new ethers.Contract(SWAP, SWAP_ABI, await firmante());
  const tokenIn  = esNativoSwap(inAddr)  ? NATIVO : inAddr;
  const tokenOut = esNativoSwap(outAddr) ? NATIVO : outAddr;
  const value = esNativoSwap(inAddr) ? amountInBI : 0n;
  // estimateGas revela el MOTIVO del revert antes de firmar. Si la tx fuera a revertir,
  // lanza ese motivo (y NO mandamos una tx condenada que gastaria gas en fallar). Asi el
  // usuario ve el error real en pantalla, no el generico "es probable que falle".
  const est = await c.swap.estimateGas(tokenIn, tokenOut, fee, amountInBI, minOut, { value });
  let gasLimit = est + (est * 35n / 100n);
  // Smart account (EIP-7702): MetaMask enruta por su Delegation Manager y gasta mas gas.
  if (await _esSmartAccount(c.runner)) gasLimit = est * 135n / 100n + 150000n;   // sin doble: solo la sobrecarga real del Delegation Manager
  const tx = await c.swap(tokenIn, tokenOut, fee, amountInBI, minOut, { value, gasLimit });
  return esperar(tx);
}

/* ================================================================== */
/* Importar cualquier token por dirección (estilo PancakeSwap)         */
/* ================================================================== */
const ERC20_META = [
  'function symbol() view returns (string)',
  'function name() view returns (string)',
  'function decimals() view returns (uint8)'
];
/** ¿Es una dirección EVM válida? (tolerante a mayúsculas/minúsculas) */
const RE_ADDR = /^0x[0-9a-fA-F]{40}$/;
export function esDireccion(s) { return RE_ADDR.test((s || '').trim()); }
/** Lee symbol/name/decimals de un token ERC20 en BSC. Lanza si no es válido. */
export async function infoToken(addr) {
  const a = ethers.getAddress(addr.trim().toLowerCase());
  const t = new ethers.Contract(a, ERC20_META, lector());
  const [sym, dec] = await Promise.all([t.symbol(), t.decimals()]);
  let nom = sym; try { nom = await t.name(); } catch (_) {}
  // Seguridad (XSS): symbol()/name() los controla el contrato del token pegado y
  // pueden traer HTML/JS. Se sanean en el origen para todos los consumidores.
  return { address: a, simbolo: String(sym).replace(/[<>&"']/g, '').slice(0, 32), nombre: String(nom).replace(/[<>&"']/g, '').slice(0, 48), decimals: Number(dec) };
}

/** Modo/tipo de un bot: 0=Grid, 1=Acumulador, 2=Cash Out, 3=DCA. */
export async function modoDe(clave) {
  const base = _baseRej(clave);
  const w15 = await _slot(base, 15);
  return [Number(_campo(w15, 3, 1)), Number(_campo(w15, 4, 2))];   // [modo, objetivoBps]
}
