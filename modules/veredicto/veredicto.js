/* veredicto.js · The Verdict — sección de Análisis.
 *
 * Motor: "Smart Trend Advanced" (modules/veredicto/smart-trend.js). Cripto, Bitcoin por defecto.
 * REUTILIZA la infraestructura ya probada de la plataforma, SIN tocar Sweep ni ninguna otra sección:
 *   - gráfica lightweight-charts (vendor de trading-demo) + serie "virtual" (velas-replay): tipo de vela
 *     (Heikin Ashi incluido) y replay.
 *   - cruceta uniforme, precio/eje uniformes, barra de dibujo compartida, capa de indicadores (botón I),
 *     selector de pares compartido (solo cripto), relojes de sesión, cuenta regresiva y export con marca.
 *
 * Esta sección NO arrastra nada de Sweep (ni FVG, ni analista, ni forex, ni dictamen): se reescribió
 * entera sobre el indicador que pidió el usuario. Dibuja las medias (e/eu/el + la BLANCA de 200), marca
 * cada señal con un rombo (gradiente de opacidad por tendencia) y proyecta la entrada más reciente
 * (stop bajo la blanca, objetivo 1:1.5) cuando se pulsa "Show me the entry".
 */
import { pintarCruceta, cursorDeEje } from '../../assets/js/niveles/cruceta.js?v=8';
import { montarAjustes, aplicarLC } from '../../assets/js/ajustes-grafica.js?v=6';
import { abrirSelectorPares, pintarLogoPar, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=12';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=83';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import * as D from '../sweep/datos.js?v=7';
import { serieVirtual, botonTipo, crearReplay, velasConReplay } from '../../assets/js/velas-replay.js?v=13';
import { decimales as decPrecio, fmtPrecio as fmtPrecioU, formatoLC, aplicarEjeLC } from '../../assets/js/precio.js?v=3';
import { streamVelas } from '../trading-demo/datos.js?v=3';
import { montarCapaInd } from '../indicadores/capa.js?v=22';
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';
import * as ST from './smart-trend.js?v=2';   // motor Smart Trend Advanced

const $ = (id) => document.getElementById(id);
const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;

/* Temporalidades (orden ascendente). Default 1H. Los ids son los que entiende el feed:
   6h/1D/1W nativas, 48h (= 2D) agregada por Catalyst; 8h/12h se agregan aquí desde 1h. */
const TFS = [
  { id: '1m', n: '1m' }, { id: '2m', n: '2m' }, { id: '3m', n: '3m' }, { id: '5m', n: '5m' },
  { id: '10m', n: '10m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' }, { id: '45m', n: '45m' },
  { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '3h', n: '3H' }, { id: '4h', n: '4H' },
  { id: '6h', n: '6H' }, { id: '8h', n: '8H' }, { id: '12h', n: '12H' },
  { id: '1D', n: '1D' }, { id: '48h', n: '2D' }, { id: '1W', n: '1W' }
];
const HRS_TF = { '1m': 1 / 60, '2m': 1 / 30, '3m': 0.05, '5m': 1 / 12, '10m': 1 / 6, '15m': 0.25, '30m': 0.5, '45m': 0.75, '1h': 1, '2h': 2, '3h': 3, '4h': 4, '6h': 6, '8h': 8, '12h': 12, '1D': 24, '48h': 48, '1W': 168 };
const BINANCE_IV = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '1D': '1d', '1W': '1w' };
const AGG_LOCAL = { '8h': { base: '4h', sec: 28800 }, '12h': { base: '6h', sec: 43200 } };   // 8h desde 4h (500 velas), 12h desde 6h (500 velas): máxima historia para que la EMA 200 converja

const S = {
  activo: { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', ico: '', cg: 'bitcoin' },   // The Verdict arranca en Bitcoin
  tf: '15m', velas: [], chart: null, serie: null, LC: null, barra: null,
  lang: 'en', sideOpen: true, gen: 0, _fetchAt: 0,
  alertOn: 0, _audioCtx: null, _lastSigTime: null,   // campana: avisa cuando aparece una señal long/short
  _st: null, _stKey: '', _proy: null, _vlineT0: 0,    // resultado del motor, proyección mostrada, animación de la vertical
  cfg: { corto: 20, largo: 200, filtro: true, rr: 1.5, gE: 1.6, gB: 2.2, cE: '#E8B84B', cB: '#eef2f8', cLong: '#1ef257', cShort: '#ff0000', tLong: '#ffffff', tShort: '#ffe11a' },   // ajustes del indicador Smart Trend (panel de configuración)
  _od: null, _ordZonas: [], _ordCv: null,             // clic derecho Spot (orden.js): operar / alerta / set position
  _capa: null, _capaEst: null,
  _ws: null, _wsKey: '', _wsTickAt: 0, _cursor: null, _raf: null, _timer: null, _clk: null
};

function simboloDato(a) { return (a || S.activo).s; }
function parLabel(a) { a = a || S.activo; return (a.id || 'BTC') + '/USDT'; }

/* ═══════════════ CSS ═══════════════ */
function estilos() {
  if ($('vd-css')) return;
  const s = document.createElement('style'); s.id = 'vd-css';
  s.textContent = `
  #vd-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .vd-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #13151a;flex:0 0 auto;flex-wrap:nowrap}
  .vd-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .vd-back:hover{color:#E8B84B;border-color:#C9A84B}
  .vd-sep{width:1px;height:22px;background:#232c38}
  .vd-coin,.vd-tfsel{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;white-space:nowrap}
  .vd-coin:hover,.vd-tfsel:hover{border-color:#C9A84B}
  .vd-coin i{width:20px;height:20px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;font-size:12px;line-height:20px;text-align:center;flex:0 0 auto}
  .vd-coin i svg{width:100%;height:100%;border-radius:50%;display:block}
  .vd-coin b{font-weight:800}
  .vd-coin span{color:#8b95a1;font-weight:600;font-size:12px}
  .vd-chev{opacity:.7;display:inline-flex}
  .vd-pxbox{display:inline-flex;align-items:baseline;gap:7px;margin-left:2px}
  .vd-px{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb}
  .vd-chg{font:600 12px 'IBM Plex Mono',monospace}
  .vd-spacer{flex:1 1 auto}
  .vd-ico{width:34px;height:34px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;cursor:pointer;display:grid;place-items:center}
  .vd-ico:hover{color:#fff;border-color:#C9A84B}
  .vd-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .vd-showme{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 14px;border-radius:9px;border:1px solid #C9A84B;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;white-space:nowrap;box-shadow:0 2px 7px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.4)}
  .vd-showme:hover{filter:brightness(1.07)}
  .vd-showme.on{background:#1b1407;color:#E8B84B;border:1px solid #C9A84B;box-shadow:none}
  .vd-shared{background:#0c0d11;color:#E8B84B;border:1px solid #3a4250;box-shadow:none}
  .vd-shared:hover{filter:none;border-color:#C9A84B;background:#1b1407}
  .vd-shared.on{background:#1b1407;color:#ffd978;border:1px solid #C9A84B}
  .vd-cd{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px 0 9px;border-radius:9px;border:1px solid #1d2026;background:#08090c}
  .vd-cd b{font:800 13px 'IBM Plex Mono',monospace;color:#e8eef5;letter-spacing:.02em;min-width:46px;text-align:right}
  .vd-cd-ring{width:16px;height:16px;border-radius:50%;background:conic-gradient(#E8B84B calc(var(--p,0)*1turn), #1d2026 0);position:relative;flex:0 0 auto}
  .vd-cd-ring::after{content:'';position:absolute;inset:3px;border-radius:50%;background:#08090c}
  .vd-cd.soon{border-color:rgba(232,184,75,.55)}
  .vd-cd.soon b{color:#E8B84B}
  .vd-stage{flex:1 1 auto;display:flex;min-height:0}
  .vd-cvwrap{position:relative;flex:1 1 auto;min-width:0;cursor:crosshair}
  .vd-cv{position:absolute;inset:0}
  .vd-fx,.vd-cross,.vd-ord{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .vd-fx{z-index:2}.vd-ord{z-index:2}.vd-cross{z-index:3}
  .vd-wm{position:absolute;left:64px;bottom:40px;z-index:1;opacity:.85;pointer-events:none}
  .vd-wm img{height:42px;width:auto;display:block;filter:drop-shadow(0 2px 9px rgba(0,0,0,.95))}
  .vd-spin{position:absolute;inset:0;display:grid;place-items:center;z-index:5;color:#8b95a1;font:600 14px 'Plus Jakarta Sans',system-ui,sans-serif;background:#05070a}
  .vd-side{flex:0 0 auto;width:258px;border-left:1px solid #13151a;display:flex;flex-direction:column;min-height:0;overflow:auto}
  .vd-side[hidden]{display:none}
  .vd-clocks{display:flex;gap:10px;padding:12px 12px 6px}
  .vd-clock{flex:1 1 0;border:1px solid #232c38;border-radius:12px;padding:9px 8px;text-align:center;background:#0b0f15;transition:border-color .4s ease}
  .vd-clock.vd-on{border-color:#2ee86a;box-shadow:0 0 0 1px rgba(46,232,106,.25) inset}
  @keyframes vd-pg{0%,100%{box-shadow:0 0 0 0 rgba(46,232,106,0),0 0 9px rgba(46,232,106,.3)}50%{box-shadow:0 0 0 2px rgba(46,232,106,.6),0 0 24px rgba(46,232,106,.85)}}
  @keyframes vd-po{0%,100%{box-shadow:0 0 0 0 rgba(255,176,32,0),0 0 9px rgba(255,176,32,.3)}50%{box-shadow:0 0 0 2px rgba(255,176,32,.6),0 0 22px rgba(255,176,32,.85)}}
  @keyframes vd-pr{0%,100%{box-shadow:0 0 0 0 rgba(255,80,96,0),0 0 10px rgba(255,80,96,.35)}50%{box-shadow:0 0 0 2px rgba(255,80,96,.7),0 0 26px rgba(255,80,96,.95)}}
  .vd-clock.vd-ph-green{border-color:#2ee86a;animation:vd-pg 1.6s ease-in-out infinite}
  .vd-clock.vd-ph-orange{border-color:#ffb020;animation:vd-po 1.2s ease-in-out infinite}
  .vd-clock.vd-ph-red{border-color:#ff5060;animation:vd-pr .8s ease-in-out infinite}
  .vd-clock.vd-ph-orange .vd-now{color:#ffb020}.vd-clock.vd-ph-red .vd-now{color:#ff6070}
  @media (prefers-reduced-motion:reduce){.vd-clock.vd-ph-green,.vd-clock.vd-ph-orange,.vd-clock.vd-ph-red{animation:none}}
  .vd-clock h4{margin:0 0 6px;font:800 11px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.08em;color:#cdd7e2}
  .vd-dial{width:64px;height:64px;margin:0 auto 5px}
  .vd-clock .vd-now{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb;letter-spacing:.02em}
  .vd-clock .vd-win{font:600 10px 'Plus Jakarta Sans',system-ui,sans-serif;color:#7d8794;margin-top:1px}
  .vd-clock.vd-on .vd-now{color:#2ee86a}
  .vd-sess{font:700 11px 'Plus Jakarta Sans',system-ui,sans-serif;text-align:center;padding:2px 12px 8px;letter-spacing:.04em}
  .vd-sess.in{color:#2ee86a}.vd-sess.out{color:#8b95a1}
  .vd-st-h{font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.06em;color:#eef4fb;padding:10px 14px 6px;border-top:1px solid #13151a}
  .vd-st{padding:2px 12px 14px}
  .vd-st-row{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;margin:6px 0;border:1px solid #232c38;border-radius:10px;background:#08090d;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#aeb9c6}
  .vd-st-row b{font:800 13px 'IBM Plex Mono',monospace;color:#eef4fb}
  .vd-st-row.long b{color:#2ee86a}.vd-st-row.short b{color:#ff5b6e}
  .vd-st-row.sl b{color:#ff5b6e}.vd-st-row.tp b{color:#2ee86a}
  .vd-st-proy[hidden]{display:none}
  .vd-tfmenu-wrap{position:fixed;z-index:4200;background:#08090c;border:1px solid #1d2026;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .vd-tfmenu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:200px}
  .vd-tfi{height:30px;border-radius:7px;border:1px solid #232c38;background:#0c0d11;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
  .vd-tfi:hover{border-color:#3a4654;color:#eaf0f6}
  .vd-tfi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .vd-discov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(6,8,11,.8);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .3s ease}
  .vd-discov.on{opacity:1}
  .vd-disc-card{width:min(560px,100%);max-height:calc(100dvh - 36px);overflow:auto;box-sizing:border-box;padding:22px 24px;border-radius:16px;display:flow-root;background:linear-gradient(180deg,rgba(15,17,21,.99),rgba(9,10,13,.99));border:1px solid #5c4a1e;box-shadow:0 26px 70px rgba(0,0,0,.66),inset 0 1px 0 rgba(247,219,141,.12),0 6px 0 #352810;color:#d4dae1;font-family:'Plus Jakarta Sans',system-ui,sans-serif;transform:translateY(14px);transition:transform .3s ease}
  .vd-discov.on .vd-disc-card{transform:none}
  .vd-disc-fl{float:right;width:130px;height:130px;margin:0 0 8px 18px;shape-outside:margin-box;user-select:none;pointer-events:none}
  .vd-disc-fl img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 15px rgba(0,0,0,.55))}
  .vd-disc-h{font:700 16px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;color:#E8B84B;margin:0 0 10px}
  .vd-disc-card p{font-size:12.7px;line-height:1.6;color:#c4ccd4;margin:0 0 9px}
  .vd-disc-card p b{color:#eaeff4}
  .vd-disc-chk{display:flex;align-items:flex-start;gap:10px;clear:both;margin:12px 0 0;cursor:pointer;font-size:12.3px;line-height:1.5;color:#d4dae1}
  .vd-disc-chk input{flex:none;width:19px;height:19px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer}
  .vd-disc-ok{clear:both;display:block;width:100%;margin-top:16px;height:46px;border:1px solid #C9A84B;border-radius:12px;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 14px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.03em;cursor:pointer}
  .vd-disc-ok:disabled{opacity:.45;cursor:not-allowed}
  .vd-modal{position:fixed;inset:0;z-index:4300;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .vd-modal-box{width:min(560px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #1d2026;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6)}
  .vd-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #13151a;position:sticky;top:0;background:#0b0f15}
  .vd-modal-h b{font:800 17px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;letter-spacing:.02em;flex:1}
  .vd-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;cursor:pointer;font-size:16px;flex:0 0 auto}
  .vd-modal-lang{height:30px;min-width:34px;padding:0 9px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#E8B84B;cursor:pointer;font:800 11px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.04em;flex:0 0 auto;margin-right:2px}
  .vd-modal-lang:hover{border-color:#C9A84B}
  .vd-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.55}
  .vd-modal-b p{margin:0 0 10px}
  .vd-modal-b h4{margin:14px 0 7px;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#eef4fb;letter-spacing:.06em;text-transform:uppercase}
  .vd-modal-b ol{margin:0;padding:0;list-style:none;counter-reset:sm}
  .vd-modal-b ol li{counter-increment:sm;position:relative;padding:0 0 9px 30px;line-height:1.5}
  .vd-modal-b ol li::before{content:counter(sm);position:absolute;left:0;top:0;width:20px;height:20px;border-radius:6px;background:#0c0d11;border:1px solid #1d2026;color:#E8B84B;font:800 11px 'IBM Plex Mono',monospace;display:grid;place-items:center}
  .vd-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5}
  @media(max-width:820px){.vd-side{display:none}}
  `;
  document.head.appendChild(s);
}

const CHEV = '<svg class="vd-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
const IC_EXP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>';
const IC_HELP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>';
const IC_CLOCK = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/></svg>';
const IC_BELL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
const IC_EYE = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const IC_STACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 12l9 5 9-5"/><path d="M3 16l9 5 9-5"/></svg>';

/* ═══════════════ apertura ═══════════════ */
export async function abrirVeredicto() {
  if ($('vd-overlay')) return;
  estilos();
  const ov = document.createElement('div'); ov.id = 'vd-overlay';
  ov.innerHTML = `
    <div class="vd-top">
      <button class="vd-back" id="vd-back">${IC_BACK}Back</button>
      <button class="vd-ico" id="vd-help" title="How it works">${IC_HELP}</button>
      <div class="vd-sep"></div>
      <button class="vd-coin" id="vd-coin"><i id="vd-coin-ic"></i><b id="vd-coin-nm">BTC</b><span>/USDT</span>${CHEV}</button>
      <button class="vd-tfsel" id="vd-tfsel"><b id="vd-tfsel-n">1H</b>${CHEV}</button>
      <button class="vd-ico" id="vd-tipo" title="Chart type"></button>
      <button class="vd-ico" id="vd-replay" title="Bar replay"></button>
      <div class="vd-pxbox"><b class="vd-px" id="vd-px"></b><span class="vd-chg" id="vd-chg"></span></div>
      <div class="vd-spacer"></div>
      <button class="vd-showme" id="vd-showme" title="Show the most recent entry">${IC_EYE}<span id="vd-showme-t">Show me the entry</span></button>
      <button class="vd-showme vd-shared" id="vd-shared" title="Project up to 2 staggered entries from price to the white line">${IC_STACK}<span id="vd-shared-t">Shared Entry</span></button>
      <button class="vd-ico vd-bell" id="vd-bell" title="Alert on new long/short signal">${IC_BELL}</button>
      <div class="vd-cd" id="vd-cd" title="Next candle"><span class="vd-cd-ring" id="vd-cd-ring"></span><b id="vd-cd-v">--:--</b></div>
      <button class="vd-ico ob-indbtn" id="vd-ind" data-ind title="Indicators">I</button>
      <button class="vd-ico" id="vd-exp" title="Export image">${IC_EXP}</button>
    </div>
    <div class="vd-stage">
      <div class="vd-cvwrap" id="vd-cvwrap">
        <div class="vd-cv" id="vd-cv"></div>
        <canvas class="vd-fx" id="vd-fx"></canvas>
        <canvas class="vd-cross" id="vd-cross"></canvas>
        <div class="vd-wm"><img src="${LOGO}" alt=""></div>
        <div class="vd-spin" id="vd-spin">Loading market data…</div>
      </div>
    </div>`;
  document.body.appendChild(ov);
  $('vd-back').onclick = cerrar;
  $('vd-coin').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('vd-coin'), { actual: S.activo.id, soloCripto: true, alSeleccionar: (id, par) => elegir(par) }); };
  $('vd-tfsel').onclick = (e) => { e.stopPropagation(); menuTfs($('vd-tfsel')); };
  { const bl = $('vd-bell'); if (bl) { bl.classList.toggle('on', !!S.alertOn); bl.onclick = (e) => { e.stopPropagation(); toggleAlerta(bl); }; } }
  { const sm = $('vd-showme'); if (sm) sm.onclick = (e) => { e.stopPropagation(); toggleEntrada(); }; }
  { const sh = $('vd-shared'); if (sh) sh.onclick = (e) => { e.stopPropagation(); toggleCompartidas(); }; }
  { const hb = $('vd-help'); if (hb) hb.onclick = (e) => { e.stopPropagation(); abrirComoFunciona(); }; }
  // "How it works" guiado (26 dic): 1ª vez recorrido completo (y al entrar por primera vez tras el disclaimer); despues, la guia escrita.
  import(new URL('../../assets/js/tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('../../assets/js/tutor/guias/veredicto.js?v=1', import.meta.url).href);
    const vivo = () => !!document.getElementById('vd-cvwrap') && !document.querySelector('.vd-discov'); const hb = $('vd-help'); if (!hb) return;
    hb.onclick = async (e) => { e.stopPropagation(); if (TU.primeraVez('veredicto')) await TU.guiar({ id: 'veredicto', pasos: G.pasos(), vivo }); else abrirComoFunciona(); };
    let n = 0; const esp = setInterval(() => { n++; if (!document.getElementById('vd-cvwrap') || n > 600) { clearInterval(esp); return; } if (document.querySelector('.vd-discov')) return; clearInterval(esp); TU.autoArrancar({ id: 'veredicto', pasos: G.pasos, espera: 3000, vivo }); }, 500);
  }).catch(() => {});
  $('vd-exp').onclick = exportar;
  window.addEventListener('resize', onResize);
  pintarCoin(); pintarTfs(); renderShowme();
  tick1s(); if (!S._clk) S._clk = setInterval(tick1s, 1000);
  await montarChart();
  NIV.seccion = 'veredicto';
  try { S.barra = montarBarra($('vd-cvwrap')); } catch (_) { S.barra = null; }
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('vd-cvwrap'), el: $('vd-ind'), lang: () => S.lang, maxOsc: 2, hoverClic: true, getVelas: () => (S.velas || []).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), estado: S._capaEst }); } catch (_) { S._capa = null; }
  registrarEstrategia(dibujarST);
  try { conectarOrdenes(); } catch (_) {}   // clic derecho Spot (operar / alerta / set position), misma dinámica que Confluence
  S._raf = requestAnimationFrame(rafLoop);
  cargar();
  if (!discOK()) mostrarDisc();
}

