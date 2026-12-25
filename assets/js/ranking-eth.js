/* ranking-eth.js — Wallets publicas de personas reconocidas, leidas de ETHEREUM desde el navegador.
   - Solo lectura por JSON-RPC publico (sin clave, sin servidor, sin dependencias).
   - NO calcula PnL de terceros: muestra tenencias actuales y movimientos de los ultimos 30 dias,
     cada uno con enlace a la transaccion en Etherscan. Lo que no se pudo leer se dice.
   - Las direcciones vienen de etiquetas de Etherscan / ENS, con fuente en cada entrada.
   - Precios: Binance SPOT ticker/price (pasa por feed-shim al espejo de datos). */

const RPCS = ['https://ethereum-rpc.publicnode.com', 'https://eth.llamarpc.com', 'https://rpc.ankr.com/eth'];
const BLOQUES_DIA = 7150;              // ~12 s por bloque
const DIAS = 30;
const TRAMO = 20000;                   // bloques por eth_getLogs (dentro de limites de RPC publicos)
const TTL = 10 * 60 * 1000;            // cache 10 min
const TRANSFER = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef';

/* Personas con wallet publica. fuente: como se verifico la atribucion. */
export const PERSONAS = [
  { id: 'vitalik', nombre: 'Vitalik Buterin', rol: 'Ethereum co-founder', ens: 'vitalik.eth', wallet: '0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045', fuente: 'ENS vitalik.eth' },
  { id: 'sun', nombre: 'Justin Sun', rol: 'TRON founder', wallet: '0x3DdfA8eC3052539b6C9549F12cEA2C295cfF5296', fuente: 'Etherscan label "Justin Sun"' },
  { id: 'hayes', nombre: 'Arthur Hayes', rol: 'BitMEX co-founder · Maelstrom', wallet: '0x6cd66DbdFe289ab83d7311B668ADA83A12447e21', fuente: 'Etherscan label "Arthur Hayes 4"' },
  { id: 'machi', nombre: 'Machi Big Brother', rol: 'Jeffrey Huang · trader', ens: 'machibigbrother.eth', wallet: '0x020cA66C30beC2c4Fe3861a94E4DB4A498A35872', fuente: 'ENS machibigbrother.eth' }
];

/* Activos que seguimos (mainnet). simbolo de precio en Binance SPOT; null = stable (1 USD). */
export const TOKENS = {
  ETH:    { addr: null, dec: 18, par: 'ETHUSDT' },
  WETH:   { addr: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2', dec: 18, par: 'ETHUSDT' },
  stETH:  { addr: '0xae7ab96520DE3A18E5e111B5EaAb095312D7fE84', dec: 18, par: 'ETHUSDT' },
  wstETH: { addr: '0x7f39C581F595B53c5cb19bD0b3f8dA6c935E2Ca0', dec: 18, par: 'ETHUSDT', factor: 'wsteth' },
  WBTC:   { addr: '0x2260FAC5E5542a773Aa44fBCfF9F43A8e2fda0B5', dec: 8,  par: 'BTCUSDT' },
  cbBTC:  { addr: '0xcbB7C0000aB88B473b1f5aFd9ef808440eed33Bf', dec: 8,  par: 'BTCUSDT' },
  USDC:   { addr: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', dec: 6,  par: null },
  USDT:   { addr: '0xdAC17F958D2ee523a2206206994597C13D831ec7', dec: 6,  par: null },
  DAI:    { addr: '0x6B175474E89094C44Da98b954EedeAC495271d0F', dec: 18, par: null },
  LINK:   { addr: '0x514910771AF9Ca656af840dff83E8264EcF986CA', dec: 18, par: 'LINKUSDT' },
  UNI:    { addr: '0x1f9840a85d5aF5bf1D1762F925BDADdC4201F984', dec: 18, par: 'UNIUSDT' },
  AAVE:   { addr: '0x7Fc66500c84A76Ad7e9c93437bFc5Ac33E2DDaE9', dec: 18, par: 'AAVEUSDT' },
  ENA:    { addr: '0x57e114B691Db790C35207b2e685D4A43181e6061', dec: 18, par: 'ENAUSDT' }
};
const POR_ADDR = Object.fromEntries(Object.entries(TOKENS).filter(([, t]) => t.addr).map(([s, t]) => [t.addr.toLowerCase(), s]));

let rpcIdx = 0, idc = 1;
async function rpc(method, params) {
  let ultimo;
  for (let i = 0; i < RPCS.length; i++) {
    const url = RPCS[(rpcIdx + i) % RPCS.length];
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 12000);
      const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: idc++, method, params }), signal: ctl.signal });
      clearTimeout(t);
      const j = await r.json();
      if (j.error) throw new Error(j.error.message || 'rpc error');
      rpcIdx = (rpcIdx + i) % RPCS.length;
      return j.result;
    } catch (e) { ultimo = e; }
  }
  throw ultimo || new Error('rpc');
}
const hex = (n) => '0x' + n.toString(16);
const pad = (a) => '0x' + a.toLowerCase().replace('0x', '').padStart(64, '0');
const deHex = (h, dec) => Number(BigInt(h || '0x0')) / 10 ** dec;   // suficiente para mostrar
const desdeTopic = (t) => '0x' + t.slice(26);

async function precios() {
  const pares = [...new Set(Object.values(TOKENS).map((t) => t.par).filter(Boolean))];
  const out = {};
  try {
    const r = await fetch('https://api.binance.com/api/v3/ticker/price?symbols=' + encodeURIComponent(JSON.stringify(pares)));
    const j = await r.json();
    for (const x of j) out[x.symbol] = Number(x.price);
  } catch (_) {}
  return out;
}

