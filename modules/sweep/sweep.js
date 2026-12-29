/* sweep.js · Sweep Reversal — sección de Análisis.
 *
 * Estrategia de barrido de liquidez + FVG para EUR/USD (y cualquier cripto). REUTILIZA lo ya aprobado:
 *   - lightweight-charts LOCAL (../trading-demo/vendor), misma config que Catalyst.
 *   - cruceta UNIFORME (niveles/cruceta.js).
 *   - SELECTOR de pares compartido (niveles/selector-pares.js → abrirSelectorPares): el MISMO de Liquidity
 *     Pools, con buscador, logos de CoinGecko y filtro "solo operables". No se inventa ningún menú propio.
 *   - logos con pintarLogoPar (CoinGecko para cripto, SVG € para EUR).
 *   - datos propios FINOS sobre los de Catalyst (12 temporalidades).
 *   - analista con la MISMA dinámica que Catalyst (botón redondo con el avatar de Jesús; panel que aparece
 *     a la derecha con la lectura en vivo).
 */
import { pintarCruceta, cursorDeEje } from '../../assets/js/niveles/cruceta.js?v=8';
import { montarAjustes, aplicarLC } from '../../assets/js/ajustes-grafica.js?v=6';   // ⚙ ajustes de gráfica compartidos
import { abrirSelectorPares, pintarLogoPar, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=12';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=84';   // barra de dibujo compartida (Smart Pools / Multichart / Catalyst)
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import * as D from './datos.js?v=7';
import { serieVirtual, botonTipo, crearReplay, velasConReplay } from '../../assets/js/velas-replay.js?v=13';   // tipo de vela + replay (los mismos de Chart)
import { decimales as decPrecio, fmtPrecio as fmtPrecioU, formatoLC, aplicarEjeLC } from '../../assets/js/precio.js?v=3';   // formato de precio y eje UNIFORMES de la plataforma
import { streamVelas } from '../trading-demo/datos.js?v=3';   // MISMO stream WebSocket que Orderblock/Multichart (el shim lo enruta al espejo en EE. UU.)
import { montarCapaInd } from '../indicadores/capa.js?v=22';   // MISMA capa de indicadores que Orderblock (icono + ventana emergente), para lightweight-charts
import { guardarDib } from '../../assets/js/niveles/dibujo.js?v=35';   // persistir los dibujos del sistema universal (líneas de máx/mín que añade el usuario)
import { ICONOS } from '../../assets/js/niveles/config.js?v=2';   // catálogo de logos SVG de divisas (€ £ …); mismo objeto que usa el selector compartido
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';   // botón ES / EN del aviso

/* Logos de divisa que faltaban en el catálogo (¥ JPY, A$ AUD): se añaden al MISMO objeto ICONOS que lee el
   selector compartido y la cabecera, con el mismo estilo de moneda que € y £. Así cada divisa tiene su logo,
   sin tocar config.js ni su versión (es el objeto en memoria, compartido por todas las secciones). */
(function anadirLogosDivisa() {
  const coin = (fill, hi, txt, fg, fs) => `<svg viewBox="0 0 40 40" xmlns="http://www.w3.org/2000/svg"><circle cx="20" cy="20" r="19.3" fill="${fill}"/><ellipse cx="20" cy="12.5" rx="14" ry="7.5" fill="${hi}" opacity=".5"/><circle cx="20" cy="20" r="19.3" fill="none" stroke="rgba(255,255,255,.3)" stroke-width="1.1"/><text x="20.2" y="21.6" text-anchor="middle" dominant-baseline="central" font-family="'Chakra Petch','Plus Jakarta Sans',system-ui,sans-serif" font-size="${fs}" font-weight="800" fill="${fg}">${txt}</text></svg>`;
  try {
    if (ICONOS && !ICONOS['¥']) ICONOS['¥'] = coin('#bc002d', '#e65a77', '¥', '#fff', 22);   // JPY (rojo Japón)
    if (ICONOS && !ICONOS['A$']) ICONOS['A$'] = coin('#00843d', '#4fae7e', 'A$', '#fff', 15); // AUD (verde)
  } catch (_) {}
})();

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const AVATAR = new URL('../../assets/img/file_5-sellada.webp', import.meta.url).href;   // el MISMO analista que Catalyst
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;   // MISMA imagen de disclaimer de la plataforma

/* Las 12 temporalidades, en orden ASCENDENTE (1m primero → 4h), como pidió el usuario. Default 1m (28 dic 2026: en 1H el EUR/USD se veía rarísimo al entrar). */
const TFS = [
  { id: '1m', n: '1m' }, { id: '2m', n: '2m' }, { id: '3m', n: '3m' }, { id: '5m', n: '5m' },
  { id: '10m', n: '10m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' }, { id: '45m', n: '45m' },
  { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '3h', n: '3H' }, { id: '4h', n: '4H' }
];
// Temporalidades grandes SOLO para cripto (las divisas no las necesitan). Binance/espejo las sirve (6h nativa,
// 8h agregada de 4h, 1D nativa). En divisas (forex) la lista se queda hasta 4H.
const TFS_CRI = [{ id: '6h', n: '6H' }, { id: '8h', n: '8H' }, { id: '1D', n: '1D' }];
const S = {
  // dos slots con atenuado (como Catalyst): izquierda forex (EUR), derecha cripto (Bitcoin por defecto).
  slotDiv: { id: 'EUR', s: 'EURUSDT', td: 'EUR/USD', n: 'EUR/USD', grupo: 'divisa', ico: '€', cg: '' },
  slotCri: { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', ico: '', cg: 'bitcoin' },
  activo: { id: 'EUR', s: 'EURUSDT', td: 'EUR/USD', n: 'EUR/USD', grupo: 'divisa', ico: '€', cg: '' },
  tf: '1m', velas: [], chart: null, serie: null, LC: null, barra: null,
  anOpen: false, _analista: '', _cursor: null, _raf: null, _timer: null, _clk: null, gen: 0, _fetchAt: 0,
  lang: 'en', _anData: null, _vistaSet: false,   // idioma del analista, datos bilingües, vista fijada una vez
  alertOn: 0, _alertFire: {}, _audioCtx: null,   // alerta de ruptura de máx/mín (campana): apagada por default
  nivOver: {}, nivFijo: null, addMode: 0, _lvlHit: [], _drag: null,   // overrides de arrastre; nivFijo = máx/mín CONGELADO de la TF alta (persiste al bajar de TF); modo "añadir"; rects para arrastrar
  nivCustom: [], nivEstilo: { hi: { color: '#ff5b6e', grosor: 1.4, anim: 1 }, lo: { color: '#2ee86a', grosor: 1.4, anim: 1 } }, nivHide: {}, nivSel: null, _nivId: 0,   // niveles del usuario + estilo/ocultar de los detectados + nivel seleccionado
  showFvg: 1, modoPos: null,   // FVG (desequilibrios) ACTIVADO por defecto; proyección de operaciones Single/Double sobre los FVG
  _capa: null, _capaEst: null,   // capa de indicadores compartida (montarCapaInd), como Orderblock
  _ws: null, _wsKey: ''   // stream de velas en vivo (solo cripto en TF nativa de Binance)
};
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;

/* Divisas disponibles (pocas majors, ruteadas por Twelve Data forex). Solo se consume la ACTIVA. */
const DIVISAS = [
  { id: 'EUR', s: 'EURUSDT', td: 'EUR/USD', n: 'EUR/USD', ico: '€', grupo: 'divisa', cg: '' },
  { id: 'GBP', s: 'GBPUSD', td: 'GBP/USD', n: 'GBP/USD', ico: '£', grupo: 'divisa', cg: '' },
  { id: 'JPY', s: 'USDJPY', td: 'USD/JPY', n: 'USD/JPY', ico: '¥', grupo: 'divisa', cg: '' },
  { id: 'AUD', s: 'AUDUSD', td: 'AUD/USD', n: 'AUD/USD', ico: 'A$', grupo: 'divisa', cg: '' }
];
function esForex() { return (S.activo.grupo || 'cripto') !== 'cripto'; }
// SOLO lo cripto usa Binance (REST + WebSocket). Las DIVISAS (EUR, GBP, JPY, AUD) van por el feed FOREX real
// (Twelve Data / FMP / Alpha Vantage), que entrega velas EUR/USD limpias. Antes el EUR se mandaba a Binance
// (EURUSDT), un par cripto de baja liquidez: sus velas en TF pequeñas salían ruidosas/"rotas", imposibles de
// analizar. Volver a forex deja el EUR/USD como las demás divisas: velas limpias de forex de verdad.
function esBinance(a) { a = a || S.activo; return (a.grupo || 'cripto') === 'cripto'; }
// Cripto: añade 6H/8H/1D. Divisas (forex): se quedan hasta 4H (no necesitan TFs tan grandes).
function tfsVisibles() { return esBinance() ? TFS.concat(TFS_CRI) : TFS; }
function parLabel(a) { return (a.grupo === 'divisa' || a.grupo === 'materia') ? (a.n || a.td || (a.id + '/USD')) : (a.id + '/USDT'); }
function simboloDato(a) { return esBinance(a) ? a.s : (a.td || (a.id + '/USD')); }   // cripto -> par Binance (BTCUSDT); divisas (EUR, GBP, JPY, AUD) -> símbolo Twelve Data forex (EUR/USD)

/* ═══════════════ CSS ═══════════════ */
function estilos() {
  if ($('sw-css')) return;
  const s = document.createElement('style'); s.id = 'sw-css';
  s.textContent = `
  #sw-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .sw-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #13151a;flex:0 0 auto;flex-wrap:nowrap}
  .sw-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .sw-back:hover{color:#E8B84B;border-color:#C9A84B}
  .sw-sep{width:1px;height:22px;background:#232c38}
  .sw-coin,.sw-cripto,.sw-tfsel{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;white-space:nowrap}
  .sw-coin:hover,.sw-cripto:hover,.sw-tfsel:hover{border-color:#C9A84B}
  .sw-coin i,.sw-cripto i{width:20px;height:20px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;font-size:12px;line-height:20px;text-align:center;flex:0 0 auto}
  .sw-coin i svg,.sw-cripto i svg{width:100%;height:100%;border-radius:50%;display:block}
  .sw-coin b,.sw-cripto b{font-weight:800}
  .sw-coin span,.sw-cripto span{color:#8b95a1;font-weight:600;font-size:12px}
  .sw-chev{opacity:.7;display:inline-flex}
  .sw-sel-off{opacity:.4;filter:saturate(.3)}
  .sw-pxbox{display:inline-flex;align-items:baseline;gap:7px;margin-left:2px}
  .sw-px{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb}
  .sw-chg{font:600 12px 'IBM Plex Mono',monospace}
  .sw-spacer{flex:1 1 auto}
  .sw-ico{width:34px;height:34px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;cursor:pointer;display:grid;place-items:center}
  .sw-ico:hover{color:#fff;border-color:#C9A84B}
  .sw-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .sw-share{height:34px;padding:0 14px;border-radius:9px;border:1px solid rgba(46,232,106,.55);background:rgba(46,232,106,.08);color:#39e07a;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;white-space:nowrap;transition:filter .15s,opacity .15s}
  .sw-share:hover:not(:disabled){filter:brightness(1.18)}
  .sw-share:disabled{opacity:.4;color:#5e6b63;cursor:not-allowed;filter:none}
  .sw-sd{display:inline-flex;height:34px;border-radius:9px;overflow:hidden;border:1px solid rgba(232,184,75,.55);background:rgba(232,184,75,.06);transition:opacity .15s,filter .15s}
  .sw-sd button{height:100%;padding:0 13px;border:0;background:transparent;color:#d8b24a;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.2px;cursor:pointer;transition:background .15s,color .15s}
  .sw-sd button+button{border-left:1px solid rgba(232,184,75,.35)}
  .sw-sd button:hover{background:rgba(232,184,75,.14);color:#fff}
  .sw-sd button.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800}
  .sw-sd.sw-dim{opacity:.4;filter:saturate(.3)}
  .sw-lvlbar{position:absolute;z-index:60;display:flex;align-items:center;gap:3px;padding:4px;border-radius:10px;background:#08090c;border:1px solid #1d2026;box-shadow:0 12px 30px rgba(0,0,0,.6)}
  .sw-lb-b{height:26px;min-width:26px;padding:0 6px;border-radius:7px;border:1px solid #1d2026;background:#0c0d11;color:#cfd8e2;cursor:pointer;display:grid;place-items:center;font:800 14px 'Plus Jakarta Sans',system-ui,sans-serif}
  .sw-lb-b:hover{border-color:#C9A84B;color:#fff}
  .sw-lb-b.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .sw-lb-sw{width:14px;height:14px;border-radius:50%;display:block;border:1px solid rgba(255,255,255,.35)}
  .sw-lb-gr i{display:block;width:14px;background:currentColor;border-radius:2px}
  .sw-lb-sep{width:1px;height:18px;background:#232c38;margin:0 1px}
  .sw-lb-del:hover{color:#ff5b6e;border-color:#ff5b6e}
  .sw-lvlpop{position:absolute;z-index:61;display:flex;gap:6px;padding:7px;border-radius:10px;background:#08090c;border:1px solid #1d2026;box-shadow:0 12px 30px rgba(0,0,0,.6)}
  .sw-lvlpop button{width:20px;height:20px;border-radius:50%;border:1px solid rgba(255,255,255,.28);cursor:pointer}
  .sw-lvlpop button:hover{transform:scale(1.12)}
  .sw-cd{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px 0 9px;border-radius:9px;border:1px solid #1d2026;background:#08090c}
  .sw-cd b{font:800 13px 'IBM Plex Mono',monospace;color:#e8eef5;letter-spacing:.02em;min-width:46px;text-align:right}
  .sw-cd-ring{width:16px;height:16px;border-radius:50%;background:conic-gradient(#E8B84B calc(var(--p,0)*1turn), #1d2026 0);position:relative;flex:0 0 auto}
  .sw-cd-ring::after{content:'';position:absolute;inset:3px;border-radius:50%;background:#08090c}
  .sw-cd.soon{border-color:rgba(232,184,75,.55)}
  .sw-cd.soon b{color:#E8B84B}
  .sw-anbtn{border-radius:50%;overflow:hidden;padding:0}
  .sw-anbtn img{width:100%;height:100%;object-fit:cover;border-radius:50%}
  .sw-anbtn.on{border-color:#E8B84B;box-shadow:0 0 0 2px rgba(232,184,75,.35)}
  .sw-stage{flex:1 1 auto;display:flex;min-height:0}
  .sw-cvwrap{position:relative;flex:1 1 auto;min-width:0;cursor:crosshair}
  .sw-cv{position:absolute;inset:0}
  .sw-fx,.sw-cross{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .sw-fx{z-index:2}.sw-cross{z-index:3}
  .sw-wm{position:absolute;left:64px;bottom:40px;z-index:1;opacity:.85;pointer-events:none}
  .sw-wm img{height:42px;width:auto;display:block;filter:drop-shadow(0 2px 9px rgba(0,0,0,.95))}
  .sw-spin{position:absolute;inset:0;display:grid;place-items:center;z-index:5;color:#8b95a1;font:600 14px 'Plus Jakarta Sans',system-ui,sans-serif;background:#05070a}
  .sw-side{flex:0 0 auto;width:258px;border-left:1px solid #13151a;display:flex;flex-direction:column;min-height:0}
  .sw-view{display:flex;flex-direction:column;min-height:0;flex:1 1 auto}
  .sw-view[hidden]{display:none}
  /* relojes de sesión */
  .sw-clocks{display:flex;gap:10px;padding:12px 12px 6px}
  .sw-clock{flex:1 1 0;border:1px solid #232c38;border-radius:12px;padding:9px 8px;text-align:center;background:#0b0f15}
  .sw-clock{transition:border-color .4s ease}
  .sw-clock.sw-on{border-color:#2ee86a;box-shadow:0 0 0 1px rgba(46,232,106,.25) inset}
  @keyframes sw-pg{0%,100%{box-shadow:0 0 0 0 rgba(46,232,106,0),0 0 9px rgba(46,232,106,.3)}50%{box-shadow:0 0 0 2px rgba(46,232,106,.6),0 0 24px rgba(46,232,106,.85)}}
  @keyframes sw-po{0%,100%{box-shadow:0 0 0 0 rgba(255,176,32,0),0 0 9px rgba(255,176,32,.3)}50%{box-shadow:0 0 0 2px rgba(255,176,32,.6),0 0 22px rgba(255,176,32,.85)}}
  @keyframes sw-pr{0%,100%{box-shadow:0 0 0 0 rgba(255,80,96,0),0 0 10px rgba(255,80,96,.35)}50%{box-shadow:0 0 0 2px rgba(255,80,96,.7),0 0 26px rgba(255,80,96,.95)}}
  .sw-clock.sw-ph-green{border-color:#2ee86a;animation:sw-pg 1.6s ease-in-out infinite}
  .sw-clock.sw-ph-orange{border-color:#ffb020;animation:sw-po 1.2s ease-in-out infinite}
  .sw-clock.sw-ph-red{border-color:#ff5060;animation:sw-pr .8s ease-in-out infinite}
  .sw-clock.sw-ph-orange .sw-now{color:#ffb020}
  .sw-clock.sw-ph-red .sw-now{color:#ff6070}
  @media (prefers-reduced-motion:reduce){.sw-clock.sw-ph-green,.sw-clock.sw-ph-orange,.sw-clock.sw-ph-red{animation:none}}
  .sw-clock h4{margin:0 0 6px;font:800 11px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.08em;color:#cdd7e2}
  .sw-dial{width:64px;height:64px;margin:0 auto 5px}
  .sw-clock .sw-now{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb;letter-spacing:.02em}
  .sw-clock .sw-win{font:600 10px 'Plus Jakarta Sans',system-ui,sans-serif;color:#7d8794;margin-top:1px}
  .sw-clock.sw-on .sw-now{color:#2ee86a}
  .sw-sess{font:700 11px 'Plus Jakarta Sans',system-ui,sans-serif;text-align:center;padding:2px 12px 8px;letter-spacing:.04em}
  .sw-sess.in{color:#2ee86a}.sw-sess.out{color:#8b95a1}
  .sw-conf-h{font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.06em;color:#eef4fb;padding:8px 14px 6px;border-top:1px solid #13151a}
  .sw-conf{list-style:none;margin:0;padding:4px 10px 12px;overflow:auto;flex:1 1 auto}
  .sw-conf li{display:flex;align-items:center;gap:9px;padding:9px 10px;margin:6px 0;border:1px solid #232c38;border-radius:11px;background:#08090d;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#aeb9c6;transition:.25s}
  .sw-conf li .sw-tick{width:20px;height:20px;border-radius:6px;border:1.5px solid #39434f;display:grid;place-items:center;flex:0 0 auto}
  .sw-conf li .sw-tick svg{width:13px;height:13px;opacity:0;transition:.2s}
  .sw-conf li.sw-ok{color:#eaf6ee;border-color:rgba(46,232,106,.5);background:rgba(20,54,38,.5)}
  .sw-conf li.sw-ok .sw-tick{background:#2ee86a;border-color:#2ee86a}
  .sw-conf li.sw-ok .sw-tick svg{opacity:1}
  /* analista */
  .sw-an-top{display:flex;align-items:center;gap:10px;padding:14px 14px 8px}
  .sw-an-top img{width:42px;height:42px;border-radius:50%;object-fit:cover;border:1px solid #1d2026}
  .sw-an-top b{font:800 15px 'Chakra Petch',system-ui,sans-serif;color:#eef4fb;display:block}
  .sw-an-top span{font:600 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#7d8794}
  .sw-an-id{flex:1 1 auto;min-width:0}
  .sw-lang{flex:0 0 auto;margin-left:auto;width:40px;height:28px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#E8B84B;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.04em;cursor:pointer}
  .sw-lang:hover{border-color:#E8B84B}
  .sw-an-verdict{font:800 24px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;padding:2px 14px 0}
  .sw-an-text{padding:8px 14px 14px;font:500 13px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5;color:#c4ccd4;overflow:auto;flex:1 1 auto}
  .sw-an-lead{margin:0 0 10px;font:600 13.5px 'Plus Jakarta Sans',system-ui,sans-serif;color:#e7edf4;line-height:1.5}
  .sw-an-steps{margin:0 0 10px;padding:0;list-style:none;counter-reset:sw}
  .sw-an-steps li{counter-increment:sw;position:relative;padding:0 0 8px 26px;line-height:1.45;color:#c4ccd4}
  .sw-an-steps li::before{content:counter(sw);position:absolute;left:0;top:0;width:18px;height:18px;border-radius:6px;background:#0c0d11;border:1px solid #1d2026;color:#E8B84B;font:800 11px 'IBM Plex Mono',monospace;display:grid;place-items:center}
  .sw-an-risk{margin:0;padding:8px 10px;border-radius:8px;background:rgba(255,91,110,.08);border:1px solid rgba(255,91,110,.3);color:#ffb0b8;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.45}
  .sw-an-dis{padding:8px 14px 14px;font:600 10px 'Plus Jakarta Sans',system-ui,sans-serif;color:#6b7580;border-top:1px solid #13151a}
  .sw-tfmenu-wrap{position:fixed;z-index:4200;background:#08090c;border:1px solid #1d2026;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .sw-tfmenu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:200px}
  .sw-tfi{height:30px;border-radius:7px;border:1px solid #232c38;background:#0c0d11;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
  .sw-tfi:hover{border-color:#3a4654;color:#eaf0f6}
  .sw-tfi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .sw-showme{margin:18px 14px 12px;height:38px;border-radius:8px;border:1px solid #C9A84B;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.03em;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;box-shadow:0 2px 7px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.4)}
  .sw-discov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(6,8,11,.8);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .3s ease}
  .sw-discov.on{opacity:1}
  .sw-disc-card{width:min(560px,100%);max-height:calc(100dvh - 36px);overflow:auto;box-sizing:border-box;padding:22px 24px;border-radius:16px;display:flow-root;background:linear-gradient(180deg,rgba(15,17,21,.99),rgba(9,10,13,.99));border:1px solid #5c4a1e;box-shadow:0 26px 70px rgba(0,0,0,.66),inset 0 1px 0 rgba(247,219,141,.12),0 6px 0 #352810;color:#d4dae1;font-family:'Plus Jakarta Sans',system-ui,sans-serif;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent;transform:translateY(14px);transition:transform .3s ease}
  .sw-discov.on .sw-disc-card{transform:none}
  .sw-disc-card::-webkit-scrollbar{width:8px}.sw-disc-card::-webkit-scrollbar-track{background:transparent}.sw-disc-card::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .sw-disc-fl{float:right;width:130px;height:130px;margin:0 0 8px 18px;shape-outside:margin-box;user-select:none;pointer-events:none}
  .sw-disc-fl img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 15px rgba(0,0,0,.55))}
  .sw-disc-h{font:700 16px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;color:#E8B84B;margin:0 0 10px}
  .sw-disc-card p{font-size:12.7px;line-height:1.6;color:#c4ccd4;margin:0 0 9px}
  .sw-disc-card p b{color:#eaeff4}
  .sw-disc-chk{display:flex;align-items:flex-start;gap:10px;clear:both;margin:12px 0 0;cursor:pointer;font-size:12.3px;line-height:1.5;color:#d4dae1}
  .sw-disc-chk input{flex:none;width:19px;height:19px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer}
  .sw-disc-ok{clear:both;display:block;width:100%;margin-top:16px;height:46px;border:1px solid #C9A84B;border-radius:12px;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 14px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.03em;cursor:pointer}
  .sw-disc-ok:disabled{opacity:.45;cursor:not-allowed}
  .sw-showme:hover{filter:brightness(1.07)}
  .sw-modal{position:fixed;inset:0;z-index:4300;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .sw-modal-box{width:min(560px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #1d2026;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6)}
  .sw-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #13151a;position:sticky;top:0;background:#0b0f15}
  .sw-modal-h b{font:800 17px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;letter-spacing:.02em;flex:1}
  .sw-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;cursor:pointer;font-size:16px}
  .sw-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.55}
  .sw-modal-b p{margin:0 0 10px}
  .sw-modal-b h4{margin:14px 0 7px;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#eef4fb;letter-spacing:.06em;text-transform:uppercase}
  .sw-modal-b ol{margin:0;padding:0;list-style:none;counter-reset:sm}
  .sw-modal-b ol li{counter-increment:sm;position:relative;padding:0 0 9px 30px;line-height:1.5}
  .sw-modal-b ol li::before{content:counter(sm);position:absolute;left:0;top:0;width:20px;height:20px;border-radius:6px;background:#0c0d11;border:1px solid #1d2026;color:#E8B84B;font:800 11px 'IBM Plex Mono',monospace;display:grid;place-items:center}
  .sw-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5}
  @media(max-width:820px){.sw-side{display:none}}
  `;
  document.head.appendChild(s);
}

const CHEV = '<svg class="sw-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
const IC_EXP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>';
const IC_CHK = '<svg viewBox="0 0 24 24" fill="none" stroke="#06110b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4L19 6"/></svg>';
const IC_ADD = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12h18"/><path d="M12 6v12"/></svg>';
const IC_FVG = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="8" height="5" rx="1"/><rect x="13" y="15" width="8" height="5" rx="1"/><path d="M7 9v6M17 9v6" opacity=".5"/></svg>';
const IC_POS = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16" stroke="#2ee86a"/><path d="M4 12h16"/><path d="M4 17h16" stroke="#ff5b6e"/></svg>';
const IC_HELP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>';
const IC_CLOCK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/></svg>';
const IC_BELL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';

/* ═══════════════ apertura ═══════════════ */
export async function abrirSweep() {
  if ($('sw-overlay')) return;
  estilos();
  const ov = document.createElement('div'); ov.id = 'sw-overlay';
  ov.innerHTML = `
    <div class="sw-top">
      <button class="sw-back" id="sw-back">${IC_BACK}Back</button>
      <button class="sw-ico" id="sw-help" title="How it works">${IC_HELP}</button>
      <div class="sw-sep"></div>
      <button class="sw-coin" id="sw-coin"><i id="sw-coin-lg"></i><b id="sw-coin-id">EUR/USD</b>${CHEV}</button>
      <button class="sw-tfsel" id="sw-tfsel"><b id="sw-tfsel-n">1m</b>${CHEV}</button>
      <button class="sw-ico" id="sw-tipo" title="Chart type"></button>
      <button class="sw-ico" id="sw-replay" title="Bar replay"></button>
      <div class="sw-pxbox"><b class="sw-px" id="sw-px"></b><span class="sw-chg" id="sw-chg"></span></div>
      <button class="sw-cripto" id="sw-cripto"><i id="sw-cripto-ic"></i><span id="sw-cripto-nm">BTC</span>${CHEV}</button>
      <div class="sw-spacer"></div>
      <button class="sw-ico sw-bell" id="sw-bell" title="Price-break alert (high/low on 1H-4H)">${IC_BELL}</button>
      <div class="sw-cd" id="sw-cd" title="Next candle"><span class="sw-cd-ring" id="sw-cd-ring"></span><b id="sw-cd-v">--:--</b></div>
      <button class="sw-ico" id="sw-add" title="Add high/low level (click above = red, below = green)">${IC_ADD}</button>
      <button class="sw-share" id="sw-share" title="Share signal" disabled>Signal</button>
      <button class="sw-ico" id="sw-fvg" title="Mark FVG (imbalances)">${IC_FVG}</button>
      <div class="sw-sd" id="sw-sd"><button id="sw-sd-s" title="Project 1 trade per FVG">Single</button><button id="sw-sd-d" title="Project 2 trades per FVG">Double</button></div>
      <button class="sw-ico" id="sw-pos" title="Long/short position (tap to cycle)">${IC_POS}</button>
      <button class="sw-ico ob-indbtn" id="sw-ind" data-ind title="Indicators">I</button>
      <button class="sw-ico" id="sw-clkbtn" title="Sessions & confirmations">${IC_CLOCK}</button>
      <button class="sw-ico sw-anbtn" id="sw-an" title="Analyst (Jesús)"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"></button>
      <button class="sw-ico" id="sw-exp" title="Export image">${IC_EXP}</button>
    </div>
    <div class="sw-stage">
      <div class="sw-cvwrap" id="sw-cvwrap">
        <div class="sw-cv" id="sw-cv"></div>
        <canvas class="sw-fx" id="sw-fx"></canvas>
        <canvas class="sw-cross" id="sw-cross"></canvas>
        <div class="sw-wm"><img src="${LOGO}" alt=""></div>
        <div class="sw-spin" id="sw-spin">Loading market data…</div>
      </div>
      <aside class="sw-side" id="sw-side">
        <div class="sw-view" id="sw-strat-view">
          <div class="sw-clocks">
            <div class="sw-clock" id="sw-clk-ldn"><h4>LONDON</h4><div class="sw-dial"><canvas id="sw-dial-ldn" width="128" height="128" style="width:64px;height:64px"></canvas></div><div class="sw-now" id="sw-loc-ldn">--:--</div><div class="sw-win">09:00 to 11:00</div></div>
            <div class="sw-clock" id="sw-clk-ny"><h4>NEW YORK</h4><div class="sw-dial"><canvas id="sw-dial-ny" width="128" height="128" style="width:64px;height:64px"></canvas></div><div class="sw-now" id="sw-loc-ny">--:--</div><div class="sw-win">08:00 to 10:30</div></div>
          </div>
          <div class="sw-sess out" id="sw-sess">Outside session window</div>
          <div class="sw-conf-h">CONFIRMATIONS</div>
          <ul class="sw-conf" id="sw-conf">
            <li data-k="liq"><span class="sw-tick">${IC_CHK}</span>1H liquidity marked</li>
            <li data-k="ses"><span class="sw-tick">${IC_CHK}</span>Session window</li>
            <li data-k="sweep"><span class="sw-tick">${IC_CHK}</span>Liquidity sweep</li>
            <li data-k="bos"><span class="sw-tick">${IC_CHK}</span>Change of structure</li>
            <li data-k="fvg"><span class="sw-tick">${IC_CHK}</span>Imbalance (FVG)</li>
            <li data-k="entry"><span class="sw-tick">${IC_CHK}</span>Entry 1:2</li>
            <li data-k="tp"><span class="sw-tick">${IC_CHK}</span>Take profit</li>
          </ul>
        </div>
        <div class="sw-view" id="sw-an-view" hidden>
          <div class="sw-an-top"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"><div class="sw-an-id"><b>Bot 6</b><span id="sw-an-sub">Solo apoyo · no es asesoría financiera</span></div><button class="sw-lang" id="sw-an-lang" title="Idioma / Language">EN</button></div>
          <div class="sw-an-verdict" id="sw-an-verdict">Analizando</div>
          <button class="sw-showme" id="sw-showme">Muéstrame la entrada</button>
          <div class="sw-an-text" id="sw-an-text">Abre la gráfica y el analista te acompaña en tiempo real.</div>
          <div class="sw-an-dis" id="sw-an-dis">Esto no es asesoría financiera. El analista solo te acompaña para ejecutar bien la estrategia; no garantiza ningún resultado.</div>
        </div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('sw-back').onclick = cerrar;
  // Selector de DIVISAS: el MISMO desplegable compartido (abrirSelectorPares), con la lista de divisas.
  // Re-tocar lo cierra (toggle). No se inventa ningún menú propio.
  $('sw-coin').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } const m = abrirSelectorPares($('sw-coin'), { actual: (S.slotDiv && S.slotDiv.id) || null, lista: DIVISAS, alSeleccionar: (id) => { const d = DIVISAS.find((x) => x.id === id) || DIVISAS[0]; elegir(Object.assign({}, d)); } }); try { m.querySelector('.psel-buscar') && m.querySelector('.psel-buscar').remove(); m.querySelector('.psel-filtro') && m.querySelector('.psel-filtro').remove(); } catch (_) {} };   // en divisas no hace falta buscador ni filtro "only tradeable"
  // Selector de CRIPTOS: el desplegable compartido (solo cripto). Re-tocar lo cierra.
  $('sw-cripto').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('sw-cripto'), { actual: (S.slotCri && S.slotCri.id) || null, soloCripto: true, alSeleccionar: (id, par) => elegir(par) }); };
  $('sw-tfsel').onclick = (e) => { e.stopPropagation(); menuTfs($('sw-tfsel')); };
  $('sw-an').onclick = () => { S.anOpen = true; renderSide(); renderAnalista({ typ: true }); };   // analista: muestra SIEMPRE el analista (el relojito tiene su propio botón)
  { const cb = $('sw-clkbtn'); if (cb) cb.onclick = () => { S.anOpen = false; renderSide(); }; }   // relojito: panel de relojes + confirmaciones, independiente del analista
  { const bl = $('sw-bell'); if (bl) { bl.classList.toggle('on', !!S.alertOn); bl.onclick = (e) => { e.stopPropagation(); toggleAlerta(bl); }; } }   // campana: alerta de ruptura de máx/mín (apagada por default; refleja el estado al reabrir)
  { const lb = $('sw-an-lang'); if (lb) lb.onclick = (e) => { e.stopPropagation(); S.lang = (S.lang === 'en') ? 'es' : 'en'; renderAnalista({ typ: true }); }; }
  function herrBtn(h) { const tl = S.barra && S.barra._tools; return tl ? tl.querySelector('[data-h="' + h + '"]') : null; }
  function refrescarModos() {
    const ab = $('sw-add'), pb = $('sw-pos'), c = $('sw-cv');
    const pos = (NIV.herr === 'poslarga' || NIV.herr === 'poscorta');
    if (ab) ab.classList.toggle('on', !!S.addMode);
    if (pb) { pb.classList.toggle('on', pos); pb.title = NIV.herr === 'poslarga' ? 'LONG position · tap: short' : NIV.herr === 'poscorta' ? 'SHORT position · tap: off' : 'Long/short position · tap to cycle'; }
    if (c) c.style.cursor = (S.addMode || pos) ? 'crosshair' : '';
  }
  // Añadir máx/mín (overlay propio): al activarlo, apaga cualquier herramienta de dibujo.
  { const ab = $('sw-add'); if (ab) ab.onclick = (e) => { e.stopPropagation(); S.addMode = S.addMode ? 0 : 1; if (S.addMode) { const cu = herrBtn('cursor'); if (cu && NIV.herr !== 'cursor') cu.click(); } refrescarModos(); }; }
  // Posición: acciona el poslarga/poscorta REAL de la barra (ciclo apagado -> larga -> corta -> apagado).
  // Así hereda su barra de ajustes, iluminación, borrar y cestico; no se inventa nada.
  { const pb = $('sw-pos'); if (pb) pb.onclick = (e) => { e.stopPropagation(); S.addMode = 0;
      const btn = (NIV.herr === 'poslarga') ? herrBtn('poscorta') : (NIV.herr === 'poscorta') ? herrBtn('poscorta') : herrBtn('poslarga');
      if (btn) btn.click();   // poscorta activo + click poscorta = vuelve a cursor (lo apaga)
      refrescarModos(); }; }
  { const fb = $('sw-fvg'); if (fb) { fb.classList.toggle('on', !!S.showFvg); fb.onclick = (e) => { e.stopPropagation(); S.showFvg = S.showFvg ? 0 : 1; fb.classList.toggle('on', !!S.showFvg); if (!S.showFvg) { S.modoPos = null; try { quitarAuto(); } catch (_) {} refreshSD(); } refreshToolVis(); S._lvlDirty = true; }; } }   // _lvlDirty: el analista reacciona al activar/desactivar FVG; FVG viene activado por defecto
  // Single / Double: proyecta operaciones 1:2 en los FVG. Solo funcionan con FVG activo (lo exige el toggle).
  { const ss = $('sw-sd-s'); if (ss) ss.onclick = (e) => { e.stopPropagation(); if (!S.showFvg) { flashBtn(ss, S.lang === 'es' ? 'Activa FVG' : 'Enable FVG'); return; } toggleSD('single', 1, ss); }; }
  { const sd = $('sw-sd-d'); if (sd) sd.onclick = (e) => { e.stopPropagation(); if (!S.showFvg) { flashBtn(sd, S.lang === 'es' ? 'Activa FVG' : 'Enable FVG'); return; } toggleSD('double', 2, sd); }; }
  // Share signal: exporta la gráfica con la señal (entrada/SL/TP + 1:2), igual que Reaction Zones.
  { const sb = $('sw-share'); if (sb) sb.onclick = (e) => { e.stopPropagation(); compartirSenal(); }; }
  { const hb = $('sw-help'); if (hb) hb.onclick = (e) => { e.stopPropagation(); abrirComoFunciona(); }; }
  // "How it works" guiado (26 dic): 1ª vez recorrido completo (y al entrar por primera vez tras el disclaimer); despues, la estrategia escrita.
  import(new URL('../../assets/js/tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('../../assets/js/tutor/guias/sweep.js?v=1', import.meta.url).href);
    const vivo = () => !!document.getElementById('sw-cvwrap'); const hb = $('sw-help'); if (!hb) return;
    hb.onclick = async (e) => { e.stopPropagation(); if (TU.primeraVez('sweep')) await TU.guiar({ id: 'sweep', pasos: G.pasos(), vivo }); else abrirComoFunciona(); };
    TU.autoArrancar({ id: 'sweep', pasos: G.pasos, espera: 3000, vivo });
  }).catch(() => {});   // Cómo funciona la estrategia
  { const mb = $('sw-showme'); if (mb) mb.onclick = (e) => { e.stopPropagation(); mostrarEntrada(); }; }     // el analista marca la mejor entrada
  $('sw-exp').onclick = exportar;
  window.addEventListener('resize', onResize);
  pintarCoin(); pintarSelActivo(); pintarTfs(); renderSide(); refreshToolVis();   // oculta Single/Double/Share hasta que toque mostrarlos
  tick1s();
  if (!S._clk) S._clk = setInterval(tick1s, 1000);   // tiempo real: segundero de relojes + cuenta regresiva de la vela
  await montarChart();
  NIV.seccion = 'sweep';
  try { S.barra = montarBarra($('sw-cvwrap')); } catch (_) { S.barra = null; }   // barra de dibujo compartida (desplegable, como en Catalyst)
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}   // arranca SIN herramienta: evita que al reentrar siga colocando posiciones
  try { S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('sw-cvwrap'), el: $('sw-ind'), lang: () => S.lang, maxOsc: 2, hoverClic: true, getVelas: () => (S.velas || []).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), estado: S._capaEst }); } catch (_) { S._capa = null; }   // MISMA capa de indicadores que Orderblock (hasta 2 osciladores en paneles separados)
  try { const est = await import('./estrategia.js?v=20'); est.iniciar({ S, registrar: registrarEstrategia, marcar: marcarConfirmacion, reset: resetConfirmaciones, analista, enSesion }); } catch (_) {}
  S._raf = requestAnimationFrame(rafLoop);
  cargar();
  if (!discSweepOK()) mostrarDiscSweep();   // disclaimer de entrada (una vez por navegador), misma dinámica de la plataforma
}

/* ── Disclaimer de Sweep: misma dinámica que el de la plataforma (imagen flotada arriba a la derecha + texto
   que la rodea, casilla y Aceptar). Exonera a DecFreedom. Una vez por navegador. Bilingüe según el idioma de
   la sección (botón EN/ES arriba a la derecha). Reusa las clases .an-modal/.an-disc-* del shell de análisis. ── */
function remontarCapa() {   // la capa de indicadores cuelga de la serie: al cambiar el tipo de vela se vuelve a montar con su estado
  let est = null; try { est = S._capa && S._capa.estado && S._capa.estado(); if (S._capa) S._capa.destruir(); } catch (_) {} S._capa = null;
  try { S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('sw-cvwrap'), el: $('sw-ind'), lang: () => S.lang, maxOsc: 2, hoverClic: true, getVelas: () => (S.velas || []).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), estado: est || S._capaEst }); } catch (_) {}
}
function discSweepOK() { try { return localStorage.getItem('sweep_disc_ok') === '1'; } catch (_) { return false; } }
function mostrarDiscSweep() {
  const host = $('sw-overlay') || document.body;
  if (host.querySelector('#sw-disc')) return;
  const es = discEs(false);
  const T = es ? {
    p1: 'DecFreedom ofrece herramientas de análisis, indicadores y estrategias solo con fines informativos y educativos. Nada de esto es asesoría financiera, de inversión, legal ni fiscal, y no garantizamos ningún resultado, beneficio ni rendimiento. Operar conlleva un riesgo alto y puedes perder parte o todo tu capital.',
    p2: 'Cada análisis, interpretación y decisión es TUYA, y solo tú eres responsable de ella. El analista y los indicadores solo acompañan tu propio análisis: nunca te dicen qué comprar o vender ni garantizan beneficio alguno.',
    p3: 'En la máxima medida que permita la ley, DecFreedom, sus dueños y afiliados no se hacen responsables de ninguna pérdida o daño derivado del uso de la plataforma. Al continuar aceptas este aviso y los Términos y Condiciones.',
    chk: 'He leído y acepto este aviso y los Términos y Condiciones. Entiendo que estas herramientas no garantizan ningún resultado y que las uso bajo mi entera responsabilidad.',
    ok: 'Aceptar'
  } : {
    p1: 'DecFreedom provides analytical tools, indicators and strategies for informational and educational purposes only. Nothing here is financial, investment, legal or tax advice, and we do not guarantee any result, profit or performance. Trading carries substantial risk and you may lose part or all of your capital.',
    p2: 'Every analysis, interpretation and decision is YOURS, and you alone are responsible for it. The analyst and the indicators only support your own analysis: they never tell you what to buy or sell and guarantee no profit whatsoever.',
    p3: 'To the maximum extent permitted by law, DecFreedom, its owners and affiliates accept no liability for any loss or damage arising from the use of the platform. By continuing you accept this notice and the Terms and Conditions.',
    chk: 'I have read and I accept this notice and the Terms and Conditions. I understand these tools do not guarantee any result and that I use them entirely at my own risk.',
    ok: 'Accept'
  };
  const m = document.createElement('div'); m.className = 'sw-discov'; m.id = 'sw-disc';
  m.innerHTML = `
    <div class="sw-disc-card">
      <img class="sw-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'">
      <div class="sw-disc-h">${es ? 'Aviso importante' : 'Important notice'}</div>
      <p>${T.p1}</p>
      <p>${T.p2}</p>
      <p>${T.p3}</p>
      <label class="sw-disc-chk"><input type="checkbox" id="sw-disc-agree"><span>${T.chk}</span></label>
      <button class="sw-disc-ok" id="sw-disc-ok" disabled>${T.ok}</button>
    </div>`;
  host.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  botonIdiomaDisc(m.querySelector('.sw-disc-card'), es, () => { m.remove(); mostrarDiscSweep(); });
  m.onclick = (e) => { if (e.target === m) { e.preventDefault(); e.stopPropagation(); } };   // tocar fuera NO cierra (bloqueante)
  const chk = m.querySelector('#sw-disc-agree'), ok = m.querySelector('#sw-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) { ok.removeAttribute('disabled'); ok.style.opacity = ''; ok.style.cursor = ''; } else { ok.setAttribute('disabled', ''); ok.style.opacity = '.45'; ok.style.cursor = 'not-allowed'; } });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('sweep_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}

function cerrar() {
  cerrarStream(); try { S._rep && S._rep.destruir(); } catch (_) {} S._rep = null;
  try { cerrarBarraNivel(); } catch (_) {} try { cerrarComoFunciona(); } catch (_) {} S.nivSel = null; S.showMe = null; S._smAnim = null;
  try { clearInterval(S._timer); } catch (_) {} S._timer = null;
  try { clearInterval(S._clk); } catch (_) {} S._clk = null;
  try { clearInterval(S._anTyp); } catch (_) {} S._anTyp = null;
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { if (S._capa) { try { S._capaEst = S._capa.estado && S._capa.estado(); } catch (_) {} S._capa.destruir && S._capa.destruir(); } } catch (_) {} S._capa = null;
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}   // suelta la herramienta: al reentrar no sigue colocando posiciones
  try { S.barra && S.barra.desmontar && S.barra.desmontar(); } catch (_) {} S.barra = null;
  try { S.chart && S.chart.remove(); } catch (_) {} S.chart = null;
  window.removeEventListener('resize', onResize);
  try { const st = document.getElementById('sw-alert-stack'); if (st) st.remove(); } catch (_) {}   // quita toasts de alerta al salir
  const ov = $('sw-overlay'); if (ov) ov.remove();
}

/* ═══════════════ gráfica ═══════════════ */
async function montarChart() {
  const LC = await lib(); S.LC = LC;
  const chart = LC.createChart($('sw-cv'), {
    autoSize: true, localization: { locale: 'en' },
    layout: { background: { type: 'solid', color: '#05070a' }, textColor: '#8b95a1', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, attributionLogo: false },
    grid: { vertLines: { color: 'rgba(255,255,255,.028)' }, horzLines: { color: 'rgba(255,255,255,.028)' } },
    rightPriceScale: { borderColor: '#222b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#222b35', timeVisible: true, secondsVisible: false, rightOffset: 4, barSpacing: 7, minBarSpacing: 0.5 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart; aplicarEjeLC(chart);
  S.serie = serieVirtual({ clave: 'sweep', chart, LC, opciones: { priceLineVisible: true, lastValueVisible: true }, onCambio: () => remontarCapa() });   // serie "virtual": velas, huecas, barras, línea… (botón de las velitas)
  botonTipo($('sw-tipo'), { clave: 'sweep', serie: S.serie, es: () => S.lang === 'es' });
  if (!S._velasFull) S._velasFull = velasConReplay(S, () => S._rep);   // durante el replay, S.velas = solo las velas visibles (indicadores y estrategia reaccionan solos)
  S._rep = crearReplay({ host: $('sw-cvwrap'), chart, boton: $('sw-replay'), es: () => S.lang === 'es', getVelas: () => S._velasFull(),
    aplicar: (vis, viva) => { try { S.serie.setData(vis); if (viva) S.serie.update(viva); } catch (_) {} try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} pintarPrecio(); },
    vivo: (c) => { try { S.serie.update(c); } catch (_) {} pintarPrecio(); },
    alSalir: () => { try { S.serie.setData(S._velasFull()); } catch (_) {} try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} try { S.chart.timeScale().scrollToRealTime(); } catch (_) {} pintarPrecio(); cargar(true); } });
  try { S._aj = montarAjustes({ host: $('sw-cv'), getChart: () => S.chart, getSeries: () => [S.serie], caps: { cursor: false } }); } catch (_) {}
  const wrap = $('sw-cvwrap'), cvEl = $('sw-cv');
  wrap.addEventListener('mousemove', (e) => {
    // Reveal de la barra de herramientas: al acercar el cursor al borde IZQUIERDO se despliega; al alejarse,
    // se vuelve a ocultar (igual dinámica que el resto de secciones). El canvas de la barra no recibe el ratón
    // en modo cursor, así que el despliegue lo dispara ESTE handler del contenedor.
    try {
      const tl = S.barra && S.barra._tools;
      if (tl) {
        const rr0 = wrap.getBoundingClientRect(), lx0 = e.clientX - rr0.left;
        if (lx0 < 26) { clearTimeout(S._barHide); S._barHide = null; tl.classList.add('abierta'); }
        else if (lx0 > 112 && !S._barHide) { S._barHide = setTimeout(() => { S._barHide = null; if (NIV.herr === 'cursor' && !(tl.dataset && tl.dataset.pop)) tl.classList.remove('abierta'); }, 450); }
      }
    } catch (_) {}
    // con una herramienta de dibujo activa (o sobre la barra), manda la barra: no se pinta la cruceta
    if ((NIV.herr && NIV.herr !== 'cursor') || (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-pop,.nv-topbar,.nv-tools-tab'))) { S._cursor = null; dibujarCruz(); return; }
    if (S._drag) return;   // arrastrando una etiqueta: el movimiento lo maneja el arrastre, no la cruceta
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (S.addMode) { cvEl.style.cursor = 'crosshair'; S._cursor = { x, y }; dibujarCruz(); return; }   // modo añadir: apuntar
    if (!S._drag && nivelEnPunto(x, y)) { cvEl.style.cursor = 'grab'; S._cursor = { x, y }; dibujarCruz(); return; }   // sobre una etiqueta: manito para arrastrar
    if (!S._drag && S._capa && S._capa.lineaEn && S._capa.lineaEn(x, y)) { cvEl.style.cursor = 'pointer'; S._cursor = { x, y }; dibujarCruz(); return; }   // sobre la LÍNEA de un indicador: manita (clic abre su barra)
    S._cursor = { x, y };
    let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
    let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
    const cur = cursorDeEje(x, y, { x1, y1: wrap.clientHeight - tsH, yTime: wrap.clientHeight - tsH });
    cvEl.style.cursor = (cur === 'crosshair') ? '' : cur;
    dibujarCruz();
  });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; dibujarCruz(); });
  engancharEdicion(wrap, cvEl);
}

/* ═══════════════ edición de niveles: arrastrar etiquetas + añadir zonas ═══════════════ */
function nivelEnPunto(x, y) {
  const hits = S._lvlHit || [];
  for (let i = hits.length - 1; i >= 0; i--) { const r = hits[i].rect; if (x >= r.x - 4 && x <= r.x + r.w + 4 && y >= r.y - 4 && y <= r.y + r.h + 4) return hits[i]; }
  return null;
}
function precioEn(y) { try { const p = S.serie.coordinateToPrice(y); return (p == null) ? null : p; } catch (_) { return null; } }
function tiempoEn(x) { try { const ts = S.chart.timeScale(); const lg = ts.coordinateToLogical(x); if (lg == null) return null; const v = S.velas || []; const i = Math.max(0, Math.min(v.length - 1, Math.round(lg))); return v[i] ? v[i].time : null; } catch (_) { return null; } }
function aplicarNivel(kind, price, time) {
  if (price == null || !kind) return;
  if (kind === 'hi' || kind === 'lo') { const prev = S.nivOver[kind] || {}; S.nivOver[kind] = { price, time: (time != null) ? time : prev.time }; }
  else { const c = (S.nivCustom || []).find((x) => x.id === kind); if (c) { c.price = price; if (time != null) c.time = time; const last = (S.velas && S.velas.length) ? S.velas[S.velas.length - 1].close : price; c.color = (price < last) ? '#2ee86a' : '#ff5b6e'; } }   // color automático: debajo del precio verde, encima rojo (se actualiza al arrastrar)
  S._lvlDirty = true;   // la estrategia recalcula sin esperar velas nuevas
}
function engancharEdicion(wrap, cvEl) {
  wrap.addEventListener('mousedown', (e) => {
    // NO estorbar a la barra de dibujo, sus menús/ajustes, los indicadores ni la barra de ajustes del nivel.
    if (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-topbar,.nv-pop,.nv-pop-menu,.nv-tools-tab,.mc-modal,.mc-leg,.mc-legpop,.mc-oscleg,.mc-chip,.sw-lvlbar,.sw-lvlpop')) return;
    if (NIV.herr && NIV.herr !== 'cursor') return;   // con herramienta de dibujo activa, manda la barra
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (S.addMode) {   // añadir un nivel de liquidez CLÁSICO (misma línea + etiqueta de los detectados), NO una línea de dos puntas
      const price = precioEn(y), v = S.velas; if (price == null || !v || !v.length) return;
      const below = price < v[v.length - 1].close;
      const tSec = tiempoEn(x) || v[v.length - 1].time;
      const id = 'c' + (++S._nivId);
      S.nivCustom = S.nivCustom || [];
      S.nivCustom.push({ id, price, time: tSec, color: below ? '#2ee86a' : '#ff5b6e', grosor: 1.4, anim: 1 });   // debajo verde, encima rojo
      S.nivSel = id; S.addMode = 0; S._lvlDirty = true;
      const ab = $('sw-add'); if (ab) ab.classList.remove('on'); if (cvEl) cvEl.style.cursor = '';   // añade UNO y apaga el modo (no spamea)
      mostrarBarraNivel();   // al crearlo, sale su barra de ajustes
      e.preventDefault(); e.stopPropagation(); return;
    }
    const hit = nivelEnPunto(x, y);
    if (!hit) {
      if (S._capa && S._capa.lineaEn) { const lid = S._capa.lineaEn(x, y); if (lid) { e.preventDefault(); e.stopPropagation(); try { S._capa.abrirLinea(lid); } catch (_) {} return; } }   // clic sobre la línea de un indicador: abre su barra de ajustes (como el chip)
      if (S.nivSel) { S.nivSel = null; cerrarBarraNivel(); S._lvlDirty = true; } return;   // clic en vacío: deselecciona y cierra la barra
    }
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, sy = e.clientY; let moved = false;
    S._drag = { kind: hit.kind }; if (cvEl) cvEl.style.cursor = 'grabbing';
    const mv = (ev) => { if (!moved && Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 3) moved = true; if (!moved) return; const r2 = wrap.getBoundingClientRect(); aplicarNivel(hit.kind, precioEn(ev.clientY - r2.top), tiempoEn(ev.clientX - r2.left)); };
    const up = () => {
      S._drag = null; if (cvEl) cvEl.style.cursor = '';
      window.removeEventListener('mousemove', mv, true); window.removeEventListener('mouseup', up, true);
      if (!moved) { S.nivSel = hit.kind; S._lvlDirty = true; mostrarBarraNivel(); }   // fue un CLIC: selecciona y abre su barra de ajustes
      else if (S.nivSel) mostrarBarraNivel();                                           // tras arrastrar, reubica la barra
    };
    window.addEventListener('mousemove', mv, true); window.addEventListener('mouseup', up, true);
  }, true);   // CAPTURA: intercepta antes de que lightweight-charts inicie el pan
}

/* ── Barra de ajustes del nivel (color, grosor, animación, borrar): aparece al tocar un máx/mín. ── */
function _nivObj(kind) {
  if (kind === 'hi' || kind === 'lo') { S.nivEstilo = S.nivEstilo || {}; return S.nivEstilo[kind] || (S.nivEstilo[kind] = { color: kind === 'hi' ? '#ff5b6e' : '#2ee86a', grosor: 1.4, anim: 1 }); }
  return (S.nivCustom || []).find((x) => x.id === kind) || null;
}
function cerrarBarraNivel() { const b = $('sw-lvlbar'); if (b) b.remove(); const p = $('sw-lvlpop'); if (p) p.remove(); }
function posBarraNivel() {
  const bar = $('sw-lvlbar'), wrap = $('sw-cvwrap'); if (!bar || !wrap || !S.nivSel) return;
  const hit = (S._lvlHit || []).find((h) => h.kind === S.nivSel); if (!hit) return;
  const bw = bar.offsetWidth || 190, bh = bar.offsetHeight || 34;
  let bx = Math.max(6, Math.min(wrap.clientWidth - bw - 6, hit.rect.x));
  let by = hit.rect.y - bh - 8; if (by < 6) by = hit.rect.y + hit.rect.h + 8;
  bar.style.left = bx + 'px'; bar.style.top = by + 'px';
}
function mostrarBarraNivel() {
  cerrarBarraNivel();
  const kind = S.nivSel; if (!kind) return;
  const obj = _nivObj(kind); if (!obj) return;
  const wrap = $('sw-cvwrap'); if (!wrap) return;
  const esAuto = (kind === 'hi' || kind === 'lo');
  const bar = document.createElement('div'); bar.className = 'sw-lvlbar'; bar.id = 'sw-lvlbar';
  bar.innerHTML =
    `<button class="sw-lb-b sw-lb-color" data-a="color" title="Color"><span class="sw-lb-sw" style="background:${obj.color}"></span></button>` +
    `<span class="sw-lb-sep"></span>` +
    [1, 2, 3, 4].map((w) => `<button class="sw-lb-b sw-lb-gr${(Math.round(obj.grosor) === w) ? ' on' : ''}" data-gr="${w}"><i style="height:${w + 1}px"></i></button>`).join('') +
    `<span class="sw-lb-sep"></span>` +
    `<button class="sw-lb-b${obj.anim ? ' on' : ''}" data-a="anim" title="Animation">~</button>` +
    `<span class="sw-lb-sep"></span>` +
    `<button class="sw-lb-b sw-lb-del" data-a="del" title="${esAuto ? 'Hide level' : 'Delete level'}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>`;
  wrap.appendChild(bar);
  posBarraNivel();
  bar.addEventListener('mousedown', (e) => e.stopPropagation());
  bar.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation();
    if (b.dataset.gr) { obj.grosor = +b.dataset.gr; S._lvlDirty = true; mostrarBarraNivel(); return; }
    const a = b.dataset.a;
    if (a === 'anim') { obj.anim = obj.anim ? 0 : 1; S._lvlDirty = true; mostrarBarraNivel(); return; }
    if (a === 'del') {
      if (esAuto) { S.nivHide = S.nivHide || {}; S.nivHide[kind] = true; } else { S.nivCustom = (S.nivCustom || []).filter((x) => x.id !== kind); }
      S.nivSel = null; S._lvlDirty = true; cerrarBarraNivel(); return;
    }
    if (a === 'color') { colorPopNivel(b, obj); return; }
  });
}
function colorPopNivel(anchor, obj) {
  const old = $('sw-lvlpop'); if (old) { old.remove(); return; }
  const cols = ['#ff5b6e', '#2ee86a', '#E8B84B', '#22d3ee', '#a78bfa', '#ffffff'];
  const wrap = $('sw-cvwrap'); const pop = document.createElement('div'); pop.className = 'sw-lvlpop'; pop.id = 'sw-lvlpop';
  pop.innerHTML = cols.map((c) => `<button data-c="${c}" style="background:${c}"></button>`).join('');
  wrap.appendChild(pop);
  const ar = anchor.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
  pop.style.left = Math.max(6, ar.left - wr.left) + 'px'; pop.style.top = (ar.bottom - wr.top + 5) + 'px';
  pop.addEventListener('mousedown', (e) => e.stopPropagation());
  pop.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (!b) return; e.stopPropagation(); obj.color = b.dataset.c; S._lvlDirty = true; pop.remove(); mostrarBarraNivel(); });
}

