/* launchpad/launchpad.js. Interfaz del Launchpad (fase 1: solo front).
   Portada, asistente de una pregunta por pantalla (como el P2P), panel del creador,
   generador del widget. Las firmas al contrato se enchufan en la
   fase de contrato: mientras LAUNCHPAD sea 0x0, el boton final avisa "pending". */

import * as wallet from './wallet.js';
import * as ethers from './ethers.min.js';
import { LAUNCHPAD, LIQUIDEZ, REGLAS, PRESETS_SUPPLY, LOGO_MAX_PX } from './config.js';
import * as gb from './motor.js';
import { descargarTokenomics } from './tokenomics.js';
import { guardarMoneda, leerMoneda, leerMonedas, leerLogosListados, leerHistorial, guardarHistorial, leerEliminados, guardarEliminado } from './firebase-tokens.js?v=2';
import { filaRedes, redesControl, abrirEditorMoneda } from './perfil-moneda.js';
import { montarSwap } from './swap-inline.js';
/* lightweight-charts: libreria de velas de la propia TradingView (Apache-2.0), vendorizada en el
   modulo (sellado). Es la que usan los exploradores serios para dibujar graficas reales. */
import * as LW from './lightweight-charts.mjs';
import * as ft from './feature-tokens.js';   // seccion premium (Feature Tokens), modulo aparte del mismo launchpad

const $ = (id) => document.getElementById(id);
const APP = 'colmena-app';
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const num = (n, d = 2) => isFinite(n) ? Number(n).toLocaleString('en-US', { maximumFractionDigits: d }) : '...';
/* Cantidad de tokens de un trade: decimales adaptativos. Antes se formateaba con 0 decimales, asi una
   compra pequena (p.ej. 0.2224) salia como "0". Grande -> 2 dec; 1..999 -> 4; <1 -> 6 (sin ceros de mas). */
const numA = (n) => { n = Number(n) || 0; const a = Math.abs(n); if (!a) return '0'; return num(n, a >= 1000 ? 2 : a >= 1 ? 4 : 6); };
/* Numero compacto para cantidades grandes (supply, quemado): 100M, 2.5B, sin desbordar la casilla. */
const numC = (n) => { n = Number(n) || 0; if (n >= 1e9) return (n / 1e9).toFixed(n >= 1e10 ? 0 : 2).replace(/\.?0+$/, '') + 'B'; if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 2).replace(/\.?0+$/, '') + 'M'; if (n >= 1e4) return (n / 1e3).toFixed(0) + 'K'; return num(n, 0); };
/* Dinero compacto para las casillas (Market Cap, liquidez, volumen): 175K, 1.2M, 3.4B, 2T, en vez
   del numero larguisimo con puntos que se desbordaba. Por debajo de 10K se muestra entero (cabe). */
const dineroC = (v) => {
  v = Number(v) || 0; const a = Math.abs(v);
  if (a >= 1e12) return (v / 1e12).toFixed(2).replace(/\.?0+$/, '') + 'T';
  if (a >= 1e9) return (v / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B';
  if (a >= 999500) return (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M';
  if (a >= 1e4) return (v / 1e3).toFixed(0) + 'K';
  return num(v, 2);
};
const corto = (a) => a ? a.slice(0, 6) + '…' + a.slice(-4) : '';
const CERO = '0x0000000000000000000000000000000000000000';
/* Precios muy pequenos legibles: 0.0<sub>7</sub>4779 en vez de 4.779e-8. */
function fmtP(p, sig = 4) {
  if (!(p > 0) || !isFinite(p)) return '...';
  if (p >= 0.001) return Number(p.toPrecision(sig)).toString();
  const e = Math.floor(Math.log10(p)); const ceros = -e - 1;
  const dig = Math.round(p / Math.pow(10, e - sig + 1)).toString().slice(0, sig);
  return `0.0<sub>${ceros}</sub>${dig}`;
}
const hayContrato = () => LAUNCHPAD && LAUNCHPAD !== CERO;

/* ───────── Modal generico ───────── */
function modal(titulo, cuerpo, { ok = 'Got it', cancel = null } = {}) {
  return new Promise((resolve) => {
    const m = $('colmena-modal'); if (!m) return resolve(true);
    $('cm-title').textContent = titulo; $('cm-body').innerHTML = cuerpo;
    const bo = $('cm-ok'), bc = $('cm-cancel');
    bo.textContent = ok; bc.style.display = cancel ? '' : 'none'; if (cancel) bc.textContent = cancel;
    bo.onclick = () => { m.classList.remove('show'); resolve(true); };
    bc.onclick = () => { m.classList.remove('show'); resolve(false); };
    m.classList.add('show');
  });
}
function modalBusy(titulo, cuerpo) {
  const m = $('colmena-modal'); if (!m) return;
  $('cm-title').textContent = titulo; $('cm-body').innerHTML = cuerpo;
  const b = m.querySelector('.m-btns'); if (b) b.style.display = 'none';
  m.classList.add('show');
}
function modalCerrar() { const m = $('colmena-modal'); if (!m) return; m.classList.remove('show'); const b = m.querySelector('.m-btns'); if (b) b.style.display = ''; }
window._onTxProcesando = function () { const el = document.getElementById('cm-body'); if (el && document.getElementById('colmena-modal').classList.contains('show')) { const s = el.querySelector('.lp-proc'); if (!s) el.insertAdjacentHTML('beforeend', '<div class="lp-proc" style="margin-top:8px;font-family:var(--mono);font-size:11px;color:var(--ink-3)">Processing on the network…</div>'); } };
const esRechazo = (e) => e && (e.code === 'ACTION_REJECTED' || /reject|denied|user\s*rejected/i.test(e.message || ''));
const errTxt = (e) => (e && (e.shortMessage || e.reason || e.message)) ? String(e.shortMessage || e.reason || e.message).slice(0, 180) : 'Something went wrong. Try again.';
/* Descarga la ficha tecnica + tokenomics de ESTA moneda (PDF por moneda, generado en el navegador). */
async function bajarTokenomics(t, btn) {
  const lab = btn && btn.querySelector('b'); const nodo = lab || btn; const t0 = nodo ? nodo.textContent : '';
  if (nodo) nodo.textContent = 'Preparing PDF…'; if (btn) btn.disabled = true;
  try { await descargarTokenomics({ nombre: t.nombre, simbolo: t.simbolo, contrato: t.address, supply: t.supply ? num(t.supply, 0) + ' ' + t.simbolo : '' }); }
  catch (_) { await modal('Could not build the document', 'The PDF tool could not load. Check your connection and try again.'); }
  if (nodo) nodo.textContent = t0; if (btn) btn.disabled = false;
}
/* Pequeno modal con un campo numerico. Devuelve el numero o null. */
function pedirCantidad({ titulo, cuerpo, max, sufijo = '', ok = 'Confirm' }) {
  return new Promise((resolve) => {
    const prev = $('lp-wiz'); if (prev) prev.remove();
    const d = document.createElement('div'); d.id = 'lp-wiz'; d.className = 'lp-wiz-bg';
    d.innerHTML = `<div class="lp-wiz" style="max-width:420px">
      <button class="lp-wiz-x" id="pc-x" type="button">✕</button>
      <div class="lp-wiz-t">${titulo}</div>${cuerpo ? `<div class="lp-wiz-s">${cuerpo}</div>` : ''}
      <div class="lp-wiz-b"><input type="text" inputmode="decimal" id="pc-in" placeholder="0" autocomplete="off">
      <div class="lp-hint" id="pc-h">${max != null ? 'You have ' + num(max, 6) + ' ' + sufijo : ''}${max != null ? ' · <button type="button" id="pc-max" style="background:none;border:0;color:var(--gold);cursor:pointer;font-family:var(--mono);font-size:11px">Max</button>' : ''}</div></div>
      <div class="lp-wiz-acts"><button class="lp-b gris" id="pc-no" type="button">Cancel</button><button class="lp-b" id="pc-ok" type="button">${ok}</button></div>
      <div class="lp-wiz-msg" id="pc-msg"></div></div>`;
    document.body.appendChild(d);
    const cerrar = (v) => { d.remove(); resolve(v); };
    $('pc-x').onclick = () => cerrar(null); $('pc-no').onclick = () => cerrar(null);
    d.onclick = (e) => { if (e.target === d) cerrar(null); };
    if ($('pc-max')) $('pc-max').onclick = () => { $('pc-in').value = String(max); };
    $('pc-in').focus();
    $('pc-ok').onclick = () => { const v = Number(($('pc-in').value || '').replace(/[^0-9.]/g, '')) || 0; if (!(v > 0)) { $('pc-msg').textContent = 'Enter an amount.'; return; } if (max != null && v > max + 1e-9) { $('pc-msg').textContent = 'More than you have.'; return; } cerrar(v); };
  });
}

/* ───────── Tokens del usuario (fase 1: lo que este navegador creo; fase 2: el contrato) ───────── */
function misTokens() {
  try { return JSON.parse(localStorage.getItem('lp-tokens') || '[]'); } catch (_) { return []; }
}

/* Borrado GLOBAL (eliminados): a diferencia de ocultos (por wallet, solo la vista del creador), una
   moneda eliminada por su creador desaparece para TODO EL MUNDO. Se verifica con la firma del creador
   contra el creador on-chain de cada moneda, asi nadie puede ocultar la de otro ni "des-ocultar". */
let _elim = null;
async function cargarEliminados(forzar) {
  if (_elim && !forzar) return _elim;
  try { const m = await leerEliminados(); _elim = m || {}; } catch (_) { _elim = _elim || {}; }
  return _elim;
}
/* true si ESTE token fue eliminado globalmente por su creador (firma valida que recupera al creador). */
function estaEliminado(addr, creador) {
  const e = _elim && _elim[String(addr).toLowerCase()];
  if (!e || !creador) return false;
  return gb.verificarEliminado(addr, e.firma, creador);
}

/* Tres confirmaciones y una FIRMA de la wallet creadora. El borrado es GLOBAL y permanente: la moneda
   desaparece de la plataforma para todos. Sin la firma no se oculta nada, y solo el creador puede. */
async function ocultarToken(t) {
  const p1 = await modal('Remove this coin from the platform?', `<b>${esc(t.nombre)}</b> will disappear from DecFreedom for everyone (New Tokens and search). It stays live on the chain and in the swap: holders keep it and its public page keeps working.`, { ok: 'Yes, remove it', cancel: 'Cancel' });
  if (!p1) return false;
  const p2 = await modal('This is permanent', 'Removing it is final and cannot be undone. The coin is not deleted from the blockchain, only from this platform. You will sign a message with your wallet to prove you are the creator.', { ok: 'I understand, continue', cancel: 'Cancel' });
  if (!p2) return false;
  const p3 = await modal('Confirm once more', 'Press confirm and then sign the message in your wallet to remove it for everyone.', { ok: 'Remove it', cancel: 'Cancel' });
  if (!p3) return false;
  if (t.demo) return true;
  try {
    const fr = await gb.firmarEliminacion(t.address);                      // firma del creador (off-chain, sin gas)
    const ok = await guardarEliminado(t.address, fr.firma, fr.firmante);   // global, write-once en Firestore
    // Feedback instantaneo: se mete en el cache de eliminados para que salga ya de todas las vistas.
    _elim = _elim || {}; _elim[String(t.address).toLowerCase()] = { firma: fr.firma, firmante: fr.firmante, ts: Date.now() };
    if (!ok) {
      // Pudo fallar por red o porque YA estaba eliminada (write-once no sobrescribe). Si al releer ya
      // consta eliminada de forma VALIDA, es exito; si no, avisamos (quedo fuera de tu vista; reintenta).
      await cargarEliminados(true);
      if (!estaEliminado(t.address, t.creador)) await modal('Removed from your list', 'It is gone from your list here, but the platform-wide removal could not be saved right now. Try again later to remove it for everyone.');
    }
    return true;
  } catch (e) {
    if (esRechazo(e)) { await modal('Cancelled', 'You cancelled the signature. Nothing was removed.'); }
    else await modal('Could not remove it', errTxt(e));
    return false;
  }
}
function guardarTokens(l) { try { localStorage.setItem('lp-tokens', JSON.stringify(l)); } catch (_) {} }
/* Metadatos locales por moneda (logo, supply inicial): el dato de cadena manda,
   esto solo guarda lo que la cadena no tiene barato (el logo). */
function metaLocal(addr) { try { return (JSON.parse(localStorage.getItem('lp-tokens') || '[]')).find((x) => x.address.toLowerCase() === String(addr).toLowerCase()) || null; } catch (_) { return null; } }
function guardarMeta(meta) { let l = []; try { l = JSON.parse(localStorage.getItem('lp-tokens') || '[]'); } catch (_) {} const i = l.findIndex((x) => x.address.toLowerCase() === meta.address.toLowerCase()); if (i >= 0) l[i] = { ...l[i], ...meta }; else l.push(meta); try { localStorage.setItem('lp-tokens', JSON.stringify(l)); } catch (_) {} }

/* datosToken (motor) -> la forma que usa pintarPanel. */
function deChain(datos, meta) {
  if (!datos) return null;
  const pool = datos.pool ? {
    moneda: datos.moneda, quote: datos.pool.quote,
    liquidez: Number(gb.fmtEther(datos.pool.rQuote)), tokens: Number(gb.fmtEther(datos.pool.rTok)),
    rTokWei: datos.pool.rTok, rQuoteWei: datos.pool.rQuote,
    creadoEn: datos.pool.abiertoEn * 1000,
    desbloqueoTs: datos.pool.desbloqueo ? datos.pool.desbloqueo * 1000 : null
  } : null;
  const liberado = (datos.vestReclamado || 0) + (datos.reclamable || 0);
  return {
    address: datos.address, nombre: datos.nombre || (meta && meta.nombre) || '', simbolo: datos.simbolo || (meta && meta.simbolo) || '',
    logo: (meta && meta.logo) || '', supply: datos.supply,
    suelo: datos.sueloBps > 0, sueloBps: datos.sueloBps, reservaSuelo: datos.reservaSuelo, antibot: !!datos.antibot,
    fundadorPct: datos.fundadorPct, vestFinTs: (datos.vestInicio + datos.vestDur) * 1000,
    vestPct: datos.vestTotal > 0 ? Math.min(100, liberado / datos.vestTotal * 100) : 0,
    reclamable: datos.reclamable, vestTotalCoins: datos.vestTotal,
    creador: datos.creador, creadoEn: datos.creadoEn * 1000, holders: null, quemado: 0,
    pool, demo: false, fromChain: true
  };
}
/* Carga una moneda de la cadena y pinta su panel (pagina publica ?token y clics internos). */
let _panelAddr = null;
let _swapActual = null;   // instancia del swap inline del panel, para destruirla al repintar
/* Une la CACHE de Firestore con lo reconstruido de la CADENA. La cadena MANDA en su ventana de
   escaneo: de la cache solo se conservan las operaciones MAS VIEJAS que lo que alcanzo el escaneo (asi
   se preserva el historial anterior a ~9 dias sin que nadie pueda inyectar trades falsos dentro de la
   ventana). Dedup implicito por recencia, tope 150. Sin cadena (RPC caido), se deja la cache (mejor
   que vacio); el siguiente escaneo bueno la corrige. */
function unirTrades(cache, cadena) {
  cache = Array.isArray(cache) ? cache : []; cadena = Array.isArray(cadena) ? cadena : [];
  if (!cadena.length) return cache.slice(0, 150);
  let minCad = Infinity; for (const o of cadena) { const b = o.bloque || 0; if (b && b < minCad) minCad = b; }
  const viejas = cache.filter((o) => (o.bloque || 0) > 0 && (o.bloque || 0) < minCad);
  return [...cadena, ...viejas].sort((x, y) => (y.tiempo || y.bloque || 0) - (x.tiempo || x.bloque || 0)).slice(0, 150);
}
async function cargarToken(addr) {
  _panelAddr = addr;
  pintarCargando();
  try {
    const [datos, perfil, bnbUsd, hist] = await Promise.all([
      gb.datosToken(addr), leerMoneda(addr).catch(() => null), gb.precioBNBUSDT().catch(() => 0), leerHistorial(addr).catch(() => null)
    ]);
    const t = deChain(datos, metaLocal(addr));
    if (!t) { await modal('Coin not found', 'This coin is not on the launchpad, or the network did not answer. Try again.'); pintarPortada(); return; }
    // El logo persiste en Firestore (por direccion), no en el navegador: la cadena manda el resto.
    if (perfil) { if (perfil.logo) t.logo = perfil.logo; t.redes = perfil; }
    t.bnbUsd = bnbUsd;   // tasa BNB->USDT para mostrar el panel en USDT
    // Historial desde la CACHE de Firestore: carga al instante y SOBREVIVE a borrar cache (antes se
    // reconstruia de cero cada vez y se veia vacio mientras escaneaba). La cadena lo completa abajo.
    const cache = (hist && Array.isArray(hist.trades)) ? hist.trades : [];
    if (cache.length) {
      t.txs = cache;
      if (hist.apertura && hist.apertura.precio > 0) t.apertura = hist.apertura;
      t.histListo = true;
      console.info('[HIST] cache Firestore:', addr, cache.length, 'trades (se muestran al instante)');
    } else {
      t.txs = [];
      console.info('[HIST] sin cache en Firestore para', addr, '-> se reconstruye de la cadena');
    }
    pintarPanel(t);
    // Reconstruccion on-chain en segundo plano: une con la cache, repinta, y REESCRIBE la cache.
    gb.operaciones(addr).then((ops) => {
      if (_panelAddr !== addr) return;
      t.histListo = true;
      const cadena = (ops && ops.length) ? ops.slice() : [];
      if (ops && ops.apertura && ops.apertura.precio > 0) t.apertura = ops.apertura;
      const unido = unirTrades(cache, cadena);
      t.txs = unido;
      console.info('[HIST] cadena:', addr, cadena.length, 'trades; total tras unir con cache:', unido.length);
      pintarPanel(t);
      if (unido.length) { try { guardarHistorial(addr, { trades: unido, apertura: t.apertura || null, bloque: unido.reduce((m, o) => Math.max(m, o.bloque || 0), 0) }); } catch (_) {} }
    }).catch((e) => { if (_panelAddr === addr) { t.histListo = true; pintarPanel(t); } console.warn('[HIST] operaciones fallo:', (e && (e.shortMessage || e.message)) || e); });
  } catch (_) { await modal('Network busy', 'Could not read this coin right now. Try again in a moment.'); pintarPortada(); }
}
/* Recarga el panel desde la cadena SIN recargar la pagina ni mostrar el spinner: re-lee reservas
   (precio, liquidez, market cap), el 24h, el volumen, las velas y los trades. Se llama tras cada
   compra/venta del swap para que todo se actualice al momento, no al refrescar a mano. */
async function recargarPanel(addr) {
  if (_panelAddr !== addr) return;
  try {
    const [datos, bnbUsd] = await Promise.all([gb.datosToken(addr), gb.precioBNBUSDT().catch(() => 0)]);
    if (_panelAddr !== addr || !datos) return;
    const t = deChain(datos, metaLocal(addr)); if (!t) return;
    const perfil = await leerMoneda(addr).catch(() => null);
    if (perfil) { if (perfil.logo) t.logo = perfil.logo; t.redes = perfil; }
    t.bnbUsd = bnbUsd;
    const [ops, hist] = await Promise.all([gb.operaciones(addr).catch(() => null), leerHistorial(addr).catch(() => null)]);
    if (_panelAddr !== addr) return;
    if (ops && ops.apertura && ops.apertura.precio > 0) t.apertura = ops.apertura;
    const unido = unirTrades((hist && hist.trades) || [], (ops && ops.length) ? ops.slice() : []);
    t.txs = unido;
    t.histListo = true;   // recarga tras un trade: ya tenemos el historial, nada de estado de carga
    pintarPanel(t);
    // Guarda la cache con el trade nuevo incluido, para que no se pierda al recargar.
    if (unido.length) { try { guardarHistorial(addr, { trades: unido, apertura: t.apertura || null, bloque: unido.reduce((m, o) => Math.max(m, o.bloque || 0), 0) }); } catch (_) {} }
  } catch (_) {}
}
function pintarCargando() { const h = $(APP); if (h) h.innerHTML = `<div style="min-height:60vh;display:flex;align-items:center;justify-content:center"><span style="width:24px;height:24px;border-radius:50%;border:2px solid rgba(232,184,75,.25);border-top-color:#E8B84B;display:inline-block;animation:spin .7s linear infinite"></span></div><style>@keyframes spin{to{transform:rotate(360deg)}}</style>`; }

/* Muestra de ejemplo para ver el panel sin contrato: launchpad.html?demo=1 */
function tokenDemo() {
  return {
    address: '0xD3c0F0000000000000000000000000000000FEED', nombre: 'Demo Coin', simbolo: 'DEMO', supply: 100000000, logo: '',
    suelo: true, sueloBps: 300, fundadorPct: 10, vestingMeses: 12, antibot: true,
    pool: { moneda: 'BNB', liquidez: 2.5, tokens: 50000000, candadoMeses: 12, creadoEn: Date.now() - 86400000 * 40 },
    bnbUsd: 600, creadoEn: Date.now() - 86400000 * 40, demo: true, creador: ''
  };
}

/* Operaciones de muestra (fase 2: eventos Swap del par, leidos de la cadena). */
function txsDemo(t) {
  if (!t.pool || !t.demo) return [];
  let s = 11; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const base = t.pool.liquidez / t.pool.tokens; const out = [];
  for (let i = 0; i < 48; i++) {
    const compra = rnd() > 0.45; const cant = Math.round(1000 + rnd() * 60000); const precio = base * (0.8 + rnd() * 0.5);
    out.push({ compra, cantidad: cant, valor: cant * precio, precio, tiempo: Date.now() - i * (600000 + rnd() * 1800000), wallet: '0x' + Math.floor(rnd() * 0xffffff).toString(16).padStart(6, '0') + '…' + Math.floor(rnd() * 0xffff).toString(16).padStart(4, '0') });
  }
  return out;
}
const ICO_COPY = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>';
const ICO_CODE = '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 6l-6 6 6 6M16 6l6 6-6 6"/></svg>';
/* Logo real de BNB Smart Chain (marca oficial, oro), para el chip de red en vez del rombo. */
const ICO_BNB = '<svg viewBox="0 0 126.61 126.61" width="14" height="14" aria-hidden="true"><g fill="#F3BA2F"><path d="M38.73 53.2 63.3 28.63l24.6 24.6 14.3-14.31L63.3 0 24.42 38.89z"/><path d="M0 63.3l14.3-14.3 14.31 14.3-14.31 14.3z"/><path d="M38.73 73.41 63.3 97.98l24.59-24.58 14.31 14.29-38.9 38.91L24.42 87.7z"/><path d="M98 63.3l14.3-14.3 14.31 14.3-14.31 14.31z"/><path d="M77.83 63.3 63.3 48.77 52.56 59.51l-1.24 1.23-2.54 2.55 14.52 14.53z"/></g></svg>';
const ICO_DL = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M7 11l5 5 5-5M4 20h16"/></svg>';
function hace(ms) { const s = Math.max(0, Math.floor((Date.now() - ms) / 1000)); if (s < 60) return s + 's ago'; if (s < 3600) return Math.floor(s / 60) + 'm ago'; if (s < 86400) return Math.floor(s / 3600) + 'h ago'; return Math.floor(s / 86400) + 'd ago'; }

/* ───────── Arranque ───────── */
export function arrancar() {
  const q = new URLSearchParams(location.search);
  if (q.get('demo') === '1') { pintarPanel(tokenDemo()); return; }
  const ver = q.get('token');
  if (ver && /^0x[0-9a-fA-F]{40}$/.test(ver) && hayContrato()) { cargarToken(ver); return; }
  pintarPortada();
}

/* ───────── Portada ───────── */
const ICO = {
  suelo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20h18"/><path d="M5 20V9l7-5 7 5v11"/><path d="M9 20v-6h6v6"/></svg>',
  candado: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
  goteo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/></svg>',
  escudo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/></svg>'
};
/* ───────── Lobby del launchpad (espejo del diseño aprobado) ─────────
   Reutiliza el fondo (.sw-fondo) y la cinta superior que ya existen. Los botones Create, Learn more,
   My coins y View All son imagenes webp que el creador subio a ./img/; si alguna falta, cae a un
   boton de texto con el mismo estilo. Featured son 5 ejemplos fijos mientras nadie paga por figurar. */
const LPL_LUPA = '<svg class="lpl-q-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
const LPL_STAR = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.9 6.3 6.9.7-5.1 4.6 1.4 6.8L12 17.8 5.9 20.4l1.4-6.8L2.2 9.6l6.9-.7z"/></svg>';
const LPL_CLOCK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2" stroke-linecap="round"/></svg>';
const LPL_FLAME = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2s5.5 4 5.5 9a5.5 5.5 0 0 1-11 0c0-1.4.5-2.6 1.2-3.3.1 1.2 1 2 1.9 2 .7 0 1.2-.5 1.2-1.2C6.9 6.8 9 5 12 2z"/></svg>';
const LPL_EXT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5h10v10M19 5L8 16"/></svg>';
const LPL_FILTRO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 6h16M7 12h10M10 18h4"/></svg>';
const LPL_BSC = '<svg class="lpl-bsc" viewBox="0 0 126.61 126.61" fill="#F3BA2F"><path d="M38.73 53.2 63.3 28.63l24.6 24.6 14.3-14.31L63.3 0 24.42 38.89z"/><path d="M0 63.3l14.3-14.3 14.31 14.3-14.31 14.3z"/><path d="M38.73 73.41 63.3 97.98l24.59-24.58 14.31 14.29-38.9 38.91L24.42 87.7z"/><path d="M98 63.3l14.3-14.3 14.31 14.3-14.31 14.31z"/><path d="M77.83 63.3 63.3 48.77 52.56 59.51l-1.24 1.23-2.54 2.55 14.52 14.53z"/></svg>';
let _lobby = null;
const lplShort = (a) => a ? String(a).slice(0, 6) + '…' + String(a).slice(-4) : '';

function lplImgBtn(name, label) {
  return `<img class="lpl-btn-img" src="./img/${name}.webp" alt="${esc(label)}" onerror="this.closest('.lpl-imgbtn').classList.add('fb');this.remove()"><span class="lpl-btn-tx">${esc(label)}</span>`;
}
function lplSecHead(ico, title, sub, key) {
  return `<div class="lpl-sec-head"><div class="lpl-sec-tt"><span class="lpl-sec-ico">${ico}</span><div class="lpl-sec-txt"><b>${esc(title)}</b><span>${esc(sub)}</span></div></div><button class="lpl-imgbtn lpl-viewall" data-v="${key}" type="button" aria-label="View all">${lplImgBtn('btn-view-all', 'View All')}</button></div>`;
}
function lplLogo(src, sim) {
  const l = esc((String(sim || '?'))[0].toUpperCase());
  return src
    ? `<span class="lpl-logo"><img src="${esc(src)}" alt="" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="lpl-logo-fb" style="display:none">${l}</span></span>`
    : `<span class="lpl-logo"><span class="lpl-logo-fb">${l}</span></span>`;
}
const LPL_COLCLS = { '#': 'lpl-c-num', 'Price': 'lpl-c-price', 'Creator': 'lpl-c-cre', 'Contract': 'lpl-c-cre', 'Time': 'lpl-c-time', 'Chain': 'lpl-c-chain', 'Holders': 'lpl-c-hold', 'Market Cap': 'lpl-c-mcap', 'Symbol': 'lpl-c-sym' };
/* Celda de contrato: la direccion del token, pulsable para copiarla al portapapeles. La gente quiere
   el contrato de la moneda, no el creador. El click copia y NO abre el panel (stopPropagation en lplFilas). */
function lplCelContrato(t) { return `<td class="lpl-cre"><button type="button" class="lpl-copyc" data-copy="${esc(t.address)}" title="Copy contract">…${esc(String(t.address).slice(-4))} ${ICO_COPY}</button></td>`; }
/* Nombre abreviado para movil: corta en una palabra decente y agrega "…". Web usa el nombre completo. */
function abreviarNombre(n) {
  const w = String(n || '').trim().split(/\s+/);
  let b = w[0] || '';
  if (b.length > 10) return b.slice(0, 9) + '…';   // una palabra larga: se corta
  return w.length > 1 ? b + '…' : b;               // varias palabras: solo la primera + "…"
}
/* Celda del token (logo + nombre). El flex va en un <span> interior, NUNCA en el <td>: un <td> con
   display:flex sale del modelo de columnas de la tabla y descuadra el resto hacia la derecha. Dos
   variantes del nombre: completa (web) y abreviada (movil); el CSS muestra una u otra. Pildora "0 LIQ". */
function lplCelTok(t) { return `<td class="lpl-tok"><span class="lpl-tok-in">${lplLogo(t.logo || '', t.simbolo)}<span class="lpl-tok-nom"><span class="lpl-nom-w">${esc(t.nombre)}</span><span class="lpl-nom-m">${esc(abreviarNombre(t.nombre))}</span></span>${t.listado ? '<span class="lpl-listed" title="No liquidity pool: sold directly by its creator in List Your Token">0 LIQ</span>' : ''}</span></td>`; }
/* Celda de precio: el precio del token en USDT, SIN sigla al lado (empujaria la columna Symbol). Sin
   pool ni liquidez -> un guion. */
function lplCelPrecio(t) { return `<td class="lpl-price">${t.precioView > 0 ? fmtP(t.precioView) : '<span class="lpl-price-no">—</span>'}</td>`; }
function lplThead(cols) { return `<thead><tr>${cols.map((c) => `<th class="${LPL_COLCLS[c] || ''}">${esc(c)}</th>`).join('')}</tr></thead>`; }
function lplTablaMsg(cols, msg) { return `<table class="lpl-table">${lplThead(cols)}<tbody><tr class="lpl-empty"><td colspan="${cols.length}">${esc(msg)}</td></tr></tbody></table>`; }
/* Esqueleto animado mientras New Tokens lee la cadena (varias lecturas on-chain): barras con brillo que
   imitan las columnas reales, para que la espera se vea intencional y no un bloque vacio. */
function lplTablaSkel(cols) {
  const bar = (w) => `<span class="lpl-sk" style="width:${w}px"></span>`;
  const anchos = [[96, 50, 42, 52, 46, 20], [120, 46, 38, 52, 52, 20], [84, 54, 46, 52, 40, 20], [108, 48, 40, 52, 48, 20], [92, 52, 44, 52, 44, 20]];
  const body = anchos.map((a) => `<tr class="lpl-skrow" aria-hidden="true"><td class="lpl-num">${bar(12)}</td><td class="lpl-tok"><span class="lpl-tok-in"><span class="lpl-sk lpl-sk-dot"></span>${bar(a[0])}</span></td><td class="lpl-sym">${bar(a[2])}</td><td class="lpl-price">${bar(a[1])}</td><td class="lpl-cre">${bar(a[3])}</td><td class="lpl-time">${bar(a[4])}</td><td class="lpl-chain">${bar(a[5])}</td></tr>`).join('');
  return `<table class="lpl-table">${lplThead(cols)}<tbody>${body}</tbody></table>`;
}
function lplHaceCuanto(ms) { const s = Math.max(0, Math.floor((Date.now() - ms) / 1000)); if (s < 60) return s + 's ago'; const m = Math.floor(s / 60); if (m < 60) return m + ' min ago'; const h = Math.floor(m / 60); if (h < 24) return h + 'h ago'; return Math.floor(h / 24) + 'd ago'; }
function lplMoney(v) { if (!(v > 0)) return '—'; if (v >= 1e9) return '$' + (v / 1e9).toFixed(2).replace(/\.?0+$/, '') + 'B'; if (v >= 1e6) return '$' + (v / 1e6).toFixed(2).replace(/\.?0+$/, '') + 'M'; if (v >= 1e3) return '$' + (v / 1e3).toFixed(1).replace(/\.?0+$/, '') + 'K'; return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 2 }); }

