/* modules/analysis/suscripcion.js — puente con el contrato AnalisisPagos (suscripción de TODA la sección Análisis).

   El front SOLO lee el contrato por RPC y manda la transacción que firma el usuario. Nada custodial, sin servidor.
   Contrato: contracts/analisis/AnalisisPagos.sol (proxy UUPS). Guía: contracts/analisis/DESPLIEGUE.md.

   ┌─────────────────────────────────────────────────────────────────────────────────────────────┐
   │ DIRECCIÓN DEL PROXY: pegar aquí cuando se despliegue. Mientras esté vacía, la sección queda   │
   │ en "acceso libre temporal" (como hoy) y la ventana de cobro muestra "Open now".               │
   └─────────────────────────────────────────────────────────────────────────────────────────────┘ */
export const ANALISIS_PAGOS = '0x0BB99AE7882a559E7B1558808ad64e8FC54C72C3';   // proxy desplegado 22 dic 2026 (impl 0xd68c8C47B67f124E6a606DdeAaa3E3624F0e6362)

export const PLAN_MES = 1, PLAN_ANIO = 2;
const ABI = [
  'function tieneAcceso(address) view returns (bool)',
  'function diasRestantes(address) view returns (uint256)',
  'function esColaborador(address) view returns (bool)',
  'function esOwner(address) view returns (bool)',
  'function priceWei(uint8) view returns (uint256)',
  'function precioUSD(uint8) view returns (uint256)',
  'function refBps() view returns (uint256)',
  'function referidoDe(address) view returns (address)',
  'function subscribe(uint8 plan, address referidor) payable'
];
const REF_KEY = 'an-ref';
const MAX = (1n << 256n) - 1n;

export const activo = () => /^0x[0-9a-fA-F]{40}$/.test(ANALISIS_PAGOS);

