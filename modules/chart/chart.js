/* chart.js · Chart — sección GRATIS de Análisis: gráfica de análisis técnico al estilo TradingView, con las piezas de la casa.
 *
 * Aquí NO se opera (sin "set position" por clic derecho, sin Spot): es la mesa de análisis técnico. Lo que reutiliza:
 *   - lightweight-charts LOCAL (../trading-demo/vendor) y ⚙ ajustes de gráfica compartidos (velas/lienzo).
 *   - SELECTOR de pares compartido (niveles/selector-pares.js), el mismo de todas las secciones.
 *   - BARRA de herramientas de dibujo compartida (niveles/barra.js: líneas, fib, pincel, texto, regla, posiciones larga/corta).
 *   - cruceta uniforme (niveles/cruceta.js), capa de INDICADORES (modules/indicadores, los 50) con pestaña Premium.
 *   - stream de velas en vivo (trading-demo/datos.js → WebSocket de Binance, enrutado al espejo por el shim).
 * Propio de esta sección: historial PROFUNDO (se carga hacia atrás al desplazarse: hasta donde Binance tenga datos),
 * rangos rápidos (1D · 5D · 1M · 3M · 6M · YTD · 1Y · 5Y · All), REPRODUCCIÓN (replay vela a vela con velocidad),
 * lista de seguimiento (watchlist) con precios en vivo, ALERTAS de precio y captura de pantalla con marca.
 */
import { pintarCruceta, cursorDeEje } from '../../assets/js/niveles/cruceta.js?v=8';
import { montarAjustes, colGrid } from '../../assets/js/ajustes-grafica.js?v=6';
import { abrirSelectorPares, pintarLogoPar, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=12';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=84';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import { PARES } from '../../assets/js/niveles/config.js?v=2';
import { streamVelas } from '../trading-demo/datos.js?v=3';
import { montarCapaInd } from '../indicadores/capa.js?v=22';
import { crearDemoReplay, crearLineaPick } from '../../assets/js/velas-replay.js?v=13';   // trading DEMO del replay + línea de pick (compartidos con el resto de secciones)

import { decimales as decPrecio, fmtPrecio as fmtPrecioU, formatoLC, aplicarEjeLC } from '../../assets/js/precio.js?v=3';   // formato de precio y eje UNIFORMES de la plataforma
const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);
const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BINANCE = 'https://api.binance.com/api/v3';   // el feed-shim lo reescribe al espejo abierto en EE. UU.