function pintarPortada() {
  _panelAddr = null;   // cancela cualquier repintado de historial en vuelo
  destruirGrafica();
  const host = $(APP); if (!host) return;
  host.innerHTML = `
    <div class="lpl">
      <section class="lpl-hero">
        <img class="lpl-emblem" src="./img/launchpad-icono.webp" alt="" width="200" height="200" onerror="this.style.display='none'">
        <div class="lpl-cta">
          <button class="lpl-imgbtn lpl-cta-b" id="lpl-create" type="button" aria-label="Create">${lplImgBtn('btn-create', 'Create')}</button>
          <button class="lpl-imgbtn lpl-cta-b" id="lpl-learn" type="button" aria-label="Learn more">${lplImgBtn('btn-learn-more', 'Learn more')}</button>
        </div>
        <div class="lpl-searchrow">
          <label class="lpl-search">${LPL_LUPA}<input id="lpl-q" type="text" autocomplete="off" spellcheck="false" placeholder="Search by token name, symbol or contract address..."><div class="lpl-q-res" id="lpl-q-res"></div></label>
          <button class="lpl-how" id="lpl-how" type="button" title="How it works" aria-label="How it works"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01"/></svg></button>
          <button class="lpl-imgbtn lpl-mycoins" id="lpl-mycoins" type="button" aria-label="My coins">${lplImgBtn('btn-my-coins', 'My coins')}</button>
        </div>
      </section>

      <section class="lpl-box lpl-ft" id="lpl-ft"></section>

      <section class="lpl-panel-sec" style="margin-top:32px">
        ${lplSecHead(LPL_CLOCK, 'New Tokens', 'Freshly launched', 'all')}
        <div id="lpl-latest">${lplTablaSkel(['#', 'Token', 'Symbol', 'Price', 'Contract', 'Time', 'Chain'])}</div>
      </section>
    </div>`;
  $('lpl-create').onclick = () => abrirAsistente();
  $('lpl-learn').onclick = () => abrirInfo();
  $('lpl-mycoins').onclick = () => pintarMios();
  { const _lh = $('lpl-how'); if (_lh) _lh.onclick = () => { if (window.lanzarTutorial) window.lanzarTutorial('launchpad'); }; }   // How-it-Works: recorrido guiado (resalta cada elemento); funciona sin wallet
  // Buscador EN VIVO: mientras se escribe sale un desplegable con las coincidencias (nombre, simbolo o
  // contrato), incluidos los listados. Enter abre la ventana completa. Antes solo reaccionaba a Enter.
  const q = $('lpl-q');
  if (q) {
    let tmr = null;
    q.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => lplQDrop(q.value), 180); });
    q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const r = $('lpl-q-res'); if (r) { r.classList.remove('open'); r.innerHTML = ''; } lplBuscar(q.value.trim()); } });
    document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.lpl-search')) { const r = $('lpl-q-res'); if (r) { r.classList.remove('open'); r.innerHTML = ''; } } });
  }
  host.querySelectorAll('.lpl-viewall').forEach((b) => { b.onclick = () => lplViewAll(b.dataset.v); });
  ft.montar();            // seccion premium (Feature Tokens), en su propio modulo
  lplCargarListas();
}

async function lplLogos(lista) {
  await Promise.all(lista.map(async (t) => { if (t.logo !== undefined) return; try { const m = await leerMoneda(t.address); t.logo = (m && m.logo) || ''; } catch (_) { t.logo = ''; } }));
}
/* Precio por fila de New Tokens, SIEMPRE en USDT. Listado sin liquidez: precio del vendedor (BNB) * rate.
   Moneda con pool: el spot; si el pool es en BNB se multiplica por el rate BNB/USDT, si ya es en USDT va
   directo. Se lee en paralelo con los logos, solo para las 5 visibles; si falla o no hay pool, guion. */
async function lplPrecios(lista) {
  const bnbUsd = await gb.precioBNBUSDT().catch(() => 0);
  await Promise.all(lista.map(async (t) => {
    if (t.precioView !== undefined) return;
    if (t.listado) { t.precioView = (t.precioBNB > 0 && bnbUsd > 0) ? t.precioBNB * bnbUsd : 0; return; }
    try {
      const d = await gb.precioToken(t.address); const p = (d && d.precio) || 0;
      t.precioView = p > 0 ? (d.moneda === 'USDT' ? p : (bnbUsd > 0 ? p * bnbUsd : 0)) : 0;
    } catch (_) { t.precioView = 0; }
  }));
}
function lplCargarListas() {
  // New Tokens se lee del PROPIO contrato (totalTokens + tokens[i] + info/name/symbol) y del mercado de
  // listados, todo en paralelo: 3 rondas de lecturas. Nada de escanear eventos por rangos de bloques
  // (eso tardaba minutos en los RPC publicos). Se pinta UNA sola vez, completo: nombre, logo y precio.
  const t0 = Date.now();
  (async () => {
    const [dirs, lsRaw] = await Promise.all([gb.listaContrato(12).catch(() => []), gb.listadosMercado(40).catch(() => [])]);
    if (!$('lpl-latest')) return;   // ya no estamos en el lobby
    // Monedas creadas: metadatos y fecha real (info.creadoEn) de cada una, en paralelo.
    const metas = await Promise.all(dirs.map((a) => gb.metaToken(a).catch(() => null)));
    let lista = metas.filter((m) => m && m.nombre).map((m) => ({ address: m.address, nombre: m.nombre, simbolo: m.simbolo || '?', supply: Number(m.supply) || 0, creador: m.creador || '', bloque: 0, tiempo: (Number(m.creadoEn) || 0) * 1000 }));
    // Respaldo: si el contrato no respondio, al menos las monedas del creador guardadas en este navegador.
    if (!lista.length) {
      const vistos = new Set();
      for (const m of misTokens()) { if (!m || !m.address || vistos.has(String(m.address).toLowerCase())) continue; vistos.add(String(m.address).toLowerCase()); lista.push({ address: m.address, nombre: m.nombre || m.simbolo || 'Coin', simbolo: m.simbolo || '?', supply: Number(m.supply) || 0, creador: m.creador || '', bloque: 0, tiempo: m.creadoEn || 0 }); }
    }
    // BORRADO GLOBAL: lo que el creador elimino (firma verificada) no sale para nadie.
    await cargarEliminados(true);
    lista = lista.filter((t) => !estaEliminado(t.address, t.creador));
    // Listados sin liquidez: no se duplican si la moneda ya es del launchpad; su fecha es la del listado.
    const enLp = new Set(lista.map((t) => String(t.address).toLowerCase()));
    const listados = (lsRaw || []).filter((Lx) => Lx.address && !enLp.has(String(Lx.address).toLowerCase()));
    listados.forEach((Lx) => { Lx.tiempo = Lx.creadoEn || 0; });
    if (listados.length) { try { const lg = await leerLogosListados(listados.map((Lx) => Lx.address)); listados.forEach((Lx) => { Lx.logo = lg[String(Lx.address).toLowerCase()] || Lx.logo || ''; }); } catch (_) {} }
    // Las 5 mas nuevas (creadas + listadas) por fecha real; logos y precios antes de pintar.
    const latest = lista.concat(listados).sort((a, b) => (b.tiempo || 0) - (a.tiempo || 0)).slice(0, 5);
    await Promise.all([lplLogos(latest), lplPrecios(latest)]);
    if (!$('lpl-latest')) return;
    _lobby = { todos: lista, listados };   // base para View All (que pagina del contrato) y la busqueda
    lplPintarLatest(latest);
    try { console.info('[LP-NEW] ' + latest.length + ' tokens en ' + (Date.now() - t0) + ' ms (creadas ' + lista.length + ', listadas ' + listados.length + ')'); } catch (_) {}
  })().catch((e) => { try { console.warn('[LP-NEW] fallo', e); } catch (_) {} if ($('lpl-latest')) lplPintarLatest([]); });
}