/* ═══════════════ Cómo funciona (explicación de la estrategia, estilo Liquidity Pools) ═══════════════ */
function cerrarComoFunciona() { const m = $('sw-modal'); if (m) m.remove(); }
function abrirComoFunciona() {
  cerrarComoFunciona();
  const es = (S.lang === 'es');   // el "how it works" sigue el idioma de la sección (su botón), no el del disclaimer
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">Sweep Reversal</b> es una estrategia de reversión que aprovecha la <b>caza de liquidez</b>: el precio barre un máximo o mínimo importante, atrapa a los que entraron tarde y revierte. La entrada se afina con un <b>FVG</b> (desequilibrio de 3 velas) y un objetivo <b>1:2</b>.</p>
    <h4>Cuándo usarla</h4>
    <p>Funciona mejor en la sesión de <b>Londres (09:00 a 11:00)</b> o <b>Nueva York (08:00 a 10:30)</b>, cuando hay liquidez real. Los relojes del panel te avisan cuando estás en ventana.</p>
    <h4>Con qué</h4>
    <p>Está calibrada para <b>EUR/USD</b>. Puedes aplicarla en criptomonedas u otras divisas, pero se <b>recomienda EUR/USD</b>; fuera de ahí la probabilidad baja.</p>
    <h4>Pasos</h4>
    <ol>
      <li>En <b>1H a 4H</b> deja que se marquen el máximo y el mínimo del rango (tu liquidez). Se mantienen al bajar de temporalidad.</li>
      <li>Espera a que el precio <b>barra</b> uno de esos niveles (lo atraviese) y <b>cierre de vuelta dentro</b> del rango: ese es el rechazo.</li>
      <li>Baja a <b>15m (5m en cripto)</b>, activa <b>FVG</b> y mira el desequilibrio que dejó el movimiento.</li>
      <li>Entra en el retroceso al FVG. <b>Stop</b> al otro lado del nivel barrido; <b>objetivo 1:2</b> (ganas el doble de lo que arriesgas).</li>
    </ol>
    <h4>Elegir un buen FVG</h4>
    <p>Si decides tomar un FVG por tu cuenta, fíjate en la <b>vela que lo creó</b>: debe ser una <b>vela fuerte, con buen cuerpo</b>, no una velita pequeña (y tampoco una exageradamente gigante). Los FVG que deja una vela con cuerpo grande tienen <b>más probabilidad y mayor porcentaje de éxito</b>.</p>
    <div class="sw-modal-dis">Esto no es asesoría financiera y no garantiza ningún beneficio. Si te sales de la estrategia (otra temporalidad, otro activo o forzar entradas) es bajo tu responsabilidad. Arriesga solo lo que estés dispuesto a perder.</div>`
  : `
    <p><b style="color:#eef4fb">Sweep Reversal</b> is a reversal strategy that exploits the <b>liquidity grab</b>: price sweeps a key high or low, traps late entries and reverses. The entry is refined with an <b>FVG</b> (3-candle imbalance) and a <b>1:2</b> target.</p>
    <h4>When to use it</h4>
    <p>It works best during the <b>London (09:00 to 11:00)</b> or <b>New York (08:00 to 10:30)</b> session, when there is real liquidity. The panel clocks tell you when you are in window.</p>
    <h4>What to use it on</h4>
    <p>It is tuned for <b>EUR/USD</b>. You can apply it to crypto or other currencies, but <b>EUR/USD is recommended</b>; elsewhere the odds drop.</p>
    <h4>Steps</h4>
    <ol>
      <li>On <b>1H to 4H</b> let the range high and low get marked (your liquidity). They stay when you drop timeframe.</li>
      <li>Wait for price to <b>sweep</b> one of those levels and <b>close back inside</b> the range: that is the rejection.</li>
      <li>Drop to <b>15m (5m on crypto)</b>, turn on <b>FVG</b> and read the imbalance the move left.</li>
      <li>Enter on the retrace into the FVG. <b>Stop</b> beyond the swept level; <b>1:2 target</b> (twice what you risk).</li>
    </ol>
    <h4>Picking a good FVG</h4>
    <p>If you choose to take an FVG on your own, look at the <b>candle that created it</b>: it should be a <b>strong candle with a solid body</b>, not a tiny one (and not a wildly huge one either). FVGs left by a candle with a big body have a <b>higher probability and success rate</b>.</p>
    <div class="sw-modal-dis">This is not financial advice and guarantees no profit. Going off-strategy (another timeframe, another asset, forcing entries) is your responsibility. Risk only what you can afford to lose.</div>`;
  const ov = document.createElement('div'); ov.className = 'sw-modal'; ov.id = 'sw-modal';
  ov.innerHTML = `<div class="sw-modal-box"><div class="sw-modal-h"><b>Sweep Reversal · ${es ? 'cómo funciona' : 'how it works'}</b><button class="sw-modal-x" id="sw-modal-x">✕</button></div><div class="sw-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov);
  try { botonIdiomaDisc(ov.querySelector('.sw-modal-box'), es, () => { cerrarComoFunciona(); abrirComoFunciona(); }, { alx: true }); } catch (_) {}
  ov.addEventListener('click', (e) => { if (e.target === ov) cerrarComoFunciona(); });
  const x = $('sw-modal-x'); if (x) x.onclick = cerrarComoFunciona;
}