function prov(wallet, ethers) {
  const p = (wallet && wallet.proveedorActivo && wallet.proveedorActivo()) || window.ethereum;
  return new ethers.BrowserProvider(p);
}
const cuentaDe = (wallet) => { try { return (wallet && wallet.cuentaActual && wallet.cuentaActual()) || ''; } catch (_) { return ''; } };
const lim = (pr, ms = 8000) => Promise.race([pr, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
const lectura = (wallet, ethers) => new ethers.Contract(ANALISIS_PAGOS, ABI, prov(wallet, ethers));

/* Guarda el referidor del enlace (?ref=0x...) la primera vez que se entra. No se sobreescribe (el contrato tampoco lo permite). */
export function capturarReferido() {
  try {
    const r = new URL(location.href).searchParams.get('ref');
    if (r && /^0x[0-9a-fA-F]{40}$/.test(r) && !localStorage.getItem(REF_KEY)) localStorage.setItem(REF_KEY, r);
  } catch (_) {}
}
export function referidoGuardado() { try { return localStorage.getItem(REF_KEY) || ''; } catch (_) { return ''; } }

/** Estado de la wallet frente al contrato. tipo: 'libre' (sin contrato), 'sinwallet', 'owner', 'colab', 'activa', 'vencida'. */
export async function estadoAcceso(wallet, ethers) {
  if (!activo()) return { tipo: 'libre', acceso: true, dias: Infinity };
  const cuenta = cuentaDe(wallet);
  if (!cuenta) return { tipo: 'sinwallet', acceso: false, dias: 0 };
  for (let intento = 0; intento < 2; intento++) {   // un reintento: un fallo puntual del RPC no debe enseñar el cobro a quien ya pagó
    try {
      const c = lectura(wallet, ethers);
      const [acc, own, col, dias] = await lim(Promise.all([c.tieneAcceso(cuenta), c.esOwner(cuenta), c.esColaborador(cuenta), c.diasRestantes(cuenta)]));
      const d = (dias === MAX) ? Infinity : Number(dias);
      const tipo = own ? 'owner' : col ? 'colab' : acc ? 'activa' : 'vencida';
      return { tipo, acceso: !!acc, dias: d, cuenta };
    } catch (_) { await new Promise((r) => setTimeout(r, 600)); }
  }
  return { tipo: 'error', acceso: false, dias: 0, cuenta };
}

/** ¿Puede abrir una herramienta de pago sin ventana de cobro? */
export async function tieneAcceso(wallet, ethers) { return (await estadoAcceso(wallet, ethers)).acceso; }

/** Precios del contrato: { mesUSD, anioUSD, mesWei, anioWei } (USD en número, wei en BigInt). */
export async function precios(wallet, ethers) {
  const c = lectura(wallet, ethers);
  const [mU, aU, mW, aW] = await lim(Promise.all([c.precioUSD(PLAN_MES), c.precioUSD(PLAN_ANIO), c.priceWei(PLAN_MES), c.priceWei(PLAN_ANIO)]));
  return { mesUSD: Number(mU) / 1e18, anioUSD: Number(aU) / 1e18, mesWei: mW, anioWei: aW };
}

/** Paga el plan (1 mes, 2 año). Devuelve el hash. Lanza error con .mensaje legible si falla. */
export async function pagar(plan, wallet, ethers) {
  if (!activo()) throw Object.assign(new Error('sin contrato'), { mensaje: 'Payments are not enabled yet.' });
  const cuenta = cuentaDe(wallet);
  if (!cuenta) {
    try { if (wallet && wallet.conectar) await wallet.conectar(); } catch (_) {}
    if (!cuentaDe(wallet)) throw Object.assign(new Error('sin wallet'), { mensaje: 'Connect your wallet to pay.' });
  }
  const signer = await prov(wallet, ethers).getSigner();
  const c = new ethers.Contract(ANALISIS_PAGOS, ABI, signer);
  const wei = await lim(c.priceWei(plan));
  if (!(wei > 0n)) throw Object.assign(new Error('oraculo'), { mensaje: 'Price feed unavailable right now. Try again in a minute.' });
  let ref = referidoGuardado();
  if (ref && ref.toLowerCase() === cuentaDe(wallet).toLowerCase()) ref = '';   // auto-referido: el contrato lo ignora, ni lo mandamos
  const refAddr = ref || '0x0000000000000000000000000000000000000000';
  /* Blindaje del envío:
     · value = precio + 1 %: si el oráculo mueve el precio entre la lectura y el minado, no revierte por PagoInsuf.
       El contrato devuelve el sobrante (un 1 % nunca llega a otro periodo).
     · gasLimit calculado por nosotros con un 30 % de holgura: MetaMask en BSC a veces estima corto en llamadas con
       varios envíos internos (owner1, owner2, referidor, Contabilidad). */
  const value = wei + wei / 100n;
  const over = { value };
  try { const g = await lim(c.subscribe.estimateGas(plan, refAddr, { value })); over.gasLimit = g + g * 30n / 100n; } catch (_) {}
  try {
    const tx = await c.subscribe(plan, refAddr, over);
    const rc = await tx.wait();
    return rc && rc.hash ? rc.hash : tx.hash;
  } catch (e) {
    const s = String((e && (e.shortMessage || e.reason || (e.info && e.info.error && e.info.error.message) || e.message)) || '');
    try { console.warn('[analisis pago]', e); } catch (_) {}
    let mensaje = 'Payment failed' + (s ? ': ' + s.slice(0, 140) : '.');
    if (/user rejected|denied|rechaz/i.test(s)) mensaje = 'Payment cancelled.';
    else if (/insufficient funds/i.test(s)) mensaje = 'Not enough BNB in your wallet for this plan plus gas.';
    else if (/YaTieneAcceso/i.test(s)) mensaje = 'This wallet already has free access.';
    else if (/Pausado/i.test(s)) mensaje = 'Payments are paused for maintenance.';
    else if (/Oraculo/i.test(s)) mensaje = 'Price feed unavailable right now. Try again in a minute.';
    throw Object.assign(e instanceof Error ? e : new Error(s), { mensaje });
  }
}