function lplFilas(host, lista, tipo) {
  // Un token listado (sin liquidez) no abre el panel de pool: abre su ficha con aviso de compra.
  host.querySelectorAll('.lpl-row').forEach((r) => { r.onclick = () => { if (r.dataset.listado) abrirListado(r.dataset.a); else cargarToken(r.dataset.a); }; });
  // El contrato se copia al tocarlo y NO abre el panel (stopPropagation).
  host.querySelectorAll('.lpl-copyc').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); try { navigator.clipboard.writeText(b.dataset.copy); const o = b.innerHTML; b.innerHTML = 'copied ' + ICO_COPY; setTimeout(() => { if (b.isConnected) b.innerHTML = o; }, 1200); } catch (_) {} }; });
}
function lplPintarLatest(lista) {
  const cols = ['#', 'Token', 'Symbol', 'Price', 'Contract', 'Time', 'Chain']; const host = $('lpl-latest'); if (!host) return;
  if (!lista.length) { host.innerHTML = lplTablaMsg(cols, 'No coins created yet.'); return; }
  const filas = lista.map((t, i) => `<tr class="lpl-row" data-a="${esc(t.address)}"${t.listado ? ' data-listado="1"' : ''}><td class="lpl-num">${i + 1}</td>${lplCelTok(t)}<td class="lpl-sym">${esc(t.simbolo)}</td>${lplCelPrecio(t)}${lplCelContrato(t)}<td class="lpl-time">${t.tiempo ? lplHaceCuanto(t.tiempo) : '—'}</td><td class="lpl-chain">${LPL_BSC}</td></tr>`).join('');
  host.innerHTML = `<table class="lpl-table">${lplThead(cols)}<tbody>${filas}</tbody></table>`;
  lplFilas(host);
}

/* Desplegable de busqueda EN VIVO bajo la barra: coincidencias por nombre, simbolo o contrato, de las
   monedas del lobby y de los listados. Un listado abre su aviso; una moneda normal, su panel. */
function lplQDrop(valor) {
  const res = $('lpl-q-res'); if (!res) return;
  const q = (valor || '').trim().toLowerCase();
  if (!q) { res.innerHTML = ''; res.classList.remove('open'); return; }
  const lob = _lobby || { todos: [], listados: [] };
  const all = (lob.todos || []).concat(lob.listados || []);
  const match = all.filter((t) => (t.nombre || '').toLowerCase().includes(q) || (t.simbolo || '').toLowerCase().includes(q) || (t.address || '').toLowerCase().includes(q)).slice(0, 7);
  let html;
  if (match.length) {
    html = match.map((t) => `<button type="button" class="lpl-q-row" data-a="${esc(t.address)}"${t.listado ? ' data-listado="1"' : ''}>${lplLogo(t.logo || '', t.simbolo)}<span class="lpl-q-tx"><b>${esc(t.nombre || 'Coin')}</b><i>${esc(t.simbolo || '')}</i></span>${t.listado ? '<span class="lpl-listed">0 Liquidity</span>' : ''}</button>`).join('');
  } else if (/^0x[0-9a-f]{40}$/.test(q)) {
    html = `<button type="button" class="lpl-q-row" data-a="${esc(q)}"><span class="lpl-q-tx"><b>Open this contract</b><i>${corto(q)}</i></span></button>`;
  } else {
    html = `<div class="lpl-q-empty">No matches yet. Press Enter to search.</div>`;
  }
  res.innerHTML = html; res.classList.add('open');
  res.querySelectorAll('.lpl-q-row').forEach((b) => b.onclick = () => {
    const a = b.dataset.a; res.classList.remove('open'); res.innerHTML = ''; const inp = $('lpl-q'); if (inp) inp.value = '';
    if (b.dataset.listado) abrirListado(a); else cargarToken(a);
  });
}

function lplBuscar(q) {
  if (!q) return;
  if (/^0x[0-9a-fA-F]{40}$/.test(q)) { cargarToken(q); return; }
  lplViewAll('search', q);
}

/* Popup de aviso con X en la esquina superior derecha (disclaimers de token listado y de token
   premium). No usa el modal generico: estos avisos se cierran con la X, no con un boton abajo.
   `accion` opcional: { txt, href } pinta un enlace; { txt, onclick } pinta un boton. */
function avisoPopup(titulo, cuerpoHTML, accion) {
  const prev = document.getElementById('lp-aviso'); if (prev) prev.remove();
  const ov = document.createElement('div'); ov.id = 'lp-aviso'; ov.className = 'lp-aviso';
  // El enlace navega en la MISMA pestaña (sin target=_blank): no sacar al usuario a una ventana nueva.
  const btn = !accion ? '' : (accion.href
    ? `<a class="lp-aviso-go" id="lp-aviso-go" href="${accion.href}">${esc(accion.txt)}</a>`
    : `<button class="lp-aviso-go" id="lp-aviso-go" type="button">${esc(accion.txt)}</button>`);
  ov.innerHTML = `<div class="lp-aviso-card" role="dialog" aria-modal="true">
    <button class="lp-aviso-x" type="button" aria-label="Close">✕</button>
    <h4 class="lp-aviso-t">${titulo}</h4>
    <div class="lp-aviso-body">${cuerpoHTML}</div>${btn}</div>`;
  document.body.appendChild(ov);
  const cerrar = () => { try { ov.remove(); } catch (_) {} };
  ov.querySelector('.lp-aviso-x').onclick = cerrar;
  ov.addEventListener('click', (e) => { if (e.target === ov) cerrar(); });
  if (accion && accion.onclick) { const g = ov.querySelector('#lp-aviso-go'); if (g) g.onclick = (e) => { e.preventDefault(); cerrar(); accion.onclick(); }; }
  return { cerrar };
}

/* Ficha de un token LISTADO sin liquidez (seccion List Your Token). No es el panel de pool (no tiene
   grafica ni precio de mercado): es un aviso que explica QUE es, su garantia (candado de 30 dias) si
   sigue activa, y lleva a comprarlo al swap. Cada mencion de List Your Token va en azul y clickeable.
   No se muestra el contrato (puede no ser nuestro) ni hay boton de copiar; se cierra con la X. */
const SWAP_LISTAR = '/modules/swap/swap?abrir=listar';   // seccion List Your Token (misma pestaña)
const lytLink = (txt) => `<a href="${SWAP_LISTAR}" class="lp-lyt">${txt || 'List Your Token'}</a>`;
function abrirListado(addr) {
  const L = ((_lobby && _lobby.listados) || []).find((x) => String(x.address).toLowerCase() === String(addr).toLowerCase());
  const nombre = L ? (L.nombre || 'Listed token') : 'Listed token';
  const sim = L && L.simbolo ? ' (' + esc(L.simbolo) + ')' : '';
  const precio = L && L.precioBNB > 0 ? `<div class="lp-kv"><span>Price</span><b>${fmtP(L.precioBNB)} BNB / token</b></div>` : '';
  const stock = L && L.enVenta > 0 ? `<div class="lp-kv"><span>For sale</span><b>${numC(L.enVenta)} ${esc(L.simbolo || 'tokens')}</b></div>` : '';
  const prot = L ? (L.proteccionSeg || 0) : 0;
  const dias = Math.ceil(prot / 86400);
  const garantia = prot > 0
    ? `<div class="lp-kv"><span>Buyer guarantee</span><b class="verde">Active, ${dias} day${dias === 1 ? '' : 's'} left</b></div>`
    : `<div class="lp-kv"><span>Buyer guarantee</span><b class="oro">Lock of 30 days ended</b></div>`;
  const cuerpo = `
    <p>You can buy this token, but understand what it is first. It was listed in ${lytLink()}: a section where a project sells its token <b>without a liquidity pool</b>, at a fixed price it sets, paid in BNB. There is no market pool here.</p>
    ${precio}${stock}${garantia}
    <p class="lp-aviso-sub"><b>Money-back guarantee.</b> Only the wallet that buys can return the exact tokens it bought and recover exactly the BNB it paid, for <b>30 days counted from the listing date</b> (the time left is shown above), not from your purchase. The seller cannot withdraw the funds during that window, so the refund is always backed. You sell it back in the Swap by reversing the pair.</p>
    <p class="lp-aviso-sub"><b>No endorsement.</b> DecFreedom does not verify, approve or back these listings. The value depends only on the project. When the guarantee ends there is no pool to sell into unless the project adds liquidity. Buy only what you can afford to lose, at your own responsibility.</p>`;
  avisoPopup(esc(nombre) + sim, cuerpo, { txt: 'Continue', onclick: () => comprarListadoUI(L) });
}

/* Popup de COMPRA de un token listado sin liquidez, DENTRO del Launchpad (misma estetica del swap:
   "You pay BNB / You receive TOKEN"). Solo compra; la devolucion se hace en el swap. Habla UNICAMENTE
   con MercadoTokens (gb.verListado / gb.comprarListado); modulo sellado, no importa nada del swap.
   Diseño: arranca con los datos del listado que YA se leyeron del contrato (precioWei/enVentaWei),
   asi la ventana nunca nace muerta; cada lectura fresca (stock, decimales, saldo, BNB/USD) va por su
   cuenta y actualiza su pedazo, y antes de pagar se verifica el listado en vivo. Estados del boton:
   Swap / Connect wallet / Sold out / Listing closed. Todo lo que pasa se registra en consola [LP-BUY]. */
async function comprarListadoUI(L) {
  if (!L) return;
  const prev = document.getElementById('lpc-ov'); if (prev) prev.remove();
  const log = (...a) => { try { console.info('[LP-BUY]', ...a); } catch (_) {} };
  const sym = esc(L.simbolo || 'TOKEN');
  const idL = L.idListado;
  // Estado inicial EXACTO desde el listado (wei). Respaldo desde los numeros si viniera de una cache vieja.
  let precio = 0n, enVenta = 0n;
  try { precio = L.precioWei != null ? BigInt(L.precioWei) : (L.precioBNB > 0 ? gb.parseEther(String(L.precioBNB)) : 0n); } catch (_) { precio = 0n; }
  try { enVenta = L.enVentaWei != null ? BigInt(L.enVentaWei) : (L.enVenta > 0 ? gb.parseUnits(String(L.enVenta)) : 0n); } catch (_) { enVenta = 0n; }
  let dec = 18, bnbUsd = 0, saldo = null, activo = true;
  const prot = L.proteccionSeg || 0; const dias = Math.ceil(prot / 86400);
  const gar = prot > 0
    ? `<span class="lpc-gar verde">Guarantee: ${dias} day${dias === 1 ? '' : 's'} left</span>`
    : `<span class="lpc-gar oro">Guarantee ended</span>`;
  // Logos circulares, mismo patron visual que el swap: letra de fondo + imagen que aparece al cargar.
  const TW = (a) => `https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/smartchain/assets/${a}/logo.png`;
  const bnbLogo = TW('0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c');
  const tokLogo = L.logo || (/^0x[0-9a-fA-F]{40}$/.test(String(L.address || '')) ? TW(L.address) : '');
  const lpcIco = (src, letra, color) => `<span class="lpc-ico" style="color:${color}"><span class="lpc-fb">${esc(String(letra || '?')[0].toUpperCase())}</span>${src ? `<img src="${esc(src)}" alt="" onload="this.parentElement.classList.add('conlogo')" onerror="this.style.display='none'">` : ''}</span>`;
  const pillBNB = `<span class="lpc-tok">${lpcIco(bnbLogo, 'B', '#F0B90B')}<b>BNB</b></span>`;
  const pillTok = `<span class="lpc-tok">${lpcIco(tokLogo, L.simbolo || '?', 'var(--gold)')}<b>${sym}</b></span>`;
  const ov = document.createElement('div'); ov.id = 'lpc-ov'; ov.className = 'lpc-ov';
  ov.innerHTML = `<div class="lpc-card" role="dialog" aria-modal="true">
      <div class="lpc-head">
        <div class="lpc-tt">${lpcIco(tokLogo, L.simbolo || '?', 'var(--gold)')}<div class="lpc-tt-tx"><b>${esc(L.nombre || 'Listed token')}</b><span>${sym} <span class="lpl-listed">0 LIQ</span></span></div></div>
        <button class="lpc-x" type="button" aria-label="Close">✕</button>
      </div>
      <div class="lpc-body">
        <div class="lpc-cards">
          <div class="lpc-box">
            <div class="lpc-box-top"><span class="lpc-lbl">You pay</span><span class="lpc-bal" id="lpc-bal"></span></div>
            <div class="lpc-box-mid"><input class="lpc-amt" id="lpc-amt" inputmode="decimal" placeholder="0.0" autocomplete="off">${pillBNB}</div>
            <div class="lpc-box-bot"><span class="lpc-usd" id="lpc-pay-usd"></span><button class="lpc-max" id="lpc-max" type="button">MAX</button></div>
          </div>
          <div class="lpc-flip" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M6 13l6 6 6-6"/></svg></div>
          <div class="lpc-box">
            <div class="lpc-box-top"><span class="lpc-lbl">You receive (est.)</span><span class="lpc-bal" id="lpc-stock"></span></div>
            <div class="lpc-box-mid"><div class="lpc-out" id="lpc-out">0.0</div>${pillTok}</div>
            <div class="lpc-box-bot">${gar}</div>
          </div>
        </div>
        <div class="lpc-info" id="lpc-info"></div>
        <button class="lpc-go" id="lpc-go" type="button">Swap</button>
        <p class="lpc-note">You pay in BNB, the only currency this listing accepts. Direct purchase from the seller through the public MercadoTokens contract; any excess BNB is refunded in the same transaction.</p>
      </div>
    </div>`;
  document.body.appendChild(ov);
  const cerrar = () => { try { ov.remove(); } catch (_) {} };
  ov.querySelector('.lpc-x').onclick = cerrar;
  ov.addEventListener('click', (e) => { if (e.target === ov) cerrar(); });
  const abierto = () => !!document.getElementById('lpc-ov');

  const info = $('lpc-info'), out = $('lpc-out'), amt = $('lpc-amt'), go = $('lpc-go'),
    balEl = $('lpc-bal'), stockEl = $('lpc-stock'), usdEl = $('lpc-pay-usd');
  const ten = () => 10n ** BigInt(dec);
  const pintarStock = () => { stockEl.textContent = `For sale: ${numC(Number(gb.fmtUnits(enVenta, dec)))} ${sym}`; };
  const pintarPrecio = () => {
    const pb = Number(gb.fmtEther(precio));
    info.innerHTML = pb > 0 ? `1 ${sym} = <b>${fmtP(pb)} BNB</b>${bnbUsd > 0 ? ` (~$${fmtP(pb * bnbUsd)})` : ''}` : '';
  };
  const pintarSaldo = () => {
    const c = wallet.cuentaActual();
    balEl.textContent = !c ? '' : (saldo == null ? 'Balance: …' : `Balance: ${(+gb.fmtEther(saldo)).toFixed(4)} BNB`);
  };
  // tokens a recibir y coste exacto (misma formula que el contrato: coste = precio*tokens/10^dec).
  const calc = () => {
    let bnbWei = 0n; try { bnbWei = gb.parseEther((amt.value || '0').replace(/[^0-9.]/g, '') || '0'); } catch (_) { bnbWei = 0n; }
    let tokens = precio > 0n ? (bnbWei * ten()) / precio : 0n;
    if (tokens > enVenta) tokens = enVenta;
    out.textContent = tokens > 0n ? numC(Number(gb.fmtUnits(tokens, dec))) : '0.0';
    usdEl.textContent = (bnbUsd > 0 && bnbWei > 0n) ? `~$${fmtP(Number(gb.fmtEther(bnbWei)) * bnbUsd)}` : '';
    return { tokens, coste: (precio * tokens) / ten() };
  };
  // Estado del boton segun el listado y la wallet. Nunca "Close": si no se puede comprar, dice por que.
  const estado = () => {
    if (!activo) { go.disabled = true; go.textContent = 'Listing closed'; info.textContent = 'The seller closed this listing.'; return; }
    if (!(enVenta > 0n)) { go.disabled = true; go.textContent = 'Sold out'; info.textContent = `Sold out: 0 ${sym} left for sale.`; return; }
    go.disabled = false; go.textContent = wallet.cuentaActual() ? 'Swap' : 'Connect wallet';
  };
  pintarStock(); pintarPrecio(); pintarSaldo(); estado();
  log('abierto', { id: idL, token: L.address, precioWei: String(precio), enVentaWei: String(enVenta), cuenta: wallet.cuentaActual() || null });

  const leerSaldo = async () => {
    const c = wallet.cuentaActual(); if (!c) { saldo = null; pintarSaldo(); return; }
    try { saldo = await gb.saldoBNB(c); log('saldo', String(saldo)); } catch (e) { log('saldo fallo', e); }
    if (abierto()) pintarSaldo();
  };
  // Lectura fresca del listado en el contrato. Devuelve true si se pudo leer.
  const refrescar = async () => {
    const d = await gb.verListado(idL);
    log('ver(' + idL + ')', d ? { activo: d.activo, precio: String(d.precio), enVenta: String(d.enVenta) } : null);
    if (!d) return false;
    activo = !!d.activo; precio = d.precio; enVenta = d.enVenta;
    if (abierto()) { pintarStock(); pintarPrecio(); calc(); estado(); }
    return true;
  };
  // Cada lectura por su cuenta: la que falle no tumba a las demas, y lo que llega se pinta al momento.
  gb.decimalsToken(L.address).then((d) => { dec = Number(d) || 18; if (abierto()) { pintarStock(); calc(); } }).catch((e) => log('decimals fallo', e));
  gb.precioBNBUSDT().then((p) => { bnbUsd = p || 0; if (abierto()) { pintarPrecio(); calc(); } }).catch(() => {});
  leerSaldo();
  refrescar().catch((e) => log('ver fallo', e));

  amt.addEventListener('input', calc);
  $('lpc-max').onclick = async () => {
    if (!wallet.cuentaActual()) { go.click(); return; }
    if (saldo == null) await leerSaldo();
    let m = (saldo || 0n) - gb.parseEther('0.003'); if (m < 0n) m = 0n;   // deja margen para el gas
    amt.value = (+gb.fmtEther(m)).toFixed(6).replace(/\.?0+$/, ''); calc();
  };
  go.onclick = async () => {
    if (!wallet.cuentaActual()) {
      try { await wallet.conectar(); } catch (e) { log('conectar fallo', e); }
      await leerSaldo(); estado(); return;
    }
    // Verificacion en vivo antes de pagar (stock y precio pueden haber cambiado).
    let ok = false; try { ok = await refrescar(); } catch (e) { log('ver fallo', e); }
    if (!ok) { info.textContent = 'Could not verify the listing on chain right now. Try again.'; return; }
    if (!activo || !(enVenta > 0n)) return;   // estado() ya explico el motivo
    const { tokens, coste } = calc();
    if (!(tokens > 0n)) { info.textContent = 'Enter how much BNB you want to spend.'; return; }
    if (saldo != null && coste > saldo) { info.textContent = 'Not enough BNB for this purchase and gas.'; return; }
    cerrar();
    modalBusy('Confirming swap', `You pay <b>${(+gb.fmtEther(coste)).toFixed(6)} BNB</b> for <b>${numC(Number(gb.fmtUnits(tokens, dec)))} ${sym}</b>. Confirm in your wallet. Any excess is refunded.`);
    try {
      await gb.comprarListado(idL, tokens, coste);
      modalCerrar();
      await modal('Swap complete', `You received <b>${numC(Number(gb.fmtUnits(tokens, dec)))} ${sym}</b>. To sell it back within the guarantee, use the Swap and reverse the pair.`);
    } catch (e) {
      log('comprar fallo', e);
      const m = ((e && (e.reason || e.shortMessage || e.message)) || '').toLowerCase();
      let txt;
      if (m.includes('user rejected') || m.includes('denied') || m.includes('4001')) txt = 'You cancelled the purchase.';
      else if (m.includes('insufficient') || m.includes('insuficiente')) txt = 'Not enough BNB for the purchase and gas.';
      else if (m.includes('cantidad')) txt = 'The seller no longer has that amount for sale.';
      else if (m.includes('inactivo')) txt = 'This listing is no longer active.';
      else if (m.includes('pausado')) txt = 'Purchases are paused right now.';
      else txt = 'The purchase could not be completed.' + (e && e.reason ? ' (' + String(e.reason).slice(0, 100) + ')' : '');
      modalCerrar();
      await modal('Swap not completed', txt);
    }
  };
}

