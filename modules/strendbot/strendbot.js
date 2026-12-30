/* strendbot.js · S Trend 2.0 — sección de Análisis.
 *
 * CLON del shell aprobado de Sweep Reversal (modules/sweep/sweep.js) con la estrategia del bot SuperTrend 2/19
 * (estrategia.js). REUTILIZA todo lo ya aprobado, sin inventar nada:
 *   - lightweight-charts LOCAL, cruceta UNIFORME, SELECTOR de pares compartido (solo cripto; DOGE por default).
 *   - barra de dibujo compartida (con su papelera), capa de indicadores, datos de Sweep + MISMO stream en vivo,
 *     velas SIN HUECOS, timer de vela, campana (permiso + chime + toast), analista bilingüe, disclaimer, export.
 *   - barra de ajustes del indicador = abrirBarraInd (indicadores/ui.js), la MISMA de todos los indicadores:
 *     asa, pin, color, grosor, guiones y ENGRANAJE, que aquí abre el diálogo completo Inputs / Style (TradingView).
 * Lo propio del bot: umbral amarillo, 6 EMAs, Limit 1/2/3 + TP1/TP2, dashboard (abajo a la DERECHA, apagado
 * por default), señales BUY/SELL confirmadas a dos velas que disparan la campana, y "Show me the entry".
 */
import { pintarCruceta, cursorDeEje } from '../../assets/js/niveles/cruceta.js?v=8';
import { montarAjustes, aplicarLC } from '../../assets/js/ajustes-grafica.js?v=6';   // ⚙ ajustes de gráfica compartidos
import { abrirSelectorPares, pintarLogoPar, cerrarSelector, parDe } from '../../assets/js/niveles/selector-pares.js?v=12';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=84';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import { guardarDib, cargarDib } from '../../assets/js/niveles/dibujo.js?v=35';
import { streamVelas } from '../trading-demo/datos.js?v=3';
import { montarCapaInd } from '../indicadores/capa.js?v=22';
import { abrirBarraInd, cerrarBarraInd } from '../indicadores/ui.js?v=8';
import * as EST from './estrategia.js?v=23';
import { buscarInd, calcular, cfgInicial } from '../indicadores/libreria.js?v=8';
import { serieVirtual, botonTipo, crearReplay, velasConReplay } from '../../assets/js/velas-replay.js?v=13';   // tipo de vela + replay (los mismos de Chart)
import { decimales as decPrecio, fmtPrecio as fmtPrecioU, formatoLC, aplicarEjeLC } from '../../assets/js/precio.js?v=3';   // formato de precio y eje UNIFORMES de la plataforma
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';   // botón ES / EN del aviso

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const AVATAR = new URL('../../assets/img/file_7-sellada.webp', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;

// Solo temporalidades donde el sistema funciona: de 45m en adelante (45m y 1H son las ideales). Las menores se quitaron.
const TFS = [
  { id: '45m', n: '45m' }, { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '3h', n: '3H' }, { id: '4h', n: '4H' },
  { id: '6h', n: '6H' }, { id: '8h', n: '8H' }, { id: '12h', n: '12H' }, { id: '1d', n: '1D' }
];
const TF_IDEAL = { '45m': 1, '1h': 1 };
const DOGE = { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', ico: '', cg: 'bitcoin' };   // activo por default: BTC
const clon = (o) => JSON.parse(JSON.stringify(o));
const S = {
  activo: Object.assign({}, DOGE), slotCri: Object.assign({}, DOGE),
  tf: '45m', velas: [], chart: null, serie: null, LC: null, barra: null,
  _cursor: null, _raf: null, _timer: null, _clk: null, _fetchAt: 0, _vistaSet: false, _gen: 0,
  lang: 'en', _anData: null, _anTyp: null,
  alertOn: 0, _audioCtx: null,
  bot: { in: clon(EST.DEFAULTS.in), st: clon(EST.DEFAULTS.st), vis: { min: true, hr: true }, oculto: false },
  _ST: null, _stHit: [], showMe: null, _smAnim: null, _tick: 0.00001,
  _capa: null, _capaEst: null,
  _ws: null, _wsKey: '', _wsTickAt: 0
};
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;
function parLabel(a) { return a.id + '/USDT'; }
function simboloDato(a) { return a.s; }

/* ── persistencia de la configuración del indicador (como TradingView recuerda tus ajustes) ── */
const CFG_KEY = 'strendbot_cfg';
function cargarCfg() { try { const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); if (!c) return; if (c.in) S.bot.in = Object.assign(clon(EST.DEFAULTS.in), c.in, { ema: (c.in.ema && c.in.ema.length === 6) ? c.in.ema : EST.DEFAULTS.in.ema.slice() }); if (c.st) { const base = clon(EST.DEFAULTS.st); Object.keys(base).forEach((k) => { if (c.st[k] == null) return; if (k === 'ema' && Array.isArray(c.st.ema)) base.ema = base.ema.map((d, i) => Object.assign(d, c.st.ema[i] || {})); else if (typeof base[k] === 'object') Object.assign(base[k], c.st[k]); else base[k] = c.st[k]; }); S.bot.st = base; } if (c.vis) S.bot.vis = Object.assign({ min: true, hr: true }, c.vis); } catch (_) {} }
function guardarCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify({ in: S.bot.in, st: S.bot.st, vis: S.bot.vis })); } catch (_) {} }

/* ═══════════════ CSS (clon del de Sweep, prefijo stb-) ═══════════════ */
function estilos() {
  if ($('stb-css')) return;
  const s = document.createElement('style'); s.id = 'stb-css';
  s.textContent = `
  #stb-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .stb-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #13151a;flex:0 0 auto;flex-wrap:nowrap}
  .stb-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .stb-back:hover{color:#E8B84B;border-color:#C9A84B}
  .stb-sep{width:1px;height:22px;background:#232c38}
  .stb-cripto,.stb-tfsel{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;white-space:nowrap}
  .stb-cripto:hover,.stb-tfsel:hover{border-color:#C9A84B}
  .stb-cripto i{width:20px;height:20px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;font-size:12px;line-height:20px;text-align:center;flex:0 0 auto}
  .stb-cripto i svg{width:100%;height:100%;border-radius:50%;display:block}
  .stb-cripto b{font-weight:800}
  .stb-chev{opacity:.7;display:inline-flex}
  .stb-pxbox{display:inline-flex;align-items:baseline;gap:7px;margin-left:2px}
  .stb-px{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb}
  .stb-chg{font:600 12px 'IBM Plex Mono',monospace}
  .stb-spacer{flex:1 1 auto}
  .stb-ico{width:34px;height:34px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;cursor:pointer;display:grid;place-items:center}
  .stb-ico:hover{color:#fff;border-color:#C9A84B}
  .stb-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .stb-cd{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px 0 9px;border-radius:9px;border:1px solid #1d2026;background:#08090c}
  .stb-cd b{font:800 13px 'IBM Plex Mono',monospace;color:#e8eef5;letter-spacing:.02em;min-width:46px;text-align:right}
  .stb-cd-ring{width:16px;height:16px;border-radius:50%;background:conic-gradient(#E8B84B calc(var(--p,0)*1turn), #1d2026 0);position:relative;flex:0 0 auto}
  .stb-cd-ring::after{content:'';position:absolute;inset:3px;border-radius:50%;background:#08090c}
  .stb-cd.soon{border-color:rgba(232,184,75,.55)}
  .stb-cd.soon b{color:#E8B84B}
  .stb-anbtn{border-radius:50%;overflow:hidden;padding:0}
  .stb-anbtn img{width:100%;height:100%;object-fit:cover;border-radius:50%}
  .stb-anbtn.on{border-color:#E8B84B;box-shadow:0 0 0 2px rgba(232,184,75,.35)}
  .stb-stage{flex:1 1 auto;display:flex;min-height:0}
  .stb-cvwrap{position:relative;flex:1 1 auto;min-width:0;cursor:crosshair}
  .stb-cv{position:absolute;inset:0}
  .stb-fx,.stb-cross{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .stb-fx{z-index:2}.stb-cross{z-index:3}
  .stb-wm{position:absolute;left:64px;bottom:40px;z-index:1;opacity:.85;pointer-events:none}
  /* "Go to current price": clon del de Multichart (estilos.js .mc-goright); aquí solo su posición dentro de la gráfica */
  .stb-goright{position:absolute;right:12px;bottom:30px;z-index:7;width:30px;height:30px;display:grid;place-items:center;border-radius:50%;border:1px solid #1d2026;background:rgba(11,15,21,.92);color:#aeb9c6;box-shadow:0 4px 14px rgba(0,0,0,.55);cursor:pointer}
  .stb-goright:hover{border-color:rgba(232,184,75,.55);color:#E8B84B}
  .stb-goright svg{width:15px;height:15px}
  .stb-wm img{height:42px;width:auto;display:block;filter:drop-shadow(0 2px 9px rgba(0,0,0,.95))}
  .stb-spin{position:absolute;inset:0;display:grid;place-items:center;z-index:5;color:#8b95a1;font:600 14px 'Plus Jakarta Sans',system-ui,sans-serif;background:#05070a}
  .stb-hist{position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:5;padding:5px 12px;border-radius:999px;border:1px solid #1d2026;background:rgba(11,15,21,.9);color:#E8B84B;font:700 11px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.04em;display:none;pointer-events:none}
  /* panel (dashboard) del bot: esquina INFERIOR DERECHA, como la tabla del Pine; apagado por default */
  .stb-panel{position:absolute;right:70px;bottom:40px;z-index:4;min-width:188px;border:1px solid #75036c;border-radius:9px;background:rgba(19,23,34,.88);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);box-shadow:0 10px 26px rgba(0,0,0,.5);overflow:hidden;pointer-events:none;font-family:'IBM Plex Mono',monospace}
  .stb-panel[hidden]{display:none}
  .stb-panel table{border-collapse:collapse;width:100%}
  .stb-panel td{padding:5px 10px;font:600 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#fff;border-top:1px solid rgba(117,3,108,.45);white-space:nowrap}
  .stb-panel tr:first-child td{border-top:0}
  .stb-panel td:last-child{text-align:right;font:700 11.5px 'IBM Plex Mono',monospace;color:#fbff00}
  .stb-panel tr.tp td:first-child{color:#11ff00}.stb-panel tr.tp td:last-child{color:#11ff00}
  .stb-panel tr.tr td:first-child{color:#00ccff}
  .stb-panel tr.rx.bear td:last-child{color:#ff3b3b}.stb-panel tr.rx.bull td:last-child{color:#00e676}.stb-panel tr.sl td:last-child{color:#fbff00}
  .stb-panel tr.tr td:last-child.bull{color:#01fc09}.stb-panel tr.tr td:last-child.bear{color:#ff0202}
  .stb-panel tr.none td{color:#8b95a1}
  .stb-side{flex:0 0 auto;width:258px;border-left:1px solid #13151a;display:flex;flex-direction:column;min-height:0}
  /* analista */
  .stb-an-top{display:flex;align-items:center;gap:10px;padding:14px 14px 8px}
  .stb-an-top img{width:42px;height:42px;border-radius:50%;object-fit:cover;border:1px solid #1d2026}
  .stb-an-top b{font:800 15px 'Chakra Petch',system-ui,sans-serif;color:#eef4fb;display:block}
  .stb-an-top span{font:600 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#7d8794}
  .stb-an-id{flex:1 1 auto;min-width:0}
  .stb-lang{flex:0 0 auto;margin-left:auto;width:40px;height:28px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#E8B84B;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.04em;cursor:pointer}
  .stb-lang:hover{border-color:#E8B84B}
  .stb-an-verdict{font:800 24px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.06em;padding:0 10px;text-align:center;text-transform:uppercase;white-space:nowrap;line-height:34px;flex:0 0 auto}
  .stb-radar{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px;border-radius:9px;border:1px solid rgba(232,184,75,.5);background:linear-gradient(180deg,rgba(232,184,75,.16),rgba(232,184,75,.06));color:#E8B84B;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;flex:0 0 auto}
  .stb-radar:hover{border-color:#E8B84B;background:rgba(232,184,75,.22)}
  .stb-an-radar{margin:10px 0 0;padding:9px 10px;border-radius:8px;background:rgba(232,184,75,.07);border:1px solid rgba(232,184,75,.28);color:#e9d6a3;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.45;cursor:pointer}
  .stb-an-radar:hover{background:rgba(232,184,75,.13)}
  .stb-an-verdict.bear{color:#ff0000;text-shadow:0 0 6px rgba(255,0,0,.55),0 0 14px rgba(255,0,0,.25);animation:stbNeonR 2.4s ease-in-out infinite}
  .stb-an-verdict.bull{color:#01fe0a;text-shadow:0 0 6px rgba(1,254,10,.55),0 0 14px rgba(1,254,10,.25);animation:stbNeonG 2.4s ease-in-out infinite}
  @keyframes stbNeonR{0%,100%{text-shadow:0 0 6px rgba(255,0,0,.5),0 0 14px rgba(255,0,0,.2)}50%{text-shadow:0 0 9px rgba(255,0,0,.85),0 0 22px rgba(255,0,0,.4)}}
  @keyframes stbNeonG{0%,100%{text-shadow:0 0 6px rgba(1,254,10,.5),0 0 14px rgba(1,254,10,.2)}50%{text-shadow:0 0 9px rgba(1,254,10,.85),0 0 22px rgba(1,254,10,.4)}}
  @media (prefers-reduced-motion:reduce){.stb-an-verdict{animation:none!important}}
  .stb-showme{margin:14px 14px 6px;width:calc(100% - 28px);flex:0 0 auto;align-self:stretch;box-sizing:border-box;height:38px;border-radius:8px;border:1px solid #C9A84B;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.03em;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;box-shadow:0 2px 7px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.4)}
  .stb-showme:hover{filter:brightness(1.07)}
  .stb-split{margin-top:0;background:#0c0d11;color:#E8B84B;border-color:#1d2026;box-shadow:none}
  .stb-showme.on{outline:2px solid #fff;outline-offset:-2px}
  .stb-split.on{background:#1b1407;border-color:#E8B84B;outline:2px solid #E8B84B;outline-offset:-2px}
  .stb-split:hover{border-color:#C9A84B;filter:none}
  .stb-an-text{padding:8px 14px 14px;font:500 13px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5;color:#c4ccd4;overflow:auto;flex:1 1 auto;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .stb-an-text::-webkit-scrollbar{width:8px}.stb-an-text::-webkit-scrollbar-track{background:transparent}.stb-an-text::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .stb-an-lead{margin:0 0 10px;font:600 13.5px 'Plus Jakarta Sans',system-ui,sans-serif;color:#e7edf4;line-height:1.5}
  .stb-an-steps{margin:0 0 10px;padding:0;list-style:none;counter-reset:stb}
  .stb-an-steps li{counter-increment:stb;position:relative;padding:0 0 8px 26px;line-height:1.45;color:#c4ccd4}
  .stb-an-steps li::before{content:counter(stb);position:absolute;left:0;top:0;width:18px;height:18px;border-radius:6px;background:#0c0d11;border:1px solid #1d2026;color:#E8B84B;font:800 11px 'IBM Plex Mono',monospace;display:grid;place-items:center}
  .stb-an-risk{margin:0;padding:8px 10px;border-radius:8px;background:rgba(255,91,110,.08);border:1px solid rgba(255,91,110,.3);color:#ffb0b8;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.45}
  .stb-an-dis{padding:8px 14px 14px;font:600 10px 'Plus Jakarta Sans',system-ui,sans-serif;color:#6b7580;border-top:1px solid #13151a}
  .stb-tfmenu-wrap{position:fixed;z-index:4200;background:#08090c;border:1px solid #1d2026;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .stb-tfmenu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:200px}
  .stb-tfi{height:30px;border-radius:7px;border:1px solid #232c38;background:#0c0d11;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
  .stb-tfi:hover{border-color:#3a4654;color:#eaf0f6}
  .stb-tfi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .stb-tfi.best{box-shadow:inset 0 0 0 1px rgba(232,184,75,.45)}
  .stb-discov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(6,8,11,.8);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .3s ease}
  .stb-discov.on{opacity:1}
  .stb-disc-card{width:min(560px,100%);max-height:calc(100dvh - 36px);overflow:auto;box-sizing:border-box;padding:22px 24px;border-radius:16px;display:flow-root;background:linear-gradient(180deg,rgba(15,17,21,.99),rgba(9,10,13,.99));border:1px solid #5c4a1e;box-shadow:0 26px 70px rgba(0,0,0,.66),inset 0 1px 0 rgba(247,219,141,.12),0 6px 0 #352810;color:#d4dae1;font-family:'Plus Jakarta Sans',system-ui,sans-serif;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent;transform:translateY(14px);transition:transform .3s ease}
  .stb-discov.on .stb-disc-card{transform:none}
  .stb-disc-card::-webkit-scrollbar{width:8px}.stb-disc-card::-webkit-scrollbar-track{background:transparent}.stb-disc-card::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .stb-disc-fl{float:right;width:130px;height:130px;margin:0 0 8px 18px;shape-outside:margin-box;user-select:none;pointer-events:none}
  .stb-disc-fl img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 15px rgba(0,0,0,.55))}
  .stb-disc-h{font:700 16px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;color:#E8B84B;margin:0 0 10px}
  .stb-disc-card p{font-size:12.7px;line-height:1.6;color:#c4ccd4;margin:0 0 9px}
  .stb-disc-card p b{color:#eaeff4}
  .stb-disc-chk{display:flex;align-items:flex-start;gap:10px;clear:both;margin:12px 0 0;cursor:pointer;font-size:12.3px;line-height:1.5;color:#d4dae1}
  .stb-disc-chk input{flex:none;width:19px;height:19px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer}
  .stb-disc-ok{clear:both;display:block;width:100%;margin-top:16px;height:46px;border:1px solid #C9A84B;border-radius:12px;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 14px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.03em;cursor:pointer}
  .stb-disc-ok:disabled{opacity:.45;cursor:not-allowed}
  .stb-modal{position:fixed;inset:0;z-index:10050;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .stb-modal-box{width:min(560px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #1d2026;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .stb-modal-box::-webkit-scrollbar{width:8px}.stb-modal-box::-webkit-scrollbar-track{background:transparent}.stb-modal-box::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .stb-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #13151a;position:sticky;top:0;background:#0b0f15;z-index:1}
  .stb-modal-h b{font:800 17px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;letter-spacing:.02em;flex:1}
  .stb-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;cursor:pointer;font-size:16px}
  .stb-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.55}
  .stb-modal-b p{margin:0 0 10px}
  .stb-modal-b h4{margin:14px 0 7px;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#eef4fb;letter-spacing:.06em;text-transform:uppercase}
  .stb-modal-b ol{margin:0;padding:0;list-style:none;counter-reset:sm}
  .stb-modal-b ol li{counter-increment:sm;position:relative;padding:0 0 9px 30px;line-height:1.5}
  .stb-modal-b ol li::before{content:counter(sm);position:absolute;left:0;top:0;width:20px;height:20px;border-radius:6px;background:#0c0d11;border:1px solid #1d2026;color:#E8B84B;font:800 11px 'IBM Plex Mono',monospace;display:grid;place-items:center}
  .stb-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5}
  /* diálogo de ajustes del indicador: réplica del de TradingView (tema oscuro): pestañas Inputs / Style / Visibility,
     filas etiqueta-izquierda / control-derecha, casillas, muestras de color con tramo de línea, Defaults / Cancel / Ok */
  .tv-ov{position:fixed;inset:0;z-index:10050;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:18px}
  .tv-dlg{width:520px;max-width:100%;max-height:min(640px,92vh);display:flex;flex-direction:column;background:#15171c;color:#d1d4dc;border-radius:8px;box-shadow:0 2px 4px rgba(0,0,0,.2),0 24px 60px rgba(0,0,0,.55);font:14px -apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,Ubuntu,sans-serif;overflow:hidden}
  .tv-h{display:flex;align-items:center;height:56px;padding:0 10px 0 20px;flex:0 0 auto}
  .tv-h b{font-size:20px;font-weight:600;color:#d1d4dc;flex:1 1 auto;letter-spacing:0}
  .tv-x{width:36px;height:36px;border:0;background:transparent;color:#787b86;cursor:pointer;border-radius:6px;display:grid;place-items:center}
  .tv-x:hover{background:#2a2e39;color:#d1d4dc}
  .tv-tabs{display:flex;gap:0;padding:0 20px;border-bottom:1px solid #2a2e39;flex:0 0 auto}
  .tv-tabs button{height:38px;padding:0 0 0 0;margin-right:24px;border:0;background:transparent;color:#787b86;font:600 14px -apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,sans-serif;cursor:pointer;position:relative}
  .tv-tabs button:hover{color:#d1d4dc}
  .tv-tabs button.on{color:#d1d4dc}
  .tv-tabs button.on::after{content:'';position:absolute;left:0;right:0;bottom:-1px;height:3px;border-radius:3px 3px 0 0;background:#2962ff}
  .tv-b{flex:1 1 auto;min-height:0;overflow-y:auto;padding:8px 20px 16px;scrollbar-width:thin;scrollbar-color:#434651 transparent}
  .tv-b::-webkit-scrollbar{width:8px}.tv-b::-webkit-scrollbar-track{background:transparent}.tv-b::-webkit-scrollbar-thumb{background:#434651;border-radius:5px;border:2px solid transparent;background-clip:padding-box}.tv-b::-webkit-scrollbar-thumb:hover{background:#50535e;background-clip:padding-box}
  .tv-sec{font:600 10px -apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#787b86;margin:22px 0 6px;display:flex;align-items:center;gap:6px}
  .tv-sec:first-child{margin-top:10px}
  .tv-sec .ok{color:#26a69a}
  .tv-r{display:flex;align-items:center;min-height:38px;gap:10px}
  .tv-r>label.tv-l{flex:1 1 auto;min-width:0;color:#d1d4dc;font-size:14px;cursor:default}
  .tv-r.sub{padding-left:28px;min-height:34px}
  .tv-r.sub>label.tv-l{color:#b2b5be}
  .tv-in{width:90px;height:34px;box-sizing:border-box;padding:0 10px;border-radius:4px;border:1px solid #434651;background:#15171c;color:#d1d4dc;font:14px -apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,sans-serif;outline:0;text-align:left}
  .tv-in:hover{border-color:#50535e}.tv-in:focus{border-color:#2962ff}
  select.tv-in{width:auto;min-width:96px;max-width:170px;appearance:none;-webkit-appearance:none;padding-right:26px;background:#15171c url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23787b86' stroke-width='2.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") no-repeat right 8px center;cursor:pointer}
  select.tv-in.sm{min-width:86px;max-width:110px}
  .tv-ck{width:18px;height:18px;flex:0 0 auto;border-radius:3px;border:1.5px solid #787b86;background:transparent;display:grid;place-items:center;cursor:pointer;padding:0;box-sizing:border-box}
  .tv-ck svg{width:12px;height:12px;opacity:0}
  .tv-ck.on{background:#2962ff;border-color:#2962ff}
  .tv-ck.on svg{opacity:1}
  .tv-ck:hover:not(.on){border-color:#d1d4dc}
  .tv-ctl{display:flex;align-items:center;gap:4px;flex:0 0 auto}
  .tv-sw{position:relative;height:34px;min-width:34px;padding:0 7px;box-sizing:border-box;display:flex;align-items:center;gap:8px;border-radius:4px;border:1px solid #434651;background:#15171c;cursor:pointer}
  .tv-sw:hover{border-color:#50535e}
  .tv-sw.wide{width:68px}
  .tv-sw i{width:18px;height:18px;border-radius:3px;flex:0 0 auto;box-shadow:inset 0 0 0 1px rgba(255,255,255,.08)}
  .tv-sw i.alpha{background:repeating-conic-gradient(#434651 0 25%,#15171c 0 50%) 0 0/8px 8px;position:relative;overflow:hidden}
  .tv-sw i.alpha::after{content:'';position:absolute;inset:0;background:var(--c);opacity:var(--a,0)}
  .tv-sw u{display:block;width:22px;height:0;border-top:var(--w,2px) var(--ls,solid) var(--c)}
  .tv-ib{width:34px;height:34px;box-sizing:border-box;border-radius:4px;border:1px solid #434651;background:#15171c;color:#b2b5be;cursor:pointer;display:grid;place-items:center}
  .tv-ib:hover{border-color:#50535e;color:#d1d4dc}
  .tv-ib svg{width:18px;height:18px}
  .tv-f{display:flex;align-items:center;gap:8px;padding:12px 20px;border-top:1px solid #2a2e39;flex:0 0 auto}
  .tv-f .sp{flex:1 1 auto}
  .tv-btn{height:34px;padding:0 16px;border-radius:4px;border:1px solid #434651;background:transparent;color:#d1d4dc;font:600 14px -apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,sans-serif;cursor:pointer;display:inline-flex;align-items:center;gap:6px}
  .tv-btn:hover{background:#2a2e39}
  .tv-btn.pri{background:#2962ff;border-color:#2962ff;color:#fff}
  .tv-btn.pri:hover{background:#1e53e5}
  .tv-pop{position:fixed;z-index:10060;background:#15171c;border:1px solid #434651;border-radius:6px;box-shadow:0 8px 24px rgba(0,0,0,.5);padding:10px;min-width:150px;font:13px -apple-system,BlinkMacSystemFont,'Trebuchet MS',Roboto,sans-serif;color:#d1d4dc}
  .tv-pop .row{display:flex;align-items:center;gap:8px;margin:6px 0}
  .tv-pop input[type=color]{width:34px;height:28px;border:1px solid #434651;border-radius:4px;background:#15171c;padding:1px;cursor:pointer}
  .tv-pop input[type=range]{flex:1 1 auto;accent-color:#2962ff}
  .tv-pop .opt{display:flex;align-items:center;gap:10px;height:30px;padding:0 8px;border-radius:4px;cursor:pointer}
  .tv-pop .opt:hover{background:#2a2e39}.tv-pop .opt.on{background:#2a2e39}
  .tv-pop .opt u{display:block;width:60px;height:0;border-top:var(--w,1px) var(--ls,solid) #d1d4dc}
  .tv-pop .grid{display:grid;grid-template-columns:repeat(9,22px);gap:4px;margin:4px 0 8px}
  .tv-pop .grid b{width:22px;height:22px;border-radius:3px;cursor:pointer;box-shadow:inset 0 0 0 1px rgba(255,255,255,.1)}
  .tv-pop .grid b:hover{transform:scale(1.12)}
  .tv-note{font-size:12px;color:#787b86;line-height:1.45;margin:4px 0 10px}
  @media(max-width:820px){.stb-side{display:none}}
  `;
  document.head.appendChild(s);
}