/* Temporalidades NATIVAS de Binance (todas con stream en vivo). Default 1h. */
const TFS = [
  { id: '10s', n: '10s' }, { id: '20s', n: '20s' }, { id: '30s', n: '30s' },
  { id: '1m', n: '1m' }, { id: '3m', n: '3m' }, { id: '5m', n: '5m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' },
  { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '4h', n: '4H' }, { id: '6h', n: '6H' }, { id: '12h', n: '12H' },
  { id: '1d', n: '1D' }, { id: '1w', n: '1W' }, { id: '1M', n: '1M' }
];
const SEG_TF = { '10s': 10, '20s': 20, '30s': 30, '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '12h': 43200, '1d': 86400, '1w': 604800, '1M': 2592000 };
/* Rangos rápidos (pie): temporalidad que usa cada uno y cuántos segundos hacia atrás se muestran. */
const RANGOS = [
  { id: '1D', tf: '5m', seg: 86400 }, { id: '5D', tf: '30m', seg: 5 * 86400 }, { id: '1M', tf: '2h', seg: 30 * 86400 },
  { id: '3M', tf: '6h', seg: 91 * 86400 }, { id: '6M', tf: '12h', seg: 182 * 86400 }, { id: 'YTD', tf: '1d', seg: 0 },
  { id: '1Y', tf: '1d', seg: 365 * 86400 }, { id: '5Y', tf: '1w', seg: 5 * 365 * 86400 }, { id: 'All', tf: '1w', seg: -1 }
];
const MAX_VELAS = 25000;          // tope de historial en memoria por moneda+TF
const AGG = { '10s': { base: '1s', sec: 10, paginas: 5 }, '20s': { base: '1s', sec: 20, paginas: 5 }, '30s': { base: '1s', sec: 30, paginas: 6 } };   // TF por debajo del minuto: se arman desde 1s (Binance no las sirve)
const TZ_KEY = 'df-chart-tz-v1', TIPO_KEY = 'df-chart-tipo-v1';
/* Zonas horarias más usadas (la etiqueta UTC±N se calcula en vivo, con horario de verano incluido). */
const ZONAS = ['UTC', 'America/New_York', 'America/Toronto', 'America/Mexico_City', 'America/Bogota', 'America/Lima', 'America/Caracas', 'America/Santiago', 'America/Argentina/Buenos_Aires', 'America/Sao_Paulo', 'America/Los_Angeles', 'America/Chicago', 'Europe/London', 'Europe/Madrid', 'Europe/Paris', 'Europe/Berlin', 'Europe/Moscow', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Hong_Kong', 'Asia/Tokyo', 'Australia/Sydney'];
/* Tipos de gráfica que ofrece esta sección (se eligen en ⚙ Ajustes → Velas). Todos se construyen con series de
   lightweight-charts a partir de las MISMAS velas: Renko y Heikin Ashi se transforman aquí. */
const TIPOS = ['velas', 'huecas', 'barras', 'ha', 'linea', 'marcadores', 'escalon', 'area', 'base', 'hlc', 'columnas', 'renko'];
const TIPO_NOM = { velas: 'Candles', huecas: 'Hollow candles', barras: 'Bars', ha: 'Heikin Ashi', linea: 'Line', marcadores: 'Line with markers', escalon: 'Step line', area: 'Area', base: 'Baseline', hlc: 'HLC area', columnas: 'Columns', renko: 'Renko' };
/* Miniatura de ejemplo de cada tipo (SVG 64x36), como la ventana de TradingView. */
function miniTipo(t) {
  const U = '#2ee86a', D = '#ff5b6e', G = '#E8B84B';
  const c = (x, o, cl, h, l, hollow) => `<line x1="${x}" y1="${h}" x2="${x}" y2="${l}" stroke="${cl}" stroke-width="1.2"/><rect x="${x - 3}" y="${Math.min(o, cl === U ? o - 8 : o + 8)}" width="6" height="8" fill="${hollow && cl === U ? 'none' : cl}" stroke="${cl}" stroke-width="1.2"/>`;
  const velas = (hollow) => [[8, 26, U, 14, 32], [20, 20, U, 8, 26], [32, 12, D, 8, 26], [44, 18, D, 14, 30], [56, 24, U, 12, 30]].map(([x, o, cl, h, l]) => c(x, o, cl, h, l, hollow)).join('');
  const bars = [[8, 26, U, 14, 32], [20, 20, U, 8, 26], [32, 12, D, 8, 26], [44, 18, D, 14, 30], [56, 24, U, 12, 30]].map(([x, o, cl, h, l]) => `<line x1="${x}" y1="${h}" x2="${x}" y2="${l}" stroke="${cl}" stroke-width="1.6"/><line x1="${x - 4}" y1="${o}" x2="${x}" y2="${o}" stroke="${cl}" stroke-width="1.6"/><line x1="${x}" y1="${cl === U ? o - 8 : o + 8}" x2="${x + 4}" y2="${cl === U ? o - 8 : o + 8}" stroke="${cl}" stroke-width="1.6"/>`).join('');
  const pts = '4,28 14,18 24,22 34,10 44,16 54,8 62,14', poly = (extra) => `<polyline points="${pts}" fill="none" stroke="${G}" stroke-width="1.8" ${extra || ''}/>`;
  const step = `<polyline points="4,28 14,28 14,18 24,18 24,22 34,22 34,10 44,10 44,16 54,16 54,8 62,8" fill="none" stroke="${G}" stroke-width="1.8"/>`;
  const body = {
    velas: velas(false), huecas: velas(true), barras: bars, ha: velas(false).replace(/stroke-width="1.2"/g, 'stroke-width="1.2" opacity=".85"'),
    linea: poly(), marcadores: poly() + pts.split(' ').map((p) => { const [x, y] = p.split(','); return `<circle cx="${x}" cy="${y}" r="2" fill="${G}"/>`; }).join(''), escalon: step,
    area: `<polygon points="4,34 ${pts} 62,34" fill="rgba(232,184,75,.28)"/>` + poly(),
    base: `<line x1="2" y1="18" x2="64" y2="18" stroke="#5c6672" stroke-dasharray="3 2"/><polygon points="4,18 ${pts} 62,18" fill="rgba(46,232,106,.3)"/><polyline points="${pts}" fill="none" stroke="${U}" stroke-width="1.6"/>`,
    hlc: `<polygon points="4,24 14,14 24,18 34,6 44,12 54,4 62,10 62,18 54,12 44,20 34,14 24,26 14,22 4,32" fill="rgba(232,184,75,.22)"/>` + poly('stroke="#fff" stroke-width="1.2"'),
    columnas: [8, 20, 32, 44, 56].map((x, i) => `<rect x="${x - 4}" y="${[20, 14, 8, 16, 11][i]}" width="8" height="${34 - [20, 14, 8, 16, 11][i]}" fill="${i === 3 ? D : U}" opacity=".85"/>`).join(''),
    renko: [[4, 24, U], [14, 16, U], [24, 8, U], [34, 16, D], [44, 24, D], [54, 16, U]].map(([x, y, cl]) => `<rect x="${x}" y="${y}" width="9" height="8" fill="${cl}" opacity=".9"/>`).join('')
  }[t] || '';
  return `<svg viewBox="0 0 66 36" width="66" height="36" aria-hidden="true">${body}</svg>`;
}
const WL_KEY = 'df-chart-watchlist-v1', AL_KEY = 'df-chart-alertas-v1', WL_DEF = ['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK', 'DOT'];

const S = {
  activo: null, tf: '1h', velas: [], chart: null, serie: null, LC: null, barra: null, _capa: null, _aj: null,
  gen: 0, _cursor: null, _raf: null, _timer: null, _ws: null, _wsKey: '', _wsTickAt: 0, _vistaSet: false,
  cargandoMas: false, finHistorial: false, sideOn: true, sideTab: 'wl', wl: [], _wlT: null, alertas: [], _alLineas: [],
  modoAlerta: false, replay: null, _repTimer: null, _repPick: false,
  tz: (() => { try { return localStorage.getItem(TZ_KEY) || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (_) { return 'UTC'; } })(),
  tipo: 'velas', _extra: []   // tipo de gráfica actual y series auxiliares (p. ej. líneas high/low del HLC)
};

const CHEV = '<svg class="ch-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
// Logo OFICIAL de Binance (diamante dorado de cuadrados), no la "B" negra.
const BIN_LOGO = '<svg class="binlg" viewBox="0 0 126.6 126.6" width="13" height="13" aria-hidden="true"><path fill="#F0B90B" d="M38.7 53.2 63.3 28.6l24.6 24.6 14.3-14.3L63.3 0 24.4 38.9zM0 63.3l14.3-14.3 14.3 14.3-14.3 14.3zM38.7 73.4 63.3 98l24.6-24.6 14.3 14.3-38.9 38.9-38.9-38.9zM98 63.3l14.3-14.3 14.3 14.3-14.3 14.3zM77.8 63.3 63.3 48.8 52.6 59.5l-1.2 1.2-2.6 2.5 14.5 14.5 14.5-14.5z"/></svg>';
const IC = {
  back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  plus: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  ind: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 17l5-6 4 3 5-7 4 4"/><path d="M3 21h18"/></svg>',
  replay: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M11 9v6l5-3z" fill="currentColor"/></svg>',
  bell: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  cam: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  list: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1" fill="currentColor"/><circle cx="4" cy="12" r="1" fill="currentColor"/><circle cx="4" cy="18" r="1" fill="currentColor"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7 5v14l12-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
  step: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M6 5v14l9-7z"/><path d="M17 5h2v14h-2z"/></svg>',
  pick: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M5 8l7-5 7 5"/></svg>',
  velas: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3v3M8 18v3M16 7v2M16 15v2"/><rect x="5" y="6" width="6" height="12" rx="1"/><rect x="13" y="9" width="6" height="6" rx="1"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  reset: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg>'
};

function estilos() {
  if ($('ch-css')) return;
  const s = document.createElement('style'); s.id = 'ch-css';
  s.textContent = `
  #ch-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .ch-top{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid #13151a;flex:0 0 auto;overflow-x:auto;scrollbar-width:none}
  .ch-top::-webkit-scrollbar{display:none}
  .ch-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;flex:0 0 auto}
  .ch-back:hover{color:#E8B84B;border-color:#C9A84B}
  .ch-sep{width:1px;height:22px;background:#232c38;flex:0 0 auto}
  .ch-coin,.ch-tfsel{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;flex:0 0 auto}
  .ch-coin:hover,.ch-tfsel:hover{border-color:#C9A84B}
  .ch-coin i{width:20px;height:20px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;font-size:12px;line-height:20px;text-align:center;flex:0 0 auto}
  .ch-coin i svg{width:100%;height:100%;border-radius:50%;display:block}
  .ch-coin span{color:#8b95a1;font-weight:600;font-size:12px;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ch-chev{opacity:.7;display:inline-flex}
  .ch-pxbox{display:inline-flex;align-items:baseline;gap:7px;margin-left:2px;flex:0 0 auto}
  .ch-px{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb}
  .ch-chg{font:600 12px 'IBM Plex Mono',monospace}
  .ch-spacer{flex:1 1 auto}
  .ch-ico{width:34px;height:34px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}
  .ch-ico:hover{color:#fff;border-color:#C9A84B}
  .ch-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .ch-cd{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px 0 9px;border-radius:9px;border:1px solid #1d2026;background:#08090c;flex:0 0 auto}
  .ch-cd b{font:800 13px 'IBM Plex Mono',monospace;color:#e8eef5;letter-spacing:.02em;min-width:46px;text-align:right}
  .ch-cd i{width:16px;height:16px;border-radius:50%;background:conic-gradient(#E8B84B calc(var(--p,0)*1turn),#1d2026 0);position:relative;flex:0 0 auto}
  .ch-cd i::after{content:'';position:absolute;inset:3px;border-radius:50%;background:#08090c}
  .ch-cd.soon{border-color:rgba(232,184,75,.55)}.ch-cd.soon b{color:#E8B84B}
  .ch-ico.txt{width:auto;padding:0 11px;gap:6px;display:inline-flex;align-items:center;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif}
  .ch-stage{flex:1 1 auto;display:flex;min-height:0;position:relative}
  .ch-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;min-height:0}
  .ch-cvwrap{position:relative;flex:1 1 auto;min-width:0;min-height:0;cursor:crosshair}
  .ch-cv{position:absolute;inset:0;z-index:1}
  .ch-grid{position:absolute;inset:0;z-index:0;pointer-events:none;background-image:repeating-linear-gradient(90deg,var(--ch-gv,rgba(35,43,53,.4)) 0 1px,transparent 1px 90px)}   /* cuadrícula vertical uniforme, como en el resto de secciones */
  .ch-cross{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
  .ch-wm{position:absolute;left:64px;bottom:40px;z-index:1;opacity:.85;pointer-events:none}
  .ch-wm img{height:42px;width:auto;display:block;filter:drop-shadow(0 2px 9px rgba(0,0,0,.95))}
  .ch-spin{position:absolute;inset:0;display:grid;place-items:center;z-index:5;color:#8b95a1;font:600 14px 'Plus Jakarta Sans',system-ui,sans-serif;background:#05070a}
  .ch-foot{display:flex;align-items:center;gap:4px;padding:5px 10px;border-top:1px solid #13151a;flex:0 0 auto}
  .ch-rng{height:26px;padding:0 9px;border-radius:7px;border:1px solid transparent;background:transparent;color:#8b95a1;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
  .ch-rng:hover{color:#fff;background:#0c0d11}
  .ch-rng.on{color:#E8B84B;border-color:#3a3220;background:#1b1407}
  .ch-foot-sp{flex:1 1 auto}
  .ch-clock{font:600 11px 'IBM Plex Mono',monospace;color:#6b7684}
  .ch-side{flex:0 0 auto;width:272px;border-left:1px solid #13151a;display:flex;flex-direction:column;min-height:0;background:#070a0e}
  .ch-side.off{display:none}
  .ch-tabs{display:flex;gap:4px;padding:8px 8px 0;border-bottom:1px solid #13151a}
  .ch-tab{flex:1;height:30px;border:0;background:transparent;color:#8b95a1;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;border-bottom:2px solid transparent}
  .ch-tab.on{color:#E8B84B;border-bottom-color:#E8B84B}
  .ch-sidebody{flex:1 1 auto;overflow:auto;min-height:0;scrollbar-width:thin}
  .ch-wlh{display:grid;grid-template-columns:1fr 70px 62px 22px;gap:4px;padding:7px 10px 4px;font:600 10px 'IBM Plex Mono',monospace;color:#5c6672;text-transform:uppercase;letter-spacing:.6px}
  .ch-wlr{display:grid;grid-template-columns:1fr 70px 62px 22px;gap:4px;align-items:center;padding:6px 10px;cursor:pointer;border-left:2px solid transparent}
  .ch-wlr:hover{background:#08090c}
  .ch-wlr.on{border-left-color:#E8B84B;background:#0f1319}
  .ch-wlr .nm{display:flex;align-items:center;gap:7px;min-width:0}
  .ch-wlr .nm i{width:18px;height:18px;border-radius:50%;background:#1c2530 center/contain no-repeat;flex:0 0 auto;display:inline-block;font-size:10px;line-height:18px;text-align:center}
  .ch-wlr .nm i svg{width:100%;height:100%;border-radius:50%;display:block}
  .ch-wlr .nm b{font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#e8ecf1}
  .ch-wlr .px{font:600 11.5px 'IBM Plex Mono',monospace;color:#d7dde6;text-align:right}
  .ch-wlr .chg{font:600 11px 'IBM Plex Mono',monospace;text-align:right}
  .ch-wlr .up{color:#2ee86a}.ch-wlr .dn{color:#ff5b6e}
  .ch-wlr .rm{width:20px;height:20px;border:0;background:transparent;color:#4b5563;cursor:pointer;display:grid;place-items:center;border-radius:5px;opacity:0}
  .ch-wlr:hover .rm{opacity:1}.ch-wlr .rm:hover{color:#ff5b6e;background:#1a1012}
  .ch-wladd{margin:8px 10px;height:30px;width:calc(100% - 20px);border-radius:8px;border:1px dashed #1d2026;background:transparent;color:#8b95a1;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .ch-wladd:hover{color:#E8B84B;border-color:#C9A84B}
  .ch-alr{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #11161d}
  .ch-alr b{font:700 12px 'IBM Plex Mono',monospace;color:#E8B84B}
  .ch-alr span{font:600 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#8b95a1;flex:1}
  .ch-alr .rm{width:22px;height:22px;border:0;background:transparent;color:#4b5563;cursor:pointer;border-radius:5px;display:grid;place-items:center}
  .ch-alr .rm:hover{color:#ff5b6e}
  .ch-empty{padding:18px 12px;color:#5c6672;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;text-align:center;line-height:1.5}
  .ch-hint{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:6;padding:7px 12px;border-radius:9px;background:#1b1407;border:1px solid #C9A84B;color:#E8B84B;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;pointer-events:none;white-space:nowrap}
  .ch-rep{position:absolute;left:50%;bottom:78px;transform:translateX(-50%);z-index:7;display:flex;align-items:center;gap:4px;padding:5px 7px;border-radius:12px;background:linear-gradient(180deg,rgba(24,30,40,.96),rgba(14,18,26,.96));border:1px solid rgba(255,255,255,.12);box-shadow:0 14px 40px rgba(0,0,0,.6);width:max-content;max-width:calc(100% - 16px);flex-wrap:wrap;justify-content:center}
  .ch-rep button{height:28px;min-width:28px;padding:0 7px;border-radius:7px;border:1px solid #1d2026;background:#0c0d11;color:#cfd8e2;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;font:700 11px 'IBM Plex Mono',monospace}
  .ch-rep button:hover{border-color:#C9A84B;color:#fff}
  .ch-rep button.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .ch-rep .lbl{font:600 11px 'IBM Plex Mono',monospace;color:#8b95a1;padding:0 6px;white-space:nowrap}
  .ch-tfmenu-wrap{position:fixed;z-index:4200;background:#08090c;border:1px solid #1d2026;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .ch-tfmenu{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;min-width:220px}
  .ch-tfi{height:32px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#cfd8e2;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
  .ch-tfi:hover{border-color:#C9A84B;color:#fff}.ch-tfi.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .ch-toast{position:fixed;right:16px;bottom:16px;z-index:70001;padding:11px 14px;border-radius:12px;background:#08090c;border:1px solid #C9A84B;color:#e8ecf1;font:600 13px 'Plus Jakarta Sans',system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.6);max-width:320px}
  .ch-toast b{color:#E8B84B}
  #ch-cv > .ajg-btn{display:none}
  .ch-tipos{position:fixed;z-index:4300;width:min(420px,calc(100vw - 16px));padding:8px;border-radius:14px;background:#08090c;border:1px solid #1d2026;box-shadow:0 20px 44px rgba(0,0,0,.55);display:grid;grid-template-columns:1fr 1fr;gap:4px}
  .ch-tipos button{display:flex;align-items:center;gap:10px;height:48px;padding:0 10px;border-radius:10px;border:1px solid transparent;background:transparent;color:#d7dde6;font:600 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;text-align:left}
  .ch-tipos button:hover{background:#0f1014}.ch-tipos button.on{border-color:#C9A84B;background:#1b1407;color:#E8B84B}
  .ch-tipos svg{flex:0 0 auto;background:#05070a;border-radius:6px;padding:2px}
  .ch-modal{position:fixed;inset:0;z-index:4400;background:rgba(3,5,8,.72);backdrop-filter:blur(4px);display:grid;place-items:center;padding:14px}
  .ch-mk{width:min(760px,100%);max-height:min(82vh,760px);display:flex;flex-direction:column;border-radius:16px;background:#060709;border:1px solid #1d2026;box-shadow:0 30px 80px rgba(0,0,0,.7);overflow:hidden}
  .ch-mk-h{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #13151a}
  .ch-mk-h svg{color:#8b95a1;flex:0 0 auto}
  .ch-mk-h input{flex:1;height:36px;border:0;background:transparent;color:#eef4fb;font:600 15px 'Plus Jakarta Sans',system-ui,sans-serif;outline:none}
  .ch-mk-h input::placeholder{color:#5c6672}
  .ch-mk-x{width:32px;height:32px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;cursor:pointer;display:grid;place-items:center}
  .ch-mk-x:hover{color:#fff;border-color:#C9A84B}
  .ch-mk-chips{display:flex;gap:6px;padding:10px 14px 4px;flex-wrap:wrap}
  .ch-chip{height:28px;padding:0 12px;border-radius:999px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .ch-chip.on{background:#eef4fb;color:#060709;border-color:#eef4fb}
  .ch-mk-l{flex:1 1 auto;overflow:auto;min-height:0;padding:6px 6px 10px;scrollbar-width:thin}
  .ch-mr{display:grid;grid-template-columns:40px 1fr auto 34px;gap:10px;align-items:center;width:100%;padding:8px 10px;border-radius:10px;border:0;background:transparent;color:#e8ecf1;cursor:pointer;text-align:left}
  .ch-mr:hover{background:#0c0d11}
  .ch-mr i.lg{width:34px;height:34px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:grid;place-items:center;font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif;color:#aeb9c6}
  .ch-mr i.lg svg{width:100%;height:100%;border-radius:50%;display:block}
  .ch-mr .t{display:flex;flex-direction:column;gap:2px;min-width:0}
  .ch-mr .t b{font:800 14px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.2px}
  .ch-mr .t span{font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#8b95a1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ch-mr .t em{font:800 8.5px 'IBM Plex Mono',monospace;color:#8b95a1;background:#0f1014;padding:2px 5px;border-radius:4px;margin-left:6px;font-style:normal;letter-spacing:.5px}
  .ch-mr .ex{display:inline-flex;align-items:center;gap:7px;font:800 10.5px 'IBM Plex Mono',monospace;color:#8b95a1;letter-spacing:.5px}
  .ch-mr .ex i{width:18px;height:18px;border-radius:50%;background:#F0B90B;color:#1a1405;display:grid;place-items:center;font:900 10px sans-serif}
  .ch-mr .add{width:30px;height:30px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;display:grid;place-items:center}
  .ch-mr .add.on{color:#2ee86a;border-color:rgba(46,232,106,.5)}
  .ch-mk-empty{padding:24px;text-align:center;color:#5c6672;font:600 13px 'Plus Jakarta Sans',system-ui,sans-serif}
  .ch-pop{position:fixed;z-index:4300;width:280px;padding:12px;border-radius:14px;background:#08090c;border:1px solid #1d2026;box-shadow:0 20px 44px rgba(0,0,0,.55);font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#d7dde6}
  .ch-pop h4{margin:0 0 8px;font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif;color:#eef4fb}
  .ch-pop input{width:100%;height:36px;box-sizing:border-box;border-radius:9px;border:1px solid #1d2026;background:#05070a;color:#eef4fb;font:700 14px 'IBM Plex Mono',monospace;padding:0 10px;outline:none}
  .ch-pop input[type=number]{-moz-appearance:textfield;appearance:textfield}
  .ch-pop input::-webkit-outer-spin-button,.ch-pop input::-webkit-inner-spin-button{-webkit-appearance:none;margin:0}
  .ch-pop input:focus{border-color:#C9A84B}
  .ch-pop .row{display:flex;gap:8px;margin-top:10px}
  .ch-pop .row button{flex:1;height:34px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#d7dde6;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .ch-pop .row button.go{background:linear-gradient(180deg,#E8B84B,#C9A84B);color:#1a1405;border-color:transparent}
  .ch-pop .hint{margin-top:8px;color:#8b95a1;font-size:11px;line-height:1.4}
  .ch-conf{position:fixed;inset:0;z-index:4500;background:rgba(3,5,8,.6);display:grid;place-items:center;padding:16px}
  .ch-conf .bx{width:min(380px,100%);padding:16px;border-radius:14px;background:#08090c;border:1px solid #1d2026;box-shadow:0 20px 50px rgba(0,0,0,.6);color:#d7dde6;font:600 13px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5}
  .ch-conf .bx b{color:#E8B84B}
  .ch-conf .row{display:flex;gap:8px;margin-top:14px;justify-content:flex-end}
  .ch-conf .row button{height:34px;padding:0 14px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#d7dde6;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .ch-conf .row button.go{background:linear-gradient(180deg,#E8B84B,#C9A84B);color:#1a1405;border-color:transparent}
  .ch-rep .cd{display:inline-flex;align-items:center;gap:6px;font:800 12px 'IBM Plex Mono',monospace;color:#E8B84B;padding:0 8px;min-width:58px}
  .ch-rep .cd i{width:12px;height:12px;border-radius:50%;background:conic-gradient(#E8B84B calc(var(--p,0)*1turn),#1d2026 0);display:inline-block}
  @media(max-width:600px){.ch-tipos{grid-template-columns:1fr}.ch-mr{grid-template-columns:34px 1fr 34px}.ch-mr .ex{display:none}}   /* la tuerca vive en la barra superior (junto a la lista), no flotando sobre la gráfica */
  .ch-ctx{position:fixed;z-index:4300;min-width:220px;padding:6px;border-radius:12px;background:#08090c;border:1px solid #1d2026;box-shadow:0 20px 44px rgba(0,0,0,.55)}
  .ch-ctx button{display:flex;align-items:center;gap:9px;width:100%;height:32px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:#d7dde6;font:600 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;text-align:left}
  .ch-ctx button:hover{background:#0f1014;color:#fff}
  .ch-ctx button b{font:700 12px 'IBM Plex Mono',monospace;color:#E8B84B;margin-left:auto}
  .ch-ctx .sep{height:1px;background:#13151a;margin:4px 2px}
  .ch-tzbtn{height:24px;padding:0 8px;border-radius:7px;border:1px solid transparent;background:transparent;color:#6b7684;font:600 11px 'IBM Plex Mono',monospace;cursor:pointer}
  .ch-tzbtn:hover{color:#fff;background:#0c0d11;border-color:#1d2026}
  .ch-tzmenu{position:fixed;z-index:4300;width:260px;max-height:min(60vh,420px);overflow:auto;padding:6px;border-radius:12px;background:#08090c;border:1px solid #1d2026;box-shadow:0 20px 44px rgba(0,0,0,.55);scrollbar-width:thin}
  .ch-tzmenu button{display:flex;justify-content:space-between;width:100%;height:30px;padding:0 10px;border:0;border-radius:8px;background:transparent;color:#d7dde6;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .ch-tzmenu button:hover{background:#0f1014}.ch-tzmenu button.on{color:#E8B84B}
  .ch-tzmenu button i{font:600 11px 'IBM Plex Mono',monospace;color:#8b95a1;font-style:normal}
  @media(max-width:820px){
    .ch-side{position:absolute;right:0;top:0;bottom:0;z-index:8;width:min(272px,86vw);box-shadow:-20px 0 40px rgba(0,0,0,.6)}
    .ch-wm{left:52px;bottom:34px}.ch-wm img{height:30px}
    .ch-pxbox{display:none}
    .ch-foot{overflow-x:auto;scrollbar-width:none}.ch-foot::-webkit-scrollbar{display:none}
  }`;
  document.head.appendChild(s);
}

/* ─────────── apertura / cierre ─────────── */
/* opts (opcional, aditivo; sin opts todo sigue igual):
     par: id del par ('BTC'), tf: temporalidad nativa ('15m'), indicadores: estado de la capa
     ({ ovl:['ema','ema#2'], oscKs:['rsi'], cfg:{...} }). Lo usa Signals para abrir la gráfica de una
     señal con la herramienta de posición de la casa ya pintada (el dibujo lo escribe Signals en
     'cco-dibujos' bajo 'chart|PAR', el mismo sitio donde la barra los lee). */
export async function abrirChart(opts = {}) {
  if ($('ch-overlay')) return;
  estilos();
  S.sideOn = window.innerWidth > 820;   // en móvil la lista de seguimiento arranca oculta (se abre con su botón)
  if (opts && opts.par) { const p = parDe(String(opts.par)); if (p) { S.activo = p; S._vistaSet = false; } }
  if (opts && opts.tf && SEG_TF[opts.tf]) S.tf = opts.tf;
  if (opts && opts.indicadores) S._capaEst = opts.indicadores;
  if (!S.activo) S.activo = parDe('BTC') || { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', cg: 'bitcoin' };
  S.wl = cargarWL(); S.alertas = cargarAlertas();
  const ov = document.createElement('div'); ov.id = 'ch-overlay';
  ov.innerHTML = `
    <div class="ch-top">
      <button class="ch-back" id="ch-back">${IC.back}Back</button>
      <div class="ch-sep"></div>
      <button class="ch-coin" id="ch-coin"><i id="ch-coin-lg"></i><b id="ch-coin-id">BTC</b><span id="ch-coin-n">Bitcoin</span>${CHEV}</button>
      <button class="ch-tfsel" id="ch-tfsel"><b id="ch-tfsel-n">1H</b>${CHEV}</button>
      <button class="ch-ico" id="ch-tipo" title="Chart type">${IC.velas}</button>
      <button class="ch-ico" id="ch-search" title="Search any symbol">${IC.plus}</button>
      <div class="ch-pxbox"><b class="ch-px" id="ch-px"></b><span class="ch-chg" id="ch-chg"></span></div>
      <div class="ch-sep"></div>
      <button class="ch-ico txt ob-indbtn" id="ch-ind" data-ind title="Indicators">${IC.ind}<span>Indicators</span></button>
      <button class="ch-ico txt" id="ch-replay" title="Bar replay">${IC.replay}<span>Replay</span></button>
      <button class="ch-ico" id="ch-alert" title="Price alert (then click a price on the chart)">${IC.bell}</button>
      <div class="ch-spacer"></div>
      <div class="ch-cd" id="ch-cd" title="Time left for the current candle"><i id="ch-cd-ring"></i><b id="ch-cd-v">--:--</b></div>
      <button class="ch-ico" id="ch-shot" title="Take a snapshot">${IC.cam}</button>
      <button class="ch-ico" id="ch-gear" title="Chart settings">${IC.gear}</button>
      <button class="ch-ico${S.sideOn ? ' on' : ''}" id="ch-sidebtn" title="Watchlist">${IC.list}</button>
    </div>
    <div class="ch-stage">
      <div class="ch-main">
        <div class="ch-cvwrap" id="ch-cvwrap">
          <div class="ch-grid" id="ch-grid"></div>
          <div class="ch-cv" id="ch-cv"></div>
          <canvas class="ch-cross" id="ch-cross"></canvas>
          <div class="ch-wm"><img src="${LOGO}" alt=""></div>
          <div class="ch-spin" id="ch-spin">Loading market data…</div>
        </div>
        <div class="ch-foot" id="ch-foot">${RANGOS.map((r) => `<button class="ch-rng" data-rng="${r.id}">${r.id}</button>`).join('')}<span class="ch-foot-sp"></span><button class="ch-tzbtn" id="ch-clock" title="Time zone"></button></div>
      </div>
      <aside class="ch-side${S.sideOn ? '' : ' off'}" id="ch-side">
        <div class="ch-tabs"><button class="ch-tab on" data-tab="wl">Watchlist</button><button class="ch-tab" data-tab="al">Alerts</button></div>
        <div class="ch-sidebody" id="ch-sidebody"></div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  // "How it works" (26 dic): boton ? estandar en la barra superior + recorrido guiado completo la primera vez (y al entrar
  // por primera vez tras firmar el disclaimer). Motor compartido: assets/js/tutor/tutor.js; guia: tutor/guias/chart.js.
  import(new URL('../../assets/js/tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('../../assets/js/tutor/guias/chart.js?v=1', import.meta.url).href);
    const top = ov.querySelector('.ch-top'); if (!top) return;
    const vivo = () => !!document.getElementById('ch-overlay');
    TU.botonComoFunciona({ donde: top, id: 'chart', pasos: G.pasos, antesDe: top.querySelector('#ch-shot'), vivo, clasico: () => TU.mostrarLeyenda({ id: 'chart', titulo: G.leyenda.titulo, filas: G.leyenda.filas, pasos: G.pasos }) });
    TU.autoArrancar({ id: 'chart', pasos: G.pasos, vivo });
  }).catch(() => {});
  $('ch-back').onclick = cerrar;
  // Moneda: el selector compartido (rápido, el de siempre). Lupa/"+": la ventana GRANDE de búsqueda (nombre o par).
  const abrirSel = async (ancla) => { if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } const lista = await listaMercado(); abrirSelectorPares(ancla, { actual: S.activo.id, soloCripto: true, analisis: true, lista, alSeleccionar: (id, p) => elegir(p || lista.find((x) => x.id === id)) }); };
  // Abrir CUALQUIER ventana del top bar cierra las demás (antes se superponían y se buggeaban). Escala general
  // vía el evento 'nv-cerrar-flotantes' que escuchan el selector de monedas, el menú de tipo y los indicadores.
  const cerrarMenusTop = () => {
    try { cerrarSelector(); } catch (_) {} try { cerrarTz(); } catch (_) {} try { cerrarTipos(); } catch (_) {}
    try { cerrarMenu(); } catch (_) {} try { cerrarPopAlerta(); } catch (_) {}
    try { document.querySelectorAll('.ch-modal').forEach((m) => m.remove()); } catch (_) {}
    try { if (S._capa && S._capa.cerrarPanel) S._capa.cerrarPanel(); } catch (_) {}
    try { document.dispatchEvent(new CustomEvent('nv-cerrar-flotantes')); } catch (_) {}
  };
  $('ch-coin').onclick = (e) => { e.stopPropagation(); const ab = !!document.querySelector('.psel-menu'); cerrarMenusTop(); if (!ab) abrirSel($('ch-coin')); };
  $('ch-search').onclick = (e) => { e.stopPropagation(); cerrarMenusTop(); modalMercado({ onPick: (p) => elegir(p) }); };
  $('ch-tfsel').onclick = (e) => { e.stopPropagation(); const ab = !!_menu; cerrarMenusTop(); if (!ab) menuTfs($('ch-tfsel')); };
  $('ch-replay').onclick = (e) => { e.stopPropagation(); cerrarMenusTop(); toggleReplay(); };
  $('ch-alert').onclick = (e) => { e.stopPropagation(); cerrarMenusTop(); pedirPermisoNotif(); popAlerta($('ch-alert')); };
  $('ch-shot').onclick = (e) => { e.stopPropagation(); captura(); };
  $('ch-gear').onclick = (e) => { e.stopPropagation(); cerrarMenusTop(); abrirAjustes(); };
  $('ch-tipo').onclick = (e) => { e.stopPropagation(); const ab = !!_tiposMenu; cerrarMenusTop(); if (!ab) menuTipos($('ch-tipo')); };   // toggle + cierra las demás
  $('ch-clock').onclick = (e) => { e.stopPropagation(); const ab = !!_tzMenu; cerrarMenusTop(); if (!ab) menuTz($('ch-clock')); };
  try { const ib = $('ch-ind'); if (ib) ib.addEventListener('click', () => cerrarMenusTop(), true); } catch (_) {}   // al abrir Indicators, cierra las otras (fase captura, antes del handler de la capa)
  $('ch-sidebtn').onclick = () => { S.sideOn = !S.sideOn; $('ch-side').classList.toggle('off', !S.sideOn); $('ch-sidebtn').classList.toggle('on', S.sideOn); };
  ov.querySelectorAll('.ch-tab').forEach((b) => b.onclick = () => { S.sideTab = b.dataset.tab; ov.querySelectorAll('.ch-tab').forEach((x) => x.classList.toggle('on', x === b)); renderSide(); });
  ov.querySelectorAll('[data-rng]').forEach((b) => b.onclick = () => aplicarRango(b.dataset.rng));
  window.addEventListener('resize', onResize);
  pintarCoin(); pintarTfs(); renderSide();
  await montarChart();
  NIV.seccion = 'chart';
  // Limpieza de residuos: una version antigua de Signals guardaba la posicion de cada señal en 'cco-dibujos' bajo
  // 'chart|PAR' (marcada _sig) y aparecia aqui como si la hubiera puesto el usuario. Signals ya no escribe aqui;
  // se borran las que quedaron en el navegador antes de que la barra las cargue.
  try { const m = JSON.parse(localStorage.getItem('cco-dibujos') || '{}'); let sucio = false; for (const kk of Object.keys(m)) { if (Array.isArray(m[kk]) && m[kk].some((d) => d && d._sig)) { m[kk] = m[kk].filter((d) => !(d && d._sig)); sucio = true; } } if (sucio) localStorage.setItem('cco-dibujos', JSON.stringify(m)); } catch (_) {}
  try { S.barra = montarBarra($('ch-cvwrap')); } catch (_) { S.barra = null; }
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try {
    S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('ch-cvwrap'), el: $('ch-ind'), lang: () => 'en', maxOsc: 3, hoverClic: true, estado: S._capaEst,
      getVelas: () => velasVisibles().map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })),
      premium: { label: 'Premium', render: renderPremium, onPick: abrirFichaPremium } });
  } catch (_) { S._capa = null; }
  S._raf = requestAnimationFrame(rafLoop);
  S._clk = setInterval(reloj, 1000); reloj();
  cargar();
  if (!S._wlT) S._wlT = setInterval(refrescarWL, 10000); refrescarWL();
}
function cerrar() {
  cerrarStream(); salirReplay(true);
  try { clearInterval(S._timer); } catch (_) {} S._timer = null;
  try { clearInterval(S._clk); } catch (_) {} S._clk = null;
  try { clearInterval(S._wlT); } catch (_) {} S._wlT = null;
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { if (S._capa) { try { S._capaEst = S._capa.estado && S._capa.estado(); } catch (_) {} S._capa.destruir && S._capa.destruir(); } } catch (_) {} S._capa = null;
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S.barra && S.barra.desmontar && S.barra.desmontar(); } catch (_) {} S.barra = null;
  try { S.chart && S.chart.remove(); } catch (_) {} S.chart = null; S.serie = null; S._alLineas = [];
  window.removeEventListener('resize', onResize);
  cerrarMenu();
  const ov = $('ch-overlay'); if (ov) ov.remove();
}
function onResize() { try { S.chart && S.chart.timeScale().applyOptions({}); } catch (_) {} }

/* ─────────── gráfica ─────────── */
async function montarChart() {
  const LC = await lib(); S.LC = LC;
  const chart = LC.createChart($('ch-cv'), {
    autoSize: true, localization: { locale: 'en' },
    layout: { background: { type: 'solid', color: 'rgba(0,0,0,0)' }, textColor: '#8b95a1', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, attributionLogo: false },
    grid: { vertLines: { visible: false }, horzLines: { color: 'rgba(35,43,53,.4)' } },   // verticales: las pinta .ch-grid (uniformes, cada 90 px); horizontales: las del precio
    rightPriceScale: { borderColor: '#222b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#222b35', timeVisible: true, secondsVisible: false, rightOffset: 6, barSpacing: 7, minBarSpacing: 0.3 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart; aplicarEjeLC(chart);
  S.serie = chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e', priceLineVisible: true, lastValueVisible: true });
  aplicarTz();
  try { S._aj = montarAjustes({ host: $('ch-cv'), getChart: () => S.chart, getSeries: () => (['velas', 'ha', 'renko', 'barras'].includes(S.tipo) ? [S.serie] : []), caps: { cursor: false, grid: false }, onCambio: aplicarGrid }); } catch (_) {}
  aplicarGrid();
  try { const t = localStorage.getItem(TIPO_KEY); if (t && TIPOS.includes(t) && t !== 'velas') cambiarTipo(t); } catch (_) {}
  // Historial profundo: al acercarse al borde izquierdo se piden 1000 velas más (hasta donde Binance tenga).
  chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { if (r && r.from < 60 && !S.cargandoMas && !S.finHistorial && !S.replay) cargarMas(); });
  const wrap = $('ch-cvwrap'), cvEl = $('ch-cv');
  wrap.addEventListener('mousemove', (e) => {
    try {
      const tl = S.barra && S.barra._tools;
      if (tl) {
        const rr0 = wrap.getBoundingClientRect(), lx0 = e.clientX - rr0.left;
        if (lx0 < 26) { clearTimeout(S._barHide); S._barHide = null; tl.classList.add('abierta'); }
        else if (lx0 > 112 && !S._barHide) { S._barHide = setTimeout(() => { S._barHide = null; if (NIV.herr === 'cursor' && !(tl.dataset && tl.dataset.pop)) tl.classList.remove('abierta'); }, 450); }
      }
    } catch (_) {}
    if ((NIV.herr && NIV.herr !== 'cursor') || (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-pop,.nv-topbar,.nv-tools-tab'))) { S._cursor = null; dibujarCruz(); return; }
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    S._cursor = { x, y };
    if (S.modoAlerta || S._repPick) { cvEl.style.cursor = 'crosshair'; dibujarCruz(); return; }
    if (S._capa && S._capa.lineaEn && S._capa.lineaEn(x, y)) { cvEl.style.cursor = 'pointer'; dibujarCruz(); return; }
    let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
    let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
    const cur = cursorDeEje(x, y, { x1, y1: wrap.clientHeight - tsH, yTime: wrap.clientHeight - tsH });
    cvEl.style.cursor = (cur === 'crosshair') ? '' : cur;
    dibujarCruz();
  });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; dibujarCruz(); });
  wrap.addEventListener('contextmenu', (e) => {   // clic derecho: copiar precio, alerta en ese precio, ajustes, reiniciar vista
    if (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-pop,.nv-topbar,.nv-tools-tab,.ch-rep,.ch-side')) return;
    e.preventDefault(); const r = wrap.getBoundingClientRect(); menuContexto(e.clientX, e.clientY, precioEn(e.clientY - r.top));
  });
  wrap.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-pop,.nv-topbar,.nv-tools-tab,.ajg-btn,.ajg-pop')) return;
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (S.modoAlerta) { const p = precioEn(y); if (p > 0) crearAlerta(p); S.modoAlerta = false; $('ch-alert').classList.remove('on'); pista(''); return; }
    if (S._repPick) { const i = indiceEn(x); if (i != null) iniciarReplayEn(i); return; }
    if (S._capa && S._capa.lineaEn) { const id = S._capa.lineaEn(x, y); if (id) { S._capa.abrirLinea(id); return; } }
  });
}
function precioEn(y) { try { const p = S.serie.coordinateToPrice(y); return (p == null) ? null : p; } catch (_) { return null; } }
function indiceEn(x) { try { const lg = S.chart.timeScale().coordinateToLogical(x); if (lg == null) return null; return Math.max(1, Math.min(S.velas.length - 1, Math.round(lg))); } catch (_) { return null; } }
function dibujarCruz() {
  const cross = $('ch-cross'), wrap = $('ch-cvwrap'); if (!cross || !wrap || !S.chart || !S.serie) return;
  let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
  let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const W = wrap.clientWidth, H = wrap.clientHeight, ts = S.chart.timeScale(), v = velasVisibles();
  pintarCruceta(cross, wrap, {
    x1, y1: H - tsH, mDer: Math.max(44, W - x1), yTime: H - tsH,
    priceAt: (cy) => precioEn(cy),
    timeAt: (cx) => { try { const lg = ts.coordinateToLogical(cx); if (lg == null) return null; const i = Math.max(0, Math.min(v.length - 1, Math.round(lg))); return v[i] ? v[i].time : null; } catch (_) { return null; } },
    fmt: fmtPrecio,
    fmtFecha: (t) => SEG_TF[S.tf] >= 86400 ? fmtTz(t, { day: '2-digit', month: 'short', year: '2-digit' }) : fmtTz(t, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: AGG[S.tf] ? '2-digit' : undefined })
  }, S._cursor);
}
const precisionDe = decPrecio, fmtPrecio = fmtPrecioU;   // regla única de decimales (assets/js/precio.js)
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; try { S.serie.applyOptions({ priceFormat: formatoLC(v[v.length - 1].close) }); } catch (_) {} }

/* Geometría para la barra de dibujo compartida (misma receta que Sweep/Catalyst). */
function geoBar() {
  const chart = S.chart, serie = S.serie, body = $('ch-cvwrap'), v = velasVisibles();
  if (!chart || !serie || !body || !v.length) return null;
  let ts; try { ts = chart.timeScale(); } catch (_) { return null; }
  const W = body.clientWidth, H = body.clientHeight;
  let x1; try { x1 = ts.width(); } catch (_) { x1 = W; } if (!(x1 > 0)) x1 = W;
  let y1 = H; try { const pn = chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) { y1 = H; } if (!(y1 > 0)) y1 = H;
  let vr; try { vr = ts.getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return null;
  const nV = v.length, iA = Math.max(0, Math.min(nV - 1, Math.ceil(vr.from))), iB = Math.max(0, Math.min(nV - 1, iA + 1));
  let paso, b; const xA = ts.logicalToCoordinate(iA), xB = ts.logicalToCoordinate(iB);
  if (xA == null || xB == null || iB === iA) { paso = (ts.options().barSpacing) || 7; b = (xA != null) ? xA - paso * iA : 0; } else { paso = (xB - xA) / (iB - iA); b = xA - paso * iA; }
  if (!(paso > 0)) paso = 7;
  const pri = 0.5 - b / paso, ancho = x1 / paso, fin = pri + ancho;
  const pMax = serie.coordinateToPrice(0), pMin = serie.coordinateToPrice(y1);
  if (pMax == null || pMin == null) return null;
  const Y = (pp) => { const c = serie.priceToCoordinate(pp); return (c == null) ? (y1 * (pMax - pp) / ((pMax - pMin) || 1)) : c; };
  return { W, H, x1, y1, pMin, pMax, Y, ancho, paso, fin };
}
function rafLoop() {
  S._raf = requestAnimationFrame(rafLoop);
  dibujarCruz();
  if (S.barra) { const gb = geoBar(); if (gb) { try { S.barra.redibujar(gb, velasVisibles().map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })), S.activo.s); } catch (_) {} } }
}

/* ─────────── datos: carga inicial, historial profundo, stream ─────────── */
async function klinesRaw(sym, tf, limit, endTime) {
  const u = `${BINANCE}/klines?symbol=${encodeURIComponent(sym)}&interval=${tf}&limit=${Math.min(1000, limit)}` + (endTime ? `&endTime=${endTime}` : '');
  const r = await fetch(u); if (!r.ok) throw new Error('klines ' + r.status);
  const j = await r.json();
  return j.map((k) => ({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
}
/* TF nativa: una llamada. TF de segundos (10s/20s/30s): varias páginas de 1s hacia atrás, agregadas (misma receta que Multichart). */
async function klines(sym, tf, limit, endTime) {
  const a = AGG[tf]; if (!a) return klinesRaw(sym, tf, limit, endTime);
  let base = [], end = endTime || null;
  for (let i = 0; i < a.paginas; i++) { const pg = await klinesRaw(sym, a.base, 1000, end); if (!pg.length) break; base = pg.concat(base); end = pg[0].time * 1000 - 1; if (pg.length < 1000) break; }
  return agregar(base, a.sec);
}
function agregar(base, sec) {
  const out = []; let cur = null;
  for (const v of base) { const bt = Math.floor(v.time / sec) * sec;
    if (!cur || cur.time !== bt) { if (cur) out.push(cur); cur = { time: bt, open: v.open, high: v.high, low: v.low, close: v.close, volume: v.volume }; }
    else { if (v.high > cur.high) cur.high = v.high; if (v.low < cur.low) cur.low = v.low; cur.close = v.close; cur.volume += v.volume; } }
  if (cur) out.push(cur); return out;
}
function saneaVelas(v) { const m = new Map(); for (const c of v || []) { if (!c || c.time == null || !(c.close > 0)) continue; m.set(c.time, c); } return Array.from(m.values()).sort((a, b) => a.time - b.time); }
async function cargar(soft) {
  const sp = $('ch-spin'); if (sp && !soft) sp.style.display = 'grid';
  const gen = (S.gen = (S.gen || 0) + 1);
  try {
    const v = await klines(S.activo.s, S.tf, 1000);
    if (gen !== S.gen) return;
    if (!v.length) { if (sp) sp.textContent = AGG[S.tf] ? `Binance has no second-level data for ${S.activo.id}. Try 1m or higher.` : `No market data for ${S.activo.id}/USDT on Binance.`; return; }
    const limpias = saneaVelas(v);
    if (soft && S.replay) {   // reproduciendo: solo se guarda lo nuevo en memoria, la pantalla no se toca
      const lastT = S.velas[S.velas.length - 1].time; for (const c of limpias) { if (c.time > lastT) S.velas.push(c); else if (c.time === lastT) S.velas[S.velas.length - 1] = c; }
      return;
    }
    if (soft && S.velas.length && S.serie) {
      const lastT = S.velas[S.velas.length - 1].time;
      const wsVivo = S._ws && S._wsTickAt && (Date.now() - S._wsTickAt < 15000);
      for (const c of limpias) { if (c.time < lastT || wsVivo) continue; if (c.time > lastT) S.velas.push(c); else S.velas[S.velas.length - 1] = c; pintarVivo(c); }
      pintarPrecio(); try { S._capa && S._capa.recalc(); } catch (_) {}
      return;
    }
    S.velas = limpias; S.finHistorial = AGG[S.tf] ? false : limpias.length < 1000;
    aplicarPrecision(limpias);
    pintarSerie();
    if (!S._vistaSet) { vistaDefecto(); try { S.chart.priceScale('right').applyOptions({ autoScale: true }); S.chart.timeScale().scrollToRealTime(); } catch (_) {} S._vistaSet = true; }
    pintarPrecio(); pintarAlertas();
    try { S._capa && S._capa.recalc(); } catch (_) {}
    sincronizarStream();
    if (sp) sp.style.display = 'none';
    if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
    if (S._rangoPend) { const r = S._rangoPend; S._rangoPend = null; encuadrarRango(r); }
  } catch (_) {
    if (sp) { sp.textContent = 'Market data unavailable right now'; sp.style.display = 'grid'; }
    if (!soft) { clearTimeout(S._retry); S._retry = setTimeout(() => { if (!S.velas.length) cargar(); }, 3000); }
  }
}
/* Pide 1000 velas MÁS ANTIGUAS y las antepone sin mover la vista (TradingView hace lo mismo al arrastrar). */
async function cargarMas() {
  if (!S.velas.length || S.velas.length >= MAX_VELAS) { S.finHistorial = S.velas.length >= MAX_VELAS; return; }
  S.cargandoMas = true; const gen = S.gen, first = S.velas[0];
  try {
    const old = saneaVelas(await klines(S.activo.s, S.tf, 1000, first.time * 1000 - 1)).filter((c) => c.time < first.time);
    if (gen !== S.gen || !S.serie) return;
    if (!old.length) { S.finHistorial = true; return; }
    const vr = S.chart.timeScale().getVisibleLogicalRange();
    S.velas = old.concat(S.velas);
    if (S.replay) S.replay.idx += old.length;
    pintarSerie();
    if (vr) { try { S.chart.timeScale().setVisibleLogicalRange({ from: vr.from + old.length, to: vr.to + old.length }); } catch (_) {} }
    if (old.length < (AGG[S.tf] ? 50 : 1000)) S.finHistorial = true;
    try { S._capa && S._capa.recalc(); } catch (_) {}
    if (S._rangoPend) { const r = S._rangoPend; S._rangoPend = null; encuadrarRango(r); }
  } catch (_) {} finally { S.cargandoMas = false; }
}
function vistaDefecto() { try { const n = S.velas.length; if (n > 3 && S.chart) S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 160), to: n + 5 }); } catch (_) {} }
function cerrarStream() { try { if (S._ws) S._ws.cerrar(); } catch (_) {} S._ws = null; S._wsKey = ''; S._wsTickAt = 0; }
function sincronizarStream() {
  const key = S.activo.s + '|' + S.tf;
  if (S._wsKey === key && S._ws) return;
  cerrarStream(); S._wsKey = key;
  const a = AGG[S.tf]; let buck = null;
  try {
    S._ws = streamVelas(S.activo.s, a ? a.base : S.tf, (k) => {
      if (!S.serie || S._wsKey !== key) return;
      S._wsTickAt = Date.now();
      let c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v };
      if (!(c.close > 0)) return;
      if (a) {   // segundos: se agrega la vela de 1s al cubo de 10/20/30 s
        const bt = Math.floor(c.time / a.sec) * a.sec;
        if (!buck || buck.time !== bt) buck = { time: bt, open: c.open, high: c.high, low: c.low, close: c.close, volume: 0 };
        else { if (c.high > buck.high) buck.high = c.high; if (c.low < buck.low) buck.low = c.low; buck.close = c.close; }
        if (k.x === true) buck.volume += c.volume;
        c = { ...buck };
      }
      const v = S.velas, last = v[v.length - 1];
      if (last && c.time === last.time) v[v.length - 1] = c; else if (!last || c.time > last.time) { v.push(c); if (v.length > MAX_VELAS) v.shift(); }
      if (S.replay) return;   // en reproducción la vela viva no se pinta (se guarda para cuando salga)
      pintarVivo(c);
      pintarPrecio(); chequearAlertas(c.close);
      if (S._capa && (!S._capaT || Date.now() - S._capaT > 900)) { S._capaT = Date.now(); try { S._capa.recalc(); } catch (_) {} }
    });
  } catch (_) { S._ws = null; S._wsKey = ''; }
}
function pintarPrecio() {
  const v = velasVisibles(); if (!v || !v.length) return;   // en reproducción muestra el precio del punto reproducido
  const last = v[v.length - 1], px = $('ch-px'), chg = $('ch-chg');
  if (px) px.textContent = fmtPrecio(last.close);
  const back = Math.max(1, Math.round(86400 / (SEG_TF[S.tf] || 3600)));
  const ref = v[Math.max(0, v.length - 1 - back)];
  const d = (ref && ref.open) ? (last.close / ref.open - 1) * 100 : 0;
  if (chg) { chg.textContent = (d >= 0 ? '+' : '') + d.toFixed(2) + '%'; chg.style.color = d >= 0 ? '#2ee86a' : '#ff5b6e'; }
}
function cuentaVela() {   // tiempo que falta para que cierre la vela actual en la temporalidad en pantalla (como en Sweep)
  const el = $('ch-cd-v'), ring = $('ch-cd-ring'), box = $('ch-cd'); if (!el) return;
  const seg = SEG_TF[S.tf] || 3600, now = Date.now() / 1000;
  let rest; if (S.tf === '1M') { const d = new Date(); const fin = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000; rest = fin - now; } else if (S.tf === '1w') { const d = new Date(); const dow = (d.getUTCDay() + 6) % 7; const fin = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow + 7) / 1000; rest = fin - now; } else rest = seg - (now % seg);
  const r = Math.max(0, Math.floor(rest));
  el.textContent = r >= 86400 ? Math.floor(r / 86400) + 'd ' + String(Math.floor(r % 86400 / 3600)).padStart(2, '0') + 'h' : r >= 3600 ? Math.floor(r / 3600) + ':' + String(Math.floor(r % 3600 / 60)).padStart(2, '0') + ':' + String(r % 60).padStart(2, '0') : String(Math.floor(r / 60)).padStart(2, '0') + ':' + String(r % 60).padStart(2, '0');
  const total = S.tf === '1M' ? 30 * 86400 : seg; if (ring) ring.style.setProperty('--p', Math.max(0, Math.min(1, 1 - rest / total)).toFixed(3));
  if (box) box.classList.toggle('soon', rest <= Math.min(10, seg * 0.1));
}
function reloj() { cuentaVela(); const el = $('ch-clock'); if (!el) return; const d = new Date(); try { el.textContent = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', timeZone: S.tz }) + ' ' + etqTz(S.tz, d); } catch (_) { el.textContent = d.toLocaleTimeString('en-GB'); } }
/* Etiqueta "UTC-6" de una zona en una fecha (respeta el horario de verano). */
function etqTz(tz, d) { try { const p = new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(d || new Date()).find((x) => x.type === 'timeZoneName'); let v = (p && p.value) || 'GMT'; v = v.replace('GMT', 'UTC'); if (v === 'UTC') return 'UTC+0'; return v.replace(/:00$/, '').replace(/([+-])0/, '$1'); } catch (_) { return tz; } }
function fmtTz(ts, opts) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: S.tz, ...opts }).format(new Date(ts * 1000)); } catch (_) { return new Date(ts * 1000).toLocaleString('en-GB', opts); } }
/* Aplica la zona horaria al eje de tiempo (marcas) y a la etiqueta de la cruceta. */
function aplicarTz() {
  if (!S.chart) return;
  try {
    S.chart.applyOptions({ localization: { locale: 'en', timeFormatter: (t) => fmtTz(t, SEG_TF[S.tf] >= 86400 ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', second: AGG[S.tf] ? '2-digit' : undefined }) },
      timeScale: { tickMarkFormatter: (t, tipo) => { const T = { 0: { year: 'numeric' }, 1: { month: 'short' }, 2: { day: '2-digit' }, 3: { hour: '2-digit', minute: '2-digit' }, 4: { hour: '2-digit', minute: '2-digit', second: '2-digit' } }[tipo] || { hour: '2-digit', minute: '2-digit' }; return fmtTz(typeof t === 'number' ? t : Math.floor(Date.UTC(t.year, t.month - 1, t.day) / 1000), T); } } });
  } catch (_) {}
}
let _tzMenu = null;
function cerrarTz() { if (_tzMenu) { _tzMenu.remove(); _tzMenu = null; } document.removeEventListener('click', cerrarTz); }
function menuTz(ancla) {
  cerrarTz(); const m = document.createElement('div'); m.className = 'ch-tzmenu'; _tzMenu = m;
  const now = new Date();
  m.innerHTML = ZONAS.map((z) => `<button class="${z === S.tz ? 'on' : ''}" data-tz="${z}"><span>${z === 'UTC' ? 'UTC' : z.split('/').pop().replace(/_/g, ' ')}</span><i>${etqTz(z, now)}</i></button>`).join('');
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(window.innerWidth - 268, r.right - 260)) + 'px'; m.style.top = Math.max(8, r.top - 8 - m.offsetHeight) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tz]').forEach((b) => b.onclick = () => { S.tz = b.dataset.tz; try { localStorage.setItem(TZ_KEY, S.tz); } catch (_) {} cerrarTz(); aplicarTz(); reloj(); dibujarCruz(); });
  setTimeout(() => document.addEventListener('click', cerrarTz, { once: true }), 10);
}

/* ─────────── selección de moneda y temporalidad ─────────── */
function parDe(id) { const p = PARES.find((x) => x.id === id && (x.grupo || 'cripto') === 'cripto'); if (p) return { id: p.id, s: p.s, n: p.n, grupo: 'cripto', ico: p.ico || '', cg: p.cg || '' }; const m = (_mercado || []).find((x) => x.id === id); return m ? { ...m } : (/^[A-Z0-9]{2,12}$/.test(id) ? { id, s: id + 'USDT', n: id, grupo: 'cripto', ico: '', cg: '' } : null); }
function pintarCoin() {
  const a = S.activo, lg = $('ch-coin-lg'); if (lg) { lg.dataset.cg = a.cg || ''; lg.dataset.ico = a.ico || ''; try { pintarLogoPar(lg); } catch (_) {} }
  const ci = $('ch-coin-id'); if (ci) ci.textContent = a.id; const cn = $('ch-coin-n'); if (cn) cn.textContent = a.n || '';
  renderSide();
}
function elegir(par) {
  if (!par || !par.s) return;
  confirmarSiReplay('change the symbol', () => { S.activo = { id: par.id, s: par.s, n: par.n, grupo: 'cripto', ico: par.ico || '', cg: par.cg || '' }; cambioDeSerie(); });
}
/* Con la reproducción activa, cambiar de temporalidad o de moneda la cortaría: se pregunta antes (como pidió el usuario). */
function confirmarSiReplay(que, cb) {
  if (!S.replay && !S._repPick) { cb(); return; }
  const m = document.createElement('div'); m.className = 'ch-conf';
  m.innerHTML = `<div class="bx"><b>Bar replay is running.</b><br>To ${que} the replay has to stop. Exit replay and continue?<div class="row"><button data-a="no">Keep replaying</button><button class="go" data-a="ok">Exit replay</button></div></div>`;
  document.body.appendChild(m);
  m.querySelector('[data-a="no"]').onclick = () => m.remove();
  m.querySelector('[data-a="ok"]').onclick = () => { m.remove(); salirReplay(true); cb(); };
  m.onclick = (e) => { if (e.target === m) m.remove(); };
}
function cambioDeSerie() {
  salirReplay(true); cerrarStream();
  S.velas = []; S._vistaSet = false; S.finHistorial = false; S.cargandoMas = false;
  pintarCoin(); pintarTfs();
  const sp = $('ch-spin'); if (sp) { sp.textContent = 'Loading market data…'; sp.style.display = 'grid'; }
  cargar();
}
function pintarTfs() { const el = $('ch-tfsel-n'); if (el) el.textContent = (TFS.find((t) => t.id === S.tf) || TFS[5]).n; document.querySelectorAll('.ch-rng').forEach((b) => b.classList.toggle('on', b.dataset.rng === S._rango)); }
let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTfs(ancla) {
  if (_menu) { cerrarMenu(); return; }   // toggle: segundo clic cierra
  cerrarMenu();
  const m = document.createElement('div'); m.className = 'ch-tfmenu-wrap'; _menu = m;
  m.innerHTML = `<div class="ch-tfmenu">` + TFS.map((t) => `<button class="ch-tfi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('') + `</div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 230;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { cerrarMenu(); confirmarSiReplay('change the timeframe', () => { S.tf = b.dataset.tf; S._rango = null; aplicarTz(); cambioDeSerie(); }); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}
/* Rangos rápidos: fija la TF del rango y encuadra desde "ahora - seg". YTD = desde el 1 de enero; All = todo el historial
   (sigue pidiendo velas hacia atrás hasta que Binance no tenga más). */
function aplicarRango(id) {
  const r = RANGOS.find((x) => x.id === id); if (!r) return;
  if ((S.replay || S._repPick) && S.tf !== r.tf) { confirmarSiReplay('change the range', () => aplicarRango(id)); return; }
  S._rango = id;
  if (S.tf !== r.tf) { S.tf = r.tf; S._rangoPend = r; aplicarTz(); cambioDeSerie(); return; }
  encuadrarRango(r);
}
function encuadrarRango(r) {
  pintarTfs();
  if (!S.velas.length || !S.chart) return;
  const now = Math.floor(Date.now() / 1000);
  let desde = r.seg > 0 ? now - r.seg : (r.seg === 0 ? Math.floor(Date.UTC(new Date().getUTCFullYear(), 0, 1) / 1000) : 0);
  if (S.velas[0].time > desde && !S.finHistorial && S.velas.length < MAX_VELAS) { S._rangoPend = r; cargarMas(); return; }   // falta historial: se pide y se vuelve aquí
  let i0 = S.velas.findIndex((c) => c.time >= desde); if (i0 < 0) i0 = 0;
  try { S.chart.timeScale().setVisibleLogicalRange({ from: i0 - 1, to: S.velas.length + 4 }); S.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (_) {}
}

/* ─────────── REPRODUCCIÓN (bar replay) ─────────── */
function velasVisibles() { return S.replay ? S.velas.slice(0, S.replay.idx) : S.velas; }
function toggleReplay() { if (S.replay || S._repPick) { salirReplay(); return; } S._repPick = true; $('ch-replay').classList.add('on'); pista('Click on the chart where the replay should start'); lineaPick(true); }
function lineaPick(on) { if (on) { if (!S._repLinea) S._repLinea = crearLineaPick($('ch-cvwrap')); } else if (S._repLinea) { S._repLinea.quitar(); S._repLinea = null; } }
/* Trading DEMO dentro del replay (opcional, solo dibujo; nunca toca el contrato ni el clic derecho). */
function demoRep() { if (!S._demoRep) S._demoRep = crearDemoReplay({ host: () => $('ch-cvwrap'), es: () => false, activo: () => !!S.replay, precio: () => { const R = S.replay; if (!R) return 0; const c = S.velas[R.idx - 1]; return R.sub && R.path ? R.path[R.sub - 1] : (c ? c.close : 0); }, vela: () => S.replay ? S.velas[S.replay.idx - 1] : null, barMs: () => (S.velas.length > 1 ? (S.velas[1].time - S.velas[0].time) : 3600) * 1000, par: () => S.activo && S.activo.s,
    finReplay: () => !!(S.replay && S.replay.idx >= S.velas.length), pedirInicio: () => { S.replay.playing = false; programarReplay(); S._repPick = true; pista('Click on the chart where the replay should start'); lineaPick(true); } }); return S._demoRep; }
function iniciarReplayEn(i) {
  S._repPick = false; pista(''); lineaPick(false); demoRep().iniciar(!S.replay);
  S.replay = { idx: i, playing: false, vel: 1, sub: 0 };
  pintarReplay(); pintarBarraReplay(); try { S.chart.timeScale().scrollToPosition(4, false); } catch (_) {}
}
function pintarReplay() { if (!S.serie) return; pintarSerie(); try { S._capa && S._capa.recalc(); } catch (_) {} }
function pasoReplay() {   // salto de UNA vela completa (botón paso)
  if (!S.replay) return;
  if (S.replay.idx >= S.velas.length) { S.replay.playing = false; pintarBarraReplay(); demoRep().fin(); return; }
  S.replay.idx++; S.replay.sub = 0; const c = S.velas[S.replay.idx - 1];
  pintarVivo(c); try { S._capa && S._capa.recalc(); } catch (_) {}
  const el = $('ch-rep-lbl'); if (el) el.textContent = textoReplay();
  pintarPrecio();
  if (demoRep().activa) { demoRep().chequear(c.high, c.low); demoRep().render(); }
}
/* Reproducción ANIMADA: cada vela se forma en SUBS pasos: abre, visita primero el extremo más cercano a la apertura,
   luego el otro y termina en el cierre, con un poco de ruido. Así se ve el "sube y baja" real en vez de nacer hecha. */
const SUBS = 16;
function pathVela(c) {
  const up = c.close >= c.open, first = up ? c.low : c.high, second = up ? c.high : c.low;
  const keys = [[0, c.open], [0.3, first], [0.72, second], [1, c.close]], out = [];
  for (let i = 1; i <= SUBS; i++) {
    const t = i / SUBS; let k = 0; while (k < keys.length - 2 && t > keys[k + 1][0]) k++;
    const [t0, p0] = keys[k], [t1, p1] = keys[k + 1], u = (t - t0) / ((t1 - t0) || 1);
    let p = p0 + (p1 - p0) * (u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
    if (i < SUBS) p += (Math.sin(i * 12.9898 + c.time) * 0.5) * (c.high - c.low) * 0.12;
    out.push(Math.max(c.low, Math.min(c.high, p)));
  }
  return out;
}
function tickReplay() {
  if (!S.replay || !S.replay.playing) return;
  const R = S.replay;
  if (R.idx >= S.velas.length) { R.playing = false; pintarBarraReplay(); demoRep().fin(); return; }
  if (!R.sub) { R.idx++; R.sub = 0; R.path = pathVela(S.velas[R.idx - 1]); R.hi = -Infinity; R.lo = Infinity; }
  const c = S.velas[R.idx - 1]; R.sub++;
  const px = R.path[R.sub - 1]; R.hi = Math.max(R.hi, px, c.open); R.lo = Math.min(R.lo, px, c.open);
  pintarVivo({ time: c.time, open: c.open, high: R.hi, low: R.lo, close: px, volume: c.volume * R.sub / SUBS });
  if (R.sub >= SUBS) { R.sub = 0; pintarVivo(c); try { S._capa && S._capa.recalc(); } catch (_) {} const el = $('ch-rep-lbl'); if (el) el.textContent = textoReplay(); }
  const cd = $('ch-rep-cd'); if (cd) { const rest = (SUBS - R.sub) * msSub() / 1000; cd.querySelector('b').textContent = rest >= 60 ? Math.floor(rest / 60) + ':' + String(Math.round(rest % 60)).padStart(2, '0') : rest.toFixed(1) + 's'; cd.querySelector('i').style.setProperty('--p', (R.sub / SUBS).toFixed(3)); }
  pintarPrecio();
  if (demoRep().activa) { demoRep().chequear(R.hi, R.lo); demoRep().render(); }
}
function msSub() { return Math.max(25, (S.replay && S.replay.vel ? 4000 / S.replay.vel : 4000) / SUBS); }   // una vela entera tarda 4 s a 1x, 1,3 s a 3x, 0,4 s a 10x
function programarReplay() { clearInterval(S._repTimer); S._repTimer = null; if (S.replay && S.replay.playing) S._repTimer = setInterval(tickReplay, msSub()); }
function textoReplay() { const c = S.velas[Math.max(0, S.replay.idx - 1)]; const d = c ? new Date(c.time * 1000) : null; return d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : ''; }   // solo día y mes: deja sitio al trading demo
function pintarBarraReplay() {
  let b = $('ch-rep'); if (!S.replay) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement('div'); b.id = 'ch-rep'; b.className = 'ch-rep';
    b.innerHTML = `<button id="ch-rep-pick" title="Pick another start">${IC.pick}</button><button id="ch-rep-play"></button><button id="ch-rep-step" title="Next bar">${IC.step}</button>` +
      [1, 3, 10].map((v) => `<button data-vel="${v}">${v}x</button>`).join('') + `<span class="cd" id="ch-rep-cd" title="Time left for this candle"><i></i><b>—</b></span><span class="lbl" id="ch-rep-lbl"></span>` + demoRep().html() + `<button id="ch-rep-x" title="Exit replay">${IC.x}</button>`;
    $('ch-cvwrap').appendChild(b); demoRep().montar(b);
    b.querySelector('#ch-rep-play').onclick = () => { S.replay.playing = !S.replay.playing; programarReplay(); pintarBarraReplay(); };
    b.querySelector('#ch-rep-step').onclick = () => { S.replay.playing = false; programarReplay(); if (S.replay.sub) { S.replay.sub = 0; pintarVivo(S.velas[S.replay.idx - 1]); } else pasoReplay(); pintarBarraReplay(); };
    b.querySelector('#ch-rep-pick').onclick = () => { S.replay.playing = false; programarReplay(); S._repPick = true; pista('Click on the chart where the replay should start'); lineaPick(true); };
    b.querySelector('#ch-rep-x').onclick = () => salirReplay();
    b.querySelectorAll('[data-vel]').forEach((x) => x.onclick = () => { S.replay.vel = +x.dataset.vel; programarReplay(); pintarBarraReplay(); });
  }
  b.querySelector('#ch-rep-play').innerHTML = S.replay.playing ? IC.pause : IC.play;
  b.querySelectorAll('[data-vel]').forEach((x) => x.classList.toggle('on', +x.dataset.vel === S.replay.vel));
  $('ch-rep-lbl').textContent = textoReplay(); demoRep().render();
}
function salirReplay(silencio) {
  clearInterval(S._repTimer); S._repTimer = null; S._repPick = false; pista(''); lineaPick(false);
  if (S.replay) demoRep().salir(silencio);   // antes de anular S.replay: el precio de cierre sale de la vela actual
  const b = $('ch-rep'); if (b) b.remove();
  const rb = $('ch-replay'); if (rb) rb.classList.remove('on');
  if (!S.replay) return; S.replay = null;
  if (!silencio && S.serie) { pintarSerie(); try { S.chart.timeScale().scrollToRealTime(); } catch (_) {} try { S._capa && S._capa.recalc(); } catch (_) {} }
}
function pista(t) { let h = $('ch-hint'); if (!t) { if (h) h.remove(); return; } if (!h) { h = document.createElement('div'); h.id = 'ch-hint'; h.className = 'ch-hint'; $('ch-cvwrap').appendChild(h); } h.textContent = t; }

/* ─────────── lista de seguimiento ─────────── */
function cargarWL() { try { const l = JSON.parse(localStorage.getItem(WL_KEY) || 'null'); if (Array.isArray(l) && l.length) return l; } catch (_) {} return WL_DEF.slice(); }
function guardarWL() { try { localStorage.setItem(WL_KEY, JSON.stringify(S.wl)); } catch (_) {} }
function renderSide() {
  const el = $('ch-sidebody'); if (!el) return;
  if (S.sideTab === 'al') {
    const mios = S.alertas.filter((a) => a.s === S.activo.s), otros = S.alertas.length - mios.length;
    el.innerHTML = (S.alertas.length ? S.alertas.map((a) => `<div class="ch-alr"><b>${fmtPrecio(a.price)}</b><span>${a.id_coin} · ${a.dir === 'up' ? 'crossing up' : 'crossing down'}</span><button class="rm" data-al="${a.key}" title="Remove">${IC.x}</button></div>`).join('') : '<div class="ch-empty">No alerts yet.<br>Tap the bell and click a price on the chart.</div>') + (otros ? '' : '');
    el.querySelectorAll('[data-al]').forEach((b) => b.onclick = () => { S.alertas = S.alertas.filter((a) => a.key !== b.dataset.al); guardarAlertas(); pintarAlertas(); renderSide(); });
    return;
  }
  const filas = S.wl.map((id) => { const p = parDe(id); if (!p) return ''; const t = (S._wlData || {})[p.s] || {};
    return `<div class="ch-wlr${p.id === S.activo.id ? ' on' : ''}" data-id="${p.id}"><div class="nm"><i data-cg="${p.cg || ''}" data-ico="${p.ico || ''}"></i><b>${p.id}</b></div><span class="px">${t.px ? fmtCorto(t.px) : '…'}</span><span class="chg ${t.chg > 0 ? 'up' : t.chg < 0 ? 'dn' : ''}">${t.chg != null ? (t.chg > 0 ? '+' : '') + t.chg.toFixed(2) + '%' : ''}</span><button class="rm" data-rm="${p.id}" title="Remove">${IC.x}</button></div>`; }).join('');
  el.innerHTML = `<div class="ch-wlh"><span>Symbol</span><span style="text-align:right">Last</span><span style="text-align:right">Chg%</span><span></span></div>${filas}<button class="ch-wladd" id="ch-wladd">+ Add symbol</button>`;
  el.querySelectorAll('.nm i').forEach((i) => { try { pintarLogoPar(i); } catch (_) {} });
  el.querySelectorAll('.ch-wlr').forEach((r) => r.onclick = (e) => { if (e.target.closest('.rm')) return; const p = parDe(r.dataset.id); if (p) elegir(p); });
  el.querySelectorAll('[data-rm]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); S.wl = S.wl.filter((x) => x !== b.dataset.rm); guardarWL(); renderSide(); });
  const add = $('ch-wladd'); if (add) add.onclick = (e) => { e.stopPropagation(); modalMercado({ modoAdd: true }); };
}
const fmtCorto = (p) => fmtPrecio(p);   // misma regla de decimales que el eje y la cabecera
async function refrescarWL() {
  const syms = S.wl.map((id) => parDe(id)).filter(Boolean).map((p) => p.s); if (!syms.length) return;
  try {
    const r = await fetch(`${BINANCE}/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(syms))}`); const j = await r.json();
    if (!Array.isArray(j)) return; const d = {}; j.forEach((t) => { d[t.symbol] = { px: +t.lastPrice, chg: +t.priceChangePercent }; }); S._wlData = d;
    if (S.sideTab === 'wl') renderSide();
  } catch (_) {}
}

/* ─────────── alertas de precio ─────────── */
function cargarAlertas() { try { const l = JSON.parse(localStorage.getItem(AL_KEY) || '[]'); return Array.isArray(l) ? l : []; } catch (_) { return []; } }
function guardarAlertas() { try { localStorage.setItem(AL_KEY, JSON.stringify(S.alertas)); } catch (_) {} }
function pedirPermisoNotif() { try { if ('Notification' in window && Notification.permission === 'default') { const p = Notification.requestPermission(); if (p && p.then) p.catch(() => {}); } } catch (_) {} }
function crearAlerta(price) {
  const last = S.velas.length ? S.velas[S.velas.length - 1].close : price;
  const a = { key: Date.now() + '', s: S.activo.s, id_coin: S.activo.id, price, dir: price >= last ? 'up' : 'down' };
  S.alertas.push(a); guardarAlertas(); pintarAlertas(); S.sideTab = 'al'; document.querySelectorAll('.ch-tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === 'al')); renderSide();
  pedirPermisoNotif();
  toast(`<b>Price alert set</b> · ${S.activo.id} ${a.dir === 'up' ? 'above' : 'below'} ${fmtPrecio(price)}`);
}
function pintarAlertas() {
  if (!S.serie) return;
  S._alLineas.forEach((l) => { try { S.serie.removePriceLine(l); } catch (_) {} }); S._alLineas = [];
  S.alertas.filter((a) => a.s === S.activo.s).forEach((a) => { try { S._alLineas.push(S.serie.createPriceLine({ price: a.price, color: '#E8B84B', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: 'alert' })); } catch (_) {} });
}
function chequearAlertas(px) {
  const prev = S._pxPrev; S._pxPrev = px; if (!(prev > 0)) return;
  const hit = S.alertas.filter((a) => a.s === S.activo.s && ((a.dir === 'up' && prev < a.price && px >= a.price) || (a.dir === 'down' && prev > a.price && px <= a.price)));
  if (!hit.length) return;
  S.alertas = S.alertas.filter((a) => !hit.includes(a)); guardarAlertas(); pintarAlertas(); renderSide();
  hit.forEach((a) => { toast(`<b>${a.id_coin} ${a.dir === 'up' ? 'crossed above' : 'crossed below'} ${fmtPrecio(a.price)}</b>`); try { if (Notification.permission === 'granted') new Notification('DecFreedom · ' + a.id_coin, { body: (a.dir === 'up' ? 'Crossed above ' : 'Crossed below ') + fmtPrecio(a.price) }); } catch (_) {} });
  sonar();
}
function sonar() { try { const ctx = S._audio || (S._audio = new (window.AudioContext || window.webkitAudioContext)()); [523.25, 659.25, 783.99].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, ctx.currentTime + i * 0.12); g.gain.linearRampToValueAtTime(0.18, ctx.currentTime + i * 0.12 + 0.03); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.5); o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + i * 0.12); o.stop(ctx.currentTime + i * 0.12 + 0.55); }); } catch (_) {} }
function toast(html) { const t = document.createElement('div'); t.className = 'ch-toast'; t.innerHTML = html; document.body.appendChild(t); setTimeout(() => t.remove(), 4200); }

/* ─────────── captura (gráfica + dibujos + indicadores + marca) ─────────── */
async function captura() {
  if (!S.chart) return;
  try {
    const base = S.chart.takeScreenshot(); const wrap = $('ch-cvwrap'), W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    const out = document.createElement('canvas'); out.width = Math.round(W * d); out.height = Math.round(H * d); const g = out.getContext('2d');
    g.fillStyle = '#05070a'; g.fillRect(0, 0, out.width, out.height);
    try { const R = colGrid(); if (R.gridVOn) { g.strokeStyle = R.gridV; g.lineWidth = d; for (let x = 0; x < W; x += 90) { g.beginPath(); g.moveTo(Math.round(x * d) + .5, 0); g.lineTo(Math.round(x * d) + .5, out.height); g.stroke(); } } } catch (_) {}
    g.drawImage(base, 0, 0, base.width, base.height, 0, 0, out.width, out.height);
    wrap.querySelectorAll('canvas.capa-indfx, canvas.nv-cvh').forEach((c) => { try { g.drawImage(c, 0, 0, c.width, c.height, 0, 0, out.width, out.height); } catch (_) {} });
    await new Promise((res) => { const im = new Image(); im.onload = () => { const h = 42 * d, w = h * (im.width / im.height); g.globalAlpha = .9; g.drawImage(im, 64 * d, out.height - 40 * d - h, w, h); g.globalAlpha = 1; res(); }; im.onerror = res; im.src = LOGO; });
    g.font = `700 ${13 * d}px IBM Plex Mono, monospace`; g.fillStyle = '#e8ecf1'; g.fillText(`${S.activo.id}/USDT · ${(TFS.find((t) => t.id === S.tf) || {}).n || S.tf} · decfreedom.com`, 14 * d, 22 * d);
    const a = document.createElement('a'); a.download = `DecFreedom-${S.activo.id}USDT-${S.tf}.png`; a.href = out.toDataURL('image/png'); a.click();
  } catch (_) { toast('Could not take the snapshot.'); }
}

/* ─────────── Premium: las secciones de pago, dentro de la MISMA ventana de indicadores ─────────── */
let _hub = null;
async function hub() { if (!_hub) _hub = await import(new URL('../analysis/analisis.js?v=588', import.meta.url).href); return _hub; }
function premiumLista() { try { return ((_hub && _hub.HERRAMIENTAS) || []).filter((h) => h.listo && !h.free && h.abre !== 'chart'); } catch (_) { return []; } }
function renderPremium() {
  const lista = premiumLista();
  if (!lista.length) { hub().then(() => { const m = document.getElementById('mc-modal'); const b = m && m.querySelector('.mc-prem'); if (b) b.click(); }); return '<div class="mc-prem-note">Loading…</div>'; }
  return `<div class="mc-prem-note">Each one opens its own live chart on this same coin. Paid access is checked there, with your wallet.</div>` +
    lista.map((h) => `<button class="mc-pcard" data-prem-abre="${h.abre}"><div class="img" style="background-image:url('${/^(https?:)?\//.test(h.img) ? h.img : new URL('../../' + h.img, import.meta.url).href}')"><i>Premium</i></div><b>${h.nombre}</b><span>${h.lema || ''}</span></button>`).join('');
}
/* Abre la FICHA del servicio en el lobby de Análisis (precio, "Open now"; el cobro se valida ahí). */
async function abrirFichaPremium(abre) {
  try { const A = await hub(); const h = (A.HERRAMIENTAS || []).find((x) => x.abre === abre); if (!h) return; cerrar(); try { const sel = document.getElementById('an-sel'); if (sel) sel.style.display = ''; } catch (_) {} A.abrirServicio && A.abrirServicio(h, null); } catch (_) { toast('Could not open the Premium list.'); }
}

/* ─────────── ajustes (⚙ en la barra superior) y menú contextual ─────────── */
/* Cuadrícula desde ⚙ → Lienzo: verticales uniformes (CSS, como el resto de secciones) + horizontales del precio (LC). */
function aplicarGrid() {
  try {
    const R = colGrid(); const g = $('ch-grid'); if (g) g.style.setProperty('--ch-gv', R.gridVOn ? R.gridV : 'transparent');
    if (S.chart) S.chart.applyOptions({ grid: { vertLines: { visible: false }, horzLines: { visible: !!R.gridHOn, color: R.gridH } } });
  } catch (_) {}
}
function abrirAjustes() { try { const b = S._aj && S._aj.entry && S._aj.entry.btn; if (b) b.click(); } catch (_) {} }
let _ctx = null;
function cerrarCtx() { if (_ctx) { _ctx.remove(); _ctx = null; } document.removeEventListener('click', cerrarCtx); }
function menuContexto(cx, cy, price) {
  cerrarCtx(); const m = document.createElement('div'); m.className = 'ch-ctx'; _ctx = m;
  const px = price > 0 ? fmtPrecio(price) : null;
  m.innerHTML = (px ? `<button data-a="copy">${IC.copy}Copy price<b>${px}</b></button><button data-a="alert">${IC.bell}Add price alert<b>${px}</b></button><div class="sep"></div>` : '') +
    `<button data-a="gear">${IC.gear}Chart settings…</button><button data-a="ind">${IC.ind}Indicators…</button><button data-a="reset">${IC.reset}Reset view</button>`;
  document.body.appendChild(m);
  m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, cx)) + 'px'; m.style.top = Math.max(8, Math.min(window.innerHeight - m.offsetHeight - 8, cy)) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation()); m.addEventListener('contextmenu', (e) => e.preventDefault());
  m.querySelectorAll('[data-a]').forEach((b) => b.onclick = () => {
    const a = b.dataset.a; cerrarCtx();
    if (a === 'copy') { try { navigator.clipboard.writeText(String(price)); toast(`<b>Copied</b> ${px}`); } catch (_) {} }
    else if (a === 'alert') crearAlerta(price);
    else if (a === 'gear') abrirAjustes();
    else if (a === 'ind') { const ib = $('ch-ind'); if (ib) ib.click(); }
    else if (a === 'reset') { try { S.chart.priceScale('right').applyOptions({ autoScale: true }); vistaDefecto(); S.chart.timeScale().scrollToRealTime(); } catch (_) {} }
  });
  setTimeout(() => document.addEventListener('click', cerrarCtx, { once: true }), 10);
}

