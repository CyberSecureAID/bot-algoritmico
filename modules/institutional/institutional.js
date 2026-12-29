/* modules/institutional/institutional.js — ANÁLISIS INSTITUCIONAL (4º servicio).

   ⚠️ NOMBRE EN LA WEB: esta sección se MUESTRA al usuario como "Confluence".
   El archivo, el módulo (abrirInstitutional), las funciones y los IDs (it-*)
   siguen llamándose "institutional" a propósito, para no romper imports ni
   referencias. ESTE es el módulo de "Confluence" (busca aquí para trabajarlo).

   Terminal de mesa institucional en vanilla con la identidad de DecFreedom.
   Motor de gráficas: lightweight-charts de TradingView (Apache-2.0, vendido en
   ./vendor, con su logo desactivado y la NUESTRA en su lugar). Matemática de
   indicadores y mapa de fuentes de datos: de OpenTerminal (MIT), reimplementados.
   Datos en vivo del lado del cliente (Binance, CoinGecko, alternative.me).

   Barra superior con la moneda (logo+nombre, lista completa, SIN operar), su
   temporalidad, precio y máx/mín del día. Ventanas que se mueven, se
   redimensionan, se maximizan a pantalla completa, se cierran, y se restauran.
*/

import { estilos } from './estilos.js?v=24';
import * as D from './datos.js?v=7';
import { leerVWAP, scoreVWAP, ladoVWAP } from './vwap-analista.js?v=8';
import { dibujarVolumen } from '../catalyst/volumen.js?v=1';   // el MISMO indicador de volumen de Catalyst (hover: zoom + volumen real de la vela)
import { abrirVWAPWin } from '../catalyst/vwap.js?v=7';     // la MISMA ventana de ajustes VWAP y volumen de Catalyst
import { serieVirtual, botonTipo, crearReplay, velasConReplay } from '../../assets/js/velas-replay.js?v=13';   // tipo de vela + replay (los mismos de Chart)
import { ICONOS } from '../../assets/js/niveles/config.js?v=2';   // monedas SVG para divisas (EUR €, GBP £)
import { abrirSelectorPares } from '../../assets/js/niveles/selector-pares.js?v=12';   // selector de monedas compartido (el de Liquidity Pools)
import { montarCapaInd } from '../indicadores/capa.js?v=22';
import { pintarCruceta } from '../../assets/js/niveles/cruceta.js?v=8';   // cruceta UNIFORME de toda la seccion
import { montarAjustes } from '../../assets/js/ajustes-grafica.js?v=6';   // ⚙ ajustes de gráfica compartidos (velas, cuadrícula, cursor)
import { sma, ema, wma, hma, dema, tema, vwap, vwapBands, rsi, macd, bollinger, stochastic, atr, cci, williams, obv, roc, donchian, keltner, supertrend, psar, adx, mfi, awesome, momentum, stddev, ultimate, cmf,
  vwma, alma, zlema, kama, envelopes, stochRsi, ppo, trix, vortex, aroon, fisher, cmo } from './indicadores.js?v=10';
import { construirRasgos, capturarRasgos, coincideRasgos, escanearRasgos, cumpleRasgo, rasgoLabel, rasgosActivos, soportado as confSoportado } from './confluencia.js?v=15';
import { decimales as decPrecio, fmtPrecio as fmtPrecioU, formatoLC, aplicarEjeLC } from '../../assets/js/precio.js?v=3';   // formato de precio y eje UNIFORMES de la plataforma
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';   // botón ES / EN del aviso
try { console.log('%cDecFreedom','color:#E8B84B;font-weight:700', 'Confluence · build 2026-11-03a'); } catch (_) {}   // marca de versión: confirma en consola que carga el código nuevo

/* La MISMA barra de dibujo de las otras secciones (Smart/Heat/Liquidity Pools):
   se importa en diferido para que, si fallara, el terminal siga funcionando. */
let _montarBarra = null, _nivN = null, _cargarDib = null;
async function cargarBarra() {
  if (_montarBarra) return _montarBarra;
  try {
    const [mb, est, dib] = await Promise.all([
      import(new URL('../../assets/js/niveles/barra.js?v=83', import.meta.url).href),
      import(new URL('../../assets/js/niveles/estado.js?v=1', import.meta.url).href),
      import(new URL('../../assets/js/niveles/dibujo.js?v=35', import.meta.url).href)
    ]);
    _montarBarra = mb.montarBarra; _nivN = est.N; _cargarDib = dib.cargarDib;
  } catch (_) { _montarBarra = null; }
  return _montarBarra;
}

/* Resueltas contra la URL del script (no del documento) para que la marca de
   agua cargue aunque la página se sirva desde /modules/analysis/. */
const LOGO = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const LOGO_ALT = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const AVATAR = new URL('../../assets/img/file_2-sellada.webp', import.meta.url).href;   // el analista Bot 9 (misma foto que el Bot 3 de Smart Pools
const SELLO = 'assets/portada/red/disclaimer.webp';
const DISC_KEY = 'it-disclaimer-ok2';   // clave nueva: el disclaimer reescrito (VWAP Pro) se vuelve a mostrar una vez
const LAYOUT_KEY = 'it-layout-v5';   // v5: Signals a la derecha a la altura del gráfico, Market Heatmap a lo ancho abajo, Quote y Watchlist ocultos (reinicia layouts guardados antiguos)
/* Paneles ocultos por defecto (su código sigue intacto; solo no se muestran). */
const OCULTOS_DEF = { 'it-p-quote': true, 'it-p-watch': true };

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const fmtP = fmtPrecioU;   // regla única de decimales (assets/js/precio.js)
/* Formato de precio para el EJE del chart (lightweight-charts): precision y minMove
   segun la magnitud del activo. Sin esto la serie usa el default (2 decimales,
   minMove 0.01), y una moneda pequena como DOGE (~0.057) se redondea a 0.06 y el
   eje de precios se colapsa (todas las etiquetas dicen 0.06). Mismos cortes que fmtP. */
