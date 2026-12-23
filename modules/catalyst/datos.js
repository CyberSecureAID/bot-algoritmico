/* datos.js — Datos de BOLSA para Catalyst (acciones de EE.UU., como TC2000).
 *
 * Proveedor: Twelve Data. La clave va OFUSCADA (se arma en runtime, no aparece en
 * texto plano en el código). Ojo honesto: una clave en el front siempre es
 * extraíble por alguien decidido; la ofuscación frena el scraping casual y evita
 * que un escáner la lea de un grep. La protección de verdad y la ESCALA (que 1000
 * personas no agoten los 800 créditos/día del plan gratis) es la caché compartida
 * que sirve el mismo dato a todos; aquí va la caché por navegador, que ya recorta
 * muchísimo las peticiones.
 *
 * El usuario puede sobreescribir la clave en Ajustes (localStorage catalyst_td_key).
 */

import { PARES, ICONOS } from '../../assets/js/niveles/config.js?v=2';

/* Claves de Twelve Data ofuscadas (XOR 0x3c). Son VARIAS cuentas: se ROTAN 1->2->3->4->1 con un cooldown
   por clave, para repartir el consumo entre muchos usuarios y no saturar una sola de forma irremediable.
   Solo se rota cuando una clave devuelve 429 (límite por minuto) o "sin créditos" (límite diario); mientras
   responde, se sigue usando la misma. Con la caché por TF (TTL), el gasto se mantiene al mínimo. */
const _TD = [
  [94,88,89,94,14,15,9,8,10,5,15,94,8,9,5,10,93,15,4,95,10,89,10,90,15,9,89,9,8,8,90,5],
  [14,95,11,88,93,12,88,11,14,93,4,90,8,15,88,14,4,15,13,4,5,5,90,88,90,13,14,88,5,4,5,12],
  [11,9,93,93,8,94,10,13,12,88,15,10,8,94,94,89,4,14,88,9,88,88,10,88,12,11,5,95,9,12,93,12],
  [10,90,90,8,14,90,14,8,11,90,11,14,8,89,12,14,94,11,95,14,5,90,10,90,94,13,93,13,88,9,93,15],
  [10,11,13,12,89,10,13,10,10,15,11,13,8,15,12,15,93,11,93,9,10,95,15,4,93,90,14,5,89,12,88,93],
  [12,10,15,4,88,12,88,94,11,89,13,5,8,14,11,94,94,94,5,93,10,90,94,93,13,5,94,11,88,9,4,10],
  [5,11,5,14,93,95,8,90,14,95,90,90,8,4,89,94,94,11,90,12,94,12,14,5,88,4,94,8,11,10,14,11],
  [8,12,94,9,10,4,94,89,4,4,12,9,8,11,12,88,4,12,88,5,89,95,94,4,94,4,10,94,14,94,95,95],
  [89,10,90,89,93,11,10,4,5,11,11,8,8,13,90,4,93,95,12,13,90,11,93,5,88,90,90,14,11,4,10,4],
  [9,4,8,10,8,14,94,5,94,9,12,14,8,9,12,5,93,90,95,90,94,15,14,12,94,90,10,95,14,11,94,93]
];
const _decK = (a) => a.map((n) => String.fromCharCode(n ^ 0x3c)).join('');
const claveEmbed = () => _decK(_TD[0]);
function tdPool() { let o = ''; try { o = (localStorage.getItem('catalyst_td_key') || '').trim(); } catch (_) {} const pool = _TD.map(_decK); return o ? [o].concat(pool) : pool; }
const _tdCool = {};   // clave -> timestamp hasta el que está enfriada (429 o sin créditos)
let _tdPtr = 0;
/* Clave TD activa: la primera del pool cuyo cooldown ya pasó, empezando por donde quedamos (rota). */
function claveTD() { const pool = tdPool(), n = pool.length, ahora = Date.now(); for (let i = 0; i < n; i++) { const idx = (_tdPtr + i) % n, k = pool[idx]; if (!(_tdCool[k] > ahora)) { _tdPtr = idx; return k; } } return null; }
/* Enfría la clave: 90s si fue 429 (por minuto); hasta medianoche UTC si fue por créditos del día. Y avanza. */
function enfriarTD(key, porDia) { if (!key) return; if (porDia) { const d = new Date(); d.setUTCHours(24, 0, 0, 0); _tdCool[key] = d.getTime(); } else { _tdCool[key] = Date.now() + 90000; } _tdPtr = (_tdPtr + 1) % Math.max(1, tdPool().length); }
const clave = () => claveTD() || claveEmbed();
export const haveKey = () => !!clave();
export function setKey(k) { try { const v = String(k || '').trim(); if (v) localStorage.setItem('catalyst_td_key', v); else localStorage.removeItem('catalyst_td_key'); } catch (_) {} }