/* Ventana completa. Featured enseña sus ejemplos; "all" y la busqueda muestran TODO el catalogo con
   scroll infinito: parte de lo que ya cargo el lobby (_lobby.todos + listados, al instante) y, con la
   ventana abierta, va trayendo por paginas las monedas mas antiguas del propio contrato (listaContrato
   con salto + metaToken), sin tope, hasta agotarlas. La busqueda filtra por nombre, simbolo o contrato;
   si pegan un contrato que aun no cargo, se resuelve en el momento con metaToken. Respeta el borrado global. */
function lplViewAll(key, filtro) {
  const prev = $('lpl-overlay'); if (prev) prev.remove();
  const lob = _lobby || { todos: [], listados: [] };
  const titulos = { featured: 'Featured Tokens', all: 'All Tokens', search: 'Search results' };
  const esFeat = key === 'featured';
  const cols = esFeat ? ['#', 'Token', 'Symbol', 'Chain'] : ['#', 'Token', 'Symbol', 'Contract', 'Chain'];
  const ordenes = [['new', 'Newest first'], ['old', 'Oldest first'], ['az', 'Name A to Z']];
  let q = key === 'search' ? (filtro || '') : '';
  let orden = 'new';
  // Catalogo cargado hasta ahora (crece con la paginacion) y control de la lectura por paginas del contrato.
  const base = esFeat ? [] : (lob.todos || []).concat(lob.listados || []);
  const vistos = new Set(base.map((t) => String(t.address).toLowerCase()));
  const buscados = new Set();   // contratos ya resueltos a mano desde la barra de busqueda
  let saltar = 0, mas = !esFeat, cargando = false, cerrado = false;
  const ordenar = (l) => {
    l = l.slice();
    const by = { new: (a, b) => (b.tiempo || 0) - (a.tiempo || 0), old: (a, b) => (a.tiempo || 0) - (b.tiempo || 0), az: (a, b) => String(a.nombre || '').localeCompare(String(b.nombre || '')) };
    if (by[orden]) l.sort(by[orden]);
    return l;
  };
  const filtradas = () => {
    let l = base;
    if (q) { const f = q.toLowerCase(); l = l.filter((t) => (t.nombre || '').toLowerCase().includes(f) || (t.simbolo || '').toLowerCase().includes(f) || (t.address || '').toLowerCase().includes(f)); }
    return ordenar(l);
  };
  const filas = () => {
    const l = filtradas();
    let html = l.length
      ? l.map((t, i) => `<tr class="lpl-row" data-a="${esc(t.address)}"${t.listado ? ' data-listado="1"' : ''}><td class="lpl-num">${i + 1}</td>${lplCelTok(t)}<td class="lpl-sym">${esc(t.simbolo)}</td>${esFeat ? '' : lplCelContrato(t)}<td class="lpl-chain">${LPL_BSC}</td></tr>`).join('')
      : `<tr class="lpl-empty"><td colspan="${cols.length}">${esFeat ? 'No featured projects yet.' : (mas ? 'Loading…' : 'No tokens here.')}</td></tr>`;
    if (!esFeat && mas && l.length) html += `<tr class="lpl-empty lpl-more"><td colspan="${cols.length}">Loading more…</td></tr>`;
    return html;
  };
  const d = document.createElement('div'); d.id = 'lpl-overlay'; d.className = 'lpl-ov';
  const menu = ordenes.map(([v, t]) => `<button type="button" class="lpl-fopt${v === orden ? ' on' : ''}" data-o="${v}">${esc(t)}</button>`).join('');
  d.innerHTML = `<div class="lpl-ov-card">
    <div class="lpl-ov-head">
      <b>${esc(titulos[key] || 'Tokens')}</b>
      <div class="lpl-ov-tools">
        <label class="lpl-ov-search">${LPL_LUPA}<input id="lpl-ov-q" type="text" autocomplete="off" spellcheck="false" placeholder="Search by name or contract…" value="${esc(q)}"></label>
        <div class="lpl-ov-filtro"><button class="lpl-ov-fbtn" id="lpl-ov-fbtn" type="button" aria-label="Sort">${LPL_FILTRO}</button><div class="lpl-ov-fmenu" id="lpl-ov-fmenu">${menu}</div></div>
        <button class="lpl-ov-x" id="lpl-ov-x" type="button" aria-label="Close">✕</button>
      </div>
    </div>
    <div class="lpl-ov-body"><table class="lpl-table">${lplThead(cols)}<tbody id="lpl-ov-tb">${filas()}</tbody></table></div></div>`;
  document.body.appendChild(d);
  const body = d.querySelector('.lpl-ov-body');
  const cerrar = () => { cerrado = true; try { d.remove(); } catch (_) {} };
  const bind = () => { d.querySelectorAll('.lpl-row').forEach((r) => { r.onclick = () => { cerrar(); if (r.dataset.listado) abrirListado(r.dataset.a); else cargarToken(r.dataset.a); }; }); };
  const repintar = () => { const b = d.querySelector('#lpl-ov-tb'); if (!b) return; const sc = body ? body.scrollTop : 0; b.innerHTML = filas(); bind(); if (body) body.scrollTop = sc; };
  bind();
  d.querySelector('#lpl-ov-x').onclick = cerrar;
  d.onclick = (e) => { if (e.target === d) cerrar(); };
  // Busqueda: filtra lo cargado al instante; si es un contrato que aun no esta cargado, lo resuelve a mano.
  const qi = d.querySelector('#lpl-ov-q');
  if (qi) qi.addEventListener('input', () => {
    q = qi.value.trim(); repintar();
    const a = q.toLowerCase();
    if (/^0x[0-9a-f]{40}$/.test(a) && !vistos.has(a) && !buscados.has(a)) {
      buscados.add(a);
      gb.metaToken(q).then(async (m) => {
        if (!m || !m.nombre || cerrado || vistos.has(a)) return;
        vistos.add(a);
        const t = { address: q, nombre: m.nombre, simbolo: m.simbolo || '?', supply: Number(m.supply) || 0, creador: m.creador || '', tiempo: (Number(m.creadoEn) || 0) * 1000 };
        await cargarEliminados(false); if (estaEliminado(t.address, t.creador)) return;   // respeta el borrado global
        try { await lplLogos([t]); } catch (_) {}
        if (!cerrado) { base.push(t); repintar(); }
      }).catch(() => {});
    }
  });
  const fbtn = d.querySelector('#lpl-ov-fbtn'), fmenu = d.querySelector('#lpl-ov-fmenu');
  if (fbtn) fbtn.onclick = (e) => { e.stopPropagation(); fmenu.classList.toggle('open'); };
  d.querySelectorAll('.lpl-fopt').forEach((b) => { b.onclick = () => { orden = b.dataset.o; fmenu.classList.remove('open'); d.querySelectorAll('.lpl-fopt').forEach((x) => x.classList.toggle('on', x === b)); repintar(); }; });
  d.addEventListener('click', (e) => { if (fmenu && !e.target.closest('.lpl-ov-filtro')) fmenu.classList.remove('open'); });
  // Carga incremental del catalogo completo, por paginas del contrato (lo mas nuevo ya esta; se van
  // sumando las mas viejas), respetando el borrado global, hasta agotarlo o cerrar la ventana.
  async function paginar() {
    if (esFeat || cargando || !mas || cerrado) return;
    cargando = true;
    try {
      while (mas && !cerrado) {
        const addrs = await gb.listaContrato(40, saltar).catch(() => []);
        saltar += 40;
        if (addrs.length < 40) mas = false;
        const nuevas = addrs.map((x) => String(x)).filter((x) => !vistos.has(x.toLowerCase()));
        if (nuevas.length) {
          await cargarEliminados(false);
          const metas = await Promise.all(nuevas.map((x) => gb.metaToken(x).catch(() => null)));
          const add = [];
          nuevas.forEach((x, i) => {
            const m = metas[i]; if (!m || !m.nombre) return; const k = x.toLowerCase(); if (vistos.has(k)) return; vistos.add(k);
            const t = { address: x, nombre: m.nombre, simbolo: m.simbolo || '?', supply: Number(m.supply) || 0, creador: m.creador || '', tiempo: (Number(m.creadoEn) || 0) * 1000 };
            if (estaEliminado(t.address, t.creador)) return;
            add.push(t);
          });
          if (add.length) { try { await lplLogos(add); } catch (_) {} if (cerrado) return; base.push(...add); repintar(); }
        }
        if (mas && !cerrado) await new Promise((r) => setTimeout(r, 120));   // suave con los RPC
      }
    } catch (_) {}
    cargando = false;
    if (!cerrado) repintar();   // quita el "Loading more…" al terminar
  }
  paginar();
}

/* Pagina de informacion, escrita para quien de verdad la lee: desarrolladores y creadores
   con experiencia. Hechos del contrato, mecanica exacta, que controlas y que no. */
function abrirInfo() {
  const prev = $('lp-info-box'); if (prev) prev.remove();
  const d = document.createElement('div'); d.id = 'lp-info-box'; d.className = 'lp-wiz-bg';
  const esActivo = () => { try { return localStorage.getItem('df-disc-lang') === 'es'; } catch (_) { return false; } };
  const htmlEN = () => `<div class="lp-wiz lp-infobox">
    <button class="lp-wiz-x" id="lp-info-x" type="button">✕</button>
    <div class="lp-wiz-t">Technical overview</div>
    <div class="lp-wiz-s">What the factory deploys, how each mechanism works, and what nobody can change afterwards. If something here is not true of the deployed contract, it is a bug and it is public.</div>

    <div class="lp-sec"><div class="lp-sec-t">Contract facts</div>
      <ul class="lp-ul">
        <li><b>Standard BEP-20</b> (ERC-20 ABI), 18 decimals, fixed total supply minted once at creation. No <code>mint</code>, no supply changes, ever.</li>
        <li><b>Immutable token.</b> No proxy, no upgrade path, no <code>pause</code>, no blacklist, no transfer blocking. The only privileged actions belong to the mechanisms below and are bounded by the parameters you set at creation.</li>
        <li><b>Verified source.</b> Every token is deployed by the public factory from the same source, so BscScan shows the full code the moment it exists.</li>
        <li><b>Ecosystem fee: 0.5% of what a seller receives, hard-coded in the pool and paid in the pool's quote asset (BNB or USDT), never in your token.</b> The rate cannot change. It splits 0.20% to each of the two platform owners and 0.10% to DecFreedom staking; the destination wallets are read from the public Launchpad contract, so a wallet rotation never touches your token. Buys and wallet to wallet transfers pay nothing.</li>
        <li><b>You own 100% of your supply.</b> The entire supply is minted to you, the creator: the part you keep and the part that vests to you over time. DecFreedom holds no share of your coin, now or ever, which leaves you in full control of what you do with it.</li>
      </ul></div>

    <div class="lp-sec"><div class="lp-sec-t">Mechanisms</div>
      <div class="lp-poderes">
        <div class="lp-poder"><div class="ic">${ICO.suelo}</div><b>Floor price (reserve backed)</b><span>On every sell, the share you chose (1 to 5%) is converted to BNB and held inside the token. <code>floor = reserve / circulatingSupply</code>. Any holder can call <code>redeem(amount)</code>: tokens are burned and the holder receives <code>amount × floor</code> from the reserve. The reserve only grows; the floor cannot fall. It is a hard lower bound, not a market price.</span></div>
        <div class="lp-poder"><div class="ic">${ICO.candado}</div><b>Liquidity lock (factory held)</b><span>The pool lives inside the public Launchpad contract: constant product, BNB or USDT as quote. There are no LP tokens to hold or to dump; the reserves are locked until the date you chose (6, 12, 24 months or forever). Withdrawal is only possible after the date, only by the creator, and the date cannot be shortened by anyone.</span></div>
        <div class="lp-poder"><div class="ic">${ICO.goteo}</div><b>Founder vesting (linear)</b><span>Your share (0 to 20% of supply) sits in the token under a linear schedule of 3 to 24 months. <code>claimable = share × elapsed / duration − claimed</code>. There is no cliff, no early release and no admin override.</span></div>
        <div class="lp-poder"><div class="ic">${ICO.escudo}</div><b>Launch guard (self expiring)</b><span>Enforced by the pool for the first 24 hours after it opens: no wallet can buy more than 1% of the supply from the pool, and buy plus sell in the same block is rejected. After that the checks are skipped by block timestamp. Your token itself never restricts transfers.</span></div>
      </div></div>

    <div class="lp-sec"><div class="lp-sec-t">What you control</div>
      <ul class="lp-ul">
        <li>Name, ticker, supply, logo and all mechanism parameters, once, at creation.</li>
        <li>Initial liquidity in BNB or USDT, and the lock term.</li>
        <li>Burning coins from your own wallet; claiming vested coins; withdrawing LP after the lock date.</li>
        <li>Your public page: logo, photos and links. The page itself (price, chart, trades, reserve, locks) is read from the chain and cannot be edited.</li>
      </ul></div>

    <div class="lp-sec"><div class="lp-sec-t">What nobody controls</div>
      <ul class="lp-ul">
        <li>Supply, fee rate, floor share, lock dates and vesting schedule after deployment.</li>
        <li>The reserve: it can only leave the contract through <code>redeem</code>, paid to the holder who burns.</li>
        <li>Transfers: no address can be frozen, taxed differently or blocked.</li>
      </ul></div>

    <div class="lp-sec"><div class="lp-sec-t">Distribution</div>
      <ul class="lp-ul">
        <li>Listed in the DecFreedom Swap by name, ticker or contract from the first block.</li>
        <li>Public coin page with on-chain candles built from the pair's swap events, trade tape and reserve, lock and vesting state.</li>
        <li>Embeddable swap widget (one <code>iframe</code>) defaulting to your pair, with the DecFreedom mark. All volume routes through the same public pool, so every sale feeds your floor.</li>
      </ul></div>

    <div class="lp-nota"><b>Cost.</b> Creating a coin has a one-time fee of about $5, charged in BNB at the live rate (the exact amount is shown before you sign) and any excess refunded, plus the network gas. When someone sells through the pool, 0.5% of the proceeds goes to the ecosystem (0.40% platform, 0.10% staking), paid in BNB or USDT, and the pool keeps a 0.3% swap fee in its own reserves, which belong to your locked liquidity. Buys and transfers are free. Nothing else, no subscription, no listing fee. Creating a coin does not give it value; its price is whatever a public pool clears.</div>
    <div class="lp-wiz-acts"><button class="lp-b" id="lp-info-ok" type="button">Create</button></div>
  </div>`;
  const htmlES = (T) => `<div class="lp-wiz lp-infobox">
    <button class="lp-wiz-x" id="lp-info-x" type="button">✕</button>
    <div class="lp-wiz-t">${T.t}</div>
    <div class="lp-wiz-s">${T.s}</div>
    ${T.secs.map((sec, n) => n === 1
      ? `<div class="lp-sec"><div class="lp-sec-t">${sec[0]}</div><div class="lp-poderes">${sec[1].map((it, q) => `<div class="lp-poder"><div class="ic">${[ICO.suelo, ICO.candado, ICO.goteo, ICO.escudo][q] || ''}</div>${it.replace(/^<b>(.*?)<\/b>\s*/, '<b>$1</b><span>')}</span></div>`).join('')}</div></div>`
      : `<div class="lp-sec"><div class="lp-sec-t">${sec[0]}</div><ul class="lp-ul">${sec[1].map((it) => `<li>${it}</li>`).join('')}</ul></div>`).join('')}
    <div class="lp-nota">${T.nota}</div>
    <div class="lp-wiz-acts"><button class="lp-b lp-lbl" id="lp-info-ok" type="button" data-t="${T.ok}"></button></div>
  </div>`;
  const pintar = (T) => {
    d.innerHTML = T ? htmlES(T) : htmlEN();
    const es = !!T;
    const box = d.querySelector('.lp-infobox');
    const lg = document.createElement('button'); lg.type = 'button'; lg.className = 'lp-wiz-x lp-lang'; lg.style.cssText = 'right:58px;border-radius:9px;color:#E8B84B;font:800 12px ui-monospace,monospace'; lg.textContent = es ? 'EN' : 'ES'; lg.title = es ? 'Read in English' : 'Leer en español';
    lg.onclick = () => { try { localStorage.setItem('df-disc-lang', es ? 'en' : 'es'); } catch (_) {} render(); };
    box.appendChild(lg);
    d.querySelector('#lp-info-x').onclick = () => d.remove();
    d.querySelector('#lp-info-ok').onclick = () => { d.remove(); abrirAsistente(); };
  };
  const render = () => { if (esActivo()) import('/assets/js/avisos-es.js?v=2').then((m) => pintar(m.AVISOS_ES.launchpad_info)).catch(() => pintar(null)); else pintar(null); };
  render();
  document.body.appendChild(d);
  d.onclick = (e) => { if (e.target === d) d.remove(); };
}

/* Guia de listado: como mostrar el logo del token en Trust Wallet, MetaMask, BscScan
   y CoinGecko. Solo informacion publica y verificada de cada plataforma, con sus
   enlaces oficiales. No garantiza nada: la decision final es de cada plataforma. */
