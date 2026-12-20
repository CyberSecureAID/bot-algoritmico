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
import { pintarCruceta, cursorDeEje } from '../../assets/js/niveles/cruceta.js?v=3';
import { montarAjustes } from '../../assets/js/ajustes-grafica.js?v=2';
import { abrirSelectorPares, pintarLogoPar, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=7';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=36';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import { PARES } from '../../assets/js/niveles/config.js?v=2';
import { streamVelas } from '../trading-demo/datos.js?v=3';
import { montarCapaInd } from '../indicadores/capa.js?v=13';

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);
const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BINANCE = 'https://api.binance.com/api/v3';   // el feed-shim lo reescribe al espejo abierto en EE. UU.

/* Temporalidades NATIVAS de Binance (todas con stream en vivo). Default 1h. */
const TFS = [
  { id: '1m', n: '1m' }, { id: '3m', n: '3m' }, { id: '5m', n: '5m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' },
  { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '4h', n: '4H' }, { id: '6h', n: '6H' }, { id: '12h', n: '12H' },
  { id: '1d', n: '1D' }, { id: '1w', n: '1W' }, { id: '1M', n: '1M' }
];
const SEG_TF = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '12h': 43200, '1d': 86400, '1w': 604800, '1M': 2592000 };
/* Rangos rápidos (pie): temporalidad que usa cada uno y cuántos segundos hacia atrás se muestran. */
const RANGOS = [
  { id: '1D', tf: '5m', seg: 86400 }, { id: '5D', tf: '30m', seg: 5 * 86400 }, { id: '1M', tf: '2h', seg: 30 * 86400 },
  { id: '3M', tf: '6h', seg: 91 * 86400 }, { id: '6M', tf: '12h', seg: 182 * 86400 }, { id: 'YTD', tf: '1d', seg: 0 },
  { id: '1Y', tf: '1d', seg: 365 * 86400 }, { id: '5Y', tf: '1w', seg: 5 * 365 * 86400 }, { id: 'All', tf: '1w', seg: -1 }
];
const MAX_VELAS = 25000;          // tope de historial en memoria por moneda+TF
const WL_KEY = 'df-chart-watchlist-v1', AL_KEY = 'df-chart-alertas-v1', WL_DEF = ['BTC', 'ETH', 'BNB', 'SOL', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK', 'DOT'];

const S = {
  activo: null, tf: '1h', velas: [], chart: null, serie: null, LC: null, barra: null, _capa: null, _aj: null,
  gen: 0, _cursor: null, _raf: null, _timer: null, _ws: null, _wsKey: '', _wsTickAt: 0, _vistaSet: false,
  cargandoMas: false, finHistorial: false, sideOn: true, sideTab: 'wl', wl: [], _wlT: null, alertas: [], _alLineas: [],
  modoAlerta: false, replay: null, _repTimer: null, _repPick: false
};

const CHEV = '<svg class="ch-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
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
  pick: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M5 8l7-5 7 5"/></svg>'
};