const BASE = 'https://api.twelvedata.com';
/* Temporalidades que sirve Twelve Data (como en los demas servicios: varias, no solo 3). */
const TF_MAP = { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1h', '2h': '2h', '4h': '4h', '1D': '1day', '1W': '1week' };
/* Temporalidades que Twelve Data NO sirve nativas: se AGREGAN desde un intervalo base
   (3m = 3x1min, 6h = 6x1h, 48h = 2x1day), agrupando por tiempo. Asi existen sin inventar dato. */
const TF_AGG = { '3m': { base: '1m', mult: 3 }, '6h': { base: '1h', mult: 6 }, '8h': { base: '4h', mult: 2 }, '48h': { base: '1D', mult: 2 } };
const TF_SEC = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '8h': 28800, '1D': 86400, '48h': 172800, '1W': 604800 };
/* TTL de caché: intradía corto, diario/semanal largo. Protege los créditos y hace
   que moverse entre acciones y temporalidades no dispare una petición cada vez. */
const TTL = { '1m': 60e3, '3m': 90e3, '5m': 90e3, '15m': 150e3, '30m': 240e3, '1h': 300e3, '2h': 600e3, '4h': 900e3, '6h': 600e3, '1D': 1800e3, '48h': 1800e3, '1W': 3600e3 };

/* Acciones/ETF de EE.UU. con opciones líquidas (put/call). El dominio sirve para
   el logo; si falla, la interfaz pinta un monograma, así nunca hay imagen rota. */
export const ACTIVOS = [
  { s: 'AAPL', n: 'Apple',        dom: 'apple.com' },
  { s: 'TSLA', n: 'Tesla',        dom: 'tesla.com' },
  { s: 'NVDA', n: 'NVIDIA',       dom: 'nvidia.com' },
  { s: 'AVGO', n: 'Broadcom',     dom: 'broadcom.com' },
  { s: 'AMZN', n: 'Amazon',       dom: 'amazon.com' },
  { s: 'META', n: 'Meta',         dom: 'meta.com' },
  { s: 'MSFT', n: 'Microsoft',    dom: 'microsoft.com' },
  { s: 'GOOGL', n: 'Alphabet',    dom: 'abc.xyz' },
  { s: 'AMD',  n: 'AMD',          dom: 'amd.com' },
  { s: 'NFLX', n: 'Netflix',      dom: 'netflix.com' },
  { s: 'COIN', n: 'Coinbase',     dom: 'coinbase.com' },
  { s: 'PLTR', n: 'Palantir',     dom: 'palantir.com' },
  { s: 'SOFI', n: 'SoFi',         dom: 'sofi.com' },
  { s: 'BABA', n: 'Alibaba',      dom: 'alibaba.com' },
  { s: 'DIS',  n: 'Disney',       dom: 'disney.com' },
  { s: 'BA',   n: 'Boeing',       dom: 'boeing.com' },
  { s: 'JPM',  n: 'JPMorgan',     dom: 'jpmorganchase.com' },
  { s: 'SPY',  n: 'S&P 500',      dom: 'ssga.com' },
  { s: 'QQQ',  n: 'Nasdaq 100',   dom: 'invesco.com' },
  { s: 'IWM',  n: 'Russell 2000', dom: 'ishares.com' }
];