function abrirGuiaListado() {
  const prev = $('lp-guia'); if (prev) prev.remove();
  const lnk = (t, u) => `<a href="${u}" target="_blank" rel="noopener" style="display:inline-flex;align-items:center;gap:6px;margin-top:9px;font-family:var(--mono);font-size:11px;color:var(--gold);text-decoration:none;border:1px solid rgba(232,184,75,.4);background:rgba(232,184,75,.07);border-radius:999px;padding:5px 11px">${t} ${ICO_CODE}</a>`;
  const d = document.createElement('div'); d.id = 'lp-guia'; d.className = 'lp-wiz-bg';
  d.innerHTML = `<div class="lp-wiz lp-infobox">
    <button class="lp-wiz-x" id="lp-guia-x" type="button">✕</button>
    <div class="lp-wiz-t">Get your coin listed</div>
    <div class="lp-wiz-s">How to show your logo on wallets and trackers like Trust Wallet, MetaMask and CoinGecko. Everything here is taken from each platform's public information. Requirements change often and the final decision always belongs to the platform, so confirm the details on the official pages linked in each step. We do not guarantee any listing.</div>

    <div class="lp-sec"><div class="lp-sec-t">BscScan, your explorer</div>
      <ul class="lp-ul">
        <li><b>Verified contract. Done here automatically</b> the moment you create your coin, which is the main requirement.</li>
        <li>A working website and a project email on that same domain.</li>
        <li>A logo in SVG 32 by 32 or PNG 64 by 64, a neutral description, and the full links to your social channels.</li>
      </ul>${lnk('BscScan token info guide', 'https://info.etherscan.com/how-to-update-token-info')}</div>

    <div class="lp-sec"><div class="lp-sec-t">Trust Wallet</div>
      <ul class="lp-ul">
        <li><b>At least 10,000 holders and 15,000 transactions.</b> Airdropped tokens do not count, and the threshold can be adjusted case by case.</li>
        <li>A logo file named logo.png, PNG, 256 by 256 pixels, with an info.json that holds your token details.</li>
        <li>A live website with a whitepaper, active social channels with support, a security audit by a reputable firm, an original identity that does not copy another project, and a CoinMarketCap listing.</li>
        <li>You submit a request to the Trust Wallet assets repository with a processing fee, around 500 TWT or 2.5 BNB. The fee is not refundable and does not guarantee approval.</li>
      </ul>${lnk('Trust Wallet listing docs', 'https://developer.trustwallet.com/developer/new-asset')}</div>

    <div class="lp-sec"><div class="lp-sec-t">MetaMask</div>
      <ul class="lp-ul">
        <li>Submit your token to MetaMask's public token list so its logo is recognized automatically.</li>
        <li>Or let each person add your token with its logo using the standard add token method. For a price to show, your coin should trade on well known venues.</li>
      </ul>${lnk('MetaMask logo guide', 'https://support.metamask.io/develop/how-to-add-a-token-logo/')}</div>

    <div class="lp-sec"><div class="lp-sec-t">CoinGecko and CoinMarketCap</div>
      <ul class="lp-ul">
        <li>These trackers feed logos and prices to many wallets at once, so being on them helps everywhere.</li>
        <li>Your coin must be actively traded on an exchange that the tracker already follows. Then you submit it through their official request form with your details and logo. Reviews can take a few days.</li>
        <li>Do not have your community spam them with listing requests, because that can disqualify your coin.</li>
      </ul>${lnk('CoinGecko listing guide', 'https://support.coingecko.com/hc/en-us/articles/7291312302617')}</div>

    <div class="lp-sec"><div class="lp-sec-t">Tips to be well regarded, and to avoid false scam flags</div>
      <ul class="lp-ul">
        <li>New coins on BNB Smart Chain are often flagged by automated systems before anyone reviews them. Most of the steps below are already true of your coin here, and they reduce that risk.</li>
        <li><b>Keep your contract verified.</b> It already is, from the first block.</li>
        <li><b>Lock your liquidity for a long term and keep a real floor reserve.</b> Both are built into your coin here, and they are among the strongest signals that your project is not a rug.</li>
        <li>Give your coin a distinct name and symbol that do not imitate a famous coin, so automatic systems do not mark it as an impersonation.</li>
        <li>Grow real holders and real activity over time. Listings reward longevity, steady liquidity and a genuine community far more than a fast launch.</li>
        <li>Keep one consistent logo, website and set of social links everywhere you appear.</li>
        <li>Let people trade your coin on your own site with our embeddable widget, directly in BNB or USDT, through your own pool on this platform. You do not need any outside exchange to open trading.</li>
      </ul></div>

    <div class="lp-nota"><b>This is a preparation guide, not a promise.</b> It summarizes public information from each platform to help you get ready. The requirements can change at any time, so always confirm the current ones on each official page above. Every listing and logo decision is made by that platform, not by us.</div>
    <div class="lp-wiz-acts"><button class="lp-b" id="lp-guia-ok" type="button">Got it</button></div>
  </div>`;
  document.body.appendChild(d);
  $('lp-guia-x').onclick = () => d.remove();
  $('lp-guia-ok').onclick = () => d.remove();
  d.onclick = (e) => { if (e.target === d) d.remove(); };
}

/* Instrucciones del widget embebible. Misma ventana que la guia de listado (overlay fijo
   z-index 9000, scroll en movil), para que nunca salga por detras de la interfaz. */
function abrirGuiaWidget() {
  const prev = $('lp-guia'); if (prev) prev.remove();
  const d = document.createElement('div'); d.id = 'lp-guia'; d.className = 'lp-wiz-bg';
  d.innerHTML = `<div class="lp-wiz lp-infobox">
    <button class="lp-wiz-x" id="lp-guia-x" type="button">✕</button>
    <div class="lp-wiz-t">Add the swap to your site</div>
    <div class="lp-wiz-s">This widget lets anyone buy and sell your coin straight from your own website, a two way swap through your pool on DecFreedom, with no outside exchange. Here is how to put it on your page and what your visitors need in order to trade.</div>

    <div class="lp-sec"><div class="lp-sec-t">1. Put it on your page</div>
      <ul class="lp-ul">
        <li>Press <b>Copy code</b> next to this guide. It copies a single iframe that already points to your coin.</li>
        <li>Paste it into the HTML of your page, wherever you want the swap to appear.</li>
        <li>The default size is 360 wide by 520 tall. You can change the width and height; keep it at least 340 wide so it reads well on a phone.</li>
      </ul>
      <div class="lp-code" style="margin-top:10px">&lt;iframe src="https://yoursite.com/modules/launchpad/widget.html?token=YOUR_COIN" width="360" height="520" style="border:0;border-radius:16px" loading="lazy"&gt;&lt;/iframe&gt;</div></div>

    <div class="lp-sec"><div class="lp-sec-t">2. How your visitors connect their wallet</div>
      <ul class="lp-ul">
        <li>The widget has its <b>own Connect wallet button</b>. Each visitor connects their own wallet to the widget, so your site needs no wallet code of its own.</li>
        <li><b>On a computer:</b> the visitor needs a wallet browser extension such as MetaMask or Trust Wallet, on BNB Smart Chain. They press Connect wallet, approve, and swap.</li>
        <li><b>On a phone:</b> they should open your page inside their wallet app browser (the browser built into MetaMask or Trust Wallet), or connect through WalletConnect when it appears. A plain mobile browser with no wallet cannot sign.</li>
      </ul></div>

    <div class="lp-sec"><div class="lp-sec-t">3. Make sure it works</div>
      <ul class="lp-ul">
        <li>Serve your page over <b>https</b>. Wallets do not work on insecure pages.</li>
        <li>Do not box in the iframe. If you add the <code>sandbox</code> attribute, include <code>allow-scripts</code>, <code>allow-same-origin</code> and <code>allow-popups</code>, or the wallet cannot connect.</li>
        <li>Every swap routes through your own pool here, so each sale feeds your floor. The widget runs on its own and does not touch your site or our main platform.</li>
      </ul></div>

    <div class="lp-nota"><b>Shared as is.</b> Creating a coin or sharing a swap does not give it value, and trading always carries risk. You are responsible for how and where you share this widget and for what you tell people.</div>
    <div class="lp-wiz-acts"><button class="lp-b" id="lp-guia-ok" type="button">Got it</button></div>
  </div>`;
  document.body.appendChild(d);
  $('lp-guia-x').onclick = () => d.remove();
  $('lp-guia-ok').onclick = () => d.remove();
  d.onclick = (e) => { if (e.target === d) d.remove(); };
}

async function pintarMios() {
  const host = $(APP); if (!host) return;
  const cuenta = wallet.cuentaActual();
  if (!cuenta) { const si = await modal('Connect your wallet', 'Your coins belong to a wallet. Connect to see them.', { ok: 'Connect', cancel: 'Back' }); if (!si) { pintarPortada(); return; } try { await wallet.conectar(); } catch (_) {} if (!wallet.cuentaActual()) { pintarPortada(); return; } }
  host.innerHTML = `
    <button class="lp-volver" id="lp-volver" type="button">‹ Launchpad</button>
    <section class="lp-mios"><h3>My coins</h3><div id="lp-mios-lista"><div class="lp-vacio">Reading the chain…</div></div></section>`;
  $('lp-volver').onclick = () => pintarPortada();
  // La cadena manda quien existe (tokensDe); el navegador solo aporta el logo.
  let addrs = [];
  try { addrs = (await gb.tokensDe(wallet.cuentaActual())).map((a) => String(a)); } catch (_) {}
  // Unica forma de ocultar: el borrado GLOBAL firmado. Se quitan de My Coins las que el creador
  // elimino (firma verificada; aqui el creador es la propia wallet conectada). Asi, lo que NO esta
  // eliminado SIEMPRE aparece aqui y se puede borrar; no hay "oculto por wallet" que lo esconda.
  await cargarEliminados(true);
  { const yo = wallet.cuentaActual(); addrs = addrs.filter((a) => !estaEliminado(a, yo)); }
  const c = $('lp-mios-lista'); if (!c) return;
  if (!addrs.length) { pintarPortada(); return; }
  // Logos desde Firestore (persisten entre dispositivos); el navegador es solo respaldo.
  const fs = await leerMonedas(addrs).catch(() => ({}));
  c.innerHTML = addrs.map((a) => { const m = metaLocal(a) || {}; const fl = fs[a.toLowerCase()]; const logo = (fl && fl.logo) || m.logo; return `<div class="lp-tok" data-a="${a}">
      ${logo ? `<img src="${esc(logo)}" alt="">` : `<div class="lp-ini">${esc((m.simbolo || '?')[0])}</div>`}
      <div class="lp-tok-id"><b data-nom="${a}">${esc(m.nombre || 'Coin')} <small style="color:var(--gold);font-family:var(--mono);font-size:11px">${esc(m.simbolo || '')}</small></b><span>${corto(a)}</span></div>
      <div class="lp-tok-end"><div class="lp-tok-nums" data-pool="${a}"><span class="lp-est">…</span></div>
      <button class="lp-tok-x" data-x="${a}" type="button" title="Remove from my list" aria-label="Remove from my list">✕</button></div>
    </div>`; }).join('');
  c.querySelectorAll('.lp-tok').forEach((el) => el.onclick = () => cargarToken(el.dataset.a));
  c.querySelectorAll('.lp-tok-x').forEach((b) => b.onclick = async (e) => {
    e.stopPropagation(); const a = b.dataset.x; const m = metaLocal(a) || {};
    const ok = await ocultarToken({ address: a, nombre: m.nombre || 'this coin', simbolo: m.simbolo || '', creador: m.creador || wallet.cuentaActual(), demo: false });
    if (ok) pintarMios();
  });
  // Precio y liquidez reales por moneda (dato de cadena), sin bloquear el render.
  addrs.forEach(async (a) => {
    try {
      const d = await gb.datosToken(a); const e = c.querySelector(`[data-pool="${a}"]`); if (!e) return;
      // Nombre y simbolo reales de la cadena (en otro dispositivo no hay copia local).
      const nm = c.querySelector(`[data-nom="${a}"]`);
      if (nm && d.nombre) nm.innerHTML = `${esc(d.nombre)} <small style="color:var(--gold);font-family:var(--mono);font-size:11px">${esc(d.simbolo || '')}</small>`;
      if (d.pool) { const mon = d.moneda || 'BNB'; const liq = Number(gb.fmtEther(d.pool.rQuote));
        e.innerHTML = `<b class="lp-tok-pr">${fmtP(d.precio)} ${mon}</b><span class="lp-tok-lq">${num(liq, 3)} ${mon} liquidity</span>`; }
      else e.innerHTML = `<span class="lp-est gris">No pool</span>`;
    } catch (_) {}
  });
}

/* ───────── Asistente ───────── */
let W = null;
/* Barra de construccion del asistente: los modulos de la moneda se van encendiendo paso a
   paso. El del paso actual late en dorado; los ya configurados quedan en verde con palomita.
   Da la sensacion de ir montando la moneda, no de rellenar un formulario. */
const ICO_W = {
  id: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L2 12V2h10l8.6 8.6a2 2 0 0 1 0 2.8z"/><circle cx="7" cy="7" r="1.3"/></svg>',
  supply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
  logo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2.5"/><circle cx="8.5" cy="9" r="1.6"/><path d="M21 15l-5-5L5 20"/></svg>',
  deploy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z"/><path d="M12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z"/><path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0"/><path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5"/></svg>'
};
const WIZ_MODULOS = [
  { t: 'Identity', ini: 1, fin: 2, ic: ICO_W.id },
  { t: 'Supply', ini: 3, fin: 3, ic: ICO_W.supply },
  { t: 'Logo', ini: 4, fin: 4, ic: ICO_W.logo },
  { t: 'Floor', ini: 5, fin: 5, ic: ICO.suelo },
  { t: 'Vesting', ini: 6, fin: 6, ic: ICO.goteo },
  { t: 'Guard', ini: 7, fin: 7, ic: ICO.escudo },
  { t: 'Deploy', ini: 8, fin: 8, ic: ICO_W.deploy }
];
function railHTML(paso) {
  return WIZ_MODULOS.map((m) => {
    const st = paso > m.fin ? 'on' : (paso >= m.ini ? 'now' : '');
    return `<div class="lp-rail-i ${st}"><span class="lp-rail-ic">${st === 'on' ? ICO_CHECK : m.ic}</span><span class="lp-rail-t">${m.t}</span></div>`;
  }).join('');
}
/* Beat de "activando funcion" al avanzar: late el modulo actual y aparece la pildora verde. */
function activando(hacia, etiqueta) {
  const chip = document.querySelector('#lp-wiz .lp-rail-i.now');
  if (chip) chip.classList.add('fx');
  const m = $('wz-msg'); if (m) { m.className = 'lp-wiz-msg lp-fx'; m.innerHTML = `<span class="lp-fx-ic">${ICO_CHECK}</span><span>${esc(etiqueta)}</span>`; }
  const ok = $('wz-ok'); if (ok) ok.disabled = true;
  const bk = $('wz-atras'); if (bk) bk.disabled = true;
  setTimeout(() => pintarPaso(hacia), 640);
}
const PASOS = 8;
function wizCerrar() { const d = $('lp-wiz'); if (d) d.remove(); }
function marco(paso, titulo, sub, cuerpo, { atras = true, seguir = 'Continue' } = {}) {
  const prev = $('lp-wiz'); if (prev) prev.remove();
  const d = document.createElement('div'); d.id = 'lp-wiz'; d.className = 'lp-wiz-bg';
  d.innerHTML = `<div class="lp-wiz">
    <button class="lp-wiz-x" id="wz-x" type="button">✕</button>
    <div class="lp-wiz-top"><span class="lp-wiz-n">Step ${paso} of ${PASOS}</span></div>
    <div class="lp-rail">${railHTML(paso)}</div>
    <div class="lp-wiz-t">${titulo}</div>
    ${sub ? `<div class="lp-wiz-s">${sub}</div>` : ''}
    <div class="lp-wiz-b">${cuerpo}</div>
    <div class="lp-wiz-acts">${atras ? `<button class="lp-b gris" id="wz-atras" type="button">Back</button>` : ''}<button class="lp-b" id="wz-ok" type="button">${seguir}</button></div>
    <div class="lp-wiz-msg" id="wz-msg"></div>
  </div>`;
  document.body.appendChild(d);
  $('wz-x').onclick = () => { wizCerrar(); pintarPortada(); };
  if (atras) $('wz-atras').onclick = () => pintarPaso(paso - 1);
  return d;
}
const wmsg = (t) => { const m = $('wz-msg'); if (m) m.textContent = t || ''; };
const previa = () => `<div class="lp-prev">${logoPrev(W, 'lp-logo-prev')}<div><b>${esc(W.nombre || 'Your coin')}</b><span>${esc(W.simbolo || 'TICKER')}${W.supply ? ' · ' + num(W.supply, 0) + ' supply' : ''}</span></div></div>`;
function logoPrev(t, cls) { return `<div class="${cls}">${t.logo ? `<img src="${esc(t.logo)}" alt="">` : esc((t.simbolo || t.nombre || '?')[0].toUpperCase())}</div>`; }

export function abrirAsistente() {
  if (!wallet.cuentaActual()) {
    modal('Connect your wallet', 'Your coin belongs to the wallet that creates it. Connect first and we start.', { ok: 'Connect', cancel: 'Not now' })
      .then(async (si) => { if (!si) return; try { await wallet.conectar(); } catch (_) { return; } if (wallet.cuentaActual()) abrirAsistente(); });
    return;
  }
  W = { nombre: '', simbolo: '', supply: 0, logo: '', suelo: true, sueloBps: 300, fundadorPct: 10, vestingMeses: 12, antibot: true, creador: wallet.cuentaActual() };
  pintarPaso(1);
}