function precioFmt(p) { return formatoLC(p); }   // eje: regla única (assets/js/precio.js)
function fmtPct(v) { return (v > 0 ? '+' : '') + (v == null ? '—' : v.toFixed(2)) + '%'; }
function fmtBig(v) {
  if (v == null) return '—';
  const a = Math.abs(v);
  if (a >= 1e12) return '$' + (v / 1e12).toFixed(2) + 'T';
  if (a >= 1e9) return '$' + (v / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return '$' + (v / 1e6).toFixed(1) + 'M';
  if (a >= 1e3) return '$' + (v / 1e3).toFixed(1) + 'K';
  return '$' + v.toFixed(0);
}
const cls = (v) => v > 0 ? 'up' : v < 0 ? 'down' : 'dim';
const $ = (sel, root) => (root || document).querySelector(sel);

/* sig:true → el indicador emite señales long/short (marcas verdes/rojas). */
const INDS = [
  // Medias móviles (overlay)
  { k: 'EMA9', nm: 'EMA 9', tipo: 'ma' }, { k: 'EMA20', nm: 'EMA 20', tipo: 'ma' },
  { k: 'EMA50', nm: 'EMA 50', tipo: 'ma' }, { k: 'EMA100', nm: 'EMA 100', tipo: 'ma' },
  { k: 'EMA200', nm: 'EMA 200', tipo: 'ma' }, { k: 'SMA', nm: 'SMA 20', tipo: 'ma' },
  { k: 'WMA', nm: 'WMA 20', tipo: 'ma' }, { k: 'HMA', nm: 'HMA 20', tipo: 'ma' },
  { k: 'DEMA', nm: 'DEMA 20', tipo: 'ma' }, { k: 'TEMA', nm: 'TEMA 20', tipo: 'ma' },
  { k: 'VWMA', nm: 'VWMA 20', tipo: 'ma' }, { k: 'ALMA', nm: 'ALMA 20', tipo: 'ma' },
  { k: 'ZLEMA', nm: 'ZLEMA 20', tipo: 'ma' }, { k: 'KAMA', nm: 'KAMA 10', tipo: 'ma' },
  // Overlays con bandas / tendencia
  { k: 'VWAP', nm: 'VWAP', tipo: 'overlay', sig: true }, { k: 'BOLL', nm: 'Bollinger', tipo: 'overlay', sig: true },
  { k: 'DONCH', nm: 'Donchian', tipo: 'overlay' }, { k: 'KELT', nm: 'Keltner', tipo: 'overlay', sig: true },
  { k: 'PSAR', nm: 'Parabolic SAR', tipo: 'overlay', sig: true }, { k: 'ST', nm: 'Supertrend', tipo: 'overlay', sig: true },
  { k: 'ENV', nm: 'Envelopes', tipo: 'overlay' },
  // Osciladores (panel propio)
  { k: 'RSI', nm: 'RSI 14', tipo: 'pane' }, { k: 'MACD', nm: 'MACD', tipo: 'pane' },
  { k: 'STOCH', nm: 'Stochastic', tipo: 'pane' }, { k: 'ATR', nm: 'ATR 14', tipo: 'pane' },
  { k: 'CCI', nm: 'CCI 20', tipo: 'pane' }, { k: 'WILL', nm: 'Williams %R', tipo: 'pane' },
  { k: 'OBV', nm: 'OBV', tipo: 'pane' }, { k: 'ROC', nm: 'ROC 12', tipo: 'pane' },
  { k: 'ADX', nm: 'ADX 14', tipo: 'pane' }, { k: 'MFI', nm: 'MFI 14', tipo: 'pane' },
  { k: 'AO', nm: 'Awesome Osc.', tipo: 'pane' }, { k: 'MOM', nm: 'Momentum', tipo: 'pane' },
  { k: 'STDDEV', nm: 'Std Deviation', tipo: 'pane' }, { k: 'UO', nm: 'Ultimate Osc.', tipo: 'pane' },
  { k: 'CMF', nm: 'Chaikin MF', tipo: 'pane' },
  { k: 'STOCHRSI', nm: 'Stoch RSI', tipo: 'pane' }, { k: 'PPO', nm: 'PPO · MACD %', tipo: 'pane' },
  { k: 'TRIX', nm: 'TRIX 15', tipo: 'pane' }, { k: 'VORTEX', nm: 'Vortex 14', tipo: 'pane' },
  { k: 'AROON', nm: 'Aroon 14', tipo: 'pane' }, { k: 'FISHER', nm: 'Fisher Transform', tipo: 'pane' },
  { k: 'CMO', nm: 'CMO 14', tipo: 'pane' }
];

function cargarLWC() {
  if (window.LightweightCharts) return Promise.resolve();
  return new Promise((res, rej) => {
    let sc = document.getElementById('it-lwc');
    if (sc) { sc.addEventListener('load', () => res()); sc.addEventListener('error', () => rej(new Error('lwc'))); return; }
    sc = document.createElement('script'); sc.id = 'it-lwc';
    sc.src = new URL('./vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
    sc.onload = () => res(); sc.onerror = () => rej(new Error('lwc'));
    document.head.appendChild(sc);
  });
}

const S = {
  vwapCfg: (() => { const d = { on: true, volOn: true, source: 'hlc3', bands: true, bandK: 2, col: '198,120,221', ilum: true, volUp: '46,232,106', volDn: '255,91,110' }; try { return Object.assign(d, JSON.parse(localStorage.getItem('it-vwap-cfg') || '{}')); } catch (_) { return d; } })(),   // ajustes del VWAP y el volumen (ventana compartida con Catalyst)
  par: null, tf: '5m', ind: { VWAP: true }, velas: [], velasDib: [], chart: null, serieVela: null, serieVol: null, legendRefs: [], marks: [], marksApi: null,
  refQuote: null, refBoard: null, _chartGen: 0, onResize: null, barra: null, dibMontada: false,
  layout: null, zTop: 10, maxed: null, hidden: Object.assign({}, OCULTOS_DEF), logos: {}, board: [], boardObs: null, ultTicker: null,
  tileEls: {}, senal: null, senalPar: null, senalTF: {}, oleajeRAF: null
};
const PANELES = ['it-p-chart', 'it-p-quote', 'it-p-watch', 'it-p-board', 'it-p-macro'];
const LISTA_WATCH = ['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK', 'LTC', 'DOT', 'TRX'];

export async function abrirInstitutional() {
  estilos();
  const prev = document.getElementById('it-overlay'); if (prev) prev.remove();
  S.par = D.PARES.find((p) => p.id === 'BTC') || D.PARES[0];
  S.tileEls = {}; S.senalPar = null; S.senalTF = {}; S.senal = null;
  cargarLayout();

  const ov = document.createElement('div');
  ov.id = 'it-overlay'; ov.innerHTML = plantilla();
  document.body.appendChild(ov);

  cablearTop(ov);
  montarVentanas();
  aplicarLayout();
  S.onResize = () => aplicarLayout();
  window.addEventListener('resize', S.onResize);
  if (!S._fsWired) { S._fsWired = true; document.addEventListener('fullscreenchange', onFsChange); document.addEventListener('webkitfullscreenchange', onFsChange); }
  mostrarDisclaimer(false);
  // "How it works" guiado (26 dic): boton ? en la barra; 1ª vez recorrido completo (al entrar por primera vez, cuando el
  // disclaimer de la seccion ya esta aceptado); despues, la leyenda rapida.
  import(new URL('../../assets/js/tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('../../assets/js/tutor/guias/inst.js?v=1', import.meta.url).href);
    const top = ov.querySelector('.it-top-r'); if (!top) return;
    const vivo = () => !!document.getElementById('it-cv') && !document.getElementById('it-disc');
    TU.botonComoFunciona({ donde: top, id: 'inst', pasos: G.pasos, vivo, clasico: () => TU.mostrarLeyenda({ id: 'inst', titulo: G.leyenda.titulo, filas: G.leyenda.filas, pasos: G.pasos }) });
    // Arranque automatico: espera a que el disclaimer propio de VWAP Pro se acepte (si estaba pendiente).
    let n = 0; const esperaDisc = setInterval(() => { n++; if (!document.getElementById('it-overlay') || n > 600) { clearInterval(esperaDisc); return; } if (document.getElementById('it-disc')) return; clearInterval(esperaDisc); TU.autoArrancar({ id: 'inst', pasos: G.pasos, espera: 1500, vivo }); }, 500);
  }).catch(() => {});

  D.logos().then((m) => { S.logos = m || {}; pintarCoin(); try { if (S.board && S.board.length) { S.tileEls = {}; const bd = document.getElementById('it-p-board-body'); if (bd) bd.innerHTML = ''; pintarHeat({ instant: true }); } } catch (_) {} }).catch(() => {});   // al llegar los logos, repinta el heatmap con ellos
  try { await cargarLWC(); } catch (_) {}
  await cargarChart();
  cargarQuote(); cargarWatch(); cargarBoard(); cargarMacro();

  S.refQuote = setInterval(() => { cargarQuote(); cargarWatch(); }, 5000);
  S.refBoard = setInterval(() => { cargarBoard(); cargarMacro(); }, 30000);
}

function cerrar() {
  clearInterval(S.refQuote); clearInterval(S.refBoard); try { S._rep && S._rep.destruir(); } catch (_) {} S._rep = null; S._tipoBtn = false;
  if (S.onResize) window.removeEventListener('resize', S.onResize);
  if (S.boardObs) { try { S.boardObs.disconnect(); } catch (_) {} S.boardObs = null; }
  if (S._cvObs) { try { S._cvObs.disconnect(); } catch (_) {} S._cvObs = null; }
  if (S.oleajeRAF) { try { cancelAnimationFrame(S.oleajeRAF); } catch (_) {} S.oleajeRAF = null; }
  if (S._vwapRAF) { try { cancelAnimationFrame(S._vwapRAF); } catch (_) {} S._vwapRAF = null; }
  if (S._anDocClose) { try { document.removeEventListener('click', S._anDocClose); } catch (_) {} S._anDocClose = null; }
  S.analista = null; S._vwapFx = null;
  if (S.conf) { try { if (S.conf.raf) cancelAnimationFrame(S.conf.raf); } catch (_) {} const _cc = document.getElementById('it-conf-cv'); if (_cc) _cc.remove(); S.conf = null; }
  if (_stream) { try { _stream.cerrar(); } catch (_) {} _stream = null; _streamKey = ''; }   // cierra el WebSocket de velas en vivo
  if (S._eRaf) { try { cancelAnimationFrame(S._eRaf); } catch (_) {} S._eRaf = null; }
  if (S.barra) { try { S.barra.desmontar(); } catch (_) {} S.barra = null; }
  S.dibMontada = false;
  try { if (S.chart) S.chart.remove(); } catch (_) {}
  S.chart = null;
  try { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (_) {}
  const eb = document.getElementById('it-ultra-exit'); if (eb) eb.remove();
  const ov = document.getElementById('it-overlay'); if (ov) ov.remove();
  // Back SIEMPRE devuelve al selector de Analysis (no fuera): lo revelamos explícitamente.
  const sel = document.getElementById('an-sel'); if (sel) sel.style.display = '';
}

/* Back INTELIGENTE: si hay pantalla completa real del navegador o una ventana
   maximizada, Back sale de ESO y deja al usuario DENTRO de Institutional (no lo
   bota afuera). Solo cuando ya está en la vista normal, Back cierra la sección y
   vuelve al selector de Analysis. */
function backInteligente() {
  if (enFullscreen() || S.maxed) {
    if (enFullscreen()) salirUltra();
    if (S.maxed) { S.maxed = null; aplicarLayout(); setTimeout(() => pintarHeat({ instant: true }), 60); }
    return;
  }
  cerrar();
}

/* ── Plantilla ── */
const IC_ULTRA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>';
const IC_MAX = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>';
const IC_X = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const IC_CONF = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/></svg>';
const IC_CAM = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="3.6"/></svg>';
const IC_MCAP = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="8" height="8" rx="1"/><rect x="13" y="3" width="8" height="5" rx="1"/><rect x="13" y="10" width="8" height="11" rx="1"/><rect x="3" y="13" width="8" height="8" rx="1"/></svg>';
function ctrlPanel(id, expo, ultra, mcap) {
  return `<div class="it-ph-ctrl">
    ${mcap ? `<button class="it-pbtn it-mcap" data-mcap="${id}" title="Market cap heatmap (TradingView)">${IC_MCAP}</button>` : ''}
    ${expo ? `<button class="it-pbtn it-expo-board" data-expo="${id}" title="Export image">${IC_CAM}</button>` : ''}
    ${ultra ? `<button class="it-pbtn it-ultra" data-ultra="${id}" title="Ultra full screen">${IC_ULTRA}</button>` : ''}
    <button class="it-pbtn it-max" data-max="${id}" title="Fullscreen">${IC_MAX}</button>
    <button class="it-pbtn it-x" data-close="${id}" title="Close">${IC_X}</button>
  </div>`;
}
function panel(id, titulo, extra, opts) {
  return `<div class="it-panel" id="${id}">
    <div class="it-ph">
      <h4>${titulo}</h4>
      ${extra || ''}
      ${ctrlPanel(id, opts && opts.expo, opts && opts.ultra, opts && opts.mcap)}
    </div>
    <div class="it-pb" id="${id}-body">${cargando()}</div>
    <span class="it-resize" data-rz></span>
  </div>`;
}

function plantilla() {
  const icoSearch = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/></svg>';
  const back = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
  const reset = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>';
  const expo = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>';
  const chev = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>';
  return `
  <div class="it-top">
    <button class="it-back" id="it-back" aria-label="Back">${back}Back</button>
    <div class="it-sep"></div>
    <button class="it-coin" id="it-coin"><i class="it-coin-lg" id="it-coin-lg"></i><b id="it-coin-id">BTC</b><span id="it-coin-nm">Bitcoin</span>${chev}</button>
    <button class="it-chip it-drop" id="it-tf-btn">1H ${chev}</button>
      <button class="it-ico" id="it-tipo" title="Chart type"></button>
      <button class="it-ico" id="it-replay" title="Bar replay"></button>
    <div class="it-pxbox">
      <div class="it-px" id="it-top-px">—</div>
      <div class="it-pxhl"><span>H <b id="it-top-h" class="up">—</b></span><span>L <b id="it-top-l" class="down">—</b></span></div>
    </div>
    <div class="it-search">${icoSearch}<input id="it-q" type="text" autocomplete="off" placeholder="Search symbol"></div>
    <div class="it-top-r">
      <button class="it-ico it-indbtn" id="it-ind" data-ind title="Indicators">I</button>
      <button class="it-ico" id="it-export" title="Export image">${expo}</button>
      <button class="it-ico" id="it-reset" title="Reset layout">${reset}</button>
    </div>
  </div>
  <div class="it-grid" id="it-grid">
    <div class="it-panel" id="it-p-chart">
      <div class="it-ph"><h4 id="it-chart-title">CHART</h4>
        <div class="it-analyst-wrap" id="it-analyst-wrap">
          <button class="it-an-btn vivo" id="it-analyst-btn" type="button" title="Bot 9 · live VWAP read">
            <img class="it-an-ava" src="${AVATAR}" alt="Bot 9">
            <span class="it-an-tag" id="it-an-tag">VWAP</span>
            <span class="it-an-fl">▾</span>
          </button>
          <div class="it-an-panel" id="it-an-panel"></div>
        </div>
        <div class="it-conf-wrap">
          <button class="it-conf" id="it-conf" title="Confluence: mark where a multi-indicator combo lines up">${IC_CONF}<span>Confluence</span></button>
          <button class="it-conf-clear" id="it-conf-clear" title="Stop placing: the chart stops making rules on click (your alerts stay)">${IC_X}</button>
        </div>
        ${ctrlPanel('it-p-chart')}
      </div>
      <div class="it-pb"><div class="it-cv" id="it-cv"><div class="it-legend" id="it-legend"></div></div></div>
      <span class="it-resize" data-rz></span>
    </div>
    ${panel('it-p-quote', 'QUOTE')}
    ${panel('it-p-watch', 'WATCHLIST')}
    ${panel('it-p-board', 'MARKET HEATMAP', '<div class="it-ph-r dim" style="font-family:var(--it-mono);font-size:10px;margin-left:8px">SIZE · 24H MOVE</div>', { expo: true, ultra: true, mcap: true })}
    ${panel('it-p-macro', 'SIGNALS')}
  </div>
  <div class="it-foot">
    <div>VWAP Pro</div>
    <div>Live technical analysis · <button class="it-disc-link" id="it-disc-link" type="button">Disclaimer</button> · not financial advice</div>
  </div>`;
}

function cargando() { return '<div class="it-empty"><div class="it-spin"></div><span>Loading…</span></div>'; }
function vacio(t) { return `<div class="it-empty"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M3 3v18h18"/><path d="M7 14l3-3 3 2 5-6"/></svg><b>No data</b><span>${esc(t || '')}</span></div>`; }
function logoHTML(cls2, p) {
  const url = p && p.cg && S.logos[p.cg];
  if (url) return `<i class="${cls2} con" style="background-image:url(${esc(url)})"></i>`;
  if (p && p.ico && ICONOS[p.ico]) return `<i class="${cls2} con-svg">${ICONOS[p.ico]}</i>`;   // divisas (EUR, GBP…)
  return `<i class="${cls2}">${esc((p && p.id || '?')[0])}</i>`;
}

/* ── Barra superior ── */
function pintarCoin() {
  const lg = document.getElementById('it-coin-lg'), id = document.getElementById('it-coin-id'), nm = document.getElementById('it-coin-nm');
  if (!lg) return;
  const url = S.par.cg && S.logos[S.par.cg];
  lg.classList.remove('con', 'con-svg');
  if (url) { lg.style.backgroundImage = `url(${url})`; lg.classList.add('con'); lg.textContent = ''; }
  else if (S.par.ico && ICONOS[S.par.ico]) { lg.style.backgroundImage = ''; lg.classList.add('con-svg'); lg.innerHTML = ICONOS[S.par.ico]; }   // divisas
  else { lg.style.backgroundImage = ''; lg.textContent = (S.par.id || '?')[0]; }
  if (id) id.textContent = S.par.id;
  if (nm) nm.textContent = S.par.n || '';
}

function cablearTop(ov) {
  $('#it-back', ov).onclick = backInteligente;
  $('#it-coin', ov).onclick = (e) => { e.stopPropagation(); menuMonedas(); };
  $('#it-tf-btn', ov).onclick = (e) => { e.stopPropagation(); menuTf(); };
  { const ib = $('#it-in-btn', ov); if (ib) ib.onclick = (e) => { e.stopPropagation(); menuInd(); }; }   // botón de indicadores retirado (no funcionaba); VWAP queda siempre activo
  $('#it-export', ov).onclick = exportar;
  $('#it-reset', ov).onclick = resetLayout;
  $('#it-disc-link', ov).onclick = () => mostrarDisclaimer(true);
  { const cf = $('#it-conf', ov); if (cf) cf.onclick = toggleConfluencia; const cfc = $('#it-conf-clear', ov); if (cfc) cfc.onclick = pararColocar; }
  try { montarAnalista(ov); } catch (_) {}   // analista VWAP (Jesús) en el centro del header del chart
  pintarCoin();
  const tfNm = (D.TFS.find((t) => t.id === S.tf) || {}).n || S.tf;
  $('#it-tf-btn', ov).childNodes[0].nodeValue = tfNm + ' ';

  /* [UNIFICADO] La caja "Search symbol" ya no tiene su propia lista de sugerencias: al tocarla se abre el
     MISMO selector compartido de Análisis (el de Liquidity Pools), con su buscador. Una sola forma de elegir moneda. */
  { const inp = $('#it-q', ov), caja = $('.it-search', ov);
    if (inp) { inp.readOnly = true; inp.style.cursor = 'pointer'; inp.placeholder = 'Search symbol';
      const abrir = (e) => { e.preventDefault(); e.stopPropagation(); inp.blur(); menuMonedasDesde(caja || inp); };
      inp.addEventListener('mousedown', abrir); inp.addEventListener('focus', () => { try { inp.blur(); } catch (_) {} }); } }
}

function setSimbolo(par) {
  if (!par || par.id === (S.par && S.par.id)) return;
  S.par = par; pintarCoin();
  cargarChart(); cargarQuote();
  document.querySelectorAll('#it-p-watch-body tr, #it-p-board-body .it-tile').forEach((el) => el.classList.remove('on'));
  const wr = document.querySelector('#it-p-watch-body tr[data-id="' + (S.par.id || '') + '"]'); if (wr) wr.classList.add('on');   // resalta la nueva al instante
}

/* ── Popups ── */
function cerrarPopups() { document.querySelectorAll('.it-pop').forEach((x) => x.remove()); }
function posicionar(m, ancla, derecha) {
  const r = ancla.getBoundingClientRect(); const w = m.offsetWidth || 220;
  m.style.top = (r.bottom + 6) + 'px';
  m.style.left = Math.max(8, Math.min(derecha ? r.right - w : r.left, window.innerWidth - w - 8)) + 'px';
}
function cierreFuera(m, ancla) {
  const fn = (ev) => { if (!m.contains(ev.target) && ev.target !== ancla && !ancla.contains(ev.target)) { m.remove(); document.removeEventListener('click', fn); } };
  setTimeout(() => document.addEventListener('click', fn), 10);
}

/* [UNIFICADO] Selector de monedas compartido de Análisis (el de Liquidity Pools). */
function menuMonedasDesde(ancla) {
  cerrarPopups();
  abrirSelectorPares(ancla, { actual: S.par && S.par.id, alSeleccionar: (id) => {
    const p = D.PARES.find((x) => x.id === id); if (p) setSimbolo(p);
  } });
}
function menuMonedas() { menuMonedasDesde(document.getElementById('it-coin')); }

function menuTf() {
  if (document.getElementById('it-tfmenu')) { cerrarPopups(); return; }
  cerrarPopups();
  const ancla = document.getElementById('it-tf-btn');
  const m = document.createElement('div'); m.className = 'it-pop it-tfmenu'; m.id = 'it-tfmenu';
  m.innerHTML = D.TFS.map((t) => `<button class="it-tf-it ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${esc(t.n)}</button>`).join('');
  document.body.appendChild(m); posicionar(m, ancla);
  m.querySelectorAll('.it-tf-it').forEach((b) => b.onclick = () => {
    if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { cerrarPopups(); S._rep.confirmar(anIdioma() === 'es' ? 'cambiar la temporalidad' : 'change the timeframe', () => b.onclick()); return; }
    S.tf = b.dataset.tf; cerrarPopups();
    const btn = document.getElementById('it-tf-btn'); if (btn) btn.childNodes[0].nodeValue = ((D.TFS.find((t) => t.id === S.tf) || {}).n || S.tf) + ' ';
    cargarChart();
  });
  cierreFuera(m, ancla);
}

function menuInd() {
  if (document.getElementById('it-inmenu')) { cerrarPopups(); return; }
  cerrarPopups();
  const ancla = document.getElementById('it-in-btn');
  const m = document.createElement('div'); m.className = 'it-pop it-inmenu'; m.id = 'it-inmenu';
  const item = (it) => `<button class="it-in-it ${S.ind[it.k] ? 'on' : ''}" data-k="${it.k}"><span class="it-in-ck">${S.ind[it.k] ? '✓' : ''}</span><span class="it-in-nm">${esc(it.nm)}</span>${it.sig ? '<span class="it-in-sig" title="Long/short signals">L/S</span>' : ''}</button>`;
  const grupo = (t, arr) => `<div class="it-pop-tit">${t}</div>` + arr.map(item).join('');
  const n = Object.values(S.ind).filter(Boolean).length;
  m.innerHTML = `<div class="it-in-head"><span>${n} active</span><button class="it-in-clear" type="button">Clear all</button></div>`
    + grupo('Moving averages', INDS.filter((i) => i.tipo === 'ma'))
    + grupo('Overlays & bands', INDS.filter((i) => i.tipo === 'overlay'))
    + grupo('Oscillators', INDS.filter((i) => i.tipo === 'pane'));
  document.body.appendChild(m); posicionar(m, ancla, true);
  m.querySelectorAll('.it-in-it').forEach((b) => b.onclick = () => {
    const k = b.dataset.k; S.ind[k] = !S.ind[k];
    b.classList.toggle('on', S.ind[k]); b.querySelector('.it-in-ck').textContent = S.ind[k] ? '✓' : '';
    const hc = m.querySelector('.it-in-head span'); if (hc) hc.textContent = Object.values(S.ind).filter(Boolean).length + ' active';
    actualizarIndBtn(); pintarChart();
  });
  const clr = m.querySelector('.it-in-clear');
  if (clr) clr.onclick = () => { S.ind = {}; actualizarIndBtn(); pintarChart(); cerrarPopups(); };
  cierreFuera(m, ancla);
}
function actualizarIndBtn() {
  const btn = document.getElementById('it-in-btn'); if (!btn) return;
  const n = Object.values(S.ind).filter(Boolean).length;
  let t = btn.childNodes[0];
  if (!t || t.nodeType !== 3) { t = document.createTextNode(''); btn.insertBefore(t, btn.firstChild); }   // garantiza el nodo de texto → el conteo SIEMPRE se actualiza
  t.nodeValue = 'Indicators' + (n ? ' · ' + n : '') + ' ';
}

/* ── CHART ── */
async function cargarChart() {
  if (S._rep && (S._rep.activo() || S._rep.eligiendo())) S._rep.salir(true);   // otra moneda/TF: se sale del replay
  S.tfScan = {}; _scanAt = 0;   // al cambiar de par/temporalidad, se vuelven a escanear las oportunidades
  const par = S.par, gen = ++S._chartGen;   // CADA carga (otra moneda o TF) invalida a las anteriores: una selección vieja que resuelva tarde NO pisa la gráfica nueva (causa del "precio del anterior" + mechazo al cambiar rápido)
  if (_stream) { try { _stream.cerrar(); } catch (_) {} _stream = null; _streamKey = ''; }   // corta el stream anterior antes de recargar otra moneda/temporalidad
  const title = document.getElementById('it-chart-title');
  if (title) title.textContent = 'CHART · ' + par.id + 'USD';
  let v;
  try { v = await D.velas(par.s, S.tf, 3000); }   // historial profundo PAGINADO (análisis / backtesting hacia atrás)
  catch (_) { if (gen !== S._chartGen) return; S.velas = []; const cv = document.getElementById('it-cv'); if (cv) cv.innerHTML = '<div class="it-legend" id="it-legend"></div>' + vacio('Could not reach the market data feed.'); return; }
  if (gen !== S._chartGen) return;   // otra moneda/TF más reciente ya ganó: descartar
  S.velas = v;
  // velas en el formato de la barra de dibujo (t en segundos → la barra normaliza a ms)
  S.velasDib = S.velas.map((c) => ({ t: c.time, o: c.open, h: c.high, l: c.low, c: c.close, v: c.volume }));
  pintarChart();
  montarDibujo();            // la barra de herramientas (una vez)
  conectarStream();          // velas EN VIVO por WebSocket (chart + indicadores + confluencia)
}

/* ── Velas EN VIVO (WebSocket de Binance) ──
   La vela en formación se actualiza en CADA tick (barato). Al CERRAR una vela
   (k.x) se recalculan indicadores y confluencia: así los indicadores avanzan
   solos y la confluencia dispara en vivo cuando se forma la combinación. ── */
let _stream = null, _streamKey = '';
function conectarStream() {
  const key = S.par.s + '|' + S.tf;
  if (_streamKey === key && _stream) return;
  if (_stream) { try { _stream.cerrar(); } catch (_) {} _stream = null; }
  _streamKey = key;
  try { _stream = D.streamVelas(S.par.s, S.tf, onKlineInst); } catch (_) { _stream = null; }
}
/* FLUIDEZ de la vela en formación (igual que Footprints): en vez de saltar al
   nuevo precio en cada tick, el valor MOSTRADO persigue al real con easing cada
   frame. Se reinicia al reconstruir el chart (pintarChart pone S._eDispC = null)
   y al abrir una vela nueva. */
function easeVelaInst() {
  if (S._eRaf) return;                       // ya hay un frame programado
  const paso = () => {
    S._eRaf = null;
    const c = S._eTarget; if (!c || !S.serieVela) return;
    const k = 0.25;
    S._eDispC += (c.close - S._eDispC) * k;
    S._eDispH += (c.high - S._eDispH) * k;
    S._eDispL += (c.low - S._eDispL) * k;
    const h = Math.max(S._eDispH, c.open, S._eDispC), l = Math.min(S._eDispL, c.open, S._eDispC);
    try { S.serieVela.update({ time: c.time, open: c.open, high: h, low: l, close: S._eDispC }); } catch (_) {}
    const rng = Math.abs(c.high - c.low) || Math.abs(c.close) * 1e-4 || 1;
    if ((Math.abs(c.close - S._eDispC) + Math.abs(c.high - S._eDispH) + Math.abs(c.low - S._eDispL)) / rng > 1.5e-3) {
      S._eRaf = requestAnimationFrame(paso);
    } else {                                 // ya llegó: fija el valor real exacto
      S._eDispC = c.close; S._eDispH = c.high; S._eDispL = c.low;
      try { S.serieVela.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {}
    }
  };
  S._eRaf = requestAnimationFrame(paso);
}
function onKlineInst(k) {
  if (!S.serieVela || !S.velas.length || !k) return;
  if (S._rep && S._rep.tick()) return;   // replay activo: el stream no pinta
  const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v };
  if (!(c.close > 0)) return;
  const last = S.velas[S.velas.length - 1];
  let nueva = false;
  if (c.time === last.time) { S.velas[S.velas.length - 1] = c; }        // misma vela en formación
  else if (c.time > last.time) { S.velas.push(c); nueva = true; }        // nueva vela
  else return;                                                           // vela vieja → ignorar
  if (nueva) { S._eDispC = c.open; S._eDispH = c.open; S._eDispL = c.open; }                 // la vela nueva crece desde su apertura
  else if (S._eDispC == null) { S._eDispC = c.close; S._eDispH = c.high; S._eDispL = c.low; } // tras reconstruir el chart: arranca del valor real, sin salto
  S._eTarget = c; easeVelaInst();
  try { if (S.serieVol) S.serieVol.update({ time: c.time, value: c.volume, color: c.close >= c.open ? 'rgba(46,232,106,.26)' : 'rgba(255,91,110,.26)' }); } catch (_) {}
  pintarPrecioVivo(c.close);
  if (k.x === true) {        // vela CERRADA → recalcular indicadores + confluencia
    S.velasDib = S.velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume }));
    if (S._capa) try { S._capa.recalc(); } catch (_) {}
    rerenderVivo();
    revisarConfluenciaViva();
  }
}
function pintarPrecioVivo(precio) {
  if (S.ultTicker) S.ultTicker.last = precio;
  const px = document.getElementById('it-top-px');
  if (px) { px.textContent = fmtP(precio); px.className = 'it-px ' + cls(S.ultTicker ? S.ultTicker.chgPct : 0); }
  try { actualizarAnalista(); } catch (_) {}   // el analista lee la posición vs VWAP en cada tick
}
/* Re-render al cerrar vela SIN perder la vista: si el usuario estaba pegado al
   borde derecho, se sigue la última vela; si estaba estudiando historial, se
   respeta su zoom/posición exacta. */
function rerenderVivo() {
  let vr = null, atEdge = true;
  try { const ts0 = S.chart.timeScale(); vr = ts0.getVisibleLogicalRange(); if (vr) atEdge = vr.to >= (S.velas.length - 2); } catch (_) {}
  pintarChart();
  if (!atEdge && vr) { try { S.chart.timeScale().setVisibleLogicalRange(vr); } catch (_) {} }
}
function revisarConfluenciaViva() {
  if (!S.conf || !S.conf.anchors.length) return;   // suena aunque el modo de colocar esté apagado
  try {
    ensureRasgos();
    const ras = S.conf.ras, lastIdx = ras.n - 1;
    for (const a of S.conf.anchors) {
      const m = !!(a.cap && rasgosActivos(ras, a.cap) >= 1 && coincideRasgos(ras, a.cap, lastIdx));
      if (m && !a._hot) alertaConfluencia(a);     // dispara SOLO al RE-ALINEARSE (fresca), no en cada vela que siga cumpliendo
      a._hot = m;
    }
  } catch (_) {}
}

/* Asegura la leyenda y la marca de agua como capas persistentes del chart, SIN
   borrar la barra de dibujo (que vive como hermana dentro de #it-cv). */
function asegurarCapas(cv) {
  try { if (getComputedStyle(cv).position === 'static') cv.style.position = 'relative'; } catch (_) {}
  // Capa de la cruceta UNIFORME (misma que Order Block): X punteada blanca + etiquetas amarillas.
  // Se dibuja sincronamente en mousemove, por eso no se retrasa respecto al cursor.
  if (!cv.querySelector('.it-cross')) { const c = document.createElement('canvas'); c.className = 'it-cross'; c.id = 'it-cross'; Object.assign(c.style, { position: 'absolute', inset: '0', pointerEvents: 'none', zIndex: '6' }); cv.appendChild(c); }
  if (!document.getElementById('it-legend')) { const l = document.createElement('div'); l.className = 'it-legend'; l.id = 'it-legend'; cv.appendChild(l); }
  if (!cv.querySelector('.it-wm')) { const w = document.createElement('div'); w.className = 'it-wm'; w.setAttribute('aria-hidden', 'true'); w.innerHTML = '<img src="' + LOGO + '" onerror="this.onerror=null;this.src=\'' + LOGO_ALT + '\'">'; cv.appendChild(w); }
}

/* Cruceta uniforme de VWAP Pro: dibuja la X punteada blanca y las etiquetas
   amarillas (precio a la derecha, fecha abajo) leyendo la geometria del chart LC.
   Sincrona en cada mousemove => sin retraso. */
function dibujarCruzIT() {
  const cross = document.getElementById('it-cross'), cv = document.getElementById('it-cv');
  if (!cross || !cv || !S.chart || !S.serieVela) return;
  let psW = 64, tsH = 26;
  try { psW = S.chart.priceScale('right').width() || 64; } catch (_) {}
  try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const W = cv.clientWidth, H = cv.clientHeight, ts = S.chart.timeScale(), V = S.velas || [];
  pintarCruceta(cross, cv, {
    x1: W - psW, y1: H - tsH, mDer: psW, yTime: H - tsH,
    priceAt: (cy) => { try { const p = S.serieVela.coordinateToPrice(cy); return (p == null) ? null : p; } catch (_) { return null; } },
    timeAt: (cx) => { try { const lg = ts.coordinateToLogical(cx); if (lg == null) return null; const i = Math.max(0, Math.min(V.length - 1, Math.round(lg))); return V[i] ? V[i].time : null; } catch (_) { return null; } },
    fmt: (p) => (p < 1 ? p.toFixed(6) : p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: p < 100 ? 4 : 2 })),
    fmtFecha: (t) => { const dd = new Date(t * 1000); return dd.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  }, S._cursor);
}