function remontarCapa() {
  let est = null; try { est = S._capa && S._capa.estado && S._capa.estado(); if (S._capa) S._capa.destruir(); } catch (_) {} S._capa = null;
  try { S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('vd-cvwrap'), el: $('vd-ind'), lang: () => S.lang, maxOsc: 2, hoverClic: true, getVelas: () => (S.velas || []).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), estado: est || S._capaEst }); } catch (_) {}
}

function cerrar() {
  cerrarStream(); try { S._rep && S._rep.destruir(); } catch (_) {} S._rep = null;
  try { cerrarComoFunciona(); } catch (_) {}
  try { clearInterval(S._timer); } catch (_) {} S._timer = null;
  try { clearInterval(S._clk); } catch (_) {} S._clk = null;
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { if (S._capa) { try { S._capaEst = S._capa.estado && S._capa.estado(); } catch (_) {} S._capa.destruir && S._capa.destruir(); } } catch (_) {} S._capa = null;
  try { cerrarConfigST(); } catch (_) {}
  try { quitarShowEntry(); } catch (_) {}   // retira la proyección efímera de "Show me the entry"
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S.barra && S.barra.desmontar && S.barra.desmontar(); } catch (_) {} S.barra = null;
  try { const w = $('vd-cvwrap'); if (w) { delete w.dataset.ordChart; delete w.dataset.ordLoading; delete w.dataset.ordenLista; } } catch (_) {} S._od = null; S._ordCv = null; S._ordZonas = [];
  try { S.chart && S.chart.remove(); } catch (_) {} S.chart = null;
  window.removeEventListener('resize', onResize);
  try { const st = document.getElementById('vd-alert-stack'); if (st) st.remove(); } catch (_) {}
  const ov = $('vd-overlay'); if (ov) ov.remove();
}

/* ═══════════════ gráfica ═══════════════ */
async function montarChart() {
  const LC = await lib(); S.LC = LC;
  const chart = LC.createChart($('vd-cv'), {
    autoSize: true, localization: { locale: 'en' },
    layout: { background: { type: 'solid', color: '#05070a' }, textColor: '#8b95a1', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, attributionLogo: false },
    grid: { vertLines: { color: 'rgba(255,255,255,.028)' }, horzLines: { color: 'rgba(255,255,255,.028)' } },
    rightPriceScale: { borderColor: '#222b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#222b35', timeVisible: true, secondsVisible: false, rightOffset: 4, barSpacing: 10, minBarSpacing: 0.5 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart; aplicarEjeLC(chart);
  S.serie = serieVirtual({ clave: 'veredicto', chart, LC, opciones: { priceLineVisible: true, lastValueVisible: true }, onCambio: () => { remontarCapa(); } });
  botonTipo($('vd-tipo'), { clave: 'veredicto', serie: S.serie, es: () => S.lang === 'es' });
  if (!S._velasFull) S._velasFull = velasConReplay(S, () => S._rep);
  S._rep = crearReplay({ host: $('vd-cvwrap'), chart, boton: $('vd-replay'), es: () => S.lang === 'es', getVelas: () => S._velasFull(),
    aplicar: (vis, viva) => { try { S.serie.setData(vis); if (viva) S.serie.update(viva); } catch (_) {} try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} pintarPrecio(); },
    vivo: (c) => { try { S.serie.update(c); } catch (_) {} pintarPrecio(); },
    alSalir: () => { try { S.serie.setData(S._velasFull()); } catch (_) {} try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} try { S.chart.timeScale().scrollToRealTime(); } catch (_) {} pintarPrecio(); cargar(true); } });
  try { S._aj = montarAjustes({ host: $('vd-cv'), getChart: () => S.chart, getSeries: () => [S.serie], caps: { cursor: false } }); } catch (_) {}
  const wrap = $('vd-cvwrap'), cvEl = $('vd-cv');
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
    if (S._capa && S._capa.lineaEn && S._capa.lineaEn(x, y)) { cvEl.style.cursor = 'pointer'; S._cursor = { x, y }; dibujarCruz(); return; }
    if (maLineaEn(x, y)) { cvEl.style.cursor = 'pointer'; S._cursor = { x, y }; dibujarCruz(); return; }   // sobre una media Smart Trend: manita (clic abre su configuración)
    { const h = hitST(x, y); S._hoverST = h; if (h != null) { cvEl.style.cursor = 'pointer'; S._cursor = { x, y }; dibujarCruz(); return; } }   // sobre un juez, la etiqueta LONG/SHORT o un rombo: manita y zoom (el bucle rAF repinta solo)
    S._cursor = { x, y };
    let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
    let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
    const cur = cursorDeEje(x, y, { x1, y1: wrap.clientHeight - tsH, yTime: wrap.clientHeight - tsH });
    cvEl.style.cursor = (cur === 'crosshair') ? '' : cur;
    dibujarCruz();
  });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; S._hoverST = null; dibujarCruz(); });
  wrap.addEventListener('mousedown', (e) => {
    if (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-topbar,.nv-pop,.nv-pop-menu,.nv-tools-tab,.mc-modal')) return;
    if (NIV.herr && NIV.herr !== 'cursor') return;
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (S._capa && S._capa.lineaEn) { const lid = S._capa.lineaEn(x, y); if (lid) { e.preventDefault(); e.stopPropagation(); try { S._capa.abrirLinea(lid); } catch (_) {} return; } }
    if (maLineaEn(x, y)) { e.preventDefault(); e.stopPropagation(); abrirConfigST(); return; }   // clic en una media Smart Trend: abre su configuración
    if (hitST(x, y) != null) { e.preventDefault(); e.stopPropagation(); abrirConfigST(); }   // clic en un juez / etiqueta / rombo: solo abre los ajustes del indicador
  }, true);
}
/* ¿Hay un juez, etiqueta o rombo de The Verdict bajo (x, y)? Devuelve el índice de la señal o null. */
function hitST(x, y) {
  const hs = S._hits; if (!hs || !hs.length) return null;
  for (let k = hs.length - 1; k >= 0; k--) { const h = hs[k]; if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h.id; }
  return null;
}

function dibujarCruz() {
  const cross = $('vd-cross'), wrap = $('vd-cvwrap'); if (!cross || !wrap || !S.chart || !S.serie) return;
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

const fmtPrecio = fmtPrecioU;
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; try { S.serie.applyOptions({ priceFormat: formatoLC(v[v.length - 1].close) }); } catch (_) {} }

/* hook de estrategia (dibuja sobre el canvas vd-fx cada frame) */
let _dibEstrategia = null;
function registrarEstrategia(fn) { _dibEstrategia = fn; }