function pintarPaso(p) {
  if (p < 1) { wizCerrar(); pintarPortada(); return; }

  if (p === 1) {
    marco(1, 'What is your coin called?', 'The full name people will see. You can use spaces.',
      `<input type="text" id="wz-nombre" maxlength="${REGLAS.nombreMax}" placeholder="Coin name" value="${esc(W.nombre)}" autocomplete="off"><div class="lp-hint" id="wz-h"></div>`, { atras: false });
    const i = $('wz-nombre'); i.focus();
    /* Solo letras, numeros y espacios: nombres que cualquier wallet y explorador muestran bien. */
    i.oninput = () => { i.value = i.value.replace(/[^a-zA-Z0-9 ]/g, '').replace(/\s{2,}/g, ' '); const h = $('wz-h'); h.textContent = i.value.length ? `${i.value.length} / ${REGLAS.nombreMax}` : ''; };
    $('wz-ok').onclick = () => { const v = i.value.trim(); if (v.length < 2) { wmsg('Give it a name, at least 2 letters.'); return; } if (!/[a-zA-Z]/.test(v)) { wmsg('The name needs at least one letter.'); return; } W.nombre = v; if (!W.simbolo) W.simbolo = v.replace(/[^a-z]/gi, '').slice(0, 6).toUpperCase(); activando(2, 'Coin named'); };
    i.onkeydown = (e) => { if (e.key === 'Enter') $('wz-ok').click(); };
    return;
  }

  if (p === 2) {
    marco(2, 'And its ticker?', `The short symbol, ${REGLAS.simboloMin} to ${REGLAS.simboloMax} letters. Like BTC or BNB.`,
      `${previa()}<input type="text" id="wz-sim" maxlength="${REGLAS.simboloMax}" placeholder="TICKER" value="${esc(W.simbolo)}" autocomplete="off" style="text-transform:uppercase;letter-spacing:2px"><div class="lp-hint" id="wz-h"></div>`);
    const i = $('wz-sim'); i.focus();
    i.oninput = () => { i.value = i.value.replace(/[^a-z0-9]/gi, '').toUpperCase(); };
    $('wz-ok').onclick = () => { const v = i.value.trim(); if (v.length < REGLAS.simboloMin) { wmsg(`At least ${REGLAS.simboloMin} letters.`); return; } W.simbolo = v; activando(3, 'Identity set'); };
    i.onkeydown = (e) => { if (e.key === 'Enter') $('wz-ok').click(); };
    return;
  }

  if (p === 3) {
    marco(3, 'How many coins will exist?', 'The total supply. It is fixed forever: nobody, not even you, can mint more.',
      `${previa()}<div class="lp-ops" id="wz-pre">${PRESETS_SUPPLY.map((x) => `<button type="button" class="lp-op ${W.supply === x.v ? 'on' : ''}" data-v="${x.v}"><b>${x.t}</b><span>${num(x.v, 0)}</span></button>`).join('')}</div>
      <div class="lp-sub-op"><div class="lp-lab">or type your own</div><input type="text" inputmode="numeric" id="wz-sup" placeholder="21000000" value="${W.supply || ''}" autocomplete="off"><div class="lp-hint" id="wz-h"></div></div>`);
    const i = $('wz-sup');
    document.querySelectorAll('#wz-pre .lp-op').forEach((b) => b.onclick = () => { document.querySelectorAll('#wz-pre .lp-op').forEach((x) => x.classList.remove('on')); b.classList.add('on'); W.supply = Number(b.dataset.v); i.value = String(W.supply); $('wz-h').textContent = num(W.supply, 0) + ' ' + W.simbolo; });
    i.oninput = () => { i.value = i.value.replace(/[^0-9]/g, ''); document.querySelectorAll('#wz-pre .lp-op').forEach((x) => x.classList.remove('on')); W.supply = Number(i.value) || 0; $('wz-h').textContent = W.supply ? num(W.supply, 0) + ' ' + W.simbolo : ''; };
    $('wz-ok').onclick = () => { if (!(W.supply >= 1000)) { wmsg('Pick a supply of at least 1,000 coins.'); return; } if (W.supply > 1e15) { wmsg('Too many. Keep it under 1,000 trillion.'); return; } activando(4, 'Supply fixed'); };
    return;
  }

  if (p === 4) {
    marco(4, 'Give it a face', 'A square logo looks best. We shrink it to 128 px, same as List your token, so it loads fast everywhere.',
      `<label class="lp-logo-drop" for="wz-file">${logoPrev(W, 'lp-logo-prev')}<div><b>${W.logo ? 'Change logo' : 'Upload a logo'}</b><span>PNG, JPG or WEBP. You can skip this and add it later from your panel.</span></div></label>
      <input type="file" id="wz-file" accept="image/*" style="display:none"><div class="lp-hint" id="wz-h"></div>`, { seguir: W.logo ? 'Continue' : 'Skip' });
    $('wz-file').onchange = async (e) => {
      const f = e.target.files && e.target.files[0]; if (!f) return;
      $('wz-h').textContent = 'Shrinking your logo…';
      try { W.logo = await reducirLogo(f); pintarPaso(4); } catch (_) { $('wz-h').textContent = 'Could not read that image. Try a PNG or JPG.'; }
    };
    $('wz-ok').onclick = () => activando(5, W.logo ? 'Logo added' : 'Logo skipped');
    return;
  }

  if (p === 5) {
    const pct = (W.sueloBps / 100);
    marco(5, 'A floor price that can only go up?', 'Part of every sale goes into a BNB reserve inside the coin. Any holder can burn coins and take their share of the reserve, always. This is what makes your coin different.',
      `<div class="lp-sw ${W.suelo ? 'on' : ''}" id="wz-sw"><div class="tg"></div><div><b>Guaranteed floor price</b><span>Recommended. It is the strongest trust signal you can give buyers.</span></div></div>
      <div class="lp-sub-op" id="wz-sub" style="${W.suelo ? '' : 'display:none'}"><div class="lp-lab">Share of each sale that feeds the floor</div>
      <div class="lp-ops cuatro" id="wz-pct">${[1, 2, 3, 5].map((v) => `<button type="button" class="lp-op ${pct === v ? 'on' : ''}" data-v="${v}"><b>${v}%</b><span>${v === 1 ? 'light' : v === 5 ? 'strong' : v === 3 ? 'balanced' : 'soft'}</span></button>`).join('')}</div></div>`);
    $('wz-sw').onclick = () => { W.suelo = !W.suelo; $('wz-sw').classList.toggle('on', W.suelo); $('wz-sub').style.display = W.suelo ? '' : 'none'; };
    document.querySelectorAll('#wz-pct .lp-op').forEach((b) => b.onclick = () => { document.querySelectorAll('#wz-pct .lp-op').forEach((x) => x.classList.remove('on')); b.classList.add('on'); W.sueloBps = Number(b.dataset.v) * 100; });
    $('wz-ok').onclick = () => activando(6, W.suelo ? 'Floor reserve armed' : 'Floor left off');
    return;
  }

  if (p === 6) {
    marco(6, 'How much do you keep, and for how long?', 'Your share is released drop by drop, on chain. The rest of the supply goes to the pool and to buyers. Buyers can see this and it is what tells them you will not dump.',
      `<div class="lp-lab" style="font-family:var(--mono);font-size:10.5px;letter-spacing:1px;text-transform:uppercase;color:var(--ink-3);margin:0 0 7px">Your share of the supply</div>
      <div class="lp-ops cuatro" id="wz-fp">${[0, 5, 10, 20].map((v) => `<button type="button" class="lp-op ${W.fundadorPct === v ? 'on' : ''}" data-v="${v}"><b>${v}%</b><span>${v === 0 ? 'none' : num(W.supply * v / 100, 0)}</span></button>`).join('')}</div>
      <div class="lp-sub-op" id="wz-vs" style="${W.fundadorPct ? '' : 'display:none'}"><div class="lp-lab">Released over</div>
      <div class="lp-ops cuatro" id="wz-vm">${REGLAS.vestingMeses.map((v) => `<button type="button" class="lp-op ${W.vestingMeses === v ? 'on' : ''}" data-v="${v}"><b>${v} mo</b><span>${v >= 12 ? 'trusted' : 'short'}</span></button>`).join('')}</div></div>`);
    document.querySelectorAll('#wz-fp .lp-op').forEach((b) => b.onclick = () => { document.querySelectorAll('#wz-fp .lp-op').forEach((x) => x.classList.remove('on')); b.classList.add('on'); W.fundadorPct = Number(b.dataset.v); $('wz-vs').style.display = W.fundadorPct ? '' : 'none'; });
    document.querySelectorAll('#wz-vm .lp-op').forEach((b) => b.onclick = () => { document.querySelectorAll('#wz-vm .lp-op').forEach((x) => x.classList.remove('on')); b.classList.add('on'); W.vestingMeses = Number(b.dataset.v); });
    $('wz-ok').onclick = () => activando(7, W.fundadorPct ? 'Founder vesting scheduled' : 'No founder share');
    return;
  }

  if (p === 7) {
    marco(7, 'Fair launch against bots?', `For the first ${REGLAS.antibot.horas} hours: no wallet can hold more than ${REGLAS.antibot.maxWalletBps / 100}% of the supply and nobody can buy and sell in the same block. Then it switches off by itself.`,
      `<div class="lp-sw ${W.antibot ? 'on' : ''}" id="wz-sw"><div class="tg"></div><div><b>Launch guard</b><span>Recommended. Sniper bots are the first thing that kills a new coin.</span></div></div>`);
    $('wz-sw').onclick = () => { W.antibot = !W.antibot; $('wz-sw').classList.toggle('on', W.antibot); };
    $('wz-ok').onclick = () => activando(8, W.antibot ? 'Launch guard enabled' : 'Launch guard off');
    return;
  }

  if (p === 8) {
    marco(8, 'Check it and create it', 'This is what gets written on chain. It cannot be changed afterwards.',
      `${previa()}
      <div class="lp-rev">
        <div><span>Total supply</span><b>${num(W.supply, 0)} ${esc(W.simbolo)}</b></div>
        <div><span>Floor price</span><b class="${W.suelo ? 'si' : 'no'}">${W.suelo ? 'On · ' + (W.sueloBps / 100) + '% of each sale' : 'Off'}</b></div>
        <div><span>Founder lock</span><b class="${W.fundadorPct ? 'si' : 'no'}">${W.fundadorPct ? W.fundadorPct + '% over ' + W.vestingMeses + ' months' : 'You keep nothing'}</b></div>
        <div><span>Launch guard</span><b class="${W.antibot ? 'si' : 'no'}">${W.antibot ? 'On · first ' + REGLAS.antibot.horas + ' h' : 'Off'}</b></div>
        <div><span>Ecosystem fee</span><b>0.5% on sales, in BNB</b></div>
        <div><span>Cost</span><b class="si">~$5 in BNB + gas</b></div>
      </div>
      ${disclaimer()}
      <label class="lp-ok"><input type="checkbox" id="wz-acepto"> I have read this and I accept it</label>`, { seguir: 'Create' });
    $('wz-ok').disabled = true;
    $('wz-acepto').onchange = (e) => { $('wz-ok').disabled = !e.target.checked; };
    $('wz-ok').onclick = () => crear();
    return;
  }
}

function disclaimer() {
  return `<div class="lp-disc">
    <img src="./img/disclaimer.webp" alt="">
    <h5>Read this before you create your coin</h5>
    <p><b>You are the issuer.</b> The coin is created from your wallet and in your name. DecFreedom only provides the tool; it is not a party to your project, does not endorse it and does not promote it.</p>
    <p><b>Creating a coin does not give it value.</b> Its price depends only on what other people are willing to pay. Nobody, including you, can promise profits. Most new coins lose all their value.</p>
    <p><b>What is locked stays locked.</b> The liquidity you add and your founder share are released by the contract on the dates you choose. We cannot unlock them early, not for you, not for anyone.</p>
    <p><b>The floor is a reserve, not a promise.</b> The floor price equals the BNB reserve divided by the supply. It rises with sales and never falls, but it is not a guarantee of your market price.</p>
    <p><b>Fees.</b> Creating a coin has a one-time fee of about $5, charged in BNB at the live rate in the same transaction (the exact amount is shown before you sign); any excess is refunded, plus the network gas. Every sale through the pool pays 0.5% of the proceeds to the DecFreedom ecosystem (0.40% platform, 0.10% staking), in BNB or USDT, and the pool keeps a 0.3% swap fee in its reserves. Buying and transferring are free. If a transaction reverts, nothing is charged except gas.</p>
    <p><b>Your legal duty.</b> Issuing a token may be regulated where you live. You are responsible for complying with your laws, for your buyers and for what you tell them. Do not use this to raise money with claims you cannot keep.</p>
    <p><b>Non custodial.</b> We never hold your funds or your coins and we cannot reverse any transaction. If you lose your keys, nobody can recover your creator rights.</p>
  </div>`;
}

/* Logo: reducido en el navegador a 128 px, igual que List your token. */
function reducirLogo(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onerror = reject;
    r.onload = () => {
      const im = new Image();
      im.onerror = reject;
      im.onload = () => {
        const s = Math.min(im.width, im.height);
        const cv = document.createElement('canvas'); cv.width = LOGO_MAX_PX; cv.height = LOGO_MAX_PX;
        const g = cv.getContext('2d');
        g.drawImage(im, (im.width - s) / 2, (im.height - s) / 2, s, s, 0, 0, LOGO_MAX_PX, LOGO_MAX_PX);
        let out = cv.toDataURL('image/webp', 0.85);
        if (!out.startsWith('data:image/webp')) out = cv.toDataURL('image/jpeg', 0.85);
        resolve(out);
      };
      im.src = r.result;
    };
    r.readAsDataURL(file);
  });
}

/* ───────── Crear (fase 1: sin contrato) ───────── */
async function crear() {
  if (!hayContrato()) {
    wizCerrar();
    await modal('Launchpad not ready', 'The launchpad contract address is not set yet. Try again shortly.');
    pintarPortada();
    return;
  }
  const cuenta = wallet.cuentaActual();
  if (!cuenta) { await modal('Connect your wallet', 'Connect the wallet that will own the coin.'); return; }
  const prev = $('lp-wiz'); if (prev) prev.remove();
  // Costo del cobro por creacion. Si hay cobro se muestra el monto exacto antes de firmar; si esta
  // apagado (bnb=0) se dice gratis; si la lectura falla, texto neutral (nunca decir "gratis" por error).
  let costoTxt = 'Your wallet shows the exact total before you sign. You also pay the network gas.';
  try {
    const c = await gb.costoCreacion();
    if (c && c.bnb > 0n) {
      const bnb = (+gb.fmtEther(c.bnb)).toFixed(4);
      const usd = (c.usd && c.usd > 0n) ? ` (about $${(+gb.fmtEther(c.usd)).toFixed(0)})` : '';
      costoTxt = `This includes a one-time creation fee of <b>${bnb} BNB</b>${usd}, charged in the same transaction. Any excess is refunded. You also pay the network gas.`;
    } else { costoTxt = 'It is free; you pay only the network gas.'; }
  } catch (_) {}
  modalBusy('Creating your coin', `Confirm in your wallet. This deploys <b>${esc(W.nombre)}</b> on BNB Smart Chain. ${costoTxt}`);
  try {
    const supply = gb.parseEther(W.supply);
    const token = await gb.crearToken({ nombre: W.nombre, simbolo: W.simbolo, supply, sueloBps: W.suelo ? W.sueloBps : 0, fundadorPct: W.fundadorPct, vestingMeses: W.fundadorPct ? W.vestingMeses : 0, antibot: W.antibot });
    if (!token) throw new Error('Created, but the address did not come back. Check My coins in a moment.');
    // Guardar metadatos locales (logo, supply inicial) para esta moneda.
    const meta = { address: token, nombre: W.nombre, simbolo: W.simbolo, logo: W.logo || '', supply: W.supply, sueloBps: W.suelo ? W.sueloBps : 0, fundadorPct: W.fundadorPct, vestingMeses: W.vestingMeses, antibot: W.antibot, creador: cuenta, creadoEn: Date.now() };
    guardarMeta(meta);
    // Persistir el logo en Firestore por direccion, para que no dependa de este navegador.
    if (W.logo) guardarMoneda(token, { logo: W.logo }).catch(() => {});
    modalCerrar();
    const t = deChain(await gb.datosToken(token).catch(() => null), meta) || { ...meta, suelo: meta.sueloBps > 0, reservaSuelo: 0, pool: null, fromChain: true };
    pantallaValidacion(t, () => preguntarLiquidez(t));
  } catch (e) {
    modalCerrar();
    if (esRechazo(e)) { await modal('Cancelled', 'You cancelled the signature. Nothing was created.'); }
    else await modal('Could not create the coin', errTxt(e));
    pintarPortada();
  }
}

/* ───────── Paso de validacion (obligatorio tras crear, con efecto dramatico) ─────────
   Enseña, uno a uno, los mecanismos que lleva la moneda y PUBLICA su codigo verificado
   en BscScan (esto ultimo es real: gb.verificar). Las demas palomitas reflejan lo que
   el contrato ya hace de verdad; no se inventa nada que la moneda no tenga. */
const ICO_CHECK = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
function pantallaValidacion(tok, siguiente) {
  const prev = $('lp-wiz'); if (prev) prev.remove();
  const items = [];
  items.push({ t: 'Fixed supply minted', s: 'No mint, no admin keys, ever' });
  if (tok.suelo) items.push({ t: 'Floor reserve armed', s: (tok.sueloBps / 100) + '% of each sale backs a redeemable floor' });
  items.push({ t: 'Rug-proof liquidity lock ready', s: 'The factory holds the LP, not you' });
  if (tok.fundadorPct) items.push({ t: 'Founder vesting set', s: tok.fundadorPct + '% released linearly, on chain' });
  if (tok.antibot) items.push({ t: 'Launch guard', s: 'First 24 h protected from snipers' });
  items.push({ t: 'Ecosystem fee routing connected', s: '0.5% on sells, split to owners and staking' });
  const iV = items.length;
  items.push({ t: 'Source verified on BscScan', s: 'Publishing and matching bytecode' });

  const d = document.createElement('div'); d.id = 'lp-wiz'; d.className = 'lp-wiz-bg';
  d.innerHTML = `<div class="lp-wiz">
    <div class="lp-val-head">
      <div class="lp-tcard__logo" style="width:46px;height:46px;font-size:18px;border-radius:11px">${tok.logo ? `<img src="${esc(tok.logo)}" alt="">` : esc((tok.simbolo || '?')[0].toUpperCase())}</div>
      <div><div class="lp-val-h">${esc(tok.nombre)} <span>(${esc(tok.simbolo)})</span></div><div class="lp-val-sub">Created on BNB Smart Chain</div></div>
    </div>
    <div class="lp-wiz-t" style="font-size:20px;margin-top:14px">Activate and verify your coin</div>
    <div class="lp-wiz-s">One tap writes it on chain and publishes its verified source. This is what a serious buyer checks first.</div>
    <div class="lp-typebox"><div class="lp-type-lab">Contract address</div><div class="lp-type-line"><span class="lp-type-txt" id="lp-type"></span><span class="lp-type-cur"></span></div></div>
    <div class="lp-val" id="lp-val">${items.map((it, i) => `<div class="lp-val-item" id="val-${i}"><div class="lp-val-ic">${i + 1}</div><div class="lp-val-tx"><b>${esc(it.t)}</b><span>${esc(it.s)}</span></div></div>`).join('')}</div>
    <div class="lp-wiz-acts"><button class="lp-b" id="val-go" type="button">Activate and verify</button></div>
    <div class="lp-wiz-msg" id="wz-msg"></div>
  </div>`;
  document.body.appendChild(d);

  const setIc = (i, html) => { const e = document.querySelector(`#val-${i} .lp-val-ic`); if (e) e.innerHTML = html; };
  const cls = (i, c) => { const e = $('val-' + i); if (e) e.className = 'lp-val-item ' + c; };
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const SP = '<span class="sp"></span>';

  $('val-go').onclick = async () => {
    const go = $('val-go'); go.disabled = true; go.textContent = 'Activating…';
    const verifP = tok.demo ? Promise.resolve('ya') : gb.verificar(tok.address).catch(() => 'error');
    // Efecto maquina de escribir: el contrato se va escribiendo durante toda la validacion.
    (() => { const full = tok.address, te = $('lp-type'), cur = d.querySelector('.lp-type-cur'); let ci = 0; const tm = setInterval(() => { if (!$('lp-type')) return clearInterval(tm); if (ci >= full.length) { clearInterval(tm); if (cur) cur.style.display = 'none'; return; } te.textContent = full.slice(0, ++ci); }, 90); })();
    for (let i = 0; i < iV; i++) {
      cls(i, 'act'); setIc(i, SP);
      await wait(540 + Math.random() * 260);
      cls(i, 'done'); setIc(i, ICO_CHECK);
    }
    cls(iV, 'act'); setIc(iV, SP);
    go.textContent = 'Continue'; go.disabled = false;
    go.onclick = () => { wizCerrar(); siguiente(); };
    const r = await verifP;
    if (r === 'ok' || r === 'ya') { cls(iV, 'done'); setIc(iV, ICO_CHECK); }
    else {
      cls(iV, 'warn'); setIc(iV, '!');
      const sp = document.querySelector(`#val-${iV} .lp-val-tx span`);
      if (sp) sp.textContent = r === 'pendiente' ? 'Still compiling on BscScan, it will appear shortly.' : 'Verification will finish on its own shortly.';
      try { console.warn('[launchpad verif]', r); } catch (_) {}
    }
  };
}