/* ═══════════════ "Muéstrame": el analista marca la MEJOR entrada (1 sola) y la señala con una flecha
   animada reciclada de Catalyst (pasoSenal). Activa FVG + Single con una entrada a favor de la tendencia. ═══ */
function mostrarEntrada() {
  const v = S.velas; if (!v || v.length < 6) return;
  if (!S.anOpen) { S.anOpen = true; renderSide(); }
  S.showFvg = 1; { const fb = $('sw-fvg'); if (fb) fb.classList.add('on'); }
  // ¿Ya marqué una entrada y el usuario la movió a mano? Si la entrada que dejó sigue dentro o pegada a ALGÚN
  // FVG (aunque sea otro más grueso al que la llevó), la RESPETO ahí y le apunto AHÍ. Solo recalibro si la
  // tiró lejos de todos los FVG. Así, si él prefiere un FVG más grueso, se lo respeto.
  const prev = (NIV.dibujos || []).find((d) => d._showMe);
  if (prev && prev.pts && prev.pts[0]) {
    const entry = prev.pts[0].p;
    let fvgNow = null; try { fvgNow = S._fvgFn ? S._fvgFn(v) : null; } catch (_) {}
    const zonas = fvgNow ? [].concat(fvgNow.bull || [], fvgNow.bear || []) : [];
    const gb0 = geoBar(), vr0 = (gb0 && gb0.pMax > gb0.pMin) ? (gb0.pMax - gb0.pMin) : Math.abs(v[v.length - 1].close) * 0.02;
    const zOk = zonas.find((z) => { const slack = Math.max(z.top - z.bottom, vr0 * 0.06); return entry >= z.bottom - slack && entry <= z.top + slack; });
    if (zOk) {
      S.showMe = { zone: { bottom: zOk.bottom, top: zOk.top, time: zOk.time }, long: prev.tipo === 'poslarga' }; S._smAnim = null; refreshToolVis();
      const largoR = prev.tipo === 'poslarga';
      const esR = { v: largoR ? 'Entrada larga (tu sitio)' : 'Entrada corta (tu sitio)', lead: 'Respeto donde pusiste la entrada: sigue dentro de un FVG válido. La flecha te la vuelve a señalar AHÍ. Deja el stop al otro lado del FVG y el objetivo a 1:2.', steps: ['Entra en ' + fmtPrecio(entry) + ' (donde la dejaste).', 'Stop un poco por ' + (largoR ? 'debajo' : 'encima') + ' del FVG.', 'Take profit a 1:2 (el doble de lo que arriesgas).'], risk: 'Arriesga solo lo que estés dispuesto a perder. No te garantizo ningún beneficio.' };
      const enR = { v: largoR ? 'Long entry (your spot)' : 'Short entry (your spot)', lead: 'I am keeping the entry where you placed it: it is still inside a valid FVG. The arrow points there again. Keep the stop on the other side of the FVG and target at 1:2.', steps: ['Enter at ' + fmtPrecio(entry) + ' (where you left it).', 'Stop a little ' + (largoR ? 'below' : 'above') + ' the FVG.', 'Take profit at 1:2 (twice what you risk).'], risk: 'Risk only what you can afford to lose. I do not guarantee any profit.' };
      S._anData = { es: esR, en: enR }; S._anV = null; renderAnalista({ typ: true }); return;
    }
  }
  quitarAuto();
  let fvg = null; try { fvg = S._fvgFn ? S._fvgFn(v) : null; } catch (_) {}
  const last = v[v.length - 1].close, tend = S._tend || 'lateral', cand = [];
  const add = (z, tipo) => { const entry = tipo === 'poslarga' ? z.top : z.bottom; cand.push({ z, tipo, entry, size: Math.abs(z.top - z.bottom), dist: Math.abs(last - entry) }); };
  if (fvg) {
    if (tend !== 'bajista') (fvg.bull || []).forEach((z) => add(z, 'poslarga'));   // a favor de la tendencia
    if (tend !== 'alcista') (fvg.bear || []).forEach((z) => add(z, 'poscorta'));
    if (!cand.length) { (fvg.bull || []).forEach((z) => add(z, 'poslarga')); (fvg.bear || []).forEach((z) => add(z, 'poscorta')); }
  }
  refreshToolVis();
  if (!cand.length) {   // no hay FVG operable ahora
    const es = { v: 'Sin entrada clara', lead: 'Ahora mismo no hay un FVG claro para entrar. Espera a que se forme un desequilibrio a favor de la tendencia y te lo marco.', steps: [], risk: 'No fuerces entradas: sin desequilibrio no hay ventaja.' };
    const en = { v: 'No clear entry', lead: 'There is no clear FVG to enter right now. Wait for an imbalance with the trend and I will mark it.', steps: [], risk: 'Do not force entries: no imbalance, no edge.' };
    S._anData = { es, en }; S._anV = null; renderAnalista({ typ: true }); return;
  }
  const gb = geoBar(), vr = (gb && gb.pMax > gb.pMin) ? (gb.pMax - gb.pMin) : Math.abs(last) * 0.02;
  // Preferir FVG GRUESOS (mejor oportunidad), NO el más finito por estar cerca. Fuera los muy finos (ruido);
  // entre el resto gana el más grueso, penalizando solo un poco la distancia al precio.
  const minTh = vr * 0.012;
  let pool = cand.filter((c) => c.size >= minTh);
  if (!pool.length) pool = cand.slice();   // si TODOS son finos, no dejamos al usuario sin entrada
  pool.sort((a, b) => (b.size - b.dist * 0.2) - (a.size - a.dist * 0.2));   // el grosor manda; la distancia penaliza poco
  const best = pool[0];
  const d = Math.max(best.size, vr * 0.07), barMs = _barMs();
  const t0 = (v[v.length - 1].time * 1000) - barMs * 18;   // ancla la posición en la zona RECIENTE/visible (no pegada a la izquierda)
  const posSM = _mkPos(best.tipo, best.entry, d, t0, barMs, 16); posSM._showMe = true;   // la flecha SIGUE a esta posición si la arrastras
  NIV.dibujos = NIV.dibujos || []; NIV.dibujos.push(posSM); try { guardarDib(); } catch (_) {}
  S.modoPos = 'single'; refreshSD(); refreshToolVis();
  S.showMe = { zone: { bottom: best.z.bottom, top: best.z.top, time: best.z.time }, long: best.tipo === 'poslarga' }; S._smAnim = null;   // guarda el FVG (para respetar tu arrastre) y dispara la flecha
  const largo = best.tipo === 'poslarga';
  const es = { v: largo ? 'Entrada larga marcada' : 'Entrada corta marcada', lead: 'Te marqué la mejor entrada ' + (largo ? 'LARGA' : 'CORTA') + ' a favor de la tendencia. Sigue la flecha hasta el FVG: pon tu entrada ahí, el stop al otro lado del FVG y el objetivo a 1:2.', steps: ['Entra en ' + fmtPrecio(best.entry) + ' (el borde del FVG).', 'Stop un poco por ' + (largo ? 'debajo' : 'encima') + ' del FVG.', 'Take profit a 1:2 (el doble de lo que arriesgas).'], risk: 'Arriesga solo lo que estés dispuesto a perder. No te garantizo ningún beneficio.' };
  const en = { v: largo ? 'Long entry marked' : 'Short entry marked', lead: 'I marked the best ' + (largo ? 'LONG' : 'SHORT') + ' entry with the trend. Follow the arrow to the FVG: put your entry there, the stop on the other side of the FVG and target at 1:2.', steps: ['Enter at ' + fmtPrecio(best.entry) + ' (the FVG edge).', 'Stop a little ' + (largo ? 'below' : 'above') + ' the FVG.', 'Take profit at 1:2 (twice what you risk).'], risk: 'Risk only what you can afford to lose. I do not guarantee any profit.' };
  S._anData = { es, en }; S._anV = null; renderAnalista({ typ: true });
}
/* Flecha animada que apunta a la entrada marcada (reciclada de "Point to the entry" de Catalyst). */
function dibujarFlechaEntrada(g, W, H) {
  if (!S.showMe) return;
  const pos = (NIV.dibujos || []).find((d) => d._showMe);
  if (!pos || !pos.pts || !pos.pts[0]) { S.showMe = null; S._smAnim = null; return; }   // la borraste: la flecha deja de apuntar
  const smLong = pos.tipo === 'poslarga';
  const smTime = Math.floor(pos.pts[0].t / 1000), smPrice = pos.pts[0].p;   // entrada ACTUAL: la flecha SIGUE a la posición si la arrastras
  let cx, cy; try { cx = S.chart.timeScale().timeToCoordinate(smTime); cy = S.serie.priceToCoordinate(smPrice); } catch (_) { return; }
  if (cx == null || cy == null) return;
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const DUR = { in: 520, hold: 2600, out: 420, gap: 1100 }, ease = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  let A = S._smAnim; if (!A) A = S._smAnim = { fase: 'in', t0: now, veces: 0 };
  let el = now - A.t0, guard = 0;
  // Apunta 10 veces (10 "toques") al lugar de entrada y se quita. Se reactiva al volver a tocar "Muéstrame".
  while (A.fase !== 'done' && el >= DUR[A.fase] && guard++ < 12) { el -= DUR[A.fase]; if (A.fase === 'in') A.fase = 'hold'; else if (A.fase === 'hold') A.fase = 'out'; else if (A.fase === 'out') { A.veces++; A.fase = A.veces >= 10 ? 'done' : 'gap'; } else A.fase = 'in'; A.t0 = now - el; }
  if (A.fase === 'done') { S.showMe = null; S._smAnim = null; return; }   // 10 toques dados: la flecha descansa (el usuario la reactiva con Muéstrame)
  if (A.fase === 'gap') return;
  const fromRight = cx < W * 0.6;
  const s0 = { x: Math.max(16, Math.min(W - 16, cx + (fromRight ? 155 : -155))), y: Math.max(14, cy - 118) };
  const ang = Math.atan2(s0.y - cy, s0.x - cx);
  const e = { x: cx + Math.cos(ang) * 26, y: cy + Math.sin(ang) * 26 };
  const ctl = { x: (s0.x + e.x) / 2 + (fromRight ? 38 : -38), y: Math.min(s0.y, e.y) - 34 };
  const B = (t) => ({ x: (1 - t) * (1 - t) * s0.x + 2 * (1 - t) * t * ctl.x + t * t * e.x, y: (1 - t) * (1 - t) * s0.y + 2 * (1 - t) * t * ctl.y + t * t * e.y });
  let p = 1, alpha = 1;
  if (A.fase === 'in') { p = ease(el / DUR.in); alpha = Math.min(1, el / 150); } else if (A.fase === 'out') { alpha = 1 - ease(el / DUR.out); }
  const rgb = smLong ? '46,232,106' : '255,91,110';
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = `rgba(${rgb},${(0.92 * alpha).toFixed(3)})`; g.lineWidth = 2.4; g.shadowColor = `rgba(${rgb},${(0.6 * alpha).toFixed(3)})`; g.shadowBlur = 9;
  g.beginPath(); const q0 = B(0); g.moveTo(q0.x, q0.y); const NN = 26; for (let i = 1; i <= NN; i++) { const q = B((i / NN) * p); g.lineTo(q.x, q.y); } g.stroke(); g.shadowBlur = 0;
  const head = B(p);
  if (p > 0.82) {
    const dd = Math.atan2(cy - head.y, cx - head.x);
    g.save(); g.translate(head.x, head.y); g.rotate(dd); g.fillStyle = `rgba(${rgb},${alpha.toFixed(3)})`; g.beginPath(); g.moveTo(7, 0); g.lineTo(-6, -5); g.lineTo(-6, 5); g.closePath(); g.fill(); g.restore();
    if (A.fase === 'hold') { const ph = (el % 660) / 660, r = 5 + ph * 17; g.strokeStyle = `rgba(${rgb},${((1 - ph) * alpha).toFixed(3)})`; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
  }
  g.restore();
}

function dibujarCruz() {
  const cross = $('sw-cross'), wrap = $('sw-cvwrap'); if (!cross || !wrap || !S.chart || !S.serie) return;
  let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
  let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const W = wrap.clientWidth, H = wrap.clientHeight, ts = S.chart.timeScale();
  pintarCruceta(cross, wrap, {
    x1, y1: H - tsH, mDer: Math.max(44, W - x1), yTime: H - tsH,
    priceAt: (cy) => { try { const p = S.serie.coordinateToPrice(cy); return p == null ? null : p; } catch (_) { return null; } },
    timeAt: (cx) => { try { const lg = ts.coordinateToLogical(cx); if (lg == null) return null; const v = S.velas || []; const i = Math.max(0, Math.min(v.length - 1, Math.round(lg))); return v[i] ? v[i].time : null; } catch (_) { return null; } },
    fmt: fmtPrecio,
    fmtFecha: (t) => { const dd = new Date(t * 1000); return dd.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  }, S._cursor);
}

const precisionDe = (p) => { const d = decPrecio(p); return { p: d, m: d === 0 ? 1 : Math.pow(10, -d) }; };   // regla única (assets/js/precio.js)
const fmtPrecio = fmtPrecioU;
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; try { S.serie.applyOptions({ priceFormat: formatoLC(v[v.length - 1].close) }); } catch (_) {} }

/* hook de estrategia */
let _dibEstrategia = null;
function registrarEstrategia(fn) { _dibEstrategia = fn; }
function analista(data) { if (data && (data.es || data.en)) S._anData = data; renderAnalista(); }
function _esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
function _pasosHtml(r) { let h = ''; if (r.steps && r.steps.length) h += '<ol class="sw-an-steps">' + r.steps.map((s) => '<li>' + _esc(s) + '</li>').join('') + '</ol>'; if (r.risk) h += '<p class="sw-an-risk">' + _esc(r.risk) + '</p>'; return h; }
function _escribirAnalista(t, r) {   // efecto de escritura: el analista "redacta" la lectura (no un bloque fijo)
  try { clearInterval(S._anTyp); } catch (_) {}
  const lead = r.lead || ''; t.innerHTML = '<p class="sw-an-lead"></p>'; const p = t.querySelector('.sw-an-lead'); let i = 0;
  S._anTyp = setInterval(() => {
    if (!p || !p.isConnected) { try { clearInterval(S._anTyp); } catch (_) {} return; }   // el texto ya se volvió a pintar: no duplicar los pasos
    i += 2; p.textContent = lead.slice(0, i);
    if (i >= lead.length) { try { clearInterval(S._anTyp); } catch (_) {} p.textContent = lead; t.insertAdjacentHTML('beforeend', _pasosHtml(r)); }
  }, 16);
}
function renderAnalista(opts) {
  const L = (S.lang === 'en') ? 'en' : 'es', d = S._anData;
  const v = $('sw-an-verdict'), t = $('sw-an-text');
  if (d && d[L]) {
    const r = d[L];
    const cambio = S._anV !== (L + '|' + (r.v || '')); S._anV = L + '|' + (r.v || '');   // escribe solo al abrir o al cambiar de estado/idioma, no en cada refresco
    if (v) v.textContent = r.v || '';
    if (t) {
      if ((opts && opts.typ) || cambio) _escribirAnalista(t, r);
      else t.innerHTML = (r.lead ? '<p class="sw-an-lead">' + _esc(r.lead) + '</p>' : '') + _pasosHtml(r);
    }
  }
  const sub = $('sw-an-sub'); if (sub) sub.textContent = (L === 'en') ? 'Support only · not financial advice' : 'Solo apoyo · no es asesoría financiera';
  const dis = $('sw-an-dis'); if (dis) dis.textContent = (L === 'en') ? 'This is not financial advice. The analyst only helps you execute the strategy correctly and guarantees no result.' : 'Esto no es asesoría financiera. El analista solo te acompaña para ejecutar bien la estrategia; no garantiza ningún resultado.';
  const lb = $('sw-an-lang'); if (lb) lb.textContent = (L === 'en') ? 'ES' : 'EN';   // el botón muestra el idioma AL QUE cambiarías
  const mb = $('sw-showme'); if (mb) mb.textContent = (L === 'en') ? 'Show me the entry' : 'Muéstrame la entrada';
}

/* geometría para la barra de dibujo (igual que Catalyst / Multichart) */
function geoBar() {
  const chart = S.chart, serie = S.serie, body = $('sw-cvwrap');
  if (!chart || !serie || !body || !S.velas.length) return null;
  let ts; try { ts = chart.timeScale(); } catch (_) { return null; }
  const W = body.clientWidth, H = body.clientHeight;
  let x1; try { x1 = ts.width(); } catch (_) { x1 = W; } if (!(x1 > 0)) x1 = W;
  let y1 = H; try { const pn = chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) { y1 = H; } if (!(y1 > 0)) y1 = H;
  let vr; try { vr = ts.getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return null;
  const nV = S.velas.length;
  const iA = Math.max(0, Math.min(nV - 1, Math.ceil(vr.from))), iB = Math.max(0, Math.min(nV - 1, iA + 1));
  let paso, b; const xA = ts.logicalToCoordinate(iA), xB = ts.logicalToCoordinate(iB);
  if (xA == null || xB == null || iB === iA) { paso = (ts.options().barSpacing) || 7; b = (xA != null) ? xA - paso * iA : 0; }
  else { paso = (xB - xA) / (iB - iA); b = xA - paso * iA; }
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
  if (S.barra) { const gb = geoBar(); if (gb) { try { S.barra.redibujar(gb, S.velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })), S.activo.s); } catch (_) {} } }
  // Share signal se habilita en cuanto hay una posición (larga/corta) en la gráfica.
  { const key = (S.showFvg ? 1 : 0) + '|' + (S.modoPos || '') + '|' + (hayPosicion() ? 1 : 0); if (key !== S._toolKey) { S._toolKey = key; refreshToolVis(); } }   // visibilidad Single/Double/Share según FVG y posiciones
  const fx = $('sw-fx'), wrap = $('sw-cvwrap'); if (!fx || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (_dibEstrategia) { try { _dibEstrategia(g, W, H, S); } catch (_) {} }
  if (S.showMe) { try { dibujarFlechaEntrada(g, W, H); } catch (_) {} }   // flecha "Muéstrame" apuntando a la entrada
  if (S.nivSel && $('sw-lvlbar')) { try { posBarraNivel(); } catch (_) {} }   // la barra de ajustes sigue a su nivel al mover la gráfica
}