/* ═══════════════ clic derecho Spot (orden.js) — mismo menú que Confluence/VWAP Pro ═══════════════
   Operar spot · poner alerta · set position. Se dibuja en un overlay propio (vd-ord) que NO intercepta
   el ratón; el loop (rafLoop) llama a _od.pintar con la geometría del eje de precios. */
function conectarOrdenes() {
  const wrap = $('vd-cvwrap'); if (!wrap) return;
  let oc = $('vd-ord'); if (!oc) { oc = document.createElement('canvas'); oc.id = 'vd-ord'; oc.className = 'vd-ord'; wrap.appendChild(oc); } S._ordCv = oc;
  if (wrap.dataset.ordLoading || wrap.dataset.ordChart) return;
  wrap.dataset.ordLoading = '1';
  import(new URL('../../assets/js/orden.js?v=162', import.meta.url).href).then((od) => {
    S._od = od;
    od.conectar({
      canvas: wrap, capturaDoc: true,
      precioEn: (yy) => { try { const p = S.serie && S.serie.coordinateToPrice(yy); return (p != null && isFinite(p) && p > 0) ? p : 0; } catch (_) { return 0; } },
      precioActual: () => { const v = S.velas; return (v && v.length) ? v[v.length - 1].close : 0; },
      par: () => (S.activo && S.activo.id) || '',
      simbolo: () => (S.activo && S.activo.s) || '',
      repintar: () => {}
    });
    od.clicCancelar(wrap, () => S._ordZonas || [], () => {});
    wrap.dataset.ordChart = '1'; delete wrap.dataset.ordLoading;
  }).catch(() => { delete wrap.dataset.ordLoading; });
}
function pintarOrdenes() {
  const oc = S._ordCv, wrap = $('vd-cvwrap'); if (!oc || !S._od || !wrap || !S.serie) { if (oc && oc.width) { try { oc.getContext('2d').clearRect(0, 0, oc.width, oc.height); } catch (_) {} } S._ordZonas = []; return; }
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = wrap.clientWidth, h = wrap.clientHeight;
  if (oc.width !== Math.round(w * dpr) || oc.height !== Math.round(h * dpr)) { oc.width = Math.round(w * dpr); oc.height = Math.round(h * dpr); oc.style.width = w + 'px'; oc.style.height = h + 'px'; }
  const g = oc.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  try {
    const pMax = S.serie.coordinateToPrice(0), pMin = S.serie.coordinateToPrice(h);
    if (!(isFinite(pMax) && isFinite(pMin) && pMax > pMin)) { S._ordZonas = []; return; }
    const Y = (p) => { try { const y = S.serie.priceToCoordinate(p); if (y != null && isFinite(y)) return y; } catch (_) {} return h * (pMax - p) / (pMax - pMin); };
    let pw = 56; try { pw = S.chart.priceScale('right').width() || 56; } catch (_) {}
    const x1 = Math.max(40, w - pw);
    S._ordZonas = S._od.pintar(g, { x1, y1: h, Y, pMin, pMax, simbolo: (S.activo && S.activo.s) || '' }) || [];
  } catch (_) { S._ordZonas = []; }
}