/* ───────── Liquidez (se ofrece justo despues de crear) ───────── */
function preguntarLiquidez(tok) {
  const prev = $('lp-wiz'); if (prev) prev.remove();
  const bsc = 'https://bscscan.com/address/' + tok.address + '#code';
  const lab = 'font-family:var(--mono);font-size:10.5px;letter-spacing:1px;text-transform:uppercase;color:var(--ink-3)';
  let monId = 'BNB', cand = 12;
  const d = document.createElement('div'); d.id = 'lp-wiz'; d.className = 'lp-wiz-bg';
  d.innerHTML = `<div class="lp-wiz">
    <div class="lp-tcard">
      <span class="lp-live-pill"><i></i>Live</span>
      <div class="lp-tcard__logo">${tok.logo ? `<img src="${esc(tok.logo)}" alt="">` : esc((tok.simbolo || tok.nombre || '?')[0].toUpperCase())}</div>
      <div class="lp-tcard__id">
        <div class="lp-tcard__name">${esc(tok.nombre)} <span>(${esc(tok.simbolo)})</span></div>
        <button class="lp-addr-full" id="lp-copiar" type="button" title="Copy contract"><span class="lp-addr-txt">${esc(tok.address)}</span>${ICO_COPY}</button>
        <div class="lp-tcard__meta"><span class="lp-net">${ICO_BNB}BNB Smart Chain</span><a class="lp-codelink" href="${bsc}" target="_blank" rel="noopener">${ICO_CODE} View code</a></div>
      </div>
    </div>
    <p class="lp-live-note">Your coin exists on BNB Smart Chain. Add liquidity so anyone can buy it now, or do it later from your panel.</p>
    <button class="lp-dl" id="lp-tokenomic" type="button">${ICO_DL}<div><b>Download tokenomics</b><span>Technical sheet of your coin, ready for your BscScan logo and info request.</span></div></button>
    <div class="lp-wiz-b">
      <div class="lp-lab" style="${lab};margin:0 0 7px">Coins you put in the pool</div>
      <input type="text" inputmode="numeric" id="lq-tok" placeholder="${num(tok.supply / 2, 0)}" autocomplete="off">
      <div class="lp-lab" style="${lab};margin:12px 0 7px">Liquidity you add</div>
      <div class="lp-liq-row"><input type="text" inputmode="decimal" id="lq-cant" placeholder="0.00" autocomplete="off">
        <div class="lp-sel" id="lq-sel"><button type="button" class="lp-sel__btn" id="lq-sel-b"><span class="lp-sel__t" id="lq-sel-t">BNB</span><svg width="12" height="12" viewBox="0 0 14 14"><use href="#chev"/></svg></button>
        <div class="lp-sel__menu" id="lq-sel-m">${LIQUIDEZ.map((m) => `<button type="button" data-id="${m.id}" class="${m.id === 'BNB' ? 'on' : ''}">${m.simbolo}</button>`).join('')}</div></div>
      </div>
      <div class="lp-lab" style="${lab};margin:12px 0 7px">Locked for</div>
      <div class="lp-ops cuatro" id="lq-cand">${REGLAS.candadoMeses.map((v, i) => `<button type="button" class="lp-op ${i === 1 ? 'on' : ''}" data-v="${v}"><b>${v === 0 ? 'Forever' : v + ' mo'}</b><span>${v === 0 ? 'max trust' : v >= 12 ? 'trusted' : 'minimum'}</span></button>`).join('')}</div>
      <div class="lp-ratio" id="lq-ratio">Starting price appears here when you fill both amounts.</div>
    </div>
    <div class="lp-wiz-acts"><button class="lp-b gris" id="lq-no" type="button">Later</button><button class="lp-b" id="lq-si" type="button">Launch</button></div>
    <div class="lp-wiz-msg" id="wz-msg"></div>
  </div>`;
  document.body.appendChild(d);
  const ratio = () => {
    const t = Number($('lq-tok').value.replace(/[^0-9.]/g, '')) || 0, c = Number($('lq-cant').value.replace(/[^0-9.]/g, '')) || 0;
    const r = $('lq-ratio');
    if (!(t > 0 && c > 0)) { r.innerHTML = 'Starting price appears here when you fill both amounts.'; return; }
    r.innerHTML = `Starting price: <b>1 ${esc(tok.simbolo)} = ${(c / t).toPrecision(4)} ${monId}</b> · locked ${cand === 0 ? 'forever' : cand + ' months'}. You never hold the LP: the contract does.`;
  };
  ['lq-tok', 'lq-cant'].forEach((id) => $(id).oninput = ratio);
  const selM = $('lq-sel-m');
  $('lq-sel-b').onclick = (e) => { e.stopPropagation(); selM.classList.toggle('open'); };
  d.addEventListener('click', (e) => { if (!e.target.closest('#lq-sel')) selM.classList.remove('open'); });
  selM.querySelectorAll('button').forEach((b) => b.onclick = () => { monId = b.dataset.id; $('lq-sel-t').textContent = b.textContent; selM.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); selM.classList.remove('open'); ratio(); });
  document.querySelectorAll('#lq-cand .lp-op').forEach((b) => b.onclick = () => { document.querySelectorAll('#lq-cand .lp-op').forEach((x) => x.classList.remove('on')); b.classList.add('on'); cand = Number(b.dataset.v); ratio(); });
  $('lp-copiar').onclick = () => { try { navigator.clipboard.writeText(tok.address); const c = $('lp-copiar'); c.classList.add('copied'); setTimeout(() => c.classList.remove('copied'), 1400); } catch (_) {} };
  $('lp-tokenomic').onclick = () => bajarTokenomics(tok, $('lp-tokenomic'));
  $('lq-no').onclick = () => { wizCerrar(); pintarPanel(tok); };
  $('lq-si').onclick = async () => {
    const cTok = Number($('lq-tok').value.replace(/[^0-9.]/g, '')) || 0;
    const cQuote = Number($('lq-cant').value.replace(/[^0-9.]/g, '')) || 0;
    if (!(cTok > 0)) { wmsg('How many coins go into the pool?'); return; }
    if (!(cQuote > 0)) { wmsg('How much liquidity do you add?'); return; }
    if (tok.demo) { wmsg('This is a demo coin.'); return; }
    modalBusy('Launching the pool', `Confirm the signatures in your wallet. You grant permission over your <b>${esc(tok.simbolo)}</b>${monId === 'USDT' ? ' and USDT' : ''}, then the pool is created with the liquidity locked ${cand === 0 ? 'forever' : 'for ' + cand + ' months'}.`);
    try {
      await gb.abrirPool({ token: tok.address, cantTok: gb.parseEther(cTok), quoteId: monId, cantQuote: gb.parseEther(cQuote), candadoMeses: cand });
      modalCerrar();
      // Pool confirmada: cerrar esta ventana (antes se quedaba abierta encima del panel)
      // y recargar el panel desde la cadena con logo y redes de Firestore.
      wizCerrar();
      await cargarToken(tok.address);
    } catch (e) {
      modalCerrar();
      if (esRechazo(e)) { wmsg('You cancelled a signature.'); return; }
      await modal('Could not launch the pool', errTxt(e));
      // Si la transaccion salio pero no se confirmo a tiempo, el panel la mostrara al leer la cadena.
      wizCerrar();
      await cargarToken(tok.address);
    }
  };
}