/* ═══════════════ datos ═══════════════ */
/* Vela en formación con su OHLC REAL, sin interpolar (como TradingView/Binance).
   ── Por qué cambió ── El easing anterior "perseguía" el valor real frame a frame; al NACER una vela
   nueva, la anterior se quedaba pintada en su último valor INTERPOLADO (no en su cierre real) y nunca se
   fijaba. Resultado: lo pintado se desincronizaba del dato real y las velas salían "montadas" (la siguiente
   parecía nacer a mitad del cuerpo de la anterior), sobre todo en TF pequeñas. Ahora cada tick/refresco pinta
   la vela con su open/high/low/close EXACTOS, así la vela cerrada queda clavada en su cierre real y la nueva
   abre donde debe. No se interpola nada. */
function resetEase() { S._eTarget = null; }   // se conserva por compatibilidad con las llamadas existentes
function fijarVelaViva(c) {   // pinta la vela en formación con su OHLC real (WebSocket en cripto/EUR, refresco en forex)
  if (!(c && c.close > 0) || !S.serie) return;
  try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {}
  S._eTarget = c;
}
async function cargar(soft) {
  const sp = $('sw-spin'); if (sp && !soft) sp.style.display = 'grid';
  const gen = (S.gen = (S.gen || 0) + 1);
  try {
    const esDiv = esForex(), bin = esBinance(S.activo);
    const rv = await D.velas(simboloDato(S.activo), S.tf, 500, bin);   // EUR y cripto -> Binance en vivo; GBP/JPY/AUD -> forex (Twelve Data)
    if (gen !== S.gen) return;
    const velas = (rv && rv.velas) || [];
    if (!velas.length) {
      if (sp) { const fail = (S._noDataN = (S._noDataN || 0) + 1) >= 4; sp.textContent = fail ? (esDiv ? 'Forex feed unavailable right now' : 'Market data unavailable right now') : 'Loading market data…'; sp.style.display = 'grid'; }
      if (!soft) { clearTimeout(S._retry); S._retry = setTimeout(() => { if (!S.velas.length) cargar(); }, 2500); }
      return;
    }
    clearTimeout(S._retry); S._noDataN = 0;
    const streamed = esBinance(S.activo) && !!BINANCE_IV[S.tf];
    const wsVivo = streamed && S._ws && S._wsTickAt && (Date.now() - S._wsTickAt < 15000);
    const limpias = conectarVelas(saneaVelas(velas));   // ascendente, sin duplicados y SIN HUECOS (cada vela abre donde cerró la anterior)
    // ── REFRESCO SUAVE (cada 20s): NUNCA se repinta toda la serie. El setData periódico era lo que hacía que la
    //    vela viva "se quitara y volviera" (mala formación); en EUR/forex (sin WebSocket) seguía saltando cada
    //    20s. Ahora se reconcilia por update(): solo la última vela + las nuevas, sin tocar el historial, así la
    //    vela se forma FLUIDA en todos los casos (cripto por stream y forex por este refresco).
    if (soft && S._rep && S._rep.activo()) { S.velas = limpias; if (sp) sp.style.display = 'none'; return; }   // replay activo: solo guarda; no pinta
    if (soft && S.velas && S.velas.length && limpias.length && S.serie) {
      if (wsVivo) {   // cripto con stream vivo: el WS ya lleva la vela; solo reconcilia si el REST va por delante
        const wsLastT = S.velas[S.velas.length - 1].time, restLastT = limpias[limpias.length - 1].time;
        if (restLastT <= wsLastT) {
          S._fetchAt = Date.now(); pintarPrecio();
          try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {}
          if (sp) sp.style.display = 'none';
          return;
        }
      }
      const lastT = S.velas[S.velas.length - 1].time, finalT = limpias[limpias.length - 1].time;
      for (const c of limpias) {
        if (c.time < lastT) continue;   // update() solo puede tocar la ÚLTIMA vela o añadir una nueva (no el historial)
        if (!wsVivo && c.time === finalT) fijarVelaViva(c);   // forex/sin stream: la vela en formación GLIDEA (no salta cada refresco)
        else { try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {} }
      }
      S.velas = limpias; S._fetchAt = Date.now();
      pintarPrecio();
      try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {}
      sincronizarStream();   // reconecta el stream si hiciera falta (cripto); lo cierra en forex
      if (sp) sp.style.display = 'none';
      return;
    }
    // ── CARGA INICIAL (o cambio de moneda/TF): setData completo, una sola vez.
    S.velas = limpias; S._fetchAt = Date.now(); resetEase();   // reinicia el easing de la vela en formación
    aplicarPrecision(limpias);
    S.serie.setData(limpias.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    if (!S._vistaSet) {   // solo la PRIMERA carga de esta moneda+TF
      vistaDefecto();
      try { S.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (_) {}   // reactiva la autoescala (equivale al doble clic en el eje): evita la gráfica en blanco al cambiar de moneda/TF
      try { S.chart.timeScale().scrollToRealTime(); } catch (_) {}
      S._vistaSet = true;
    }
    pintarPrecio();
    try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {}   // recalcula indicadores con las velas nuevas
    sincronizarStream();   // conecta (o cierra) el stream en vivo según la moneda y la TF
    if (sp) sp.style.display = 'none';
    if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
  } catch (_) {
    if (sp) { sp.textContent = 'Market data unavailable right now'; sp.style.display = 'grid'; }
    if (!soft) { clearTimeout(S._retry); S._retry = setTimeout(() => { if (!S.velas.length) cargar(); }, 3000); }
  }
}
function vistaDefecto() { try { const n = S.velas.length; if (n > 3 && S.chart) S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 130), to: n + 3 }); } catch (_) {} }
/* Deja las velas ESTRICTAMENTE ascendentes por tiempo y SIN duplicados (gana la última). lightweight-charts
   exige esto; un tiempo repetido o desordenado pinta velas pisadas/torcidas ("mala formación"). No cambia OHLC. */