function estilos() {
  if ($('ch-css')) return;
  const s = document.createElement('style'); s.id = 'ch-css';
  s.textContent = `
  #ch-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .ch-top{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid #1b222c;flex:0 0 auto;overflow-x:auto;scrollbar-width:none}
  .ch-top::-webkit-scrollbar{display:none}
  .ch-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;flex:0 0 auto}
  .ch-back:hover{color:#E8B84B;border-color:#C9A84B}
  .ch-sep{width:1px;height:22px;background:#232c38;flex:0 0 auto}
  .ch-coin,.ch-tfsel{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;flex:0 0 auto}
  .ch-coin:hover,.ch-tfsel:hover{border-color:#C9A84B}
  .ch-coin i{width:20px;height:20px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;font-size:12px;line-height:20px;text-align:center;flex:0 0 auto}
  .ch-coin i svg{width:100%;height:100%;border-radius:50%;display:block}
  .ch-coin span{color:#8b95a1;font-weight:600;font-size:12px;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .ch-chev{opacity:.7;display:inline-flex}
  .ch-pxbox{display:inline-flex;align-items:baseline;gap:7px;margin-left:2px;flex:0 0 auto}
  .ch-px{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb}
  .ch-chg{font:600 12px 'IBM Plex Mono',monospace}
  .ch-spacer{flex:1 1 auto}
  .ch-ico{width:34px;height:34px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}
  .ch-ico:hover{color:#fff;border-color:#C9A84B}
  .ch-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .ch-ico.txt{width:auto;padding:0 11px;gap:6px;display:inline-flex;align-items:center;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif}
  .ch-stage{flex:1 1 auto;display:flex;min-height:0;position:relative}
  .ch-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;min-height:0}
  .ch-cvwrap{position:relative;flex:1 1 auto;min-width:0;min-height:0;cursor:crosshair}
  .ch-cv{position:absolute;inset:0}
  .ch-cross{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3}
  .ch-wm{position:absolute;left:64px;bottom:40px;z-index:1;opacity:.85;pointer-events:none}
  .ch-wm img{height:42px;width:auto;display:block;filter:drop-shadow(0 2px 9px rgba(0,0,0,.95))}
  .ch-spin{position:absolute;inset:0;display:grid;place-items:center;z-index:5;color:#8b95a1;font:600 14px 'Plus Jakarta Sans',system-ui,sans-serif;background:#05070a}
  .ch-foot{display:flex;align-items:center;gap:4px;padding:5px 10px;border-top:1px solid #1b222c;flex:0 0 auto}
  .ch-rng{height:26px;padding:0 9px;border-radius:7px;border:1px solid transparent;background:transparent;color:#8b95a1;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
  .ch-rng:hover{color:#fff;background:#12161c}
  .ch-rng.on{color:#E8B84B;border-color:#3a3220;background:#1b1407}
  .ch-foot-sp{flex:1 1 auto}
  .ch-clock{font:600 11px 'IBM Plex Mono',monospace;color:#6b7684}
  .ch-side{flex:0 0 auto;width:272px;border-left:1px solid #1b222c;display:flex;flex-direction:column;min-height:0;background:#070a0e}
  .ch-side.off{display:none}
  .ch-tabs{display:flex;gap:4px;padding:8px 8px 0;border-bottom:1px solid #1b222c}
  .ch-tab{flex:1;height:30px;border:0;background:transparent;color:#8b95a1;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;border-bottom:2px solid transparent}
  .ch-tab.on{color:#E8B84B;border-bottom-color:#E8B84B}
  .ch-sidebody{flex:1 1 auto;overflow:auto;min-height:0;scrollbar-width:thin}
  .ch-wlh{display:grid;grid-template-columns:1fr 70px 62px 22px;gap:4px;padding:7px 10px 4px;font:600 10px 'IBM Plex Mono',monospace;color:#5c6672;text-transform:uppercase;letter-spacing:.6px}
  .ch-wlr{display:grid;grid-template-columns:1fr 70px 62px 22px;gap:4px;align-items:center;padding:6px 10px;cursor:pointer;border-left:2px solid transparent}
  .ch-wlr:hover{background:#0d1117}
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
  .ch-wladd{margin:8px 10px;height:30px;width:calc(100% - 20px);border-radius:8px;border:1px dashed #2b3139;background:transparent;color:#8b95a1;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .ch-wladd:hover{color:#E8B84B;border-color:#C9A84B}
  .ch-alr{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #11161d}
  .ch-alr b{font:700 12px 'IBM Plex Mono',monospace;color:#E8B84B}
  .ch-alr span{font:600 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#8b95a1;flex:1}
  .ch-alr .rm{width:22px;height:22px;border:0;background:transparent;color:#4b5563;cursor:pointer;border-radius:5px;display:grid;place-items:center}
  .ch-alr .rm:hover{color:#ff5b6e}
  .ch-empty{padding:18px 12px;color:#5c6672;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;text-align:center;line-height:1.5}
  .ch-hint{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:6;padding:7px 12px;border-radius:9px;background:#1b1407;border:1px solid #C9A84B;color:#E8B84B;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;pointer-events:none;white-space:nowrap}
  .ch-rep{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:7;display:flex;align-items:center;gap:4px;padding:5px 7px;border-radius:12px;background:linear-gradient(180deg,rgba(24,30,40,.96),rgba(14,18,26,.96));border:1px solid rgba(255,255,255,.12);box-shadow:0 14px 40px rgba(0,0,0,.6)}
  .ch-rep button{height:28px;min-width:28px;padding:0 7px;border-radius:7px;border:1px solid #2b3139;background:#12161c;color:#cfd8e2;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;font:700 11px 'IBM Plex Mono',monospace}
  .ch-rep button:hover{border-color:#C9A84B;color:#fff}
  .ch-rep button.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .ch-rep .lbl{font:600 11px 'IBM Plex Mono',monospace;color:#8b95a1;padding:0 6px;white-space:nowrap}
  .ch-tfmenu-wrap{position:fixed;z-index:4200;background:#0d1117;border:1px solid #2b3139;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .ch-tfmenu{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;min-width:220px}
  .ch-tfi{height:32px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#cfd8e2;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
  .ch-tfi:hover{border-color:#C9A84B;color:#fff}.ch-tfi.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .ch-toast{position:fixed;right:16px;bottom:16px;z-index:70001;padding:11px 14px;border-radius:12px;background:#0d1117;border:1px solid #C9A84B;color:#e8ecf1;font:600 13px 'Plus Jakarta Sans',system-ui,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,.6);max-width:320px}
  .ch-toast b{color:#E8B84B}
  @media(max-width:820px){
    .ch-side{position:absolute;right:0;top:0;bottom:0;z-index:8;width:min(272px,86vw);box-shadow:-20px 0 40px rgba(0,0,0,.6)}
    .ch-wm{left:52px;bottom:34px}.ch-wm img{height:30px}
    .ch-pxbox{display:none}
    .ch-foot{overflow-x:auto;scrollbar-width:none}.ch-foot::-webkit-scrollbar{display:none}
  }`;
  document.head.appendChild(s);
}