/* ─────────── ventana de TIPO DE GRÁFICA (botón de las dos velas) ─────────── */
let _tiposMenu = null;
function cerrarTipos() { if (_tiposMenu) { _tiposMenu.remove(); _tiposMenu = null; } const b = $('ch-tipo'); if (b) b.classList.remove('on'); document.removeEventListener('click', cerrarTipos); }
function menuTipos(ancla) {
  cerrarTipos(); const m = document.createElement('div'); m.className = 'ch-tipos'; _tiposMenu = m; ancla.classList.add('on');
  m.innerHTML = TIPOS.map((t) => `<button class="${t === S.tipo ? 'on' : ''}" data-t="${t}">${miniTipo(t)}<span>${TIPO_NOM[t]}</span></button>`).join('');
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(window.innerWidth - m.offsetWidth - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { cambiarTipo(b.dataset.t); m.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); });
  setTimeout(() => document.addEventListener('click', cerrarTipos, { once: true }), 10);
}

/* ─────────── ventana GRANDE de búsqueda de símbolos (lupa y "+ Add symbol"), estilo TradingView ─────────── */
function modalMercado({ onPick, modoAdd } = {}) {
  const old = document.querySelector('.ch-modal'); if (old) old.remove();
  const m = document.createElement('div'); m.className = 'ch-modal';
  m.innerHTML = `<div class="ch-mk"><div class="ch-mk-h"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><input placeholder="Search by name or pair (Bitcoin, BTC, BTCUSDT)…" autocomplete="off" spellcheck="false"><button class="ch-mk-x">${IC.x}</button></div>
    <div class="ch-mk-chips"><button class="ch-chip on" data-f="all">All</button><button class="ch-chip" data-f="wl">Watchlist</button><button class="ch-chip" data-f="top">Top 100</button></div>
    <div class="ch-mk-l"><div class="ch-mk-empty">Loading symbols…</div></div></div>`;
  document.body.appendChild(m);
  const inp = m.querySelector('input'), lst = m.querySelector('.ch-mk-l'); let filtro = 'all', lista = [];
  const ce = () => m.remove(); m.querySelector('.ch-mk-x').onclick = ce; m.onclick = (e) => { if (e.target === m) ce(); };
  const tecla = (e) => { if (e.key === 'Escape') { ce(); document.removeEventListener('keydown', tecla); } }; document.addEventListener('keydown', tecla);
  const pintar = () => {
    const q = inp.value.trim().toLowerCase();
    let l = lista;
    if (filtro === 'wl') l = l.filter((p) => S.wl.includes(p.id)); else if (filtro === 'top') l = l.slice(0, 100);
    if (q) l = l.filter((p) => (p.id + ' ' + p.n + ' ' + p.s).toLowerCase().includes(q));
    l = l.slice(0, 200);
    lst.innerHTML = l.length ? l.map((p) => `<button class="ch-mr" data-id="${p.id}"><i class="lg" data-cg="${p.cg || ''}" data-ico="${p.ico || ''}">${p.cg || p.ico ? '' : p.id[0]}</i><div class="t"><b>${p.s}</b><span>${p.n} / TetherUS<em>SPOT CRYPTO</em></span></div><span class="ex">${BIN_LOGO}BINANCE</span><span class="add ${S.wl.includes(p.id) ? 'on' : ''}" data-add="${p.id}" title="${S.wl.includes(p.id) ? 'In your watchlist' : 'Add to watchlist'}">${S.wl.includes(p.id) ? '✓' : '+'}</span></button>`).join('') : '<div class="ch-mk-empty">No symbols match.</div>';
    lst.querySelectorAll('i.lg[data-cg]').forEach((i) => { if (i.dataset.cg || i.dataset.ico) { try { pintarLogoPar(i); } catch (_) {} } });
    lst.querySelectorAll('.ch-mr').forEach((b) => b.onclick = (e) => {
      const p = lista.find((x) => x.id === b.dataset.id); if (!p) return;
      if (e.target.closest('[data-add]') || modoAdd) { if (!S.wl.includes(p.id)) { S.wl.push(p.id); guardarWL(); renderSide(); refrescarWL(); } else if (modoAdd) { S.wl = S.wl.filter((x) => x !== p.id); guardarWL(); renderSide(); } pintar(); return; }
      ce(); onPick && onPick(p);
    });
  };
  m.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { filtro = b.dataset.f; m.querySelectorAll('[data-f]').forEach((x) => x.classList.toggle('on', x === b)); pintar(); });
  inp.oninput = pintar; setTimeout(() => inp.focus(), 30);
  listaMercado().then((l) => { lista = l; pintar(); });
}