function pintarChart() {
  if (!window.LightweightCharts || !S.velas.length) return;
  const LC = window.LightweightCharts;
  const cv = document.getElementById('it-cv'); if (!cv) return;
  try { if (S.chart) S.chart.remove(); } catch (_) {}
  S.chart = null; S.marks = []; S.marksApi = null;
  asegurarCapas(cv);

  const chart = LC.createChart(cv, {
    autoSize: true, localization: { locale: 'en', priceFormatter: (p) => { const v = +p; if (!isFinite(v)) return ''; const a = Math.abs(v); return v.toFixed(a >= 10 ? 2 : a >= 1 ? 4 : a >= 0.1 ? 3 : a >= 0.001 ? 5 : 7); } },   // precio sin punto de miles
    layout: { background: { color: 'transparent' }, textColor: '#7d8794', fontFamily: '"Chakra Petch", ui-monospace, monospace', attributionLogo: false, panes: { separatorColor: '#232b35' } },
    grid: { vertLines: { color: 'rgba(35,43,53,.45)' }, horzLines: { color: 'rgba(35,43,53,.45)' } },
    rightPriceScale: { borderColor: '#232b35', scaleMargins: { top: 0.08, bottom: 0.08 }, mode: LC.PriceScaleMode ? LC.PriceScaleMode.Normal : 0 },
    timeScale: { borderColor: '#232b35', timeVisible: true, secondsVisible: false, barSpacing: 9, rightOffset: 6, minBarSpacing: 1 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart; aplicarEjeLC(chart); const V = S.velas;
  // Cruceta uniforme: un solo cableado para toda la vida del modulo (el chart se
  // reconstruye, pero #it-cv persiste).
  if (!S._cruzWired) {
    S._cruzWired = true;
    cv.addEventListener('mousemove', (e) => { const r = cv.getBoundingClientRect(); const lx = e.clientX - r.left, ly = e.clientY - r.top; S._cursor = { x: lx, y: ly }; dibujarCruzIT(); let pw = 64, th = 26; try { pw = S.chart.priceScale('right').width() || 64; } catch (_) {} try { th = S.chart.timeScale().height() || 26; } catch (_) {} cv.style.cursor = (lx > r.width - pw) ? 'ns-resize' : (ly > r.height - th ? 'ew-resize' : (S._vwapHover ? 'pointer' : 'crosshair')); });   // cursor TradingView: cruz en plot, ↕ eje precios, ↔ eje fechas; MANITO sobre el VWAP (indica que es clickable)
    cv.addEventListener('mouseleave', () => { S._cursor = null; dibujarCruzIT(); fijarHoverVWAP(null); });
    cv.addEventListener('mousedown', (e) => { if (e.button === 0) S._vwapDown = { x: e.clientX, y: e.clientY }; });
    cv.addEventListener('click', (e) => { if (!S._vwapHover || (S.conf && S.conf.on)) return; const d = S._vwapDown; if (d && (Math.abs(e.clientX - d.x) > 5 || Math.abs(e.clientY - d.y) > 5)) return; e.stopPropagation(); abrirAjustesVWAP(); });
  }
  const vela = serieVirtual({ clave: 'institutional', chart, LC, opciones: { priceFormat: precioFmt(V.length ? V[V.length - 1].close : 0), priceLineVisible: true, lastValueVisible: true }, onCambio: () => rerenderVivo() });   // serie "virtual": velas, huecas, barras, línea… (botón de las velitas)
  vela.setData(V.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }))); S.serieVela = vela;
  if (!S._tipoBtn) { S._tipoBtn = true; botonTipo(document.getElementById('it-tipo'), { clave: 'institutional', serie: null, es: () => anIdioma() === 'es', onCambio: (t) => { try { S.serieVela && S.serieVela.cambiarTipo(t); } catch (_) {} } }); }
  if (!S._velasFull) S._velasFull = velasConReplay(S, () => S._rep);   // durante el replay, S.velas = solo las velas visibles: indicadores, VWAP, confluencia y analista reaccionan vela a vela
  if (!S._rep) S._rep = crearReplay({ host: () => document.getElementById('it-cv'), getChart: () => S.chart, boton: document.getElementById('it-replay'), es: () => anIdioma() === 'es', getVelas: () => S._velasFull(),
    aplicar: (vis, viva) => { rerenderVivo(); if (viva) { try { S.serieVela.update(viva); } catch (_) {} } const u = (viva || vis[vis.length - 1]); if (u) pintarPrecioVivo(u.close); },
    vivo: (c) => { try { S.serieVela.update(c); } catch (_) {} pintarPrecioVivo(c.close); },
    alSalir: () => { S.velasDib = S._velasFull().map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })); pintarChart(); try { S.chart.timeScale().scrollToRealTime(); } catch (_) {} } });
  // Capa de indicadores (los 50 de Multichart), montada sobre este chart.
  try { const est = S._capa && S._capa.estado(); if (S._capa) S._capa.destruir(); S._capa = montarCapaInd({ chart, serie: vela, body: document.getElementById('it-cv'), el: document.getElementById('it-ind'), getVelas: () => S.velas, estado: est, excluir: ['vol'] }); } catch (_) { S._capa = null; }
  try { S._aj = montarAjustes({ host: document.getElementById('it-cv'), getChart: () => S.chart, getSeries: () => [S.serieVela], caps: { cursor: false } }); } catch (_) {}
  S._eDispC = null; S._eTarget = null; if (S._eRaf) { cancelAnimationFrame(S._eRaf); S._eRaf = null; }   // reinicia el easing de la vela en vivo al reconstruir
  S.serieVol = null;   // el volumen ya no es una serie: lo pinta el módulo de Catalyst (volumen.js) en la capa fx, con hover (zoom + volumen real de la vela)

  const refs = [];
  const gap = (pts) => pts.map((p) => p.value == null ? { time: p.time } : { time: p.time, value: p.value });
  const linea = (nm, k, pts, color, pane, w, opt) => {
    if (!pts || !pts.length) return null;
    const s = chart.addSeries(LC.LineSeries, Object.assign({ color, lineWidth: w || 1, priceLineVisible: false, lastValueVisible: false }, opt || {}), pane || 0);
    s.setData(gap(pts)); if (nm) refs.push({ nm, k, serie: s, color }); return s;
  };
  // Los indicadores van en try/catch: si uno fallara, las velas SIEMPRE se dibujan.
  try {
    // ── Medias móviles ──
    if (S.ind.EMA9) linea('EMA 9', 'EMA9', ema(V, 9), '#f0b90b');
    if (S.ind.EMA20) linea('EMA 20', 'EMA20', ema(V, 20), '#4aa3ff');
    if (S.ind.EMA50) linea('EMA 50', 'EMA50', ema(V, 50), '#E8B84B');
    if (S.ind.EMA100) linea('EMA 100', 'EMA100', ema(V, 100), '#c678dd');
    if (S.ind.EMA200) linea('EMA 200', 'EMA200', ema(V, 200), '#ff5b6e', 0, 2);
    if (S.ind.SMA) linea('SMA 20', 'SMA', sma(V, 20), '#9fb0c2');
    if (S.ind.WMA) linea('WMA 20', 'WMA', wma(V, 20), '#38bdf8');
    if (S.ind.HMA) linea('HMA 20', 'HMA', hma(V, 20), '#a3e635', 0, 2);
    if (S.ind.DEMA) linea('DEMA 20', 'DEMA', dema(V, 20), '#fb7185');
    if (S.ind.TEMA) linea('TEMA 20', 'TEMA', tema(V, 20), '#e879f9');
    if (S.ind.VWMA) linea('VWMA 20', 'VWMA', vwma(V, 20), '#f0b90b');
    if (S.ind.ALMA) linea('ALMA 20', 'ALMA', alma(V, 20), '#38bdf8');
    if (S.ind.ZLEMA) linea('ZLEMA 20', 'ZLEMA', zlema(V, 20), '#a3e635');
    if (S.ind.KAMA) linea('KAMA 10', 'KAMA', kama(V, 10), '#fb7185', 0, 2);
    // ── Overlays con bandas / tendencia (coloreados; sin marcas L/S) ──
    S.vwapCfg.on = !!S.ind.VWAP;   // el menú de indicadores y la ventana de ajustes comparten el mismo interruptor
    if (S.ind.VWAP) { const C = S.vwapCfg, vb = vwapBands(V, C.bands === false ? 0 : (+C.bandK || 2), undefined, C.source || 'hlc3', C.anchor || 'auto'); S._vwapFx = vb; const lw = +C.lw || 2; linea('VWAP', 'VWAP', vb.mid, `rgb(${C.col || '198,120,221'})`, 0, lw, { lastValueVisible: true, title: 'VWAP' }); if (C.bands !== false) { linea(null, null, vb.up, `rgba(${C.col || '198,120,221'},.5)`); linea(null, null, vb.lo, `rgba(${C.col || '198,120,221'},.5)`); } }
    if (false) { const vb = vwapBands(V, 2); S._vwapFx = vb; linea('VWAP', 'VWAP', vb.mid, '#c678dd', 0, 2, { lastValueVisible: true, title: 'VWAP' }); linea(null, null, vb.up, 'rgba(198,120,221,.5)'); linea(null, null, vb.lo, 'rgba(198,120,221,.5)'); }   // tag "VWAP" morado en la línea central (no toca la iluminación)
    if (S.ind.BOLL) { const b = bollinger(V, 20, 2); linea('Bollinger', 'BOLL', b.middle, 'rgba(150,160,175,.6)'); linea(null, null, b.upper, 'rgba(120,180,255,.65)'); linea(null, null, b.lower, 'rgba(120,180,255,.65)'); }
    if (S.ind.DONCH) { const d = donchian(V, 20); linea('Donchian', 'DONCH', d.upper, 'rgba(232,184,75,.6)'); linea(null, null, d.lower, 'rgba(232,184,75,.6)'); }
    if (S.ind.KELT) { const k = keltner(V, 20, 2); linea('Keltner', 'KELT', k.upper, 'rgba(198,120,221,.6)'); linea(null, null, k.middle, 'rgba(198,120,221,.3)'); linea(null, null, k.lower, 'rgba(198,120,221,.6)'); }
    if (S.ind.ENV) { const e = envelopes(V, 20, 2.5); linea('Envelopes', 'ENV', e.middle, 'rgba(159,176,194,.55)'); linea(null, null, e.upper, 'rgba(232,184,75,.55)'); linea(null, null, e.lower, 'rgba(232,184,75,.55)'); }
    // Parabolic SAR: puntos verdes (alcista) / rojos (bajista)
    if (S.ind.PSAR) {
      const ps = psar(V);
      linea('Parabolic SAR', 'PSAR', ps.map((p) => ({ time: p.time, value: p.dir === 1 ? p.value : null })), '#2ee86a', 0, 1, { pointMarkersVisible: true, lineVisible: false, pointMarkersRadius: 1.8 });
      linea(null, null, ps.map((p) => ({ time: p.time, value: p.dir === -1 ? p.value : null })), '#ff5b6e', 0, 1, { pointMarkersVisible: true, lineVisible: false, pointMarkersRadius: 1.8 });
    }
    // Supertrend: tramo verde (alcista) / rojo (bajista)
    if (S.ind.ST) {
      const st = supertrend(V, 10, 3);
      linea('Supertrend', 'ST', st.map((p) => ({ time: p.time, value: p.dir === 1 ? p.value : null })), '#2ee86a', 0, 2);
      linea(null, null, st.map((p) => ({ time: p.time, value: p.dir === -1 ? p.value : null })), '#ff5b6e', 0, 2);
    }
    // ── Osciladores en panel propio ──
    let pane = 1; const abrir = () => { const p = pane; pane++; try { const ps = chart.panes(); if (ps[p]) ps[p].setHeight(72); } catch (_) {} return p; };
    if (S.ind.RSI) linea('RSI 14', 'RSI', rsi(V, 14), '#E8B84B', abrir());
    if (S.ind.MACD) { const p = abrir(); const m = macd(V); chart.addSeries(LC.HistogramSeries, {}, p).setData(m.histogram.map((x) => ({ time: x.time, value: x.value, color: x.value >= 0 ? 'rgba(46,232,106,.5)' : 'rgba(255,91,110,.5)' }))); linea('MACD', 'MACD', m.macd, '#E8B84B', p); linea(null, null, m.signal, '#ffffff', p); }
    if (S.ind.STOCH) { const p = abrir(); const st = stochastic(V); linea('Stoch %K', 'STOCH', st.k, '#E8B84B', p); linea(null, null, st.d, '#4aa3ff', p); }
    if (S.ind.ATR) linea('ATR 14', 'ATR', atr(V, 14), '#c678dd', abrir());
    if (S.ind.CCI) linea('CCI 20', 'CCI', cci(V, 20), '#4aa3ff', abrir());
    if (S.ind.WILL) linea('Williams %R', 'WILL', williams(V, 14), '#E8B84B', abrir());
    if (S.ind.OBV) linea('OBV', 'OBV', obv(V), '#2ee86a', abrir());
    if (S.ind.ROC) linea('ROC 12', 'ROC', roc(V, 12), '#ff9f43', abrir());
    if (S.ind.ADX) { const p = abrir(); const a = adx(V, 14); linea('ADX 14', 'ADX', a.adx, '#E8B84B', p, 2); linea(null, null, a.plus, '#2ee86a', p); linea(null, null, a.minus, '#ff5b6e', p); }
    if (S.ind.MFI) linea('MFI 14', 'MFI', mfi(V, 14), '#38bdf8', abrir());
    if (S.ind.AO) { const p = abrir(); const ao = awesome(V); chart.addSeries(LC.HistogramSeries, {}, p).setData(ao.map((x, i) => ({ time: x.time, value: x.value, color: (i && ao[i - 1] && x.value >= ao[i - 1].value) ? 'rgba(46,232,106,.6)' : 'rgba(255,91,110,.6)' }))); refs.push({ nm: 'Awesome Osc.', k: 'AO', serie: null, color: '#9fb0c2' }); }
    if (S.ind.MOM) linea('Momentum', 'MOM', momentum(V, 10), '#a3e635', abrir());
    if (S.ind.STDDEV) linea('Std Deviation', 'STDDEV', stddev(V, 20), '#c678dd', abrir());
    if (S.ind.UO) linea('Ultimate Osc.', 'UO', ultimate(V), '#E8B84B', abrir());
    if (S.ind.CMF) linea('Chaikin MF', 'CMF', cmf(V, 20), '#38bdf8', abrir());
    if (S.ind.STOCHRSI) { const p = abrir(); const sr = stochRsi(V); linea('Stoch RSI %K', 'STOCHRSI', sr.k, '#E8B84B', p); linea(null, null, sr.d, '#4aa3ff', p); }
    if (S.ind.PPO) { const p = abrir(); const pp = ppo(V); chart.addSeries(LC.HistogramSeries, {}, p).setData(pp.histogram.map((x) => ({ time: x.time, value: x.value, color: x.value >= 0 ? 'rgba(46,232,106,.5)' : 'rgba(255,91,110,.5)' }))); linea('PPO', 'PPO', pp.ppo, '#E8B84B', p); linea(null, null, pp.signal, '#ffffff', p); }
    if (S.ind.TRIX) { const p = abrir(); const tx = trix(V, 15); linea('TRIX 15', 'TRIX', tx.trix, '#E8B84B', p); linea(null, null, tx.signal, '#ff9f43', p); }
    if (S.ind.VORTEX) { const p = abrir(); const vx = vortex(V, 14); linea('Vortex VI+', 'VORTEX', vx.plus, '#2ee86a', p); linea(null, null, vx.minus, '#ff5b6e', p); }
    if (S.ind.AROON) { const p = abrir(); const ar = aroon(V, 14); linea('Aroon Up', 'AROON', ar.up, '#2ee86a', p); linea(null, null, ar.down, '#ff5b6e', p); }
    if (S.ind.FISHER) { const p = abrir(); const fi = fisher(V, 9); linea('Fisher', 'FISHER', fi.fisher, '#E8B84B', p); linea(null, null, fi.trigger, '#4aa3ff', p); }
    if (S.ind.CMO) linea('CMO 14', 'CMO', cmo(V, 14), '#c678dd', abrir());
  } catch (_) {}

  S.legendRefs = refs;
  // Vista por defecto: ~190 velas recientes (mucha gráfica y legible), con miles más a la izquierda.
  try {
    const ts = chart.timeScale();
    const vis = Math.min(V.length, 190);
    ts.setVisibleLogicalRange({ from: V.length - vis, to: V.length + 2 });
    ts.subscribeVisibleLogicalRangeChange(() => sincronizarDib());
  } catch (_) {}
  // Cada paso AISLADO: si uno fallara con datos reales, NO puede saltarse el
  // siguiente. Antes, un fallo aquí dejaba el clic derecho (orden.js) sin cablear
  // aunque la confluencia sí quedaba montada: justo el sintoma reportado.
  try { pintarIndLegend(); } catch (_) {}   // leyenda ESTÁTICA de indicadores activos
  try { sincronizarDib(); } catch (_) {}
  try { calcularSenales(); } catch (_) {}   // panel SIGNALS (rating técnico)
  try { montarConfluencia(); sincronizarConf(); } catch (_) {}   // overlay + libreta de confluencia
  try { conectarOrdenesChart(); } catch (_) {}   // clic derecho → menú operar/alerta (orden.js). AISLADO.
  try { actualizarAnalista(); } catch (_) {}      // analista VWAP (Jesús): lectura inmediata al redibujar
  try { animarVWAP(); } catch (_) {}              // capa fx: volumen (módulo de Catalyst), hover del VWAP e iluminación
}

/* ── Puente con la barra de dibujo (misma de Smart/Heat/Liquidity Pools) ──
   Construye la geometría que esa barra espera { W,H,x1,y1,pMin,pMax,Y,ancho,
   paso,fin } a partir de la API de coordenadas de lightweight-charts (escala
   lineal), para que los trazos se peguen a precio/tiempo igual que allí. */
function geoDib() {
  const cv = document.getElementById('it-cv');
  if (!S.chart || !S.serieVela || !cv) return null;
  let ts; try { ts = S.chart.timeScale(); } catch (_) { return null; }
  const W = cv.clientWidth, H = cv.clientHeight;
  let x1; try { x1 = ts.width(); } catch (_) { x1 = W; }
  if (!(x1 > 0)) x1 = W;
  let y1; try { const p = S.chart.panes(); y1 = (p && p[0]) ? p[0].getHeight() : H; } catch (_) { y1 = H; }
  if (!(y1 > 0)) y1 = H;
  let vr; try { vr = ts.getVisibleLogicalRange(); } catch (_) { vr = null; }
  if (!vr) return null;
  const nV = S.velas.length;
  let iA = Math.max(0, Math.min(nV - 1, Math.ceil(vr.from)));
  let iB = Math.max(0, Math.min(nV - 1, iA + 1));
  let paso, b;
  const xA = ts.logicalToCoordinate(iA), xB = ts.logicalToCoordinate(iB);
  if (xA == null || xB == null || iB === iA) { paso = (ts.options().barSpacing) || 9; b = (xA != null) ? xA - paso * iA : 0; }
  else { paso = (xB - xA) / (iB - iA); b = xA - paso * iA; }
  if (!(paso > 0)) paso = 9;
  const pri = 0.5 - b / paso;
  const ancho = x1 / paso;
  const fin = pri + ancho;
  const pMax = S.serieVela.coordinateToPrice(0);
  const pMin = S.serieVela.coordinateToPrice(y1);
  const Y = (p) => { const c = S.serieVela.priceToCoordinate(p); return (c == null) ? (y1 * (pMax - p) / ((pMax - pMin) || 1)) : c; };
  if (pMax == null || pMin == null) return null;
  return { W, H, x1, y1, pMin, pMax, Y, ancho, paso, fin };
}
let _syncPend = false;
function sincronizarDib() {
  if (!S.barra) return;
  if (_syncPend) return; _syncPend = true;
  requestAnimationFrame(() => { _syncPend = false; const g = geoDib(); if (g) try { S.barra.redibujar(g, S.velasDib, S.par.id); } catch (_) {} });
}
async function montarDibujo() {
  if (S.dibMontada) { sincronizarDib(); return; }
  const cv = document.getElementById('it-cv'); if (!cv) return;
  const mb = await cargarBarra(); if (!mb) return;
  try {
    S.barra = mb(cv);
    if (S.barra && S.barra._tools) S.barra._tools.classList.add('nv-oculta');   // auto-ocultable, con pestaña (no come gráfica)
    // estado.js arranca con par:'BTC' y sin 'dibujos'; si el 1.er par coincide,
    // la barra no dispara cargarDib → lo inicializamos aquí para la moneda actual.
    try { if (_nivN && _cargarDib) { _nivN.seccion = 'confluence'; _nivN.par = S.par.id; _cargarDib(); } } catch (_) {}
    S.dibMontada = true;
    if (window.ResizeObserver && !S._cvObs) { S._cvObs = new ResizeObserver(() => sincronizarDib()); S._cvObs.observe(cv); }
    sincronizarDib();
  } catch (_) { S.barra = null; }
}