function saneaVelas(v) {
  if (!Array.isArray(v) || !v.length) return v || [];
  const m = new Map();
  for (const c of v) { if (!c || c.time == null || !(c.close > 0)) continue; m.set(c.time, c); }
  return Array.from(m.values()).sort((a, b) => a.time - b.time);
}
/* GRÁFICA SIN HUECOS: la vela N abre EXACTAMENTE donde cerró la N-1 (open[N] = close[N-1]). Los feeds de forex
   no vienen de un solo exchange, así que la apertura de cada barra NO coincide con el cierre de la anterior y las
   velas salían "a media altura" (parecían Heikin Ashi). Aquí se fija SOLO la apertura; high/low/close siguen
   siendo los REALES (se estira la mecha si hace falta para contener la nueva apertura). NO es Heikin Ashi: no se
   promedia nada ni se tocan cierre ni máximos/mínimos; el precio mostrado sigue siendo el real. Crea objetos
   nuevos: nunca muta las velas cacheadas. */
function conectarVelas(v) {
  if (!Array.isArray(v) || v.length < 2) return v || [];
  for (let i = 1; i < v.length; i++) {
    const o = v[i - 1].close, c = v[i];
    if (!(o > 0) || !c) continue;
    v[i] = { ...c, open: o, high: Math.max(c.high, o), low: Math.min(c.low, o) };
  }
  return v;
}