/* ───────── Panel del creador ───────── */
function pintarPanel(t) {
  const host = $(APP); if (!host) return;
  const pool = t.pool || null;
  const precio = pool ? pool.liquidez / pool.tokens : 0;
  const quemado = t.quemado || 0;
  const suelo = t.suelo ? (t.reservaSuelo || 0) / Math.max(1, t.supply - quemado) : 0;
  const mon = pool ? pool.moneda : 'BNB';
  const desbloqueo = pool ? (pool.desbloqueoTs !== undefined ? pool.desbloqueoTs : (pool.candadoMeses === 0 ? null : pool.creadoEn + pool.candadoMeses * 30 * 86400000)) : null;
  const vestFin = t.vestFinTs || (t.creadoEn + (t.vestingMeses || 0) * 30 * 86400000);
  const vestPct = t.vestPct != null ? t.vestPct : (t.fundadorPct ? Math.min(100, Math.max(0, (Date.now() - t.creadoEn) / (vestFin - t.creadoEn) * 100)) : 0);
  const fundadorTot = t.vestTotalCoins != null ? t.vestTotalCoins : t.supply * (t.fundadorPct || 0) / 100;
  const widgetUrl = `${location.origin}${location.pathname.replace(/launchpad\.html.*$/, '')}widget.html?token=${t.address}`;
  const cuenta = (wallet.cuentaActual() || '').toLowerCase();
  const esAdmin = t.demo || (t.creador && t.creador.toLowerCase() === cuenta);
  const txs = t.txs || txsDemo(t);
  // Precio ACTUAL = spot de reservas (rQuote/rTok), que es lo que devuelve precio() del contrato.
  // NO el precio medio de ejecucion del ultimo trade: en una curva ese va por debajo del spot y hacia
  // ver la moneda en rojo y con una caida falsa aunque acabaras de comprar y subir el precio.
  const precioAhora = pool ? precio : 0;
  const vol24 = txs.filter((x) => Date.now() - x.tiempo < 86400000).reduce((a, x) => a + x.valor, 0);
  // Cambio 24h = (spot actual / precio de referencia - 1). Referencia = precio de hace 24h (ultimo trade
  // anterior a la ventana); si la moneda es mas nueva que 24h, el precio de lanzamiento (PoolAbierto);
  // si no hay nada con que comparar, el propio spot (sin movimiento = 0%, no se inventa un 100%).
  const cambio24 = (() => {
    if (!pool) return null;
    const dentro = txs.filter((x) => Date.now() - x.tiempo < 86400000 && x.precio > 0);
    const fuera = txs.filter((x) => Date.now() - x.tiempo >= 86400000 && x.precio > 0);
    const vieja = dentro.length ? dentro[dentro.length - 1] : null;
    const ref = fuera.length ? fuera[0].precio
              : (t.apertura && t.apertura.precio > 0 ? t.apertura.precio
              : (vieja ? (vieja.ejec > 0 ? vieja.ejec : vieja.precio) : precio));
    return ref > 0 ? (precio / ref - 1) * 100 : 0;
  })();
  // Mostrar el panel en USDT (lo que quiere ver un creador), aunque el par sea BNB. Si el par ya es
  // USDT la tasa es 1; si es BNB se usa la tasa de CoinGecko. Sin tasa (red caida), se cae a la
  // moneda del par de forma honesta. La tasa no toca ninguna transaccion, solo la pantalla.
  const tasa = !pool ? 0 : (mon === 'USDT' ? 1 : (t.bnbUsd > 0 ? t.bnbUsd : 0));
  const hayUSD = tasa > 0;
  const kU = hayUSD ? tasa : 1;
  const precioU = precioAhora * kU, mcapU = precioU * t.supply, liqU = pool ? pool.liquidez * kU : 0, vol24U = vol24 * kU, sueloU = suelo * kU;
  // Formato de dinero: USD con "$" cuando hay tasa; en la moneda del par solo si hay pool y la red
  // de precios fallo; "$0" cuando aun no hay pool. (small = numero chico, con subindice fmtP.)
  const fmtMoney = (v, small) => { const b = small ? (v > 0 ? fmtP(v) : '0') : dineroC(v); return hayUSD ? '$' + b : (pool ? b + ' ' + mon : '$' + b); };
  // Precio grande en USD, y debajo el precio real del par (BNB) como en los exploradores.
  const precioBig = fmtMoney(precioU, true);
  const precioNat = pool ? (hayUSD && mon !== 'USDT' ? fmtP(precioAhora) + ' ' + mon : '') : 'no pool';
  // Porcentaje 24h listo para valores grandes: estas monedas pueden subir 400%, 10,000%, 1,000,000%.
  const fmtPct = (p) => p == null ? '--' : (Math.abs(p) >= 1000 ? (p >= 0 ? '+' : '') + Math.round(p).toLocaleString('en-US') + '%' : (p >= 0 ? '+' : '') + p.toFixed(2) + '%');
  const cambioTxt = fmtPct(cambio24);
  const cambioCls = cambio24 == null ? '' : cambio24 >= 0 ? 'up' : 'down';
  // Holders: distintas wallets vistas en las operaciones, con minimo 1 (el creador tiene el supply).
  const holders = Math.max(1, new Set(txs.map((x) => x.wallet).filter(Boolean)).size);
  // Mientras el historial de la cadena aun no llego, el 24h, el volumen y los holders dependen de el:
  // no se pinta un "0" ni un "+0.00%" falso, se pinta un indicador de carga que se reemplaza al llegar.
  const histLoad = pool && !t.demo && !t.histListo;
  const cargando = '<span class="lp-mini-load" aria-label="loading"></span>';
  host.innerHTML = `
    <button class="lp-volver" id="lp-volver" type="button">‹ Launchpad</button>
    <div class="lp-panel">
      <div class="lp-top">
        <div class="lp-id">
          <div class="lp-id-cap">
            <div class="lp-logo-wrap">${logoPrev(t, 'lp-logo-prev')}<span class="lp-logo-chain" title="BNB Smart Chain">${ICO_BNB}</span></div>
            <div class="lp-id-main"><div class="lp-nom">${esc(t.nombre)} <small>(${esc(t.simbolo)})</small></div><button class="lp-dir" id="lp-copiar" type="button" title="Copy contract">${corto(t.address)} ${ICO_COPY}</button></div>
            <div class="lp-id-price"><b class="lp-px ${cambioCls}">${precioBig}</b>${precioNat ? `<span class="lp-px-nat">${precioNat}</span>` : ''}</div>
          </div>
          <div class="lp-id-row">
            <div class="lp-id-soc-cap">${redesControl(t, esAdmin) || '<span class="lp-soc-empty">No links yet</span>'}</div>
            <div class="lp-24h-cap"><span class="lp-24h-l">24h Change</span><b class="${histLoad ? '' : cambioCls}">${histLoad ? cargando : cambioTxt}</b></div>
          </div>
        </div>
        <div class="lp-stats">
          <div class="lp-stat"><i>Market cap</i><b class="oro">${pool ? fmtMoney(mcapU) : '$0'}</b></div>
          <div class="lp-stat"><i>Real liquidity</i><b class="verde">${pool ? fmtMoney(liqU) : 'No pool'}</b></div>
          <div class="lp-stat"><i>24h volume</i><b>${!pool ? '$0' : (histLoad ? cargando : fmtMoney(vol24U))}</b></div>
          <div class="lp-stat"><i>Floor price</i><b>${t.suelo ? (sueloU > 0 ? fmtMoney(sueloU, true) : fmtMoney(0)) : 'off'}</b></div>
          <div class="lp-stat"><i>Supply</i><b title="${num(t.supply, 0)}">${numC(t.supply)}</b></div>
          <div class="lp-stat"><i>Burned</i><b title="${num(quemado, 0)}">${quemado ? numC(quemado) : '0'}</b></div>
          <div class="lp-stat"><i>Holders</i><b>${histLoad ? cargando : num(holders, 0)}</b></div>
          <div class="lp-stat"><i>Contract</i><b id="lp-verif-tile">…</b></div>
        </div>
      </div>
      <div class="lp-main">
        <div class="lp-card lp-chart-card">
          <div class="lp-chart-tabs"><button data-r="1m">1m</button><button data-r="5m">5m</button><button data-r="15m">15m</button><button class="on" data-r="1h">1h</button><button data-r="4h">4h</button><button data-r="1d">1d</button></div>
          <div class="lp-chart"><div id="lp-cv"></div>${pool && !t.demo ? '' : '<div class="lp-chart-vacio">The chart appears as soon as your pool has its first trades.<br>Every candle is read from the chain, nothing else.</div>'}</div>
        </div>
        <div class="lp-card lp-txs">
          <div class="lp-txs-head"><h4>Trades</h4>
            <div class="lp-filtro" id="lp-filtro"><button type="button" id="lp-filtro-b">Latest <svg width="10" height="10" viewBox="0 0 14 14"><use href="#chev"/></svg></button>
              <div class="lp-filtro-m" id="lp-filtro-m">
                <button type="button" data-f="latest">Latest</button><button type="button" data-f="buys">Buys only</button><button type="button" data-f="sells">Sells only</button><button type="button" data-f="bigbuys">Largest buys</button><button type="button" data-f="bigsells">Largest sells</button>
              </div></div></div>
          <div class="lp-tabla" id="lp-tabla"></div>
        </div>
      </div>
      <div class="lp-side">
        ${pool && !t.demo ? `<div class="sw-box lp-swbox" id="lp-swap-host"><div class="wg-msg">Loading the swap…</div></div>`
          : `<div class="lp-card"><h4>Swap</h4>
          <p style="font-size:12.5px;line-height:1.5;color:var(--ink-3);margin:0 0 ${(t.demo || esAdmin) ? '10px' : '0'}">${t.demo ? 'The live swap to buy and sell this coin shows here once it is a real deployed coin.' : (esAdmin ? 'This coin has no pool yet, so it cannot be traded. Add liquidity to open trading for everyone.' : 'This coin has no pool yet. Trading opens when the creator adds liquidity.')}</p>
          ${!t.demo && esAdmin ? `<button class="lp-b" id="lp-add" type="button">Add liquidity</button>` : ''}
        </div>`}
        ${t.suelo ? `<div class="lp-card"><h4>Floor reserve</h4>
          <div class="lp-kv"><span>Reserve</span><b>${num(t.reservaSuelo || 0, 5)} ${mon}</b></div>
          <div class="lp-kv"><span>Feeds from sales</span><b class="oro">${t.sueloBps / 100}%</b></div>
          <div class="lp-kv"><span>Floor per coin</span><b>${suelo > 0 ? fmtP(suelo) + ' ' + mon : '0 ' + mon}</b></div>
          <button class="lp-b gris" id="lp-redeem" type="button" ${suelo > 0 ? '' : 'disabled'}>Redeem</button></div>` : ''}
        ${t.fundadorPct ? `<div class="lp-card"><h4>Founder lock</h4>
          <div class="lp-kv"><span>Founder share</span><b>${num(fundadorTot, 0)} ${esc(t.simbolo)}</b></div>
          <div class="lp-bar"><i style="width:${vestPct.toFixed(1)}%"></i></div>
          <div class="lp-kv"><span>Released</span><b class="oro">${vestPct.toFixed(1)}%</b></div>
          <div class="lp-kv"><span>Fully released</span><b>${new Date(vestFin).toLocaleDateString('en-GB')}</b></div>
          ${esAdmin ? `<button class="lp-b gris" id="lp-claim" type="button" ${vestPct > 0 ? '' : 'disabled'}>Claim</button>` : ''}</div>` : ''}
        ${esAdmin ? `<div class="lp-card"><h4>Creator tools</h4>
          <div class="lp-kv"><span>Burn coins</span><b>from your wallet</b></div>
          <button class="lp-b gris" id="lp-burn" type="button">Burn</button>
          <div class="lp-kv" style="margin-top:8px"><span>Photos and links</span><b>public page</b></div>
          <button class="lp-b gris" id="lp-fotos" type="button">Edit profile</button>
          <div class="lp-kv" style="margin-top:8px"><span>Tokenomics</span><b>PDF for BscScan</b></div>
          <button class="lp-b gris" id="lp-tokenomic-p" type="button">Download tokenomics</button>
          <div class="lp-kv" style="margin-top:8px"><span>Hide from my panel</span><b>stays public</b></div>
          <button class="lp-b gris rojo" id="lp-ocultar" type="button">Hide</button>
          ${pool ? `<div class="lp-kv" style="margin-top:8px"><span>Liquidity lock</span><b>${desbloqueo ? (Date.now() > desbloqueo ? 'unlocked' : 'until ' + new Date(desbloqueo).toLocaleDateString('en-GB')) : 'forever'}</b></div>
          <button class="lp-b gris" id="lp-ret" ${desbloqueo && Date.now() > desbloqueo ? '' : 'disabled'} type="button">${desbloqueo && Date.now() > desbloqueo ? 'Withdraw liquidity' : 'Locked'}</button>` : ''}</div>` : ''}
        <div class="lp-card"><h4>Get listed</h4>
          <p style="font-size:12.5px;line-height:1.5;color:var(--ink-3);margin:0 0 2px">Show your logo on Trust Wallet, MetaMask and CoinGecko, and stay clear of automatic scam flags.</p>
          <button class="lp-b gris" id="lp-listar" type="button">Open the guide</button></div>
        <div class="lp-card"><h4>Embed our swap on your site</h4>
          <div class="lp-widget-prev" id="lp-wprev" role="button" tabindex="0" title="Open the live swap" style="cursor:pointer">
            <div class="wp-top">${logoPrev(t, 'lp-logo-prev')}<b>Buy ${esc(t.simbolo)}</b></div>
            <div class="wp-box"><div class="wp-in"><span>You pay</span><b>BNB</b></div><div class="wp-in"><span>You get</span><b>${esc(t.simbolo)}</b></div><div class="wp-btn">Open swap</div></div>
            <div class="wp-marca"><img src="../../assets/img/cco-full.webp" alt="DecFreedom"></div>
          </div>
          <div class="lp-code" id="lp-code">&lt;iframe src="${esc(widgetUrl)}" width="360" height="520" style="border:0;border-radius:16px" loading="lazy"&gt;&lt;/iframe&gt;</div>
          <div style="display:flex;gap:8px;margin-top:8px"><button class="lp-b gris" id="lp-copy-w" type="button" style="flex:1;min-width:0;padding:0 8px">Copy code</button><button class="lp-b gris" id="lp-instr" type="button" style="flex:1;min-width:0;padding:0 8px">Instructions</button></div>
        </div>
      </div>
    </div>`;
  /* Tabla de operaciones con filtro */
  let filtro = 'latest';
  const pintarTabla = () => {
    let l = txs.slice();
    if (filtro === 'buys') l = l.filter((x) => x.compra); if (filtro === 'sells') l = l.filter((x) => !x.compra);
    if (filtro === 'bigbuys') l = l.filter((x) => x.compra).sort((a, b) => b.valor - a.valor);
    if (filtro === 'bigsells') l = l.filter((x) => !x.compra).sort((a, b) => b.valor - a.valor);
    const c = $('lp-tabla'); if (!c) return;
    if (!l.length) { c.innerHTML = `<div class="lp-vacio">No trades yet. They appear here the moment someone buys or sells.</div>`; return; }
    c.innerHTML = `<div class="lp-tr lp-th"><span>Type</span><span>Amount ${esc(t.simbolo)}</span><span>Value ${mon}</span><span>Price ${mon}</span><span>Wallet</span><span>When</span></div>` +
      l.slice(0, 60).map((x) => `<div class="lp-tr ${x.compra ? 'buy' : 'sell'}"><span class="lp-tipo"><i></i>${x.compra ? 'BUY' : 'SELL'}</span><span>${numA(x.cantidad)}</span><span>${fmtP(x.valor)}</span><span>${fmtP(x.precio)}</span><span class="lp-w">${esc(x.wallet)}</span><span class="lp-t">${hace(x.tiempo)}</span></div>`).join('');
  };
  pintarTabla();
  const fm = $('lp-filtro-m'), fb = $('lp-filtro-b');
  fb.onclick = (e) => { e.stopPropagation(); fm.classList.toggle('open'); };
  document.addEventListener('click', () => fm && fm.classList.remove('open'), { once: true });
  fm.querySelectorAll('button').forEach((b) => b.onclick = () => { filtro = b.dataset.f; fb.innerHTML = b.textContent + ' <svg width="10" height="10" viewBox="0 0 14 14"><use href="#chev"/></svg>'; fm.classList.remove('open'); pintarTabla(); });
  if ($('lp-redeem')) $('lp-redeem').onclick = () => accionRedimir(t);
  if ($('lp-burn')) $('lp-burn').onclick = () => accionQuemar(t);
  if ($('lp-fotos')) $('lp-fotos').onclick = () => abrirEditorMoneda(t, () => cargarToken(t.address));
  if ($('lp-redes-edit')) $('lp-redes-edit').onclick = () => abrirEditorMoneda(t, () => cargarToken(t.address));
  if ($('lp-tokenomic-p')) $('lp-tokenomic-p').onclick = () => bajarTokenomics(t, $('lp-tokenomic-p'));
  if ($('lp-ocultar')) $('lp-ocultar').onclick = async () => { if (await ocultarToken(t)) { history.replaceState(null, '', location.pathname); pintarPortada(); } };
  $('lp-volver').onclick = () => { history.replaceState(null, '', location.pathname); pintarPortada(); };
  $('lp-copiar').onclick = () => { try { navigator.clipboard.writeText(t.address); $('lp-copiar').innerHTML = 'copied ' + ICO_COPY; setTimeout(() => { $('lp-copiar').innerHTML = corto(t.address) + ' ' + ICO_COPY; }, 1500); } catch (_) {} };
  $('lp-copy-w').onclick = () => { try { navigator.clipboard.writeText($('lp-code').textContent); $('lp-copy-w').textContent = 'Copied'; setTimeout(() => { $('lp-copy-w').textContent = 'Copy code'; }, 1500); } catch (_) {} };
  if ($('lp-instr')) $('lp-instr').onclick = () => abrirGuiaWidget();
  if ($('lp-wprev')) { const abrirSwap = () => { try { window.open(widgetUrl, '_blank', 'noopener'); } catch (_) {} }; $('lp-wprev').onclick = abrirSwap; $('lp-wprev').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abrirSwap(); } }; }
  if ($('lp-listar')) $('lp-listar').onclick = () => abrirGuiaListado();
  if ($('lp-add')) $('lp-add').onclick = () => preguntarLiquidez(t);
  if ($('lp-ret')) $('lp-ret').onclick = () => accionRetirar(t);
  if ($('lp-claim')) $('lp-claim').onclick = () => accionReclamar(t);
  document.querySelectorAll('.lp-chart-tabs button').forEach((b) => b.onclick = () => { document.querySelectorAll('.lp-chart-tabs button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); pintarGrafica(t, b.dataset.r); });
  pintarGrafica(t, '1h');
  if (t.demo) { const vt = $('lp-verif-tile'); if (vt) vt.innerHTML = '<span style="display:inline-flex;align-items:center;gap:5px;color:var(--verde);font-size:13.5px">' + ICO_CHECK + ' Verified</span>'; } else if (t.address) pintarVerif(t.address);
  // Par en BNB sin tasa todavia (p. ej. panel abierto al vuelo): traer BNB->USDT y repintar en USDT.
  if (pool && mon === 'BNB' && !(t.bnbUsd > 0)) gb.precioBNBUSDT().then((v) => { if (v > 0) { t.bnbUsd = v; pintarPanel(t); } }).catch(() => {});
  // Swap real de la moneda, montado inline (sin iframe, sin capsula) donde antes iba Liquidity.
  if (_swapActual) { try { _swapActual.destruir(); } catch (_) {} _swapActual = null; }
  if (pool && !t.demo && $('lp-swap-host')) _swapActual = montarSwap($('lp-swap-host'), t.address, { datos: { nombre: t.nombre, simbolo: t.simbolo, moneda: mon, pool: t.pool }, logo: t.logo, modal, modalBusy, modalCerrar, recargarPanel: () => recargarPanel(t.address) });
}

/* Estado de verificacion en BscScan: badge verde con enlace, o boton para verificar
   (sirve tanto para monedas nuevas como para las creadas antes de esta funcion). */
/* En el panel la verificacion es solo un sello de lectura (verde con enlace si esta
   verificada). La ACCION de verificar vive en el paso de validacion al crear la moneda. */
async function pintarVerif(addr) {
  const el = $('lp-verif-tile'); if (!el) return;
  const ok = await gb.verificado(addr).catch(() => false);
  const est = 'display:inline-flex;align-items:center;gap:5px;text-decoration:none;font-size:13.5px';
  el.innerHTML = ok
    ? `<a href="https://bscscan.com/address/${addr}#code" target="_blank" rel="noopener" style="${est};color:var(--verde)">${ICO_CHECK} Verified</a>`
    : `<a href="https://bscscan.com/address/${addr}#code" target="_blank" rel="noopener" style="${est};color:var(--ink-3)">Not verified</a>`;
}

/* ───────── Acciones del panel (firman contra el contrato) ───────── */
async function _tras(t, titulo, fn) {
  modalBusy(titulo, 'Confirm in your wallet.');
  try { await fn(); modalCerrar(); await cargarToken(t.address); }
  catch (e) { modalCerrar(); if (esRechazo(e)) await modal('Cancelled', 'You cancelled the signature. Nothing changed.'); else await modal('Could not complete', errTxt(e)); }
}
async function accionRetirar(t) {
  if (t.demo) return modal('Demo', 'This is a demo coin.');
  const ok = await modal('Withdraw liquidity', `The lock is over. Your pooled coins and <b>${num((t.pool && t.pool.liquidez) || 0, 4)} ${t.pool ? t.pool.moneda : 'BNB'}</b> go back to your wallet and the pool closes.`, { ok: 'Withdraw', cancel: 'Cancel' });
  if (!ok) return; _tras(t, 'Withdrawing liquidity', () => gb.retirarLiquidez(t.address));
}
async function accionReclamar(t) {
  if (t.demo) return modal('Demo', 'This is a demo coin.');
  const ok = await modal('Claim released coins', `You claim the part of your founder allocation already released: <b>${num(t.reclamable || 0, 4)} ${esc(t.simbolo)}</b>.`, { ok: 'Claim', cancel: 'Cancel' });
  if (!ok) return; _tras(t, 'Claiming your coins', () => gb.reclamarGoteo(t.address));
}
async function accionRedimir(t) {
  if (t.demo) return modal('Demo', 'This is a demo coin.');
  const cuenta = wallet.cuentaActual();
  if (!cuenta) { await modal('Connect your wallet', 'Connect to redeem.'); return; }
  let saldo = 0; try { saldo = Number(gb.fmtEther(await gb.saldoToken(t.address, cuenta))); } catch (_) {}
  if (!(saldo > 0)) { await modal('No coins to redeem', `You do not hold any ${esc(t.simbolo)}.`); return; }
  const floor = t.supply > 0 ? (t.reservaSuelo || 0) / t.supply : 0;
  const cant = await pedirCantidad({ titulo: 'Redeem at the floor', cuerpo: `Burn ${esc(t.simbolo)} and receive its share of the reserve (~${fmtP(floor)} ${t.pool ? t.pool.moneda : 'BNB'} per coin). The coins you redeem are destroyed.`, max: saldo, sufijo: t.simbolo, ok: 'Redeem' });
  if (cant == null) return;
  _tras(t, 'Redeeming at the floor', () => gb.redimir(t.address, gb.parseEther(cant)));
}
async function accionQuemar(t) {
  if (t.demo) return modal('Demo', 'This is a demo coin.');
  const cuenta = wallet.cuentaActual();
  let saldo = 0; try { saldo = Number(gb.fmtEther(await gb.saldoToken(t.address, cuenta))); } catch (_) {}
  if (!(saldo > 0)) { await modal('Nothing to burn', `You do not hold any ${esc(t.simbolo)}.`); return; }
  const cant = await pedirCantidad({ titulo: 'Burn coins', cuerpo: `Permanently destroy ${esc(t.simbolo)} from your wallet. This lowers the supply and raises the floor per coin. There is no refund.`, max: saldo, sufijo: t.simbolo, ok: 'Burn' });
  if (cant == null) return;
  _tras(t, 'Burning coins', () => gb.quemar(t.address, gb.parseEther(cant)));
}

/* Milisegundos por vela segun la temporalidad elegida. */
function bucketMs(rango) {
  return rango === '1d' ? 86400000 : rango === '4h' ? 14400000 : rango === '15m' ? 900000 : rango === '5m' ? 300000 : rango === '1m' ? 60000 : 3600000;
}
/* Velas reales a partir de las operaciones (eventos Compra/Venta), agrupadas por tiempo. El precio
   de cada punto es el SPOT del evento (precio() del contrato), no el medio de ejecucion. La serie
   arranca en el precio de LANZAMIENTO (PoolAbierto): asi una sola compra ya pinta una vela con
   cuerpo que sube del lanzamiento al spot, no solo una barra de volumen. */
function velasDeOps(ops, rango, apertura) {
  const l = (ops || []).filter((o) => o.precio > 0 && o.tiempo > 0).slice().sort((a, b) => a.tiempo - b.tiempo);
  const bucket = bucketMs(rango);
  const apP = apertura && apertura.precio > 0 ? apertura.precio : null;
  const apT = apertura && apertura.t > 0 ? apertura.t : null;
  if (!l.length) return apP != null ? [{ t: apT || (Math.floor(Date.now() / 1000) - 3600), o: apP, h: apP, l: apP, c: apP, v: 0 }] : [];
  // La primera vela abre en el precio de LANZAMIENTO: en una curva el precio no se mueve sin trades,
  // asi que la primera compra pinta una vela con cuerpo que sube del lanzamiento al spot.
  const velas = []; let cur = null, prevClose = apP;
  for (const o of l) {
    const k = Math.floor(o.tiempo / bucket);
    if (!cur || cur.k !== k) {
      if (cur) { velas.push(cur); prevClose = cur.c; }
      // Sin lanzamiento, la primera vela abre en el precio MEDIO de ejecucion (lo pagado): en una compra
      // va por debajo del spot, asi que la vela tiene cuerpo verde aunque sea la unica operacion.
      const ap = prevClose != null ? prevClose : (o.ejec > 0 ? o.ejec : o.precio);
      cur = { k, t: Math.floor(k * bucket / 1000), o: ap, h: Math.max(ap, o.precio), l: Math.min(ap, o.precio), c: o.precio, v: o.valor || 0 };
    } else { cur.h = Math.max(cur.h, o.precio); cur.l = Math.min(cur.l, o.precio); cur.c = o.precio; cur.v += o.valor || 0; }
  }
  if (cur) velas.push(cur);
  return velas.slice(-240);
}
/* Grafica REAL de velas con lightweight-charts (la libreria de la propia TradingView, vendorizada
   en el modulo). Se alimenta del OHLC real de los eventos on-chain (velasDeOps). Mismos datos que
   antes, pero render profesional: ejes de tiempo y precio, crosshair, zoom. */
// Ceros en subindice Unicode (₀₁₂…) para el eje de precio, igual que fmtP usa <sub> en el panel.
function subCeros(n) { let r = ''; for (const ch of String(n)) r += String.fromCharCode(0x2080 + (ch.charCodeAt(0) - 48)); return r; }
let _chart = null, _serie = null, _vol = null, _chartCont = null, _lineaSuelo = null, _ro = null;
function destruirGrafica() { if (_ro) { try { _ro.disconnect(); } catch (_) {} _ro = null; } if (_chart) { try { _chart.remove(); } catch (_) {} } _chart = null; _serie = null; _vol = null; _chartCont = null; _lineaSuelo = null; }
function pintarGrafica(t, rango) {
  const cont = $('lp-cv'); if (!cont) return;
  // El demo NO inventa velas: muestra el estado vacio igual que una moneda sin operaciones.
  let velas = t.demo ? [] : velasDeOps(t.txs, rango, t.apertura);
  if (!velas.length) {
    if (t.demo) { destruirGrafica(); return; }
    // Pool sin operaciones aun: una vela plana en el precio de lanzamiento (dato real), o en el spot
    // de reservas si la apertura todavia no llego. Las velas reales llegan con la primera compra.
    const p0 = (t.apertura && t.apertura.precio > 0) ? t.apertura.precio : (t.pool ? ((t.pool.liquidez && t.pool.tokens) ? t.pool.liquidez / t.pool.tokens : 0) : 0);
    if (!(p0 > 0)) { destruirGrafica(); return; }
    const t0 = (t.apertura && t.apertura.t) ? t.apertura.t : (Math.floor(Date.now() / 1000) - 3600);
    velas = [{ t: t0, o: p0, h: p0, l: p0, c: p0, v: 0 }];
  }
  const lo = Math.min(...velas.map((v) => v.l));
  const minMove = lo >= 1 ? 0.0001 : Math.max(1e-12, Math.pow(10, Math.floor(Math.log10(lo)) - 2));
  // Eje de precio con la MISMA notacion compacta del resto del panel (fmtP): 0.0₈5250 en vez de
  // 0.00000005250. Muestra el precio real, pero con subindice Unicode para los ceros, no una ristra.
  const fmtEje = (p) => {
    if (!(p > 0) || !isFinite(p)) return '0';
    if (p >= 1) return Number(p.toPrecision(6)).toLocaleString('en-US');
    if (p >= 0.001) return Number(p.toPrecision(4)).toString();
    const e = Math.floor(Math.log10(p)); const ceros = -e - 1;
    const dig = Math.round(p / Math.pow(10, e - 3)).toString().slice(0, 4);
    return '0.0' + subCeros(ceros) + dig;
  };
  if (!_chart || _chartCont !== cont) {
    destruirGrafica();
    try {
      // Tamano EXPLICITO (no autoSize): el contenedor puede medir 0 de alto justo al inyectarse el
      // panel, y autoSize dejaba la grafica aplastada arriba. Se fija w/h y un ResizeObserver la ajusta.
      const medir = () => ({ w: cont.clientWidth || cont.offsetWidth || 600, h: cont.clientHeight || 380 });
      const d0 = medir();
      _chart = LW.createChart(cont, {
        width: d0.w, height: d0.h,
        layout: { background: { type: 'solid', color: 'transparent' }, textColor: '#8b96a3', fontFamily: "'IBM Plex Mono', ui-monospace, monospace", fontSize: 10, attributionLogo: false },
        grid: { vertLines: { color: 'rgba(255,255,255,.045)' }, horzLines: { color: 'rgba(255,255,255,.045)' } },
        rightPriceScale: { borderColor: '#1c232b', scaleMargins: { top: 0.1, bottom: 0.26 } },
        timeScale: { borderColor: '#1c232b', timeVisible: true, secondsVisible: false },
        crosshair: { mode: 0, vertLine: { color: '#3a434f', width: 1, labelBackgroundColor: '#c79426' }, horzLine: { color: '#3a434f', labelBackgroundColor: '#c79426' } },
        localization: { priceFormatter: fmtEje }
      });
      _serie = _chart.addSeries(LW.CandlestickSeries, { upColor: '#2ebd85', downColor: '#f6465d', borderUpColor: '#2ebd85', borderDownColor: '#f6465d', wickUpColor: '#2ebd85', wickDownColor: '#f6465d', priceFormat: { type: 'custom', formatter: fmtEje, minMove } });
      // Barras de volumen abajo (como DexScreener), en su propia escala para no pisar las velas.
      _vol = _chart.addSeries(LW.HistogramSeries, { priceScaleId: 'vol', priceFormat: { type: 'volume' }, color: 'rgba(46,189,133,.5)' });
      try { _chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.84, bottom: 0 } }); } catch (_) {}
      _chartCont = cont;
      const ajustar = () => { if (_chart && _chartCont) { const d = medir(); try { _chart.resize(d.w, d.h); } catch (_) {} } };
      try { _ro = new ResizeObserver(ajustar); _ro.observe(cont); } catch (_) {}
      requestAnimationFrame(ajustar); setTimeout(ajustar, 140);
    } catch (_) { destruirGrafica(); return; }
  }
  try { _serie.applyOptions({ priceFormat: { type: 'custom', formatter: fmtEje, minMove } }); } catch (_) {}
  _serie.setData(velas.map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c })));
  if (_vol) { try { _vol.setData(velas.map((v) => ({ time: v.t, value: v.v || 0, color: v.c >= v.o ? 'rgba(46,189,133,.5)' : 'rgba(246,70,93,.5)' }))); } catch (_) {} }
  // Linea del floor (reserva / supply), dato real, como referencia.
  if (_lineaSuelo) { try { _serie.removePriceLine(_lineaSuelo); } catch (_) {} _lineaSuelo = null; }
  if (t.suelo && t.reservaSuelo && t.supply > 0) {
    const f = t.reservaSuelo / t.supply;
    if (f > 0) { try { _lineaSuelo = _serie.createPriceLine({ price: f, color: '#E8B84B', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: 'floor' }); } catch (_) {} }
  }
  // Con muchas velas, encaja todo. Con pocas, NO estirar: ancho de vela normal (si no, una sola
   // compra salia como una barra gigantesca de lado a lado). Se fija el espaciado y se ve a la derecha.
  try {
    const ts = _chart.timeScale();
    if (velas.length > 14) ts.fitContent();
    else { ts.applyOptions({ barSpacing: 14, rightOffset: 8 }); ts.scrollToRealTime(); }
  } catch (_) {}
}