/* ══════════════════════════════════════════════════════════════════════
   ANALISTA VWAP (Jesús) — la píldora central del chart. El motor vive en
   vwap-analista.js (leerVWAP): dice DÓNDE está el precio respecto al VWAP y
   sus bandas y cuál es la mejor jugada. Aquí va la UI, con la MISMA dinámica
   que los analistas de Smart Pools: avatar + título, texto escrito letra a
   letra, botón ES/EN y "por qué lo digo" con el detalle punto por punto. ══ */
const AN_UI = {
  en: { why: 'Why I say this', hide: 'Hide', live: 'live read', nota: 'This is a reading of the VWAP to guide your own analysis, not financial advice.' },
  es: { why: 'Por qué lo digo', hide: 'Ocultar', live: 'lectura en vivo', nota: 'Esto es una lectura del VWAP para guiar tu propio análisis. No es consejo financiero.' }
};
const AN_TAG = {
  sobreSup: { en: 'Above +2σ', es: 'Sobre +2σ' },
  tocaSup: { en: 'Upper band', es: 'Banda sup.' },
  premium: { en: 'Premium', es: 'Premium' },
  centro: { en: 'At the VWAP', es: 'En el VWAP' },
  descuento: { en: 'Discount', es: 'Descuento' },
  tocaInf: { en: 'Lower band', es: 'Banda inf.' },
  sobreInf: { en: 'Below −2σ', es: 'Bajo −2σ' }
};
const anL = (f, lang) => (f && typeof f === 'object') ? (f[lang] != null ? f[lang] : f.en) : (f == null ? '' : f);
function anIdioma() { try { return (document.documentElement.lang || 'en').toLowerCase().startsWith('es') ? 'es' : 'en'; } catch (_) { return 'en'; } }

function montarAnalista(ov) {
  const root = ov || document;
  const wrap = root.querySelector('#it-analyst-wrap');
  const btn = root.querySelector('#it-analyst-btn');
  if (!wrap || !btn) return;
  if (!S.analista) S.analista = { lang: anIdioma(), abierto: false, clave: '', msg: null, det: false };
  // Posición guardada de la etiqueta (carril horizontal). Por defecto va a la IZQUIERDA (CSS left:150px).
  try { const x = parseFloat(localStorage.getItem('it-an-x')); if (isFinite(x)) wrap.style.left = x + 'px'; } catch (_) {}
  const alinearPanel = () => { const panel = wrap.querySelector('#it-an-panel'), ph = wrap.parentElement; if (!panel || !ph) return; const phw = ph.clientWidth, wl = parseFloat(getComputedStyle(wrap).left) || 0, pw = Math.min(360, phw * 0.86); if (wl + pw > phw - 8) { panel.style.left = 'auto'; panel.style.right = '0'; } else { panel.style.left = '0'; panel.style.right = 'auto'; } };   // abre el panel hacia el lado que quepa (no se sale)
  btn.onclick = (e) => {
    e.stopPropagation();
    if (btn._moved) { btn._moved = false; return; }   // fue un arrastre, no un clic
    btn.classList.remove('vivo');
    S.analista.abierto = !S.analista.abierto;
    wrap.classList.toggle('abierto', S.analista.abierto);
    if (S.analista.abierto) alinearPanel();
    if (S.analista.abierto && S.analista.msg) { renderPanelAnalista(); escribirAn(wrap.querySelector('[data-an-escribir]')); }
  };
  // Arrastrar la etiqueta por la cabecera (izquierda/derecha) como un carril; se guarda su posición.
  btn.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const ph = wrap.parentElement; if (!ph) return;
    const sx = e.clientX, sLeft = parseFloat(getComputedStyle(wrap).left) || 0; btn._moved = false; wrap.classList.add('arr');
    const mv = (ev) => { const dx = ev.clientX - sx; if (Math.abs(dx) > 4) btn._moved = true; if (!btn._moved) return; const phw = ph.clientWidth, ww = wrap.offsetWidth; const nl = Math.max(8, Math.min(phw - ww - 8, sLeft + dx)); wrap.style.left = nl + 'px'; if (S.analista && S.analista.abierto) alinearPanel(); };
    const up = () => { wrap.classList.remove('arr'); window.removeEventListener('mousemove', mv); window.removeEventListener('mouseup', up); if (btn._moved) { try { localStorage.setItem('it-an-x', String(parseFloat(wrap.style.left) || 0)); } catch (_) {} } };
    window.addEventListener('mousemove', mv); window.addEventListener('mouseup', up);
  });
  if (!S._anDocClose) {
    S._anDocClose = (ev) => {
      const w = document.querySelector('#it-analyst-wrap');
      if (!w || !S.analista || !S.analista.abierto) return;
      if (!w.contains(ev.target)) { S.analista.abierto = false; w.classList.remove('abierto'); }
    };
    document.addEventListener('click', S._anDocClose);
  }
  actualizarAnalista();
}

/* ── Oportunidad del VWAP en VARIAS temporalidades ──
   El analista no se queda en "aquí no hay nada": revisa 15m, 1h, 4h y 1d, puntúa cada una (zona de reacción, VWAP con
   tendencia, estirado…) y te dice en qué temporalidad está la mejor entrada AHORA, con un chip para saltar a ella. */
const TFS_SCAN = ['15m', '1h', '4h', '1d'];
let _scanAt = 0;
function escanearTFs() {
  if (!S.par) return;
  const now = Date.now(); if (now - _scanAt < 15000) return; _scanAt = now;   // como mucho cada 15 s
  const par = S.par.id, sym = S.par.s;
  const tfs = Array.from(new Set([S.tf, ...TFS_SCAN]));
  tfs.forEach((tf) => {
    const usarActual = (tf === S.tf && S.velas && S.velas.length > 30);
    const fin = (v) => { if (!v || v.length < 30 || S.par.id !== par) return; let m; try { m = leerVWAP(v, v[v.length - 1].close, { par, tf }); } catch (_) { m = null; } if (!m) return;
      S.tfScan = S.tfScan || {}; S.tfScan[tf] = { score: scoreVWAP(m), lado: ladoVWAP(m), zona: m.zona, at: now };
      if (S.analista && S.analista.abierto) { try { renderOportunidades(); } catch (_) {} } };
    if (usarActual) fin(S.velas);
    else D.velas(sym, tf, 320).then(fin).catch(() => {});
  });
}
function mejorTF() {
  const sc = S.tfScan || {}; let best = null;
  Object.keys(sc).forEach((tf) => { if (!best || sc[tf].score > sc[best].score) best = tf; });
  return best;
}
function irTF(tf) {
  if (!tf || tf === S.tf) return;
  if (S._rep && (S._rep.activo() || S._rep.eligiendo())) S._rep.salir(true);
  S.tf = tf; const btn = document.getElementById('it-tf-btn'); if (btn) btn.childNodes[0].nodeValue = ((D.TFS.find((t) => t.id === S.tf) || {}).n || S.tf) + ' ';
  cargarChart();
}
function renderOportunidades() {
  const cont = document.querySelector('#it-an-tfrow'); if (!cont) return;
  const sc = S.tfScan || {}, best = mejorTF(), lang = S.analista ? S.analista.lang : anIdioma();
  const nom = (tf) => (D.TFS.find((t) => t.id === tf) || {}).n || tf;
  const tfs = Array.from(new Set([S.tf, ...TFS_SCAN]));
  cont.innerHTML = tfs.map((tf) => { const d = sc[tf]; const lado = d ? d.lado : 'wait';
    return `<button class="it-tfchip l-${lado} ${tf === S.tf ? 'act' : ''} ${tf === best && d && d.score >= 72 ? 'best' : ''}" data-go="${tf}" title="${d ? d.score + '/100' : ''}">${tf === best && d && d.score >= 72 ? '★ ' : ''}${esc(nom(tf))}</button>`;
  }).join('');
  cont.querySelectorAll('[data-go]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); irTF(b.dataset.go); });
  const hint = document.querySelector('#it-an-tfhint');
  if (hint) { if (best && best !== S.tf && sc[best] && sc[best].score >= 72) { const lado = sc[best].lado === 'long' ? (lang === 'es' ? 'largo' : 'long') : sc[best].lado === 'short' ? (lang === 'es' ? 'corto' : 'short') : (lang === 'es' ? 'reacción' : 'reaction'); hint.textContent = (lang === 'es' ? `Mejor oportunidad ahora en ${nom(best)} (${lado}). Toca para ir.` : `Best opportunity now on ${nom(best)} (${lado}). Tap to go.`); hint.style.display = ''; } else { hint.style.display = 'none'; } }
}

function actualizarAnalista() {
  if (!S.analista) return;
  const wrap = document.querySelector('#it-analyst-wrap'); if (!wrap) return;
  if (!S.velas || S.velas.length < 30) return;
  try { escanearTFs(); } catch (_) {}
  const precio = (S.ultTicker && S.ultTicker.last > 0) ? S.ultTicker.last : S.velas[S.velas.length - 1].close;
  let m; try { m = leerVWAP(S.velas, precio, { par: S.par.id, tf: S.tf }); } catch (_) { m = null; }
  if (!m) return;
  const lang = S.analista.lang;
  const btn = document.querySelector('#it-analyst-btn');
  const tag = document.querySelector('#it-an-tag');
  if (btn) btn.className = 'it-an-btn t-' + m.tipo + (S.analista.abierto ? '' : ' vivo');
  if (tag) { tag.textContent = anL(AN_TAG[m.zona] || { en: 'VWAP', es: 'VWAP' }, lang); tag.className = 'it-an-tag c-' + m.tipo; }
  const cambio = (m.clave !== S.analista.clave);
  S.analista.msg = m; S.analista.clave = m.clave;
  if (S.analista.abierto) {
    if (cambio) { renderPanelAnalista(); escribirAn(wrap.querySelector('[data-an-escribir]')); }
    else {
      const tx = wrap.querySelector('.it-an-tx'); if (tx && tx.dataset.hecho) tx.textContent = anL(m.txt, lang);
      const hz = wrap.querySelector('.it-an-hacer'); if (hz) hz.textContent = anL(m.hacer, lang);
    }
  }
}

function renderPanelAnalista() {
  const panel = document.querySelector('#it-an-panel'), wrap = document.querySelector('#it-analyst-wrap');
  if (!panel || !wrap || !S.analista || !S.analista.msg) return;
  const m = S.analista.msg, lang = S.analista.lang, u = AN_UI[lang] || AN_UI.en;
  panel.className = 'it-an-panel t-' + m.tipo;
  wrap.classList.toggle('con-detalle', !!S.analista.det);
  panel.innerHTML = `
    <div class="it-an-cab">
      <img class="it-an-ava2" src="${AVATAR}" alt="Bot 9">
      <div class="it-an-quien"><b>Bot 9 · ${esc(u.live)}</b><span>${esc(anL(m.titulo, lang))}</span></div>
      <button class="it-an-lang" type="button" title="${lang === 'en' ? 'Ver en español' : 'View in English'}">${lang === 'en' ? 'ES' : 'EN'}</button>
    </div>
    <div class="it-an-tx" data-an-escribir="${esc(anL(m.txt, lang))}"></div>
    <div class="it-an-hacer">${esc(anL(m.hacer, lang))}</div>
    <div class="it-an-tfs">
      <div class="it-an-tfs-t">${lang === 'es' ? 'Oportunidad por temporalidad' : 'Opportunity by timeframe'}</div>
      <div class="it-an-tfrow" id="it-an-tfrow"></div>
      <div class="it-an-tfhint" id="it-an-tfhint" style="display:none"></div>
    </div>
    <div class="it-an-acts"><button class="it-an-mas" type="button">${esc(u.why)} ▾</button></div>
    <div class="it-an-det">${(m.detalle || []).map((x) => `<div class="it-an-li">${esc(anL(x, lang))}</div>`).join('')}</div>
    <div class="it-an-nota" style="margin-top:9px;padding-top:8px;border-top:1px solid rgba(255,255,255,.08);font-size:10px;line-height:1.45;opacity:.6">${esc(u.nota)}</div>`;
  const lng = panel.querySelector('.it-an-lang');
  if (lng) lng.onclick = (e) => { e.stopPropagation(); S.analista.lang = (S.analista.lang === 'es') ? 'en' : 'es'; renderPanelAnalista(); escribirAn(panel.querySelector('[data-an-escribir]')); };
  const mas = panel.querySelector('.it-an-mas');
  if (mas) mas.onclick = (e) => { e.stopPropagation(); S.analista.det = !S.analista.det; wrap.classList.toggle('con-detalle', S.analista.det); mas.textContent = S.analista.det ? (u.hide + ' ▴') : (u.why + ' ▾'); };
  try { escanearTFs(); renderOportunidades(); } catch (_) {}
}

function escribirAn(el) {
  if (!el || el.dataset.hecho) return;
  const txt = el.dataset.anEscribir || ''; el.dataset.hecho = '1';
  let n = 0; const t = setInterval(() => { n += 2; el.textContent = txt.slice(0, n); if (n >= txt.length) { el.textContent = txt; clearInterval(t); } }, 13);
}

/* ── Iluminación fluida del VWAP: una luz suave que recorre las 3 líneas como
   un río, en una capa propia encima del chart (no toca la librería). Todo en
   try/catch: si algo fallara, el chart sigue intacto. ── */
function fijarHoverVWAP(hit) {
  const cv = document.getElementById('it-cv'); if (!cv) return;
  const antes = !!S._vwapHover; S._vwapHover = hit || null;
  if (!!hit !== antes) cv.style.cursor = hit ? 'pointer' : '';
}
function guardarVwapCfg() { try { localStorage.setItem('it-vwap-cfg', JSON.stringify(S.vwapCfg)); } catch (_) {} }
function abrirAjustesVWAP() {
  try { abrirVWAPWin(document.body, S.vwapCfg, () => { guardarVwapCfg(); S.ind.VWAP = S.vwapCfg.on !== false; rerenderVivo(); }, anIdioma()); } catch (_) {}
}
function asegurarFx() {
  const cv = document.getElementById('it-cv'); if (!cv) return null;
  let fx = cv.querySelector('.it-vwap-fx');
  if (!fx) { fx = document.createElement('canvas'); fx.className = 'it-vwap-fx'; fx.setAttribute('aria-hidden', 'true'); cv.appendChild(fx); }
  return fx;
}
function animarVWAP() {
  if (S._vwapRAF) return;        // ya hay un bucle vivo
  let lastT = 0;
  const loop = (ts) => {
    S._vwapRAF = requestAnimationFrame(loop);
    if (ts - lastT < 33) return; // ~30 fps: suave y barato
    lastT = ts;
    try { pintarVWAPFx(); } catch (_) {}
  };
  S._vwapRAF = requestAnimationFrame(loop);
}
function pintarVWAPFx() {
  const cv = document.getElementById('it-cv'); if (!cv) return;
  const fx = asegurarFx(); if (!fx) return;
  const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(w * dpr)) { fx.width = Math.round(w * dpr); fx.height = Math.round(h * dpr); fx.style.width = w + 'px'; fx.style.height = h + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  if (!S.chart || !S.serieVela) return;
  // VOLUMEN (módulo de Catalyst): barras abajo, zoom + volumen real al pasar el cursor
  if (S.vwapCfg.volOn !== false) { let taxH = 0; try { taxH = S.chart.timeScale().height() || 0; } catch (_) {} try { dibujarVolumen(g, w, h, { velas: S.velas, chart: S.chart, cfg: S.vwapCfg, now: performance.now(), taxH, logo: null, cursor: S._cursor, lang: anIdioma() }); } catch (_) {} }
  if (!S.ind.VWAP || !S._vwapFx) { fijarHoverVWAP(null); return; }
  let ts0; try { ts0 = S.chart.timeScale(); } catch (_) { return; }
  const now = performance.now();
  // HOVER sobre el VWAP o sus bandas: cursor de mano + rótulo; el clic abre la ventana de ajustes (como en Catalyst)
  try {
    let hit = null;
    if (S._cursor) { const cx = S._cursor.x, cy = S._cursor.y; const vr = ts0.getVisibleLogicalRange();
      for (const [nm, arr] of [['VWAP', S._vwapFx.mid], ['+band', S._vwapFx.up], ['−band', S._vwapFx.lo]]) {
        if (!arr || hit) continue; let px = null, py = null;
        for (let i = Math.max(0, Math.floor((vr && vr.from) || 0)); i < arr.length; i++) { const a = arr[i]; if (a.value == null) { px = null; continue; } let x, y; try { x = ts0.timeToCoordinate(a.time); y = S.serieVela.priceToCoordinate(a.value); } catch (_) { x = null; } if (x == null || y == null) { px = null; continue; } if (x > w) break;
          if (px != null && cx >= Math.min(px, x) - 4 && cx <= Math.max(px, x) + 4) { const dx = x - px, dy = y - py, l2 = dx * dx + dy * dy || 1; let t = ((cx - px) * dx + (cy - py) * dy) / l2; t = Math.max(0, Math.min(1, t)); if (Math.hypot(cx - (px + t * dx), cy - (py + t * dy)) < 10) { hit = { nm, v: a.value, x: cx, y: cy }; break; } }
          px = x; py = y; }
      }
    }
    fijarHoverVWAP(hit);
    if (hit) { const txt = hit.nm + ' ' + fmtP(hit.v) + (anIdioma() === 'es' ? ' · clic: ajustes' : ' · click: settings'); g.save(); g.font = '700 11px "IBM Plex Mono",monospace'; const tw = g.measureText(txt).width + 14; const bx = Math.min(w - tw - 6, hit.x + 12), by = Math.max(4, hit.y - 30); g.fillStyle = 'rgba(13,18,25,.94)'; g.strokeStyle = `rgba(${S.vwapCfg.col || '198,120,221'},.8)`; g.lineWidth = 1; g.beginPath(); g.roundRect ? g.roundRect(bx, by, tw, 22, 6) : g.rect(bx, by, tw, 22); g.fill(); g.stroke(); g.fillStyle = '#eef2f7'; g.textBaseline = 'middle'; g.fillText(txt, bx + 7, by + 11); g.restore(); }
  } catch (_) {}
  if (S.vwapCfg.ilum === false) return;
  const comet = (arr, width, glow, period, fase) => {
    if (!arr || arr.length < 2) return;
    const pts = [];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].value == null) continue;
      let x; try { x = ts0.timeToCoordinate(arr[i].time); } catch (_) { x = null; }
      if (x == null || x < -30 || x > w + 30) continue;
      let y; try { y = S.serieVela.priceToCoordinate(arr[i].value); } catch (_) { y = null; }
      if (y == null) continue;
      pts.push([x, y]);
    }
    if (pts.length < 2) return;
    const frac = (((now + fase) % period) / period);
    const headX = frac * (w + 240) - 120;   // entra por la izquierda, sale por la derecha
    const tail = 150;
    // Glow aditivo SIN shadowBlur (barato): halo ancho tenue + núcleo brillante. shadowBlur por segmento era
    // lo que encarecía el frame; dos trazos normales con 'lighter' dan el mismo brillo a una fracción del costo.
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
    for (let i = 1; i < pts.length; i++) {
      const mx = (pts[i - 1][0] + pts[i][0]) / 2;
      const d = Math.abs(mx - headX);
      if (d > tail) continue;
      const a = 1 - d / tail, x0 = pts[i - 1][0], y0 = pts[i - 1][1], x1 = pts[i][0], y1 = pts[i][1];
      g.strokeStyle = 'rgba(221,170,255,' + (0.05 + 0.20 * a * a).toFixed(3) + ')'; g.lineWidth = width + glow * 0.45;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
      g.strokeStyle = 'rgba(243,214,255,' + (0.12 + 0.74 * a * a).toFixed(3) + ')'; g.lineWidth = width;
      g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    }
    g.globalCompositeOperation = 'source-over'; g.restore();
  };
  comet(S._vwapFx.mid, 2.6, 12, 3600, 0);
  comet(S._vwapFx.up, 1.6, 7, 4300, 1500);
  comet(S._vwapFx.lo, 1.6, 7, 4300, 3000);
}