/* ── Stream de velas EN VIVO (formación en tiempo real, como Footprint/Orderblock). Cripto Y EUR (par Binance)
   en TF nativa de Binance. Las agregadas 2m/10m/45m/3h y las otras divisas se quedan con el refresco de 20s. ── */
const BINANCE_IV = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h', '4h': '4h' };
function cerrarStream() { try { if (S._ws) S._ws.cerrar(); } catch (_) {} S._ws = null; S._wsKey = ''; S._wsTickAt = 0; resetEase(); }
function sincronizarStream() {
  const iv = BINANCE_IV[S.tf], cripto = esBinance(S.activo);
  const key = (cripto && iv) ? (S.activo.s + '|' + iv) : '';
  if (!key) { cerrarStream(); return; }        // otra divisa o TF agregada: sin stream
  if (S._wsKey === key && S._ws) return;        // ya conectado a lo mismo
  cerrarStream(); S._wsKey = key;
  try {
    S._ws = streamVelas(S.activo.s, iv, (k) => {
      if (!S.serie || S._wsKey !== key) return;
      if (S._rep && S._rep.tick()) return;        // replay activo: el stream no pinta (al salir se recarga)  // cambió de sección/moneda/TF: ignora ticks viejos
      S._wsTickAt = Date.now();                   // marca que el stream está VIVO (para no repintar en el refresco de 20s)
      const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c };
      if (!(c.close > 0)) return;
      const v = S.velas, last = v[v.length - 1];
      if (last && c.time === last.time) {                 // misma vela en formación: conserva la apertura ya conectada
        c.open = last.open; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open);
        v[v.length - 1] = c;
      } else if (!last || c.time > last.time) {            // vela nueva: abre donde cerró la anterior (sin huecos)
        if (last) { c.open = last.close; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); }
        v.push(c); if (v.length > 1500) v.shift();
      }
      fijarVelaViva(c);   // pinta la vela en formación con su OHLC real (apertura conectada)
      pintarPrecio();
    });
  } catch (_) { S._ws = null; S._wsKey = ''; }
}
const HRS_TF = { '1m': 1 / 60, '2m': 1 / 30, '3m': 0.05, '5m': 1 / 12, '10m': 1 / 6, '15m': 0.25, '30m': 0.5, '45m': 0.75, '1h': 1, '2h': 2, '3h': 3, '4h': 4 };
function pintarPrecio() {
  const v = S.velas; if (!v || !v.length) return;
  const last = v[v.length - 1], px = $('sw-px'), chg = $('sw-chg');
  if (px) px.textContent = fmtPrecio(last.close);
  // cambio REAL de 24h (no sobre toda la ventana cargada): se busca la vela de hace ~24h.
  const back = Math.max(1, Math.round(24 / (HRS_TF[S.tf] || 1)));
  const ref = v[Math.max(0, v.length - 1 - back)];
  const d = (ref && ref.open) ? (last.close / ref.open - 1) * 100 : 0;
  if (chg) { chg.textContent = (d >= 0 ? '+' : '') + d.toFixed(2) + '%'; chg.style.color = d >= 0 ? '#2ee86a' : '#ff5b6e'; }
}

/* ═══════════════ selectores (reusan el selector compartido de Liquidity Pools) ═══════════════ */
function pintarCoin() {
  const dv = S.slotDiv, cr = S.slotCri;
  const lg = $('sw-coin-lg'); if (lg) { lg.dataset.cg = dv.cg || ''; lg.dataset.ico = dv.ico || '€'; try { pintarLogoPar(lg); } catch (_) {} }
  const ci = $('sw-coin-id'); if (ci) ci.textContent = parLabel(dv);
  const cic = $('sw-cripto-ic'), cn = $('sw-cripto-nm');
  if (cr) { if (cn) cn.textContent = parLabel(cr); if (cic) { cic.dataset.cg = cr.cg || ''; cic.dataset.ico = cr.ico || ''; try { pintarLogoPar(cic); } catch (_) {} } }
  else { if (cn) cn.textContent = 'Crypto'; if (cic) { cic.style.backgroundImage = ''; cic.textContent = ''; } }
}
function pintarSelActivo() {
  const esDiv = esForex(), coin = $('sw-coin'), crip = $('sw-cripto');
  if (coin) coin.classList.toggle('sw-sel-off', !esDiv);
  if (crip) crip.classList.toggle('sw-sel-off', esDiv);
}
function elegir(par) {
  if (!par) return;
  if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { S._rep.confirmar(S.lang === 'es' ? 'cambiar de par' : 'change the pair', () => elegir(par)); return; }
  const obj = { id: par.id, s: par.s, n: par.n, grupo: par.grupo || 'cripto', ico: par.ico || '', cg: par.cg || '', td: par.td, logo: par.logo };   // conserva td (símbolo Twelve Data, p.ej. USD/JPY) para pedir bien el dato
  if (obj.grupo === 'divisa' || obj.grupo === 'materia') S.slotDiv = obj; else S.slotCri = obj;
  try { quitarAuto(); } catch (_) {} S.modoPos = null; refreshSD();   // quita proyecciones Single/Double del símbolo anterior
  S.activo = obj; S.velas = []; S._vistaSet = false; S.nivOver = {}; S.nivFijo = null; S.nivCustom = []; S.nivHide = {}; S.nivSel = null; S.showMe = null; S._smAnim = null; try { cerrarBarraNivel(); } catch (_) {} cerrarStream();   // nueva moneda: limpia niveles propios/detectados, el máx/mín congelado, la flecha y corta el stream viejo
  if (obj.grupo !== 'cripto' && TFS_CRI.some((t) => t.id === S.tf)) S.tf = '1h';   // una divisa no tiene 6H/8H/1D: vuelve a una TF válida
  pintarCoin(); pintarSelActivo(); pintarTfs(); try { resetConfirmaciones(); } catch (_) {}
  const sp = $('sw-spin'); if (sp) sp.style.display = 'grid';
  cargar();
}

/* ═══════════════ temporalidades ═══════════════ */
function pintarTfs() { const el = $('sw-tfsel-n'); if (el) el.textContent = (tfsVisibles().find((t) => t.id === S.tf) || TFS[8]).n; }
let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTfs(ancla) {
  if (_menu) { cerrarMenu(); return; }   // toggle: segundo clic cierra
  cerrarMenu();
  const m = document.createElement('div'); m.className = 'sw-tfmenu-wrap'; _menu = m;
  m.innerHTML = `<div class="sw-tfmenu">` + tfsVisibles().map((t) => `<button class="sw-tfi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('') + `</div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 210;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  // Al cambiar de TEMPORALIDAD NO se tocan nivOver (arrastre del usuario) ni nivFijo (máx/mín congelado):
  // el mismo máximo y mínimo marcados en la TF alta se MANTIENEN al bajar a 5m/15m. Solo se quitan las
  // proyecciones Single/Double (dependen de los FVG de la TF).
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { cerrarMenu(); S._rep.confirmar(S.lang === 'es' ? 'cambiar la temporalidad' : 'change the timeframe', () => b.onclick()); return; } try { quitarAuto(); } catch (_) {} S.modoPos = null; refreshSD(); refreshToolVis(); S.nivSel = null; S.showMe = null; S._smAnim = null; try { cerrarBarraNivel(); } catch (_) {} S.tf = b.dataset.tf; S._vistaSet = false; cerrarStream(); pintarTfs(); cerrarMenu(); const sp = $('sw-spin'); if (sp) sp.style.display = 'grid'; cargar(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}


/* ═══════════════ panel derecho (estrategia ↔ analista) ═══════════════ */
function renderSide() {
  const sv = $('sw-strat-view'), av = $('sw-an-view'), btn = $('sw-an'), cb = $('sw-clkbtn');
  if (sv) sv.hidden = S.anOpen; if (av) av.hidden = !S.anOpen;
  if (btn) btn.classList.toggle('on', S.anOpen);
  if (cb) cb.classList.toggle('on', !S.anOpen);   // relojito activo cuando se ven los relojes/confirmaciones
  if (!S.anOpen) dibujarRelojes();
}
export function marcarConfirmacion(clave, ok) { const li = document.querySelector(`#sw-conf li[data-k="${clave}"]`); if (li) li.classList.toggle('sw-ok', !!ok); }
export function resetConfirmaciones() { document.querySelectorAll('#sw-conf li').forEach((li) => li.classList.remove('sw-ok')); }

/* ═══════════════ tic de 1 s: relojes + cuenta regresiva de la próxima vela ═══════════════ */
function tick1s() { dibujarRelojes(); tickCountdown(); try { chequearAlertas(); } catch (_) {} }
function tickCountdown() {
  const el = $('sw-cd-v'), ring = $('sw-cd-ring'), box = $('sw-cd'); if (!el) return;
  const secs = Math.round((HRS_TF[S.tf] || 1) * 3600);
  const now = Date.now() / 1000;
  const rem = Math.max(0, Math.ceil(now / secs) * secs - now);   // cierre de la vela alineado al epoch (como agrega Binance/TD)
  const h = Math.floor(rem / 3600), m = Math.floor((rem % 3600) / 60), s = Math.floor(rem % 60), z = (x) => (x < 10 ? '0' + x : '' + x);
  el.textContent = h > 0 ? (h + ':' + z(m) + ':' + z(s)) : (z(m) + ':' + z(s));
  if (ring) ring.style.setProperty('--p', (1 - rem / secs).toFixed(3));   // el anillo se llena conforme se forma la vela
  if (box) box.classList.toggle('soon', rem <= Math.min(60, secs * 0.1));  // resalta cuando falta poco para el cierre
}

/* ═══════════════ relojes de sesión + cuña verde del rango horario ═══════════════ */
const SESIONES = { ldn: { tz: 'Europe/London', ini: 9, fin: 11, utcIni: 9 * 60, utcFin: 11 * 60 }, ny: { tz: 'America/New_York', ini: 8, fin: 10.5, utcIni: 13 * 60, utcFin: 15 * 60 + 30 } };
function minUTC() { const d = new Date(); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
export function enSesion() { const m = minUTC(); return (m >= SESIONES.ldn.utcIni && m <= SESIONES.ldn.utcFin) || (m >= SESIONES.ny.utcIni && m <= SESIONES.ny.utcFin); }
function horaEn(tz) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); } catch (_) { return ''; } }

/* ═══════════════ ALERTA DE RUPTURA (campana): máx/mín de 1H-4H barrido ═══════════════
   Apagada por default. Al activar pide permiso de notificaciones y prepara el audio (gesto del usuario).
   En TF 1H-4H, cuando el precio barre un máximo (o mínimo) activo (auto, arrastrado o añadido por el
   usuario) y rechaza de vuelta -> fase 1 cumplida -> notificación del navegador + sonido agradable + toast.
   La detección corre en el tic de 1 s; con la sección abierta vale aunque la pestaña esté en segundo plano. */