const CHEV = '<svg class="stb-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
const IC_EXP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>';
const IC_HELP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>';
const IC_RADAR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6-6"/></svg>';
const IC_BELL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
const IC_CHK = '<svg viewBox="0 0 24 24" fill="none" stroke="#06110b" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4L19 6"/></svg>';

/* ═══════════════ apertura ═══════════════ */
/* abrirSTrendBot({ par, tf }): el Radar (y cualquier otra sección) abre directamente una moneda en una temporalidad. */
export async function abrirSTrendBot(opts) {
  if ($('stb-overlay')) return;
  if (opts && opts.par) { const id = String(opts.par).toUpperCase().replace(/USDT$/, ''), q = parDe(id) || (/^[A-Z0-9]{2,12}$/.test(id) ? { id, s: id + 'USDT', n: id } : null); if (q && q.s) { const obj = { id: q.id, s: q.s, n: q.n, grupo: 'cripto', ico: q.ico || '', cg: q.cg || '' }; S.slotCri = obj; S.activo = obj; S.velas = []; S._vistaSet = false; S._ST = null; } }
  if (opts && opts.tf && TFS.some((t) => t.id === opts.tf)) S.tf = opts.tf;
  estilos(); cargarCfg();
  const ov = document.createElement('div'); ov.id = 'stb-overlay';
  ov.innerHTML = `
    <div class="stb-top">
      <button class="stb-back" id="stb-back">${IC_BACK}Back</button>
      <button class="stb-ico" id="stb-help" title="How it works">${IC_HELP}</button>
      <div class="stb-sep"></div>
      <button class="stb-cripto" id="stb-cripto"><i id="stb-cripto-ic"></i><b id="stb-cripto-nm">DOGE/USDT</b>${CHEV}</button>
      <button class="stb-tfsel" id="stb-tfsel"><b id="stb-tfsel-n">45m</b>${CHEV}</button>
      <button class="stb-ico" id="stb-tipo" title="Chart type"></button>
      <button class="stb-ico" id="stb-replay" title="Bar replay"></button>
      <div class="stb-pxbox"><b class="stb-px" id="stb-px"></b><span class="stb-chg" id="stb-chg"></span></div>
      <div class="stb-spacer"></div>
      <div class="stb-an-verdict" id="stb-an-verdict">Analyzing</div>
      <button class="stb-radar" id="stb-radar" title="Radar: scan the whole market with this system">${IC_RADAR}<b>Radar</b></button>
      <button class="stb-radar" id="stb-track" title="7-month track record of the house analysts (S-Trend 2.0)"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 14l3-3 3 3 4-5"/></svg><b>Track record</b></button>
      <button class="stb-ico" id="stb-bell" title="Signal alerts (BUY / SELL)">${IC_BELL}</button>
      <div class="stb-cd" id="stb-cd" title="Next candle"><span class="stb-cd-ring" id="stb-cd-ring"></span><b id="stb-cd-v">--:--</b></div>
      <button class="stb-ico ob-indbtn" id="stb-ind" data-ind title="Indicators">I</button>
      <button class="stb-ico stb-anbtn on" id="stb-an" title="Analyst (Jesús)"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"></button>
      <button class="stb-ico" id="stb-exp" title="Export image">${IC_EXP}</button>
    </div>
    <div class="stb-stage">
      <div class="stb-cvwrap" id="stb-cvwrap">
        <div class="stb-cv" id="stb-cv"></div>
        <canvas class="stb-fx" id="stb-fx"></canvas>
        <canvas class="stb-cross" id="stb-cross"></canvas>
        <div class="stb-wm"><img src="${LOGO}" alt=""></div>
        <div class="stb-panel" id="stb-panel" hidden></div>
        <button class="mc-goright stb-goright" id="stb-goright" title="Go to current price"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 5l7 7-7 7"/><path d="M16 5v14"/></svg></button>
        <div class="stb-spin" id="stb-spin">Loading market data…</div>
      </div>
      <aside class="stb-side" id="stb-side">
        <div class="stb-an-top"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"><div class="stb-an-id"><b>Bot 8</b><span id="stb-an-sub">Support only · not financial advice</span></div><button class="stb-lang" id="stb-an-lang" title="Idioma / Language">ES</button></div>
        <button class="stb-showme" id="stb-showme">Show me the entry</button>
        <button class="stb-showme stb-split" id="stb-split">Split entries</button>
        <div class="stb-an-text" id="stb-an-text">Open the chart and the analyst follows the system with you in real time.</div>
        <div class="stb-an-dis" id="stb-an-dis">This is not financial advice. The analyst only helps you follow the system correctly and guarantees no result.</div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('stb-back').onclick = cerrar;
  $('stb-cripto').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('stb-cripto'), { actual: (S.slotCri && S.slotCri.id) || null, soloCripto: true, alSeleccionar: (id, par) => elegir(par) }); };
  $('stb-tfsel').onclick = (e) => { e.stopPropagation(); if (_menu) { cerrarMenu(); return; } menuTfs($('stb-tfsel')); };
  $('stb-an').onclick = () => { renderAnalista({ typ: true }); };
  { const bl = $('stb-bell'); if (bl) { bl.classList.toggle('on', !!S.alertOn); bl.onclick = (e) => { e.stopPropagation(); toggleAlerta(bl); }; } }
  { const rb = $('stb-radar'); if (rb) rb.onclick = (e) => { e.stopPropagation(); irARadar(); }; }
  { const tb = $('stb-track'); if (tb) tb.onclick = async (e) => { e.stopPropagation(); try { const m = await import('../../assets/js/signals/track-record.js?v=16'); m.abrirCasa('en'); } catch (_) {} }; }
  { const lb = $('stb-an-lang'); if (lb) lb.onclick = (e) => { e.stopPropagation(); S.lang = (S.lang === 'en') ? 'es' : 'en'; renderAnalista({ typ: true }); renderPanel(true); }; }
  { const hb = $('stb-help'); if (hb) hb.onclick = (e) => { e.stopPropagation(); abrirComoFunciona(); }; }
  // "How it works" guiado (26 dic): 1ª vez recorrido completo (y al entrar por primera vez tras el disclaimer); despues, el sistema escrito.
  import(new URL('../../assets/js/tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('../../assets/js/tutor/guias/strendbot.js?v=1', import.meta.url).href);
    const vivo = () => !!document.getElementById('stb-cvwrap') && !document.querySelector('.stb-discov'); const hb = $('stb-help'); if (!hb) return;
    hb.onclick = async (e) => { e.stopPropagation(); if (TU.primeraVez('strendbot')) await TU.guiar({ id: 'strendbot', pasos: G.pasos(), vivo }); else abrirComoFunciona(); };
    let n = 0; const esp = setInterval(() => { n++; if (!document.getElementById('stb-cvwrap') || n > 600) { clearInterval(esp); return; } if (document.querySelector('.stb-discov')) return; clearInterval(esp); TU.autoArrancar({ id: 'strendbot', pasos: G.pasos, espera: 3000, vivo }); }, 500);
  }).catch(() => {});
  { const mb = $('stb-showme'); if (mb) mb.onclick = (e) => { e.stopPropagation(); if (S._modoPos === 'una') { apagarPos(); return; } mostrarEntrada(); }; }
  { const sb = $('stb-split'); if (sb) sb.onclick = (e) => { e.stopPropagation(); if (S._modoPos === 'split') { apagarPos(); return; } mostrarEscalonadas(); }; }
  $('stb-exp').onclick = exportar;
  { const gr = $('stb-goright'); if (gr) gr.onclick = (e) => { e.stopPropagation(); vistaDefecto(); }; }
  window.addEventListener('resize', onResize);
  pintarCoin(); pintarTfs();
  tick1s();
  if (!S._clk) S._clk = setInterval(tick1s, 1000);
  await montarChart();
  NIV.seccion = 'strendbot';
  try { S.barra = montarBarra($('stb-cvwrap')); } catch (_) { S.barra = null; }
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('stb-cvwrap'), el: $('stb-ind'), lang: () => S.lang, maxOsc: 2, hoverClic: true, getVelas: () => (S.velas || []).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), estado: S._capaEst }); } catch (_) { S._capa = null; }
  try { EST.resetSenal(); EST.iniciar({ S, registrar: registrarEstrategia, analista, senal: onSenal, lineaST, lineaRX, colorVelas, indicadores: leerInds }); } catch (_) {}
  aplicarEstiloST();
  conectarOrdenes();
  S._raf = requestAnimationFrame(rafLoop);
  cargar();
  if (!discOK()) mostrarDisc();
}

/* ── Disclaimer (misma dinámica de la plataforma). Exonera a DecFreedom; analista = solo apoyo. ── */
function discOK() { try { return localStorage.getItem('strendbot_disc_ok') === '1'; } catch (_) { return false; } }
function mostrarDisc() {
  const host = $('stb-overlay') || document.body;
  if (host.querySelector('#stb-disc')) return;
  const es = discEs(false);
  const T = es ? {
    p1: 'S Trend 2.0 es una herramienta de análisis y señales con fines exclusivamente informativos y educativos. Sus señales BUY y SELL, niveles, órdenes límite y objetivos son cálculos automáticos sobre el precio: no son recomendaciones ni asesoría financiera, de inversión, legal ni fiscal. DecFreedom no garantiza ningún resultado, beneficio ni rendimiento.',
    p2: 'El analista solo es apoyo para seguir el sistema; no garantiza beneficios de ningún tipo ni te dice qué comprar o vender. Operar con apalancamiento conlleva un riesgo muy alto y puedes perder la totalidad de tu capital. Cada análisis, interpretación y decisión es TUYA y solo tú respondes por ella.',
    p3: 'En la máxima medida que permita la ley, DecFreedom, sus dueños, colaboradores y afiliados quedan exonerados de toda responsabilidad por cualquier pérdida, daño, reclamación o demanda derivada del uso de esta herramienta. Al continuar aceptas este aviso y los Términos y Condiciones.',
    chk: 'He leído y acepto este aviso y los Términos y Condiciones. Entiendo que las señales no garantizan ningún resultado y que uso la herramienta bajo mi entera responsabilidad.', ok: 'Aceptar'
  } : {
    p1: 'S Trend 2.0 is an analysis and signal tool for informational and educational purposes only. Its BUY and SELL signals, levels, limit orders and targets are automatic calculations on price: they are not recommendations nor financial, investment, legal or tax advice. DecFreedom does not guarantee any result, profit or performance.',
    p2: 'The analyst is support only to help you follow the system; it guarantees no profit of any kind and never tells you what to buy or sell. Trading with leverage carries a very high risk and you may lose all of your capital. Every analysis, interpretation and decision is YOURS and you alone are responsible for it.',
    p3: 'To the maximum extent permitted by law, DecFreedom, its owners, contributors and affiliates are released from any liability for any loss, damage, claim or lawsuit arising from the use of this tool. By continuing you accept this notice and the Terms and Conditions.',
    chk: 'I have read and I accept this notice and the Terms and Conditions. I understand the signals do not guarantee any result and that I use the tool entirely at my own risk.', ok: 'Accept'
  };
  const m = document.createElement('div'); m.className = 'stb-discov'; m.id = 'stb-disc';
  m.innerHTML = `<div class="stb-disc-card"><img class="stb-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'"><div class="stb-disc-h">${es ? 'Aviso importante' : 'Important notice'}</div><p>${T.p1}</p><p>${T.p2}</p><p>${T.p3}</p><label class="stb-disc-chk"><input type="checkbox" id="stb-disc-agree"><span>${T.chk}</span></label><button class="stb-disc-ok" id="stb-disc-ok" disabled>${T.ok}</button></div>`;
  host.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  botonIdiomaDisc(m.querySelector('.stb-disc-card'), es, () => { m.remove(); mostrarDisc(); });
  m.onclick = (e) => { if (e.target === m) { e.preventDefault(); e.stopPropagation(); } };
  const chk = m.querySelector('#stb-disc-agree'), ok = m.querySelector('#stb-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) { ok.removeAttribute('disabled'); ok.style.opacity = ''; ok.style.cursor = ''; } else { ok.setAttribute('disabled', ''); ok.style.opacity = '.45'; ok.style.cursor = 'not-allowed'; } });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('strendbot_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}

/* Ir a Radar desde el bot. El overlay del bot NO se elimina mientras el radar está abierto (analisis.js barrería el overlay nuevo
 * al desaparecer el de la herramienta abierta): se oculta y vuelve a aparecer al cerrar el radar. Si el radar ya existe (venimos de
 * él), con cerrar el bot basta: el radar se muestra solo. */
async function irARadar() {
  if (S._radarAbriendo) return;
  if (document.getElementById('rd-overlay')) { cerrar(); return; }
  S._radarAbriendo = true; const ov = $('stb-overlay');
  try {
    const m = await import(new URL('../radar/radar.js?v=61', import.meta.url).href);
    if (ov) ov.style.display = 'none';
    await m.abrirRadar();
    if (!document.getElementById('rd-overlay')) throw new Error('radar sin overlay');
    const volver = () => { if (document.getElementById('rd-overlay')) return; clearInterval(t); try { obs.disconnect(); } catch (_) {} const o = $('stb-overlay'); if (o) o.style.display = ''; };
    const obs = new MutationObserver(volver); obs.observe(document.body, { childList: true }); const t = setInterval(volver, 500);
  } catch (e) {
    // Limpieza total ante cualquier fallo del radar: quitar un rd-overlay a medias (si no, queda un overlay fijo que
    // congela la pantalla y bloquea el scroll de la portada) y DEVOLVER el bot visible. Nunca dejar al usuario sin vista.
    try { const rd = document.getElementById('rd-overlay'); if (rd) rd.remove(); } catch (_) {}
    if (ov) ov.style.display = '';
    try { console.warn('[stb] radar', e); } catch (_) {}
  }
  finally { S._radarAbriendo = false; }
}
function remontarCapa() {   // la capa de indicadores cuelga de la serie: al cambiar el tipo de vela se vuelve a montar con su estado
  let est = null; try { est = S._capa && S._capa.estado && S._capa.estado(); if (S._capa) S._capa.destruir(); } catch (_) {} S._capa = null;
  try { S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('stb-cvwrap'), el: $('stb-ind'), lang: () => S.lang, maxOsc: 2, hoverClic: true, getVelas: () => (S.velas || []).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), estado: est || S._capaEst }); } catch (_) {}
}
function cerrar() {
  cerrarStream(); try { S._rep && S._rep.destruir(); } catch (_) {} S._rep = null;
  try { cerrarBarraInd(); } catch (_) {} try { cerrarCfg(); } catch (_) {} try { cerrarComoFunciona(); } catch (_) {}
  S.showMe = null; S._smAnim = null;
  try { clearInterval(S._timer); } catch (_) {} S._timer = null;
  try { clearInterval(S._clk); } catch (_) {} S._clk = null;
  try { clearInterval(S._anTyp); } catch (_) {} S._anTyp = null;
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { if (S._capa) { try { S._capaEst = S._capa.estado && S._capa.estado(); } catch (_) {} S._capa.destruir && S._capa.destruir(); } } catch (_) {} S._capa = null;
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S.barra && S.barra.desmontar && S.barra.desmontar(); } catch (_) {} S.barra = null;
  try { S.chart && S.chart.remove(); } catch (_) {} S.chart = null; S._stUp = S._stDn = S._rxR = S._rxG = null;
  window.removeEventListener('resize', onResize);
  try { const st = document.getElementById('stb-alert-stack'); if (st) st.remove(); } catch (_) {}
  // Defensa: si quedó un overlay del Radar colgando (abierto desde el bot), quitarlo también. Si no, al cerrar el bot
  // sobreviviría un overlay fijo a pantalla completa que, en modo overlay sobre la portada, le bloquea el scroll.
  try { const rd = document.getElementById('rd-overlay'); if (rd) rd.remove(); } catch (_) {}
  const ov = $('stb-overlay'); if (ov) ov.remove();
}

/* ═══════════════ gráfica ═══════════════ */
async function montarChart() {
  const LC = await lib(); S.LC = LC;
  const chart = LC.createChart($('stb-cv'), {
    autoSize: true, localization: { locale: 'en' },
    layout: { background: { type: 'solid', color: '#05070a' }, textColor: '#8b95a1', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, attributionLogo: false },
    grid: { vertLines: { color: 'rgba(255,255,255,.028)' }, horzLines: { color: 'rgba(255,255,255,.028)' } },
    rightPriceScale: { borderColor: '#222b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#222b35', timeVisible: true, secondsVisible: false, rightOffset: 4, barSpacing: 7, minBarSpacing: 0.5 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart; aplicarEjeLC(chart);
  S.serie = serieVirtual({ clave: 'strendbot', chart, LC, opciones: { priceLineVisible: true, lastValueVisible: true }, onCambio: () => { remontarCapa(); S._fetchAt = Date.now(); } });   // serie "virtual": velas, huecas, barras, línea… (botón de las velitas)
  botonTipo($('stb-tipo'), { clave: 'strendbot', serie: S.serie, es: () => S.lang === 'es' });
  if (!S._velasFull) S._velasFull = velasConReplay(S, () => S._rep);   // durante el replay, S.velas = solo las velas visibles: el sistema, el analista y los indicadores reaccionan vela a vela
  S._rep = crearReplay({ host: $('stb-cvwrap'), chart, boton: $('stb-replay'), es: () => S.lang === 'es', getVelas: () => S._velasFull(),
    aplicar: (vis, viva) => { try { S.serie.setData(vis); if (viva) S.serie.update(viva); } catch (_) {} S._fetchAt = Date.now(); try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} pintarPrecio(); },
    vivo: (c) => { fijarVelaViva(c); pintarPrecio(); },
    alSalir: () => { try { S.serie.setData(S._velasFull()); } catch (_) {} S._fetchAt = Date.now(); try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} try { S.chart.timeScale().scrollToRealTime(); } catch (_) {} pintarPrecio(); cargar(true); } });
  try { S._aj = montarAjustes({ host: $('stb-cv'), getChart: () => S.chart, getSeries: () => [S.serie], caps: { cursor: false } }); } catch (_) {}
  // Umbral de la tendencia como DOS series nativas (alcista / bajista), igual que los dos plot del Pine: participan
  // en el autoescalado, así el gráfico se abre para mostrar la línea como en TradingView.
  // Sin línea propia (lineVisible:false): la pinta la estrategia tramo a tramo, porque LC une un tramo con el siguiente
  // aunque haya huecos. Las series quedan solo para el autoescalado (que el umbral entre en pantalla) y la etiqueta de la escala.
  const stOpts = { color: '#fbff00', lineWidth: 2, lineVisible: false, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false };
  try { S._stUp = chart.addSeries(LC.LineSeries, stOpts); S._stDn = chart.addSeries(LC.LineSeries, stOpts); } catch (_) { S._stUp = S._stDn = null; }
  // Umbral de REACCIÓN (segundo umbral): rojo encima del precio en ciclo bajista, verde debajo en ciclo alcista.
  try { S._rxR = chart.addSeries(LC.LineSeries, Object.assign({}, stOpts, { color: '#ff0000' })); S._rxG = chart.addSeries(LC.LineSeries, Object.assign({}, stOpts, { color: '#00e676' })); } catch (_) { S._rxR = S._rxG = null; }
  const wrap = $('stb-cvwrap'), cvEl = $('stb-cv');
  wrap.addEventListener('mousemove', (e) => {
    try {
      const tl = S.barra && S.barra._tools;
      if (tl) { const rr0 = wrap.getBoundingClientRect(), lx0 = e.clientX - rr0.left; if (lx0 < 26) { clearTimeout(S._barHide); S._barHide = null; tl.classList.add('abierta'); } else if (lx0 > 112 && !S._barHide) { S._barHide = setTimeout(() => { S._barHide = null; if (NIV.herr === 'cursor' && !(tl.dataset && tl.dataset.pop)) tl.classList.remove('abierta'); }, 450); } }
    } catch (_) {}
    if ((NIV.herr && NIV.herr !== 'cursor') || (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-pop,.nv-topbar,.nv-tools-tab'))) { S._cursor = null; dibujarCruz(); return; }
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (lineaBotEn(x, y)) { cvEl.style.cursor = 'pointer'; S._cursor = { x, y }; dibujarCruz(); return; }   // cualquier parte del bot: manita
    if (S._capa && S._capa.lineaEn && S._capa.lineaEn(x, y)) { cvEl.style.cursor = 'pointer'; S._cursor = { x, y }; dibujarCruz(); return; }
    S._cursor = { x, y };
    let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
    let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
    const cur = cursorDeEje(x, y, { x1, y1: wrap.clientHeight - tsH, yTime: wrap.clientHeight - tsH });
    cvEl.style.cursor = (cur === 'crosshair') ? '' : cur;
    dibujarCruz();
  });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; dibujarCruz(); });
  wrap.addEventListener('mousedown', (e) => {   // clic sobre el bot -> su barra de ajustes; sobre un indicador -> la suya
    if (e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-pop,.nv-topbar,.nv-tools-tab,.mc-modal,.mc-leg,.indtb,.indtb-pop,.stb-modal')) return;
    if (NIV.herr && NIV.herr !== 'cursor') return;
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (lineaBotEn(x, y)) { e.preventDefault(); e.stopPropagation(); abrirBarraBot(); return; }
    if (S._capa && S._capa.lineaEn) { const lid = S._capa.lineaEn(x, y); if (lid) { e.preventDefault(); e.stopPropagation(); try { S._capa.abrirLinea(lid); } catch (_) {} return; } }
  }, true);
}

/* ═══════════════ umbral (series LC): datos desde la estrategia + estilo/visibilidad ═══════════════ */
function lineaST(upD, dnD) { try { if (S._stUp) S._stUp.setData(upD || []); if (S._stDn) S._stDn.setData(dnD || []); } catch (_) {} aplicarEstiloST(); }
function lineaRX(rD, gD) { try { if (S._rxR) S._rxR.setData(rD || []); if (S._rxG) S._rxG.setData(gD || []); } catch (_) {} }
const LS_LC = { solid: 0, dotted: 1, dashed: 2 };
function aplicarEstiloST() {
  const st = S.bot.st, oc = !!S.bot.oculto, lbl = st.lblScale !== false;
  const op = (o) => ({ visible: !oc && !!o.on, color: o.col, lineVisible: false, lastValueVisible: lbl });
  try { if (S._stUp) S._stUp.applyOptions(op(st.bullTrend)); if (S._stDn) S._stDn.applyOptions(op(st.bearTrend)); const rxOn = S.bot.in.reaction !== false; if (S._rxR) S._rxR.applyOptions(Object.assign(op(st.rxBear || { on: true, col: '#ff0000', w: 2 }), rxOn ? {} : { visible: false })); if (S._rxG) S._rxG.applyOptions(Object.assign(op(st.rxBull || { on: true, col: '#00e676', w: 2 }), rxOn ? {} : { visible: false })); } catch (_) {}
}
function limpiarST() { try { if (S._stUp) S._stUp.setData([]); if (S._stDn) S._stDn.setData([]); if (S._rxR) S._rxR.setData([]); if (S._rxG) S._rxG.setData([]); } catch (_) {} }
/* Chromatic Trend Segment (barcolor del Pine): velas coloreadas por tendencia. */
function colorVelas(tr) {
  S._tr = tr || S._tr; if (!S.serie || !S.velas.length) return;
  const on = !!S.bot.in.chromatic && S.bot.st.barOn !== false && !S.bot.oculto, v = S.velas, t = S._tr || [];
  try {
    if (on) { const up = S.bot.st.barUp, dn = S.bot.st.barDn; S.serie.setData(v.map((c, i) => { const col = t[i] === -1 ? dn : up; return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, color: col, wickColor: col, borderColor: col }; })); }
    else S.serie.setData(v.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
  } catch (_) {}
}
const TF_MIN = { '1m': 1, '2m': 1, '3m': 1, '5m': 1, '10m': 1, '15m': 1, '30m': 1, '45m': 1 };
function calcOculto() { const v = S.bot.vis || { min: true, hr: true }; S.bot.oculto = !(TF_MIN[S.tf] ? v.min : v.hr); }
function aplicarCambioBot(todo) {   // cualquier cambio de ajustes: visibilidad, estilo del umbral, velas, precisión, panel
  calcOculto(); aplicarEstiloST(); aplicarPrecision(S.velas);
  const chrom = !!S.bot.in.chromatic && S.bot.st.barOn !== false && !S.bot.oculto;
  if (todo || S._chromPrev !== chrom || chrom) { S._chromPrev = chrom; colorVelas(); }
  renderPanel(true);
}

/* ═══════════════ hover / clic sobre CUALQUIER parte del indicador ═══════════════ */
function distSeg(px, py, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; if (!l2) return Math.hypot(px - x1, py - y1); let t = ((px - x1) * dx + (py - y1) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)); }
function lineaBotEn(x, y) {
  const arr = S._stHit || [];
  for (let a = arr.length - 1; a >= 0; a--) { const h = arr[a];
    if (h.rect) { const [rx, ry, rw, rh] = h.rect; if (x >= rx - 3 && x <= rx + rw + 3 && y >= ry - 3 && y <= ry + rh + 3) return h.id; continue; }
    const pts = h.pts || []; for (let k = 1; k < pts.length; k++) if (distSeg(x, y, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]) <= 6) return h.id; }
  return null;
}
/* La barra horizontal del indicador (la MISMA de ui.js que usan todos los indicadores): asa, nombre, pin, color,
   grosor, guiones y engranaje. Aquí el engranaje abre el diálogo completo Inputs / Style. Se coloca ARRIBA. */
function abrirBarraBot() {
  const wrap = $('stb-cvwrap'); if (!wrap) return;
  const r = wrap.getBoundingClientRect(), st = S.bot.st;
  const cfg = { col: st.bullTrend.col, gr: st.bullTrend.w || 2, dash: st.bullTrend.ls === 'dashed', ls: st.bullTrend.ls || 'solid' };
  const bar = abrirBarraInd({ cfg, params: [], opc: [], nombre: 'S Trend 2.0', cx: r.left + r.width / 2, cy: r.top + 10, tipo: 'ovl',
    onCambio: () => { [st.bullTrend, st.bearTrend].forEach((o) => { o.col = cfg.col; o.w = cfg.gr; o.ls = cfg.dash ? 'dashed' : 'solid'; }); aplicarCambioBot(); guardarCfg(); } });
  if (!bar) return;
  try { const del = bar.querySelector('[data-del]'); if (del) { const sep = del.previousElementSibling; if (sep && sep.classList.contains('indtb-sep')) sep.remove(); del.remove(); } } catch (_) {}   // el bot no se "borra": es la sección
  try { const gear = bar.querySelector('[data-gear]'); if (gear) { gear.title = 'Settings'; gear.onclick = (e) => { e.stopPropagation(); abrirCfg(); }; } } catch (_) {}
}

/* ═══════════════ diálogo de configuración: Inputs / Style (en inglés, real, con los componentes de indtb) ═══════════════ */
let _cfgTab = 'in', _cfgSnap = null;
const IC_TVCK = '<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
const IC_TVLINE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 16c3-6 5 6 8 0s5 6 8 0"/></svg>';
const IC_TVW = '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="4" y="6" width="16" height="1.2"/><rect x="4" y="11" width="16" height="2"/><rect x="4" y="16.5" width="16" height="3"/></svg>';
const TV_PAL = ['#ffffff', '#d1d4dc', '#9598a1', '#787b86', '#434651', '#2a2e39', '#131722', '#000000', '#f23645', '#ff9800', '#ffeb3b', '#4caf50', '#089981', '#00bcd4', '#2962ff', '#673ab7', '#e91e63', '#fbff00', '#01fe0a', '#ff0202', '#75036c', '#a35a12', '#8b1016', '#1a8f3a', '#fdf900', '#089b0d', '#00ccff'];
function cerrarCfg() { const m = $('stb-cfg'); if (m) m.remove(); cerrarPopTv(); }
function cerrarPopTv() { const q = $('stb-tvpop'); if (q) q.remove(); document.removeEventListener('mousedown', _popOut, true); }
function _popOut(e) { const q = $('stb-tvpop'); if (q && !q.contains(e.target)) cerrarPopTv(); }
function abrirCfg() {
  cerrarCfg(); _cfgSnap = clon(S.bot);   // Cancel devuelve EXACTAMENTE lo que había al abrir (como TradingView)
  const ov = document.createElement('div'); ov.className = 'tv-ov'; ov.id = 'stb-cfg';
  ov.innerHTML = `<div class="tv-dlg"><div class="tv-h"><b>S Trend 2.0</b><button class="tv-x" id="stb-cfg-x" title="Close"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="tv-tabs"><button data-tab="in" class="${_cfgTab === 'in' ? 'on' : ''}">Inputs</button><button data-tab="st" class="${_cfgTab === 'st' ? 'on' : ''}">Style</button><button data-tab="vis" class="${_cfgTab === 'vis' ? 'on' : ''}">Visibility</button></div>
    <div class="tv-b" id="stb-cfg-b"></div>
    <div class="tv-f"><button class="tv-btn" id="stb-cfg-reset">Defaults</button><span class="sp"></span><button class="tv-btn" id="stb-cfg-cancel">Cancel</button><button class="tv-btn pri" id="stb-cfg-ok">Ok</button></div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener('mousedown', (e) => { e.stopPropagation(); }, true);
  $('stb-cfg-x').onclick = cancelarCfg;   // como TradingView: el diálogo solo se cierra con ✕, Cancel u Ok
 $('stb-cfg-cancel').onclick = cancelarCfg;
  $('stb-cfg-ok').onclick = () => { guardarCfg(); cerrarCfg(); };
  $('stb-cfg-reset').onclick = () => { S.bot = { in: clon(EST.DEFAULTS.in), st: clon(EST.DEFAULTS.st), vis: { min: true, hr: true } }; aplicarCambioBot(true); pintarCfg(); };
  ov.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { _cfgTab = b.dataset.tab; ov.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b)); pintarCfg(); });
  pintarCfg();
}
function cancelarCfg() { if (_cfgSnap) { S.bot = _cfgSnap; _cfgSnap = null; aplicarCambioBot(true); } cerrarCfg(); }
function pintarCfg() {
  const body = $('stb-cfg-b'); if (!body) return; cerrarPopTv();
  const inp = S.bot.in, st = S.bot.st; if (!S.bot.vis) S.bot.vis = { min: true, hr: true };
  const esc = (x) => String(x).replace(/"/g, '&quot;');
  const sec = (t, ok) => `<div class="tv-sec">${ok ? '<span class="ok">✔</span>' : ''}${t}</div>`;
  const rowIn = (k, lbl) => `<div class="tv-r"><label class="tv-l">${lbl}</label><input class="tv-in" data-num="${k}" value="${esc(NUM[k][0]())}" inputmode="decimal"></div>`;
  const rowSel = (k, lbl, val, opts) => `<div class="tv-r"><label class="tv-l">${lbl}</label><select class="tv-in" data-sel="${k}">${opts.map(([v, l]) => `<option value="${v}" ${val === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const ck = (k, on) => `<button type="button" class="tv-ck ${on ? 'on' : ''}" data-ck="${k}">${IC_TVCK}</button>`;
  const rowCk = (k, lbl, on) => `<div class="tv-r">${ck(k, on)}<label class="tv-l">${lbl}</label></div>`;
  const sw = (k, o, kind) => {   // muestra de color: con tramo de línea (kind=line), sola (mark) o a cuadros con opacidad (fill)
    const a = (o.a == null) ? 1 : o.a;
    if (kind === 'fill') return `<button type="button" class="tv-sw" data-sw="${k}" data-kind="fill" title="Color"><i class="alpha" style="--c:${o.col};--a:${a}"></i></button>`;
    if (kind === 'line') return `<button type="button" class="tv-sw wide" data-sw="${k}" data-kind="line" title="Color"><i style="background:${o.col}"></i><u style="--c:${o.col};--w:${Math.max(1, o.w || 1)}px;--ls:${o.ls === 'dashed' ? 'dashed' : o.ls === 'dotted' ? 'dotted' : 'solid'}"></u></button>`;
    return `<button type="button" class="tv-sw" data-sw="${k}" data-kind="mark" title="Color"><i style="background:${o.col}"></i></button>`;
  };
  const rowLine = (k, lbl, o) => `<div class="tv-r">${ck(k, o.on)}<label class="tv-l">${lbl}</label><div class="tv-ctl">${sw(k, o, 'line')}<button type="button" class="tv-ib" data-lw="${k}" title="Line width and style">${IC_TVLINE}</button></div></div>`;
  const rowMark = (k, lbl, o, shape, loc) => `<div class="tv-r">${ck(k, o.on)}<label class="tv-l">${lbl}</label><div class="tv-ctl">${sw(k, o, 'mark')}<span class="tv-ib" style="cursor:default" title="Shape">${shape}</span>${loc ? `<select class="tv-in sm" data-loc="${k}">${loc.map((l) => `<option ${(o.loc || loc[0]) === l ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}</div></div>`;
  const rowFill = (k, lbl, o) => `<div class="tv-r">${ck(k, o.on)}<label class="tv-l">${lbl}</label></div><div class="tv-r sub"><label class="tv-l">Color 0</label><div class="tv-ctl">${sw(k, o, 'fill')}</div></div>`;
  const SRC = [['open', 'open'], ['high', 'high'], ['low', 'low'], ['close', 'close'], ['hl2', '(H + L)/2'], ['hlc3', '(H + L + C)/3'], ['ohlc4', '(O + H + L + C)/4']];
  const EMA_LBL = ['EMA 1 Period: High-Frequency Component', 'EMA 2 Period: Mid-Frequency Component', 'EMA 3 Period: Low-Frequency Component', 'EMA 4 Period: Primary Convergence', 'EMA 5 Period: Global Harmonization', 'EMA 6 Period: Macro Temporal Perspective'];
  const SH_O = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="5"/></svg>', SH_LBL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M8 5h8v9l-4 5-4-5z"/></svg>', SH_SIGHT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 4v16M4 12h16"/><circle cx="12" cy="12" r="4"/></svg>';
  if (_cfgTab === 'in') {
    body.innerHTML =
      sec('Dynamic Trend Module', true) + rowIn('atrLen', 'High-Frequency Volatile ATR Sensitivity Parameter') + rowSel('src', 'Weighted Input Vector', inp.src, SRC) + rowIn('mult', 'Calibrated Standard Deviation Factor') + rowCk('in:reaction', 'Reaction Threshold (red / green)', inp.reaction !== false) + rowIn('mult2', 'Reaction Threshold Factor') + rowCk('in:dots', 'Rejection Points (pulsing dots)', inp.dots !== false) + rowCk('in:adaptive', 'Adaptive Algorithm Activation', inp.adaptive) + rowCk('in:triggers', 'Execution Trigger Visualization (Long/Short)', inp.triggers) + rowCk('in:impulse', 'Impulse Zone Visual Delimitation', inp.impulse) + rowCk('in:sight', 'Strategic Sight Module ⌖', inp.sight) +
      sec('Exponential Moving Average Convergence System') + EMA_LBL.map((l, i) => rowIn('ema' + i, l)).join('') +
      sec('Predictive Trajectory Algorithm') + rowIn('skew', 'Dynamic Skewness Coefficient') +
      sec('Advanced Visualization Interface') + rowCk('in:chromatic', 'Chromatic Trend Segment', inp.chromatic) + rowCk('in:emaBand', 'Inter-EMA Fluidity Band', inp.emaBand) + rowCk('in:console', 'Status Console', inp.console) +
      sec('⚙ Position and Risk Management') + rowCk('in:tpsl', 'Display TP/SL Lines on Chart', inp.tpsl) + rowIn('lev', 'Leverage Level');
  } else if (_cfgTab === 'st') {
    const LOC_B = ['Below bar', 'Above bar', 'Absolute'], LOC_A = ['Above bar', 'Below bar', 'Absolute'], LOC_ABS = ['Absolute', 'Above bar', 'Below bar'];
    body.innerHTML =
      rowLine('bullTrend', 'Bullish Trend', st.bullTrend) + rowLine('rxBull', 'Reaction Threshold (Bullish)', st.rxBull) + rowMark('bullStart', 'Bullish Trend Starts', st.bullStart, SH_O, LOC_B) + rowMark('buy', 'BUY', st.buy, SH_LBL, LOC_B) + rowMark('sightBuy', 'Sight BUY', st.sightBuy, SH_SIGHT, LOC_ABS) +
      rowLine('bearTrend', 'Bearish Trend', st.bearTrend) + rowLine('rxBear', 'Reaction Threshold (Bearish)', st.rxBear) + rowMark('bearStart', 'Bearish Trend Starts', st.bearStart, SH_O, LOC_A) + rowMark('sell', 'SELL', st.sell, SH_LBL, LOC_A) + rowMark('sightSell', 'Sight SELL', st.sightSell, SH_SIGHT, LOC_ABS) +
      st.ema.map((o, i) => rowLine('ema' + i, 'EMA ' + (i + 1), o)).join('') +
      `<div class="tv-r">${ck('barOn', st.barOn !== false)}<label class="tv-l">Bar Color</label></div><div class="tv-r sub"><label class="tv-l">Color 0</label><div class="tv-ctl">${sw('barUp', { col: st.barUp }, 'mark')}</div></div><div class="tv-r sub"><label class="tv-l">Color 1</label><div class="tv-ctl">${sw('barDn', { col: st.barDn }, 'mark')}</div></div>` +
      ['lo1L:Limit Order 1 Long', 'lo2L:Limit Order 2 Long', 'lo3L:Limit Order 3 Long', 'tp1L:TP1 Long', 'tp2L:TP2 Long', 'lo1S:Limit Order 1 Short', 'lo2S:Limit Order 2 Short', 'lo3S:Limit Order 3 Short', 'tp1S:TP1 Short', 'tp2S:TP2 Short'].map((x) => { const [k, l] = x.split(':'); return rowLine(k, l, st[k]); }).join('') +
      rowFill('hlBull', 'Bullish Trend Highlight', st.hlBull) + rowFill('hlBear', 'Bearish Trend Highlight', st.hlBear) + rowFill('bandA', 'EMA Band 1-3', st.bandA) + rowFill('bandB', 'EMA Band 4-6', st.bandB) +
      sec('Output values') + `<div class="tv-r"><label class="tv-l">Precision</label><select class="tv-in" data-sel="prec"><option value="def" ${!st.prec ? 'selected' : ''}>Default</option>${[2, 3, 4, 5, 6, 7, 8].map((d) => `<option value="${d}" ${st.prec === d ? 'selected' : ''}>${d}</option>`).join('')}</select></div>` + rowCk('st:lblScale', 'Labels on price scale', st.lblScale !== false);
  } else {
    const v = S.bot.vis;
    body.innerHTML = `<div class="tv-note">Choose the chart intervals where S Trend 2.0 is shown. The current chart is on ${(TFS.find((t) => t.id === S.tf) || {}).n || S.tf}.</div>` + rowCk('vis:min', 'Minutes (45m)', v.min) + rowCk('vis:hr', 'Hours and days (1H to 1D)', v.hr);
  }
  // ── enlaces: todo cambia EN VIVO en el gráfico; Ok guarda, Cancel devuelve lo de antes ──
  const objDe = (k) => /^ema\d$/.test(k) ? st.ema[+k.slice(3)] : st[k];
  body.querySelectorAll('[data-num]').forEach((i) => { const fin = () => { const k = i.dataset.num, d = NUM[k], nv = parseFloat(i.value); if (!d) return; if (!isFinite(nv)) { i.value = d[0](); return; } let x = Math.max(d[3], Math.min(d[4], nv)); x = Math.round(x / d[2]) * d[2]; x = Math.round(x * 1000) / 1000; d[1](x); i.value = x; aplicarCambioBot(); }; i.onchange = fin; i.onkeydown = (e) => { if (e.key === 'Enter') { fin(); i.blur(); } }; });
  body.querySelectorAll('[data-sel]').forEach((s) => s.onchange = () => { const k = s.dataset.sel; if (k === 'prec') st.prec = s.value === 'def' ? 0 : +s.value; else inp[k] = s.value; aplicarCambioBot(); });
  body.querySelectorAll('[data-loc]').forEach((s) => s.onchange = () => { const o = objDe(s.dataset.loc); if (o) { o.loc = s.value; aplicarCambioBot(); } });
  body.querySelectorAll('[data-ck]').forEach((b) => b.onclick = () => { const k = b.dataset.ck; let on;
    if (k.startsWith('in:')) { const f = k.slice(3); inp[f] = !inp[f]; on = inp[f]; }
    else if (k.startsWith('vis:')) { const f = k.slice(4); S.bot.vis[f] = !S.bot.vis[f]; on = S.bot.vis[f]; }
    else if (k === 'barOn') { st.barOn = st.barOn === false; on = st.barOn; }
    else if (k === 'st:lblScale') { st.lblScale = st.lblScale === false; on = st.lblScale; }
    else { const o = objDe(k); if (!o) return; o.on = !o.on; on = o.on; }
    b.classList.toggle('on', !!on); aplicarCambioBot(); });
  body.querySelectorAll('[data-sw]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); popColor(b, b.dataset.sw, b.dataset.kind, objDe); });
  body.querySelectorAll('[data-lw]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); popLinea(b, b.dataset.lw, objDe); });
}
const NUM = (() => { const g = () => S.bot.in; return {   // k: [get, set, step, min, max]
  atrLen: [() => g().atrLen, (v) => g().atrLen = v, 1, 1, 100], mult: [() => g().mult, (v) => g().mult = v, 0.1, 0.1, 100], mult2: [() => g().mult2, (v) => g().mult2 = v, 0.5, 1, 18], skew: [() => g().skew, (v) => g().skew = v, 1, -200, 200], lev: [() => g().lev, (v) => g().lev = v, 0.5, 1, 125],
  ema0: [() => g().ema[0], (v) => g().ema[0] = v, 1, 1, 5000], ema1: [() => g().ema[1], (v) => g().ema[1] = v, 1, 1, 5000], ema2: [() => g().ema[2], (v) => g().ema[2] = v, 1, 1, 5000], ema3: [() => g().ema[3], (v) => g().ema[3] = v, 1, 1, 5000], ema4: [() => g().ema[4], (v) => g().ema[4] = v, 1, 1, 5000], ema5: [() => g().ema[5], (v) => g().ema[5] = v, 1, 1, 5000] }; })();
function colocarPop(q, ancla) { const r = ancla.getBoundingClientRect(); document.body.appendChild(q); const w = q.offsetWidth, h = q.offsetHeight; let x = r.right - w, y = r.bottom + 6; if (x < 8) x = 8; if (y + h > window.innerHeight - 8) y = r.top - h - 6; q.style.left = x + 'px'; q.style.top = y + 'px'; setTimeout(() => document.addEventListener('mousedown', _popOut, true), 0); }
function popColor(ancla, k, kind, objDe) {
  cerrarPopTv(); const st = S.bot.st, esBar = (k === 'barUp' || k === 'barDn'), o = esBar ? { col: st[k] } : objDe(k); if (!o) return;
  const q = document.createElement('div'); q.className = 'tv-pop'; q.id = 'stb-tvpop';
  q.innerHTML = `<div class="grid">${TV_PAL.map((c) => `<b data-c="${c}" style="background:${c}" title="${c}"></b>`).join('')}</div><div class="row"><input type="color" id="stb-tvc" value="${o.col}"><span style="flex:1;font-size:12px;color:#787b86">Custom</span></div>` + (kind === 'fill' ? `<div class="row"><span style="font-size:12px;color:#787b86;width:52px">Opacity</span><input type="range" id="stb-tva" min="0" max="100" value="${Math.round(((o.a == null ? 1 : o.a) * 100))}"><b id="stb-tvav" style="width:34px;text-align:right;font-weight:600">${Math.round(((o.a == null ? 1 : o.a) * 100))}%</b></div>` : '');
  const aplicar = () => { if (esBar) st[k] = o.col; const i = ancla.querySelector('i'); if (i) { if (kind === 'fill') { i.style.setProperty('--c', o.col); i.style.setProperty('--a', o.a == null ? 1 : o.a); } else i.style.background = o.col; } const u = ancla.querySelector('u'); if (u) u.style.setProperty('--c', o.col); aplicarCambioBot(); };
  colocarPop(q, ancla);
  q.querySelectorAll('[data-c]').forEach((b) => b.onclick = () => { o.col = b.dataset.c; q.querySelector('#stb-tvc').value = o.col; aplicar(); });
  q.querySelector('#stb-tvc').oninput = (e) => { o.col = e.target.value; aplicar(); };
  const ra = q.querySelector('#stb-tva'); if (ra) ra.oninput = () => { o.a = +ra.value / 100; q.querySelector('#stb-tvav').textContent = ra.value + '%'; aplicar(); };
}
function popLinea(ancla, k, objDe) {
  cerrarPopTv(); const o = objDe(k); if (!o) return;
  const q = document.createElement('div'); q.className = 'tv-pop'; q.id = 'stb-tvpop';
  const w = Math.max(1, o.w || 1), ls = o.ls || 'solid';
  q.innerHTML = [1, 2, 3, 4].map((n) => `<div class="opt ${w === n ? 'on' : ''}" data-w="${n}"><u style="--w:${n}px"></u><span>${n}px</span></div>`).join('') + '<div style="height:1px;background:#2a2e39;margin:6px 0"></div>' + ['solid', 'dashed', 'dotted'].map((t) => `<div class="opt ${ls === t ? 'on' : ''}" data-ls="${t}"><u style="--ls:${t}"></u><span>${t[0].toUpperCase() + t.slice(1)}</span></div>`).join('');
  colocarPop(q, ancla);
  const refresh = () => { const sw = ancla.parentElement.querySelector('.tv-sw u'); if (sw) { sw.style.setProperty('--w', Math.max(1, o.w || 1) + 'px'); sw.style.setProperty('--ls', o.ls || 'solid'); } q.querySelectorAll('[data-w]').forEach((x) => x.classList.toggle('on', +x.dataset.w === (o.w || 1))); q.querySelectorAll('[data-ls]').forEach((x) => x.classList.toggle('on', x.dataset.ls === (o.ls || 'solid'))); aplicarCambioBot(); };
  q.querySelectorAll('[data-w]').forEach((x) => x.onclick = () => { o.w = +x.dataset.w; refresh(); });
  q.querySelectorAll('[data-ls]').forEach((x) => x.onclick = () => { o.ls = x.dataset.ls; refresh(); });
}

/* ═══════════════ panel (dashboard) inferior DERECHO: solo si Status Console está activo ═══════════════ */
let _panelKey = '';
function renderPanel(force) {
  const el = $('stb-panel'); if (!el) return;
  const st = S._ST, es = S.lang === 'es', fmt = EST.fmt;
  if (!S.bot.in.console || S.bot.oculto) { el.hidden = true; _panelKey = ''; return; } el.hidden = false;
  try { const w = ($('stb-cvwrap') || {}).clientWidth || 0, x1 = S.chart ? S.chart.timeScale().width() : w; el.style.right = Math.max(12, (w - x1) + 10) + 'px'; } catch (_) {}   // a la izquierda del eje de precios
  const tfTxt = (TFS.find((t) => t.id === S.tf) || {}).n || S.tf, trTxt = st ? ((st.trend === 1 ? (es ? 'ALCISTA' : 'BULLISH') : (es ? 'BAJISTA' : 'BEARISH')) + ' | ' + tfTxt) : '--';
  let rows;
  const n = S.velas.length, REF = st && n ? EST.referencia(S, st) : null;
  if (REF && REF.entry != null) {
    const bear = REF.bear;
    const estTxt = REF.est === 3 ? (es ? 'En zona premium' : 'In premium zone') : REF.est === 5 ? (es ? 'Rechazo: entrar' : 'Rejection: enter') : REF.est === 2 ? (es ? 'Tocando la línea' : 'Touching the line') : REF.est === 1 ? (es ? 'Retroceso cerca' : 'Pullback near') : REF.est === 4 ? (es ? 'Señal nueva' : 'Fresh signal') : (es ? 'Esperando retroceso' : 'Waiting pullback');
    rows = [['📍 ' + (es ? 'Estado' : 'Status'), estTxt, 'tr ' + (bear ? 'bear' : 'bull')],
      ['🎯 ' + (es ? 'Entrada ' : 'Entry ') + (bear ? 'short' : 'long') + (REF.mercado ? (es ? ' · mercado' : ' · market') : (es ? ' · límite' : ' · limit')), fmt(REF.entry), bear ? 'rx bear' : 'rx bull'],
      ['🛑 Stop (' + (es ? 'sobre amarilla' : 'past yellow') + ')', fmt(REF.stop), 'sl'], ['✅ ' + (es ? 'Objetivo' : 'Target') + ' 1:' + (REF.rr || 2), fmt(REF.tgt), 'tp'],
      ['↔ ' + (es ? 'Franja' : 'Band') + ' ' + (bear ? (es ? 'roja' : 'red') : (es ? 'verde' : 'green')) + '-' + (es ? 'amarilla' : 'yellow'), (REF.riesgoPct || 0).toFixed(2) + '%', ''],
      ['🔁 ' + (es ? 'Retrocesos' : 'Pullbacks'), String((st.toques || []).length), ''], ['⚜️ ' + (es ? 'Tendencia' : 'Trend'), trTxt, 'tr ' + (bear ? 'bear' : 'bull')]];
  } else rows = [['⚠️ ' + (es ? 'SIN' : 'NO'), es ? 'DATOS' : 'DATA', 'none'], ['⚜️ ' + (es ? 'Tendencia' : 'Trend'), trTxt, 'tr ' + (st && st.trend === 1 ? 'bull' : 'bear')]];
  const key = JSON.stringify(rows); if (!force && key === _panelKey) return; _panelKey = key;
  el.innerHTML = '<table>' + rows.map((r) => `<tr class="${r[2]}"><td>${r[0]}</td><td class="${r[2].indexOf('tr') === 0 ? (r[2].indexOf('bull') >= 0 ? 'bull' : 'bear') : ''}">${r[1]}</td></tr>`).join('') + '</table>';
}

/* ═══════════════ "Show me the entry": flecha animada (reciclada de Sweep/Catalyst) a la Orden Límite 1 ═══════════════ */
function _barMs() { const v = S.velas; return ((v && v.length > 1 ? (v[1].time - v[0].time) : 300) || 300) * 1000; }
function quitarAuto() { try { const arr = NIV.dibujos || [], keep = arr.filter((d) => !d._auto); if (keep.length !== arr.length) { NIV.dibujos = keep; NIV.sel = -1; guardarDib(); } } catch (_) {} }
function marcarPos(modo) { S._modoPos = modo || null; const a = $('stb-showme'), b = $('stb-split'); if (a) a.classList.toggle('on', modo === 'una'); if (b) b.classList.toggle('on', modo === 'split'); }
function apagarPos() {   // segundo toque: se retiran las operaciones del analista y sus flechas; el analista vuelve a su lectura normal
  quitarAuto(); S.showMe = null; S._smAnim = null; marcarPos(null);
  S._anData = null; S._anV = null; try { if (S._ST) { S._fetchAt = Date.now(); } } catch (_) {}
}
function posicionesActivas() { return (NIV.dibujos || []).filter((d) => d && (d.tipo === 'poslarga' || d.tipo === 'poscorta')); }
function mostrarEntrada() {
  const st = S._ST, v = S.velas, n = v.length, f = EST.fmt, REF = st && n ? EST.referencia(S, st) : null;
  if (!REF || REF.entry == null) { S._anData = { es: { v: 'Analizando', lead: 'Aún no tengo el umbral de reacción calculado. Espera a que cargue la gráfica.', steps: [], risk: '' }, en: { v: 'Analyzing', lead: 'The reaction threshold is not computed yet. Wait for the chart to load.', steps: [], risk: '' } }; S._anV = null; renderAnalista({ typ: true }); return; }
  const gb = geoBar(), vr = (gb && gb.pMax > gb.pMin) ? (gb.pMax - gb.pMin) : Math.abs(REF.entry) * 0.02;
  const bear = REF.bear, tipo = bear ? 'poscorta' : 'poslarga', px = REF.px, dentro = REF.mercado, entry = REF.entry, rx = REF.rx, yl = REF.yl;
  const rr = REF.rr || 2, d = Math.max(REF.riesgo, vr * 0.04), stop = bear ? entry + d : entry - d, target = bear ? entry - rr * d : entry + rr * d;   // piso visual mínimo para que la caja no salga como una lámina
  const barMs = _barMs(), t0 = v[n - 1].time * 1000, W = 22;
  try { S.chart.timeScale().scrollToPosition(W + 4, true); } catch (_) {}   // deja sitio a la derecha: la operación se monta DELANTE del precio
  quitarAuto(); NIV.dibujos = NIV.dibujos || [];
  // misma estructura que las posiciones de Sweep/Reaction: tarjeta grande COLAPSADA (oculto:true) para no tapar la gráfica
  NIV.dibujos.push({ tipo, pts: [{ t: t0, p: entry }, { t: t0 + barMs * W, p: target }], pTarget: target, pStop: stop, grosor: 2, intensidad: 1, oculto: true, _auto: true });
  try { guardarDib(); } catch (_) {}
  S.showMe = { time: v[n - 1].time, price: entry, long: !bear, delante: 1 }; S._smAnim = null; marcarPos('una');
  const pc = (Math.abs(entry - px) / px * 100).toFixed(2) + '%';
  const es = { v: bear ? 'BAJISTA' : 'ALCISTA', lead: (bear ? 'Entrada short montada. ' : 'Entrada long montada. ') + (dentro ? 'El precio está dentro del rango: la entrada va a MERCADO, aquí en ' + f(entry) + '. ' : 'Aquí tienes que ubicar tu entrada: ' + f(entry) + ', en el umbral ' + (bear ? 'rojo' : 'verde') + ' de reacción (a ' + pc + ' del precio). ') + 'Tu stop loss va en ' + f(stop) + ', justo ' + (bear ? 'por encima' : 'por debajo') + ' del umbral amarillo (si el precio llega ahí, la operación ya no tiene sentido), y tu take profit a una relación riesgo-beneficio de 1 a ' + rr + ' (el rango mide ' + REF.distPct.toFixed(1) + '%), en ' + f(target) + '. Toma parciales por el camino. El umbral amarillo (' + f(yl) + ') es la invalidación de todo el sesgo.', steps: [dentro ? 'Entrada a mercado: el precio ya está en la zona; no esperes a la línea ' + (bear ? 'roja' : 'verde') + '.' : 'Es una orden límite: espera a que el precio llegue al umbral de reacción; no persigas la entrada.', 'Si el umbral se mueve antes de que llegue el precio, vuelve a tocar "Señálame la entrada" y la actualizo.', 'Toca la insignia ' + (bear ? 'S' : 'L') + ' de la posición para desplegar la tarjeta con el detalle; el botón de exportar comparte la señal completa.'], risk: 'Solo apoyo, no es asesoría financiera. No garantizo ningún resultado.' };
  const en = { v: bear ? 'BEARISH' : 'BULLISH', lead: (bear ? 'Short entry placed. ' : 'Long entry placed. ') + (dentro ? 'Price is inside the range: the entry goes at MARKET, here at ' + f(entry) + '. ' : 'This is where your entry goes: ' + f(entry) + ', on the ' + (bear ? 'red' : 'green') + ' reaction threshold (' + pc + ' from price). ') + 'Your stop loss goes at ' + f(stop) + ', just ' + (bear ? 'above' : 'below') + ' the yellow threshold (if price gets there, the trade makes no sense anymore), and your take profit at a 1:' + rr + ' risk-reward (the range is ' + REF.distPct.toFixed(1) + '% wide), ' + f(target) + '. Take partials on the way. The yellow threshold (' + f(yl) + ') is the invalidation of the whole bias.', steps: [dentro ? 'Market entry: price is already in the zone; do not wait for the ' + (bear ? 'red' : 'green') + ' line.' : 'It is a limit order: wait for price to reach the reaction threshold; do not chase the entry.', 'If the threshold moves before price gets there, tap "Show me the entry" again and I refresh it.', 'Tap the ' + (bear ? 'S' : 'L') + ' badge on the position to expand its card; the export button shares the full signal.'], risk: 'Support only, not financial advice. I guarantee no result.' };
  S._anData = { es, en }; S._anV = null; renderAnalista({ typ: true });
}
/* Entradas ESCALONADAS: varias posiciones reales una al lado de la otra, cada ~2.5% dentro del rango hasta más allá del
   amarillo; el stop de cada una es la entrada de la siguiente. Una flecha por entrada. */
function mostrarEscalonadas() {
  const st = S._ST, v = S.velas, n = v.length, f = EST.fmt, E = st && n ? EST.escalonadas(S, st) : null, es = S.lang === 'es';
  if (!E || !E.R || E.R.entry == null) { S._anData = { es: { v: 'Analizando', lead: 'Aún no tengo el rango calculado. Espera a que cargue la gráfica.', steps: [], risk: '' }, en: { v: 'Analyzing', lead: 'The range is not computed yet. Wait for the chart to load.', steps: [], risk: '' } }; S._anV = null; renderAnalista({ typ: true }); return; }
  const R = E.R, bear = R.bear;
  if (!E.lista.length) {
    const d = R.riesgoPct.toFixed(2) + '%';
    S._anData = { es: { v: bear ? 'BAJISTA' : 'ALCISTA', lead: 'Rango corto, una sola entrada. De la entrada al umbral amarillo hay ' + d + ': menos de 3.5%, no tiene sentido partirlo. Usa "Señálame la entrada": una sola operación con stop sobre el amarillo y objetivo 1:' + R.rr + '.', steps: [], risk: 'Solo apoyo, no es asesoría financiera.' }, en: { v: bear ? 'BEARISH' : 'BULLISH', lead: 'Short range, single entry. From the entry to the yellow threshold there is ' + d + ': under 3.5%, splitting it makes no sense. Use "Show me the entry": one trade with the stop beyond the yellow threshold and a 1:' + R.rr + ' target.', steps: [], risk: 'Support only, not financial advice.' } };
    S._anV = null; renderAnalista({ typ: true }); return;
  }
  const tipo = bear ? 'poscorta' : 'poslarga', barMs = _barMs(), W = 12, t0 = v[n - 1].time * 1000;
  quitarAuto(); NIV.dibujos = NIV.dibujos || [];
  E.lista.forEach((q, i) => { const tA = t0 + barMs * (W + 2) * i; NIV.dibujos.push({ tipo, pts: [{ t: tA, p: q.entry }, { t: tA + barMs * W, p: q.tgt }], pTarget: q.tgt, pStop: q.stop, grosor: 2, intensidad: 1, oculto: true, _auto: true }); });
  try { guardarDib(); } catch (_) {}
  try { S.chart.timeScale().scrollToPosition((W + 2) * E.lista.length + 4, true); } catch (_) {}
  S.showMe = E.lista.map((q, i) => ({ time: v[n - 1].time, price: q.entry, long: !bear, delante: 1 + (W + 2) * i })); S._smAnim = null; marcarPos('split');
  const nE = E.lista.length, pasoTxt = E.pasoPct.toFixed(2) + '%', totalTxt = (E.pasoPct * nE).toFixed(2) + '%';
  const pasos = E.lista.map((q, i) => (es ? 'Entrada ' : 'Entry ') + (i + 1) + ': ' + f(q.entry) + (q.mercado ? (es ? ' (a mercado)' : ' (market)') : '') + ' · stop ' + f(q.stop) + ' · ' + (es ? 'objetivo ' : 'target ') + f(q.tgt) + ' (1:' + q.rr + ')');
  const esD = { v: bear ? 'BAJISTA' : 'ALCISTA',
    lead: 'Listo: ' + nE + ' entradas en la gráfica. La franja desde ' + f(R.entry) + ' hasta justo ' + (bear ? 'por encima' : 'por debajo') + ' de la línea amarilla (' + f(R.stop) + ') mide ' + totalTxt + ', así que la partí en ' + nE + ' tramos iguales de ' + pasoTxt + '. La primera entra ' + (R.mercado ? 'ya, a mercado' : 'cuando el precio llegue a la línea ' + (bear ? 'roja' : 'verde')) + '; cada entrada siguiente solo se activa si el precio sigue en contra, y el stop de cada una es la entrada de la siguiente. La última para justo ' + (bear ? 'sobre' : 'bajo') + ' la amarilla. Cada una busca 1:' + E.rr + '. Hay una flecha por entrada. Si prefieres una sola operación, toca "Señálame la entrada"; y si esta franja te parece ancha, busca una moneda o temporalidad donde la línea ' + (bear ? 'roja' : 'verde') + ' y la amarilla estén más juntas.',
    steps: pasos.concat(['Tamaño: divide el capital de esta operación en ' + nE + ' partes iguales. Si las ' + nE + ' entradas se activan y todas saltan por stop, la pérdida conjunta es aproximadamente ' + pasoTxt + ' de ese capital: dimensiona el capital para que esa cifra sea exactamente lo que te puedes permitir perder.', 'En spot no hay liquidación: no necesitas stop, aquí la paciencia hace el trabajo y los niveles de recompra son estas mismas entradas. En futuros en otra plataforma, usa siempre el stop de cada entrada y respeta la relación 1:' + E.rr + ' que ves aquí.', 'Toma beneficios parciales en cada objetivo. Si el precio cierra ' + (bear ? 'por encima' : 'por debajo') + ' de la amarilla y la siguiente vela lo confirma, el ciclo cambió: cierra lo que quede.', 'Para ver las ' + nE + ' operaciones de un vistazo y guardarlas, toca "Exportar imagen" arriba a la derecha.']),
    risk: 'Solo apoyo, no es asesoría financiera. No garantizo ningún resultado.' };
  const enD = { v: bear ? 'BEARISH' : 'BULLISH',
    lead: 'Done: ' + nE + ' entries on the chart. The band from ' + f(R.entry) + ' to just ' + (bear ? 'above' : 'below') + ' the yellow line (' + f(R.stop) + ') is ' + totalTxt + ' wide, so I split it into ' + nE + ' equal steps of ' + pasoTxt + '. The first one enters ' + (R.mercado ? 'now, at market' : 'when price reaches the ' + (bear ? 'red' : 'green') + ' line') + '; each next entry fires only if price keeps going against you, and the stop of each one is the next entry. The last one stops just ' + (bear ? 'above' : 'below') + ' the yellow line. Each aims at 1:' + E.rr + '. One arrow per entry. If you prefer a single trade, tap "Show me the entry"; and if this band feels wide, look for a coin or timeframe where the ' + (bear ? 'red' : 'green') + ' line and the yellow one sit closer.',
    steps: pasos.concat(['Sizing: split the capital for this trade into ' + nE + ' equal parts. If all ' + nE + ' entries fire and all get stopped, the combined loss is about ' + pasoTxt + ' of that capital: size the capital so that figure is exactly what you can afford to lose.', 'In spot there is no liquidation: you do not need a stop, patience does the work and these same entries are your buy-back levels. In futures on another platform, always use the stop of each entry and respect the 1:' + E.rr + ' ratio shown here.', 'Take partial profits at each target. If price closes ' + (bear ? 'above' : 'below') + ' the yellow line and the next candle confirms it, the cycle flipped: close what is left.', 'To see the ' + nE + ' trades at a glance and keep them, tap "Export image" at the top right.']),
    risk: 'Support only, not financial advice. I guarantee no result.' };
  S._anData = { es: esD, en: enD }; S._anV = null; renderAnalista({ typ: true });
}
function dibujarFlechaEntrada(g, W, H) {
  if (!S.showMe) return;
  const lista = Array.isArray(S.showMe) ? S.showMe : [S.showMe]; const fin = lista.map((sm, k) => flechaUna(g, W, H, sm, k, lista.length)); if (fin.every(Boolean)) { S.showMe = null; S._smAnim = null; }
}
function flechaUna(g, W, H, sm, k, total) {   // devuelve true cuando la animación terminó
  let cx, cy; try { const ts = S.chart.timeScale(), lg = ts.coordinateToLogical(ts.timeToCoordinate(sm.time)); cx = lg == null ? null : ts.logicalToCoordinate(lg + (sm.delante || 0)); cy = S.serie.priceToCoordinate(sm.price); } catch (_) { return; }
  if (cx == null || cy == null) return false;
  const now = performance.now(), DUR = { in: 520, hold: 2600, out: 420, gap: 1100 }, ease = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  let A = S._smAnim; if (!A) A = S._smAnim = { fase: 'in', t0: now, veces: 0 };
  let el = now - A.t0, guard = 0;
  while (A.fase !== 'done' && el >= DUR[A.fase] && guard++ < 12) { el -= DUR[A.fase]; if (A.fase === 'in') A.fase = 'hold'; else if (A.fase === 'hold') A.fase = 'out'; else if (A.fase === 'out') { A.veces++; A.fase = A.veces >= 10 ? 'done' : 'gap'; } else A.fase = 'in'; A.t0 = now - el; }
  if (A.fase === 'done') return true;
  if (A.fase === 'gap') return false;
  const fromRight = cx < W * 0.6, sep = total > 1 ? (k - (total - 1) / 2) * 22 : 0;   // varias flechas: abanico
  const s0 = { x: Math.max(16, Math.min(W - 16, cx + (fromRight ? 155 : -155) + sep * 2)), y: Math.max(14, cy - 118 + sep) };
  const ang = Math.atan2(s0.y - cy, s0.x - cx), e = { x: cx + Math.cos(ang) * 26, y: cy + Math.sin(ang) * 26 };
  const ctl = { x: (s0.x + e.x) / 2 + (fromRight ? 38 : -38), y: Math.min(s0.y, e.y) - 34 };
  const B = (t) => ({ x: (1 - t) * (1 - t) * s0.x + 2 * (1 - t) * t * ctl.x + t * t * e.x, y: (1 - t) * (1 - t) * s0.y + 2 * (1 - t) * t * ctl.y + t * t * e.y });
  let p = 1, alpha = 1; if (A.fase === 'in') { p = ease(el / DUR.in); alpha = Math.min(1, el / 150); } else if (A.fase === 'out') { alpha = 1 - ease(el / DUR.out); }
  const rgb = sm.long ? '46,232,106' : '255,91,110';
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = `rgba(${rgb},${(0.92 * alpha).toFixed(3)})`; g.lineWidth = 2.4; g.shadowColor = `rgba(${rgb},${(0.6 * alpha).toFixed(3)})`; g.shadowBlur = 9;
  g.beginPath(); const q0 = B(0); g.moveTo(q0.x, q0.y); for (let i = 1; i <= 26; i++) { const q = B((i / 26) * p); g.lineTo(q.x, q.y); } g.stroke(); g.shadowBlur = 0;
  const head = B(p);
  if (p > 0.82) { const dd = Math.atan2(cy - head.y, cx - head.x); g.save(); g.translate(head.x, head.y); g.rotate(dd); g.fillStyle = `rgba(${rgb},${alpha.toFixed(3)})`; g.beginPath(); g.moveTo(7, 0); g.lineTo(-6, -5); g.lineTo(-6, 5); g.closePath(); g.fill(); g.restore();
    if (A.fase === 'hold') { const ph = (el % 660) / 660, r = 5 + ph * 17; g.strokeStyle = `rgba(${rgb},${((1 - ph) * alpha).toFixed(3)})`; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); } }
  g.restore(); return false;
}

/* ═══════════════ Cómo funciona ═══════════════ */
function cerrarComoFunciona() { const m = $('stb-modal'); if (m) m.remove(); }
function abrirComoFunciona() {
  cerrarComoFunciona();
  const es = (S.lang === 'es'), lev = S.bot.in.lev || 10;
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">S Trend 2.0</b> es un sistema de seguimiento de tendencia: una línea amarilla, el <b>umbral de la tendencia</b> (SuperTrend con ATR 2 y multiplicador 19), acompaña al precio. Pincharlo con una mecha no vale nada. Cuando una vela <b>cierra al otro lado</b> el ciclo cambia y aparece <b>BUY</b> o <b>SELL</b> en la gráfica; la <b>alerta</b> salta cuando la <b>siguiente</b> vela nace y cierra también al otro lado.</p>
    <h4>Cuándo usarlo</h4><p>Temporalidades de <b>45m en adelante</b>; <b>45m y 1H</b> son las ideales (es donde el sistema reacciona mejor). Las menores no están disponibles porque ahí el sistema no es consistente.</p>
    <h4>Plan base de la alerta (${lev}x aislado)</h4>
    <ol><li><b>Entrada 1</b> a mercado en la señal, objetivo <b>TP2</b> (5%, +50%). Stop a 2.5% en contra (nivel de la Entrada 2).</li><li><b>Entrada 2</b> a 2.5% en contra, objetivo <b>TP1</b> (2.5%, +25%). Stop en el nivel de la Entrada 3.</li><li><b>Entrada 3</b> a 5% en contra, objetivo la <b>Entrada 1</b>. Stop a 2.5% más allá.</li><li>A mitad de camino de cada objetivo: parcial y stop a precio de entrada. Una alerta contraria lo cancela todo y abre el otro lado.</li></ol>
    <h4>Zona premium (entre alertas)</h4><p>Entre una alerta y la contraria pueden pasar semanas. Mientras tanto, todo el rango entre el umbral <b>rojo</b> (o <b>verde</b>) y el <b>amarillo</b> es zona premium para entrar <b>a favor del sesgo</b> de la última alerta: cada vez que el precio entra en ese rango es zona de short (sesgo bajista) o de long (sesgo alcista). La entrada se confirma con el rechazo: la vela toca el umbral rojo/verde y cierra de vuelta (o a mercado si el precio ya está dentro del rango). El <b>stop va siempre justo más allá del umbral amarillo</b>: si el precio llega ahí, la operación ya no tiene sentido. <b>Objetivo según el tamaño del stop</b>: menos de 4% → 1:2; de 4% a 8% → 1:1.5; más de 8% (temporalidades grandes) → 1:1. Siempre parciales; en spot no hay liquidación, el stop es opcional y manda la paciencia; en futuros, usa el stop y la relación proyectada.</p>
    <h4>Dos formas de tomarla</h4><p><b>Señálame la entrada</b> monta UNA operación con esos niveles. <b>Entradas escalonadas</b> parte la franja entre la entrada y el amarillo en 2 o 3 tramos iguales (nunca más de 3): el stop de cada entrada es la entrada de la siguiente y la última para justo sobre el amarillo; con stops pequeños, objetivo 1:2. Divide el capital en partes iguales: si todas saltan, la pérdida conjunta es aproximadamente un tramo de ese capital. Un segundo toque en el botón retira las operaciones. <b>Exportar imagen</b> las guarda todas de un vistazo.</p>
    <h4>Umbral de reacción</h4><p>La línea <b>roja</b> (ciclo bajista, encima del precio) o <b>verde</b> (ciclo alcista, debajo) es la misma estructura del umbral con un factor menor. No da alertas: marca la zona donde puedes entrar a favor del ciclo sin esperar la próxima señal. Cada toque deja un punto que titila; el analista te avisa cuando el precio se acerca y, con <b>Señálame la entrada</b>, monta la operación con esas reglas. Además, si una vela perfora el amarillo con la mecha y cierra de vuelta del lado del ciclo, en la vela siguiente sale una <b>BUY/SELL de continuación</b> (rechazo del umbral) con su alerta.</p>
    <h4>Ajustes</h4><p>Pasa el cursor por cualquier parte del indicador (la línea amarilla, una EMA, una línea de gestión o una etiqueta), haz clic y arriba sale su barra; el <b>engranaje</b> abre <b>Inputs</b> y <b>Style</b> con todos los parámetros. La <b>campana</b> te avisa con sonido y notificación del navegador en cada señal confirmada. <b>Clic derecho</b> sobre la gráfica: operar en Spot, poner una alerta o fijar una posición, igual que en las demás secciones.</p>
    <div class="stb-modal-dis">Esto no es asesoría financiera y no garantiza ningún beneficio. Operar con apalancamiento puede hacerte perder todo tu capital. Cada decisión es tuya.</div>`
  : `
    <p><b style="color:#eef4fb">S Trend 2.0</b> is a trend-following system: a yellow line, the <b>trend threshold</b> (SuperTrend with ATR 2 and multiplier 19), tracks price. A wick through it means nothing. When a candle <b>closes on the other side</b> the cycle flips and <b>BUY</b> or <b>SELL</b> appears on the chart; the <b>alert</b> fires when the <b>next</b> candle opens and closes on the other side too.</p>
    <h4>When to use it</h4><p>Timeframes from <b>45m up</b>; <b>45m and 1H</b> are the ideal ones (where the system reacts best). Lower timeframes are not offered because the system is not consistent there.</p>
    <h4>Base plan of the alert (${lev}x isolated)</h4>
    <ol><li><b>Entry 1</b> at market on the signal, target <b>TP2</b> (5%, +50%). Stop 2.5% against (the Entry 2 level).</li><li><b>Entry 2</b> 2.5% against, target <b>TP1</b> (2.5%, +25%). Stop at the Entry 3 level.</li><li><b>Entry 3</b> 5% against, target <b>Entry 1</b>. Stop 2.5% beyond.</li><li>Halfway to each target: partial and stop to breakeven. An opposite alert cancels everything and opens the other side.</li></ol>
    <h4>Premium zone (between alerts)</h4><p>Weeks can pass between an alert and the opposite one. Meanwhile the whole range between the <b>red</b> (or <b>green</b>) threshold and the <b>yellow</b> one is the premium zone to enter <b>in favour of the bias</b> of the last alert: every time price enters that range it is a short zone (bearish bias) or a long zone (bullish bias). The entry is confirmed by the rejection: the candle touches the red/green threshold and closes back (or at market if price is already inside the range). The <b>stop always goes just beyond the yellow threshold</b>: if price gets there, the trade makes no sense anymore. <b>Target by stop size</b>: under 4% → 1:2; 4% to 8% → 1:1.5; over 8% (big timeframes) → 1:1. Always take partials; in spot there is no liquidation, the stop is optional and patience rules; in futures, use the stop and the projected ratio.</p>
    <h4>Two ways to take it</h4><p><b>Show me the entry</b> places ONE trade with those levels. <b>Split entries</b> breaks the band between the entry and the yellow line into 2 or 3 equal steps (never more than 3): each entry's stop is the next entry and the last one stops just beyond the yellow line; with small stops, 1:2 target. Split the capital equally: if all get stopped, the combined loss is about one step of that capital. A second tap on the button removes the trades. <b>Export image</b> keeps them all at a glance.</p>
    <h4>Reaction threshold</h4><p>The <b>red</b> line (bearish cycle, above price) or <b>green</b> line (bullish cycle, below) is the same threshold structure with a smaller factor. It fires no alerts: it marks the zone where you can enter in favour of the cycle without waiting for the next signal. Every touch leaves a pulsing dot; the analyst warns you when price approaches and, with <b>Show me the entry</b>, places the trade with those rules. Also, when a candle pierces the yellow threshold with its wick and closes back on the cycle's side, the next candle gets a continuation <b>BUY/SELL</b> (threshold rejection) with its alert.</p>
    <h4>Settings</h4><p>Hover any part of the indicator (the yellow line, an EMA, a management line or a label), click and its bar appears on top; the <b>gear</b> opens <b>Inputs</b> and <b>Style</b> with every parameter. The <b>bell</b> notifies you with sound and a browser notification on each confirmed signal. <b>Right click</b> on the chart: trade in Spot, set an alert or set a position, like in every other section.</p>
    <div class="stb-modal-dis">This is not financial advice and guarantees no profit. Trading with leverage can cost you all of your capital. Every decision is yours.</div>`;
  const ov = document.createElement('div'); ov.className = 'stb-modal'; ov.id = 'stb-modal';
  ov.innerHTML = `<div class="stb-modal-box"><div class="stb-modal-h"><b>S Trend 2.0 · ${es ? 'cómo funciona' : 'how it works'}</b><button class="stb-modal-x" id="stb-modal-x">✕</button></div><div class="stb-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov);
  try { botonIdiomaDisc(ov.querySelector('.stb-modal-box'), es, () => { cerrarComoFunciona(); abrirComoFunciona(); }, { alx: true }); } catch (_) {}
  ov.addEventListener('click', (e) => { if (e.target === ov) cerrarComoFunciona(); });
  const x = $('stb-modal-x'); if (x) x.onclick = cerrarComoFunciona;
}

/* ═══════════════ cruceta + precisión ═══════════════ */
function dibujarCruz() {
  const cross = $('stb-cross'), wrap = $('stb-cvwrap'); if (!cross || !wrap || !S.chart || !S.serie) return;
  let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
  let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const W = wrap.clientWidth, H = wrap.clientHeight, ts = S.chart.timeScale();
  pintarCruceta(cross, wrap, { x1, y1: H - tsH, mDer: Math.max(44, W - x1), yTime: H - tsH,
    priceAt: (cy) => { try { const p = S.serie.coordinateToPrice(cy); return p == null ? null : p; } catch (_) { return null; } },
    timeAt: (cx) => { try { const lg = ts.coordinateToLogical(cx); if (lg == null) return null; const v = S.velas || []; const i = Math.max(0, Math.min(v.length - 1, Math.round(lg))); return v[i] ? v[i].time : null; } catch (_) { return null; } },
    fmt: fmtPrecio, fmtFecha: (t) => { const dd = new Date(t * 1000); return dd.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); } }, S._cursor);
}
const precisionDe = (p) => { const d = decPrecio(p); return { p: d, m: d === 0 ? 1 : Math.pow(10, -d) }; };   // regla única (assets/js/precio.js)
const fmtPrecio = fmtPrecioU;
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; const d = precisionDe(v[v.length - 1].close); S._tick = d.m; const pr = S.bot.st && S.bot.st.prec; if (pr) { d.p = pr; d.m = Math.pow(10, -pr); } try { S.serie.applyOptions({ priceFormat: { type: 'price', precision: d.p, minMove: d.m } }); } catch (_) {} }

/* ═══════════════ Spot desde la gráfica (orden.js, el MISMO menú de clic derecho de Confluence / Pools / Reaction) ═══════════════ */
let _od = null, _zonasOd = [];
function conectarOrdenes() {
  const cv = $('stb-cvwrap'); if (!cv || cv.dataset.ordLoading || cv.dataset.ordChart) return;
  cv.dataset.ordLoading = '1';
  import(new URL('../../assets/js/orden.js?v=162', import.meta.url).href).then((od) => {
    _od = od;
    od.conectar({
      canvas: cv, capturaDoc: true,
      precioEn: (yy) => { try { const p = S.serie && S.serie.coordinateToPrice(yy); return (p != null && isFinite(p) && p > 0) ? p : 0; } catch (_) { return 0; } },
      precioActual: () => { const v = S.velas; return (v && v.length) ? v[v.length - 1].close : 0; },
      par: () => (S.activo && S.activo.id) || '',
      simbolo: () => (S.activo && S.activo.s) || '',
      repintar: () => {}
    });
    od.clicCancelar(cv, () => _zonasOd, () => {});
    cv.dataset.ordChart = '1'; delete cv.dataset.ordLoading;
  }).catch(() => { delete cv.dataset.ordLoading; });
}
function pintarOrdenes(g, W, H) {
  if (!_od || !S.serie || !S.velas.length) { _zonasOd = []; return; }
  try {
    let x1 = W; try { x1 = S.chart.timeScale().width() || W; } catch (_) {}
    let y1 = H; try { const pn = S.chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) {}
    const pMax = S.serie.coordinateToPrice(0), pMin = S.serie.coordinateToPrice(y1);
    if (!(isFinite(pMax) && isFinite(pMin) && pMax > pMin)) { _zonasOd = []; return; }
    const Y = (p) => { try { const y = S.serie.priceToCoordinate(p); if (y != null && isFinite(y)) return y; } catch (_) {} return y1 * (pMax - p) / (pMax - pMin); };
    _zonasOd = _od.pintar(g, { x1, y1, Y, pMin, pMax, simbolo: (S.activo && S.activo.s) || '' }) || [];
  } catch (_) { _zonasOd = []; }
}
/* ═══════════════ indicadores del usuario (capa compartida) -> valores para el analista ═══════════════ */
function leerInds() {
  try {
    const act = (S._capa && S._capa.activos) ? S._capa.activos() : []; if (!act.length || !S.velas.length) return [];
    const velas = S.velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), n = velas.length;
    const ult = (arr, back) => { if (!Array.isArray(arr)) return null; const end = arr.length - 1 - (back || 0); for (let i = end; i >= Math.max(0, end - 3); i--) { const x = arr[i]; if (x != null && isFinite(x)) return x; } return null; };
    return act.map((a) => { const def = buscarInd(a.id); if (!def) return null; const cfg = Object.assign(cfgInicial(def), a.params || {}); const r = calcular(def, velas, cfg) || {};
      const lineas = (r.lineas || []).map((l) => ult(l.data || l.serie)); const dir = (r.lineas && r.lineas[0] && r.lineas[0].dir) ? ult(r.lineas[0].dir) : null;
      return { id: a.id, nom: a.nom || def.nom, tipo: def.tipo, params: a.params || {}, val: ult(r.serie), prev: ult(r.serie, 5), val2: ult(r.serie2), hist: ult(r.hist), lineas, dir }; }).filter(Boolean);
  } catch (_) { return []; }
}
/* ═══════════════ hook de estrategia + analista ═══════════════ */
let _dibEstrategia = null;
function registrarEstrategia(fn) { _dibEstrategia = fn; }
function analista(data) { if (data && (data.es || data.en)) S._anData = data; renderAnalista(); }
function _esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
const RADAR_TIPS = {
  en: ['Tip: open Radar (top bar) and let it scan the whole market with this same system; it tells you which coins have a fresh BUY or SELL, a rejection or a premium-zone entry right now, so you do not have to check them one by one.',
       'If nothing is happening here, do not wait staring at one chart: Radar watches all the coins on this timeframe and pings you when one of them reaches its entry point.',
       'Radar runs this exact strategy on every coin at once and ranks them by opportunity. Use it to find the next trade, then come back here to execute it with the entries drawn.',
       'While this coin sets up, Radar can keep an eye on the rest of the market for you: fresh signals, rejections of the reaction line and premium zones, all in one list, one tap away from this chart.'],
  es: ['Consejo: abre Radar (barra superior) y deja que escanee todo el mercado con este mismo sistema; te dice qué monedas tienen BUY o SELL nueva, rechazo o entrada en zona premium ahora mismo, sin revisarlas una a una.',
       'Si aquí no pasa nada, no te quedes mirando una sola gráfica: Radar vigila todas las monedas en esta temporalidad y te avisa cuando una llega a su punto de entrada.',
       'Radar aplica exactamente esta estrategia a todas las monedas a la vez y las ordena por oportunidad. Úsalo para encontrar la siguiente operación y vuelve aquí para ejecutarla con las entradas dibujadas.',
       'Mientras esta moneda se prepara, Radar puede vigilarte el resto del mercado: señales nuevas, rechazos de la línea de reacción y zonas premium, todo en una lista, a un toque de esta gráfica.']
};
function _radarTipHtml() { const L = (S.lang === 'en') ? 'en' : 'es', arr = RADAR_TIPS[L]; if (S._radarTipKey !== S._anV) { S._radarTipKey = S._anV; S._radarTipIdx = ((S._radarTipIdx == null ? -1 : S._radarTipIdx) + 1) % arr.length; } return '<p class="stb-an-radar" data-radar>' + _esc(arr[S._radarTipIdx || 0]) + '</p>'; }
function _pasosHtml(r) { let h = ''; if (r.steps && r.steps.length) h += '<ol class="stb-an-steps">' + r.steps.map((s) => '<li>' + _esc(s) + '</li>').join('') + '</ol>'; if (r.risk) h += '<p class="stb-an-risk">' + _esc(r.risk) + '</p>'; h += _radarTipHtml(); return h; }
function _escribirAnalista(t, r) {
  try { clearInterval(S._anTyp); } catch (_) {}
  const lead = r.lead || ''; t.innerHTML = '<p class="stb-an-lead"></p>'; const p = t.querySelector('.stb-an-lead'); let i = 0;
  S._anTyp = setInterval(() => { if (!p || !p.isConnected) { try { clearInterval(S._anTyp); } catch (_) {} return; } i += 2; p.textContent = lead.slice(0, i); if (i >= lead.length) { try { clearInterval(S._anTyp); } catch (_) {} p.textContent = lead; t.insertAdjacentHTML('beforeend', _pasosHtml(r)); } }, 16);   // si el texto se volvió a pintar, no duplicar los pasos
}
function renderAnalista(opts) {
  const L = (S.lang === 'en') ? 'en' : 'es', d = S._anData;
  const v = $('stb-an-verdict'), t = $('stb-an-text');
  if (d && d[L]) { const r = d[L]; const cambio = S._anV !== (L + '|' + (r.v || '')); S._anV = L + '|' + (r.v || '');
    if (v) { v.textContent = r.v || ''; const bull = /BULL|ALCISTA|BUY|LONG/.test(r.v || '') && !/BEAR|BAJISTA|SELL|SHORT/.test(r.v || ''), bear = /BEAR|BAJISTA|SELL|SHORT/.test(r.v || ''); v.classList.toggle('bull', bull); v.classList.toggle('bear', bear); v.style.color = (bull || bear) ? '' : '#eef4fb'; }
    if (t) { if ((opts && opts.typ) || cambio) _escribirAnalista(t, r); else t.innerHTML = (r.lead ? '<p class="stb-an-lead">' + _esc(r.lead) + '</p>' : '') + _pasosHtml(r); } }
  if (t && !t._radarClick) { t._radarClick = true; t.addEventListener('click', (e) => { if (e.target.closest('[data-radar]')) irARadar(); }); }
  const sub = $('stb-an-sub'); if (sub) sub.textContent = (L === 'en') ? 'Support only · not financial advice' : 'Solo apoyo · no es asesoría financiera';
  const dis = $('stb-an-dis'); if (dis) dis.textContent = (L === 'en') ? 'This is not financial advice. The analyst only helps you follow the system correctly and guarantees no result.' : 'Esto no es asesoría financiera. El analista solo te acompaña para seguir bien el sistema; no garantiza ningún resultado.';
  const lb = $('stb-an-lang'); if (lb) lb.textContent = (L === 'en') ? 'ES' : 'EN';
  const mb = $('stb-showme'); if (mb) mb.textContent = (L === 'en') ? 'Show me the entry' : 'Señálame la entrada';
  const sb = $('stb-split'); if (sb) sb.textContent = (L === 'en') ? 'Split entries' : 'Entradas escalonadas';
}

/* ═══════════════ geometría para la barra de dibujo + bucle de pintado ═══════════════ */
function geoBar() {
  const chart = S.chart, serie = S.serie, body = $('stb-cvwrap');
  if (!chart || !serie || !body || !S.velas.length) return null;
  let ts; try { ts = chart.timeScale(); } catch (_) { return null; }
  const W = body.clientWidth, H = body.clientHeight;
  let x1; try { x1 = ts.width(); } catch (_) { x1 = W; } if (!(x1 > 0)) x1 = W;
  let y1 = H; try { const pn = chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) { y1 = H; } if (!(y1 > 0)) y1 = H;
  let vr; try { vr = ts.getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return null;
  const nV = S.velas.length, iA = Math.max(0, Math.min(nV - 1, Math.ceil(vr.from))), iB = Math.max(0, Math.min(nV - 1, iA + 1));
  let paso, b; const xA = ts.logicalToCoordinate(iA), xB = ts.logicalToCoordinate(iB);
  if (xA == null || xB == null || iB === iA) { paso = (ts.options().barSpacing) || 7; b = (xA != null) ? xA - paso * iA : 0; } else { paso = (xB - xA) / (iB - iA); b = xA - paso * iA; }
  if (!(paso > 0)) paso = 7;
  const pri = 0.5 - b / paso, ancho = x1 / paso, fin = pri + ancho, pMax = serie.coordinateToPrice(0), pMin = serie.coordinateToPrice(y1);
  if (pMax == null || pMin == null) return null;
  const Y = (pp) => { const c = serie.priceToCoordinate(pp); return (c == null) ? (y1 * (pMax - pp) / ((pMax - pMin) || 1)) : c; };
  return { W, H, x1, y1, pMin, pMax, Y, ancho, paso, fin };
}
function now2() { return Date.now(); }
function rafLoop() {
  S._raf = requestAnimationFrame(rafLoop);
  dibujarCruz();
  if (S.barra) { const gb = geoBar(); if (gb) { try { S.barra.redibujar(gb, S.velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })), S.activo.s); } catch (_) {} } }
  const fx = $('stb-fx'), wrap = $('stb-cvwrap'); if (!fx || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  // Autocuración: si por lo que sea la serie de velas quedó vacía o desfasada respecto a S.velas (se vio al cambiar de
  // cripto/TF), se vuelve a cargar entera. Se revisa cada ~1.5 s, no cada frame.
  if (S.velas.length && (now2() - (S._chkAt || 0)) > 1500) { S._chkAt = now2(); try {
    const n = S.velas.length, dl = S.serie.data().length;
    if (dl === 0 || Math.abs(dl - n) > 2) { try { console.warn('[strendbot] serie de velas desfasada (' + dl + ' vs ' + n + '): se recarga'); } catch (_) {} colorVelas(); S.chart.priceScale('right').applyOptions({ autoScale: true }); }
    // la VISTA también: si el rango visible quedó fuera de los datos (p. ej. tras cambiar a un símbolo con menos historial), se recoloca
    const vr = S.chart.timeScale().getVisibleLogicalRange(); if (vr && (vr.from > n + 2 || vr.to < 0)) { try { console.warn('[strendbot] vista fuera de los datos (' + Math.round(vr.from) + '..' + Math.round(vr.to) + ' de ' + n + '): se recoloca'); } catch (_) {} vistaDefecto(); }
  } catch (e) { try { console.warn('[strendbot] guardia', e); } catch (_) {} } }
  if (_dibEstrategia) { try { _dibEstrategia(g, W, H, S); } catch (_) {} }
  if (S.showMe) { try { dibujarFlechaEntrada(g, W, H); } catch (_) {} }
  pintarOrdenes(g, W, H);
  renderPanel();
}

/* ═══════════════ datos (clon de Sweep: velas reales SIN HUECOS, stream en vivo) ═══════════════ */
function fijarVelaViva(c) {
  if (!(c && c.close > 0) || !S.serie) return;
  try { const dd = S.serie.data(); const ult = dd.length ? dd[dd.length - 1].time : null; if (ult != null && c.time < ult) return; } catch (_) {}   // nunca 'update' hacia atrás
  const d = { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close };
  if (S.bot.in.chromatic && S.bot.st.barOn !== false && !S.bot.oculto && S._ST) { const t = S._ST.trend === -1 ? S.bot.st.barDn : S.bot.st.barUp; d.color = t; d.wickColor = t; d.borderColor = t; }
  try { S.serie.update(d); } catch (_) {}
}
/* Historial PROFUNDO solo de Binance SPOT (klines, endpoint del espejo data-api.binance.vision; el feed-shim reescribe
   el host). NO se usan los proveedores de divisas/acciones (Twelve Data, FMP, Alpha Vantage): esos son para Sweep y
   Catalyst. Se paginan hasta 4 páginas de 1000 velas (4000 velas: días de 5m/15m para analizar y EMA 700 con base). */
const BIN_NATIVO = { '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '8h': '8h', '12h': '12h', '1d': '1d' };
const BIN_EXTRA = { '45m': { base: '15m', sec: 2700 }, '3h': { base: '1h', sec: 10800 } };
function agregarVelas(base, sec) { const out = [], m = new Map(); for (const c of base) { const b = Math.floor(c.time / sec) * sec; let g = m.get(b); if (!g) { g = { time: b, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 }; m.set(b, g); out.push(g); } else { g.high = Math.max(g.high, c.high); g.low = Math.min(g.low, c.low); g.close = c.close; g.volume += c.volume || 0; } } return out.sort((x, y) => x.time - y.time); }
const SEC_BASE = { '15m': 900, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '8h': 28800, '12h': 43200, '1d': 86400 };
let _ultErr = '';
async function paginaBinance(sym, iv, endTime, limit) {
  const u = 'https://api.binance.com/api/v3/klines?symbol=' + sym + '&interval=' + iv + '&limit=' + (limit || 1000) + (endTime ? '&endTime=' + endTime : '');
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
  try { const r = await fetch(u, { signal: ctl.signal }); if (!r.ok) { _ultErr = 'HTTP ' + r.status; return null; } const j = await r.json(); if (!Array.isArray(j)) { _ultErr = (j && j.msg) ? String(j.msg).slice(0, 60) : 'bad response'; return null; } return j; }
  catch (e) { _ultErr = (e && e.name === 'AbortError') ? 'timeout' : 'network'; return null; } finally { clearTimeout(to); }
}
const aVela = (j) => j.map((c) => ({ time: Math.floor(c[0] / 1000), open: +c[1], high: +c[2], low: +c[3], close: +c[4], volume: +(c[5] || 0) })).filter((x) => x.close > 0);
/* Devuelve { velas } de la primera página y, si paginas > 1, una promesa `resto` con el historial profundo.
   Historial PAGINADO POR CURSOR: cada página fija su endTime en la vela más antigua ya recibida. Así funciona con
   CUALQUIER tamaño de página del espejo (data-api.binance.vision no siempre devuelve 1000 como api.binance.com; asumirlo
   truncaba el histórico, sobre todo en 45m que agrega desde 15m). En serie, no en ráfaga, para no provocar rate-limit. */
async function velasBinance(sym, tf, paginas) {
  const ex = BIN_EXTRA[tf], iv = ex ? ex.base : (BIN_NATIVO[tf] || '1h'), mult = ex ? Math.max(1, Math.round(ex.sec / (SEC_BASE[iv] || 3600))) : 1;
  const arma = (base) => ex ? agregarVelas(base, ex.sec) : base;
  let j0 = await paginaBinance(sym, iv, null, 1000); if (!j0 || !j0.length) j0 = await paginaBinance(sym, iv, null, 400);   // segundo intento inmediato, más ligero
  if (!j0 || !j0.length) return { velas: [], resto: null };
  if ((paginas || 1) <= 1 || j0.length < 150) return { velas: arma(aVela(j0)), resto: null };   // recarga suave o poca data: solo primera página
  const objetivoBase = Math.min(8000, Math.max(1000, (paginas || 1) * 1000 * mult));   // VELAS BASE objetivo (p. ej. 45m pide 3x porque agrega 15m)
  const resto = (async () => {
    let todas = aVela(j0), endTime = j0[0][0] - 1;
    for (let p = 0; p < 12 && todas.length < objetivoBase; p++) {
      const j = await paginaBinance(sym, iv, endTime, 1000); if (!j || !j.length) break;
      const v = aVela(j); if (!v.length) break;
      const antes = todas[0].time; todas = v.concat(todas);
      if (todas[0].time >= antes) break;   // no retrocedió: fin del histórico disponible
      endTime = j[0][0] - 1;               // cursor: justo antes de la vela más antigua recibida
    }
    return arma(todas);
  })();
  return { velas: arma(aVela(j0)), resto };
}
function fusionar(prev, nuevas) {   // mezcla por tiempo: reemplaza las que coinciden, agrega las nuevas al final; conserva el historial profundo
  if (!prev.length) return nuevas; const m = new Map(prev.map((c) => [c.time, c])); for (const c of nuevas) m.set(c.time, c); return Array.from(m.values()).sort((a, b) => a.time - b.time);
}
function avisoHist(on) { let el = $('stb-hist'); if (!el) { el = document.createElement('div'); el.id = 'stb-hist'; el.className = 'stb-hist'; const w = $('stb-cvwrap'); if (w) w.appendChild(el); } el.textContent = S.lang === 'es' ? 'Cargando historial…' : 'Loading history…'; el.style.display = on ? 'block' : 'none'; }
async function reintentoHist(gen, k, aplicar) {   // vuelve a pedir el historial completo (k = intento); al 3º se pinta con lo que hay
  if (k > 3) { aplicar(null); return; }
  await new Promise((r) => setTimeout(r, 4000 * k)); if (gen !== S._gen) return;
  try { const R2 = await velasBinance(simboloDato(S.activo), S.tf, 4); if (gen !== S._gen) return; const todas = R2.resto ? await R2.resto : R2.velas; if (gen !== S._gen) return; if (todas && todas.length > S.velas.length) aplicar(todas); else if (k < 3) reintentoHist(gen, k + 1, aplicar); else aplicar(null); }
  catch (_) { if (k < 3) reintentoHist(gen, k + 1, aplicar); else aplicar(null); }
}
function msgSinDatos() { const es = S.lang === 'es'; return (es ? 'Datos no disponibles ahora mismo' : 'Market data unavailable right now') + (_ultErr ? ' (' + _ultErr + ')' : '') + (es ? '. Reintentando…' : '. Retrying…'); }
async function cargar(soft) {
  if (soft && (S._cargando || !S.velas.length)) return;   // la recarga suave nunca pisa una carga completa en curso ni arranca sin datos
  const gen = ++S._gen; if (!soft) S._cargando = true;
  try {
    const R = await velasBinance(simboloDato(S.activo), S.tf, soft ? 1 : 4), velas = R.velas;
    if (gen !== S._gen || !S.serie) return;
    if (!velas.length) { if (!soft) S._cargando = false; avisoHist(false); const sp = $('stb-spin'); if (sp) { sp.textContent = msgSinDatos(); sp.style.display = 'grid'; } if (!S._timer) S._timer = setInterval(() => cargar(true), 20000); if (!soft) setTimeout(() => { if (gen === S._gen && !S.velas.length) cargar(); }, 6000); return; }   // sin datos: reintento de carga completa a los 6 s
    const wsVivo = !!S._ws && (Date.now() - (S._wsTickAt || 0)) < 60000;
    if (soft && S._rep && S._rep.activo()) return;   // replay activo: no se refresca (al salir se recarga)
    if (soft && S.velas.length) {
      const restLastT = velas[velas.length - 1].time, wsLastT = S.velas[S.velas.length - 1].time;
      if (wsVivo && restLastT <= wsLastT) { S._fetchAt = Date.now(); try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} pintarPrecio(); return; }
      const antes = S.velas.length, lastT = wsLastT;
      S.velas = conectarVelas(saneaVelas(fusionar(S.velas, velas)));
      const nuevas = S.velas.filter((c) => c.time >= lastT);
      if (S.velas.length - antes > 2 || nuevas.length > 50) colorVelas(); else nuevas.forEach((c, k) => { if (!wsVivo && k === nuevas.length - 1) fijarVelaViva(c); else { try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {} } });
    } else {
      S.velas = conectarVelas(saneaVelas(velas)); aplicarPrecision(S.velas);
      S.serie.setData(S.velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
      if (!S._vistaSet) { vistaDefecto(); S._vistaSet = true; }
      try { S.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (_) {}   // la escala de precio vuelve a seguir al dato nuevo
      S._cargando = false;
      // historial anterior (en paralelo): mientras llega, la estrategia no se pinta con datos a medias (quedaba una gráfica
      // "rara" con el umbral naciendo en el borde). Si el historial falla, se reintenta hasta 3 veces; luego se pinta con lo que hay.
      if (R.resto) { S._parcial = true; avisoHist(true); const aplicar = (todas) => { if (gen !== S._gen || !S.serie) return; const ts = S.chart.timeScale(), vr = ts.getVisibleLogicalRange(), antes = S.velas.length;
          if (todas && todas.length > S.velas.length) { S.velas = conectarVelas(saneaVelas(fusionar(todas, S.velas))); colorVelas(); const d = S.velas.length - antes;
            // LC reajusta la vista al cambiar el dato en el siguiente render; por eso la vista se repone DESPUÉS (tick siguiente)
            setTimeout(() => { try { if (gen !== S._gen) return; if (vr) ts.setVisibleLogicalRange({ from: vr.from + d, to: vr.to + d }); ajustarVistaPosiciones(); } catch (_) {} }, 0); }
          S._parcial = false; avisoHist(false); S._fetchAt = Date.now(); try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} };
        const intento = (k) => R.resto.then((todas) => { if (gen !== S._gen) return; if ((!todas || todas.length <= S.velas.length) && k < 3) return reintentoHist(gen, k + 1, aplicar); aplicar(todas); }).catch(() => { if (gen === S._gen) reintentoHist(gen, k + 1, aplicar); });
        intento(0); }
      else { S._parcial = false; avisoHist(false); }
    }
    S._fetchAt = Date.now();
    try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {}
    pintarPrecio();
    const sp = $('stb-spin'); if (sp) sp.style.display = 'none';
    sincronizarStream();
    if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
  } catch (e) {
    if (!soft) S._cargando = false; _ultErr = 'error';
    try { console.warn('[strendbot] cargar', e); } catch (_) {}
    const sp = $('stb-spin'); if (sp) { sp.textContent = msgSinDatos(); sp.style.display = 'grid'; }
    if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
  }
}
function vistaDefecto() { try { const n = S.velas.length; if (n > 3 && S.chart) { S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 260), to: n + 6 }); S.chart.priceScale('right').applyOptions({ autoScale: true }); ajustarVistaPosiciones(); } } catch (_) {} }
/* Si hay posiciones (del analista o del usuario) proyectadas POR DELANTE del precio, la vista deja sitio para verlas enteras
   al volver a entrar; si no, quedaban fuera del plot a la derecha. */