/* geometría de la gráfica (igual que el resto de secciones) */
function geoBar() {
  const chart = S.chart, serie = S.serie, body = $('vd-cvwrap');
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
  const fx = $('vd-fx'), wrap = $('vd-cvwrap'); if (!fx || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (_dibEstrategia) { try { _dibEstrategia(g, W, H, S); } catch (_) {} }
  try { pintarOrdenes(); } catch (_) {}   // órdenes/alertas del clic derecho Spot (overlay propio)
}

/* ═══════════════ MOTOR: calcula (con caché) y refresca estado/alerta ═══════════════ */
function estST() {
  const v = S.velas; if (!v || v.length < 5) { S._st = null; return null; }
  const c = S.cfg, key = v.length + '|' + v[v.length - 1].time + '|' + S.tf + '|' + S.activo.s + '|' + (S._rep && S._rep.activo() ? 1 : 0) + '|' + c.corto + '|' + c.largo + '|' + (c.filtro ? 1 : 0) + '|' + c.rr;
  if (key === S._stKey && S._st) return S._st;
  S._stKey = key;
  let res = null; try { res = ST.computar(v, { corto: c.corto, largo: c.largo, filtro: c.filtro, rr: c.rr }); } catch (_) { res = null; }
  S._st = res;
  // alerta por nueva señal (long/short)
  const u = res && ST.ultimaSenal(res);
  const t = u ? u.time : null;
  if (t !== S._lastSigTime) { const prev = S._lastSigTime; S._lastSigTime = t; if (prev != null && t != null && u) { if (S.alertOn) dispararAlerta(u.side); } }   // la campana avisa; NO se auto-proyecta nada (los botones solo se activan al tocarlos)
  // la proyección persiste hasta que el precio toca SL o TP; ahí se retira sola
  if (S._proy) { try { const r = ST.resolver(S._proy, v); if (r.estado !== 'abierta') { quitarShowEntry(); renderShowme(); } } catch (_) {} }
  renderEstado();
  return res;
}

/* ═══════════════ DIBUJO Smart Trend: medias + rombos + proyección (colores/grosores desde S.cfg) ═══════════════ */
function dibujarST(g, W, H) {
  const res = estST(); const v = S.velas; if (!res || !v || !v.length || !S.chart || !S.serie) return;
  const ts = S.chart.timeScale(), serie = S.serie, now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  let x1 = W; try { x1 = ts.width() || W; } catch (_) {}
  let y1 = H; try { const pn = S.chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) {}
  const X = (i) => { try { const c = ts.logicalToCoordinate(i); return c == null ? null : c; } catch (_) { return null; } };
  const Y = (p) => { try { const c = serie.priceToCoordinate(p); return c == null ? null : c; } catch (_) { return null; } };
  let vr = null; try { vr = ts.getVisibleLogicalRange(); } catch (_) {}
  const n = v.length, iA = vr ? Math.max(0, Math.floor(vr.from) - 1) : 0, iB = vr ? Math.min(n - 1, Math.ceil(vr.to) + 1) : n - 1;
  g.save(); g.beginPath(); g.rect(0, 0, x1, y1); g.clip();

  // ── Canal eu/el (relleno muy tenue entre la EMA de máximos y la de mínimos) ──
  { const ea = res.eu, eb = res.el; g.fillStyle = 'rgba(143,179,255,.06)'; let seg = [];
    const flush = () => { if (seg.length > 1) { g.beginPath(); seg.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); for (let k = seg.length - 1; k >= 0; k--) g.lineTo(seg[k][0], seg[k][2]); g.closePath(); g.fill(); } seg = []; };
    for (let i = iA; i <= iB; i++) { if (ea[i] == null || eb[i] == null) { flush(); continue; } const x = X(i), ya = Y(ea[i]), yb = Y(eb[i]); if (x == null || ya == null || yb == null) { flush(); continue; } seg.push([x, ya, yb]); } flush(); }

  // ── Barras tipo volumen de la media BLANCA hacia las velas (detrás de las medias y de los conectores) ──
  dibujarBarrasVol(g, res, v, iA, iB, X, Y, now);

  // ── Medias con "iluminación random" muy leve (brillo que recorre la línea) ──
  const linea = (arr, color, w, glow, fuerza) => {
    let pen = false; g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = color; g.lineWidth = w; g.beginPath();
    for (let i = iA; i <= iB; i++) { const val = arr[i]; if (val == null) { pen = false; continue; } const x = X(i), y = Y(val); if (x == null || y == null) { pen = false; continue; } if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y); }
    g.stroke();
    if (glow) {   // brillo que RECORRE la línea, aditivo y SIN shadowBlur (barato: no satura el hilo → la cruceta va fluida)
      const F = fuerza || 1, span = Math.max(1, iB - iA), win = 22;
      const head = iA + ((now / 32) % (span + win * 2)) - win;   // entra por la izquierda y sale por la derecha
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = color;
      for (let i = iA; i < iB; i++) { const val = arr[i], v2 = arr[i + 1]; if (val == null || v2 == null) continue; const d0 = Math.abs(i - head); if (d0 > win) continue; const k = 1 - d0 / win, a = k * 0.8 * F; if (a <= 0.03) continue; const x = X(i), y = Y(val), x2 = X(i + 1), y2 = Y(v2); if (x == null || y == null || x2 == null || y2 == null) continue; g.globalAlpha = a; g.lineWidth = w + 2.6 * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  };
  linea(res.blanca, S.cfg.cB, S.cfg.gB, true, 1);     // la media BLANCA (larga): iluminación bien visible
  linea(res.e, S.cfg.cE, S.cfg.gE, true, 0.9);        // EMA corta: iluminación también visible

  // ── Rombos de señal (gradiente de opacidad por racha; flotabilidad; iluminación leve; pico adaptativo) ──
  const pMax = serie.coordinateToPrice(0), pMin = serie.coordinateToPrice(y1);
  const rango = (pMax != null && pMin != null && pMax > pMin) ? (pMax - pMin) : null;   // rango de precio a la vista (para el pico adaptativo)
  S._hits = []; try { window.__vdHits = S._hits; } catch (_) {}   // zonas de toque de jueces, etiquetas y rombos (manita, zoom al pasar y clic → ajustes); __vdHits solo para pruebas
  res.senales.forEach((sg) => {
    if (sg.i < iA || sg.i > iB) return;
    const largo = sg.side === 'long', x = X(sg.i); if (x == null) return;
    const esc = (S._hoverST === sg.i) ? 1.28 : 1;   // zoom suave del conjunto (rombo + etiqueta + juez) al pasar el cursor
    const c = v[sg.i], anchorP = largo ? c.low : c.high;   // la vela que DISPARA la señal; el rombo cuelga de su extremo
    const yAnchor = Y(anchorP); if (yAnchor == null) return;
    // opacidad: TODOS bien visibles. El primero de la racha a tope; los siguientes bajan poco (nunca apagados)
    let alpha = Math.max(0.6, 1 - sg.k * 0.12);
    if (sg.ultimoDeRun) alpha = Math.max(alpha, 0.85);
    // pico adaptativo: cerca de la media BLANCA -> pico corto; lejos -> pico MÁS estirado
    const whiteVal = res.blanca[sg.i];
    let tip = 16;
    if (whiteVal != null && rango) { const frac = Math.min(1, Math.abs(anchorP - whiteVal) / (rango * 0.3)); tip = 13 + frac * 22; }
    // SACAR el rombo fuera del cluster de velas: por encima (short) / por debajo (long) de la vela Y de ambas
    // medias, sin pisarlas; una línea punteada fina + un puntito en la vela lo conectan con su vela.
    const yW = res.blanca[sg.i] != null ? Y(res.blanca[sg.i]) : yAnchor, yE = res.e[sg.i] != null ? Y(res.e[sg.i]) : yAnchor;
    const bob = Math.sin(now / 700 + sg.i * 0.5) * 2.0, margin = 26;
    let yR = largo ? (Math.max(yAnchor, yW, yE) + margin + bob) : (Math.min(yAnchor, yW, yE) - margin - bob);
    yR = Math.max(12, Math.min(y1 - 12, yR));   // nunca fuera de la gráfica
    dibujarConector(g, x, yAnchor, yR, largo, largo ? S.cfg.cLong : S.cfg.cShort, alpha);
    dibujarRombo(g, x, yR, largo, alpha, now, tip, esc, sg.i);
    if (sg.k === 0) dibujarEtiquetaSenal(g, x, yR, tip, largo, now, esc, sg.i);   // etiqueta SOLO en el primer rombo de cada tendencia
  });

  // ── Línea vertical animada en la confluencia de la entrada mostrada (la posición real la dibuja el sistema
  //    de niveles). Si el usuario borró la posición desde la barra, se limpia la referencia. ──
  if (S._proy) { if (!haySimShowEntry()) { S._proy = null; renderShowme(); renderEstado(); } else dibujarProyeccion(g, S._proy, X, Y, x1, y1, now); }

  g.restore();
}
/* Aclara un color (mezcla con blanco) para el brillo superior del rombo. */
function aclarar(hex, amt) { const n = parseInt(String(hex || '#ffffff').replace('#', ''), 16); const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; const m = (c) => Math.round(c + (255 - c) * amt); return 'rgb(' + m(r) + ',' + m(g) + ',' + m(b) + ')'; }
/* Conecta el rombo (sacado fuera del cluster) con la vela que lo disparó: un puntito en el extremo de la
   vela (high en short, low en long) y una línea punteada FINA del color del rombo hasta su borde cercano.
   Da orden: en vez de un reguero de rombos entre las velas, cada señal cuelga de su vela por un hilo. */
function dibujarConector(g, x, yAnchor, yR, largo, col, alpha) {
  const corto = 6;                                   // mismo "pico corto" que usa el rombo
  const yEdge = largo ? (yR - corto) : (yR + corto); // borde del rombo que mira a la vela
  g.save();
  g.globalAlpha = Math.min(1, alpha + 0.1);
  g.strokeStyle = col; g.lineWidth = 1.1; g.setLineDash([2, 4]);
  g.beginPath(); g.moveTo(x, yAnchor); g.lineTo(x, yEdge); g.stroke();
  g.setLineDash([]);
  g.fillStyle = col; g.beginPath(); g.arc(x, yAnchor, 2.6, 0, Math.PI * 2); g.fill();   // puntito en la vela
  g.restore();
}
/* Barras tipo "volumen" que nacen de la media BLANCA hacia las velas: SÓLIDAS pegadas a la blanca y se
   desvanecen antes de tocar la vela (nunca la pisan). Verdes si la tendencia sube (amarilla por encima de la
   blanca), rojas si baja. Donde la vela llena el canal (hueco pequeño) no hay barra. Se iluminan EN CADENA
   siguiendo el MISMO barrido que la iluminación de la blanca ("como pasar el dedo por un piano"). Van detrás de
   las medias y de los conectores punteados de los rombos (se dibujan antes). */
function dibujarBarrasVol(g, res, v, iA, iB, X, Y, now) {
  const w = res.blanca, e = res.e; if (!w || !e) return;
  const span = Math.max(1, iB - iA), win = 22;
  const head = iA + ((now / 32) % (span + win * 2)) - win;        // mismo barrido que la iluminación de la blanca
  let paso = 6; { const xa = X(iA), xb = X(iA + 1); if (xa != null && xb != null) paso = Math.abs(xb - xa) || 6; }
  const bw = Math.max(1.4, paso * 0.5);
  g.save();
  for (let i = iA; i <= iB; i++) {
    const wv = w[i], ev = e[i], c = v[i]; if (wv == null || ev == null || !c) continue;
    const x = X(i); if (x == null) continue;
    const yW = Y(wv); if (yW == null) continue;
    const up = ev > wv;                                           // amarilla sobre la blanca -> sube -> verde; si no, rojo
    const yCand = up ? Y(c.low) : Y(c.high); if (yCand == null) continue;   // borde de la vela más cercano a la blanca
    if (up && !(yCand < yW)) continue;                           // en alcista la vela va ARRIBA (yCand<yW); si no, sin barra
    if (!up && !(yCand > yW)) continue;                          // en bajista, ABAJO (yCand>yW)
    if (Math.abs(yCand - yW) < 4) continue;                      // la vela llena el canal: no hay sitio para la barra
    const d0 = Math.abs(i - head), k = d0 > win ? 0 : (1 - d0 / win);
    const aMax = 0.18 + 0.34 * k;                                // base visible + realce al pasar el barrido (cadena/piano)
    const col = up ? '46,232,106' : '255,59,82';
    const grad = g.createLinearGradient(0, yW, 0, yCand);        // SÓLIDO en la blanca -> TRANSPARENTE hacia la vela
    grad.addColorStop(0, `rgba(${col},${aMax.toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(${col},${(aMax * 0.6).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = grad;
    const yTop = Math.min(yW, yCand); g.fillRect(x - bw / 2, yTop, bw, Math.abs(yCand - yW));
  }
  g.restore();
}
/* Rombo: long = verde con la punta de ABAJO estirada; short = rojo con la de ARRIBA estirada.
   tip = largo del pico estirado (adaptativo a la distancia a la media blanca). Colores desde S.cfg. */
function dibujarRombo(g, x, y, largo, alpha, now, tip, esc, id) {
  esc = esc || 1;
  const b = 7 * esc, corto = 6 * esc, largoPunta = (tip || 14) * esc;   // ancho lateral, punta corta, punta estirada
  if (S._hits) S._hits.push({ id, x: x - b - 3, y: y - (largo ? corto : largoPunta) - 3, w: 2 * b + 6, h: corto + largoPunta + 6 });
  const col = largo ? S.cfg.cLong : S.cfg.cShort;
  const top = largo ? corto : largoPunta, bot = largo ? largoPunta : corto;
  const rombo = (bb, tt, bo) => { g.beginPath(); g.moveTo(x, y - tt); g.lineTo(x + bb, y); g.lineTo(x, y + bo); g.lineTo(x - bb, y); g.closePath(); };
  g.save();
  // halo BARATO (sin shadowBlur): un rombo mayor y translúcido por detrás, aditivo
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (0.22 + 0.06 * (0.5 + 0.5 * Math.sin(now / 600 + x * 0.1)));
  g.fillStyle = col; rombo(b + 3.5, top + 3.5, bot + 3.5); g.fill();
  // cuerpo SÓLIDO de color completo (visible de lejos, sin lavado)
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha;
  g.fillStyle = col; rombo(b, top, bot); g.fill();
  g.lineWidth = 1.3; g.strokeStyle = 'rgba(255,255,255,.72)'; g.stroke();
  g.restore();
}
/* Etiqueta del PRIMER rombo de la tendencia: SHORT (roja YouTube, texto amarillo) pegada ARRIBA del pico;
   LONG (verde radioactivo, texto blanco) pegada ABAJO. Se dibuja con el mismo (x,y) del rombo, así bobea y
   se mueve como una sola pieza. Solo la invoca el primer rombo de cada racha (sg.k === 0). */
/* El juez de The Verdict: pegado SOLO a la etiqueta LONG (juez verde, debajo) o SHORT (juez rojo, encima). Nunca en los rombos. */
const JUECES = { verde: null, rojo: null };
function jueces() {
  if (JUECES.verde) return JUECES;
  const mk = (src) => { try { const im = new Image(); im.decoding = 'async'; im.src = src; return im; } catch (_) { return null; } };
  JUECES.verde = mk('/assets/verdict/juez-verde.png');
  JUECES.rojo = mk('/assets/verdict/juez-rojo.png');
  return JUECES;
}
function dibujarJuez(g, x, ly, th, largo, esc, id) {
  const J = jueces(), im = largo ? J.verde : J.rojo;
  if (!im || !im.complete || !im.naturalWidth) return;
  const jh = 66 * (esc || 1), jw = jh * (im.naturalWidth / im.naturalHeight), gap = 3;
  const jx = x - jw / 2, jy = largo ? (ly + th + gap) : (ly - gap - jh);   // verde debajo de la etiqueta, rojo encima
  if (S._hits) S._hits.push({ id, x: jx, y: jy, w: jw, h: jh });
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 2;
  g.drawImage(im, jx, jy, jw, jh);
  g.restore();
}
function dibujarEtiquetaSenal(g, x, yCentro, tip, largo, now, esc, id) {
  esc = esc || 1;
  const col = largo ? S.cfg.cLong : S.cfg.cShort, txt = largo ? 'LONG' : 'SHORT', fg = largo ? S.cfg.tLong : S.cfg.tShort;
  const tipY = largo ? (yCentro + tip) : (yCentro - tip);   // punta del rombo
  g.save();
  g.font = `800 ${Math.round(11 * esc)}px "Plus Jakarta Sans",system-ui,sans-serif`;
  const tw = g.measureText(txt).width + 16 * esc, th = 18 * esc, lx = x - tw / 2;
  const ly = largo ? (tipY + 5) : (tipY - 5 - th);   // debajo (long) / encima (short) del pico
  g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, tipY); g.lineTo(x, largo ? ly : ly + th); g.stroke();   // conector al pico
  g.fillStyle = col; roundRect(g, lx, ly, tw, th, 5); g.fill();
  g.lineWidth = 1; g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke();   // borde sutil para separar del fondo
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 2; g.shadowOffsetY = 1;   // sombrita al texto: se lee sobre verde/rojo
  g.fillText(txt, x, ly + th / 2 + 0.5);
  g.shadowBlur = 0; g.shadowOffsetY = 0; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.restore();
  if (S._hits) S._hits.push({ id, x: lx, y: ly, w: tw, h: th });
  dibujarJuez(g, x, ly, th, largo, esc, id);   // el juez, pegado a la etiqueta (se mueve con ella, mismo bob)
}
/* Línea vertical ANIMADA en la vela de la confluencia (la entrada/stop/objetivo los dibuja la herramienta
   de posición REAL que proyecta "Show me the entry"; aquí solo marcamos la confluencia). */
function dibujarProyeccion(g, proy, X, Y, x1, y1, now) {
  const xe = X(proy.i); if (xe == null) return;
  const dash = (now / 60) % 12;
  g.save(); g.strokeStyle = 'rgba(232,184,75,.85)'; g.lineWidth = 1.4; g.setLineDash([5, 7]); g.lineDashOffset = -dash;
  g.beginPath(); g.moveTo(xe + 0.5, 0); g.lineTo(xe + 0.5, y1); g.stroke(); g.setLineDash([]);
  const py = ((now / 9) % (y1 + 40)) - 20; const grad = g.createLinearGradient(0, py - 18, 0, py + 18);
  grad.addColorStop(0, 'rgba(232,184,75,0)'); grad.addColorStop(.5, 'rgba(247,219,141,.9)'); grad.addColorStop(1, 'rgba(232,184,75,0)');
  g.strokeStyle = grad; g.lineWidth = 2.6; g.beginPath(); g.moveTo(xe + 0.5, py - 18); g.lineTo(xe + 0.5, py + 18); g.stroke();
  g.restore();
}
function roundRect(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/* "Show me the entry": proyecta la entrada más reciente como una herramienta de posición REAL
   (poslarga/poscorta del sistema universal de niveles), NO como líneas sueltas. Segundo toque la oculta.
   Stop al otro lado de la media blanca y objetivo 1:1.5 (los calcula el motor). Persiste hasta SL/TP. */
function _barMs() { const v = S.velas; return ((v && v.length > 1 ? (v[1].time - v[0].time) : 3600) || 3600) * 1000; }
function _mkPosReal(largo, entry, stop, target, t0, barMs) {
  const W = 18;   // ancho del recuadro de la posición (en velas)
  return { tipo: largo ? 'poslarga' : 'poscorta', pts: [{ t: t0, p: entry }, { t: t0 + barMs * W, p: target }], pTarget: target, pStop: stop, grosor: 2, intensidad: 1, oculto: true, _auto: true, _showEntry: true };   // oculto: la tarjeta grande arranca COLAPSADA (insignia S/L); el usuario la despliega al tocarla
}
function haySimShowEntry() { return (NIV.dibujos || []).some((d) => d && d._showEntry); }
function haySingle() { return (NIV.dibujos || []).some((d) => d && d._showEntry && !d._shared); }
function haySharedEntries() { return (NIV.dibujos || []).some((d) => d && d._showEntry && d._shared); }
function quitarShowEntry() { try { const a = NIV.dibujos || []; const k = a.filter((d) => !(d && d._showEntry)); if (k.length !== a.length) { NIV.dibujos = k; NIV.sel = -1; } } catch (_) {} S._proy = null; }
/* Operación proyectada en el PRECIO ACTUAL según la tendencia vigente: entrada = último precio,
   stop un poco al otro lado de la media BLANCA (arriba en corto, abajo en largo), objetivo 1:1.5. */
function _proyActual() {
  const res = estST(), v = S.velas; if (!res || !v || !v.length) return null;
  let dir = 0; for (let i = res.trend.length - 1; i >= 0; i--) { if (res.trend[i]) { dir = res.trend[i]; break; } }
  const u = ST.ultimaSenal(res); if (u) dir = (u.side === 'long') ? 1 : -1;
  if (!dir) return null;
  const largo = dir === 1, last = v[v.length - 1], entry = last.close, whiteVal = res.blanca[res.blanca.length - 1];
  if (whiteVal == null) return null;
  const pad = res.pad != null ? res.pad : 0.0015, rr = res.rr || 1.5;
  let sl = largo ? whiteVal * (1 - pad) : whiteVal * (1 + pad);
  let risk = largo ? (entry - sl) : (sl - entry);
  if (!(risk > 0)) { const minR = entry * 0.004; sl = largo ? entry - minR : entry + minR; risk = minR; }   // si el precio quedó del otro lado de la blanca, stop mínimo válido
  const tp = largo ? entry + rr * risk : entry - rr * risk;
  return { side: largo ? 'long' : 'short', long: largo, i: v.length - 1, time: last.time, entry, sl, tp, risk, rr, blanca: whiteVal };
}
function proyectarPos(proy) {
  quitarShowEntry();
  const barMs = _barMs(), t0 = proy.time * 1000;   // ancla en la vela ACTUAL, se extiende a la derecha
  NIV.dibujos = NIV.dibujos || []; NIV.dibujos.push(_mkPosReal(proy.long, proy.entry, proy.sl, proy.tp, t0, barMs));
  S._proy = proy; S._vlineT0 = performance.now();
}
function toggleEntrada() {
  if (haySingle()) { quitarShowEntry(); renderShowme(); renderEstado(); return; }
  const proy = _proyActual();
  if (!proy) { flashShowme(S.lang === 'es' ? 'Sin señal aún' : 'No signal yet'); return; }
  proyectarPos(proy); renderShowme(); renderEstado();   // proyectarPos limpia las compartidas si las había
}
/* Auto-proyecta la operación cuando aparece una señal nueva (misma dinámica que la campana). */
function autoProyectar() { const proy = _proyActual(); if (proy) { proyectarPos(proy); renderShowme(); } }
function renderShowme() { const on = haySingle(), sm = $('vd-showme'), t = $('vd-showme-t'); if (sm) sm.classList.toggle('on', on); if (t) t.textContent = on ? (S.lang === 'es' ? 'Ocultar entrada' : 'Hide entry') : (S.lang === 'es' ? 'Muéstrame la entrada' : 'Show me the entry'); renderShared(); }
function flashShowme(msg) { const t = $('vd-showme-t'); if (!t) return; t.textContent = msg; clearTimeout(t._ft); t._ft = setTimeout(() => renderShowme(), 1300); }
/* ── Entradas COMPARTIDAS: hasta 3 operaciones escalonadas desde el precio actual hasta la línea blanca, una al
   lado de otra (no superpuestas), como "Split entries" de S Trend 2.0. El stop de cada una es la entrada de la
   siguiente; la última para justo al otro lado de la blanca. Cada una busca 1:rr. Segundo toque las quita. ── */
function renderShared() { const on = haySharedEntries(), sh = $('vd-shared'), t = $('vd-shared-t'); if (sh) sh.classList.toggle('on', on); if (t) t.textContent = on ? (S.lang === 'es' ? 'Ocultar compartidas' : 'Hide shared') : (S.lang === 'es' ? 'Entrada compartida' : 'Shared Entry'); }
function flashShared(msg) { const t = $('vd-shared-t'); if (!t) return; t.textContent = msg; clearTimeout(t._ft); t._ft = setTimeout(() => renderShared(), 1300); }
function toggleCompartidas() {
  if (haySharedEntries()) { quitarShowEntry(); renderShowme(); renderEstado(); return; }
  mostrarCompartidas();
}
function mostrarCompartidas() {
  const base = _proyActual(); if (!base) { flashShared(S.lang === 'es' ? 'Sin señal aún' : 'No signal yet'); return; }
  const { long, entry, blanca: white, rr } = base, v = S.velas;
  // GUARDA DE LADO: para repartir del precio a la blanca, la blanca debe estar en el lado del stop
  // (debajo en largo, encima en corto). Si el precio ya quedó del otro lado (banda degenerada), la
  // geometría se invertiría (objetivo y stop al revés -> colores verde/rojo donde no van). En ese caso
  // caemos a UNA sola entrada proyectada por _proyActual (que ya se autocorrige). Igual si la banda es corta.
  const band = Math.abs(entry - white);
  const ladoOK = long ? (white < entry) : (white > entry);
  if (!ladoOK || !(band > 0) || band / entry < 0.012) { proyectarPos(base); renderShowme(); renderEstado(); flashShared(S.lang === 'es' ? 'Rango corto: 1 entrada' : 'Short range: 1 entry'); return; }
  const N = 2;                                                     // MÁXIMO 2 entradas escalonadas (nunca 3)
  const slFinal = base.sl;                                          // stop final ya correcto (justo al otro lado de la blanca)
  const step = (white - entry) / N;                                // firmado y con lado OK: largo baja hacia la blanca, corto sube
  const barMs = _barMs(), t0base = v[v.length - 1].time * 1000, OFF = 21;   // 21 velas entre cada caja: no se pisan
  quitarShowEntry(); NIV.dibujos = NIV.dibujos || [];
  for (let i = 0; i < N; i++) {
    const e_i = entry + step * i;
    const stop_i = (i < N - 1) ? (entry + step * (i + 1)) : slFinal;
    const risk = Math.abs(e_i - stop_i); if (!(risk > 0)) continue;
    const tgt_i = long ? e_i + rr * risk : e_i - rr * risk;        // objetivo SIEMPRE en el lado correcto -> colores correctos
    const d = _mkPosReal(long, e_i, stop_i, tgt_i, t0base + barMs * OFF * i, barMs); d._shared = true;
    NIV.dibujos.push(d);
  }
  try { S.chart.timeScale().scrollToPosition(OFF * N + 4, true); } catch (_) {}
  S._proy = null; renderShowme(); renderShared(); renderEstado();
}

/* ═══════════════ Configuración del indicador Smart Trend (clic en las medias) ═══════════════ */
/* ¿el cursor está sobre la media rápida (e) o la lenta/blanca? Devuelve 'e' | 'blanca' | null. */
function maLineaEn(x, y) {
  const res = S._st; if (!res || !S.chart || !S.serie) return null;
  let i; try { const lg = S.chart.timeScale().coordinateToLogical(x); if (lg == null) return null; i = Math.round(lg); } catch (_) { return null; }
  if (i < 0 || i >= res.n) return null;
  let best = null, bd = 6;
  const yE = res.e[i] != null ? S.serie.priceToCoordinate(res.e[i]) : null;
  const yB = res.blanca[i] != null ? S.serie.priceToCoordinate(res.blanca[i]) : null;
  if (yE != null && Math.abs(y - yE) < bd) { bd = Math.abs(y - yE); best = 'e'; }
  if (yB != null && Math.abs(y - yB) < bd) { best = 'blanca'; }
  return best;
}
function cerrarConfigST() { const m = $('vd-cfg'); if (m) m.remove(); }
const CFG_DEF = { corto: 20, largo: 200, filtro: true, rr: 1.5, gE: 1.6, gB: 2.2, cE: '#E8B84B', cB: '#eef2f8', cLong: '#1ef257', cShort: '#ff0000', tLong: '#ffffff', tShort: '#ffe11a' };
function abrirConfigST() {
  cerrarConfigST(); estiloCfgST();
  const c = S.cfg, es = (S.lang === 'es');
  const T = es
    ? { t: 'Smart Trend · ajustes', fast: 'EMA rápida (longitud)', slow: 'EMA lenta / blanca (longitud)', gf: 'Grosor EMA rápida', gs: 'Grosor EMA lenta', cf: 'Color EMA rápida', cs: 'Color EMA lenta', cl: 'Color rombo largo', cc: 'Color rombo corto', tl: 'Texto etiqueta LONG', tc: 'Texto etiqueta SHORT', filt: 'Filtro de tendencia (precio vs EMA lenta)', rr: 'Riesgo : Beneficio', reset: 'Restablecer', done: 'Listo' }
    : { t: 'Smart Trend · settings', fast: 'Fast EMA (length)', slow: 'Slow / white EMA (length)', gf: 'Fast EMA thickness', gs: 'Slow EMA thickness', cf: 'Fast EMA color', cs: 'Slow EMA color', cl: 'Long rhombus color', cc: 'Short rhombus color', tl: 'LONG label text', tc: 'SHORT label text', filt: 'Trend filter (price vs slow EMA)', rr: 'Risk : Reward', reset: 'Reset', done: 'Done' };
  const m = document.createElement('div'); m.className = 'vd-cfg'; m.id = 'vd-cfg';
  m.innerHTML = `<div class="vd-cfg-card">
    <div class="vd-cfg-h"><b>${T.t}</b><button class="vd-cfg-x" id="vd-cfg-x">✕</button></div>
    <div class="vd-cfg-b">
      <label class="vd-cfg-row"><span>${T.fast}</span><input type="number" id="cfg-corto" min="2" max="400" value="${c.corto}"></label>
      <label class="vd-cfg-row"><span>${T.slow}</span><input type="number" id="cfg-largo" min="5" max="800" value="${c.largo}"></label>
      <label class="vd-cfg-row"><span>${T.gf}</span><input type="range" id="cfg-gE" min="1" max="4" step="0.2" value="${c.gE}"></label>
      <label class="vd-cfg-row"><span>${T.gs}</span><input type="range" id="cfg-gB" min="1" max="4" step="0.2" value="${c.gB}"></label>
      <label class="vd-cfg-row"><span>${T.cf}</span><input type="color" id="cfg-cE" value="${c.cE}"></label>
      <label class="vd-cfg-row"><span>${T.cs}</span><input type="color" id="cfg-cB" value="${c.cB}"></label>
      <label class="vd-cfg-row"><span>${T.cl}</span><input type="color" id="cfg-cLong" value="${c.cLong}"></label>
      <label class="vd-cfg-row"><span>${T.cc}</span><input type="color" id="cfg-cShort" value="${c.cShort}"></label>
      <label class="vd-cfg-row"><span>${T.tl}</span><input type="color" id="cfg-tLong" value="${c.tLong}"></label>
      <label class="vd-cfg-row"><span>${T.tc}</span><input type="color" id="cfg-tShort" value="${c.tShort}"></label>
      <label class="vd-cfg-row"><span>${T.filt}</span><input type="checkbox" id="cfg-filtro" ${c.filtro ? 'checked' : ''}></label>
      <label class="vd-cfg-row"><span>${T.rr}</span><input type="number" id="cfg-rr" min="0.5" max="5" step="0.1" value="${c.rr}"></label>
    </div>
    <div class="vd-cfg-f"><button class="vd-cfg-reset" id="cfg-reset">${T.reset}</button><button class="vd-cfg-done" id="cfg-done">${T.done}</button></div>
  </div>`;
  ($('vd-overlay') || document.body).appendChild(m);
  const recalc = () => { S._stKey = ''; };
  const num = (id, key, rec) => { const el = $(id); if (el) el.oninput = () => { const v = parseFloat(el.value); if (isFinite(v)) { S.cfg[key] = v; if (rec) recalc(); } }; };
  num('cfg-corto', 'corto', true); num('cfg-largo', 'largo', true); num('cfg-rr', 'rr', true);
  num('cfg-gE', 'gE', false); num('cfg-gB', 'gB', false);
  const col = (id, key) => { const el = $(id); if (el) el.oninput = () => { S.cfg[key] = el.value; }; };
  col('cfg-cE', 'cE'); col('cfg-cB', 'cB'); col('cfg-cLong', 'cLong'); col('cfg-cShort', 'cShort'); col('cfg-tLong', 'tLong'); col('cfg-tShort', 'tShort');
  { const el = $('cfg-filtro'); if (el) el.onchange = () => { S.cfg.filtro = el.checked; recalc(); }; }
  m.addEventListener('mousedown', (e) => e.stopPropagation());
  m.onclick = (e) => { if (e.target === m) cerrarConfigST(); };
  $('vd-cfg-x').onclick = cerrarConfigST; $('cfg-done').onclick = cerrarConfigST;
  $('cfg-reset').onclick = () => { S.cfg = Object.assign({}, CFG_DEF); recalc(); cerrarConfigST(); abrirConfigST(); };
}
function estiloCfgST() {
  if ($('vd-cfg-css')) return;
  const s = document.createElement('style'); s.id = 'vd-cfg-css';
  s.textContent = `
  .vd-cfg{position:fixed;inset:0;z-index:4400;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(3,5,8,.6);backdrop-filter:blur(2px);-webkit-backdrop-filter:blur(2px)}
  .vd-cfg-card{width:min(380px,100%);max-height:86vh;display:flex;flex-direction:column;border-radius:16px;border:1px solid #1d2026;background:linear-gradient(180deg,#0f151d,#090d13);box-shadow:0 30px 70px rgba(0,0,0,.65),inset 0 1px 0 rgba(247,219,141,.08);color:#e8ecf1;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .vd-cfg-h{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid #13151a}
  .vd-cfg-h b{flex:1;font:800 15px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;letter-spacing:.02em}
  .vd-cfg-x{width:28px;height:28px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;cursor:pointer;font-size:15px}
  .vd-cfg-x:hover{color:#fff;border-color:#C9A84B}
  .vd-cfg-b{padding:8px 16px;overflow:auto;flex:1 1 auto}
  .vd-cfg-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.05);font:600 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;color:#c4ccd4}
  .vd-cfg-row span{flex:1 1 auto}
  .vd-cfg-row input[type=number]{width:72px;height:32px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#eaf0f6;font:700 13px 'IBM Plex Mono',monospace;text-align:center;padding:0 6px;color-scheme:dark}
  .vd-cfg-row input[type=range]{width:120px;accent-color:#E8B84B}
  .vd-cfg-row input[type=color]{width:42px;height:28px;border:1px solid #1d2026;border-radius:8px;background:#0c0d11;cursor:pointer;padding:2px;color-scheme:dark}
  .vd-cfg-row input[type=checkbox]{width:20px;height:20px;accent-color:#E8B84B;cursor:pointer}
  .vd-cfg-row input:focus{outline:none;border-color:#C9A84B}
  .vd-cfg-f{display:flex;gap:9px;padding:12px 16px;border-top:1px solid #13151a}
  .vd-cfg-reset{flex:0 0 auto;height:38px;padding:0 14px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;font:700 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .vd-cfg-reset:hover{color:#fff;border-color:#C9A84B}
  .vd-cfg-done{flex:1 1 auto;height:38px;border-radius:9px;border:1px solid #C9A84B;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .vd-cfg-done:hover{filter:brightness(1.07)}
  @media(max-width:460px){.vd-cfg-row{flex-wrap:wrap}.vd-cfg-row input[type=range]{width:100%}}
  `;
  document.head.appendChild(s);
}

/* ═══════════════ datos ═══════════════ */
function fijarVelaViva(c) { if (!(c && c.close > 0) || !S.serie) return; try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {} }
/* Agrega localmente 8h/12h desde 4h (NO desde 1h): Binance corta cada petición en 1000 velas, así que 1h daba
   solo ~125 velas de 8h y la EMA 200 nunca convergía (se veía "flotando" lejos del precio). Desde 4h, 1000 velas
   base = 500 de 8h / 333 de 12h: suficiente historia para una EMA 200 real. */
async function pedirVelas(symbol, tf, limit) {
  const ag = AGG_LOCAL[tf];
  if (!ag) return D.velas(symbol, tf, limit, true);
  const r = await D.velas(symbol, ag.base, 6000, true);   // 6000 velas base (4h/6h) → mucha historia de 8h/12h tras agregar
  if (!r || !r.velas || !r.velas.length) return r || { velas: [] };
  const sec = ag.sec, mapa = new Map(), out = [];
  for (const v of r.velas) { const b = Math.floor(v.time / sec) * sec; let gg = mapa.get(b); if (!gg) { gg = { time: b, open: v.open, high: v.high, low: v.low, close: v.close, volume: v.volume || 0 }; mapa.set(b, gg); out.push(gg); } else { gg.high = Math.max(gg.high, v.high); gg.low = Math.min(gg.low, v.low); gg.close = v.close; gg.volume += (v.volume || 0); } }
  out.sort((a, b) => a.time - b.time);
  return { velas: out.slice(-limit), agg: true };
}
async function cargar(soft) {
  const sp = $('vd-spin'); if (sp && !soft) sp.style.display = 'grid';
  const gen = (S.gen = (S.gen || 0) + 1);
  try {
    const rv = await pedirVelas(simboloDato(S.activo), S.tf, 3000);   // 3000 velas: MUCHA más historia (como Ciclos), no solo la ventana visible
    if (gen !== S.gen) return;
    const velas = (rv && rv.velas) || [];
    if (!velas.length) {
      if (sp) { const fail = (S._noDataN = (S._noDataN || 0) + 1) >= 4; sp.textContent = fail ? 'Market data unavailable right now' : 'Loading market data…'; sp.style.display = 'grid'; }
      if (!soft) { clearTimeout(S._retry); S._retry = setTimeout(() => { if (!S.velas.length) cargar(); }, 2500); }
      return;
    }
    clearTimeout(S._retry); S._noDataN = 0;
    const streamed = !!BINANCE_IV[S.tf];
    const wsVivo = streamed && S._ws && S._wsTickAt && (Date.now() - S._wsTickAt < 15000);
    const limpias = conectarVelas(saneaVelas(velas));
    if (soft && S._rep && S._rep.activo()) { S.velas = limpias; if (sp) sp.style.display = 'none'; return; }
    if (soft && S.velas && S.velas.length && limpias.length && S.serie) {
      if (wsVivo) { const wsLastT = S.velas[S.velas.length - 1].time, restLastT = limpias[limpias.length - 1].time; if (restLastT <= wsLastT) { S._fetchAt = Date.now(); pintarPrecio(); try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} if (sp) sp.style.display = 'none'; return; } }
      const lastT = S.velas[S.velas.length - 1].time, finalT = limpias[limpias.length - 1].time;
      for (const c of limpias) { if (c.time < lastT) continue; if (!wsVivo && c.time === finalT) fijarVelaViva(c); else { try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {} } }
      S.velas = limpias; S._fetchAt = Date.now(); pintarPrecio();
      try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {}
      sincronizarStream(); if (sp) sp.style.display = 'none'; return;
    }
    S.velas = limpias; S._fetchAt = Date.now();
    aplicarPrecision(limpias);
    S.serie.setData(limpias.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    if (!S._vistaSet) { vistaDefecto(); try { S.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (_) {} try { S.chart.timeScale().scrollToRealTime(); } catch (_) {} S._vistaSet = true; }
    pintarPrecio();
    try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {}
    estST();   // calcula señales y refresca estado/alerta
    sincronizarStream();
    if (sp) sp.style.display = 'none';
    if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
  } catch (_) {
    if (sp) { sp.textContent = 'Market data unavailable right now'; sp.style.display = 'grid'; }
    if (!soft) { clearTimeout(S._retry); S._retry = setTimeout(() => { if (!S.velas.length) cargar(); }, 3000); }
  }
}
/* Ventana por defecto ADAPTATIVA: nunca muestra más barras de las que tienen EMA 200 calculada, así la media
   blanca cubre SIEMPRE toda la vista en cualquier temporalidad (en TFs con poca historia no se ve "cortada"). */
function vistaDefecto() { try { const n = S.velas.length; if (!(n > 3) || !S.chart) return; const cubiertas = n - (S.cfg.largo || 200); const mostrar = Math.min(130, Math.max(40, cubiertas - 4)); S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - mostrar), to: n + 3 }); } catch (_) {} }
function saneaVelas(v) { if (!Array.isArray(v) || !v.length) return v || []; const m = new Map(); for (const c of v) { if (!c || c.time == null || !(c.close > 0)) continue; m.set(c.time, c); } return Array.from(m.values()).sort((a, b) => a.time - b.time); }
function conectarVelas(v) { if (!Array.isArray(v) || v.length < 2) return v || []; for (let i = 1; i < v.length; i++) { const o = v[i - 1].close, c = v[i]; if (!(o > 0) || !c) continue; v[i] = { ...c, open: o, high: Math.max(c.high, o), low: Math.min(c.low, o) }; } return v; }

function cerrarStream() { try { if (S._ws) S._ws.cerrar(); } catch (_) {} S._ws = null; S._wsKey = ''; S._wsTickAt = 0; }
function sincronizarStream() {
  const iv = BINANCE_IV[S.tf];
  const key = iv ? (S.activo.s + '|' + iv) : '';
  if (!key) { cerrarStream(); return; }
  if (S._wsKey === key && S._ws) return;
  cerrarStream(); S._wsKey = key;
  try {
    S._ws = streamVelas(S.activo.s, iv, (k) => {
      if (!S.serie || S._wsKey !== key) return;
      if (S._rep && S._rep.tick()) return;
      S._wsTickAt = Date.now();
      const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c };
      if (!(c.close > 0)) return;
      const v = S.velas, last = v[v.length - 1];
      if (last && c.time === last.time) { c.open = last.open; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); v[v.length - 1] = c; }
      else if (!last || c.time > last.time) { if (last) { c.open = last.close; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); } v.push(c); if (v.length > 1500) v.shift(); estST(); }
      fijarVelaViva(c); pintarPrecio();
    });
  } catch (_) { S._ws = null; S._wsKey = ''; }
}
function pintarPrecio() {
  const v = S.velas; if (!v || !v.length) return;
  const last = v[v.length - 1], px = $('vd-px'), chg = $('vd-chg');
  if (px) px.textContent = fmtPrecio(last.close);
  const back = Math.max(1, Math.round(24 / (HRS_TF[S.tf] || 1)));
  const ref = v[Math.max(0, v.length - 1 - back)];
  const d = (ref && ref.open) ? (last.close / ref.open - 1) * 100 : 0;
  if (chg) { chg.textContent = (d >= 0 ? '+' : '') + d.toFixed(2) + '%'; chg.style.color = d >= 0 ? '#2ee86a' : '#ff5b6e'; }
}

/* ═══════════════ selector cripto + temporalidades ═══════════════ */
function pintarCoin() {
  const ic = $('vd-coin-ic'), nm = $('vd-coin-nm');
  if (ic) { ic.dataset.cg = S.activo.cg || ''; ic.dataset.ico = S.activo.ico || ''; try { pintarLogoPar(ic); } catch (_) {} }
  if (nm) nm.textContent = S.activo.id || 'BTC';
}
function elegir(par) {
  if (!par) return;
  if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { S._rep.confirmar(S.lang === 'es' ? 'cambiar de par' : 'change the pair', () => elegir(par)); return; }
  S.activo = { id: par.id, s: par.s, n: par.n, grupo: 'cripto', ico: par.ico || '', cg: par.cg || '', logo: par.logo };
  S.velas = []; S._vistaSet = false; quitarShowEntry(); S._lastSigTime = null; S._st = null; S._stKey = ''; cerrarStream();
  pintarCoin(); pintarTfs(); renderShowme();
  const sp = $('vd-spin'); if (sp) sp.style.display = 'grid';
  cargar();
}
function pintarTfs() { const el = $('vd-tfsel-n'); if (el) el.textContent = (TFS.find((t) => t.id === S.tf) || TFS[5]).n; }
let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTfs(ancla) {
  if (_menu) { cerrarMenu(); return; }   // toggle: segundo clic en el botón cierra el menú
  cerrarMenu();
  const m = document.createElement('div'); m.className = 'vd-tfmenu-wrap'; _menu = m;
  m.innerHTML = `<div class="vd-tfmenu">` + TFS.map((t) => `<button class="vd-tfi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('') + `</div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 210;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { cerrarMenu(); S._rep.confirmar(S.lang === 'es' ? 'cambiar la temporalidad' : 'change the timeframe', () => b.onclick()); return; } quitarShowEntry(); renderShowme(); S.tf = b.dataset.tf; S._vistaSet = false; S._st = null; S._stKey = ''; S._lastSigTime = null; cerrarStream(); pintarTfs(); cerrarMenu(); const sp = $('vd-spin'); if (sp) sp.style.display = 'grid'; cargar(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}

/* ═══════════════ panel lateral: relojes + estado Smart Trend ═══════════════ */
function renderSide() { const side = $('vd-side'), ck = $('vd-clkbtn'); if (side) side.hidden = !S.sideOpen; if (ck) ck.classList.toggle('on', !!S.sideOpen); }
function renderEstado() {
  const res = S._st;
  const tr = $('vd-st-trend'), trRow = $('vd-st-trend-row'), last = $('vd-st-last'), lastRow = $('vd-st-last-row');
  let dir = 0; if (res && res.trend && res.trend.length) { for (let i = res.trend.length - 1; i >= 0; i--) { if (res.trend[i]) { dir = res.trend[i]; break; } } }
  if (tr) tr.textContent = dir === 1 ? 'LONG' : dir === -1 ? 'SHORT' : '—';
  if (trRow) { trRow.classList.toggle('long', dir === 1); trRow.classList.toggle('short', dir === -1); }
  const u = res && ST.ultimaSenal(res);
  if (last) last.textContent = u ? (u.side === 'long' ? 'LONG' : 'SHORT') : '—';
  if (lastRow) { lastRow.classList.toggle('long', !!u && u.side === 'long'); lastRow.classList.toggle('short', !!u && u.side === 'short'); }
  const box = $('vd-st-proy'), e = $('vd-st-e'), sl = $('vd-st-sl'), tp = $('vd-st-tp'), slLbl = $('vd-st-sl-lbl');
  if (box) box.hidden = !S._proy;
  if (S._proy) { if (e) e.textContent = fmtPrecio(S._proy.entry); if (sl) sl.textContent = fmtPrecio(S._proy.sl); if (tp) tp.textContent = fmtPrecio(S._proy.tp); if (slLbl) slLbl.textContent = S._proy.long ? (S.lang === 'es' ? 'Stop (bajo la blanca)' : 'Stop (below white)') : (S.lang === 'es' ? 'Stop (sobre la blanca)' : 'Stop (above white)'); }
}

/* ═══════════════ tic de 1 s: relojes + cuenta regresiva ═══════════════ */
function tick1s() { tickCountdown(); }
function tickCountdown() {
  const el = $('vd-cd-v'), ring = $('vd-cd-ring'), box = $('vd-cd'); if (!el) return;
  const secs = Math.round((HRS_TF[S.tf] || 1) * 3600), now = Date.now() / 1000;
  const rem = Math.max(0, Math.ceil(now / secs) * secs - now);
  const h = Math.floor(rem / 3600), m = Math.floor((rem % 3600) / 60), s = Math.floor(rem % 60), z = (x) => (x < 10 ? '0' + x : '' + x);
  el.textContent = h > 0 ? (h + ':' + z(m) + ':' + z(s)) : (z(m) + ':' + z(s));
  if (ring) ring.style.setProperty('--p', (1 - rem / secs).toFixed(3));
  if (box) box.classList.toggle('soon', rem <= Math.min(60, secs * 0.1));
}

/* ═══════════════ relojes de sesión ═══════════════ */
const SESIONES = { ldn: { tz: 'Europe/London', ini: 9, fin: 11, utcIni: 9 * 60, utcFin: 11 * 60 }, ny: { tz: 'America/New_York', ini: 8, fin: 10.5, utcIni: 13 * 60, utcFin: 15 * 60 + 30 } };
function minUTC() { const d = new Date(); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
export function enSesion() { const m = minUTC(); return (m >= SESIONES.ldn.utcIni && m <= SESIONES.ldn.utcFin) || (m >= SESIONES.ny.utcIni && m <= SESIONES.ny.utcFin); }
function horaEn(tz) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); } catch (_) { return ''; } }
function aplicarFase(el, on, ini, fin, m) { if (!el) return; el.classList.remove('vd-ph-green', 'vd-ph-orange', 'vd-ph-red'); el.classList.toggle('vd-on', on); if (!on) return; const fr = (fin - m) / Math.max(1, fin - ini); el.classList.add(fr > 0.5 ? 'vd-ph-green' : fr > 0.2 ? 'vd-ph-orange' : 'vd-ph-red'); }
function dibujarRelojes() {
  relojEsfera('vd-dial-ldn', SESIONES.ldn); relojEsfera('vd-dial-ny', SESIONES.ny);
  const m = minUTC();
  const onL = m >= SESIONES.ldn.utcIni && m <= SESIONES.ldn.utcFin, onN = m >= SESIONES.ny.utcIni && m <= SESIONES.ny.utcFin;
  aplicarFase($('vd-clk-ldn'), onL, SESIONES.ldn.utcIni, SESIONES.ldn.utcFin, m);
  aplicarFase($('vd-clk-ny'), onN, SESIONES.ny.utcIni, SESIONES.ny.utcFin, m);
  const inn = onL || onN, ses = $('vd-sess'); if (ses) { ses.textContent = inn ? 'In session · higher-quality liquidity' : 'Outside session window'; ses.className = 'vd-sess ' + (inn ? 'in' : 'out'); }
  const ll = $('vd-loc-ldn'), ln = $('vd-loc-ny'); if (ll) ll.textContent = horaEn('Europe/London'); if (ln) ln.textContent = horaEn('America/New_York');
}
function relojEsfera(id, S2) {
  const cv = $(id); if (!cv) return; const g = cv.getContext('2d'); const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, r = Math.min(cx, cy) - 7;
  g.clearRect(0, 0, W, H);
  const ang = (h) => (h / 12) * 6.2832 - Math.PI / 2;
  g.save(); g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, r, ang(S2.ini), ang(S2.fin)); g.closePath(); g.fillStyle = 'rgba(46,232,106,.28)'; g.fill(); g.strokeStyle = 'rgba(46,232,106,.8)'; g.lineWidth = 1.5; g.stroke(); g.restore();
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

/* ═══════════════ ALERTA por señal (campana) ═══════════════ */
function pedirPermisoNotif(cb) { if (!('Notification' in window)) { cb('unsupported'); return; } if (Notification.permission !== 'default') { cb(Notification.permission); return; } let hecho = false; const fin = (p) => { if (hecho) return; hecho = true; cb(p || Notification.permission || 'default'); }; try { const r = Notification.requestPermission(fin); if (r && typeof r.then === 'function') r.then(fin).catch(() => fin('default')); } catch (_) { fin('default'); } }
function toggleAlerta(btn) {
  S.alertOn = S.alertOn ? 0 : 1;
  if (btn) btn.classList.toggle('on', !!S.alertOn);
  if (!S.alertOn) return;
  const es = (S.lang === 'es');
  pedirPermisoNotif((estado) => avisoAlerta(estado, es));
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { S._audioCtx = S._audioCtx || new AC(); if (S._audioCtx.state === 'suspended') S._audioCtx.resume().catch(() => {}); } } catch (_) {}
  try { sonarAlerta(); } catch (_) {}
}
function avisoAlerta(estado, es) {
  const granted = estado === 'granted'; let body;
  if (granted) body = es ? 'Acabas de oír el sonido de la alerta. Te avisaremos así, y con notificación del navegador, cuando aparezca una señal de largo o corto. Deja la sección abierta (la pestaña puede estar en segundo plano).' : 'You just heard the alert sound. We will ping you like this, plus a browser notification, when a long or short signal appears. Keep this section open (the tab can be in the background).';
  else if (estado === 'denied') body = es ? 'Las notificaciones del navegador están bloqueadas para este sitio. Actívalas en los ajustes (icono del candado) para recibirlas en segundo plano. Mientras, el aviso saldrá aquí con sonido.' : 'Browser notifications are blocked for this site. Enable them in your browser settings (the lock icon) to get them in the background. Meanwhile the alert shows here with sound.';
  else if (estado === 'unsupported') body = es ? 'Este navegador no admite notificaciones; el aviso saldrá aquí con sonido mientras la sección esté abierta.' : "This browser doesn't support notifications; the alert shows here with sound while the section is open.";
  else body = es ? 'Para recibir avisos con la pestaña en segundo plano, acepta el permiso de notificaciones. Mientras, el aviso saldrá aquí con sonido.' : 'To get alerts with the tab in the background, allow browser notifications. Meanwhile the alert shows here with sound.';
  swToast({ accent: 'info', title: es ? 'Alerta activada' : 'Alert on', body, dur: 7000 });
}
function nombreActivo() { return (S.activo && (S.activo.n || S.activo.id)) || 'the pair'; }
function dispararAlerta(side) { const t = textoAlerta(side); try { sonarAlerta(); } catch (_) {} try { notifNavegador(t.title, t.plain); } catch (_) {} try { swToast({ accent: side === 'long' ? 'lo' : 'hi', title: t.title, lead: t.lead, body: t.body, sess: t.sess, dur: 13000 }); } catch (_) {} }
function textoAlerta(side) {
  const es = (S.lang === 'es'), par = nombreActivo(), tf = (S.tf || '').toUpperCase(), largo = (side === 'long');
  const title = es ? (par + ' · señal ' + (largo ? 'LARGA' : 'CORTA') + ' en ' + tf) : (par + ' · ' + (largo ? 'LONG' : 'SHORT') + ' signal on ' + tf);
  const lead = 'Smart Trend';
  const body = es ? ('El sistema marcó una entrada ' + (largo ? 'LARGA' : 'CORTA') + '. El stop va al otro lado de la línea blanca (EMA 200) y el objetivo a 1:1.5. Ya te proyecté la posición en la gráfica.') : ('The system marked a ' + (largo ? 'LONG' : 'SHORT') + ' entry. The stop goes on the far side of the white line (EMA 200) and the target at 1:1.5. The position is projected on the chart.');
  return { title, lead, body, sess: '', plain: lead + '. ' + body };
}
function sonarAlerta() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let ctx = S._audioCtx; if (!ctx) ctx = S._audioCtx = new AC(); if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime, master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now); master.gain.exponentialRampToValueAtTime(0.6, now + 0.02); master.gain.exponentialRampToValueAtTime(0.0001, now + 1.25); master.connect(ctx.destination);
  [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => { const o = ctx.createOscillator(), gg = ctx.createGain(), t = now + i * 0.1; o.type = 'sine'; o.frequency.value = f; gg.gain.setValueAtTime(0.0001, t); gg.gain.exponentialRampToValueAtTime(0.9, t + 0.012); gg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(gg); gg.connect(master); o.start(t); o.stop(t + 0.55); });
}
function notifNavegador(title, body) { if (!('Notification' in window) || Notification.permission !== 'granted') return; try { const n = new Notification(title, { body, icon: LOGO, tag: 'vd-signal', renotify: true, silent: true }); n.onclick = () => { try { window.focus(); } catch (_) {} try { n.close(); } catch (_) {} }; setTimeout(() => { try { n.close(); } catch (_) {} }, 12000); } catch (_) {} }
function swToast(o) {
  estiloAlerta();
  let stack = document.getElementById('vd-alert-stack'); if (!stack) { stack = document.createElement('div'); stack.id = 'vd-alert-stack'; stack.className = 'vd-alert-stack'; document.body.appendChild(stack); }
  const card = document.createElement('div'); const acc = o.accent === 'hi' ? 'hi' : o.accent === 'lo' ? 'lo' : 'info'; card.className = 'vd-alert vd-alert-' + acc;
  card.innerHTML = '<div class="vd-alert-ic">' + IC_BELL + '</div><div class="vd-alert-bd">' + (o.lead ? '<span class="vd-alert-badge">' + o.lead + '</span>' : '') + '<div class="vd-alert-ti">' + o.title + '</div>' + (o.body ? '<div class="vd-alert-tx">' + o.body + '</div>' : '') + (o.sess ? '<div class="vd-alert-ss">' + o.sess + '</div>' : '') + '</div><button class="vd-alert-x" title="Dismiss">&times;</button><span class="vd-alert-bar"></span>';
  stack.appendChild(card); requestAnimationFrame(() => card.classList.add('in'));
  const quitar = () => { card.classList.remove('in'); setTimeout(() => { try { card.remove(); } catch (_) {} }, 320); };
  card.querySelector('.vd-alert-x').onclick = quitar;
  const dur = o.dur || 10000, bar = card.querySelector('.vd-alert-bar'); if (bar) { bar.style.transition = 'transform ' + dur + 'ms linear'; requestAnimationFrame(() => { bar.style.transform = 'scaleX(0)'; }); }
  setTimeout(quitar, dur);
}
function estiloAlerta() {
  if (document.getElementById('vd-alert-css')) return;
  const s = document.createElement('style'); s.id = 'vd-alert-css';
  s.textContent = `
  .vd-alert-stack{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:100000;display:flex;flex-direction:column;gap:10px;width:min(440px,calc(100vw - 24px));pointer-events:none}
  .vd-alert{position:relative;overflow:hidden;display:flex;gap:11px;padding:13px 13px 15px;border-radius:15px;background:linear-gradient(180deg,#121823,#0c1017);border:1px solid #273142;box-shadow:0 18px 44px rgba(0,0,0,.55);color:#eaf1fb;pointer-events:auto;opacity:0;transform:translateY(-14px) scale(.98);transition:opacity .3s ease,transform .3s cubic-bezier(.2,.9,.3,1.2)}
  .vd-alert.in{opacity:1;transform:none}
  .vd-alert-ic{flex:0 0 auto;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:rgba(232,184,75,.14);color:#E8B84B;border:1px solid rgba(232,184,75,.3)}
  .vd-alert-hi .vd-alert-ic{background:rgba(255,91,110,.14);color:#ff7b89;border-color:rgba(255,91,110,.32)}
  .vd-alert-lo .vd-alert-ic{background:rgba(46,232,106,.14);color:#2ee86a;border-color:rgba(46,232,106,.32)}
  .vd-alert-bd{flex:1 1 auto;min-width:0}
  .vd-alert-badge{display:inline-block;font:800 10px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#06110b;background:#E8B84B;padding:2px 8px;border-radius:999px;margin-bottom:5px}
  .vd-alert-hi .vd-alert-badge{background:#ff5b6e;color:#1a0608}
  .vd-alert-lo .vd-alert-badge{background:#2ee86a;color:#04120a}
  .vd-alert-ti{font:800 14px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;color:#fff;margin-bottom:3px}
  .vd-alert-tx{font:500 12.5px/1.45 'Inter',system-ui,sans-serif;color:#c3cedb}
  .vd-alert-ss{margin-top:6px;font:600 12px/1.4 'Inter',system-ui,sans-serif;color:#E8B84B}
  .vd-alert-info .vd-alert-ss{color:#9fb0c2}
  .vd-alert-x{position:absolute;top:8px;right:9px;width:20px;height:20px;border:none;background:transparent;color:#8794a3;font-size:18px;line-height:1;cursor:pointer;border-radius:6px}
  .vd-alert-x:hover{color:#fff;background:rgba(255,255,255,.08)}
  .vd-alert-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;transform-origin:left;transform:scaleX(1);background:#E8B84B}
  .vd-alert-hi .vd-alert-bar{background:#ff5b6e}.vd-alert-lo .vd-alert-bar{background:#2ee86a}
  @media (max-width:560px){.vd-alert-stack{top:10px;width:calc(100vw - 20px)}.vd-alert-ti{font-size:13px}.vd-alert-tx{font-size:12px}}
  @media (prefers-reduced-motion:reduce){.vd-alert{transition:opacity .2s}.vd-alert-bar{transition:none!important}}
  `;
  document.head.appendChild(s);
}

/* ═══════════════ Cómo funciona ═══════════════ */
function cerrarComoFunciona() { const m = $('vd-modal'); if (m) m.remove(); }
function abrirComoFunciona() {
  cerrarComoFunciona();
  const es = (S.lang === 'es');   // el "how it works" sigue el idioma de la sección (su propio botón), NO el del disclaimer
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">The Verdict</b> lee la tendencia de la cripto que elijas con el sistema <b>Smart Trend</b> y te dice, de forma sencilla, cuándo hay oportunidad de comprar o de vender.</p>
    <h4>1 · Las líneas</h4>
    <p>La línea <b style="color:#eef4fb">blanca</b> es la tendencia de fondo (va lenta). La línea <b style="color:#E8B84B">dorada</b> y su banda azul son las medias rápidas que detectan el giro. Toca cualquier línea para abrir sus <b>ajustes</b> (longitud, colores…).</p>
    <h4>2 · Qué es cada rombo</h4>
    <p>Cada <b style="color:#1ef257">rombo verde</b> es luz verde para abrir un <b>LARGO</b> (a que sube) y cada <b style="color:#ff0000">rombo rojo</b>, para abrir un <b>CORTO</b> (a que baja). O sea: <b>donde sale un rombo, ya puedes abrir la operación</b> en esa dirección. La primera alerta válida de LONG o SHORT marca la tendencia; de ahí en adelante solo operas a favor de ella.</p>
    <h4>3 · Cómo operar bien</h4>
    <p>Tras la etiqueta de LONG o SHORT, aprovecha el primer, segundo o tercer rombo (<b>como mucho cinco</b>). No abras de forma compulsiva: si sigues abriendo rombo tras rombo, tarde o temprano el mercado frena y gira. Busca siempre una relación <b>riesgo:beneficio de 1:1.5</b>. Y si los rombos se <b>alejan mucho de la línea blanca</b>, deja de tomar posiciones: cuando el precio se separa tanto, suele volver a buscarla y baja la probabilidad de acierto.</p>
    <h4>4 · Si cambia la tendencia</h4>
    <p>Si estás en un corto y al lado aparece una etiqueta de <b>LONG</b> (o al revés), <b>cierra lo que tienes y abre en la nueva dirección</b>, siguiendo esa entrada. Para verla, pulsa <b>Show me the entry</b> y te dibuja la operación en el <b>precio actual</b>: entrada, <b>stop</b> al otro lado de la línea blanca y <b>objetivo a 1:1.5</b>. Si el precio toca el objetivo, salió bien; si toca el stop, se cierra, y la posición se quita sola.</p>
    <h4>5 · Avisos y operar en Spot</h4>
    <p>Activa la <b>campana</b> y te avisa (sonido + notificación) cuando aparezca una señal nueva. Con <b>clic derecho</b> (o mantener pulsado en el móvil) abres el menú para operar en Spot, poner una alerta o colocar una posición.</p>
    <div class="vd-modal-dis">Es análisis y apoyo, no una promesa. Ningún resultado está garantizado. Usa siempre stop y arriesga solo lo que puedas perder.</div>`
  : `
    <p><b style="color:#eef4fb">The Verdict</b> reads the trend of the coin you pick with the <b>Smart Trend</b> system and tells you, in plain terms, when there is an opportunity to buy or to sell.</p>
    <h4>1 · The lines</h4>
    <p>The <b style="color:#eef4fb">white</b> line is the background trend (it moves slowly). The <b style="color:#E8B84B">gold</b> line and its blue band are the fast moving averages that catch the turn. Tap any line to open its <b>settings</b> (length, colors…).</p>
    <h4>2 · What each rhombus means</h4>
    <p>Every <b style="color:#1ef257">green rhombus</b> is a green light to open a <b>LONG</b> (betting it goes up) and every <b style="color:#ff0000">red rhombus</b>, to open a <b>SHORT</b> (betting it goes down). In other words, <b>wherever a rhombus appears you can already open the trade</b> in that direction. The first valid LONG or SHORT alert sets the trend; from then on you only trade in its favor.</p>
    <h4>3 · How to trade it well</h4>
    <p>After the LONG or SHORT label, take the first, second or third rhombus (<b>five at most</b>). Do not open compulsively: if you keep opening rhombus after rhombus, sooner or later the market stalls and turns. Always aim for a <b>risk:reward of 1:1.5</b>. And if the rhombi drift <b>far from the white line</b>, stop taking positions: when price stretches that far it tends to snap back to it, so the odds drop.</p>
    <h4>4 · When the trend flips</h4>
    <p>If you are in a short and a <b>LONG</b> label appears next to it (or the other way around), <b>close what you hold and open in the new direction</b>, following that entry. To see it, tap <b>Show me the entry</b> and it draws the trade at the <b>current price</b>: entry, <b>stop</b> on the far side of the white line and <b>target at 1:1.5</b>. If price reaches the target it worked, if it hits the stop it closes, and the position removes itself.</p>
    <h4>5 · Alerts and Spot trading</h4>
    <p>Turn on the <b>bell</b> and it pings you (sound + notification) when a new signal appears. <b>Right-click</b> (or long-press on mobile) opens the menu to trade Spot, set an alert or place a position.</p>
    <div class="vd-modal-dis">This is analysis and support, not a promise. No result is guaranteed. Always use a stop and risk only what you can afford to lose.</div>`;
  const ov = document.createElement('div'); ov.className = 'vd-modal'; ov.id = 'vd-modal';
  ov.innerHTML = `<div class="vd-modal-box"><div class="vd-modal-h"><b>${es ? 'The Verdict · cómo funciona' : 'The Verdict · how it works'}</b>${(window.__dfTutor && window.__dfTutor.guiaActual()) ? `<button class="vd-modal-lang" id="vd-modal-tour" title="${es ? 'Recorrido guiado' : 'Guided tour'}"><svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 11l18-8-8 18-2-8z\"/></svg></button>` : ''}<button class="vd-modal-lang" id="vd-modal-lang" title="ES / EN">${es ? 'EN' : 'ES'}</button><button class="vd-modal-x" id="vd-modal-x">✕</button></div><div class="vd-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener('click', (e) => { if (e.target === ov) cerrarComoFunciona(); });
  const x = $('vd-modal-x'); if (x) x.onclick = cerrarComoFunciona;
  const lg = $('vd-modal-lang'); if (lg) lg.onclick = (e) => { e.stopPropagation(); S.lang = (S.lang === 'en') ? 'es' : 'en'; cerrarComoFunciona(); abrirComoFunciona(); };
  const tb = $('vd-modal-tour'); if (tb) tb.onclick = (e) => { e.stopPropagation(); cerrarComoFunciona(); try { window.__dfTutor.repetirGuia(); } catch (_) {} };   // [REGLA GLOBAL] relanzar el tutorial desde la ayuda
}

/* ═══════════════ Disclaimer de entrada (una vez por navegador) ═══════════════ */
function discOK() { try { return localStorage.getItem('veredicto_disc_ok') === '1'; } catch (_) { return false; } }
function mostrarDisc() {
  const host = $('vd-overlay') || document.body; if (host.querySelector('#vd-disc')) return;
  const es = discEs(false);
  const T = es ? { p1: 'DecFreedom ofrece herramientas de análisis, indicadores y estrategias solo con fines informativos y educativos. Nada de esto es asesoría financiera, de inversión, legal ni fiscal, y no garantizamos ningún resultado. Operar conlleva un riesgo alto y puedes perder parte o todo tu capital.', p2: 'Cada análisis y decisión es TUYA, y solo tú eres responsable de ella. Las herramientas solo acompañan tu propio análisis: nunca te dicen qué comprar o vender ni garantizan beneficio alguno.', p3: 'En la máxima medida que permita la ley, DecFreedom, sus dueños y afiliados no se hacen responsables de ninguna pérdida derivada del uso de la plataforma. Al continuar aceptas este aviso y los Términos y Condiciones.', chk: 'He leído y acepto este aviso y los Términos y Condiciones. Entiendo que estas herramientas no garantizan ningún resultado y que las uso bajo mi entera responsabilidad.', ok: 'Aceptar' }
    : { p1: 'DecFreedom provides analytical tools, indicators and strategies for informational and educational purposes only. Nothing here is financial, investment, legal or tax advice, and we do not guarantee any result. Trading carries substantial risk and you may lose part or all of your capital.', p2: 'Every analysis and decision is YOURS, and you alone are responsible for it. The tools only support your own analysis: they never tell you what to buy or sell and guarantee no profit whatsoever.', p3: 'To the maximum extent permitted by law, DecFreedom, its owners and affiliates accept no liability for any loss arising from the use of the platform. By continuing you accept this notice and the Terms and Conditions.', chk: 'I have read and I accept this notice and the Terms and Conditions. I understand these tools do not guarantee any result and that I use them entirely at my own risk.', ok: 'Accept' };
  const m = document.createElement('div'); m.className = 'vd-discov'; m.id = 'vd-disc';
  m.innerHTML = `<div class="vd-disc-card"><img class="vd-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'"><div class="vd-disc-h">${es ? 'Aviso importante' : 'Important notice'}</div><p>${T.p1}</p><p>${T.p2}</p><p>${T.p3}</p><label class="vd-disc-chk"><input type="checkbox" id="vd-disc-agree"><span>${T.chk}</span></label><button class="vd-disc-ok" id="vd-disc-ok" disabled>${T.ok}</button></div>`;
  host.appendChild(m); requestAnimationFrame(() => m.classList.add('on'));
  try { botonIdiomaDisc(m.querySelector('.vd-disc-card'), es, () => { m.remove(); mostrarDisc(); }); } catch (_) {}
  m.onclick = (e) => { if (e.target === m) { e.preventDefault(); e.stopPropagation(); } };
  const chk = m.querySelector('#vd-disc-agree'), ok = m.querySelector('#vd-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) { ok.removeAttribute('disabled'); } else { ok.setAttribute('disabled', ''); } });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('veredicto_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}

/* ═══════════════ export (lona completa + marca) ═══════════════ */
function cargarImgCORS(url) { return new Promise((res) => { if (!url) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }); }
function _logosActivoURLs() { const a = S.activo, out = []; try { const g = JSON.parse(localStorage.getItem('aurex-logos') || 'null'); if (g && g.datos && a.cg && g.datos[a.cg]) out.push(g.datos[a.cg]); } catch (_) {} if (a.id) out.push('https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/' + String(a.id).toLowerCase() + '.png'); return out; }
async function _cargarLogoActivo() { for (const u of _logosActivoURLs()) { const im = await cargarImgCORS(u); if (im && im.width) return im; } return null; }
function _imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
function _lienzoCompleto() {
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { return null; }
  if (!shot || !shot.width) return null;
  const cw = shot.width, ch = shot.height, base = document.createElement('canvas'); base.width = cw; base.height = ch;
  const bg = base.getContext('2d'); try { bg.drawImage(shot, 0, 0); } catch (_) {}
  try { const fx = $('vd-fx'); if (fx && fx.width) bg.drawImage(fx, 0, 0, cw, ch); } catch (_) {}   // medias, rombos y proyección
  try { const nv = $('vd-cvwrap').querySelector('.nv-cvh'); if (nv && nv.width) bg.drawImage(nv, 0, 0, cw, ch); } catch (_) {}   // dibujos del usuario (posiciones, líneas)
  return base;
}
/* Posiciones (larga/corta) en la gráfica y sus niveles efectivos (entrada/stop/objetivo). */
function posicionesActivas() { return (NIV.dibujos || []).filter((d) => d && (d.tipo === 'poslarga' || d.tipo === 'poscorta')); }
function _efSenal(d) {
  const pe = d.pts[0].p, largo = d.tipo === 'poslarga';
  const geo = NIV._geo, vr = (geo && geo.pMax > geo.pMin) ? (geo.pMax - geo.pMin) : Math.abs(pe) * 0.02;
  const off = Math.min(Math.abs(pe) * 0.01, vr * 0.12) || Math.abs(pe) * 0.01;
  const pT = (d.pTarget != null) ? d.pTarget : pe + (largo ? off : -off);
  const pS = (d.pStop != null) ? d.pStop : pe - (largo ? off : -off) * 0.5;
  return { largo, pe, pT, pS };
}
/* Export: si HAY una posición en la gráfica, se exporta como SEÑAL (panel con Entry/Stop/TP + R:R y marca),
   igual que el resto de secciones. Si NO hay, se exporta la foto normal de la gráfica. */
async function exportar() {
  if (!S.chart || !S.serie) return;
  const pos = posicionesActivas();
  if (pos.length) { try { return await exportarSenal(pos); } catch (_) {} }
  return exportarNormal();
}
async function exportarSenal(pos) {
  const chart = _lienzoCompleto(); if (!chart) return exportarNormal();
  const sym = S.activo.id || '';
  const hora = new Date().toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
  const precio = (S.velas && S.velas.length) ? fmtPrecio(S.velas[S.velas.length - 1].close) : '—';
  const sig = pos.map(_efSenal);
  const ents = sig.map((s) => fmtPrecio(s.pe)), sls = sig.map((s) => fmtPrecio(s.pS)), tps = sig.map((s) => fmtPrecio(s.pT));
  const n = ents.length;
  const rrv = sig[0] ? (Math.abs(sig[0].pT - sig[0].pe) / (Math.abs(sig[0].pe - sig[0].pS) || 1)) : 1.5;
  const W = 1180, BG = '#050608';
  const chartH = chart.width ? Math.round(W * (chart.height / chart.width)) : 0;
  const padX = 54, headH = 156, rowH = 56, rrH = 92, footH = 84;
  const H = chartH + headH + n * rowH + rrH + footH;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H;
  const coin = await _cargarLogoActivo();
  const marca = (BRAND_IMG && BRAND_IMG.complete && BRAND_IMG.naturalWidth) ? BRAND_IMG : await cargarImgCORS(BRAND);
  g.fillStyle = BG; g.fillRect(0, 0, W, H);
  try { g.drawImage(chart, 0, 0, W, chartH); } catch (_) {}
  const y0 = chartH;
  g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y0 + 0.5); g.lineTo(W, y0 + 0.5); g.stroke();
  const ls = 72, lx = padX, ly = y0 + 30;
  g.save(); g.beginPath(); g.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, 6.2832); g.closePath(); g.fillStyle = coin ? '#ffffff' : '#141b25'; g.fill();
  if (coin) { g.clip(); try { g.drawImage(coin, lx, ly, ls, ls); } catch (_) {} g.restore(); }
  else { g.restore(); g.fillStyle = '#E8B84B'; g.font = '800 30px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sym || '?', lx + ls / 2, ly + ls / 2 + 1); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; }
  g.strokeStyle = 'rgba(232,184,75,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, 6.2832); g.stroke();
  const tx = lx + ls + 24;
  g.textAlign = 'left'; g.fillStyle = '#E8B84B'; g.font = '800 40px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('The', tx, y0 + 56);
  const hw = g.measureText('The ').width; g.fillStyle = '#e8ecf2'; g.fillText(' Verdict', tx + hw, y0 + 56);
  g.fillStyle = '#8b95a1'; g.font = '600 18px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(`${parLabel(S.activo)}    ·    ${String(S.tf).toUpperCase()}    ·    ${hora} UTC    ·    Price ${precio}`, tx, y0 + 88);
  const colBlock = 250, xs = [padX, Math.round(W / 2 - colBlock / 2), W - padX - colBlock];
  const cols = [['ENTRY', ents, '#e8ecf2'], ['STOP LOSS', sls, '#ff5b6e'], ['TAKE PROFIT', tps, '#2ee86a']];
  const colY = y0 + headH;
  cols.forEach((c, ci) => {
    const cxx = xs[ci]; g.textAlign = 'left';
    g.fillStyle = c[2]; g.font = '800 20px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(c[0], cxx, colY);
    g.strokeStyle = c[2]; g.globalAlpha = .3; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cxx, colY + 13); g.lineTo(cxx + colBlock, colY + 13); g.stroke(); g.globalAlpha = 1;
    c[1].forEach((v, i) => { const ry = colY + 46 + i * rowH; g.fillStyle = '#5a6570'; g.font = '700 17px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(String(i + 1), cxx, ry); g.fillStyle = '#eef2f6'; g.font = '800 27px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(v, cxx + 32, ry + 2); });
  });
  const rry = colY + 46 + n * rowH + 40; g.textAlign = 'center';
  g.fillStyle = '#8b95a1'; g.font = '700 18px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('RISK : REWARD', W / 2 - 60, rry);
  g.fillStyle = '#E8B84B'; g.font = '800 26px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('1 : ' + rrv.toFixed(1), W / 2 + 90, rry + 1);
  const fy = H - footH;
  g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, fy, W, footH);
  g.strokeStyle = 'rgba(232,184,75,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, fy + 0.5); g.lineTo(W, fy + 0.5); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'middle'; let dx = padX;
  if (marca && marca.naturalWidth) { const mh = 46, mw = marca.naturalWidth * (mh / marca.naturalHeight); try { g.drawImage(marca, padX, fy + (footH - mh) / 2, mw, mh); } catch (_) {} dx = padX + mw + 18; }
  g.fillStyle = '#dfe5ec'; g.font = '700 19px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('decfreedom.com', dx, fy + footH / 2 + 1);
  g.fillStyle = '#E8B84B'; g.font = '800 19px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'right'; g.fillText('The Verdict', W - padX, fy + footH / 2 + 1);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  try { const a = document.createElement('a'); a.download = `DecFreedom-TheVerdict-SIGNAL-${sym}-${S.tf}-${Date.now()}.png`; a.href = cv.toDataURL('image/png'); a.click(); } catch (_) {}
}
async function exportarNormal() {
  if (!S.chart || !S.serie) return;
  const shot = _lienzoCompleto(); if (!shot) return;
  const W = shot.width, H = shot.height, top = Math.max(56, Math.round(H * 0.085)), sym = S.activo.id || '';
  const imgCoin = await _cargarLogoActivo(); const imgWm = await _imgLista(BRAND_IMG);
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top); g.fillStyle = '#07080b'; g.fillRect(0, 0, W, top); g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  const r = 15, cx = 20 + r, cy = Math.round(top * 0.47);
  if (imgCoin && imgCoin.width) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.closePath(); g.clip(); g.fillStyle = '#07080b'; g.fill(); try { g.drawImage(imgCoin, cx - r, cy - r, r * 2, r * 2); } catch (_) {} g.restore(); }
  else { g.fillStyle = '#15181e'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#c9d1d9'; g.font = '800 14px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((sym || '?')[0], cx, cy + 1); g.textBaseline = 'alphabetic'; }
  const tx = cx + r + 12; g.textAlign = 'left';
  g.font = '800 18px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillStyle = '#eaecef'; g.fillText(parLabel(S.activo), tx, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText(String(S.tf).toUpperCase() + '  ·  ' + new Date().toLocaleString('en-US'), tx, cy + 15);
  g.textAlign = 'right'; g.font = '800 15px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillStyle = '#E8B84B'; g.fillText('The Verdict', W - 18, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText('decfreedom.com', W - 18, cy + 15);
  try { g.drawImage(shot, 0, top); } catch (_) {}
  if (imgWm) { const wmH = 24, wmW = imgWm.naturalWidth * (wmH / imgWm.naturalHeight); g.save(); g.globalAlpha = .82; g.drawImage(imgWm, 18, out.height - wmH - 30, wmW, wmH); g.restore(); }
  try { const a = document.createElement('a'); a.download = 'DecFreedom-TheVerdict-' + sym + '-' + S.tf + '.png'; a.href = out.toDataURL('image/png'); a.click(); } catch (_) {}
}

function onResize() {}

export { S };