function pedirPermisoNotif(cb) {   // pide el permiso DE FORMA SÍNCRONA dentro del gesto (clic); soporta promesa y callback (Safari viejo)
  if (!('Notification' in window)) { cb('unsupported'); return; }
  if (Notification.permission !== 'default') { cb(Notification.permission); return; }   // ya concedido o bloqueado: no vuelve a preguntar
  let hecho = false; const fin = (p) => { if (hecho) return; hecho = true; cb(p || Notification.permission || 'default'); };
  try { const r = Notification.requestPermission(fin); if (r && typeof r.then === 'function') r.then(fin).catch(() => fin('default')); }
  catch (_) { fin('default'); }
}
function toggleAlerta(btn) {
  S.alertOn = S.alertOn ? 0 : 1;
  if (btn) btn.classList.toggle('on', !!S.alertOn);
  if (!S.alertOn) return;
  S._alertFire = {};   // re-arma al encender
  const es = (S.lang === 'es');
  pedirPermisoNotif((estado) => avisoAlerta(estado, es));   // dispara el prompt del navegador si aún no hay decisión
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { S._audioCtx = S._audioCtx || new AC(); if (S._audioCtx.state === 'suspended') S._audioCtx.resume().catch(() => {}); } } catch (_) {}   // prepara el audio en el mismo gesto
  try { sonarAlerta(); } catch (_) {}   // prueba de sonido inmediata: el usuario comprueba al instante que la alerta funciona
}
function avisoAlerta(estado, es) {
  const granted = estado === 'granted';
  let body;
  if (granted) body = es ? 'Acabas de oír el sonido de la alerta. Te avisaremos así, y con notificación del navegador, cuando se barra un máximo o mínimo en 1H-4H. Deja la sección abierta (la pestaña puede estar en segundo plano).'
                         : 'You just heard the alert sound. We will ping you like this, plus a browser notification, when a 1H-4H high or low is swept. Keep this section open (the tab can be in the background).';
  else if (estado === 'denied') body = es ? 'Las notificaciones del navegador están bloqueadas para este sitio (en modo incógnito Chrome las bloquea siempre). Actívalas en los ajustes del navegador (icono del candado junto a la dirección) para recibirlas con la pestaña en segundo plano. Mientras, el aviso saldrá aquí con sonido.'
                                         : 'Browser notifications are blocked for this site (Chrome always blocks them in Incognito). Enable them in your browser settings (the lock icon next to the address bar) to get them with the tab in the background. Meanwhile the alert shows here with sound.';
  else if (estado === 'unsupported') body = es ? 'Este navegador no admite notificaciones; el aviso saldrá aquí con sonido mientras la sección esté abierta.'
                                              : "This browser doesn't support notifications; the alert shows here with sound while the section is open.";
  else body = es ? 'Para recibir avisos con la pestaña en segundo plano, acepta el permiso de notificaciones del navegador. Mientras, el aviso saldrá aquí con sonido.'
                 : 'To get alerts with the tab in the background, allow browser notifications. Meanwhile the alert shows here with sound.';
  swToast({ accent: 'info', title: es ? 'Alerta activada' : 'Alert on', body, dur: 7000 });
}
function nombreActivo() { return (S.activo && (S.activo.td || S.activo.n || S.activo.id)) || 'the pair'; }
function nivelBarrido(v, price, side) {   // mecha reciente atraviesa el nivel y el cierre vuelve dentro (= fase 1)
  const n = v.length, lb = Math.min(n, 6); let recHi = -Infinity, recLo = Infinity;
  for (let i = Math.max(0, n - lb); i < n; i++) { if (v[i].high > recHi) recHi = v[i].high; if (v[i].low < recLo) recLo = v[i].low; }
  const close = v[n - 1].close;
  return side === 'hi' ? (recHi > price && close < price) : (recLo < price && close > price);
}
function chequearAlertas() {
  if (!S.alertOn) return;
  if (['1h', '2h', '3h', '4h'].indexOf(S.tf) < 0) return;   // la estrategia (fase 1) vive en 1H-4H
  const v = S.velas; if (!v || v.length < 6) return;
  const st = S._ST; S._alertFire = S._alertFire || {};
  const niveles = [];
  if (st && st.hi != null) niveles.push({ k: 'hi', side: 'hi', price: st.hi });
  if (st && st.lo != null) niveles.push({ k: 'lo', side: 'lo', price: st.lo });
  (S.nivCustom || []).forEach((c) => { if (c.price == null) return; niveles.push({ k: c.id, side: (c.color === '#ff5b6e') ? 'hi' : 'lo', price: c.price }); });
  niveles.forEach((nv) => {
    const roto = nivelBarrido(v, nv.price, nv.side);
    if (roto) { if (S._alertFire[nv.k] !== nv.price) { S._alertFire[nv.k] = nv.price; dispararAlerta(nv.side); } }   // dispara UNA vez por ruptura; re-arma al dejar de estar barrido
    else if (S._alertFire[nv.k] != null) delete S._alertFire[nv.k];
  });
}
function dispararAlerta(side) {
  const t = textoAlerta(side);
  try { sonarAlerta(); } catch (_) {}
  try { notifNavegador(t.title, t.plain); } catch (_) {}
  try { swToast({ accent: side, title: t.title, lead: t.lead, body: t.body, sess: t.sess, dur: 13000 }); } catch (_) {}
}
function textoAlerta(side) {
  const es = (S.lang === 'es'), par = nombreActivo(), tf = (S.tf || '').toUpperCase(), inn = enSesion(), hi = (side === 'hi');
  const title = es ? (par + ' · ' + (hi ? 'máximo' : 'mínimo') + ' de ' + tf + ' barrido')
                   : (par + ' · ' + tf + ' ' + (hi ? 'high' : 'low') + ' swept');
  const lead = es ? 'Fase 1 cumplida' : 'Phase 1 complete';
  const body = es
    ? ('Se barrió el ' + (hi ? 'máximo' : 'mínimo') + ' de ' + tf + ' y el precio rechazó de vuelta: se tomó la liquidez de ' + (hi ? 'arriba' : 'abajo') + '. Ahora baja a 15m (5m en cripto) y busca el FVG que dejó ese movimiento para colocar tu entrada.')
    : ('The ' + tf + ' ' + (hi ? 'high' : 'low') + ' was swept and price rejected back inside: the ' + (hi ? 'upside' : 'downside') + ' liquidity is taken. Now drop to 15m (5m on crypto) and look for the FVG left behind by that move to place your entry.');
  const sess = inn
    ? (es ? 'Y lo mejor: estás dentro de la sesión de Londres/Nueva York ahora mismo, aprovéchalo.' : 'Best of all: you are inside the London / New York session right now, make the most of it.')
    : (es ? 'Ojo: estás fuera de la ventana de Londres/Nueva York ahora mismo, espera a una sesión para liquidez más limpia.' : 'Heads up: you are outside the London / New York window right now, so wait for a session for cleaner liquidity.');
  return { title, lead, body, sess, plain: lead + '. ' + body + ' ' + sess };
}
function sonarAlerta() {   // chime agradable (triada mayor ascendente) con buen volumen; no estridente
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let ctx = S._audioCtx; if (!ctx) ctx = S._audioCtx = new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime, master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.gain.exponentialRampToValueAtTime(0.6, now + 0.02);
  master.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
  master.connect(ctx.destination);
  const notas = [659.25, 830.61, 987.77, 1318.51];   // E5 · G#5 · B5 · E6
  notas.forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now + i * 0.1;
    o.type = 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.55);
  });
}
function notifNavegador(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, { body, icon: LOGO, tag: 'sw-break', renotify: true, silent: true });   // silent: el sonido agradable lo ponemos nosotros
    n.onclick = () => { try { window.focus(); } catch (_) {} try { n.close(); } catch (_) {} };
    setTimeout(() => { try { n.close(); } catch (_) {} }, 12000);
  } catch (_) {}
}
/* Toast bonito y responsivo, independiente del panel lateral: vive en document.body, fijo arriba al centro. */
function swToast(o) {
  estiloAlerta();
  let stack = document.getElementById('sw-alert-stack');
  if (!stack) { stack = document.createElement('div'); stack.id = 'sw-alert-stack'; stack.className = 'sw-alert-stack'; document.body.appendChild(stack); }
  const card = document.createElement('div');
  const acc = o.accent === 'hi' ? 'hi' : o.accent === 'lo' ? 'lo' : 'info';
  card.className = 'sw-alert sw-alert-' + acc;
  card.innerHTML =
    '<div class="sw-alert-ic">' + IC_BELL + '</div>' +
    '<div class="sw-alert-bd">' +
      (o.lead ? '<span class="sw-alert-badge">' + o.lead + '</span>' : '') +
      '<div class="sw-alert-ti">' + o.title + '</div>' +
      (o.body ? '<div class="sw-alert-tx">' + o.body + '</div>' : '') +
      (o.sess ? '<div class="sw-alert-ss">' + o.sess + '</div>' : '') +
    '</div>' +
    '<button class="sw-alert-x" title="Dismiss">&times;</button>' +
    '<span class="sw-alert-bar"></span>';
  stack.appendChild(card);
  requestAnimationFrame(() => card.classList.add('in'));
  const quitar = () => { card.classList.remove('in'); setTimeout(() => { try { card.remove(); } catch (_) {} }, 320); };
  card.querySelector('.sw-alert-x').onclick = quitar;
  const dur = o.dur || 10000, bar = card.querySelector('.sw-alert-bar');
  if (bar) { bar.style.transition = 'transform ' + dur + 'ms linear'; requestAnimationFrame(() => { bar.style.transform = 'scaleX(0)'; }); }
  setTimeout(quitar, dur);
}
function estiloAlerta() {
  if (document.getElementById('sw-alert-css')) return;
  const s = document.createElement('style'); s.id = 'sw-alert-css';
  s.textContent = `
  .sw-alert-stack{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:100000;display:flex;flex-direction:column;gap:10px;width:min(440px,calc(100vw - 24px));pointer-events:none}
  .sw-alert{position:relative;overflow:hidden;display:flex;gap:11px;padding:13px 13px 15px;border-radius:15px;background:linear-gradient(180deg,#121823,#0c1017);border:1px solid #273142;box-shadow:0 18px 44px rgba(0,0,0,.55);color:#eaf1fb;pointer-events:auto;opacity:0;transform:translateY(-14px) scale(.98);transition:opacity .3s ease,transform .3s cubic-bezier(.2,.9,.3,1.2)}
  .sw-alert.in{opacity:1;transform:none}
  .sw-alert-ic{flex:0 0 auto;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:rgba(232,184,75,.14);color:#E8B84B;border:1px solid rgba(232,184,75,.3)}
  .sw-alert-hi .sw-alert-ic{background:rgba(255,91,110,.14);color:#ff7b89;border-color:rgba(255,91,110,.32)}
  .sw-alert-lo .sw-alert-ic{background:rgba(46,232,106,.14);color:#2ee86a;border-color:rgba(46,232,106,.32)}
  .sw-alert-bd{flex:1 1 auto;min-width:0}
  .sw-alert-badge{display:inline-block;font:800 10px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#06110b;background:#E8B84B;padding:2px 8px;border-radius:999px;margin-bottom:5px}
  .sw-alert-hi .sw-alert-badge{background:#ff5b6e;color:#1a0608}
  .sw-alert-lo .sw-alert-badge{background:#2ee86a;color:#04120a}
  .sw-alert-ti{font:800 14px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;color:#fff;margin-bottom:3px}
  .sw-alert-tx{font:500 12.5px/1.45 'Inter',system-ui,sans-serif;color:#c3cedb}
  .sw-alert-ss{margin-top:6px;font:600 12px/1.4 'Inter',system-ui,sans-serif;color:#E8B84B}
  .sw-alert-info .sw-alert-ss{color:#9fb0c2}
  .sw-alert-x{position:absolute;top:8px;right:9px;width:20px;height:20px;border:none;background:transparent;color:#8794a3;font-size:18px;line-height:1;cursor:pointer;border-radius:6px}
  .sw-alert-x:hover{color:#fff;background:rgba(255,255,255,.08)}
  .sw-alert-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;transform-origin:left;transform:scaleX(1);background:#E8B84B}
  .sw-alert-hi .sw-alert-bar{background:#ff5b6e}.sw-alert-lo .sw-alert-bar{background:#2ee86a}
  @media (max-width:560px){.sw-alert-stack{top:10px;width:calc(100vw - 20px)}.sw-alert-ti{font-size:13px}.sw-alert-tx{font-size:12px}}
  @media (prefers-reduced-motion:reduce){.sw-alert{transition:opacity .2s}.sw-alert-bar{transition:none!important}}
  `;
  document.head.appendChild(s);
}
/* Fase del reloj por tiempo restante en su ventana: recién entrado -> verde; avanzando -> naranja; por terminar -> rojo; fuera -> normal. */
function aplicarFase(el, on, ini, fin, m) {
  if (!el) return;
  el.classList.remove('sw-ph-green', 'sw-ph-orange', 'sw-ph-red');
  el.classList.toggle('sw-on', on);
  if (!on) return;
  const fr = (fin - m) / Math.max(1, fin - ini);   // fracción de sesión que queda
  el.classList.add(fr > 0.5 ? 'sw-ph-green' : fr > 0.2 ? 'sw-ph-orange' : 'sw-ph-red');
}
function dibujarRelojes() {
  relojEsfera('sw-dial-ldn', SESIONES.ldn); relojEsfera('sw-dial-ny', SESIONES.ny);
  const m = minUTC();
  const onL = m >= SESIONES.ldn.utcIni && m <= SESIONES.ldn.utcFin, onN = m >= SESIONES.ny.utcIni && m <= SESIONES.ny.utcFin;
  aplicarFase($('sw-clk-ldn'), onL, SESIONES.ldn.utcIni, SESIONES.ldn.utcFin, m);
  aplicarFase($('sw-clk-ny'), onN, SESIONES.ny.utcIni, SESIONES.ny.utcFin, m);
  const inn = onL || onN;
  const ses = $('sw-sess'); if (ses) { ses.textContent = inn ? 'In session · strategy active' : 'Outside session window'; ses.className = 'sw-sess ' + (inn ? 'in' : 'out'); }
  try { marcarConfirmacion('ses', inn); } catch (_) {}   // la confirmación de sesión en vivo con el reloj
  const ll = $('sw-loc-ldn'), ln = $('sw-loc-ny'); if (ll) ll.textContent = horaEn('Europe/London'); if (ln) ln.textContent = horaEn('America/New_York');
}
function relojEsfera(id, S2) {
  const cv = $(id); if (!cv) return; const g = cv.getContext('2d'); const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, r = Math.min(cx, cy) - 7;
  g.clearRect(0, 0, W, H);
  const ang = (h) => (h / 12) * 6.2832 - Math.PI / 2;   // h en horas (0-12) -> ángulo (12 arriba)
  // CUÑA verde del rango horario de la sesión (tipo pastel), para saber si el reloj está en zona de operar
  g.save(); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, ang(S2.ini), ang(S2.fin)); g.closePath();
  g.fillStyle = 'rgba(46,232,106,.28)'; g.fill(); g.strokeStyle = 'rgba(46,232,106,.8)'; g.lineWidth = 1.5; g.stroke(); g.restore();
  // esfera
  g.strokeStyle = 'rgba(205,215,226,.4)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.stroke();
  for (let i = 0; i < 12; i++) { const a = ang(i); g.strokeStyle = 'rgba(205,215,226,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke(); }
  let hh = 0, mm = 0, ss = 0; try { const p = new Intl.DateTimeFormat('en-GB', { timeZone: S2.tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(new Date()); hh = +(p.find((x) => x.type === 'hour').value) % 12; mm = +(p.find((x) => x.type === 'minute').value); ss = +(p.find((x) => x.type === 'second').value); } catch (_) {}
  const ah = ang(hh + mm / 60), am = ang(mm / 5 + ss / 300), as = ang(ss / 5);
  g.lineCap = 'round';
  g.strokeStyle = '#eaf0f6'; g.lineWidth = 4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ah) * r * 0.5, cy + Math.sin(ah) * r * 0.5); g.stroke();
  g.strokeStyle = '#E8B84B'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(am) * r * 0.74, cy + Math.sin(am) * r * 0.74); g.stroke();
  g.strokeStyle = '#ff5b6e'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(as) * r * 0.86, cy + Math.sin(as) * r * 0.86); g.stroke();
  g.fillStyle = '#eaf0f6'; g.beginPath(); g.arc(cx, cy, 3, 0, 6.2832); g.fill();
}

/* ═══════════════ Single / Double: proyectar operaciones 1:2 sobre los FVG ═══════════════
   REUTILIZA todo lo aprobado: la detección de FVG de la estrategia (S._fvgFn) y la posición REAL
   poslarga/poscorta del sistema universal (misma que Reaction Zones). No se inventa un dibujo propio:
   son posiciones de verdad, con su barra de ajustes, iluminación, borrar y cestico; marcadas con
   _auto para poder quitarlas luego. Single = el FVG más cercano; Double = los dos más cercanos. */
function _barMs() { const v = S.velas; return ((v && v.length > 1 ? (v[1].time - v[0].time) : 3600) || 3600) * 1000; }
function quitarAuto() {
  try {
    const arr = NIV.dibujos || []; const keep = arr.filter((d) => !d._auto);
    if (keep.length !== arr.length) { NIV.dibujos = keep; NIV.sel = -1; guardarDib(); }
  } catch (_) {}
}
/* Construye una posición REAL (poslarga/poscorta) 1:2 bien dimensionada: riesgo = d (alto del hueco con
   piso al rango visible, para que NUNCA salga finita), stop a 1·d, objetivo a 2·d. Anclada por tiempo. */