function ajustarVistaPosiciones() {
  try { const v = S.velas; if (!v.length) return; const lastT = v[v.length - 1].time * 1000, barMs = _barMs(); let maxT = 0;
    (NIV.dibujos || []).forEach((d) => { if ((d.tipo === 'poslarga' || d.tipo === 'poscorta') && d.pts && d.pts[1] && d.pts[1].t > lastT) maxT = Math.max(maxT, d.pts[1].t); });
    if (!maxT) return; const bars = Math.min(70, Math.ceil((maxT - lastT) / barMs) + 3), n = v.length; if (bars > 6) S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 260 + bars), to: n + bars }); } catch (_) {}
}
function saneaVelas(v) { if (!Array.isArray(v) || !v.length) return v || []; const m = new Map(); for (const c of v) { if (!c || c.time == null || !(c.close > 0)) continue; m.set(c.time, c); } return Array.from(m.values()).sort((a, b) => a.time - b.time); }
/* GRÁFICA SIN HUECOS (igual que Sweep): la vela N abre EXACTAMENTE donde cerró la N-1. Solo la apertura; high/low/close reales. */
function conectarVelas(v) { if (!Array.isArray(v) || v.length < 2) return v || []; for (let i = 1; i < v.length; i++) { const o = v[i - 1].close, c = v[i]; if (!(o > 0) || !c) continue; v[i] = { ...c, open: o, high: Math.max(c.high, o), low: Math.min(c.low, o) }; } return v; }
const BINANCE_IV = { '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '8h': '8h', '12h': '12h', '1d': '1d' };   // 45m y 3H no tienen stream: se refrescan por REST
function cerrarStream() { try { if (S._ws) S._ws.cerrar(); } catch (_) {} S._ws = null; S._wsKey = ''; S._wsTickAt = 0; }
function sincronizarStream() {
  const iv = BINANCE_IV[S.tf], key = iv ? (S.activo.s + '|' + iv) : '';
  if (!key) { cerrarStream(); return; }
  if (S._wsKey === key && S._ws) return;
  cerrarStream(); S._wsKey = key;
  try {
    S._ws = streamVelas(S.activo.s, iv, (k) => {
      if (!S.serie || S._wsKey !== key) return;
      if (S._rep && S._rep.tick()) return;        // replay activo: el stream no pinta (al salir se recarga)
      S._wsTickAt = Date.now();
      const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c };
      if (!(c.close > 0)) return;
      const v = S.velas, last = v[v.length - 1];
      if (last && c.time === last.time) { c.open = last.open; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); v[v.length - 1] = c; }
      else if (!last || c.time > last.time) { if (last) { c.open = last.close; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); } v.push(c); if (v.length > 6000) v.shift(); S._fetchAt = Date.now(); }
      fijarVelaViva(c); pintarPrecio();
    });
  } catch (_) { S._ws = null; S._wsKey = ''; }
}
const HRS_TF = { '45m': 0.75, '1h': 1, '2h': 2, '3h': 3, '4h': 4, '6h': 6, '8h': 8, '12h': 12, '1d': 24 };
function pintarPrecio() {
  const v = S.velas; if (!v || !v.length) return;
  const last = v[v.length - 1], px = $('stb-px'), chg = $('stb-chg');
  if (px) px.textContent = fmtPrecio(last.close);
  const back = Math.max(1, Math.round(24 / (HRS_TF[S.tf] || 1))), ref = v[Math.max(0, v.length - 1 - back)], d = (ref && ref.open) ? (last.close / ref.open - 1) * 100 : 0;
  if (chg) { chg.textContent = (d >= 0 ? '+' : '') + d.toFixed(2) + '%'; chg.style.color = d >= 0 ? '#2ee86a' : '#ff5b6e'; }
}