/* ══════════════════════════════════════════════════════════════════════
   CONFLUENCIA (Fase 3) — marcador multi-indicador + backtesting.
   Con ≥2 indicadores el usuario activa el modo y hace clic: capturamos la
   FIRMA de todos los indicadores activos en esa vela (precio vs cada media,
   MACD vs señal, zona del RSI, dirección del Supertrend, …) y marcamos con una
   tachuela (verde LONG debajo / roja SHORT arriba). Luego se recorre el
   historial y cada vez que esa misma firma vuelve a cumplirse cae otra
   tachuela. El motor (firma/escaneo) está en confluencia.js; aquí va la UI. ══ */
function confActivas() { return Object.keys(S.ind).filter((k) => S.ind[k] && confSoportado(k)); }

function toggleConfluencia() {
  if (!S.conf) S.conf = { on: false, anchors: [], ras: null, hash: '', cursor: null, raf: null, marks: [], matchKey: '', lang: 'en' };
  if (!S.conf.on && confActivas().length < 1) { instruccionesConfluencia(confActivas().length); return; }   // solo bloquea ENCENDER (basta 1 indicador)
  montarConfluencia();
  S.conf.on = !S.conf.on;                       // on = modo COLOCAR (clic + carriles). Las marcas/libreta NO dependen de esto.
  if (S.conf.on) pedirPermisoAlertas();         // al activar, pide permiso de notificaciones (gesto del usuario)
  refrescarConfUI();
  arrancarConfLoop();
}
/* Borra UNA confluencia (la del índice idx) sin tocar las demás. Pensado para
   cuando colocas un punto por equivocación: lo quitas desde su tarjeta. */
function borrarAncla(idx) {
  if (!S.conf || !S.conf.anchors[idx]) return;
  S.conf.anchors.splice(idx, 1);
  S.conf.matchKey = '';
  if (!S.conf.anchors.length) { const g = S.conf.ctx, cc = S.conf.cv; if (g && cc) g.clearRect(0, 0, cc.width, cc.height); }
  refrescarConfUI();
}
function limpiarAnclas() {
  if (!S.conf) return;
  S.conf.anchors = []; S.conf.marks = []; S.conf.matchKey = '';
  refrescarConfUI();
  const g = S.conf.ctx, cc = S.conf.cv; if (g && cc) g.clearRect(0, 0, cc.width, cc.height);
}
/* El botón X junto a "Confluence" DETIENE el modo colocar: tras marcar tus puntos,
   un clic aquí y la gráfica deja de crear una regla nueva cada vez que tocas (las
   alertas ya colocadas SIGUEN ahí). Para volver a colocar, pulsa "Confluence" otra
   vez. Un solo clic, sin parpadeos ni ciclos. Para borrar un punto suelto, la ✕ de
   su tarjeta en la libreta. */
function pararColocar() {
  if (!S.conf) return;
  S.conf.on = false;           // deja de COLOCAR; las marcas/libreta no dependen de esto
  refrescarConfUI();
}
function refrescarConfUI() {
  const b = document.getElementById('it-conf'); if (b) b.classList.toggle('on', !!(S.conf && S.conf.on));
  // La X aparece SOLO mientras colocas: sirve para PARAR de colocar (no para borrar).
  const c = document.getElementById('it-conf-clear'); if (c) c.style.display = (S.conf && S.conf.on) ? 'inline-flex' : 'none';
  renderLibreta();
}

/* Sincroniza la confluencia con el set de indicadores (lo llama pintarChart al
   cambiar/quitar indicadores): si NO queda ningún indicador, se resetea la
   libreta y las anclas; siempre se fuerza el recálculo con el set actual. */
function sincronizarConf() {
  if (!S.conf) { refrescarConfUI(); return; }
  if (confActivas().length === 0) { S.conf.anchors = []; S.conf.marks = []; }   // quitar TODOS los indicadores → reset
  S.conf.matchKey = '';
  refrescarConfUI();
}

/* LIBRETA DE REGLAS (esquina superior derecha). Una TARJETA por cada punto de
   confluencia colocado (LONG y SHORT a la vez), con su lista de reglas: palomita
   verde ✓ si la regla se cumple en la última vela, círculo ○ si está en espera,
   y ✕ roja si quitaste su indicador. Cada tarjeta tiene su ✕ para borrar SOLO
   ese punto (si lo pusiste por error). Se ve siempre que haya puntos colocados,
   aunque apagues el modo de colocar; se oculta al limpiar todo o quedarte sin
   indicadores. */
function renderLibreta() {
  const cont = document.getElementById('it-cv'); if (!cont) return;
  let lib = document.getElementById('it-libreta');
  const anchors = (S.conf && S.conf.anchors) || [];
  const mostrar = !!(S.conf && anchors.length && confActivas().length >= 1);
  if (!mostrar) { if (lib) lib.remove(); return; }
  if (!lib) { lib = document.createElement('div'); lib.id = 'it-libreta'; lib.className = 'it-libreta'; }
  cont.appendChild(lib);                 // re-anexar → queda sobre el gráfico recién creado
  ensureRasgos();
  const ras = S.conf.ras, lang = S.conf.lang || 'en', lastIdx = ras.n - 1;
  const T = lang === 'es'
    ? { head: 'CONFLUENCIAS', long: 'LONG', short: 'SHORT', del: 'Quitar este punto', empty: 'Sin reglas', rule: 'regla', rules: 'reglas', inact: 'inactiva · faltan indicadores' }
    : { head: 'CONFLUENCES', long: 'LONG', short: 'SHORT', del: 'Remove this point', empty: 'No rules', rule: 'rule', rules: 'rules', inact: 'inactive · needs indicators' };
  let validas = 0;
  const bloques = anchors.map((a, idx) => {
    const cap = a.cap || [], nAct = rasgosActivos(ras, cap), valida = nAct >= 1;
    if (valida) validas++;
    const filas = cap.map((c) => {
      const st = cumpleRasgo(ras, c, lastIdx);                       // true ✓ / false ○ / null ✕ (indicador quitado)
      const cl = st === null ? 'gone' : (st ? 'met' : ''), ck = st === null ? '✕' : (st ? '✓' : '○');
      return `<div class="it-lib-rule ${cl}"><span class="it-lib-ck">${ck}</span><span class="it-lib-tx">${esc(rasgoLabel(c, lang))}</span></div>`;
    }).join('') || `<div class="it-lib-rule"><span class="it-lib-tx" style="opacity:.45">${T.empty}</span></div>`;
    const sideCl = a.side === 'short' ? 'short' : 'long', sideTx = a.side === 'short' ? T.short : T.long;
    const nr = cap.length, cnt = nr + ' ' + (nr === 1 ? T.rule : T.rules);
    return `<div class="it-lib-blk${valida ? '' : ' inact'}">
      <div class="it-lib-bhd it-lib-${sideCl}"><span class="it-lib-tag">${sideTx}</span><span class="it-lib-nn">#${idx + 1}</span><span class="it-lib-cnt">${valida ? cnt : T.inact}</span><button class="it-lib-del" data-i="${idx}" type="button" title="${T.del}" aria-label="${T.del}">✕</button></div>
      <div class="it-lib-rules">${filas}</div></div>`;
  }).join('');
  lib.innerHTML = `<div class="it-lib-head"><span>${T.head}</span><div class="it-lib-right"><b class="it-lib-n">${validas}</b><button class="it-lib-lang" type="button" title="EN / ES">${lang === 'es' ? 'ES' : 'EN'}</button></div></div>
    <div class="it-lib-list">${bloques}</div>`;
  const bl = lib.querySelector('.it-lib-lang'); if (bl) bl.onclick = (e) => { e.stopPropagation(); S.conf.lang = (S.conf.lang === 'es') ? 'en' : 'es'; renderLibreta(); };
  lib.querySelectorAll('.it-lib-del').forEach((b) => b.onclick = (e) => { e.stopPropagation(); e.preventDefault(); borrarAncla(+b.dataset.i); });
}

function montarConfluencia() {
  const cv = document.getElementById('it-cv'); if (!cv) return;
  if (!S.conf) S.conf = { on: false, anchors: [], ras: null, hash: '', cursor: null, raf: null, marks: [], matchKey: '', lang: 'en' };
  let cc = document.getElementById('it-conf-cv');
  if (!cc) { cc = document.createElement('canvas'); cc.id = 'it-conf-cv'; cc.className = 'it-conf-cv'; }
  cv.appendChild(cc);                           // re-anexar → queda sobre el gráfico recién creado
  S.conf.cv = cc; S.conf.ctx = cc.getContext('2d');
  dimensionarConf();
  if (!S.conf._wired) {
    S.conf._wired = true;
    cv.addEventListener('mousemove', (e) => { const r = cv.getBoundingClientRect(); S.conf.cursor = { x: e.clientX - r.left, y: e.clientY - r.top }; });
    cv.addEventListener('mouseleave', () => { S.conf.cursor = null; });
    /* COLOCAR = UN solo clic DELIBERADO, justo donde el usuario quiere la regla.
       El clic NATIVO del DOM llega SIEMPRE (a diferencia de subscribeClick de
       LWC, que no dispara en cada clic — ese era el origen del "multiclic").
       Para no colocar al PANEAR la gráfica, se compara el punto donde se suelta
       con el del mousedown: si el puntero se movió (arrastre/paneo), NO se
       coloca; si fue un toque limpio, se coloca exactamente ahí. Fuera del modo
       colocar, un clic nunca coloca. */
    cv.addEventListener('mousedown', (e) => { if (!S.conf || !S.conf.on) return; const r = cv.getBoundingClientRect(); S.conf._down = { x: e.clientX - r.left, y: e.clientY - r.top }; });
    cv.addEventListener('click', (e) => {
      if (!S.conf || !S.conf.on) return;                 // fuera del modo colocar, un clic NO coloca
      const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const d = S.conf._down; S.conf._down = null;
      if (d && (Math.abs(x - d.x) > 6 || Math.abs(y - d.y) > 6)) return;   // hubo arrastre → fue paneo, no coloca
      colocarConfluenciaEn(x, y);
    });
    cv.addEventListener('dblclick', (e) => { if (!S.conf || !S.conf.on) return; const r = cv.getBoundingClientRect(); colocarConfluenciaEn(e.clientX - r.left, e.clientY - r.top); });   // respaldo
  }
  if (S.conf.on || S.conf.anchors.length) arrancarConfLoop();
}
function dimensionarConf() {
  const cc = S.conf && S.conf.cv, cv = document.getElementById('it-cv'); if (!cc || !cv) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (cc.width !== Math.round(w * dpr) || cc.height !== Math.round(h * dpr)) { cc.width = Math.round(w * dpr); cc.height = Math.round(h * dpr); cc.style.width = w + 'px'; cc.style.height = h + 'px'; }
  S.conf._dpr = dpr;
}
function arrancarConfLoop() {
  if (!S.conf || S.conf.raf) return;
  const paso = (now) => {
    if (!S.conf || (!S.conf.on && !S.conf.anchors.length)) { const g = S.conf && S.conf.ctx, cc = S.conf && S.conf.cv; if (g && cc) g.clearRect(0, 0, cc.width, cc.height); if (S.conf) S.conf.raf = null; return; }
    try { dibujarConf(now); } catch (_) {}
    S.conf.raf = requestAnimationFrame(paso);
  };
  S.conf.raf = requestAnimationFrame(paso);
}
function ensureRasgos() {
  const keys = confActivas().sort();
  const hash = S.par.id + '|' + S.tf + '|' + keys.join(',') + '|' + S.velas.length;   // la longitud cambia al cerrar vela → se recalcula en vivo
  if (S.conf.hash === hash && S.conf.ras) return;
  S.conf.hash = hash;
  S.conf.ras = construirRasgos(keys, S.velas);
  S.conf.velaMap = new Map(S.velas.map((v) => [v.time, v]));
  S.conf.matchKey = '';
}
const MAX_ANCLAS = 12;          // tope de anclas (robustez ante multiclic)
/* Espaciado por VELAS (no por píxeles): de un grupo de coincidencias pegadas deja
   una cada K velas. Así nunca salen 10 tachuelas amontonadas en un palmo, y como el
   criterio es la vela (no el zoom), el conjunto de marcas NO cambia al alejar/acercar. */
function _espaciarVelas(times, ras, K) {
  if (!times || times.length < 2) return times || [];
  const arr = [];
  for (const t of times) { const i = ras.timeIdx.get(t); if (i != null) arr.push({ t, i }); }
  arr.sort((a, b) => a.i - b.i);
  const out = []; let lastI = -1e9;
  for (const o of arr) { if (o.i - lastI >= K) { out.push(o.t); lastI = o.i; } }
  return out;
}
function recomputarMarks() {
  ensureRasgos();
  const key = S.conf.hash + '#' + S.conf.anchors.length;
  if (S.conf.matchKey === key) return;
  S.conf.matchKey = key;
  const ras = S.conf.ras, TOPE = 200;   // tope de marcas por ancla (nunca floodear)
  const marks = [];
  for (const a of S.conf.anchors) {
    if (!a.cap || rasgosActivos(ras, a.cap) < 1) continue;   // sin indicadores activos → confluencia inválida, SIN marcas
    let times = escanearRasgos(ras, a.cap);
    if (times.length > TOPE) times = times.slice(times.length - TOPE);
    times = _espaciarVelas(times, ras, 6);   // no amontonar: mínimo 6 velas entre marcas (estable ante zoom; mata el "10 tachuelas juntas")
    const ai = ras.timeIdx.get(a.time);
    // El punto CLICADO siempre se marca (es la referencia del usuario), aunque el
    // cruce caiga una vela al lado del clic. El escaneo añade las demás coincidencias.
    if (ai != null && times.indexOf(a.time) === -1) times = times.concat([a.time]);
    for (const tm of times) marks.push({ time: tm, side: a.side });
  }
  S.conf.marks = marks;
  renderLibreta();
}
/* COLOCAR una confluencia en las coordenadas (x,y) del doble clic. El tiempo se
   obtiene de la escala del chart (se ajusta a la vela más cercana) y el precio de
   la serie de velas; así no dependemos de subscribeClick (que no dispara en cada
   clic). Encima del precio → SHORT; debajo → LONG. */
function colocarConfluenciaEn(x, y) {
  if (!S.conf || !S.conf.on || !S.serieVela || !S.chart) return;
  const price = S.serieVela.coordinateToPrice(y);
  let time = null;
  try {
    const lg = S.chart.timeScale().coordinateToLogical(x);
    if (lg != null && S.velas && S.velas.length) { const idx = Math.max(0, Math.min(S.velas.length - 1, Math.round(lg))); const v = S.velas[idx]; if (v) time = v.time; }
  } catch (_) {}
  if (price == null || time == null) return;
  ensureRasgos();
  const vela = S.conf.velaMap ? S.conf.velaMap.get(time) : null;
  const bi = S.conf.ras.timeIdx.get(time);
  if (!vela || bi == null) return;
  // RASGOS del punto: la geometría exacta (distancias, cruces, niveles, pendientes)
  // de cada indicador en esa vela. Sin ningún indicador con dato aquí NO se coloca.
  const cap = capturarRasgos(S.conf.ras, bi);
  if (rasgosActivos(S.conf.ras, cap) < 1) { instruccionesConfluencia(confActivas().length); return; }
  const side = price > vela.close ? 'short' : 'long';   // encima del precio → SHORT; debajo → LONG
  S.conf.anchors.push({ time, side, cap });
  if (S.conf.anchors.length > MAX_ANCLAS) S.conf.anchors.shift();   // robustez
  S.conf.matchKey = '';
  refrescarConfUI(); renderLibreta(); arrancarConfLoop(); pingConf();
}
function pingConf() {   // beep corto: feedback al COLOCAR un punto
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(760, ac.currentTime); o.frequency.exponentialRampToValueAtTime(1180, ac.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.07, ac.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.25);
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.27);
    setTimeout(() => { try { ac.close(); } catch (_) {} }, 500);
  } catch (_) {}
}
/* ── ALERTA DE CONFLUENCIA EN VIVO: campanita + notificación del navegador ── */
const IT_ICON = (() => { try { return new URL('../../assets/img/cco-192.png', import.meta.url).href; } catch (_) { return ''; } })();
function parLabel() {
  const id = (S.par && S.par.id) || '', s = (S.par && S.par.s) || '';
  const quote = (id && s.indexOf(id) === 0) ? s.slice(id.length) : 'USDT';
  return id + '/' + (quote || 'USDT');
}
function pedirPermisoAlertas() {   // se llama desde un gesto del usuario (activar Confluencia)
  try { if ('Notification' in window && Notification.permission === 'default') { const r = Notification.requestPermission(); if (r && r.catch) r.catch(() => {}); } } catch (_) {}
}
function sonidoAlerta() {   // doble campanita (más presente que el beep de colocar)
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const bip = (t, f1, f2) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(f1, ac.currentTime + t); o.frequency.exponentialRampToValueAtTime(f2, ac.currentTime + t + 0.12); g.gain.setValueAtTime(0.0001, ac.currentTime + t); g.gain.exponentialRampToValueAtTime(0.09, ac.currentTime + t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + t + 0.26); o.connect(g); g.connect(ac.destination); o.start(ac.currentTime + t); o.stop(ac.currentTime + t + 0.28); };
    bip(0, 740, 1180); bip(0.17, 990, 1500);
    setTimeout(() => { try { ac.close(); } catch (_) {} }, 700);
  } catch (_) {}
}
function alertaConfluencia(a) {
  sonidoAlerta();
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    const lado = a.side === 'short' ? 'SHORT' : 'LONG';
    const ras = S.conf && S.conf.ras;
    let reglas = '';
    if (ras && a.cap && a.cap.length) { reglas = a.cap.slice(0, 3).map((c) => rasgoLabel(c, S.conf.lang)).join(' · ') + (a.cap.length > 3 ? ' …' : ''); }
    const cuerpo = `${parLabel()} · ${S.tf} · ${lado}` + (reglas ? '\n' + reglas : '');
    const n = new Notification('DecFreedom · Confluence', { body: cuerpo, icon: IT_ICON, badge: IT_ICON, tag: 'decfreedom-conf-' + parLabel() + '-' + lado, renotify: true });
    n.onclick = () => { try { window.focus(); n.close(); } catch (_) {} };
    setTimeout(() => { try { n.close(); } catch (_) {} }, 9000);
  } catch (_) {}
}

/* ── ÓRDENES DESDE EL CHART (clic derecho / toque largo) ──
   Cablea el MISMO menú de las pools (operar spot · poner alerta · set position)
   con todo lo de assets/js/orden.js, listo para el backend (Cloudflare). Las
   órdenes/alertas se dibujan en un overlay propio que NO intercepta eventos ni
   toca el chart. El precio sale de la escala de lightweight-charts. */