function _mkPos(tipo, entry, d, t0, barMs, W) {
  const largo = tipo === 'poslarga';
  const stop = largo ? entry - d : entry + d;
  const target = largo ? entry + 2 * d : entry - 2 * d;
  // oculto: true -> la tarjeta grande (LONG/SHORT POSITION) arranca COLAPSADA (mini insignia L/S), para no
  // llenar la gráfica de ruido. El usuario la despliega tocando la insignia.
  return { tipo, pts: [{ t: t0, p: entry }, { t: t0 + barMs * W, p: target }], pTarget: target, pStop: stop, grosor: 2, intensidad: 1, oculto: true, _auto: true };
}
/* Proyecta operaciones sobre CADA FVG detectado. perFvg=1 (Single) una por hueco; perFvg=2 (Double) añade
   una 2ª que entra en el stop de la 1ª (misma idea que el Double de Reaction Zones). */
function proyectarFVG(perFvg) {
  quitarAuto();
  const v = S.velas; if (!v || v.length < 6) return 0;
  let fvg = null; try { fvg = S._fvgFn ? S._fvgFn(v) : null; } catch (_) { fvg = null; }
  if (!fvg) return 0;
  const gb = geoBar(); const vr = (gb && gb.pMax > gb.pMin) ? (gb.pMax - gb.pMin) : Math.abs(v[v.length - 1].close) * 0.02;
  const minD = vr * 0.07;   // riesgo MÍNIMO visible (~7% del rango a la vista): evita la posición finita invisible
  const barMs = _barMs(), W = 16;
  const zonas = [];
  (fvg.bull || []).forEach((z) => zonas.push({ tipo: 'poslarga', z }));   // hueco debajo -> LARGA (entrada en el techo)
  (fvg.bear || []).forEach((z) => zonas.push({ tipo: 'poscorta', z }));   // hueco encima -> CORTA (entrada en el piso)
  if (!zonas.length) return 0;
  NIV.dibujos = NIV.dibujos || [];
  let count = 0;
  zonas.forEach(({ tipo, z }) => {
    const largo = tipo === 'poslarga';
    const entry = largo ? z.top : z.bottom;              // borde del hueco más cercano al precio
    const d = Math.max((z.top - z.bottom), minD);        // riesgo = alto del FVG, con piso visible
    const t0 = z.time * 1000;
    NIV.dibujos.push(_mkPos(tipo, entry, d, t0, barMs, W)); count++;
    if (perFvg >= 2) { const e2 = largo ? entry - d : entry + d; NIV.dibujos.push(_mkPos(tipo, e2, d, t0 + barMs * (W + 2), barMs, W)); count++; }
  });
  try { guardarDib(); } catch (_) {}
  return count;
}
function flashBtn(btn, msg) { if (!btn) return; const base = btn.dataset.base || btn.textContent; btn.dataset.base = base; btn.textContent = msg; clearTimeout(btn._ft); btn._ft = setTimeout(() => { btn.textContent = btn.dataset.base || base; }, 1300); }
function refreshSD() { const a = $('sw-sd-s'), b = $('sw-sd-d'); if (a) a.classList.toggle('on', S.modoPos === 'single'); if (b) b.classList.toggle('on', S.modoPos === 'double'); }
// Visibilidad: Single/Double solo con FVG activo; Share solo si hay Single/Double o una posición en la gráfica.
function hayPosicion() { return (NIV.dibujos || []).some((d) => d.tipo === 'poslarga' || d.tipo === 'poscorta'); }
function refreshToolVis() {
  // Single/Double y Share SIEMPRE visibles. Atenuados cuando no aplican (como el euro al ver una cripto).
  const sd = $('sw-sd'), sb = $('sw-share');
  if (sd) sd.classList.toggle('sw-dim', !S.showFvg);                    // apagados hasta activar FVG
  if (sb) sb.disabled = !(S.modoPos || hayPosicion());                 // deshabilitado hasta Single/Double o una posición
}
function toggleSD(modo, n, btn) {
  if (S.modoPos === modo) { S.modoPos = null; quitarAuto(); refreshSD(); refreshToolVis(); S._lvlDirty = true; if (S.anOpen) renderAnalista({ typ: true }); return; }   // segundo toque: apaga y quita
  const hechos = proyectarFVG(n);
  if (!hechos) { S.modoPos = null; refreshSD(); refreshToolVis(); flashBtn(btn, S.lang === 'es' ? 'Sin FVG' : 'No FVG'); return; }
  S.modoPos = modo; refreshSD(); refreshToolVis(); S._lvlDirty = true;   // recalcula confirmaciones (Entry 1:2, Take profit)
}

/* ═══════════════ Share signal: exporta la gráfica + dibujos + panel de la señal (como Reaction Zones) ═══════════════ */
function posicionesActivas() { return (NIV.dibujos || []).filter((d) => d && (d.tipo === 'poslarga' || d.tipo === 'poscorta')); }   // incluye las colapsadas: la señal vale aunque la tarjeta esté oculta
function _efSenal(d) {   // valores efectivos de una posición (usa los propios; si no, replica el default de dibujo.js)
  const pe = d.pts[0].p, largo = d.tipo === 'poslarga';
  const geo = NIV._geo, vr = (geo && geo.pMax > geo.pMin) ? (geo.pMax - geo.pMin) : Math.abs(pe) * 0.02;
  const off = Math.min(Math.abs(pe) * 0.01, vr * 0.12) || Math.abs(pe) * 0.01;
  const pT = (d.pTarget != null) ? d.pTarget : pe + (largo ? off : -off);
  const pS = (d.pStop != null) ? d.pStop : pe - (largo ? off : -off) * 0.5;
  return { largo, pe, pT, pS };
}
function _lienzoGrafica() {   // captura de la gráfica + bandas FVG (sw-fx, debajo) + dibujos (.nv-cvh, encima), mismo orden que en vivo
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { return null; }
  if (!shot || !shot.width) return null;
  const cw = shot.width, ch = shot.height, base = document.createElement('canvas'); base.width = cw; base.height = ch;
  const bg = base.getContext('2d'); try { bg.drawImage(shot, 0, 0); } catch (_) {}
  try { const fx = $('sw-fx'); if (S.showFvg && fx && fx.width) bg.drawImage(fx, 0, 0, cw, ch); } catch (_) {}
  try { const nv = $('sw-cvwrap').querySelector('.nv-cvh'); if (nv && nv.width) bg.drawImage(nv, 0, 0, cw, ch); } catch (_) {}
  return base;
}
function compartirSenal() {
  const sh = $('sw-share'); const flash = (m) => flashBtn(sh, m);
  const pos = posicionesActivas();
  if (!pos.length) { flash(S.lang === 'es' ? 'Sin señal' : 'No signal'); return; }
  const chart = _lienzoGrafica(); if (!chart) { flash(S.lang === 'es' ? 'Error' : 'Error'); return; }
  const sym = S.activo.id || '', esDiv = esForex();
  const hora = new Date().toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
  const precio = (S.velas && S.velas.length) ? fmtPrecio(S.velas[S.velas.length - 1].close) : '—';
  const sig = pos.map(_efSenal);
  const ents = sig.map((s) => fmtPrecio(s.pe)), sls = sig.map((s) => fmtPrecio(s.pS)), tps = sig.map((s) => fmtPrecio(s.pT));
  const n = ents.length, lista = (arr) => arr.map((v, i) => `${i + 1}: ${v}`).join('\n');
  const txt = `SWEEP REVERSAL: SIGNAL\n\n${parLabel(S.activo)} · ${String(S.tf).toUpperCase()} · ${hora} UTC · Price ${precio}\n\nENTRY\n${lista(ents)}\n\nSTOP LOSS\n${lista(sls)}\n\nTAKE PROFIT\n${lista(tps)}\n\nRISK : REWARD  1:2\n\ndecfreedom.com · Sweep Reversal`;
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(() => flash(S.lang === 'es' ? 'Copiado ✓' : 'Copied ✓')).catch(() => {}); } catch (_) {}
  const W = 1180, BG = '#050608';
  const chartH = chart.width ? Math.round(W * (chart.height / chart.width)) : 0;
  const padX = 54, headH = 156, rowH = 56, rrH = 92, footH = 84;
  const H = chartH + headH + n * rowH + rrH + footH;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H;
  (async () => {
    const coin = await _cargarLogoActivo();   // CoinGecko (misma caché que la barra) -> spothq -> glifo
    const marca = (BRAND_IMG && BRAND_IMG.complete && BRAND_IMG.naturalWidth) ? BRAND_IMG : await cargarImgCORS(BRAND);
    g.fillStyle = BG; g.fillRect(0, 0, W, H);
    try { g.drawImage(chart, 0, 0, W, chartH); } catch (_) {}
    const y0 = chartH;
    g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y0 + 0.5); g.lineTo(W, y0 + 0.5); g.stroke();
    const ls = 72, lx = padX, ly = y0 + 30;
    g.save(); g.beginPath(); g.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, 6.2832); g.closePath();
    g.fillStyle = coin ? '#ffffff' : '#141b25'; g.fill();
    if (coin) { g.clip(); try { g.drawImage(coin, lx, ly, ls, ls); } catch (_) {} g.restore(); }
    else {   // sin imagen (forex, o cripto sin logo): insignia con el glifo/símbolo, SIEMPRE visible
      g.restore();
      const gl = esDiv ? (S.activo.ico || sym.slice(0, 3)) : (sym || S.activo.ico || '?');
      g.fillStyle = '#E8B84B'; g.font = '800 ' + (gl.length > 2 ? 22 : 30) + 'px "Plus Jakarta Sans",system-ui,sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(gl, lx + ls / 2, ly + ls / 2 + 1);
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    }
    g.strokeStyle = 'rgba(232,184,75,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, 6.2832); g.stroke();
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const tx = lx + ls + 24;
    g.fillStyle = '#E8B84B'; g.font = '800 40px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('Sweep', tx, y0 + 56);
    const hw = g.measureText('Sweep').width;
    g.fillStyle = '#e8ecf2'; g.font = '800 40px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(' Reversal', tx + hw, y0 + 56);
    g.fillStyle = '#8b95a1'; g.font = '600 18px "IBM Plex Mono",ui-monospace,monospace';
    g.fillText(`${parLabel(S.activo)}    ·    ${String(S.tf).toUpperCase()}    ·    ${hora} UTC    ·    Price ${precio}`, tx, y0 + 88);
    const colBlock = 250, xs = [padX, Math.round(W / 2 - colBlock / 2), W - padX - colBlock];
    const cols = [['ENTRY', ents, '#e8ecf2'], ['STOP LOSS', sls, '#ff5b6e'], ['TAKE PROFIT', tps, '#2ee86a']];
    const colY = y0 + headH;
    cols.forEach((c, ci) => {
      const cx = xs[ci]; g.textAlign = 'left';
      g.fillStyle = c[2]; g.font = '800 20px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(c[0], cx, colY);
      g.strokeStyle = c[2]; g.globalAlpha = .3; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx, colY + 13); g.lineTo(cx + colBlock, colY + 13); g.stroke(); g.globalAlpha = 1;
      c[1].forEach((v, i) => {
        const ry = colY + 46 + i * rowH;
        g.fillStyle = '#5a6570'; g.font = '700 17px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(String(i + 1), cx, ry);
        g.fillStyle = '#eef2f6'; g.font = '800 27px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(v, cx + 32, ry + 2);
      });
    });
    const rry = colY + 46 + n * rowH + 40; g.textAlign = 'center';
    g.fillStyle = '#8b95a1'; g.font = '700 18px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('RISK : REWARD', W / 2 - 60, rry);
    g.fillStyle = '#E8B84B'; g.font = '800 26px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('1 : 2', W / 2 + 90, rry + 1);
    const fy = H - footH;
    g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, fy, W, footH);
    g.strokeStyle = 'rgba(232,184,75,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, fy + 0.5); g.lineTo(W, fy + 0.5); g.stroke();
    g.textAlign = 'left'; g.textBaseline = 'middle'; let dx = padX;
    if (marca && marca.naturalWidth) { const mh = 46, mw = marca.naturalWidth * (mh / marca.naturalHeight); try { g.drawImage(marca, padX, fy + (footH - mh) / 2, mw, mh); } catch (_) {} dx = padX + mw + 18; }
    g.fillStyle = '#dfe5ec'; g.font = '700 19px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('decfreedom.com', dx, fy + footH / 2 + 1);
    g.fillStyle = '#E8B84B'; g.font = '800 19px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'right'; g.fillText('Sweep Reversal', W - padX, fy + footH / 2 + 1);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    try { cv.toBlob((b) => { if (!b) return; const url = URL.createObjectURL(b), a = document.createElement('a'); a.href = url; a.download = `DecFreedom-SweepReversal-${sym}-${S.tf}-${Date.now()}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 4000); }, 'image/png'); } catch (_) {}
  })();
}

/* ═══════════════ export ═══════════════ */
function cargarImgCORS(url) { return new Promise((res) => { if (!url) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }); }
/* Logo de la moneda activa para exportar: 1) CoinGecko (la MISMA caché 'aurex-logos' que usa la barra de
   cabecera), 2) spothq para cripto, 3) null -> el glifo (€/£/símbolo) como respaldo visible. */
function _logosActivoURLs() {
  const a = S.activo, out = [];
  try { const g = JSON.parse(localStorage.getItem('aurex-logos') || 'null'); if (g && g.datos && a.cg && g.datos[a.cg]) out.push(g.datos[a.cg]); } catch (_) {}
  if (!esForex() && a.id) out.push('https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/' + String(a.id).toLowerCase() + '.png');
  return out;
}
async function _cargarLogoActivo() { for (const u of _logosActivoURLs()) { const im = await cargarImgCORS(u); if (im && im.width) return im; } return null; }
function _imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
/* Lona COMPLETA para exportar: takeScreenshot() solo devuelve la lona de lightweight-charts, por eso faltaban la
   capa de estrategia (niveles, FVG, flecha), los dibujos del usuario y, con ello, "las fotos" de la imagen.
   Se compone en el mismo orden que en vivo (igual que compartirSenal), siempre, no solo con FVG activo. */
function _lienzoCompleto() {
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { return null; }
  if (!shot || !shot.width) return null;
  const cw = shot.width, ch = shot.height, base = document.createElement('canvas'); base.width = cw; base.height = ch;
  const bg = base.getContext('2d'); try { bg.drawImage(shot, 0, 0); } catch (_) {}
  try { const fx = $('sw-fx'); if (fx && fx.width) bg.drawImage(fx, 0, 0, cw, ch); } catch (_) {}
  try { const nv = $('sw-cvwrap').querySelector('.nv-cvh'); if (nv && nv.width) bg.drawImage(nv, 0, 0, cw, ch); } catch (_) {}
  return base;
}
async function exportar() {
  if (!S.chart || !S.serie) return;
  const shot = _lienzoCompleto(); if (!shot) return;
  const W = shot.width, H = shot.height, top = Math.max(56, Math.round(H * 0.085)), sym = S.activo.id || '';
  const imgCoin = await _cargarLogoActivo();          // CoinGecko (misma caché de la cabecera) -> spothq -> glifo
  const imgWm = await _imgLista(BRAND_IMG);           // espera la marca si aún estaba cargando
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top);
  g.fillStyle = '#07080b'; g.fillRect(0, 0, W, top);
  g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  const r = 15, cx = 20 + r, cy = Math.round(top * 0.47);
  if (imgCoin && imgCoin.width) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.closePath(); g.clip(); g.fillStyle = '#07080b'; g.fill(); try { g.drawImage(imgCoin, cx - r, cy - r, r * 2, r * 2); } catch (_) {} g.restore(); }
  else { g.fillStyle = '#15181e'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#c9d1d9'; g.font = '800 14px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(S.activo.ico || (sym || '?')[0], cx, cy + 1); g.textBaseline = 'alphabetic'; }   // divisas: su glifo (€ £ ¥), como en la cabecera
  const tx = cx + r + 12; g.textAlign = 'left';
  g.font = '800 18px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillStyle = '#eaecef'; g.fillText(parLabel(S.activo), tx, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText(String(S.tf).toUpperCase() + '  ·  ' + new Date().toLocaleString('en-US'), tx, cy + 15);
  g.textAlign = 'right'; g.font = '800 15px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillStyle = '#E8B84B'; g.fillText('Sweep Reversal', W - 18, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText('decfreedom.com', W - 18, cy + 15);
  try { g.drawImage(shot, 0, top); } catch (_) {}
  if (imgWm) { const wmH = 24, wmW = imgWm.naturalWidth * (wmH / imgWm.naturalHeight); g.save(); g.globalAlpha = .82; g.drawImage(imgWm, 18, out.height - wmH - 30, wmW, wmH); g.restore(); }
  try { const a = document.createElement('a'); a.download = 'DecFreedom-SweepReversal-' + sym + '-' + S.tf + '.png'; a.href = out.toDataURL('image/png'); a.click(); } catch (_) {}
}

function onResize() {}

export { S };