/* ═══════════════ selector (el compartido) + temporalidades ═══════════════ */
function pintarCoin() { const cr = S.activo, cic = $('stb-cripto-ic'), cn = $('stb-cripto-nm'); if (cn) cn.textContent = parLabel(cr); if (cic) { cic.dataset.cg = cr.cg || ''; cic.dataset.ico = cr.ico || ''; try { pintarLogoPar(cic); } catch (_) {} } }
function reiniciarSimbolo() { quitarAuto(); marcarPos(null); S.showMe = null; calcOculto(); aplicarEstiloST(); S.velas = [];
  try { NIV.par = S.activo.s; NIV.sel = -1; NIV.dib = null; cargarDib(); } catch (_) {}   // dibujos del par NUEVO desde ya
  try { const cvh = $('stb-cvwrap').querySelector('.nv-cvh'); if (cvh) cvh.getContext('2d').clearRect(0, 0, cvh.width, cvh.height); } catch (_) {}
  try { const px = $('stb-px'), ch = $('stb-chg'); if (px) px.textContent = ''; if (ch) ch.textContent = ''; } catch (_) {}
  try { S._anData = null; S._anV = null; const vv = $('stb-an-verdict'), tt = $('stb-an-text'); if (vv) { vv.textContent = S.lang === 'es' ? 'Analizando' : 'Analyzing'; vv.className = 'stb-an-verdict'; vv.style.color = ''; } if (tt) tt.innerHTML = '<p class="stb-an-lead">' + (S.lang === 'es' ? 'Cargando la gráfica nueva…' : 'Loading the new chart…') + '</p>'; } catch (_) {}   // el analista no arrastra la lectura del par anterior
  try { if (S._stUp) S._stUp.setData([]); S.serie.setData([]); } catch (_) {} S._vistaSet = false; S._cargando = false; S._rxEst = null; S._ST = null; S._tr = null; S.showMe = null; S._smAnim = null; try { cerrarBarraInd(); } catch (_) {} cerrarStream(); limpiarST(); try { EST.resetSenal(); } catch (_) {} pintarCoin(); pintarTfs(); renderPanel(true); const sp = $('stb-spin'); if (sp) sp.style.display = 'grid'; cargar(); }