/* Tenencias actuales de una wallet (solo los activos seguidos). */
async function tenencias(wallet, px, factores) {
  const out = [];
  const ethWei = await rpc('eth_getBalance', [wallet, 'latest']);
  const eth = deHex(ethWei, 18);
  if (eth > 0.0005) out.push({ sym: 'ETH', qty: eth, usd: eth * (px.ETHUSDT || 0) });
  const data = '0x70a08231' + pad(wallet).slice(2);   // balanceOf(address)
  const calls = Object.entries(TOKENS).filter(([, t]) => t.addr).map(async ([sym, t]) => {
    try {
      const r = await rpc('eth_call', [{ to: t.addr, data }, 'latest']);
      let qty = deHex(r, t.dec);
      if (t.factor === 'wsteth' && factores.wsteth) qty = qty * factores.wsteth;  // valor en ETH
      if (qty <= 0) return;
      const p = t.par ? (px[t.par] || 0) : 1;
      if (qty * p < 1) return;                              // polvo fuera
      out.push({ sym, qty, usd: qty * p });
    } catch (_) {}
  });
  await Promise.all(calls);
  out.sort((a, b) => b.usd - a.usd);
  return out;
}

/* Movimientos de los ultimos 30 dias en los activos seguidos (ERC-20 Transfer in/out). */
async function movimientos(wallet, desdeBloque, hastaBloque, px) {
  const addrs = Object.values(TOKENS).filter((t) => t.addr).map((t) => t.addr);
  const me = pad(wallet);
  const logs = [];
  for (let a = desdeBloque; a <= hastaBloque; a += TRAMO) {
    const b = Math.min(a + TRAMO - 1, hastaBloque);
    const [out, inn] = await Promise.all([
      rpc('eth_getLogs', [{ fromBlock: hex(a), toBlock: hex(b), address: addrs, topics: [TRANSFER, me] }]).catch(() => []),
      rpc('eth_getLogs', [{ fromBlock: hex(a), toBlock: hex(b), address: addrs, topics: [TRANSFER, null, me] }]).catch(() => [])
    ]);
    logs.push(...out, ...inn);
  }
  const vistos = new Set(); const movs = [];
  for (const l of logs) {
    const k = l.transactionHash + ':' + l.logIndex; if (vistos.has(k)) continue; vistos.add(k);
    const sym = POR_ADDR[(l.address || '').toLowerCase()]; if (!sym) continue;
    const t = TOKENS[sym]; const qty = deHex(l.data, t.dec); if (qty <= 0) continue;
    const from = desdeTopic(l.topics[1]), to = desdeTopic(l.topics[2]);
    const salida = from.toLowerCase() === wallet.toLowerCase();
    const p = t.par ? (px[t.par] || 0) : 1;
    movs.push({ sym, qty, usd: qty * p, salida, bloque: parseInt(l.blockNumber, 16), tx: l.transactionHash, otro: salida ? to : from });
  }
  movs.sort((a, b) => b.bloque - a.bloque);
  // Fechas: pedimos la marca de tiempo de hasta 40 bloques distintos (los mas recientes).
  const bloques = [...new Set(movs.map((m) => m.bloque))].slice(0, 40);
  const ts = {};
  await Promise.all(bloques.map(async (bn) => { try { const b = await rpc('eth_getBlockByNumber', [hex(bn), false]); ts[bn] = parseInt(b.timestamp, 16) * 1000; } catch (_) {} }));
  for (const m of movs) m.t = ts[m.bloque] || null;
  return movs.slice(0, 60);
}

const cache = {};
function leerCache(k) { try { const c = cache[k] || JSON.parse(sessionStorage.getItem('rk-eth:' + k) || 'null'); if (c && Date.now() - c.t < TTL) return c.v; } catch (_) {} return null; }
function guardarCache(k, v) { cache[k] = { t: Date.now(), v }; try { sessionStorage.setItem('rk-eth:' + k, JSON.stringify(cache[k])); } catch (_) {} }

/* Resumen ligero de todas las personas (para la lista): tenencias valoradas. */
export async function resumenPersonas() {
  const c = leerCache('resumen'); if (c) return c;
  const px = await precios();
  let factores = {};
  try { const r = await rpc('eth_call', [{ to: TOKENS.wstETH.addr, data: '0x035faf82' }, 'latest']); factores.wsteth = deHex(r, 18); } catch (_) {} // stEthPerToken()
  const out = await Promise.all(PERSONAS.map(async (p) => {
    try { const h = await tenencias(p.wallet, px, factores); return { ...p, holdings: h, usd: h.reduce((s, x) => s + x.usd, 0), ok: true }; }
    catch (_) { return { ...p, holdings: [], usd: 0, ok: false }; }
  }));
  out.sort((a, b) => b.usd - a.usd);
  const v = { px, personas: out, t: Date.now() };
  if (out.some((p) => p.ok)) guardarCache('resumen', v);
  return v;
}

/* Detalle de una persona: movimientos 30 dias (se pide solo al abrir su ficha). */
export async function detallePersona(id) {
  const c = leerCache('det:' + id); if (c) return c;
  const p = PERSONAS.find((x) => x.id === id); if (!p) return null;
  const res = await resumenPersonas();
  const hoy = parseInt(await rpc('eth_blockNumber', []), 16);
  const desde = hoy - BLOQUES_DIA * DIAS;
  let movs = [], ok = true;
  try { movs = await movimientos(p.wallet, desde, hoy, res.px); } catch (_) { ok = false; }
  const v = { movs, ok, t: Date.now() };
  if (ok) guardarCache('det:' + id, v);
  return v;
}

export const etherscanTx = (h) => 'https://etherscan.io/tx/' + h;
export const etherscanAddr = (a) => 'https://etherscan.io/address/' + a;