/* Logo por TICKER con cadena de respaldo. Problema real: algunos logos "oficiales" (QQQ de
   Invesco, BA de Boeing, DIS de Disney) vienen en BLANCO sobre fondo blanco, asi que cargan
   bien (no disparan onerror) pero quedan invisibles en el chip claro. Para esos se usa DIRECTO
   el favicon de la marca (siempre trae color, se ve). Para el resto, Financial Modeling Prep y
   luego Parqet (cubre acciones y ETF). Si todo falla, la interfaz pinta el monograma. */
const LOGO_BLANCO = { QQQ: 1, BA: 1, DIS: 1 };   // su logo oficial es blanco -> invisible: se usa el favicon
export const logoFav = (a) => a && a.dom ? `https://www.google.com/s2/favicons?sz=64&domain=${a.dom}` : '';
export const logoDe = (a) => !a || !a.s ? '' : (LOGO_BLANCO[a.s] ? logoFav(a) : `https://financialmodelingprep.com/image-stock/${a.s}.png`);
export const logoAlt = (a) => !a || !a.s || LOGO_BLANCO[a.s] ? '' : `https://assets.parqet.com/logos/symbol/${a.s}?format=png&size=80`;
/* Tercera fuente, por DOMINIO (Clearbit). Cuarta, el favicon de Google. Si todo falla, monograma. */
export const logoDom = (a) => !a || !a.dom || LOGO_BLANCO[a.s] ? '' : `https://logo.clearbit.com/${a.dom}?size=80`;

/* CRIPTO y multi-activo — EL MISMO catálogo compartido que usan Liquidity/Smart/Heat Pools
   (PARES de niveles/config.js): mismas monedas, forex (EUR, GBP) y oro (PAXG), en el mismo orden.
   TODO se pide a Binance (espejo data-api.binance.vision) con el par real en `par`: GRATIS, sin clave
   y sin tope. Para el chart: s = lo que ve el usuario (BTC, EUR, PAXG); par = par de Binance (BTCUSDT). */
export const CRIPTOS = PARES.map((p) => ({ s: p.id, n: p.n, cg: p.cg || '', ico: p.ico || '', grupo: p.grupo || 'cripto', cripto: true, par: p.s }));
export { ICONOS };

/* Logos de las monedas: reutiliza la MISMA caché del sitio ('aurex-logos', cg -> url de CoinGecko)
   que llenan las otras secciones, para no volver a pedir; si no está, los trae UNA vez de CoinGecko y
   la deja cacheada. Las divisas (EUR, GBP) no tienen cg: se pintan con su moneda SVG (ICONOS). */