function elegir(par) { if (!par) return; if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { S._rep.confirmar(S.lang === 'es' ? 'cambiar de par' : 'change the pair', () => elegir(par)); return; } const obj = { id: par.id, s: par.s, n: par.n, grupo: 'cripto', ico: par.ico || '', cg: par.cg || '', logo: par.logo }; S.slotCri = obj; S.activo = obj; reiniciarSimbolo(); }
function pintarTfs() { const el = $('stb-tfsel-n'); if (el) el.textContent = (TFS.find((t) => t.id === S.tf) || TFS[0]).n; }
let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTfs(ancla) {
  cerrarMenu();
  const m = document.createElement('div'); m.className = 'stb-tfmenu-wrap'; _menu = m;
  m.innerHTML = `<div class="stb-tfmenu">` + TFS.map((t) => `<button class="stb-tfi ${t.id === S.tf ? 'on' : ''} ${TF_IDEAL[t.id] ? 'best' : ''}" data-tf="${t.id}" title="${TF_IDEAL[t.id] ? 'Recommended' : ''}">${t.n}</button>`).join('') + `</div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 210;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { cerrarMenu(); S._rep.confirmar(S.lang === 'es' ? 'cambiar la temporalidad' : 'change the timeframe', () => b.onclick()); return; } S.tf = b.dataset.tf; cerrarMenu(); reiniciarSimbolo(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}

/* ═══════════════ tic de 1 s: cuenta regresiva de la vela ═══════════════ */
function tick1s() { tickCountdown(); }
function tickCountdown() {
  const el = $('stb-cd-v'), ring = $('stb-cd-ring'), box = $('stb-cd'); if (!el) return;
  const secs = Math.round((HRS_TF[S.tf] || 1) * 3600), now = Date.now() / 1000, rem = Math.max(0, Math.ceil(now / secs) * secs - now);
  const h = Math.floor(rem / 3600), m = Math.floor((rem % 3600) / 60), s = Math.floor(rem % 60), z = (x) => (x < 10 ? '0' + x : '' + x);
  el.textContent = h > 0 ? (h + ':' + z(m) + ':' + z(s)) : (z(m) + ':' + z(s));
  if (ring) ring.style.setProperty('--p', (1 - rem / secs).toFixed(3));
  if (box) box.classList.toggle('soon', rem <= Math.min(60, secs * 0.1));
}

/* ═══════════════ CAMPANA: alertas BUY / SELL (clon del sistema de Sweep) ═══════════════
   Apagada por default. Al activar: pide el permiso del navegador DENTRO del clic, prepara el audio, SUENA el chime
   y muestra el aviso de confirmación (así el usuario comprueba al instante que funciona). Cada señal confirmada ->
   notificación del navegador + chime + toast. */
function pedirPermisoNotif(cb) {
  if (!('Notification' in window)) { cb('unsupported'); return; }
  if (Notification.permission !== 'default') { cb(Notification.permission); return; }
  let hecho = false; const fin = (p) => { if (hecho) return; hecho = true; cb(p || Notification.permission || 'default'); };
  try { const r = Notification.requestPermission(fin); if (r && typeof r.then === 'function') r.then(fin).catch(() => fin('default')); } catch (_) { fin('default'); }
}
function toggleAlerta(btn) {
  S.alertOn = S.alertOn ? 0 : 1;
  if (btn) btn.classList.toggle('on', !!S.alertOn);
  if (!S.alertOn) return;
  const es = (S.lang === 'es');
  pedirPermisoNotif((estado) => avisoAlerta(estado, es));
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { S._audioCtx = S._audioCtx || new AC(); if (S._audioCtx.state === 'suspended') S._audioCtx.resume().catch(() => {}); } } catch (_) {}
  try { sonarAlerta(); } catch (_) {}   // prueba de sonido inmediata
}
function avisoAlerta(estado, es) {
  const granted = estado === 'granted'; let body;
  if (granted) body = es ? 'Acabas de oír el sonido de la alerta. Te avisaremos así, y con notificación del navegador, en cada señal BUY o SELL confirmada (la vela siguiente al cambio cierra al otro lado del umbral). Deja la sección abierta; la pestaña puede estar en segundo plano.' : 'You just heard the alert sound. We will ping you like this, plus a browser notification, on every confirmed BUY or SELL signal (the candle after the flip closes on the other side of the threshold). Keep this section open; the tab can be in the background.';
  else if (estado === 'denied') body = es ? 'El navegador tiene las notificaciones BLOQUEADAS para este sitio (en modo incógnito Chrome las bloquea siempre). Ábrelo en una ventana normal y actívalas en el candado junto a la dirección. Mientras, cada señal sonará y saldrá aquí.' : 'The browser has notifications BLOCKED for this site (Chrome always blocks them in Incognito). Open it in a normal window and allow them from the lock icon next to the address. Meanwhile every signal will sound and show here.';
  else if (estado === 'unsupported') body = es ? 'Este navegador no admite notificaciones; cada señal sonará y saldrá aquí mientras la sección esté abierta.' : "This browser doesn't support notifications; every signal will sound and show here while the section is open.";
  else body = es ? 'No aceptaste el permiso de notificaciones. Cada señal sonará y saldrá aquí; para recibirla con la pestaña en segundo plano, permite las notificaciones (candado junto a la dirección).' : 'You did not allow notifications. Every signal will sound and show here; to get it with the tab in the background, allow notifications (lock icon next to the address).';
  swToast({ accent: 'info', title: es ? 'Alertas activadas' : 'Alerts on', body, dur: 8000 });
}
function onSenal(sg) {   // la estrategia confirma una señal (segunda vela entera al otro lado)
  if (!S.alertOn || !sg) return;
  const t = textoSenal(sg);
  try { sonarAlerta(); } catch (_) {}
  try { notifNavegador(t.title, t.plain); } catch (_) {}
  try { swToast({ accent: sg.side, title: t.title, lead: t.lead, body: t.body, sess: t.sess, dur: 14000 }); } catch (_) {}
}
function textoSenal(sg) {
  if (sg.kind === 'rechazo') {   // rechazo del amarillo: continuación del ciclo (sin cambio de tendencia)
    const es = (S.lang === 'es'), par = parLabel(S.activo), tf = (TFS.find((t) => t.id === S.tf) || {}).n || S.tf, L = sg.side === 'long', f = EST.fmt;
    const title = par + ' · ' + (L ? 'BUY' : 'SELL') + ' (' + tf + ')';
    const lead = es ? ((L ? 'BUY' : 'SELL') + ' · rechazo del umbral') : ((L ? 'BUY' : 'SELL') + ' · threshold rejection');
    const body = es ? ('La vela perforó el umbral amarillo (' + f(sg.yl) + ') con la mecha y cerró de vuelta ' + (L ? 'por encima' : 'por debajo') + ': el ciclo ' + (L ? 'alcista' : 'bajista') + ' sigue. Entrada a mercado en ' + f(sg.entry) + ', stop ' + f(sg.stop) + ' (' + (L ? 'bajo' : 'sobre') + ' la mecha), objetivo ' + f(sg.tgt) + ' a 1:2.')
      : ('The candle pierced the yellow threshold (' + f(sg.yl) + ') with its wick and closed back ' + (L ? 'above' : 'below') + ': the ' + (L ? 'bullish' : 'bearish') + ' cycle continues. Market entry at ' + f(sg.entry) + ', stop ' + f(sg.stop) + ' (' + (L ? 'below' : 'above') + ' the wick), target ' + f(sg.tgt) + ' at 1:2.');
    const ok = !!TF_IDEAL[S.tf];
    const sess = ok ? (es ? 'Estás en la temporalidad ideal del sistema (45m a 1H).' : 'You are on the system\'s ideal timeframe (45m to 1H).') : (es ? 'Estás en una temporalidad mayor: menos señales, más lentas; ajusta el objetivo a la distancia del rango.' : 'You are on a higher timeframe: fewer, slower signals; size the target to the range distance.');
    return { title, lead, body, sess, plain: lead + '. ' + body + ' ' + sess };
  }
  const es = (S.lang === 'es'), par = parLabel(S.activo), tf = (TFS.find((t) => t.id === S.tf) || {}).n || S.tf, L = sg.side === 'long', f = EST.fmt, lev = S.bot.in.lev || 10;
  const title = es ? (par + ' · ' + (L ? 'BUY' : 'SELL') + ' (' + tf + ')') : (par + ' · ' + (L ? 'BUY' : 'SELL') + ' (' + tf + ')');
  const lead = es ? ((L ? 'BUY' : 'SELL') + ' confirmada') : ((L ? 'BUY' : 'SELL') + ' confirmed');
  const body = es
    ? ('La segunda vela cerró entera ' + (L ? 'por encima' : 'por debajo') + ' del umbral. Límite 1 a mercado en ' + f(sg.entry) + ' (→ TP2 ' + f(sg.tp2) + '). Límite 2 en ' + f(sg.lo2) + ' (→ TP1 ' + f(sg.tp1) + '). Límite 3 en ' + f(sg.lo3) + ' (→ Límite 1; stop ' + f(sg.sl3) + '). Cada entrada con stop a 2.5%; parciales a mitad de camino y stop a la entrada. ' + lev + 'x aislado.')
    : ('The second candle closed fully ' + (L ? 'above' : 'below') + ' the threshold. Limit 1 at market at ' + f(sg.entry) + ' (→ TP2 ' + f(sg.tp2) + '). Limit 2 at ' + f(sg.lo2) + ' (→ TP1 ' + f(sg.tp1) + '). Limit 3 at ' + f(sg.lo3) + ' (→ Limit 1; stop ' + f(sg.sl3) + '). Each entry with a 2.5% stop; partials halfway and stop to entry. ' + lev + 'x isolated.');
  const ok = !!TF_IDEAL[S.tf];
  const sess = ok ? (es ? 'Estás en la temporalidad ideal del sistema (45m a 1H).' : 'You are on the system\'s ideal timeframe (45m to 1H).') : (es ? 'Estás en una temporalidad mayor: menos señales, más lentas; ajusta el objetivo a la distancia del rango.' : 'You are on a higher timeframe: fewer, slower signals; size the target to the range distance.');
  return { title, lead, body, sess, plain: lead + '. ' + body + ' ' + sess };
}
function sonarAlerta() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let ctx = S._audioCtx; if (!ctx) ctx = S._audioCtx = new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime, master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now); master.gain.exponentialRampToValueAtTime(0.6, now + 0.02); master.gain.exponentialRampToValueAtTime(0.0001, now + 1.25); master.connect(ctx.destination);
  [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = now + i * 0.1; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.55); });
}
function notifNavegador(title, body) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try { const n = new Notification(title, { body, icon: LOGO, tag: 'stb-signal', renotify: true, silent: true }); n.onclick = () => { try { window.focus(); } catch (_) {} try { n.close(); } catch (_) {} }; setTimeout(() => { try { n.close(); } catch (_) {} }, 12000); } catch (_) {}
}
function swToast(o) {
  estiloAlerta();
  let stack = document.getElementById('stb-alert-stack');
  if (!stack) { stack = document.createElement('div'); stack.id = 'stb-alert-stack'; stack.className = 'stb-alert-stack'; document.body.appendChild(stack); }
  const card = document.createElement('div'), acc = o.accent === 'long' ? 'long' : o.accent === 'short' ? 'short' : 'info';
  card.className = 'stb-alert stb-alert-' + acc;
  card.innerHTML = '<div class="stb-alert-ic">' + IC_BELL + '</div><div class="stb-alert-bd">' + (o.lead ? '<span class="stb-alert-badge">' + o.lead + '</span>' : '') + '<div class="stb-alert-ti">' + o.title + '</div>' + (o.body ? '<div class="stb-alert-tx">' + o.body + '</div>' : '') + (o.sess ? '<div class="stb-alert-ss">' + o.sess + '</div>' : '') + '</div><button class="stb-alert-x" title="Dismiss">&times;</button><span class="stb-alert-bar"></span>';
  stack.appendChild(card);
  requestAnimationFrame(() => card.classList.add('in'));
  const quitar = () => { card.classList.remove('in'); setTimeout(() => { try { card.remove(); } catch (_) {} }, 320); };
  card.querySelector('.stb-alert-x').onclick = quitar;
  const dur = o.dur || 10000, bar = card.querySelector('.stb-alert-bar');
  if (bar) { bar.style.transition = 'transform ' + dur + 'ms linear'; requestAnimationFrame(() => { bar.style.transform = 'scaleX(0)'; }); }
  setTimeout(quitar, dur);
}
function estiloAlerta() {
  if (document.getElementById('stb-alert-css')) return;
  const s = document.createElement('style'); s.id = 'stb-alert-css';
  s.textContent = `
  .stb-alert-stack{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:100000;display:flex;flex-direction:column;gap:10px;width:min(440px,calc(100vw - 24px));pointer-events:none}
  .stb-alert{position:relative;overflow:hidden;display:flex;gap:11px;padding:13px 13px 15px;border-radius:15px;background:linear-gradient(180deg,#121823,#0c1017);border:1px solid #273142;box-shadow:0 18px 44px rgba(0,0,0,.55);color:#eaf1fb;pointer-events:auto;opacity:0;transform:translateY(-14px) scale(.98);transition:opacity .3s ease,transform .3s cubic-bezier(.2,.9,.3,1.2)}
  .stb-alert.in{opacity:1;transform:none}
  .stb-alert-ic{flex:0 0 auto;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:rgba(232,184,75,.14);color:#E8B84B;border:1px solid rgba(232,184,75,.3)}
  .stb-alert-short .stb-alert-ic{background:rgba(255,91,110,.14);color:#ff7b89;border-color:rgba(255,91,110,.32)}
  .stb-alert-long .stb-alert-ic{background:rgba(46,232,106,.14);color:#2ee86a;border-color:rgba(46,232,106,.32)}
  .stb-alert-bd{flex:1 1 auto;min-width:0}
  .stb-alert-badge{display:inline-block;font:800 10px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#06110b;background:#E8B84B;padding:2px 8px;border-radius:999px;margin-bottom:5px}
  .stb-alert-short .stb-alert-badge{background:#ff5b6e;color:#1a0608}
  .stb-alert-long .stb-alert-badge{background:#2ee86a;color:#04120a}
  .stb-alert-ti{font:800 14px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;color:#fff;margin-bottom:3px}
  .stb-alert-tx{font:500 12.5px/1.45 'Inter',system-ui,sans-serif;color:#c3cedb}
  .stb-alert-ss{margin-top:6px;font:600 12px/1.4 'Inter',system-ui,sans-serif;color:#E8B84B}
  .stb-alert-info .stb-alert-ss{color:#9fb0c2}
  .stb-alert-x{position:absolute;top:8px;right:9px;width:20px;height:20px;border:none;background:transparent;color:#8794a3;font-size:18px;line-height:1;cursor:pointer;border-radius:6px}
  .stb-alert-x:hover{color:#fff;background:rgba(255,255,255,.08)}
  .stb-alert-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;transform-origin:left;transform:scaleX(1);background:#E8B84B}
  .stb-alert-short .stb-alert-bar{background:#ff5b6e}.stb-alert-long .stb-alert-bar{background:#2ee86a}
  @media (max-width:560px){.stb-alert-stack{top:10px;width:calc(100vw - 20px)}.stb-alert-ti{font-size:13px}.stb-alert-tx{font-size:12px}}
  @media (prefers-reduced-motion:reduce){.stb-alert{transition:opacity .2s}.stb-alert-bar{transition:none!important}}
  `;
  document.head.appendChild(s);
}

/* ═══════════════ export (COMPUESTO: gráfica + estrategia + dibujos + panel + logo + marca) ═══════════════ */
function cargarImgCORS(url) { return new Promise((res) => { if (!url) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }); }
function imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
function _logosActivoURLs() { const a = S.activo, out = []; try { const g = JSON.parse(localStorage.getItem('aurex-logos') || 'null'); if (g && g.datos && a.cg && g.datos[a.cg]) out.push(g.datos[a.cg]); } catch (_) {} if (a.id) out.push('https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/' + String(a.id).toLowerCase() + '.png'); return out; }
async function _cargarLogoActivo() { for (const u of _logosActivoURLs()) { const im = await cargarImgCORS(u); if (im && im.width) return im; } return null; }
function _lienzoCompleto() {
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { return null; }
  if (!shot || !shot.width) return null;
  const cw = shot.width, ch = shot.height, base = document.createElement('canvas'); base.width = cw; base.height = ch;
  const bg = base.getContext('2d'); try { bg.drawImage(shot, 0, 0); } catch (_) {}
  try { const fx = $('stb-fx'); if (fx && fx.width) bg.drawImage(fx, 0, 0, cw, ch); } catch (_) {}
  try { const nv = $('stb-cvwrap').querySelector('.nv-cvh'); if (nv && nv.width) bg.drawImage(nv, 0, 0, cw, ch); } catch (_) {}
  return base;
}
function _pintarPanelEn(g, W, H, esc) {
  const el = $('stb-panel'); if (!el || el.hidden) return;
  const rows = Array.from(el.querySelectorAll('tr')).map((tr) => ({ a: tr.children[0].textContent, b: tr.children[1].textContent, cls: tr.className, cb: tr.children[1].className })); if (!rows.length) return;
  g.save(); g.font = '600 ' + Math.round(11 * esc) + 'px "Plus Jakarta Sans",system-ui,sans-serif';
  const pad = 10 * esc, lh = 22 * esc, w = Math.max(188 * esc, Math.max(...rows.map((r) => g.measureText(r.a).width + g.measureText(r.b).width)) + pad * 3), h = rows.length * lh + 2;
  const right = parseFloat(el.style.right || '70') * esc, x = W - right - w, y = H - 40 * esc - h;
  g.fillStyle = 'rgba(19,23,34,.9)'; g.strokeStyle = '#75036c'; g.lineWidth = 1; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 9 * esc) : g.rect(x, y, w, h); g.fill(); g.stroke();
  rows.forEach((r, i) => { const yy = y + i * lh + lh / 2 + 1; if (i) { g.strokeStyle = 'rgba(117,3,108,.45)'; g.beginPath(); g.moveTo(x, y + i * lh); g.lineTo(x + w, y + i * lh); g.stroke(); }
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = r.cls.indexOf('tp') === 0 ? '#11ff00' : r.cls.indexOf('tr') === 0 ? '#00ccff' : r.cls.indexOf('none') === 0 ? '#8b95a1' : '#fff'; g.fillText(r.a, x + pad, yy);
    g.textAlign = 'right'; g.font = '700 ' + Math.round(11.5 * esc) + 'px "IBM Plex Mono",monospace'; g.fillStyle = r.cls.indexOf('tp') === 0 ? '#11ff00' : r.cb === 'bull' ? '#01fc09' : r.cb === 'bear' ? '#ff0202' : r.cls.indexOf('none') === 0 ? '#8b95a1' : '#fbff00'; g.fillText(r.b, x + w - pad, yy); g.font = '600 ' + Math.round(11 * esc) + 'px "Plus Jakarta Sans",system-ui,sans-serif'; });
  g.restore();
}
/* Con una posición (larga/corta) montada en la gráfica, exportar = "Share signal" (misma tarjeta que Sweep y Reaction
   Zones): gráfica + dibujos + ENTRY / STOP LOSS / TAKE PROFIT + 1:2 + marca. Sin posición, exporta la gráfica normal. */
function _efSenal(d) {
  const pe = d.pts[0].p, largo = d.tipo === 'poslarga';
  const geo = NIV._geo, vr = (geo && geo.pMax > geo.pMin) ? (geo.pMax - geo.pMin) : Math.abs(pe) * 0.02;
  const off = Math.min(Math.abs(pe) * 0.01, vr * 0.12) || Math.abs(pe) * 0.01;
  const pT = (d.pTarget != null) ? d.pTarget : pe + (largo ? off : -off), pS = (d.pStop != null) ? d.pStop : pe - (largo ? off : -off) * 0.5;
  return { largo, pe, pT, pS };
}
async function compartirSenal(pos) {
  const chart = _lienzoCompleto(); if (!chart) return;
  const sym = S.activo.id || '', hora = new Date().toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
  const precio = (S.velas && S.velas.length) ? fmtPrecio(S.velas[S.velas.length - 1].close) : '—';
  const sig = pos.map(_efSenal), ents = sig.map((x) => fmtPrecio(x.pe)), sls = sig.map((x) => fmtPrecio(x.pS)), tps = sig.map((x) => fmtPrecio(x.pT));
  const n = ents.length, lista = (arr) => arr.map((v, i) => `${i + 1}: ${v}`).join('\n');
  const rr0 = sig.length ? Math.abs(sig[0].pT - sig[0].pe) / (Math.abs(sig[0].pe - sig[0].pS) || 1) : 2, rrTxt = '1 : ' + (Math.round(rr0 * 2) / 2).toString().replace(/\.0$/, '');
  const txt = `S TREND BOT 2.0: SIGNAL\n\n${parLabel(S.activo)} · ${String(S.tf).toUpperCase()} · ${hora} UTC · Price ${precio}\n\nENTRY\n${lista(ents)}\n\nSTOP LOSS\n${lista(sls)}\n\nTAKE PROFIT\n${lista(tps)}\n\nRISK : REWARD  ${rrTxt.replace(/ /g, '')}\n\ndecfreedom.com`;
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {}); } catch (_) {}
  const W = 1180, BG = '#050608', chartH = chart.width ? Math.round(W * (chart.height / chart.width)) : 0, padX = 54, headH = 156, rowH = 56, rrH = 92, footH = 84, H = chartH + headH + n * rowH + rrH + footH;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H;
  const coin = await _cargarLogoActivo(), marca = await imgLista(BRAND_IMG);
  g.fillStyle = BG; g.fillRect(0, 0, W, H);
  try { g.drawImage(chart, 0, 0, W, chartH); } catch (_) {}
  const y0 = chartH; g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y0 + 0.5); g.lineTo(W, y0 + 0.5); g.stroke();
  const ls = 72, lx = padX, ly = y0 + 30;
  g.save(); g.beginPath(); g.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, 6.2832); g.closePath(); g.fillStyle = coin ? '#ffffff' : '#141b25'; g.fill();
  if (coin) { g.clip(); try { g.drawImage(coin, lx, ly, ls, ls); } catch (_) {} g.restore(); }
  else { g.restore(); g.fillStyle = '#E8B84B'; g.font = '800 ' + (sym.length > 2 ? 22 : 30) + 'px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sym || '?', lx + ls / 2, ly + ls / 2 + 1); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; }
  g.strokeStyle = 'rgba(232,184,75,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, 6.2832); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  const tx = lx + ls + 24;
  g.fillStyle = '#E8B84B'; g.font = '800 40px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('S Trend', tx, y0 + 56);
  const hw = g.measureText('S Trend').width; g.fillStyle = '#e8ecf2'; g.fillText(' Bot 2.0', tx + hw, y0 + 56);
  g.fillStyle = '#8b95a1'; g.font = '600 18px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(`${parLabel(S.activo)}    ·    ${String(S.tf).toUpperCase()}    ·    ${hora} UTC    ·    Price ${precio}`, tx, y0 + 88);
  const colBlock = 250, xs = [padX, Math.round(W / 2 - colBlock / 2), W - padX - colBlock], cols = [['ENTRY', ents, '#e8ecf2'], ['STOP LOSS', sls, '#ff5b6e'], ['TAKE PROFIT', tps, '#2ee86a']], colY = y0 + headH;
  cols.forEach((c, ci) => { const cx = xs[ci]; g.textAlign = 'left'; g.fillStyle = c[2]; g.font = '800 20px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(c[0], cx, colY);
    g.strokeStyle = c[2]; g.globalAlpha = .3; g.lineWidth = 1.4; g.beginPath(); g.moveTo(cx, colY + 13); g.lineTo(cx + colBlock, colY + 13); g.stroke(); g.globalAlpha = 1;
    c[1].forEach((v, i) => { const ry = colY + 46 + i * rowH; g.fillStyle = '#5a6570'; g.font = '700 17px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(String(i + 1), cx, ry); g.fillStyle = '#eef2f6'; g.font = '800 27px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(v, cx + 32, ry + 2); }); });
  const rry = colY + 46 + n * rowH + 40; g.textAlign = 'center';
  g.fillStyle = '#8b95a1'; g.font = '700 18px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('RISK : REWARD', W / 2 - 60, rry);
  g.fillStyle = '#E8B84B'; g.font = '800 26px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(rrTxt, W / 2 + 90, rry + 1);
  const fy = H - footH; g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, fy, W, footH); g.strokeStyle = 'rgba(232,184,75,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, fy + 0.5); g.lineTo(W, fy + 0.5); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'middle'; let dx = padX;
  if (marca && marca.naturalWidth) { const mh = 46, mw = marca.naturalWidth * (mh / marca.naturalHeight); try { g.drawImage(marca, padX, fy + (footH - mh) / 2, mw, mh); } catch (_) {} dx = padX + mw + 18; }
  g.fillStyle = '#dfe5ec'; g.font = '700 19px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('decfreedom.com', dx, fy + footH / 2 + 1);
  g.fillStyle = '#E8B84B'; g.font = '800 19px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'right'; g.fillText('S Trend 2.0', W - padX, fy + footH / 2 + 1);
  try { const a = document.createElement('a'); a.download = `DecFreedom-STrendBot-${sym}-${S.tf}-signal.png`; a.href = cv.toDataURL('image/png'); a.click(); } catch (_) {}
}
async function exportar() {
  if (!S.chart || !S.serie) return;
  const pos = posicionesActivas(); if (pos.length) return compartirSenal(pos);   // con posición montada: Share signal
  const base = _lienzoCompleto(); if (!base) return;
  const W = base.width, H = base.height, esc = Math.max(1, W / (($('stb-cvwrap') || {}).clientWidth || W)), top = Math.max(56, Math.round(H * 0.085)), sym = S.activo.id || '';
  const imgCoin = await _cargarLogoActivo(), imgWm = await imgLista(BRAND_IMG);
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top); g.fillStyle = '#07080b'; g.fillRect(0, 0, W, top); g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  const r = 15, cx = 20 + r, cy = Math.round(top * 0.47);
  if (imgCoin && imgCoin.width) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.closePath(); g.clip(); g.fillStyle = '#07080b'; g.fill(); try { g.drawImage(imgCoin, cx - r, cy - r, r * 2, r * 2); } catch (_) {} g.restore(); }
  else { g.fillStyle = '#15181e'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#c9d1d9'; g.font = '800 14px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((sym || '?')[0], cx, cy + 1); g.textBaseline = 'alphabetic'; }
  const tx = cx + r + 12; g.textAlign = 'left';
  g.font = '800 18px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillStyle = '#eaecef'; g.fillText(parLabel(S.activo), tx, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText(String((TFS.find((t) => t.id === S.tf) || {}).n || S.tf).toUpperCase() + '  ·  ' + new Date().toLocaleString('en-US'), tx, cy + 15);
  g.textAlign = 'right'; g.font = '800 15px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillStyle = '#E8B84B'; g.fillText('S Trend 2.0', W - 18, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText('decfreedom.com', W - 18, cy + 15);
  try { g.drawImage(base, 0, top); } catch (_) {}
  try { g.save(); g.translate(0, top); _pintarPanelEn(g, W, H, esc); g.restore(); } catch (_) {}
  if (imgWm) { const wmH = 24, wmW = imgWm.naturalWidth * (wmH / imgWm.naturalHeight); g.save(); g.globalAlpha = .82; g.drawImage(imgWm, 18, out.height - wmH - 30, wmW, wmH); g.restore(); }
  try { const a = document.createElement('a'); a.download = 'DecFreedom-STrendBot-' + sym + '-' + S.tf + '.png'; a.href = out.toDataURL('image/png'); a.click(); } catch (_) {}
}

function onResize() {}

export { S };
