/* assets/js/wallet-regreso.js — Vigila el REGRESO de la wallet tras una desconexion manual.
   Causa raiz del "me reconecte en MetaMask y la pagina no se entera": desconectar() revoca permisos,
   suelta los listeners y marca 'bolita.desconectado' para que reconectarSiProcede() no reconecte sola.
   Si el usuario vuelve a conectar el sitio desde la propia extension, ya no hay nadie escuchando
   accountsChanged y la marca bloquea la reconexion automatica: la pagina sigue como desconectada.
   Este modulo no toca wallet.js (mismo singleton, misma URL): cuando no hay cuenta pero la wallet ya
   tiene cuentas autorizadas para este sitio (eth_accounts, sin prompt), llama a conectar(), que limpia
   la marca y reengancha los eventos. La reconexion automatica de siempre no cambia. */
import * as wallet from './wallet.js?v=130';

let timer = null, onCuentas = null, prov = null;
const proveedor = () => window.ethereum || null;   // la extension inyectada; wallet.js elige entre varias al conectar

async function comprobar() {
  if (wallet.cuentaActual()) return;
  const p = proveedor(); if (!p || !p.request) return;
  try {
    const cs = await Promise.race([p.request({ method: 'eth_accounts' }), new Promise((_, no) => setTimeout(() => no(new Error('t')), 4000))]);
    if (cs && cs.length && !wallet.cuentaActual()) await wallet.conectar();
  } catch (_) {}
}

export function vigilarRegreso() {
  if (timer) return;
  timer = setInterval(comprobar, 3000);
  prov = proveedor();
  if (prov && prov.on) { onCuentas = (cs) => { if (cs && cs.length && !wallet.cuentaActual()) comprobar(); }; try { prov.on('accountsChanged', onCuentas); prov.on('connect', onCuentas); } catch (_) {} }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) comprobar(); });
}
export function dejarDeVigilar() {
  if (timer) clearInterval(timer); timer = null;
  if (prov && onCuentas) { try { prov.removeListener && prov.removeListener('accountsChanged', onCuentas); prov.removeListener && prov.removeListener('connect', onCuentas); } catch (_) {} }
  prov = null; onCuentas = null;
}