/* ─────────── apertura / cierre ─────────── */
export async function abrirChart() {
  if ($('ch-overlay')) return;
  estilos();
  S.sideOn = window.innerWidth > 820;   // en móvil la lista de seguimiento arranca oculta (se abre con su botón)
  if (!S.activo) S.activo = parDe('BTC') || { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', cg: 'bitcoin' };
  S.wl = cargarWL(); S.alertas = cargarAlertas();
  const ov = document.createElement('div'); ov.id = 'ch-overlay';
  ov.innerHTML = `
    <div class="ch-top">
      <button class="ch-back" id="ch-back">${IC.back}Back</button>
      <div class="ch-sep"></div>
      <button class="ch-coin" id="ch-coin"><i id="ch-coin-lg"></i><b id="ch-coin-id">BTC</b><span id="ch-coin-n">Bitcoin</span>${CHEV}</button>
      <button class="ch-tfsel" id="ch-tfsel"><b id="ch-tfsel-n">1H</b>${CHEV}</button>
      <button class="ch-ico" id="ch-search" title="Search any coin">${IC.plus}</button>
      <div class="ch-pxbox"><b class="ch-px" id="ch-px"></b><span class="ch-chg" id="ch-chg"></span></div>
      <div class="ch-sep"></div>
      <button class="ch-ico txt ob-indbtn" id="ch-ind" data-ind title="Indicators">${IC.ind}<span>Indicators</span></button>
      <button class="ch-ico txt" id="ch-replay" title="Bar replay">${IC.replay}<span>Replay</span></button>
      <button class="ch-ico" id="ch-alert" title="Price alert (then click a price on the chart)">${IC.bell}</button>
      <button class="ch-ico" id="ch-shot" title="Take a snapshot">${IC.cam}</button>
      <div class="ch-spacer"></div>
      <button class="ch-ico${S.sideOn ? ' on' : ''}" id="ch-sidebtn" title="Watchlist">${IC.list}</button>
    </div>
    <div class="ch-stage">
      <div class="ch-main">
        <div class="ch-cvwrap" id="ch-cvwrap">
          <div class="ch-cv" id="ch-cv"></div>
          <canvas class="ch-cross" id="ch-cross"></canvas>
          <div class="ch-wm"><img src="${LOGO}" alt=""></div>
          <div class="ch-spin" id="ch-spin">Loading market data…</div>
        </div>
        <div class="ch-foot" id="ch-foot">${RANGOS.map((r) => `<button class="ch-rng" data-rng="${r.id}">${r.id}</button>`).join('')}<span class="ch-foot-sp"></span><span class="ch-clock" id="ch-clock"></span></div>
      </div>
      <aside class="ch-side${S.sideOn ? '' : ' off'}" id="ch-side">
        <div class="ch-tabs"><button class="ch-tab on" data-tab="wl">Watchlist</button><button class="ch-tab" data-tab="al">Alerts</button></div>
        <div class="ch-sidebody" id="ch-sidebody"></div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('ch-back').onclick = cerrar;
  const abrirSel = (ancla) => { if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares(ancla, { actual: S.activo.id, soloCripto: true, alSeleccionar: (p) => elegir(p) }); };
  $('ch-coin').onclick = (e) => { e.stopPropagation(); abrirSel($('ch-coin')); };
  $('ch-search').onclick = (e) => { e.stopPropagation(); abrirSel($('ch-search')); };
  $('ch-tfsel').onclick = (e) => { e.stopPropagation(); menuTfs($('ch-tfsel')); };
  $('ch-replay').onclick = (e) => { e.stopPropagation(); toggleReplay(); };
  $('ch-alert').onclick = (e) => { e.stopPropagation(); S.modoAlerta = !S.modoAlerta; $('ch-alert').classList.toggle('on', S.modoAlerta); pista(S.modoAlerta ? 'Click a price on the chart to set the alert' : ''); };
  $('ch-shot').onclick = (e) => { e.stopPropagation(); captura(); };
  $('ch-sidebtn').onclick = () => { S.sideOn = !S.sideOn; $('ch-side').classList.toggle('off', !S.sideOn); $('ch-sidebtn').classList.toggle('on', S.sideOn); };
  ov.querySelectorAll('.ch-tab').forEach((b) => b.onclick = () => { S.sideTab = b.dataset.tab; ov.querySelectorAll('.ch-tab').forEach((x) => x.classList.toggle('on', x === b)); renderSide(); });
  ov.querySelectorAll('[data-rng]').forEach((b) => b.onclick = () => aplicarRango(b.dataset.rng));
  window.addEventListener('resize', onResize);
  pintarCoin(); pintarTfs(); renderSide();
  await montarChart();
  NIV.seccion = 'chart';
  try { S.barra = montarBarra($('ch-cvwrap')); } catch (_) { S.barra = null; }
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try {
    S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('ch-cvwrap'), el: $('ch-ind'), lang: () => 'en', maxOsc: 3, hoverClic: true, estado: S._capaEst,
      getVelas: () => velasVisibles().map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume })),
      premium: { label: 'Premium', onClick: abrirPremium } });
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
    layout: { background: { type: 'solid', color: '#05070a' }, textColor: '#8b95a1', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, attributionLogo: false },
    grid: { vertLines: { color: 'rgba(255,255,255,.028)' }, horzLines: { color: 'rgba(255,255,255,.028)' } },
    rightPriceScale: { borderColor: '#222b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#222b35', timeVisible: true, secondsVisible: false, rightOffset: 6, barSpacing: 7, minBarSpacing: 0.3 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart;
  S.serie = chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e', priceLineVisible: true, lastValueVisible: true });
  try { S._aj = montarAjustes({ host: $('ch-cv'), getChart: () => S.chart, getSeries: () => [S.serie], caps: { cursor: false } }); } catch (_) {}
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
    fmtFecha: (t) => { const dd = new Date(t * 1000); return SEG_TF[S.tf] >= 86400 ? dd.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : dd.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  }, S._cursor);
}
function precisionDe(p) { const a = Math.abs(p); if (a >= 100) return 2; if (a >= 10) return 3; if (a >= 1) return 4; if (a >= 0.1) return 5; if (a >= 0.01) return 6; return 8; }
function fmtPrecio(p) { if (!(p > 0)) return '—'; const d = precisionDe(p); return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; const d = precisionDe(v[v.length - 1].close); try { S.serie.applyOptions({ priceFormat: { type: 'price', precision: d, minMove: Math.pow(10, -d) } }); } catch (_) {} }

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
async function klines(sym, tf, limit, endTime) {
  const u = `${BINANCE}/klines?symbol=${encodeURIComponent(sym)}&interval=${tf}&limit=${Math.min(1000, limit)}` + (endTime ? `&endTime=${endTime}` : '');
  const r = await fetch(u); if (!r.ok) throw new Error('klines ' + r.status);
  const j = await r.json();
  return j.map((k) => ({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] }));
}
function saneaVelas(v) { const m = new Map(); for (const c of v || []) { if (!c || c.time == null || !(c.close > 0)) continue; m.set(c.time, c); } return Array.from(m.values()).sort((a, b) => a.time - b.time); }
async function cargar(soft) {
  const sp = $('ch-spin'); if (sp && !soft) sp.style.display = 'grid';
  const gen = (S.gen = (S.gen || 0) + 1);
  try {
    const v = await klines(S.activo.s, S.tf, 1000);
    if (gen !== S.gen) return;
    if (!v.length) { if (sp) sp.textContent = 'No market data for this pair'; return; }
    const limpias = saneaVelas(v);
    if (soft && S.velas.length && S.serie && !S.replay) {
      const lastT = S.velas[S.velas.length - 1].time;
      const wsVivo = S._ws && S._wsTickAt && (Date.now() - S._wsTickAt < 15000);
      for (const c of limpias) { if (c.time < lastT || wsVivo) continue; try { S.serie.update(c); } catch (_) {} if (c.time > lastT) S.velas.push(c); else S.velas[S.velas.length - 1] = c; }
      pintarPrecio(); try { S._capa && S._capa.recalc(); } catch (_) {}
      return;
    }
    S.velas = limpias; S.finHistorial = limpias.length < 1000;
    aplicarPrecision(limpias);
    S.serie.setData(limpias);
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
    if (S.replay) { S.replay.idx += old.length; S.serie.setData(velasVisibles()); } else S.serie.setData(S.velas);
    if (vr) { try { S.chart.timeScale().setVisibleLogicalRange({ from: vr.from + old.length, to: vr.to + old.length }); } catch (_) {} }
    if (old.length < 1000) S.finHistorial = true;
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
  try {
    S._ws = streamVelas(S.activo.s, S.tf, (k) => {
      if (!S.serie || S._wsKey !== key) return;
      S._wsTickAt = Date.now();
      const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v };
      if (!(c.close > 0)) return;
      const v = S.velas, last = v[v.length - 1];
      if (last && c.time === last.time) v[v.length - 1] = c; else if (!last || c.time > last.time) { v.push(c); if (v.length > MAX_VELAS) v.shift(); }
      if (S.replay) return;   // en reproducción la vela viva no se pinta (se guarda para cuando salga)
      try { S.serie.update(c); } catch (_) {}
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
function reloj() { const el = $('ch-clock'); if (!el) return; const d = new Date(); el.textContent = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) + ' UTC' + (d.getTimezoneOffset() <= 0 ? '+' : '-') + Math.abs(d.getTimezoneOffset() / 60); }

/* ─────────── selección de moneda y temporalidad ─────────── */
function parDe(id) { const p = PARES.find((x) => x.id === id && (x.grupo || 'cripto') === 'cripto'); return p ? { id: p.id, s: p.s, n: p.n, grupo: 'cripto', ico: p.ico || '', cg: p.cg || '' } : null; }
function pintarCoin() {
  const a = S.activo, lg = $('ch-coin-lg'); if (lg) { lg.dataset.cg = a.cg || ''; lg.dataset.ico = a.ico || ''; try { pintarLogoPar(lg); } catch (_) {} }
  const ci = $('ch-coin-id'); if (ci) ci.textContent = a.id; const cn = $('ch-coin-n'); if (cn) cn.textContent = a.n || '';
  renderSide();
}
function elegir(par) {
  if (!par || !par.s) return;
  S.activo = { id: par.id, s: par.s, n: par.n, grupo: 'cripto', ico: par.ico || '', cg: par.cg || '' };
  cambioDeSerie();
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
  cerrarMenu();
  const m = document.createElement('div'); m.className = 'ch-tfmenu-wrap'; _menu = m;
  m.innerHTML = `<div class="ch-tfmenu">` + TFS.map((t) => `<button class="ch-tfi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('') + `</div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 230;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { S.tf = b.dataset.tf; S._rango = null; cerrarMenu(); cambioDeSerie(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}
/* Rangos rápidos: fija la TF del rango y encuadra desde "ahora - seg". YTD = desde el 1 de enero; All = todo el historial
   (sigue pidiendo velas hacia atrás hasta que Binance no tenga más). */
function aplicarRango(id) {
  const r = RANGOS.find((x) => x.id === id); if (!r) return;
  S._rango = id;
  if (S.tf !== r.tf) { S.tf = r.tf; S._rangoPend = r; cambioDeSerie(); return; }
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
function toggleReplay() { if (S.replay || S._repPick) { salirReplay(); return; } S._repPick = true; $('ch-replay').classList.add('on'); pista('Click on the chart where the replay should start'); }
function iniciarReplayEn(i) {
  S._repPick = false; pista('');
  S.replay = { idx: i, playing: false, vel: 1 };
  pintarReplay(); pintarBarraReplay(); try { S.chart.timeScale().scrollToPosition(4, false); } catch (_) {}
}
function pintarReplay() { if (!S.serie) return; try { S.serie.setData(velasVisibles()); } catch (_) {} try { S._capa && S._capa.recalc(); } catch (_) {} }
function pasoReplay() {
  if (!S.replay) return;
  if (S.replay.idx >= S.velas.length) { S.replay.playing = false; pintarBarraReplay(); return; }
  S.replay.idx++; const c = S.velas[S.replay.idx - 1];
  try { S.serie.update(c); } catch (_) {} try { S._capa && S._capa.recalc(); } catch (_) {}
  const el = $('ch-rep-lbl'); if (el) el.textContent = textoReplay();
  pintarPrecio();
}
function programarReplay() { clearInterval(S._repTimer); S._repTimer = null; if (S.replay && S.replay.playing) S._repTimer = setInterval(pasoReplay, Math.max(60, 1000 / S.replay.vel)); }
function textoReplay() { const c = S.velas[Math.max(0, S.replay.idx - 1)]; const d = c ? new Date(c.time * 1000) : null; return (d ? d.toLocaleString('en-GB', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '') + ' · ' + S.replay.idx + '/' + S.velas.length; }
function pintarBarraReplay() {
  let b = $('ch-rep'); if (!S.replay) { if (b) b.remove(); return; }
  if (!b) {
    b = document.createElement('div'); b.id = 'ch-rep'; b.className = 'ch-rep';
    b.innerHTML = `<button id="ch-rep-pick" title="Pick another start">${IC.pick}</button><button id="ch-rep-play"></button><button id="ch-rep-step" title="Next bar">${IC.step}</button>` +
      [1, 3, 10].map((v) => `<button data-vel="${v}">${v}x</button>`).join('') + `<span class="lbl" id="ch-rep-lbl"></span><button id="ch-rep-x" title="Exit replay">${IC.x}</button>`;
    $('ch-cvwrap').appendChild(b);
    b.querySelector('#ch-rep-play').onclick = () => { S.replay.playing = !S.replay.playing; programarReplay(); pintarBarraReplay(); };
    b.querySelector('#ch-rep-step').onclick = () => { S.replay.playing = false; programarReplay(); pasoReplay(); pintarBarraReplay(); };
    b.querySelector('#ch-rep-pick').onclick = () => { S.replay.playing = false; programarReplay(); S._repPick = true; pista('Click on the chart where the replay should start'); };
    b.querySelector('#ch-rep-x').onclick = () => salirReplay();
    b.querySelectorAll('[data-vel]').forEach((x) => x.onclick = () => { S.replay.vel = +x.dataset.vel; programarReplay(); pintarBarraReplay(); });
  }
  b.querySelector('#ch-rep-play').innerHTML = S.replay.playing ? IC.pause : IC.play;
  b.querySelectorAll('[data-vel]').forEach((x) => x.classList.toggle('on', +x.dataset.vel === S.replay.vel));
  $('ch-rep-lbl').textContent = textoReplay();
}
function salirReplay(silencio) {
  clearInterval(S._repTimer); S._repTimer = null; S._repPick = false; pista('');
  const b = $('ch-rep'); if (b) b.remove();
  const rb = $('ch-replay'); if (rb) rb.classList.remove('on');
  if (!S.replay) return; S.replay = null;
  if (!silencio && S.serie) { try { S.serie.setData(S.velas); S.chart.timeScale().scrollToRealTime(); } catch (_) {} try { S._capa && S._capa.recalc(); } catch (_) {} }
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
  const add = $('ch-wladd'); if (add) add.onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares(add, { actual: null, soloCripto: true, alSeleccionar: (p) => { if (p && p.id && !S.wl.includes(p.id)) { S.wl.push(p.id); guardarWL(); renderSide(); refrescarWL(); } } }); };
}
function fmtCorto(p) { if (p >= 1000) return p.toLocaleString('en-US', { maximumFractionDigits: 1 }); if (p >= 1) return p.toFixed(2); return fmtPrecio(p); }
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
function crearAlerta(price) {
  const last = S.velas.length ? S.velas[S.velas.length - 1].close : price;
  const a = { key: Date.now() + '', s: S.activo.s, id_coin: S.activo.id, price, dir: price >= last ? 'up' : 'down' };
  S.alertas.push(a); guardarAlertas(); pintarAlertas(); S.sideTab = 'al'; document.querySelectorAll('.ch-tab').forEach((x) => x.classList.toggle('on', x.dataset.tab === 'al')); renderSide();
  try { if ('Notification' in window && Notification.permission === 'default') Notification.requestPermission(); } catch (_) {}
  toast(`<b>Alert set</b> · ${S.activo.id} ${a.dir === 'up' ? 'above' : 'below'} ${fmtPrecio(price)}`);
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
    g.drawImage(base, 0, 0, base.width, base.height, 0, 0, out.width, out.height);
    wrap.querySelectorAll('canvas.capa-indfx, canvas.nv-cvh').forEach((c) => { try { g.drawImage(c, 0, 0, c.width, c.height, 0, 0, out.width, out.height); } catch (_) {} });
    await new Promise((res) => { const im = new Image(); im.onload = () => { const h = 42 * d, w = h * (im.width / im.height); g.globalAlpha = .9; g.drawImage(im, 64 * d, out.height - 40 * d - h, w, h); g.globalAlpha = 1; res(); }; im.onerror = res; im.src = LOGO; });
    g.font = `700 ${13 * d}px IBM Plex Mono, monospace`; g.fillStyle = '#e8ecf1'; g.fillText(`${S.activo.id}/USDT · ${(TFS.find((t) => t.id === S.tf) || {}).n || S.tf} · decfreedom.com`, 14 * d, 22 * d);
    const a = document.createElement('a'); a.download = `DecFreedom-${S.activo.id}USDT-${S.tf}.png`; a.href = out.toDataURL('image/png'); a.click();
  } catch (_) { toast('Could not take the snapshot.'); }
}

/* ─────────── Premium: las secciones de pago, desde la ventana de indicadores ─────────── */
async function abrirPremium() {
  try {
    const A = await import(new URL('../analysis/analisis.js?v=471', import.meta.url).href);
    const lista = (A.HERRAMIENTAS || []).filter((h) => h.listo && !h.free && h.abre !== 'chart');
    const m = document.createElement('div'); m.className = 'mc-modal'; m.id = 'mc-modal';
    m.innerHTML = `<div class="bx" style="max-width:860px"><div class="bxh"><b>Premium indicators & strategies</b><button class="mc-icobtn x" id="mc-mx">${IC.x}</button></div>
      <div style="padding:6px 4px 2px;color:#8b95a1;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif">Each one opens its own live chart on this same coin. Paid access is checked there, with your wallet.</div>
      <div class="ch-prem">${lista.map((h) => `<button class="ch-pc" data-abre="${h.abre}"><div class="ch-pc-img" style="background-image:url('${new URL('../../' + h.img, import.meta.url).href}')"></div><div class="ch-pc-b"><b>${h.nombre}</b><span>${h.lema || ''}</span></div></button>`).join('')}</div></div>`;
    if (!$('ch-prem-css')) { const s = document.createElement('style'); s.id = 'ch-prem-css'; s.textContent = `.ch-prem{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px;padding:8px 4px;max-height:60vh;overflow:auto}.ch-pc{text-align:left;border:1px solid #2b3139;border-radius:12px;background:#0d1117;color:#e8ecf1;cursor:pointer;overflow:hidden;padding:0}.ch-pc:hover{border-color:#C9A84B}.ch-pc-img{aspect-ratio:16/9;background:#0e1319 center/cover no-repeat}.ch-pc-b{padding:8px 10px;display:flex;flex-direction:column;gap:3px}.ch-pc-b b{font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif}.ch-pc-b span{font:600 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#8b95a1}`; document.head.appendChild(s); }
    document.body.appendChild(m);
    const ce = () => m.remove(); m.querySelector('#mc-mx').onclick = ce; m.onclick = (e) => { if (e.target === m) ce(); };
    // Abre la FICHA del servicio en el lobby de Análisis (precio, "Open now"; el cobro se valida ahí): se cierra esta
    // gráfica, el lobby vuelve a mostrarse y se abre la ficha.
    m.querySelectorAll('[data-abre]').forEach((b) => b.onclick = () => { ce(); const h = lista.find((x) => x.abre === b.dataset.abre); if (!h) return; cerrar(); try { const sel = document.getElementById('an-sel'); if (sel) sel.style.display = ''; } catch (_) {} try { A.abrirServicio && A.abrirServicio(h, null); } catch (_) {} });
  } catch (_) { toast('Could not open the Premium list.'); }
}