let _od = null, _ordZonas = [], _ordRAF = null;
function conectarOrdenesChart() {
  const cv = document.getElementById('it-cv'); if (!cv) return;
  let oc = document.getElementById('it-ord-cv');
  if (!oc) { oc = document.createElement('canvas'); oc.id = 'it-ord-cv'; oc.className = 'it-ord-cv'; }
  cv.appendChild(oc);                               // re-anexar → queda sobre el chart recién creado
  arrancarOrdLoop(oc);
  // 'ordChart' se marca SOLO tras cablear con éxito; 'ordLoading' evita doble import
  // mientras llega. Si el import fallara (red), NO queda marcado y el próximo
  // pintarChart lo reintenta (antes un fallo puntual lo dejaba roto para siempre).
  if (cv.dataset.ordChart || cv.dataset.ordLoading) return;
  cv.dataset.ordLoading = '1';
  import(new URL('../../assets/js/orden.js?v=162', import.meta.url).href).then((od) => {
    _od = od;
    od.conectar({
      canvas: cv,
      capturaDoc: true,                   // CLAVE: clic derecho en DOCUMENT (captura), por encima de lightweight-charts y de todo
      precioEn: (yy) => { try { const p = S.serieVela && S.serieVela.coordinateToPrice(yy); return (p != null && isFinite(p) && p > 0) ? p : 0; } catch (_) { return 0; } },
      precioActual: () => { const v = S.velas; return (v && v.length) ? v[v.length - 1].close : 0; },
      par: () => (S.par && S.par.id) || '',
      simbolo: () => (S.par && S.par.s) || '',
      repintar: () => {}
    });
    od.clicCancelar(cv, () => _ordZonas, () => {});
    cv.dataset.ordChart = '1'; delete cv.dataset.ordLoading;
    try { console.log('%cDecFreedom', 'color:#E8B84B;font-weight:700', 'Confluence · menú clic derecho (operar/alerta) LISTO · build 2026-11-04b'); } catch (_) {}
  }).catch((e) => { delete cv.dataset.ordLoading; try { console.warn('DecFreedom · orden.js NO cargó (reintentará):', e); } catch (_) {} });
}
function arrancarOrdLoop(oc) {
  if (_ordRAF) return;
  const g = oc.getContext('2d');
  const paso = () => {
    _ordRAF = requestAnimationFrame(paso);
    try {
      const cv = document.getElementById('it-cv');
      if (!cv || !_od || !S.chart || !S.serieVela) { if (g && oc.width) g.clearRect(0, 0, oc.width, oc.height); _ordZonas = []; return; }
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
      if (oc.width !== Math.round(w * dpr) || oc.height !== Math.round(h * dpr)) { oc.width = Math.round(w * dpr); oc.height = Math.round(h * dpr); oc.style.width = w + 'px'; oc.style.height = h + 'px'; }
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
      const pMax = S.serieVela.coordinateToPrice(0), pMin = S.serieVela.coordinateToPrice(h);
      if (!(isFinite(pMax) && isFinite(pMin) && pMax > pMin)) { _ordZonas = []; return; }
      const Y = (p) => { try { const y = S.serieVela.priceToCoordinate(p); if (y != null && isFinite(y)) return y; } catch (_) {} return h * (pMax - p) / (pMax - pMin); };
      let pw = 56; try { pw = S.chart.priceScale('right').width() || 56; } catch (_) {}
      const x1 = Math.max(40, w - pw);
      _ordZonas = _od.pintar(g, { x1, y1: h, Y, pMin, pMax, simbolo: (S.par && S.par.s) || '' }) || [];
    } catch (_) { _ordZonas = []; }
  };
  _ordRAF = requestAnimationFrame(paso);
}
function dibujarConf(now) {
  const cc = S.conf.cv, g = S.conf.ctx; if (!cc || !g || !S.chart || !S.serieVela) return;
  dimensionarConf();
  const dpr = S.conf._dpr || 1; g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const W = cc.width / dpr, H = cc.height / dpr;
  g.clearRect(0, 0, W, H);
  dibujarLineasAncla(g, W, H, now);                                   // línea vertical permanente del punto marcado (atraviesa los paneles)
  if (S.conf.on && S.conf.cursor) dibujarCarriles(g, W, H, S.conf.cursor, now);
  dibujarTachuelas(g, now);
}
function dibujarLineasAncla(g, W, H, now) {
  if (!S.conf.anchors.length || !S.conf.ras) return;
  const ts = S.chart.timeScale(), ras = S.conf.ras;
  g.save();
  S.conf.anchors.forEach((a) => {
    if (!a.cap || rasgosActivos(ras, a.cap) < 1) return;             // solo anclas válidas
    let x; try { x = ts.timeToCoordinate(a.time); } catch (_) { x = null; }
    if (x == null || x < -6 || x > W + 6) return;
    const col = a.side === 'short' ? '255,64,96' : '38,224,138', pulso = 0.5 + 0.5 * Math.sin(now / 520);
    // 1) columna ancha translúcida que "respira" (atraviesa todos los paneles)
    const hb = 10 + 4 * pulso;
    const band = g.createLinearGradient(x - hb, 0, x + hb, 0);
    band.addColorStop(0, `rgba(${col},0)`); band.addColorStop(0.5, `rgba(${col},${(0.12 + 0.07 * pulso).toFixed(3)})`); band.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = band; g.fillRect(x - hb, 0, hb * 2, H);
    // 2) núcleo brillante con halo + guiones en movimiento
    const core = g.createLinearGradient(x, 0, x, H);
    core.addColorStop(0, `rgba(${col},${(0.30 + 0.25 * pulso).toFixed(3)})`); core.addColorStop(0.5, `rgba(${col},0.95)`); core.addColorStop(1, `rgba(${col},${(0.30 + 0.25 * pulso).toFixed(3)})`);
    g.shadowColor = `rgba(${col},${(0.55 + 0.3 * pulso).toFixed(3)})`; g.shadowBlur = 13 + 7 * pulso;
    g.strokeStyle = core; g.lineWidth = 2; g.setLineDash([7, 5]); g.lineDashOffset = -(now / 40) % 12;
    g.beginPath(); g.moveTo(x + 0.5, 0); g.lineTo(x + 0.5, H); g.stroke(); g.setLineDash([]);
    // 3) remates en forma de diamante arriba y abajo
    g.shadowBlur = 10; g.fillStyle = `rgba(${col},0.95)`;
    const diam = (cy, r) => { g.beginPath(); g.moveTo(x, cy - r); g.lineTo(x + r, cy); g.lineTo(x, cy + r); g.lineTo(x - r, cy); g.closePath(); g.fill(); };
    diam(6, 5); diam(H - 6, 5); g.shadowBlur = 0;
  });
  g.setLineDash([]); g.restore();
}
function dibujarCarriles(g, W, H, cur, now) {
  const x = cur.x, y = cur.y; if (x < 0 || y < 0 || x > W || y > H) return;
  const col = '232,184,75', ph = (now % 1500) / 1500;
  g.save();
  g.strokeStyle = `rgba(${col},.20)`; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.moveTo(x, 0); g.lineTo(x, H); g.stroke();
  const seg = 54;
  const pulso = (ex, ey) => {
    const dx = x - ex, dy = y - ey, len = Math.hypot(dx, dy) || 1, lead = ph, trail = Math.max(0, lead - seg / len);
    const lx = ex + dx * lead, ly = ey + dy * lead, tx = ex + dx * trail, ty = ey + dy * trail;
    const grd = g.createLinearGradient(tx, ty, lx, ly);
    grd.addColorStop(0, `rgba(${col},0)`); grd.addColorStop(1, `rgba(${col},.95)`);
    g.strokeStyle = grd; g.lineWidth = 2.4; g.beginPath(); g.moveTo(tx, ty); g.lineTo(lx, ly); g.stroke();
  };
  pulso(0, y); pulso(W, y); pulso(x, 0); pulso(x, H);
  g.fillStyle = `rgba(${col},${(0.3 + 0.18 * Math.sin(now / 200)).toFixed(3)})`;
  g.beginPath(); g.arc(x, y, 4.5, 0, 6.2832); g.fill();
  g.restore();
}
function lineaMarca(g, x, H, side) {   // línea vertical TENUE en cada alerta (para verificar que la regla cuadra)
  const col = side === 'short' ? '255,64,96' : '38,224,138';
  g.save();
  g.strokeStyle = `rgba(${col},0.34)`; g.lineWidth = 1; g.setLineDash([4, 5]);
  g.beginPath(); g.moveTo(Math.round(x) + 0.5, 0); g.lineTo(Math.round(x) + 0.5, H); g.stroke();
  g.setLineDash([]); g.restore();
}
function dibujarTachuelas(g, now) {
  if (!S.conf.anchors.length) return;
  recomputarMarks();
  const ts = S.chart.timeScale();
  const cc = S.conf.cv, W = cc.width / (S.conf._dpr || 1), H = cc.height / (S.conf._dpr || 1);
  // El punto CLICADO (ancla) siempre se dibuja, nunca se descarta ni se tapa; su
  // línea vertical brillante la pinta dibujarLineasAncla aparte.
  const anchorTimes = new Set(S.conf.anchors.map((a) => a.time));
  const anchorXs = [];
  for (const a of S.conf.anchors) { let ax; try { ax = ts.timeToCoordinate(a.time); } catch (_) { ax = null; } if (ax != null) anchorXs.push(ax); }
  // SIN dedup por píxeles: ese borraba marcas al alejar/acercar (bug grave). El
  // conjunto de marcas lo fija el TIEMPO de cada vela, así que el zoom solo cambia
  // su posición, no cuáles se ven. Solo se recortan las que caen fuera de pantalla.
  const esc = [], anc = [];
  for (const m of S.conf.marks) {
    let x; try { x = ts.timeToCoordinate(m.time); } catch (_) { x = null; }
    if (x == null || x < -40 || x > W + 40) continue;
    const vela = S.conf.velaMap.get(m.time); if (!vela) continue;
    (anchorTimes.has(m.time) ? anc : esc).push({ x, side: m.side, vela });
  }
  // 1) línea vertical en CADA alerta de escaneo (la del ancla ya va, más brillante)
  for (const p of esc) { if (anchorXs.some((ax) => Math.abs(ax - p.x) < 2)) continue; lineaMarca(g, p.x, H, p.side); }
  // 2) tachuelas: primero las de escaneo; las anclas SIEMPRE encima (aunque se solapen)
  for (const p of esc) tachuela(g, p.x, p.vela, p.side, now);
  for (const p of anc) tachuela(g, p.x, p.vela, p.side, now);
}
function tachuela(g, x, vela, side, now) {
  const serie = S.serieVela, short = side === 'short';
  const yRef = short ? serie.priceToCoordinate(vela.high) : serie.priceToCoordinate(vela.low);
  if (yRef == null) return;
  const txt = short ? 'SHORT' : 'LONG', bg = short ? '#ff0000' : '#00e676', fg = short ? '#ffe000' : '#ffffff';
  const fs = 10, padX = 7, tip = 6, gap = 9;
  g.font = `800 ${fs}px "Chakra Petch", ui-monospace, monospace`;
  const w = Math.ceil(g.measureText(txt).width) + padX * 2, h = fs + 9, pulse = 0.5 + 0.5 * Math.sin(now / 430 + x * 0.04);
  const bx = x - w / 2; let by;
  if (short) { const downTip = yRef - gap; by = downTip - tip - h; } else { const upTip = yRef + gap; by = upTip + tip; }
  g.save();
  g.shadowColor = short ? 'rgba(255,0,0,.8)' : 'rgba(0,230,118,.4)';   // LONG (verde) con menos brillo
  g.shadowBlur = short ? (5 + 8 * pulse) : (2 + 4 * pulse);
  g.fillStyle = bg; rrect(g, bx, by, w, h, 4); g.fill();
  g.beginPath();
  if (short) { g.moveTo(x - tip, by + h); g.lineTo(x + tip, by + h); g.lineTo(x, by + h + tip); } else { g.moveTo(x - tip, by); g.lineTo(x + tip, by); g.lineTo(x, by - tip); }
  g.closePath(); g.fill();
  g.shadowBlur = 0;
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, x, by + h / 2 + 0.5);
  g.restore();
}
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function instruccionesConfluencia(n) {
  const old = document.getElementById('it-confhelp'); if (old) old.remove();
  const m = document.createElement('div'); m.className = 'it-modal'; m.id = 'it-confhelp';
  m.innerHTML = `<div class="it-modal-bg"></div><div class="it-modal-card it-conf-card">
    <button class="it-modal-x" aria-label="Close">✕</button>
    <div class="it-disc-box">
      <div class="it-conf-ic">${IC_CONF}</div>
      <h3>Confluence</h3>
      <p class="it-conf-warn">You have no indicators active right now. Confluence needs <b>at least one indicator</b>. Open the <b>Indicators</b> menu, add one or more, and this button turns on.</p>
      <div class="it-conf-how">
        <div class="it-conf-how-t">What it does</div>
        <p>Confluence finds the exact moments when your indicators line up the same way they do at a spot you pick. You show it one example and it finds every other time that same setup happens, back through history and live.</p>
        <div class="it-conf-how-t">How to use it</div>
        <p>Add one or more indicators. Turn on <b>Confluence</b> and <b>double click</b> on the chart at a spot you like. Double click <b>below the price</b> to save a <span class="cf-l">LONG</span> idea, or <b>above the price</b> for a <span class="cf-s">SHORT</span> idea. A single click does nothing, so you can move and zoom the chart freely without dropping points by accident.</p>
        <p>The moment you place a point, it reads what each indicator is doing right there. If two lines are crossing, it remembers the cross and its direction. If the lines are apart, it remembers the exact distance between them. It does the same for every active indicator.</p>
        <p>From then on it marks every candle where that same picture repeats. With one or two indicators the match is exact. When you add many, it asks for most of them to line up, so the setup stays strong without going silent.</p>
        <p>Every point gets its own card on the right. A green check means that rule is met on the latest candle, a circle means it is still waiting, and a red cross means you removed its indicator. Delete any point from its card with its own red cross if you placed it by mistake. Turning Confluence off keeps everything on screen.</p>
      </div>
      <button class="it-pay" id="it-confhelp-ok">Got it</button>
    </div></div>`;
  document.body.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  const cerrarM = () => { m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
  m.querySelector('.it-modal-x').onclick = cerrarM; m.querySelector('.it-modal-bg').onclick = cerrarM; m.querySelector('#it-confhelp-ok').onclick = cerrarM;
}

/* Leyenda ESTÁTICA: solo la lista de indicadores activos, cada uno con su ✕.
   No se reconstruye al mover el cursor (antes el OHLC cambiaba de ancho en cada
   frame y la ✕ "bailaba", imposible de pulsar). */
function pintarIndLegend() {
  const el = document.getElementById('it-legend'); if (!el) return;
  const refs = (S.legendRefs || []).filter((r) => r.nm && r.k);
  el.innerHTML = refs.map((r) => `<div class="ind"><span class="dot" style="background:${r.color}"></span><span class="lbl">${esc(r.nm)}</span>${r.k === 'VWAP' ? '' : `<button class="it-leg-x" data-k="${esc(r.k)}" title="Remove indicator" aria-label="Remove ${esc(r.nm)}">&times;</button>`}</div>`).join('');   // el VWAP es el indicador base: no se puede quitar (no hay botón para volver a añadirlo)
  el.querySelectorAll('.it-leg-x').forEach((b) => b.onclick = (e) => { e.stopPropagation(); e.preventDefault(); S.ind[b.dataset.k] = false; actualizarIndBtn(); pintarChart(); });
}

function exportar() {
  if (!S.chart) { return; }
  let src; try { src = S.chart.takeScreenshot(); } catch (_) { return; }
  const cv = document.getElementById('it-cv');
  const e2 = (cv && cv.clientWidth) ? (src.width / cv.clientWidth) : 1;
  const Hh = Math.round(46 * e2);      // cabecera: par · tf + precio
  const barra = Math.round(78 * e2);   // pie con la marca — uniforme con Heat/Liquidity Pools
  const out = document.createElement('canvas');
  out.width = src.width; out.height = Hh + src.height + barra;
  const g = out.getContext('2d');
  g.fillStyle = '#050607'; g.fillRect(0, 0, out.width, out.height);

  // ── cabecera superior: par · tf (izq) + precio (der) ──
  const tf = (D.TFS.find((t) => t.id === S.tf) || {}).n || S.tf;
  g.textAlign = 'left'; g.fillStyle = '#E8B84B'; g.font = `800 ${18 * e2}px "Chakra Petch", system-ui, monospace`;
  g.fillText(S.par.id + 'USD · ' + tf, 16 * e2, 30 * e2);
  if (S.ultTicker) { g.textAlign = 'right'; g.fillStyle = '#eaecef'; g.fillText(fmtP(S.ultTicker.last) + '  ' + fmtPct(S.ultTicker.chgPct), out.width - 16 * e2, 30 * e2); }

  // ── chart ──
  g.drawImage(src, 0, Hh);

  // ── pie de página con la marca (logo + nombre + dominio · par·tf + fecha) ──
  const yB = Hh + src.height;
  g.fillStyle = '#060709'; g.fillRect(0, yB, out.width, barra);
  g.fillStyle = 'rgba(232,184,75,.35)'; g.fillRect(0, yB, out.width, 2 * e2);

  const textos = (x) => {
    g.textAlign = 'left';
    g.fillStyle = '#E8B84B';
    g.font = `800 ${19 * e2}px system-ui,sans-serif`;
    g.fillText('Confluence', x, yB + 34 * e2);
    g.font = `700 ${14 * e2}px ui-monospace,monospace`;
    g.fillStyle = '#C9A84B';
    g.fillText('decfreedom.com', x, yB + 56 * e2);
    g.textAlign = 'right';
    g.fillStyle = '#8b96a3';
    g.font = `700 ${14 * e2}px ui-monospace,monospace`;
    g.fillText(`${S.par.id} · ${tf}`, out.width - 20 * e2, yB + 34 * e2);
    g.font = `${11 * e2}px ui-monospace,monospace`;
    g.fillStyle = '#6b7681';
    g.fillText(new Date().toLocaleString('en', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
      out.width - 20 * e2, yB + 56 * e2);
    g.textAlign = 'left';
  };

  const bajar = () => out.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `decfreedom-confluence-${S.par.id}-${S.tf}-${Date.now()}.png`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, 'image/png');

  const logo = new Image();
  let hecho = false;
  const una = (w) => { if (hecho) return; hecho = true; textos(w ? 20 * e2 + w + 18 * e2 : 20 * e2); bajar(); };
  logo.onload = () => {
    try {
      const alto = 52 * e2;
      const ancho = Math.round(logo.width * (alto / logo.height));
      g.drawImage(logo, 20 * e2, yB + (barra - alto) / 2, ancho, alto);
      una(ancho);
    } catch (_) { una(0); }
  };
  logo.onerror = () => una(0);
  setTimeout(() => una(0), 1500);
  logo.src = LOGO;
}

/* Export del MARKET HEATMAP. Los tiles son DOM (no canvas), así que se dibujan a
   mano sobre un lienzo. UNA sola marca de agua: el pie de marca (igual que el
   chart). NO se incluye el logo superpuesto del heatmap → nada redundante. */
function exportarHeat() {
  const body = document.getElementById('it-p-board-body'); if (!body) return;
  const tiles = Object.values(S.tileEls || {}).filter((el) => el && el.isConnected && (parseFloat(el.style.width) || 0) > 0);
  if (!tiles.length) return;
  const W = body.clientWidth, H = body.clientHeight; if (W < 10 || H < 10) return;
  const e2 = 2, headH = 52, footH = 78;
  const out = document.createElement('canvas');
  out.width = Math.round(W * e2); out.height = Math.round((H + headH + footH) * e2);
  const g = out.getContext('2d');
  g.setTransform(e2, 0, 0, e2, 0, 0);
  g.fillStyle = '#050607'; g.fillRect(0, 0, W, H + headH + footH);
  // cabecera
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = '#E8B84B'; g.font = '800 17px "Chakra Petch", system-ui, monospace';
  g.fillText('MARKET HEATMAP', 16, 33);
  g.textAlign = 'right'; g.fillStyle = '#8b96a3'; g.font = '700 11px ui-monospace,monospace'; g.fillText('SIZE · 24H MOVE', W - 16, 33);
  // tiles
  g.save(); g.translate(0, headH); g.textBaseline = 'top';
  tiles.forEach((el) => {
    const x = parseFloat(el.style.left) || 0, y = parseFloat(el.style.top) || 0, w = parseFloat(el.style.width) || 0, h = parseFloat(el.style.height) || 0;
    if (w < 1 || h < 1) return;
    g.fillStyle = el.style.background || 'rgba(40,60,80,.4)'; g.fillRect(x, y, w, h);
    const b = el.querySelector('b'), em = el.querySelector('em');
    if (b && b.textContent) {
      const fs = parseFloat(b.style.fontSize) || 11, pad = Math.min(w, h) < 30 ? 2 : (Math.min(w, h) < 70 ? 4 : 7);
      g.fillStyle = '#eef3f8'; g.font = `800 ${fs}px system-ui,sans-serif`; g.textAlign = 'left';
      g.fillText(b.textContent, x + pad, y + pad);
      if (em && em.textContent) { const fe = parseFloat(em.style.fontSize) || 9; g.fillStyle = em.style.color || '#cfe'; g.font = `700 ${fe}px ui-monospace,monospace`; g.fillText(em.textContent, x + pad, y + pad + fs + 2); }
    }
  });
  g.restore(); g.textBaseline = 'alphabetic';
  // pie de marca (ÚNICA marca de agua)
  const yB = H + headH;
  g.fillStyle = '#060709'; g.fillRect(0, yB, W, footH);
  g.fillStyle = 'rgba(232,184,75,.35)'; g.fillRect(0, yB, W, 2);
  const textos = (lx) => {
    g.textAlign = 'left'; g.fillStyle = '#E8B84B'; g.font = '800 18px system-ui,sans-serif'; g.fillText('Confluence', lx, yB + 33);
    g.font = '700 13px ui-monospace,monospace'; g.fillStyle = '#C9A84B'; g.fillText('decfreedom.com', lx, yB + 55);
    g.textAlign = 'right'; g.fillStyle = '#8b96a3'; g.font = '700 13px ui-monospace,monospace'; g.fillText('Market Heatmap', W - 18, yB + 33);
    g.font = '11px ui-monospace,monospace'; g.fillStyle = '#6b7681'; g.fillText(new Date().toLocaleString('en', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }), W - 18, yB + 55);
    g.textAlign = 'left';
  };
  const bajar = () => out.toBlob((blob) => { if (!blob) return; const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `decfreedom-heatmap-${Date.now()}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500); }, 'image/png');
  const logo = new Image(); let hecho = false;
  const una = (w) => { if (hecho) return; hecho = true; textos(w ? 18 + w + 16 : 18); bajar(); };
  logo.onload = () => { try { const alto = 50, ancho = Math.round(logo.width * (alto / logo.height)); g.drawImage(logo, 18, yB + (footH - alto) / 2, ancho, alto); una(ancho); } catch (_) { una(0); } };
  logo.onerror = () => una(0);
  setTimeout(() => una(0), 1500);
  logo.src = LOGO;
}

/* ── QUOTE (+ cabecera superior) ── */
async function cargarQuote() {
  const par = S.par;   // identidad de ESTA cotización: si la moneda cambia durante el await, se descarta (no pinta el precio del anterior)
  const body = document.getElementById('it-p-quote-body'); const t = document.querySelector('#it-p-quote h4'); if (t) t.textContent = 'QUOTE · ' + par.id;
  let q; try { q = await D.ticker(par.s); } catch (_) { if (S.par === par && body) body.innerHTML = vacio('Quote feed unavailable.'); return; }
  if (S.par !== par) return;   // llegó tarde: ya se cambió de moneda
  S.ultTicker = q;
  const px = document.getElementById('it-top-px'), hh = document.getElementById('it-top-h'), ll = document.getElementById('it-top-l');
  if (px) { px.textContent = fmtP(q.last); px.className = 'it-px ' + cls(q.chgPct); }
  if (hh) hh.textContent = fmtP(q.high); if (ll) ll.textContent = fmtP(q.low);
  if (!body) return;
  const c = cls(q.chgPct); const cell = (k, v) => `<div class="it-q-cell"><span class="k">${k}</span><span class="v">${v}</span></div>`; const signo = q.chg >= 0 ? '+' : '−';
  body.innerHTML = `<div class="it-q-top"><div class="it-q-last">${fmtP(q.last)}</div><div class="it-q-chg ${c}">${signo}${fmtP(Math.abs(q.chg))} · ${fmtPct(q.chgPct)}</div></div>
    <div class="it-q-grid">${cell('Open', fmtP(q.open))}${cell('Prev close', fmtP(q.prevClose))}${cell('24h High', fmtP(q.high))}${cell('24h Low', fmtP(q.low))}${cell('Bid', fmtP(q.bid))}${cell('Ask', fmtP(q.ask))}${cell('Vol (base)', (q.volBase || 0).toLocaleString('en-US', { maximumFractionDigits: 0 }))}${cell('Vol (quote)', fmtBig(q.volQuote))}</div>`;
}

/* ── WATCHLIST ── */
async function cargarWatch() {
  const body = document.getElementById('it-p-watch-body'); if (!body) return;
  // TODAS las monedas cripto (las de Binance con par USDT), con las de referencia
  // arriba. La tabla se construye UNA sola vez y luego se actualizan las celdas
  // por símbolo: nunca se reconstruye en cada refresco → no se pierde el scroll
  // ni la fila seleccionada.
  const cripto = D.PARES.filter((p) => p.grupo !== 'divisa' && p.grupo !== 'materia');
  const top = LISTA_WATCH.map((id) => cripto.find((p) => p.id === id)).filter(Boolean);
  const pares = top.concat(cripto.filter((p) => !LISTA_WATCH.includes(p.id)));
  let ts; try { ts = await D.tickers(pares.map((p) => p.s)); } catch (_) { if (body.querySelector('.it-spin')) body.innerHTML = vacio('Watchlist feed unavailable.'); return; }
  const map = {}; ts.forEach((t) => { map[t.simbolo] = t; });
  let tb = body.querySelector('.it-tbl tbody');
  if (!tb) {
    const rows = pares.map((p) => `<tr data-id="${esc(p.id)}" data-s="${esc(p.s)}"${p.id === S.par.id ? ' class="on"' : ''}><td><div class="sym">${logoHTML('it-mini-lg', p)}<b class="gold">${esc(p.id)}</b></div></td><td class="w-last">—</td><td class="w-chg dim">—</td></tr>`).join('');
    body.innerHTML = `<table class="it-tbl"><thead><tr><th>Symbol</th><th>Last</th><th>24h</th></tr></thead><tbody>${rows}</tbody></table>`;
    tb = body.querySelector('.it-tbl tbody');
    tb.querySelectorAll('tr[data-id]').forEach((tr) => tr.onclick = () => {
      const p = D.PARES.find((x) => x.id === tr.dataset.id); if (!p) return;
      tb.querySelectorAll('tr.on').forEach((r) => r.classList.remove('on')); tr.classList.add('on');   // selección instantánea
      setSimbolo(p);
    });
  }
  tb.querySelectorAll('tr[data-id]').forEach((tr) => {
    const t = map[tr.dataset.s];
    const last = tr.querySelector('.w-last'), chg = tr.querySelector('.w-chg');
    if (t) { if (last) last.textContent = fmtP(t.last); if (chg) { chg.textContent = fmtPct(t.chgPct); chg.className = 'w-chg ' + cls(t.chgPct); } }
    tr.classList.toggle('on', tr.dataset.id === S.par.id);
  });
}

/* ── MARKET HEATMAP (treemap: tamaño por magnitud del % 24h) ── */
function treemap(items, W, H) {
  const nodes = items.filter((n) => n.v > 0).sort((a, b) => b.v - a.v).map((n) => Object.assign({}, n));
  if (!nodes.length || W <= 0 || H <= 0) return [];
  const total = nodes.reduce((a, n) => a + n.v, 0); const scale = (W * H) / total; nodes.forEach((n) => n.area = n.v * scale);
  const worst = (row, side) => { let s = 0, mx = -Infinity, mn = Infinity; for (const r of row) { s += r.area; if (r.area > mx) mx = r.area; if (r.area < mn) mn = r.area; } const s2 = s * s, w2 = side * side; return Math.max(w2 * mx / s2, s2 / (w2 * mn)); };
  const rect = { x: 0, y: 0, w: W, h: H }; let row = []; let i = 0;
  const layout = () => { let s = 0; for (const r of row) s += r.area; const vert = rect.w >= rect.h; if (vert) { const rw = s / rect.h; let y = rect.y; for (const r of row) { const rh = r.area / rw; r.x = rect.x; r.y = y; r.w = rw; r.h = rh; y += rh; } rect.x += rw; rect.w -= rw; } else { const rh = s / rect.w; let x = rect.x; for (const r of row) { const rw2 = r.area / rh; r.x = x; r.y = rect.y; r.w = rw2; r.h = rh; x += rw2; } rect.y += rh; rect.h -= rh; } row = []; };
  while (i < nodes.length) { const side = Math.min(rect.w, rect.h); const next = nodes[i]; if (!row.length || worst(row, side) >= worst(row.concat([next]), side)) { row.push(next); i++; } else layout(); }
  if (row.length) layout();
  return nodes;
}
/* Treemap con ACTUALIZACIÓN POR CLAVE: los tiles no se recrean en cada refresco,
   se reposicionan/redimensionan con transición CSS (animación de crecer/encoger).
   El texto se ESCALA al tamaño del tile (se reduce, no se elimina). */
/* Market Cap (OPCIONAL): capa con el heatmap de market cap de TradingView SOBRE el
   treemap propio, sin destruirlo. Por defecto manda el NUESTRO; el usuario activa
   este por su cuenta con el boton y puede volver. Se mantiene la atribucion de
   TradingView (es su widget). */
function montarMarketCapTV(cont) {
  cont.innerHTML = `<div class="tradingview-widget-container" style="height:100%;width:100%">
    <div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div></div>`;
  const c = cont.querySelector('.tradingview-widget-container');
  const sc = document.createElement('script');
  sc.type = 'text/javascript'; sc.async = true;
  sc.src = 'https://s3.tradingview.com/external-embedding/embed-widget-crypto-coins-heatmap.js';
  sc.innerHTML = JSON.stringify({
    dataSource: 'Crypto', blockSize: 'market_cap_calc', blockColor: 'change', locale: 'en',
    symbolUrl: '', colorTheme: 'dark', hasTopBar: false, isDataSetEnabled: false,
    isZoomEnabled: true, hasSymbolTooltip: true, isMonoSize: false, width: '100%', height: '100%'
  });
  sc.onerror = () => { cont.innerHTML = '<div class="it-mcap-err">Could not load the market cap heatmap. Check your connection and try again.</div>'; };
  c.appendChild(sc);
}
function toggleMarketCap(id) {
  const pan = document.getElementById(id); if (!pan) return;
  const body = pan.querySelector('.it-pb'); if (!body) return;
  const btn = pan.querySelector('.it-mcap');
  let ov = body.querySelector('.it-mcap-ov');
  if (ov && ov.style.display !== 'none') {                 // visible -> volver al treemap NUESTRO
    ov.style.display = 'none';
    if (btn) btn.classList.remove('on');
    setTimeout(() => { try { pintarHeat({ instant: true }); } catch (_) {} }, 30);
    return;
  }
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'it-mcap-ov';
    body.appendChild(ov);
    montarMarketCapTV(ov);
  }
  ov.style.display = 'block';
  if (btn) btn.classList.add('on');
}
function pintarHeat(opts) {
  const body = document.getElementById('it-p-board-body'); if (!body || !S.board.length) return;
  const W = body.clientWidth, H = body.clientHeight; if (W < 10 || H < 10) return;
  // Al redimensionar la ventana NO se anima (evita el "tranque"); solo al refrescar datos.
  const instant = !!(opts && opts.instant);
  body.classList.toggle('it-hm-noanim', instant);
  const items = S.board.map((c) => ({ ...c, v: Math.abs(c.chg24 || 0) + 0.3 }));
  const laid = treemap(items, W, H);
  const tinte = (ch) => { const x = Math.max(-10, Math.min(10, ch || 0)) / 10; return x >= 0 ? `rgba(40,210,100,${(0.16 + x * 0.6).toFixed(3)})` : `rgba(240,70,90,${(0.16 + (-x) * 0.6).toFixed(3)})`; };
  S.tileEls = S.tileEls || {};
  const vivos = {};
  laid.forEach((c) => {
    const w = Math.max(0, c.w - 4), h = Math.max(0, c.h - 4);   // 4px gap → respira
    const sym = String(c.simbolo || ''); vivos[sym] = 1;
    let el = S.tileEls[sym]; if (el && !el.isConnected) el = null;
    const nuevo = !el;
    if (nuevo) {
      el = document.createElement('div'); el.className = 'it-tile it-tile-in'; el.dataset.sym = sym;
      el.onclick = () => { const p = D.PARES.find((x) => x.cg && x.cg === el.dataset.cg) || D.PARES.find((x) => x.id === el.dataset.sym); if (p) setSimbolo(p); };
      body.appendChild(el); S.tileEls[sym] = el;
    }
    el.dataset.cg = c.id;
    // ── Escritura por DIFF: solo se toca lo que cambió (transiciones suaves, sin trabas) ──
    if (el._x !== c.x) { el.style.left = c.x + 'px'; el._x = c.x; }
    if (el._y !== c.y) { el.style.top = c.y + 'px'; el._y = c.y; }
    if (el._w !== w) { el.style.width = w + 'px'; el._w = w; }
    if (el._h !== h) { el.style.height = h + 'px'; el._h = h; }
    const bg = tinte(c.chg24); if (el._bg !== bg) { el.style.background = bg; el._bg = bg; }
    const on = (c.id === S.par.cg || sym === S.par.id); if (el._on !== on) { el.classList.toggle('on', on); el._on = on; }
    el.title = sym + '  ' + fmtPct(c.chg24);
    // ── Tipografía PROFESIONAL: moderada, con jerarquía clara (símbolo > %), sin precio ──
    const base = Math.min(w, h);
    let fSym = Math.min(base * 0.19, (w - 10) / Math.max(1, sym.length * 0.62));
    fSym = Math.max(8.5, Math.min(fSym, 34));
    const fPct = Math.max(7, Math.min(fSym * 0.52, 15));
    const verSym = w > 20 && h > 15 && (w - 6) / Math.max(1, sym.length * 0.62) >= 7;
    const verPct = verSym && h > fSym + fPct + 11 && w > 34;
    // LOGO de la moneda en el centro (como el Market Heatmap clásico): logo arriba, símbolo debajo y % debajo.
    const lgUrl = c.img || S.logos[c.id] || '';
    const logoSz = Math.max(16, Math.min(Math.round(base * 0.34), 46));
    const verLogo = verSym && w > 46 && h > fSym + fPct + logoSz + 14;
    const pad = base < 30 ? 2 : (base < 70 ? 4 : 7);
    let inner = '';
    if (verLogo) {
      inner = lgUrl
        ? `<img class="it-tile-lg" src="${esc(lgUrl)}" loading="lazy" style="width:${logoSz}px;height:${logoSz}px" onerror="this.style.display='none'">`
        : `<span class="it-tile-lg it-tile-lg-ph" style="width:${logoSz}px;height:${logoSz}px;font-size:${Math.round(logoSz * 0.42)}px">${esc((sym[0] || '?').toUpperCase())}</span>`;
    }
    if (verSym) {
      inner += `<b style="font-size:${fSym.toFixed(1)}px">${esc(sym)}</b>`;
      if (verPct) inner += `<em style="font-size:${fPct.toFixed(1)}px;color:${(c.chg24 || 0) >= 0 ? '#c9ffe0' : '#ffd2d8'}">${fmtPct(c.chg24)}</em>`;
    }
    if (el._pad !== pad) { el.style.padding = pad + 'px'; el._pad = pad; }
    if (el._txt !== inner) { el.innerHTML = inner; el._txt = inner; }
    if (nuevo) requestAnimationFrame(() => el.classList.remove('it-tile-in'));
  });
  Object.keys(S.tileEls).forEach((sym) => { if (!vivos[sym]) { try { S.tileEls[sym].remove(); } catch (_) {} delete S.tileEls[sym]; } });
  if (!body.querySelector('.it-hm-wm')) { const wm = document.createElement('div'); wm.className = 'it-hm-wm'; wm.innerHTML = `<img src="${LOGO}" onerror="this.onerror=null;this.src='${LOGO_ALT}'">`; body.appendChild(wm); }
}

/* "Oleaje" orgánico del heatmap: ondas de brillo que nacen en puntos que van
   cambiando (impredecible), recorren las casillas como un enjambre/ola y se
   desvanecen; las casillas pequeñas realzan un pelín más (de pequeña a grande).
   Es solo filter (GPU), ~25fps → estético y barato. Se usa en pantalla completa. */
function iniciarOleaje() {
  if (S.oleajeRAF) return;
  const rnd = () => Math.random();
  const nuevoOrigen = (now) => {
    const abajoDer = rnd() < 0.5;   // sesgo hacia la zona de casillas pequeñas (abajo-der)
    return { x: abajoDer ? 0.55 + rnd() * 0.45 : rnd(), y: abajoDer ? 0.55 + rnd() * 0.45 : rnd(), t0: now, vida: 3800 + rnd() * 5200, speed: 0.85 + rnd() * 0.85 };
  };
  let origenes = [nuevoOrigen(performance.now() - 2600), nuevoOrigen(performance.now() - 1300), nuevoOrigen(performance.now())];
  let last = 0;
  const paso = (now) => {
    S.oleajeRAF = requestAnimationFrame(paso);
    if (now - last < 40) return; last = now;    // ~25fps
    const body = document.getElementById('it-p-board-body');
    if (!body || !S.tileEls || body.offsetParent === null) return;
    const W = body.clientWidth || 1, H = body.clientHeight || 1, diag = Math.hypot(W, H) || 1;
    origenes = origenes.map((o) => (now - o.t0 > o.vida) ? nuevoOrigen(now) : o);
    for (const sym in S.tileEls) {
      const el = S.tileEls[sym]; if (!el || !el.isConnected) continue;
      const w = parseFloat(el.style.width) || 0, h = parseFloat(el.style.height) || 0;
      const cx = (parseFloat(el.style.left) || 0) + w / 2, cy = (parseFloat(el.style.top) || 0) + h / 2;
      let inten = 0;
      for (const o of origenes) {
        const age = (now - o.t0) / 1000;
        const front = age * o.speed;
        const d = Math.hypot(cx - o.x * W, cy - o.y * H) / diag;
        const dd = d - front;
        inten += Math.exp(-(dd * dd) * 11) * Math.max(0, 1 - age / (o.vida / 1000));
      }
      const chico = (w * h) < 4200 ? 1.3 : 1;
      inten = Math.min(1, inten * chico);
      el.style.filter = inten > 0.02 ? `brightness(${(1 + inten * 0.24).toFixed(3)}) saturate(${(1 + inten * 0.28).toFixed(3)})` : '';
    }
  };
  S.oleajeRAF = requestAnimationFrame(paso);
}
async function cargarBoard() {
  const body = document.getElementById('it-p-board-body'); if (!body) return;
  let b; try { b = await D.board(); } catch (_) { if (!Object.keys(S.tileEls || {}).length && body.querySelector('.it-spin')) body.innerHTML = vacio('Market board unavailable.'); return; }
  if (!b || !b.length) { if (!Object.keys(S.tileEls || {}).length) body.innerHTML = vacio('No market data.'); return; }
  S.board = b;
  body.style.overflow = 'hidden';
  if (body.querySelector('.it-empty')) { body.innerHTML = ''; S.tileEls = {}; }   // quita el spinner inicial antes del 1.er render
  pintarHeat();
  iniciarOleaje();
  if (!S.boardObs && window.ResizeObserver) { S.boardObs = new ResizeObserver(() => pintarHeat({ instant: true })); S.boardObs.observe(body); }
}

/* ── MACRO ── */
/* ══ SIGNALS — Rating técnico (lo "premium": resumen accionable multi-TF) ══
   Agrega osciladores y medias en un veredicto Strong Buy … Strong Sell, igual
   que el panel de Análisis Técnico de los terminales profesionales, y lo cruza
   en 1h/4h/1d (confluencia). Todo del lado del cliente, sobre las mismas velas. */
const SIG_TFS = ['1h', '4h', '1d'];
function ratingDe(V) {
  if (!V || V.length < 60) return null;
  const last = V[V.length - 1].close;
  const ult = (arr) => (arr && arr.length) ? arr[arr.length - 1].value : null;
  let osB = 0, osS = 0, osN = 0, maB = 0, maS = 0, maN = 0;
  const osc = (v, buy, sell) => { if (v == null) { osN++; return; } if (buy(v)) osB++; else if (sell(v)) osS++; else osN++; };
  try {
    osc(ult(rsi(V, 14)), (v) => v < 30, (v) => v > 70);
    osc(ult(stochastic(V).k), (v) => v < 20, (v) => v > 80);
    osc(ult(cci(V, 20)), (v) => v < -100, (v) => v > 100);
    osc(ult(williams(V, 14)), (v) => v < -80, (v) => v > -20);
    const mc = macd(V); const md = ult(mc.macd), sg = ult(mc.signal); osc(md != null && sg != null ? md - sg : null, (v) => v > 0, (v) => v < 0);
    osc(ult(momentum(V, 10)), (v) => v > 0, (v) => v < 0);
    osc(ult(ultimate(V)), (v) => v < 30, (v) => v > 70);
    osc(ult(awesome(V)), (v) => v > 0, (v) => v < 0);
    [[9, ema], [20, ema], [50, ema], [100, ema], [200, ema], [20, sma], [50, sma]].forEach(([p, fn]) => { const m = ult(fn(V, p)); if (m == null) { maN++; return; } if (last > m) maB++; else if (last < m) maS++; else maN++; });
  } catch (_) {}
  const total = osB + osS + osN + maB + maS + maN || 1;
  const norm = (osB + maB - osS - maS) / total;
  let rating, nivel;
  if (norm >= 0.4) { rating = 'STRONG BUY'; nivel = 2; } else if (norm >= 0.12) { rating = 'BUY'; nivel = 1; }
  else if (norm > -0.12) { rating = 'NEUTRAL'; nivel = 0; } else if (norm > -0.4) { rating = 'SELL'; nivel = -1; } else { rating = 'STRONG SELL'; nivel = -2; }
  return { rating, nivel, norm, osB, osS, osN, maB, maS, maN };
}
const SIG_COL = (n) => n > 0 ? '#2ee86a' : n < 0 ? '#ff5b6e' : '#E8B84B';
function calcularSenales() {
  const r = ratingDe(S.velas);
  S.senal = r;
  if (S.senalPar !== S.par.id) {    // confluencia 1h/4h/1d: se recalcula al cambiar de moneda
    S.senalPar = S.par.id; S.senalTF = {};
    SIG_TFS.forEach((tf) => {
      D.velas(S.par.s, tf, 300).then((v) => { S.senalTF[tf] = ratingDe(v); pintarSignals(); }).catch(() => {});
    });
  }
  pintarSignals();
}
function asegurarMacro() {
  const body = document.getElementById('it-p-macro-body'); if (!body) return null;
  if (!document.getElementById('it-sig')) body.innerHTML = '<div id="it-sig"></div><div id="it-macro-data"></div>';
  return body;
}
function pintarSignals() {
  if (!asegurarMacro()) return;
  const el = document.getElementById('it-sig'); if (!el) return;
  const r = S.senal;
  if (!r) { el.innerHTML = '<div class="it-sig-wrap"><div class="it-sig-lead">SIGNALS</div><div class="dim" style="font-family:var(--it-mono);font-size:11px;padding:4px 0">Not enough data.</div></div>'; return; }
  const col = SIG_COL(r.nivel);
  const segs = ['STRONG SELL', 'SELL', 'NEUTRAL', 'BUY', 'STRONG BUY'];
  const activeIdx = r.nivel + 2;
  const barra = segs.map((s, i) => `<span class="it-sig-seg ${i === activeIdx ? 'on' : ''}" style="--c:${SIG_COL(i - 2)}"></span>`).join('');
  const conf = SIG_TFS.map((tf) => {
    const rr = (S.senalTF || {})[tf];
    const c = rr ? SIG_COL(rr.nivel) : '#4a525c';
    const lbl = rr ? rr.rating.replace('STRONG ', 'S.') : '…';
    return `<div class="it-sig-tf"><b>${esc(tf.toUpperCase())}</b><span style="color:${c}">${esc(lbl)}</span></div>`;
  }).join('');
  const cuenta = (b, n, s) => `<div class="it-sig-cnt"><span class="up">${b}</span><span class="dim">${n}</span><span class="down">${s}</span></div>`;
  el.innerHTML = `<div class="it-sig-wrap">
    <div class="it-sig-top"><span class="it-sig-lead">TECHNICAL RATING</span><span class="it-sig-tfnow">${esc(((D.TFS.find((t) => t.id === S.tf) || {}).n || S.tf))}</span></div>
    <div class="it-sig-verdict" style="color:${col};text-shadow:0 0 18px ${col}66">${esc(r.rating)}</div>
    <div class="it-sig-bar">${barra}</div>
    <div class="it-sig-grid">
      <div class="it-sig-box"><span class="t">Oscillators</span>${cuenta(r.osB, r.osN, r.osS)}</div>
      <div class="it-sig-box"><span class="t">Moving avg.</span>${cuenta(r.maB, r.maN, r.maS)}</div>
    </div>
    <div class="it-sig-conf-tit">Multi-timeframe confluence</div>
    <div class="it-sig-conf">${conf}</div>
  </div>`;
}

async function cargarMacro() {
  if (!asegurarMacro()) return;
  const body = document.getElementById('it-macro-data'); if (!body) return;
  let g = null, fg = null; try { g = await D.global(); } catch (_) {} try { fg = await D.fearGreed(); } catch (_) {}
  if (!g && !fg) { if (!body.innerHTML) body.innerHTML = ''; return; }
  const row = (k, v, c) => `<div class="it-macro-row"><span class="k">${k}</span><span class="v ${c || ''}">${v}</span></div>`;
  let html = '<div class="it-macro-tit">Market &amp; sentiment</div>';
  if (fg) html += `<div class="it-macro-row" style="flex-direction:column;align-items:stretch;gap:5px"><div style="display:flex;justify-content:space-between"><span class="k">Fear &amp; Greed</span><span class="v ${fg.valor >= 50 ? 'up' : 'down'}">${fg.valor} · ${esc(fg.etiqueta)}</span></div><div class="it-gauge"><div class="pin" style="left:${Math.max(0, Math.min(100, fg.valor))}%"></div></div></div>`;
  if (g) {
    html += row('24h cap change', fmtPct(g.mcapChg), cls(g.mcapChg));
    html += row('BTC dominance', g.btcDom != null ? g.btcDom.toFixed(1) + '%' : '—', 'gold');
    html += row('Total market cap', fmtBig(g.totalMcap), g.mcapChg >= 0 ? 'up' : 'down');
  }
  body.innerHTML = `<div class="it-macro">${html}</div>`;
}

/* ── VENTANAS: z-index propio, traer-al-frente, maximizar, cerrar, redimensionar ── */
// La GRÁFICA domina (73% × 72%): máximo espacio para análisis/backtesting.
/* Layout por defecto: GRÁFICA grande arriba-izquierda, SIGNALS como columna
   derecha a la MISMA altura de la gráfica, y MARKET HEATMAP a todo lo ancho
   abajo. Quote/Watchlist conservan posición pero van ocultos (OCULTOS_DEF). */
const DEF_LAYOUT = {
  'it-p-chart': [0.006, 0.01, 0.73, 0.70], 'it-p-macro': [0.742, 0.01, 0.252, 0.70],
  'it-p-board': [0.006, 0.72, 0.988, 0.27],
  'it-p-quote': [0.742, 0.01, 0.252, 0.30], 'it-p-watch': [0.742, 0.315, 0.252, 0.30]
};
function cargarLayout() { try { const j = JSON.parse(localStorage.getItem(LAYOUT_KEY) || 'null'); if (j && typeof j === 'object') S.layout = j; } catch (_) {} }
function guardarLayout() { try { localStorage.setItem(LAYOUT_KEY, JSON.stringify(S.layout)); } catch (_) {} }
function rejilla() { return document.getElementById('it-grid'); }

function aplicarLayout() {
  const grid = rejilla(); if (!grid) return;
  const flotante = window.innerWidth >= 980;
  grid.classList.toggle('it-float', flotante);
  const lay = S.layout || DEF_LAYOUT;
  const W = grid.clientWidth, H = grid.clientHeight;
  PANELES.forEach((id, i) => {
    const el = document.getElementById(id); if (!el) return;
    el.style.display = S.hidden[id] ? 'none' : '';
    if (!el.style.zIndex) el.style.zIndex = 1 + i;
    if (!flotante) { el.style.left = el.style.top = el.style.width = el.style.height = ''; return; }
    if (S.maxed === id) { el.style.left = '0px'; el.style.top = '0px'; el.style.width = W + 'px'; el.style.height = H + 'px'; el.style.zIndex = ++S.zTop; return; }
    const [x, y, w, h] = lay[id] || DEF_LAYOUT[id];
    el.style.left = (x * W) + 'px'; el.style.top = (y * H) + 'px'; el.style.width = (w * W) + 'px'; el.style.height = (h * H) + 'px';
  });
  setTimeout(() => pintarHeat({ instant: true }), 30);
}
function traerFrente(el) { if (window.innerWidth < 980) return; el.style.zIndex = ++S.zTop; }
function maximizar(id) { S.maxed = (S.maxed === id) ? null : id; aplicarLayout(); setTimeout(() => pintarHeat({ instant: true }), 60); }
function cerrarPanel(id) { S.hidden[id] = true; if (S.maxed === id) S.maxed = null; const el = document.getElementById(id); if (el) el.style.display = 'none'; }

/* ── Ultra screen: fullscreen REAL del navegador (sin barras), con la ventana
   maximizada. Un botón flotante vuelve al modo normal (fullscreen regular). ── */
function enFullscreen() { return !!(document.fullscreenElement || document.webkitFullscreenElement); }
function entrarUltra(id) {
  const ov = document.getElementById('it-overlay'); if (!ov) return;
  S.maxed = id; aplicarLayout(); setTimeout(() => pintarHeat({ instant: true }), 60);
  const req = ov.requestFullscreen || ov.webkitRequestFullscreen || ov.msRequestFullscreen;
  if (req) { try { const r = req.call(ov); if (r && r.catch) r.catch(() => {}); } catch (_) {} }
  else { onFsChange(); }   // sin API: al menos muestra el botón de salida
}
function salirUltra() {
  try { if (enFullscreen()) { const ex = document.exitFullscreen || document.webkitExitFullscreen || document.msExitFullscreen; ex.call(document); } } catch (_) {}
  onFsChange();
}
function onFsChange() {
  const ov = document.getElementById('it-overlay'); if (!ov) return;
  let btn = document.getElementById('it-ultra-exit');
  if (enFullscreen()) {
    ov.dataset.ultra = '1';
    if (!btn) {
      btn = document.createElement('button'); btn.id = 'it-ultra-exit'; btn.className = 'it-ultra-exit'; btn.title = 'Exit ultra screen';
      btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14h6v6M20 10h-6V4M14 10l7-7M10 14l-7 7"/></svg>';
      btn.onclick = (e) => { e.stopPropagation(); salirUltra(); };
      ov.appendChild(btn);
    }
  } else {
    ov.dataset.ultra = '';
    if (btn) btn.remove();
  }
  // El grid cambia de tamaño (se ocultan barra/pie/encabezados): recomputar ventanas.
  try { aplicarLayout(); } catch (_) {}
  setTimeout(() => pintarHeat({ instant: true }), 50);
}
function resetLayout() { S.layout = null; S.hidden = Object.assign({}, OCULTOS_DEF); S.maxed = null; try { localStorage.removeItem(LAYOUT_KEY); } catch (_) {} PANELES.forEach((id) => { const el = document.getElementById(id); if (el) el.style.display = ''; }); aplicarLayout(); }

function montarVentanas() {
  const grid = rejilla(); if (!grid) return;
  let modo = null, el = null, sx = 0, sy = 0, sl = 0, st = 0, sw = 0, sh = 0;
  const empezar = (e, panel, tipo) => {
    if (window.innerWidth < 980 || S.maxed) return;
    modo = tipo; el = panel; traerFrente(panel);
    const p = e.touches ? e.touches[0] : e; sx = p.clientX; sy = p.clientY;
    const r = panel.getBoundingClientRect(), g = grid.getBoundingClientRect();
    sl = r.left - g.left; st = r.top - g.top; sw = r.width; sh = r.height;
    panel.classList.add('it-dragging'); e.preventDefault();
    document.addEventListener('mousemove', mover); document.addEventListener('mouseup', soltar);
    document.addEventListener('touchmove', mover, { passive: false }); document.addEventListener('touchend', soltar);
  };
  const mover = (e) => {
    if (!modo) return; const p = e.touches ? e.touches[0] : e; const dx = p.clientX - sx, dy = p.clientY - sy; const W = grid.clientWidth, H = grid.clientHeight;
    if (modo === 'drag') { el.style.left = Math.max(0, Math.min(W - sw, sl + dx)) + 'px'; el.style.top = Math.max(0, Math.min(H - sh, st + dy)) + 'px'; }
    else { el.style.width = Math.max(220, Math.min(W - sl, sw + dx)) + 'px'; el.style.height = Math.max(140, Math.min(H - st, sh + dy)) + 'px'; if (el.id === 'it-p-board') pintarHeat({ instant: true }); }
    e.preventDefault();
  };
  const soltar = () => {
    if (!modo || !el) return; const W = grid.clientWidth, H = grid.clientHeight;
    S.layout = S.layout || JSON.parse(JSON.stringify(DEF_LAYOUT));
    S.layout[el.id] = [parseFloat(el.style.left) / W, parseFloat(el.style.top) / H, parseFloat(el.style.width) / W, parseFloat(el.style.height) / H];
    guardarLayout(); el.classList.remove('it-dragging'); if (el.id === 'it-p-board') pintarHeat({ instant: true });
    modo = null; el = null;
    document.removeEventListener('mousemove', mover); document.removeEventListener('mouseup', soltar);
    document.removeEventListener('touchmove', mover); document.removeEventListener('touchend', soltar);
  };
  grid.querySelectorAll('.it-panel').forEach((panel) => {
    panel.addEventListener('mousedown', () => traerFrente(panel), true);
    const head = panel.querySelector('.it-ph');
    if (head) {
      head.addEventListener('mousedown', (e) => { if (e.target.closest('button')) return; empezar(e, panel, 'drag'); });
      head.addEventListener('touchstart', (e) => { if (e.target.closest('button')) return; empezar(e, panel, 'drag'); }, { passive: false });
    }
    const rz = panel.querySelector('[data-rz]');
    if (rz) { rz.addEventListener('mousedown', (e) => empezar(e, panel, 'resize')); rz.addEventListener('touchstart', (e) => empezar(e, panel, 'resize'), { passive: false }); }
    const mc = panel.querySelector('.it-mcap'); if (mc) mc.onclick = (e) => { e.stopPropagation(); toggleMarketCap(panel.id); };
    const ex = panel.querySelector('.it-expo-board'); if (ex) ex.onclick = (e) => { e.stopPropagation(); exportarHeat(); };
    const ul = panel.querySelector('.it-ultra'); if (ul) ul.onclick = (e) => { e.stopPropagation(); entrarUltra(panel.id); };
    const mx = panel.querySelector('.it-max'); if (mx) mx.onclick = (e) => { e.stopPropagation(); maximizar(panel.id); };
    const cx = panel.querySelector('.it-x'); if (cx) cx.onclick = (e) => { e.stopPropagation(); cerrarPanel(panel.id); };
  });
}

/* ── DISCLAIMER ── */
function mostrarDisclaimer(reView) {
  if (!reView) { try { if (localStorage.getItem(DISC_KEY)) return; } catch (_) {} }
  const old = document.getElementById('it-disc'); if (old) old.remove();
  const es = discEs(false);
  const m = document.createElement('div'); m.className = 'it-modal'; m.id = 'it-disc';
  if (es) m.innerHTML = `<div class="it-modal-bg"></div><div class="it-modal-card">
    ${reView ? '<button class="it-modal-x" aria-label="Close">✕</button>' : ''}
    <div class="it-disc-box">
      <img class="it-disc-seal" src="${SELLO}" alt="" onerror="this.style.display='none'">
      <h3>VWAP Pro</h3>
      <p>Una mesa profesional para leer el <b>VWAP institucional</b> y sus bandas de desviación en tiempo real. Muestra dónde está el precio respecto al valor justo e incluye un analista en vivo (Bot 9) que explica esa posición en palabras claras, además de gráficas profesionales, cotizaciones en vivo, un mapa de calor del mercado y señales macro, todo en una pantalla. Es una herramienta <b>solo de análisis técnico</b>.</p>
      <p>El analista es una <b>guía para interpretar el VWAP</b>, nada más. Lee dónde está el precio respecto al VWAP ahora mismo y explica qué significa esa lectura, solo para <b>apoyar tu propio análisis</b>. No es un asesor financiero, no da asesoría financiera, nunca te dice qué comprar o vender y no garantiza ningún resultado, ganancia ni beneficio.</p>
      <p>Nada en esta sección es asesoría financiera, de inversión, legal ni fiscal, y no se garantiza ningún resultado. Los activos digitales conllevan un riesgo alto, cada entrada y salida es tu propia decisión y tu exclusiva responsabilidad, y usas esta herramienta bajo tu entera responsabilidad.</p>
      ${reView ? '' : `<label class="it-disc-chk"><input type="checkbox" id="it-disc-agree"><span>Entiendo que esto es una herramienta de análisis del VWAP y que el analista es una guía para interpretarlo, no asesoría financiera, y que la uso bajo mi propio riesgo.</span></label>`}
      <button class="it-pay" id="it-disc-ok"${reView ? '' : ' disabled'}>${reView ? 'Cerrar' : 'Aceptar'}</button>
    </div></div>`;
  else m.innerHTML = `<div class="it-modal-bg"></div><div class="it-modal-card">
    ${reView ? '<button class="it-modal-x" aria-label="Close">✕</button>' : ''}
    <div class="it-disc-box">
      <img class="it-disc-seal" src="${SELLO}" alt="" onerror="this.style.display='none'">
      <h3>VWAP Pro</h3>
      <p>A professional desk for reading the <b>institutional VWAP</b> and its deviation bands in real time. It shows where price sits against fair value and includes a live analyst that explains that position in plain words, plus pro charting, live quotes, a market heatmap and macro signals, all on one screen. This is a tool for <b>technical analysis only</b>.</p>
      <p>The analyst is a <b>guide to interpreting the VWAP</b>, nothing more. It reads where price is relative to the VWAP right now and explains what that reading means, only to <b>support your own analysis</b>. It is not a financial advisor, it gives no financial advice, it never tells you what to buy or sell, and it does not guarantee any result, profit or benefit.</p>
      <p>Nothing in this section is financial, investment, legal or tax advice, and no result is guaranteed. Digital assets carry substantial risk, every entry and exit is your own decision and your sole responsibility, and you use this tool entirely at your own risk.</p>
      ${reView ? '' : `<label class="it-disc-chk"><input type="checkbox" id="it-disc-agree"><span>I understand this is a VWAP analysis tool and the analyst is a guide to interpreting the VWAP, not financial advice, and I use it at my own risk.</span></label>`}
      <button class="it-pay" id="it-disc-ok"${reView ? '' : ' disabled'}>${reView ? 'Close' : 'Accept'}</button>
    </div></div>`;
  document.body.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  botonIdiomaDisc(m.querySelector('.it-modal-card'), es, () => { m.remove(); mostrarDisclaimer(reView); }, { izq: !!reView });
  const cerrarM = () => { m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
  if (reView) { m.querySelector('.it-modal-x').onclick = cerrarM; m.querySelector('.it-modal-bg').onclick = cerrarM; }
  else { m.querySelector('.it-modal-bg').onclick = (e) => { e.preventDefault(); e.stopPropagation(); }; const a = m.querySelector('#it-disc-agree'), ok = m.querySelector('#it-disc-ok'); a.addEventListener('change', () => { if (a.checked) ok.removeAttribute('disabled'); else ok.setAttribute('disabled', ''); }); }
  m.querySelector('#it-disc-ok').onclick = () => { if (!reView) { const a = m.querySelector('#it-disc-agree'); if (!a || !a.checked) return; try { localStorage.setItem(DISC_KEY, '1'); } catch (_) {} } cerrarM(); };
}