/* ─────────── campana: alerta de precio escribiendo el precio (o clic en la gráfica) ─────────── */
let _popAl = null;
function cerrarPopAlerta() { if (_popAl) { _popAl.remove(); _popAl = null; } document.removeEventListener('click', cerrarPopAlerta); }
function popAlerta(ancla) {
  cerrarPopAlerta(); const m = document.createElement('div'); m.className = 'ch-pop'; _popAl = m;
  const last = S.velas.length ? S.velas[S.velas.length - 1].close : 0;
  m.innerHTML = `<h4>Price alert · ${S.activo.id}</h4><input type="number" step="any" value="${last ? +last.toPrecision(8) : ''}" placeholder="Price"><div class="row"><button data-a="pick">Pick on chart</button><button class="go" data-a="ok">Create alert</button></div><div class="hint">You'll get a sound, a toast and a browser notification when ${S.activo.id} crosses that price. Alerts live in the Alerts tab.</div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(window.innerWidth - 288, r.left - 100)) + 'px'; m.style.top = (r.bottom + 8) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  const inp = m.querySelector('input'); setTimeout(() => { inp.focus(); inp.select(); }, 20);
  const crear = () => { const p = parseFloat(inp.value); if (!(p > 0)) { inp.style.borderColor = '#ff5b6e'; return; } cerrarPopAlerta(); crearAlerta(p); };
  inp.onkeydown = (e) => { if (e.key === 'Enter') crear(); if (e.key === 'Escape') cerrarPopAlerta(); };
  m.querySelector('[data-a="ok"]').onclick = crear;
  m.querySelector('[data-a="pick"]').onclick = () => { cerrarPopAlerta(); S.modoAlerta = true; $('ch-alert').classList.add('on'); pista('Click a price on the chart to set a price alert'); };
  setTimeout(() => document.addEventListener('click', cerrarPopAlerta, { once: true }), 10);
}

/* ─────────── lista de TODO el mercado (análisis): catálogo + todos los pares USDT de Binance Spot ─────────── */
let _mercado = null;
async function listaMercado() {
  if (_mercado) return _mercado;
  const cat = PARES.filter((p) => (p.grupo || 'cripto') === 'cripto').map((p) => ({ id: p.id, s: p.s, n: p.n, grupo: 'cripto', ico: p.ico || '', cg: p.cg || '' }));
  const vistos = new Set(cat.map((p) => p.s));
  let extra = [];
  try {
    const K = 'df-chart-mercado-v1'; let j = null;
    try { const c = JSON.parse(localStorage.getItem(K) || 'null'); if (c && Date.now() - c.ts < 6 * 3600e3) j = c.l; } catch (_) {}
    if (!j) { const r = await fetch(`${BINANCE}/ticker/24hr`); const all = await r.json(); j = (Array.isArray(all) ? all : []).filter((t) => /USDT$/.test(t.symbol) && +t.quoteVolume > 0 && !/(UP|DOWN|BULL|BEAR)USDT$/.test(t.symbol)).sort((a, b) => +b.quoteVolume - +a.quoteVolume).map((t) => t.symbol); try { localStorage.setItem(K, JSON.stringify({ ts: Date.now(), l: j })); } catch (_) {} }
    extra = j.filter((sym) => !vistos.has(sym)).map((sym) => { const id = sym.replace(/USDT$/, ''); return { id, s: sym, n: id, grupo: 'cripto', ico: '', cg: '' }; });
  } catch (_) {}
  _mercado = cat.concat(extra); return _mercado;
}

/* ─────────── tipos de gráfica (⚙ → Velas → Tipo) ─────────── */
function heikin(v) { const out = []; let pO = null, pC = null; for (const c of v) { const ha = { time: c.time, close: (c.open + c.high + c.low + c.close) / 4, volume: c.volume }; ha.open = pO == null ? (c.open + c.close) / 2 : (pO + pC) / 2; ha.high = Math.max(c.high, ha.open, ha.close); ha.low = Math.min(c.low, ha.open, ha.close); pO = ha.open; pC = ha.close; out.push(ha); } return out; }
function renko(v) {   // ladrillos de tamaño ATR(14); cada ladrillo lleva el tiempo de la vela que lo cerró (+1 s si varios)
  if (v.length < 20) return v;
  let atr = 0; for (let i = v.length - 15; i < v.length; i++) atr += v[i].high - v[i].low; atr /= 14; const b = atr || (v[v.length - 1].close * 0.01);
  const out = []; let ref = v[0].close, lastT = 0;
  for (const c of v) { let up = Math.floor((c.close - ref) / b), dn = Math.floor((ref - c.close) / b); let t = Math.max(c.time, lastT + 1);
    while (up-- > 0) { out.push({ time: t, open: ref, high: ref + b, low: ref, close: ref + b }); ref += b; lastT = t; t++; }
    while (dn-- > 0) { out.push({ time: t, open: ref, high: ref, low: ref - b, close: ref - b }); ref -= b; lastT = t; t++; } }
  return out;
}
const UP = '#2ee86a', DN = '#ff5b6e';
function datosTipo(v) {
  switch (S.tipo) {
    case 'ha': return heikin(v);
    case 'renko': return renko(v);
    case 'huecas': return v.map((c) => { const col = c.close >= c.open ? UP : DN; return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, color: 'rgba(0,0,0,0)', borderColor: col, wickColor: col }; });   // TODAS huecas (verdes y rojas), solo borde y mecha
    case 'linea': case 'marcadores': case 'escalon': case 'area': case 'base': return v.map((c) => ({ time: c.time, value: c.close }));
    case 'columnas': return v.map((c) => ({ time: c.time, value: c.close, color: c.close >= c.open ? UP : DN }));
    default: return v;
  }
}
function crearSerie(LC) {
  const t = S.tipo, ch = S.chart;
  const lin = (extra) => ch.addSeries(LC.LineSeries, Object.assign({ color: '#E8B84B', lineWidth: 2, priceLineVisible: true, lastValueVisible: true }, extra || {}));
  if (t === 'huecas') return ch.addSeries(LC.CandlestickSeries, { upColor: 'rgba(0,0,0,0)', downColor: DN, borderVisible: true, borderUpColor: UP, borderDownColor: DN, wickUpColor: UP, wickDownColor: DN, priceLineVisible: true, lastValueVisible: true });
  if (t === 'barras') return ch.addSeries(LC.BarSeries, { upColor: UP, downColor: DN, thinBars: false });
  if (t === 'linea') return lin();
  if (t === 'marcadores') return lin({ pointMarkersVisible: true, pointMarkersRadius: 3 });
  if (t === 'escalon') return lin({ lineType: 1 });
  if (t === 'area') return ch.addSeries(LC.AreaSeries, { lineColor: '#E8B84B', topColor: 'rgba(232,184,75,.35)', bottomColor: 'rgba(232,184,75,.02)', lineWidth: 2 });
  if (t === 'base') { const v = velasVisibles(); const base = v.length ? v[Math.max(0, v.length - 160)].close : 0; return ch.addSeries(LC.BaselineSeries, { baseValue: { type: 'price', price: base }, topLineColor: UP, topFillColor1: 'rgba(46,232,106,.32)', topFillColor2: 'rgba(46,232,106,.03)', bottomLineColor: DN, bottomFillColor1: 'rgba(255,91,110,.03)', bottomFillColor2: 'rgba(255,91,110,.32)', lineWidth: 2 }); }
  if (t === 'hlc') {   // área entre máximo y mínimo + línea de cierre
    const hi = ch.addSeries(LC.AreaSeries, { lineColor: 'rgba(232,184,75,.55)', topColor: 'rgba(232,184,75,.22)', bottomColor: 'rgba(232,184,75,.22)', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
    const lo = ch.addSeries(LC.AreaSeries, { lineColor: 'rgba(232,184,75,.55)', topColor: '#05070a', bottomColor: '#05070a', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
    S._extra = [hi, lo]; return lin({ color: '#fff', lineWidth: 1.5 });
  }
  if (t === 'columnas') return ch.addSeries(LC.HistogramSeries, { priceFormat: { type: 'price' }, base: 0 });
  return ch.addSeries(LC.CandlestickSeries, { upColor: UP, downColor: DN, borderVisible: false, wickUpColor: UP, wickDownColor: DN, priceLineVisible: true, lastValueVisible: true });
}
/* Repinta TODA la serie según el tipo (carga inicial, historial, replay). */
function pintarSerie() {
  if (!S.serie) return; const v = velasVisibles();
  try { S.serie.setData(datosTipo(v)); } catch (_) {}
  if (S.tipo === 'hlc' && S._extra.length === 2) { try { S._extra[0].setData(v.map((c) => ({ time: c.time, value: c.high }))); S._extra[1].setData(v.map((c) => ({ time: c.time, value: c.low }))); } catch (_) {} }
}
/* Actualiza SOLO la última vela según el tipo (stream, refresco, paso de replay). Renko y Heikin Ashi dependen de las
   anteriores: se recalculan sobre la cola. */
function pintarVivo(c) {
  if (!S.serie) return;
  try {
    if (S.tipo === 'ha' || S.tipo === 'renko') { pintarSerie(); return; }
    if (S.tipo === 'huecas') { const col = c.close >= c.open ? UP : DN; S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, color: 'rgba(0,0,0,0)', borderColor: col, wickColor: col }); return; }
    if (S.tipo === 'hlc' && S._extra.length === 2) { S._extra[0].update({ time: c.time, value: c.high }); S._extra[1].update({ time: c.time, value: c.low }); }
    const d = datosTipo([c])[0]; S.serie.update(d);
  } catch (_) {}
}
function cambiarTipo(t) {
  if (!TIPOS.includes(t)) t = 'velas'; try { localStorage.setItem(TIPO_KEY, t); } catch (_) {}
  if (t === S.tipo || !S.chart || !S.LC) { S.tipo = t; return; }
  S.tipo = t;
  const habiaCapa = !!S._capa;   // al arrancar (preferencia guardada) la capa aún no existe: la monta abrirChart
  let est = null; try { est = S._capa && S._capa.estado && S._capa.estado(); if (S._capa) S._capa.destruir(); } catch (_) {} S._capa = null;
  try { S._extra.forEach((x) => S.chart.removeSeries(x)); } catch (_) {} S._extra = [];
  try { S.chart.removeSeries(S.serie); } catch (_) {} S._alLineas = [];
  S.serie = crearSerie(S.LC);
  aplicarPrecision(S.velas); pintarSerie(); pintarAlertas();
  try { S._aj && S._aj.aplicar && S._aj.aplicar(); } catch (_) {}
  if (!habiaCapa) return;
  try {
    S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('ch-cvwrap'), el: $('ch-ind'), lang: () => 'en', maxOsc: 3, hoverClic: true, estado: est,
      getVelas: () => velasVisibles().map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })),
      premium: { label: 'Premium', render: renderPremium, onPick: abrirFichaPremium } });
  } catch (_) { S._capa = null; }
}