const CLAVE_LOGOS = 'aurex-logos';
let _logosMap = null;
export async function cargarLogosCripto() {
  if (_logosMap) return _logosMap;
  try { const g = JSON.parse(localStorage.getItem(CLAVE_LOGOS) || 'null'); if (g && g.datos) { _logosMap = g.datos; return _logosMap; } } catch (_) {}
  try {
    const ids = PARES.filter((p) => p.cg).map((p) => p.cg).join(',');
    const r = await fetchTO(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(ids)}&per_page=250&page=1`, 8000);
    const j = await r.json();
    _logosMap = {}; if (Array.isArray(j)) j.forEach((x) => { if (x && x.id) _logosMap[x.id] = x.image; });
    try { localStorage.setItem(CLAVE_LOGOS, JSON.stringify({ cuando: Date.now(), datos: _logosMap })); } catch (_) {}
  } catch (_) { _logosMap = _logosMap || {}; }
  return _logosMap;
}
export const logoCriptoUrl = (a) => (_logosMap && a && a.cg && _logosMap[a.cg]) || '';
export const logoCriptoFb = (a) => (a && a.s) ? `https://assets.coincap.io/assets/icons/${a.s.toLowerCase()}@2x.png` : '';

function leerCache(key) { try { const o = JSON.parse(sessionStorage.getItem(key) || localStorage.getItem(key) || 'null'); return o; } catch (_) { return null; } }
function guardarCache(key, velas, tf) {
  const o = { ts: Date.now(), velas };
  try { sessionStorage.setItem(key, JSON.stringify(o)); } catch (_) {}
  try { localStorage.setItem(key, JSON.stringify(o)); } catch (_) {}
}

/* fetch con TIMEOUT: si el proveedor no responde, aborta y caemos a caché (NUNCA a datos
   inventados). Asi la interfaz no se queda colgada en "Loading" esperando la red. */
function fetchTO(url, ms = 7000) {
  const ac = new AbortController();
  const t = setTimeout(() => { try { ac.abort(); } catch (_) {} }, ms);
  return fetch(url, { cache: 'no-store', signal: ac.signal }).finally(() => clearTimeout(t));
}

/* Guarda de RITMO: el plan gratis permite ~8 peticiones/min. Nunca pasamos de 6/min para NO
   chocar con el límite (el "9/8" rojo que hace que rechace peticiones) y para cuidar los
   créditos del día. El tick en vivo que no entra simplemente se salta (no pasa nada, el
   siguiente lo toma); una carga de velas cae a la caché aunque esté algo vieja. */
const _recent = [];
function rateOk() { const t = Date.now(); while (_recent.length && t - _recent[0] > 60e3) _recent.shift(); return _recent.length < 6; }
function marcar() { _recent.push(Date.now()); }

/* Velas: primero caché fresca, luego ROTACIÓN de proveedores reales, luego caché vieja. Si NO hay
   dato real (claves agotadas/red caída/timeout) se devuelve { velas: [], noData: true }: se dice la
   verdad, NUNCA se inventan velas. */
/* Agrupa velas base en buckets de `sec` segundos (alineados por epoch): OHLC real del bucket. */
function agregar(base, sec) {
  if (!base || !base.length) return base;
  const out = [], mapa = new Map();
  for (const v of base) {
    const b = Math.floor(v.time / sec) * sec;
    let g = mapa.get(b);
    if (!g) { g = { time: b, open: v.open, high: v.high, low: v.low, close: v.close, volume: v.volume || 0, buy: v.buy }; mapa.set(b, g); out.push(g); }
    else { g.high = Math.max(g.high, v.high); g.low = Math.min(g.low, v.low); g.close = v.close; g.volume += (v.volume || 0); if (v.buy != null) g.buy = (g.buy || 0) + v.buy; }
  }
  return out.sort((a, b2) => a.time - b2.time);
}

export async function velas(symbol, tf, limit = 500, esCripto) {
  if (esCripto) return velasCripto(symbol, tf, limit);
  const key = `cat_v_${symbol}_${tf}`;
  const c = leerCache(key);
  if (c && c.velas && Date.now() - c.ts < (TTL[tf] || 180e3)) return { velas: c.velas, demo: false, cache: true };
  // Temporalidad agregada: pide el intervalo BASE y la arma aqui.
  const ag = TF_AGG[tf];
  if (ag) {
    const want = Math.min(limit, 340), base = await velas(symbol, ag.base, Math.min(5000, want * ag.mult));
    if (base && base.velas && base.velas.length && !base.demo) {
      const arr = agregar(base.velas, TF_SEC[tf]).slice(-limit);
      if (arr.length) { guardarCache(key, arr, tf); return { velas: arr, demo: false, agg: true }; }
    }
    if (c && c.velas) return { velas: c.velas, demo: false, cache: true, stale: true };
    return { velas: [], demo: false, noData: true };   // sin dato real y sin caché: NO se inventan velas
  }
  // Tope de ritmo: si hay caché (aunque vieja), se sirve en vez de pedir.
  if (!rateOk() && c && c.velas) return { velas: c.velas, demo: false, cache: true, stale: true };
  const res = await fetchAccion(symbol, tf, limit);   // ROTACIÓN de proveedores
  if (res && res.velas && res.velas.length) { guardarCache(key, res.velas, tf); return { velas: res.velas, demo: false, prov: res.prov }; }
  if (c && c.velas) return { velas: c.velas, demo: false, cache: true, stale: true };
  return { velas: [], demo: false, noData: true };   // proveedores agotados y sin caché: se dice la verdad, NO se inventan velas
}

export async function ticker(symbol, esCripto) {
  if (esCripto) return tickerCripto(symbol);
  if (!rateOk()) return null;   // tope de ritmo: se salta este tick en vivo, sin gastar crédito
  const p = elegirProveedor(); if (!p || !p.getKey()) return null;
  _provActivo = p.id; marcar();
  try { return await p.ticker(symbol, p.getKey()); } catch (_) { return null; }
}

/* ─────────────────────── ROTACIÓN DE PROVEEDORES (acciones) ───────────────────────
   El primer proveedor con clave que responda sirve. Si SE SATURA (límite diario), se marca agotado
   hasta la próxima medianoche UTC y se salta al siguiente. Así se SUMAN las cuotas gratis de varios
   proveedores. Las claves van EMBEBIDAS (compartidas), como la de Twelve Data; el dueño añade más
   registrándose GRATIS (correo, sin teléfono) y pasando la clave (se embebe ofuscada en _EMB o en Ajustes).
   Cada adaptador normaliza a { time, open, high, low, close, volume } y marca { saturado:true } al toparse. */

// Claves embebidas por proveedor, OFUSCADAS (XOR posicional, distinto del de Twelve Data: descubrir uno
// no revela los otros). Nunca van en claro en el código. Sin backend ninguna ofuscación es inviolable
// (quien abra la pestaña de red o ponga un breakpoint ve la clave ya descifrada); esto solo corta el robo
// fácil por F12 / copiar-pegar del código. El dueño puede sobreescribir por Ajustes (localStorage).
const _maskP = (i) => (0x3c + i * 13) & 0xff;
const _decP = (a) => a.map((n, i) => String.fromCharCode(n ^ _maskP(i))).join('');
const _EMB = {
  fmp: [75,33,7,15,62,69,193,162,207,210,239,170,151,215,199,181,103,125,95,98,121,117,22,42,25,177,248,249,156,229,168,133],
  alphavantage: [12,30,23,36,62,40,204,206,225,246,239,143,141,170,168,204]
};
function keyProv(id) { try { const o = (localStorage.getItem('cat_key_' + id) || '').trim(); if (o) return o; } catch (_) {} const a = _EMB[id]; return a ? _decP(a) : ''; }
export function setKeyProv(id, k) { try { const v = String(k || '').trim(); if (v) localStorage.setItem('cat_key_' + id, v); else localStorage.removeItem('cat_key_' + id); } catch (_) {} }

const PROVEEDORES = [
  { id: 'twelvedata',   nombre: 'Twelve Data',   getKey: () => clave(),              velas: tdVelas,  ticker: tdTicker },
  { id: 'fmp',          nombre: 'FMP',           getKey: () => keyProv('fmp'),          velas: fmpVelas, ticker: fmpTicker },
  { id: 'alphavantage', nombre: 'Alpha Vantage', getKey: () => keyProv('alphavantage'), velas: avVelas,  ticker: avTicker }
];
let _provActivo = 'twelvedata';
export function proveedorActivo() { const p = PROVEEDORES.find((x) => x.id === _provActivo); return p ? p.nombre : 'Twelve Data'; }
export function proveedoresActivos() { return PROVEEDORES.filter((p) => !!p.getKey()).map((p) => p.nombre); }

const PROV_EST = 'cat_prov_estado';
function estadoProv() { try { return JSON.parse(localStorage.getItem(PROV_EST) || '{}') || {}; } catch (_) { return {}; } }
function marcarAgotado(id) { try { const e = estadoProv(); const d = new Date(); d.setUTCHours(24, 0, 0, 0); e[id] = d.getTime(); localStorage.setItem(PROV_EST, JSON.stringify(e)); } catch (_) {} }
/* Primer proveedor con clave y NO agotado (para el ticker en vivo). */
function elegirProveedor() {
  const est = estadoProv(), ahora = Date.now();
  for (const p of PROVEEDORES) { if (p.getKey() && !(est[p.id] > ahora)) return p; }
  return PROVEEDORES.find((p) => p.getKey()) || PROVEEDORES[0];
}
/* Pide velas probando proveedor tras proveedor (cada uno una vez por ronda); salta los agotados. */
async function fetchAccion(symbol, tf, limit) {
  const est = estadoProv(), ahora = Date.now(), tried = new Set();
  for (let i = 0; i < PROVEEDORES.length; i++) {
    const p = PROVEEDORES.find((x) => x.getKey() && !tried.has(x.id) && !(est[x.id] > ahora));
    if (!p) break;
    tried.add(p.id); _provActivo = p.id; marcar();
    let res = null;
    try { res = await p.velas(symbol, tf, limit, p.getKey()); } catch (_) {}
    if (res && res.candles && res.candles.length) return { velas: res.candles, prov: p.nombre };
    if (res && res.saturado) { est[p.id] = ahora + 864e5; if (p.id !== 'twelvedata') marcarAgotado(p.id); }   // TD: solo se salta esta ronda (sus claves se reactivan solas); FMP/AV sí quedan agotados hasta medianoche
    // error normal: se prueba el siguiente proveedor con clave
  }
  return null;
}

/* Fecha de un proveedor (ISO, "YYYY-MM-DD HH:mm:ss" o "YYYY-MM-DD") -> epoch segundos. */
function tsDe(s) {
  if (!s) return 0; s = String(s);
  let str = s.indexOf('T') >= 0 ? s : s.replace(' ', 'T');
  if (str.length <= 10) str += 'T00:00:00';
  if (!/[Zz]$|[+-]\d\d:?\d\d$/.test(str)) str += 'Z';
  const t = new Date(str).getTime();
  return isFinite(t) ? Math.floor(t / 1000) : 0;
}

/* ── Twelve Data ── */
/* tdVelas ROTA la clave: si una da 429/sin créditos, la enfría y prueba la siguiente del pool. Solo
   devuelve { saturado } cuando TODAS están enfriadas (ahí fetchAccion cae a FMP/Alpha Vantage). */
async function tdVelas(symbol, tf, limit) {
  const int = TF_MAP[tf]; if (!int) return null;
  const n = tdPool().length;
  for (let intento = 0; intento < n; intento++) {
    const key = claveTD(); if (!key) return { saturado: true };
    let j = null;
    try { const r = await fetchTO(`${BASE}/time_series?symbol=${encodeURIComponent(symbol)}&interval=${int}&outputsize=${limit}&apikey=${encodeURIComponent(key)}`, 7000); j = await r.json(); } catch (_) { return null; }
    if (j && (j.code === 429 || (j.status === 'error' && /credit|limit|run out|exceed/i.test(j.message || '')))) { enfriarTD(key, /credit|run out|exceed/i.test(j.message || '')); continue; }
    if (j && Array.isArray(j.values) && j.values.length) {
      const arr = j.values.map((v) => ({ time: tsDe(v.datetime), open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: +(v.volume || 0) })).filter((x) => x.close > 0).sort((a, b) => a.time - b.time);
      if (arr.length) return { candles: arr };
    }
    return null;   // error normal (no de saturación): no se insiste con otras claves
  }
  return { saturado: true };
}
async function tdTicker(symbol) {
  const n = tdPool().length;
  for (let intento = 0; intento < n; intento++) {
    const key = claveTD(); if (!key) return null;
    let j = null;
    try { const r = await fetchTO(`${BASE}/quote?symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(key)}`, 5000); j = await r.json(); } catch (_) { return null; }
    if (j && (j.code === 429 || (j.status === 'error' && /credit|limit|run out|exceed/i.test(j.message || '')))) { enfriarTD(key, /credit|run out|exceed/i.test(j.message || '')); continue; }
    if (j && j.close) return { last: +j.close, chgPct: +(j.percent_change || 0) };
    return null;
  }
  return null;
}

/* ── Financial Modeling Prep (FMP) ── registro gratis por correo */
const FMP = 'https://financialmodelingprep.com/api/v3';
const FMP_INT = { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '1hour', '4h': '4hour' };
async function fmpVelas(symbol, tf, limit, key) {
  if (tf === '2h') { const b = await fmpVelas(symbol, '1h', Math.min(600, limit * 2), key); if (b && b.candles) { const a = agregar(b.candles, 7200).slice(-limit); return a.length ? { candles: a } : null; } return b; }
  let url, daily = false;
  if (FMP_INT[tf]) url = `${FMP}/historical-chart/${FMP_INT[tf]}/${encodeURIComponent(symbol)}?apikey=${encodeURIComponent(key)}`;
  else if (tf === '1D' || tf === '1W') { url = `${FMP}/historical-price-full/${encodeURIComponent(symbol)}?timeseries=700&apikey=${encodeURIComponent(key)}`; daily = true; }
  else return null;
  const r = await fetchTO(url, 7000); const j = await r.json();
  if (j && j['Error Message']) return /limit|reach|upgrade/i.test(j['Error Message']) ? { saturado: true } : null;
  const rows = daily ? (j && j.historical) : j;
  if (!Array.isArray(rows) || !rows.length) return null;
  let arr = rows.map((v) => ({ time: tsDe(v.date), open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: +(v.volume || 0) })).filter((x) => x.close > 0).sort((a, b) => a.time - b.time);
  if (tf === '1W') arr = agregar(arr, TF_SEC['1W']);
  arr = arr.slice(-limit);
  return arr.length ? { candles: arr } : null;
}
async function fmpTicker(symbol, key) {
  const r = await fetchTO(`${FMP}/quote/${encodeURIComponent(symbol)}?apikey=${encodeURIComponent(key)}`, 5000);
  const j = await r.json(); const q = Array.isArray(j) ? j[0] : null; if (q && q.price) return { last: +q.price, chgPct: +(q.changesPercentage || 0) }; return null;
}

/* ── Alpha Vantage ── registro gratis por correo */
const AV = 'https://www.alphavantage.co/query';
const AV_INT = { '1m': '1min', '5m': '5min', '15m': '15min', '30m': '30min', '1h': '60min' };
async function avVelas(symbol, tf, limit, key) {
  let url;
  if (AV_INT[tf]) url = `${AV}?function=TIME_SERIES_INTRADAY&symbol=${encodeURIComponent(symbol)}&interval=${AV_INT[tf]}&outputsize=full&apikey=${encodeURIComponent(key)}`;
  else if (tf === '1D') url = `${AV}?function=TIME_SERIES_DAILY&symbol=${encodeURIComponent(symbol)}&outputsize=full&apikey=${encodeURIComponent(key)}`;
  else if (tf === '1W') url = `${AV}?function=TIME_SERIES_WEEKLY&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(key)}`;
  else return null;
  const r = await fetchTO(url, 9000); const j = await r.json();
  if (j && (j.Note || j.Information)) return { saturado: true };
  const tsKey = Object.keys(j || {}).find((k) => /Time Series/i.test(k)); if (!tsKey) return null;
  const obj = j[tsKey];
  const arr = Object.keys(obj).map((d) => ({ time: tsDe(d), open: +obj[d]['1. open'], high: +obj[d]['2. high'], low: +obj[d]['3. low'], close: +obj[d]['4. close'], volume: +(obj[d]['5. volume'] || 0) })).filter((x) => x.close > 0).sort((a, b) => a.time - b.time).slice(-limit);
  return arr.length ? { candles: arr } : null;
}
async function avTicker(symbol, key) {
  const r = await fetchTO(`${AV}?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(key)}`, 6000);
  const j = await r.json(); const q = j && j['Global Quote']; if (q && q['05. price']) return { last: +q['05. price'], chgPct: parseFloat(q['10. change percent']) || 0 }; return null;
}

/* ───────── CRIPTO: velas y precio desde Binance (espejo público, gratis, sin clave ni tope) ─────────
   data-api.binance.vision manda CORS, así que se pide directo. 3m y 6h son nativos en Binance; 48h se
   arma desde 1D. No cuenta contra los créditos de Twelve Data (no pasa por la guarda de ritmo). */
const BIN = 'https://data-api.binance.vision';
const BIN_TF = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '1D': '1d', '1W': '1w' };
const parBinance = (sym) => { sym = String(sym || '').toUpperCase(); return sym.endsWith('USDT') ? sym : sym + 'USDT'; };
async function velasCripto(symbol, tf, limit) {
  const want = Math.max(1, Math.min(6000, (limit | 0) || 500));   // cuántas velas queremos de verdad (hasta 6000 de historia)
  const key = `cat_v_${symbol}_${tf}`;
  const c = leerCache(key);
  // Solo sirve la caché si tiene SUFICIENTES velas para lo pedido (si no, re-descarga con más historia).
  if (c && c.velas && c.velas.length >= Math.min(want, 950) && Date.now() - c.ts < (TTL[tf] || 120e3)) return { velas: c.velas, demo: false, cache: true };
  const int = BIN_TF[tf];
  if (!int) {                                   // temporalidad no nativa (48h): se agrega desde 1D
    const ag = TF_AGG[tf];
    if (ag) {
      const base = await velasCripto(symbol, ag.base, Math.min(6000, (want || 300) * ag.mult));
      if (base && base.velas && base.velas.length && !base.demo) {
        const arr = agregar(base.velas, TF_SEC[tf]).slice(-want);
        if (arr.length) { guardarCache(key, arr, tf); return { velas: arr, demo: false, agg: true }; }
      }
    }
    if (c && c.velas) return { velas: c.velas, demo: false, cache: true, stale: true };
    return { velas: [], demo: false, noData: true };   // NO se inventan velas
  }
  try {
    /* PAGINACIÓN hacia atrás: Binance corta cada petición en 1000 velas. Para tener MUCHA más historia
       (como en Ciclos), se encadenan lotes con endTime hasta reunir 'want' o llegar al inicio del historial.
       Esto antes faltaba: por eso en 3h (agregado desde 1h) solo salían ~333 velas. */
    let all = [], endTime = null, guard = 0;
    while (guard++ < 7 && all.length < want) {
      const u = `${BIN}/api/v3/klines?symbol=${parBinance(symbol)}&interval=${int}&limit=1000` + (endTime ? `&endTime=${endTime}` : '');
      const r = await fetchTO(u, 7000);
      const j = await r.json();
      if (!Array.isArray(j) || !j.length) break;
      const batch = j.map((k) => ({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +(k[5] || 0), buy: +(k[9] || 0) })).filter((x) => x.close > 0);   // k[9] = taker buy
      if (!batch.length) break;
      all = batch.concat(all);                 // el lote más antiguo va al frente
      if (j.length < 1000) break;              // ya no hay más historial hacia atrás
      endTime = (batch[0].time * 1000) - 1;    // siguiente lote: justo antes de la vela más vieja
    }
    if (all.length) {
      const mapa = new Map(); for (const v of all) mapa.set(v.time, v);   // dedupe por tiempo (solapes de lotes)
      const arr = Array.from(mapa.values()).sort((a, b) => a.time - b.time).slice(-want);
      if (arr.length) { guardarCache(key, arr, tf); return { velas: arr, demo: false }; }
    }
    if (c && c.velas) return { velas: c.velas, demo: false, cache: true, stale: true };
  } catch (_) { if (c && c.velas) return { velas: c.velas, demo: false, cache: true, stale: true }; }
  return { velas: [], demo: false, noData: true };   // Binance caído y sin caché: NO se inventan velas
}
async function tickerCripto(symbol) {
  try {
    const r = await fetchTO(`${BIN}/api/v3/ticker/24hr?symbol=${parBinance(symbol)}`, 5000);
    const j = await r.json();
    if (j && j.lastPrice) return { last: +j.lastPrice, chgPct: +(j.priceChangePercent || 0) };
  } catch (_) {}
  return null;
}

/* (ELIMINADO) Antes había aquí una función `sinteticas` que fabricaba velas con una onda seno sembrada
   por símbolo: por eso TODA acción salía con la misma estructura cuando el proveedor se saturaba. Se
   quitó por completo. Si los proveedores fallan y no hay caché, se devuelve { velas: [], noData: true }
   y la interfaz lo dice con honestidad. NUNCA se inventan precios: se maneja dinero de la gente. */
