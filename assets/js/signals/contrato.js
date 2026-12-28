/* assets/js/signals/contrato.js — puente del front de Signals con el contrato Senales v2 (BSC).
   El front SOLO lee por RPC y manda la transacción que firma el usuario. Nada custodial, sin servidor.
   Contrato: contracts/senales/Senales.sol · guía: contracts/senales/DESPLIEGUE.md · proxy desplegado el 28 dic 2026. */
export const SENALES = '0x74a12c374f9bc02f79db053e4e47de54c42d1092';
export const USDT = '0x55d398326f99059fF775485246999027B3197955';
export const ZERO = '0x0000000000000000000000000000000000000000';
export const PLAN = { s: 0, m: 1, y: 2 };          // señal suelta, mensual, anual (los mismos códigos del front)

const ABI = [
  'function pagina(uint256 desde, uint256 n) view returns (tuple(address addr,uint256 pSenal,uint256 pMes,uint256 pAnio,uint256 subs,uint32 senales,bool activa,string alias_)[])',
  'function numAnalistas() view returns (uint256)',
  'function analistas(address) view returns (uint256 precioSenalUSD,uint256 precioMesUSD,uint256 precioAnioUSD,uint64 desde,uint64 licenciaExpira,uint32 nSenales,bool activo,bool bloqueado,string alias_)',
  'function esAnalista(address) view returns (bool)',
  'function licenciaValida(address) view returns (bool)',
  'function diasLicencia(address) view returns (uint256)',
  'function esOwner(address) view returns (bool)',
  'function minUSD(uint256) view returns (uint256)',
  'function licenciaUSD() view returns (uint256)',
  'function precioPlanToken(address analista, uint8 plan, address token) view returns (uint256)',
  'function precioLicenciaToken(address token) view returns (uint256)',
  'function tieneAcceso(address suscriptor, address analista) view returns (bool)',
  'function tieneAccesoSenal(address suscriptor, address analista, bytes32 idSenal) view returns (bool)',
  'function diasRestantes(address suscriptor, address analista) view returns (uint256)',
  'function referidoDe(address) view returns (address)',
  'function refContar(address) view returns (uint256)',
  'function ganadoRef(address,address) view returns (uint256)',
  'function registrarAnalista(uint256 pSenal, uint256 pMes, uint256 pAnio, string alias_, uint256 semestres, address token, address referidor) payable',
  'function renovarLicencia(uint256 semestres, address token, address referidor) payable',
  'function setPreciosAnalista(uint256 pSenal, uint256 pMes, uint256 pAnio)',
  'function setPerfil(string alias_)',
  'function suscribir(address analista, uint8 plan, uint256 periodos, address token, address referidor) payable',
  'function comprarSenal(address analista, bytes32 idSenal, address token, address referidor) payable',
  'function sellarSenal(bytes32 hash) returns (uint256)',
];
const ERC20 = ['function allowance(address,address) view returns (uint256)', 'function approve(address,uint256) returns (bool)', 'function balanceOf(address) view returns (uint256)'];
const REF_KEY = 'sg-ref';
const lim = (pr, ms = 9000) => Promise.race([pr, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
export const cuentaDe = (wallet) => { try { return (wallet && wallet.cuentaActual && wallet.cuentaActual()) || ''; } catch (_) { return ''; } };
function prov(wallet, ethers) { const p = (wallet && wallet.proveedorActivo && wallet.proveedorActivo()) || window.ethereum; return new ethers.BrowserProvider(p); }
const lectura = (wallet, ethers) => new ethers.Contract(SENALES, ABI, prov(wallet, ethers));
export const activo = () => /^0x[0-9a-fA-F]{40}$/.test(SENALES);
export const usd = (x) => Number(x) / 1e18;
export const aUSD18 = (n, ethers) => ethers.parseUnits(String(n), 18);

/* Referido: ?ref=0x… se guarda la primera vez y no se sobreescribe (el contrato tampoco lo permite). */
export function capturarReferido() {
  try { const r = new URL(location.href).searchParams.get('ref'); if (r && /^0x[0-9a-fA-F]{40}$/.test(r) && !localStorage.getItem(REF_KEY)) localStorage.setItem(REF_KEY, r); } catch (_) {}
}
export function referidoGuardado() { try { return localStorage.getItem(REF_KEY) || localStorage.getItem('an-ref') || localStorage.getItem('df_ref') || ''; } catch (_) { return ''; } }
export const enlaceReferido = (cuenta) => location.origin + location.pathname + '?ref=' + cuenta;

/* ───────── lecturas ───────── */
export async function analistasOnChain(wallet, ethers) {
  if (!activo()) return [];
  const c = lectura(wallet, ethers);
  const n = Number(await lim(c.numAnalistas()));
  if (!n) return [];
  const f = await lim(c.pagina(0, Math.min(n, 200)));
  return f.map((x) => ({ addr: x.addr, alias: x.alias_, px: { s: usd(x.pSenal), m: usd(x.pMes), y: usd(x.pAnio) }, subs: Number(x.subs), senales: Number(x.senales), activa: !!x.activa }));
}
export async function estadoAnalista(wallet, ethers, cuenta = cuentaDe(wallet)) {
  if (!activo() || !cuenta) return { es: false, valida: false, dias: 0, owner: false };
  const c = lectura(wallet, ethers);
  const [es, valida, dias, owner, a] = await lim(Promise.all([c.esAnalista(cuenta), c.licenciaValida(cuenta), c.diasLicencia(cuenta), c.esOwner(cuenta), c.analistas(cuenta)]));
  return { es: !!es, valida: !!valida, dias: Number(dias), owner: !!owner, px: { s: usd(a.precioSenalUSD), m: usd(a.precioMesUSD), y: usd(a.precioAnioUSD) }, alias: a.alias_, activo: !!a.activo, bloqueado: !!a.bloqueado };
}
export async function minimos(wallet, ethers) {
  const c = lectura(wallet, ethers);
  const [s, m, y, lic] = await lim(Promise.all([c.minUSD(0), c.minUSD(1), c.minUSD(2), c.licenciaUSD()]));
  return { s: usd(s), m: usd(m), y: usd(y), licencia: usd(lic) };
}
export async function accesoA(wallet, ethers, analista, cuenta = cuentaDe(wallet)) {
  if (!activo() || !cuenta || !analista) return { acceso: false, dias: 0 };
  const c = lectura(wallet, ethers);
  const [a, d] = await lim(Promise.all([c.tieneAcceso(cuenta, analista), c.diasRestantes(cuenta, analista)]));
  return { acceso: !!a, dias: Number(d) };
}
export async function accesoSenal(wallet, ethers, analista, idSenal, cuenta = cuentaDe(wallet)) {
  if (!activo() || !cuenta) return false;
  return !!(await lim(lectura(wallet, ethers).tieneAccesoSenal(cuenta, analista, idSenal)));
}
export async function statsReferido(wallet, ethers, cuenta = cuentaDe(wallet)) {
  if (!activo() || !cuenta) return { traidos: 0, bnb: 0, usdt: 0 };
  const c = lectura(wallet, ethers);
  const [n, b, u] = await lim(Promise.all([c.refContar(cuenta), c.ganadoRef(cuenta, ZERO), c.ganadoRef(cuenta, USDT)]));
  return { traidos: Number(n), bnb: Number(b) / 1e18, usdt: Number(u) / 1e18 };
}
/** Precio de un periodo del plan en el token elegido (bigint en unidades del token) y su valor en USD. */
export async function cotizar(wallet, ethers, analista, plan, token) {
  const c = lectura(wallet, ethers);
  const w = await lim(c.precioPlanToken(analista, PLAN[plan] ?? plan, token || ZERO));
  return w;
}

/* ───────── escrituras ───────── */
function legible(e, extra) {
  const s = String((e && (e.shortMessage || e.reason || (e.info && e.info.error && e.info.error.message) || e.message)) || '');
  let m = 'Transaction failed' + (s ? ': ' + s.slice(0, 140) : '.');
  if (/user rejected|denied|rechaz/i.test(s)) m = 'Cancelled in the wallet.';
  else if (/insufficient funds/i.test(s)) m = 'Not enough BNB in your wallet (amount plus gas).';
  else if (/Pausado/i.test(s)) m = 'Payments are paused for maintenance.';
  else if (/Oraculo|PlanNoDisponible/i.test(s)) m = 'This plan is not available right now (price feed or plan not offered).';
  else if (/LicenciaVencida/i.test(s)) m = 'This trader has no active licence: nothing is on sale in their room.';
  else if (/Inactivo/i.test(s)) m = 'This trader has paused sales.';
  else if (/YaRegistrado/i.test(s)) m = 'This wallet already has a room. Use Renew.';
  else if (/PrecioRango/i.test(s)) m = 'A price is below the platform minimum.';
  else if (/PagoInsuf/i.test(s)) m = 'Payment below the price. Try again.';
  else if (/Params/i.test(s)) m = 'Invalid data (alias, plan or token).';
  return Object.assign(e instanceof Error ? e : new Error(s), { mensaje: (extra ? extra + ' ' : '') + m });
}
async function firmante(wallet, ethers) {
  if (!activo()) throw Object.assign(new Error('sin contrato'), { mensaje: 'Payments are not enabled yet.' });
  if (!cuentaDe(wallet)) { try { await wallet.conectar(); } catch (_) {} }
  if (!cuentaDe(wallet)) throw Object.assign(new Error('sin wallet'), { mensaje: 'Connect your wallet first.' });
  if (wallet.cambiarARedCorrecta) { try { await wallet.cambiarARedCorrecta(); } catch (_) {} }
  const signer = await prov(wallet, ethers).getSigner();
  return { signer, c: new ethers.Contract(SENALES, ABI, signer), cuenta: cuentaDe(wallet) };
}
function refPara(cuenta) { let r = referidoGuardado(); if (r && r.toLowerCase() === cuenta.toLowerCase()) r = ''; return r || ZERO; }
/* USDT: approve exacto si hace falta (sin allowance infinito). */
async function prepararUSDT(ethers, signer, cuenta, monto) {
  const t = new ethers.Contract(USDT, ERC20, signer);
  const [bal, al] = await Promise.all([t.balanceOf(cuenta), t.allowance(cuenta, SENALES)]);
  if (bal < monto) throw Object.assign(new Error('usdt'), { mensaje: 'Not enough USDT in your wallet.' });
  if (al < monto) { const tx = await t.approve(SENALES, monto); await tx.wait(); }
}
/* value = precio + 1 % cuando se paga en BNB: si el oráculo se mueve entre la lectura y el minado no revierte; el contrato devuelve el pico. */
async function enviar(c, fn, args, token, cobro) {
  const over = {};
  if (!token || token === ZERO) over.value = cobro + cobro / 100n;
  try { const g = await lim(c[fn].estimateGas(...args, over)); over.gasLimit = g + g * 30n / 100n; } catch (_) {}
  const tx = await c[fn](...args, over); const rc = await tx.wait(); return rc && rc.hash ? rc.hash : tx.hash;
}

/** Suscripción mensual/anual (plan 'm' | 'y'), `periodos` veces, token ZERO (BNB) o USDT. Devuelve el hash. */
export async function pagarPlan(wallet, ethers, analista, plan, periodos = 1, token = ZERO) {
  const { signer, c, cuenta } = await firmante(wallet, ethers);
  try {
    const unit = await lim(c.precioPlanToken(analista, PLAN[plan], token)); if (!(unit > 0n)) throw new Error('PlanNoDisponible');
    const cobro = unit * BigInt(periodos);
    if (token !== ZERO) await prepararUSDT(ethers, signer, cuenta, cobro);
    return await enviar(c, 'suscribir', [analista, PLAN[plan], periodos, token, refPara(cuenta)], token, cobro);
  } catch (e) { throw legible(e); }
}
/** Señal suelta: acceso permanente a ESA señal (idSenal = bytes32). */
export async function pagarSenal(wallet, ethers, analista, idSenal, token = ZERO) {
  const { signer, c, cuenta } = await firmante(wallet, ethers);
  try {
    const cobro = await lim(c.precioPlanToken(analista, 0, token)); if (!(cobro > 0n)) throw new Error('PlanNoDisponible');
    if (token !== ZERO) await prepararUSDT(ethers, signer, cuenta, cobro);
    return await enviar(c, 'comprarSenal', [analista, idSenal, token, refPara(cuenta)], token, cobro);
  } catch (e) { throw legible(e); }
}
/** Licencia: alta (con alias y precios en USD) o renovación. `semestres` 1..4. */
export async function pagarLicencia(wallet, ethers, { alias, px, semestres = 1, token = ZERO }) {
  const { signer, c, cuenta } = await firmante(wallet, ethers);
  try {
    const unit = await lim(c.precioLicenciaToken(token)); if (!(unit > 0n)) throw new Error('Oraculo');
    const cobro = unit * BigInt(semestres);
    if (token !== ZERO) await prepararUSDT(ethers, signer, cuenta, cobro);
    const ya = await lim(c.esAnalista(cuenta));
    if (ya) return { hash: await enviar(c, 'renovarLicencia', [semestres, token, refPara(cuenta)], token, cobro), renovada: true };
    const a = [aUSD18(px.s || 0, ethers), aUSD18(px.m, ethers), aUSD18(px.y || 0, ethers), String(alias || '').slice(0, 48), semestres, token, refPara(cuenta)];
    return { hash: await enviar(c, 'registrarAnalista', a, token, cobro), renovada: false };
  } catch (e) { throw legible(e); }
}
export async function fijarPrecios(wallet, ethers, px) {
  const { c } = await firmante(wallet, ethers);
  try { const tx = await c.setPreciosAnalista(aUSD18(px.s || 0, ethers), aUSD18(px.m, ethers), aUSD18(px.y || 0, ethers)); await tx.wait(); return tx.hash; } catch (e) { throw legible(e); }
}
export async function sellar(wallet, ethers, hash32) {
  const { c } = await firmante(wallet, ethers);
  try { const tx = await c.sellarSenal(hash32); await tx.wait(); return tx.hash; } catch (e) { throw legible(e); }
}
/** Cadena de texto de un precio en el token: "0.0481 BNB" / "22 USDT". */
export function fmtMonto(w, token) { const v = Number(w) / 1e18; return token === USDT ? (Math.round(v * 100) / 100) + ' USDT' : (v < 0.01 ? v.toFixed(6) : v.toFixed(4)) + ' BNB'; }
