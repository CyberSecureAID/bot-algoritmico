/* strendbot.js · S Trend Bot — sección de Análisis.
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
import { pintarCruceta, cursorDeEje } from '../../assets/js/niveles/cruceta.js?v=1';
import { abrirSelectorPares, pintarLogoPar, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=2';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=27';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import * as D from '../sweep/datos.js?v=4';
import { streamVelas } from '../trading-demo/datos.js?v=3';
import { montarCapaInd } from '../indicadores/capa.js?v=11';
import { abrirBarraInd, cerrarBarraInd } from '../indicadores/ui.js?v=8';
import * as EST from './estrategia.js?v=2';

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const AVATAR = new URL('../../assets/img/jesus-avatar.webp', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;

const TFS = [
  { id: '1m', n: '1m' }, { id: '2m', n: '2m' }, { id: '3m', n: '3m' }, { id: '5m', n: '5m' },
  { id: '10m', n: '10m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' }, { id: '45m', n: '45m' },
  { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '3h', n: '3H' }, { id: '4h', n: '4H' }
];
const DOGE = { id: 'DOGE', s: 'DOGEUSDT', n: 'Dogecoin', grupo: 'cripto', ico: '', cg: 'dogecoin' };
const clon = (o) => JSON.parse(JSON.stringify(o));
const S = {
  activo: Object.assign({}, DOGE), slotCri: Object.assign({}, DOGE),
  tf: '5m', velas: [], chart: null, serie: null, LC: null, barra: null,
  _cursor: null, _raf: null, _timer: null, _clk: null, _fetchAt: 0, _vistaSet: false, _gen: 0,
  lang: 'en', _anData: null, _anTyp: null,
  alertOn: 0, _audioCtx: null,
  bot: { in: clon(EST.DEFAULTS.in), st: clon(EST.DEFAULTS.st), gr: 2, dash: false },
  _ST: null, _stHit: [], showMe: null, _smAnim: null, _tick: 0.00001,
  _capa: null, _capaEst: null,
  _ws: null, _wsKey: '', _wsTickAt: 0
};
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;
function parLabel(a) { return a.id + '/USDT'; }
function simboloDato(a) { return a.s; }

/* ── persistencia de la configuración del indicador (como TradingView recuerda tus ajustes) ── */
const CFG_KEY = 'strendbot_cfg';
function cargarCfg() { try { const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); if (!c) return; if (c.in) S.bot.in = Object.assign(clon(EST.DEFAULTS.in), c.in, { ema: (c.in.ema && c.in.ema.length === 6) ? c.in.ema : EST.DEFAULTS.in.ema.slice() }); if (c.st) { const base = clon(EST.DEFAULTS.st); Object.keys(base).forEach((k) => { if (c.st[k] == null) return; if (k === 'ema' && Array.isArray(c.st.ema)) base.ema = base.ema.map((d, i) => Object.assign(d, c.st.ema[i] || {})); else if (typeof base[k] === 'object') Object.assign(base[k], c.st[k]); else base[k] = c.st[k]; }); S.bot.st = base; } if (c.gr) S.bot.gr = c.gr; if (c.dash != null) S.bot.dash = !!c.dash; } catch (_) {} }
function guardarCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify({ in: S.bot.in, st: S.bot.st, gr: S.bot.gr, dash: S.bot.dash })); } catch (_) {} }
function resetCfg() { S.bot = { in: clon(EST.DEFAULTS.in), st: clon(EST.DEFAULTS.st), gr: 2, dash: false }; guardarCfg(); aplicarCambioBot(true); }

/* ═══════════════ CSS (clon del de Sweep, prefijo stb-) ═══════════════ */
function estilos() {
  if ($('stb-css')) return;
  const s = document.createElement('style'); s.id = 'stb-css';
  s.textContent = `
  #stb-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Saira Condensed','IBM Plex Mono',system-ui,sans-serif}
  .stb-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #1b222c;flex:0 0 auto;flex-wrap:nowrap}
  .stb-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;font:700 13px 'Saira Condensed',sans-serif;cursor:pointer}
  .stb-back:hover{color:#E8B84B;border-color:#C9A84B}
  .stb-sep{width:1px;height:22px;background:#232c38}
  .stb-cripto,.stb-tfsel{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#eaf0f6;font:700 13px 'Saira Condensed',sans-serif;cursor:pointer;white-space:nowrap}
  .stb-cripto:hover,.stb-tfsel:hover{border-color:#C9A84B}
  .stb-cripto i{width:20px;height:20px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;font-size:12px;line-height:20px;text-align:center;flex:0 0 auto}
  .stb-cripto i svg{width:100%;height:100%;border-radius:50%;display:block}
  .stb-cripto b{font-weight:800}
  .stb-chev{opacity:.7;display:inline-flex}
  .stb-pxbox{display:inline-flex;align-items:baseline;gap:7px;margin-left:2px}
  .stb-px{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb}
  .stb-chg{font:600 12px 'IBM Plex Mono',monospace}
  .stb-spacer{flex:1 1 auto}
  .stb-ico{width:34px;height:34px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;cursor:pointer;display:grid;place-items:center}
  .stb-ico:hover{color:#fff;border-color:#C9A84B}
  .stb-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .stb-cd{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px 0 9px;border-radius:9px;border:1px solid #2b3139;background:#0d1117}
  .stb-cd b{font:800 13px 'IBM Plex Mono',monospace;color:#e8eef5;letter-spacing:.02em;min-width:46px;text-align:right}
  .stb-cd-ring{width:16px;height:16px;border-radius:50%;background:conic-gradient(#E8B84B calc(var(--p,0)*1turn), #2b3139 0);position:relative;flex:0 0 auto}
  .stb-cd-ring::after{content:'';position:absolute;inset:3px;border-radius:50%;background:#0d1117}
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
  .stb-wm{position:absolute;left:56px;bottom:30px;z-index:1;opacity:.72;pointer-events:none}
  .stb-wm img{height:40px;width:auto;display:block;filter:drop-shadow(0 2px 6px rgba(0,0,0,.85))}
  .stb-spin{position:absolute;inset:0;display:grid;place-items:center;z-index:5;color:#8b95a1;font:600 14px 'Saira Condensed',sans-serif;background:#05070a}
  /* panel (dashboard) del bot: esquina INFERIOR DERECHA, como la tabla del Pine; apagado por default */
  .stb-panel{position:absolute;right:70px;bottom:40px;z-index:4;min-width:188px;border:1px solid #75036c;border-radius:9px;background:rgba(19,23,34,.88);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);box-shadow:0 10px 26px rgba(0,0,0,.5);overflow:hidden;pointer-events:none;font-family:'IBM Plex Mono',monospace}
  .stb-panel[hidden]{display:none}
  .stb-panel table{border-collapse:collapse;width:100%}
  .stb-panel td{padding:5px 10px;font:600 11px 'Saira Condensed',sans-serif;color:#fff;border-top:1px solid rgba(117,3,108,.45);white-space:nowrap}
  .stb-panel tr:first-child td{border-top:0}
  .stb-panel td:last-child{text-align:right;font:700 11.5px 'IBM Plex Mono',monospace;color:#fbff00}
  .stb-panel tr.tp td:first-child{color:#11ff00}.stb-panel tr.tp td:last-child{color:#11ff00}
  .stb-panel tr.tr td:first-child{color:#00ccff}
  .stb-panel tr.tr td:last-child.bull{color:#01fc09}.stb-panel tr.tr td:last-child.bear{color:#ff0202}
  .stb-panel tr.none td{color:#8b95a1}
  .stb-side{flex:0 0 auto;width:258px;border-left:1px solid #1b222c;display:flex;flex-direction:column;min-height:0}
  /* analista */
  .stb-an-top{display:flex;align-items:center;gap:10px;padding:14px 14px 8px}
  .stb-an-top img{width:42px;height:42px;border-radius:50%;object-fit:cover;border:1px solid #2b3139}
  .stb-an-top b{font:800 15px 'Saira Condensed',sans-serif;color:#eef4fb;display:block}
  .stb-an-top span{font:600 11px 'Saira Condensed',sans-serif;color:#7d8794}
  .stb-an-id{flex:1 1 auto;min-width:0}
  .stb-lang{flex:0 0 auto;margin-left:auto;width:40px;height:28px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#E8B84B;font:800 12px 'Saira Condensed',sans-serif;letter-spacing:.04em;cursor:pointer}
  .stb-lang:hover{border-color:#E8B84B}
  .stb-an-verdict{font:800 22px 'Saira Condensed',sans-serif;letter-spacing:.02em;padding:2px 14px 0}
  .stb-showme{margin:14px 14px 6px;height:38px;border-radius:8px;border:1px solid #C9A84B;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 13px 'Saira Condensed',sans-serif;letter-spacing:.03em;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:7px;box-shadow:0 2px 7px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.4)}
  .stb-showme:hover{filter:brightness(1.07)}
  .stb-an-text{padding:8px 14px 14px;font:500 13px 'Saira Condensed',sans-serif;line-height:1.5;color:#c4ccd4;overflow:auto;flex:1 1 auto;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .stb-an-text::-webkit-scrollbar{width:8px}.stb-an-text::-webkit-scrollbar-track{background:transparent}.stb-an-text::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .stb-an-lead{margin:0 0 10px;font:600 13.5px 'Saira Condensed',sans-serif;color:#e7edf4;line-height:1.5}
  .stb-an-steps{margin:0 0 10px;padding:0;list-style:none;counter-reset:stb}
  .stb-an-steps li{counter-increment:stb;position:relative;padding:0 0 8px 26px;line-height:1.45;color:#c4ccd4}
  .stb-an-steps li::before{content:counter(stb);position:absolute;left:0;top:0;width:18px;height:18px;border-radius:6px;background:#12161c;border:1px solid #2b3139;color:#E8B84B;font:800 11px 'IBM Plex Mono',monospace;display:grid;place-items:center}
  .stb-an-risk{margin:0;padding:8px 10px;border-radius:8px;background:rgba(255,91,110,.08);border:1px solid rgba(255,91,110,.3);color:#ffb0b8;font:600 12px 'Saira Condensed',sans-serif;line-height:1.45}
  .stb-an-dis{padding:8px 14px 14px;font:600 10px 'Saira Condensed',sans-serif;color:#6b7580;border-top:1px solid #1b222c}
  .stb-tfmenu-wrap{position:fixed;z-index:4200;background:#0d1117;border:1px solid #2b3139;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .stb-tfmenu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:200px}
  .stb-tfi{height:30px;border-radius:7px;border:1px solid #232c38;background:#12161c;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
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
  .stb-disc-h{font:700 16px 'Saira Condensed',system-ui,sans-serif;letter-spacing:.02em;color:#E8B84B;margin:0 0 10px}
  .stb-disc-card p{font-size:12.7px;line-height:1.6;color:#c4ccd4;margin:0 0 9px}
  .stb-disc-card p b{color:#eaeff4}
  .stb-disc-chk{display:flex;align-items:flex-start;gap:10px;clear:both;margin:12px 0 0;cursor:pointer;font-size:12.3px;line-height:1.5;color:#d4dae1}
  .stb-disc-chk input{flex:none;width:19px;height:19px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer}
  .stb-disc-ok{clear:both;display:block;width:100%;margin-top:16px;height:46px;border:1px solid #C9A84B;border-radius:12px;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 14px 'Saira Condensed',system-ui,sans-serif;letter-spacing:.03em;cursor:pointer}
  .stb-disc-ok:disabled{opacity:.45;cursor:not-allowed}
  .stb-modal{position:fixed;inset:0;z-index:10050;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .stb-modal-box{width:min(560px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #2b3139;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .stb-modal-box::-webkit-scrollbar{width:8px}.stb-modal-box::-webkit-scrollbar-track{background:transparent}.stb-modal-box::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .stb-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #1b222c;position:sticky;top:0;background:#0b0f15;z-index:1}
  .stb-modal-h b{font:800 17px 'Saira Condensed',sans-serif;color:#E8B84B;letter-spacing:.02em;flex:1}
  .stb-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;cursor:pointer;font-size:16px}
  .stb-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Saira Condensed',sans-serif;line-height:1.55}
  .stb-modal-b p{margin:0 0 10px}
  .stb-modal-b h4{margin:14px 0 7px;font:800 12px 'Saira Condensed',sans-serif;color:#eef4fb;letter-spacing:.06em;text-transform:uppercase}
  .stb-modal-b ol{margin:0;padding:0;list-style:none;counter-reset:sm}
  .stb-modal-b ol li{counter-increment:sm;position:relative;padding:0 0 9px 30px;line-height:1.5}
  .stb-modal-b ol li::before{content:counter(sm);position:absolute;left:0;top:0;width:20px;height:20px;border-radius:6px;background:#12161c;border:1px solid #2b3139;color:#E8B84B;font:800 11px 'IBM Plex Mono',monospace;display:grid;place-items:center}
  .stb-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Saira Condensed',sans-serif;line-height:1.5}
  /* diálogo de configuración del indicador (Inputs / Style), estilo TradingView con los componentes de indtb */
  .stb-cfg-box{width:min(540px,100%);max-height:88vh;display:flex;flex-direction:column;overflow:hidden}
  .stb-tabs{display:flex;gap:4px;margin-right:6px}
  .stb-tabs button{height:30px;padding:0 13px;border-radius:8px;border:1px solid transparent;background:transparent;color:#8b95a1;font:800 12px 'Saira Condensed',sans-serif;letter-spacing:.04em;cursor:pointer}
  .stb-tabs button:hover{color:#eaf0f6}
  .stb-tabs button.on{color:#E8B84B;border-color:#2b3139;background:#12161c}
  .stb-cfg-b{flex:1 1 auto;min-height:0;overflow-y:auto;padding:6px 18px 14px;font-family:'IBM Plex Mono',ui-monospace,monospace;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .stb-cfg-b::-webkit-scrollbar{width:8px}.stb-cfg-b::-webkit-scrollbar-track{background:transparent}.stb-cfg-b::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}.stb-cfg-b::-webkit-scrollbar-thumb:hover{background:rgba(232,184,75,.72);background-clip:padding-box}
  .stb-sec{font:800 9.5px 'IBM Plex Mono',monospace;letter-spacing:.12em;text-transform:uppercase;color:#7d8794;margin:16px 2px 6px;padding-top:12px;border-top:1px solid #1b222c}
  .stb-sec:first-child{border-top:0;padding-top:4px;margin-top:6px}
  .stb-sec.ok{color:#2ee86a}
  .stb-cfg-b .indtb-row>span{color:#c4ccd4;font-size:11.5px}
  .stb-cfg-b .indtb-val{width:62px}
  .stb-cfg-b .indtb-sel{max-width:150px}
  .stb-srow{display:flex;align-items:center;gap:10px;margin:7px 2px;font-size:11.5px;color:#c4ccd4}
  .stb-srow.sub{padding-left:22px;color:#8b95a1}
  .stb-chk{width:17px;height:17px;border-radius:5px;border:1.5px solid #39434f;background:#0d1117;display:grid;place-items:center;cursor:pointer;flex:0 0 auto;padding:0}
  .stb-chk svg{width:11px;height:11px;opacity:0}
  .stb-chk.on{background:#E8B84B;border-color:#E8B84B}
  .stb-chk.on svg{opacity:1}
  .stb-sw{position:relative;width:34px;height:22px;border-radius:6px;overflow:hidden;flex:0 0 auto;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.3),0 1px 3px rgba(0,0,0,.5);cursor:pointer}
  .stb-sw input{position:absolute;inset:-6px;width:calc(100% + 12px);height:calc(100% + 12px);opacity:0;cursor:pointer;border:0;padding:0}
  .stb-sw i{position:absolute;inset:0;pointer-events:none}
  .stb-sw.alpha0 i{background:repeating-conic-gradient(#3a4150 0 25%,#1b2029 0 50%) 0 0/8px 8px}
  .stb-sw.alpha0 i::after{content:'';position:absolute;inset:0;background:var(--c,transparent);opacity:.35}
  .stb-sw.line i::after{content:'';position:absolute;left:5px;right:5px;top:50%;height:2px;margin-top:-1px;background:rgba(0,0,0,.55)}
  .stb-cfg-f{display:flex;gap:9px;padding:12px 18px;border-top:1px solid #1b222c;background:#0b0f15}
  .stb-cfg-f button{height:36px;padding:0 16px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;font:800 12px 'Saira Condensed',sans-serif;letter-spacing:.03em;cursor:pointer}
  .stb-cfg-f button:hover{border-color:#C9A84B;color:#fff}
  .stb-cfg-f .ok{margin-left:auto;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#C9A84B}
  @media(max-width:820px){.stb-side{display:none}}
  `;
  document.head.appendChild(s);
}

const CHEV = '<svg class="stb-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
const IC_EXP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>';
const IC_HELP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>';
const IC_BELL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
const IC_CHK = '<svg viewBox="0 0 24 24" fill="none" stroke="#06110b" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4L19 6"/></svg>';

/* ═══════════════ apertura ═══════════════ */
export async function abrirSTrendBot() {
  if ($('stb-overlay')) return;
  estilos(); cargarCfg();
  const ov = document.createElement('div'); ov.id = 'stb-overlay';
  ov.innerHTML = `
    <div class="stb-top">
      <button class="stb-back" id="stb-back">${IC_BACK}Back</button>
      <button class="stb-ico" id="stb-help" title="How it works">${IC_HELP}</button>
      <div class="stb-sep"></div>
      <button class="stb-cripto" id="stb-cripto"><i id="stb-cripto-ic"></i><b id="stb-cripto-nm">DOGE/USDT</b>${CHEV}</button>
      <button class="stb-tfsel" id="stb-tfsel"><b id="stb-tfsel-n">5m</b>${CHEV}</button>
      <div class="stb-pxbox"><b class="stb-px" id="stb-px"></b><span class="stb-chg" id="stb-chg"></span></div>
      <div class="stb-spacer"></div>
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
        <div class="stb-spin" id="stb-spin">Loading market data…</div>
      </div>
      <aside class="stb-side" id="stb-side">
        <div class="stb-an-top"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"><div class="stb-an-id"><b>Jesús</b><span id="stb-an-sub">Support only · not financial advice</span></div><button class="stb-lang" id="stb-an-lang" title="Idioma / Language">ES</button></div>
        <div class="stb-an-verdict" id="stb-an-verdict">Analyzing</div>
        <button class="stb-showme" id="stb-showme">Show me the entry</button>
        <div class="stb-an-text" id="stb-an-text">Open the chart and the analyst follows the system with you in real time.</div>
        <div class="stb-an-dis" id="stb-an-dis">This is not financial advice. The analyst only helps you follow the system correctly and guarantees no result.</div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('stb-back').onclick = cerrar;
  $('stb-cripto').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('stb-cripto'), { actual: (S.slotCri && S.slotCri.id) || null, soloCripto: true, alSeleccionar: (id, par) => elegir(par) }); };
  $('stb-tfsel').onclick = (e) => { e.stopPropagation(); menuTfs($('stb-tfsel')); };
  $('stb-an').onclick = () => { renderAnalista({ typ: true }); };
  { const bl = $('stb-bell'); if (bl) { bl.classList.toggle('on', !!S.alertOn); bl.onclick = (e) => { e.stopPropagation(); toggleAlerta(bl); }; } }
  { const lb = $('stb-an-lang'); if (lb) lb.onclick = (e) => { e.stopPropagation(); S.lang = (S.lang === 'en') ? 'es' : 'en'; renderAnalista({ typ: true }); renderPanel(true); }; }
  { const hb = $('stb-help'); if (hb) hb.onclick = (e) => { e.stopPropagation(); abrirComoFunciona(); }; }
  { const mb = $('stb-showme'); if (mb) mb.onclick = (e) => { e.stopPropagation(); mostrarEntrada(); }; }
  $('stb-exp').onclick = exportar;
  window.addEventListener('resize', onResize);
  pintarCoin(); pintarTfs();
  tick1s();
  if (!S._clk) S._clk = setInterval(tick1s, 1000);
  await montarChart();
  NIV.seccion = 'strendbot';
  try { S.barra = montarBarra($('stb-cvwrap')); } catch (_) { S.barra = null; }
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('stb-cvwrap'), el: $('stb-ind'), lang: () => S.lang, maxOsc: 2, hoverClic: true, getVelas: () => (S.velas || []).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), estado: S._capaEst }); } catch (_) { S._capa = null; }
  try { EST.resetSenal(); EST.iniciar({ S, registrar: registrarEstrategia, analista, senal: onSenal, lineaST, colorVelas }); } catch (_) {}
  aplicarEstiloST();
  S._raf = requestAnimationFrame(rafLoop);
  cargar();
  if (!discOK()) mostrarDisc();
}

/* ── Disclaimer (misma dinámica de la plataforma). Exonera a DecFreedom; analista = solo apoyo. ── */
function discOK() { try { return localStorage.getItem('strendbot_disc_ok') === '1'; } catch (_) { return false; } }
function mostrarDisc() {
  const host = $('stb-overlay') || document.body;
  if (host.querySelector('#stb-disc')) return;
  const es = S.lang === 'es';
  const T = es ? {
    p1: 'S Trend Bot es una herramienta de análisis y señales con fines exclusivamente informativos y educativos. Sus señales BUY y SELL, niveles, órdenes límite y objetivos son cálculos automáticos sobre el precio: no son recomendaciones ni asesoría financiera, de inversión, legal ni fiscal. DecFreedom no garantiza ningún resultado, beneficio ni rendimiento.',
    p2: 'El analista solo es apoyo para seguir el sistema; no garantiza beneficios de ningún tipo ni te dice qué comprar o vender. Operar con apalancamiento conlleva un riesgo muy alto y puedes perder la totalidad de tu capital. Cada análisis, interpretación y decisión es TUYA y solo tú respondes por ella.',
    p3: 'En la máxima medida que permita la ley, DecFreedom, sus dueños, colaboradores y afiliados quedan exonerados de toda responsabilidad por cualquier pérdida, daño, reclamación o demanda derivada del uso de esta herramienta. Al continuar aceptas este aviso y los Términos y Condiciones.',
    chk: 'He leído y acepto este aviso y los Términos y Condiciones. Entiendo que las señales no garantizan ningún resultado y que uso la herramienta bajo mi entera responsabilidad.', ok: 'Aceptar'
  } : {
    p1: 'S Trend Bot is an analysis and signal tool for informational and educational purposes only. Its BUY and SELL signals, levels, limit orders and targets are automatic calculations on price: they are not recommendations nor financial, investment, legal or tax advice. DecFreedom does not guarantee any result, profit or performance.',
    p2: 'The analyst is support only to help you follow the system; it guarantees no profit of any kind and never tells you what to buy or sell. Trading with leverage carries a very high risk and you may lose all of your capital. Every analysis, interpretation and decision is YOURS and you alone are responsible for it.',
    p3: 'To the maximum extent permitted by law, DecFreedom, its owners, contributors and affiliates are released from any liability for any loss, damage, claim or lawsuit arising from the use of this tool. By continuing you accept this notice and the Terms and Conditions.',
    chk: 'I have read and I accept this notice and the Terms and Conditions. I understand the signals do not guarantee any result and that I use the tool entirely at my own risk.', ok: 'Accept'
  };
  const m = document.createElement('div'); m.className = 'stb-discov'; m.id = 'stb-disc';
  m.innerHTML = `<div class="stb-disc-card"><img class="stb-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'"><div class="stb-disc-h">${es ? 'Aviso importante' : 'Important notice'}</div><p>${T.p1}</p><p>${T.p2}</p><p>${T.p3}</p><label class="stb-disc-chk"><input type="checkbox" id="stb-disc-agree"><span>${T.chk}</span></label><button class="stb-disc-ok" id="stb-disc-ok" disabled>${T.ok}</button></div>`;
  host.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  m.onclick = (e) => { if (e.target === m) { e.preventDefault(); e.stopPropagation(); } };
  const chk = m.querySelector('#stb-disc-agree'), ok = m.querySelector('#stb-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) { ok.removeAttribute('disabled'); ok.style.opacity = ''; ok.style.cursor = ''; } else { ok.setAttribute('disabled', ''); ok.style.opacity = '.45'; ok.style.cursor = 'not-allowed'; } });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('strendbot_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}

function cerrar() {
  cerrarStream();
  try { cerrarBarraInd(); } catch (_) {} try { cerrarCfg(); } catch (_) {} try { cerrarComoFunciona(); } catch (_) {}
  S.showMe = null; S._smAnim = null;
  try { clearInterval(S._timer); } catch (_) {} S._timer = null;
  try { clearInterval(S._clk); } catch (_) {} S._clk = null;
  try { clearInterval(S._anTyp); } catch (_) {} S._anTyp = null;
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { if (S._capa) { try { S._capaEst = S._capa.estado && S._capa.estado(); } catch (_) {} S._capa.destruir && S._capa.destruir(); } } catch (_) {} S._capa = null;
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S.barra && S.barra.desmontar && S.barra.desmontar(); } catch (_) {} S.barra = null;
  try { S.chart && S.chart.remove(); } catch (_) {} S.chart = null; S._stUp = S._stDn = null;
  window.removeEventListener('resize', onResize);
  try { const st = document.getElementById('stb-alert-stack'); if (st) st.remove(); } catch (_) {}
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
  S.chart = chart;
  S.serie = chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e', priceLineVisible: true, lastValueVisible: true });
  // Umbral de la tendencia como DOS series nativas (alcista / bajista), igual que los dos plot del Pine: participan
  // en el autoescalado, así el gráfico se abre para mostrar la línea como en TradingView.
  const stOpts = { color: '#fbff00', lineWidth: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false };
  try { S._stUp = chart.addSeries(LC.LineSeries, stOpts); S._stDn = chart.addSeries(LC.LineSeries, stOpts); } catch (_) { S._stUp = S._stDn = null; }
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
function aplicarEstiloST() {
  const st = S.bot.st, w = Math.max(1, Math.min(4, Math.round(S.bot.gr || 2))), ls = S.bot.dash ? 2 : 0;
  try { if (S._stUp) S._stUp.applyOptions({ visible: !!st.bullTrend.on, color: st.bullTrend.col, lineWidth: w, lineStyle: ls }); if (S._stDn) S._stDn.applyOptions({ visible: !!st.bearTrend.on, color: st.bearTrend.col, lineWidth: w, lineStyle: ls }); } catch (_) {}
}
function limpiarST() { try { if (S._stUp) S._stUp.setData([]); if (S._stDn) S._stDn.setData([]); } catch (_) {} }
/* Chromatic Trend Segment (barcolor del Pine): velas coloreadas por tendencia. */
function colorVelas(tr) {
  S._tr = tr || S._tr; if (!S.serie || !S.velas.length) return;
  const on = !!S.bot.in.chromatic, v = S.velas, t = S._tr || [];
  try {
    if (on) { const up = S.bot.st.barUp, dn = S.bot.st.barDn; S.serie.setData(v.map((c, i) => { const col = t[i] === -1 ? dn : up; return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, color: col, wickColor: col, borderColor: col }; })); }
    else S.serie.setData(v.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
  } catch (_) {}
}
function aplicarCambioBot(todo) {   // cualquier cambio de ajustes: estilo del umbral, velas, panel y guardado
  aplicarEstiloST();
  if (todo || S._chromPrev !== !!S.bot.in.chromatic) { S._chromPrev = !!S.bot.in.chromatic; colorVelas(); }
  else if (S.bot.in.chromatic) colorVelas();
  renderPanel(true); guardarCfg();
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
  const cfg = { col: st.bullTrend.col, gr: S.bot.gr, dash: S.bot.dash, ls: S.bot.dash ? 'dashed' : 'solid' };
  const bar = abrirBarraInd({ cfg, params: [], opc: [], nombre: 'S Trend Bot', cx: r.left + r.width / 2, cy: r.top + 10, tipo: 'ovl',
    onCambio: () => { st.bullTrend.col = cfg.col; st.bearTrend.col = cfg.col; S.bot.gr = cfg.gr; S.bot.dash = !!cfg.dash; aplicarCambioBot(); } });
  if (!bar) return;
  try { const del = bar.querySelector('[data-del]'); if (del) { const sep = del.previousElementSibling; if (sep && sep.classList.contains('indtb-sep')) sep.remove(); del.remove(); } } catch (_) {}   // el bot no se "borra": es la sección
  try { const gear = bar.querySelector('[data-gear]'); if (gear) { gear.title = 'Settings'; gear.onclick = (e) => { e.stopPropagation(); abrirCfg(); }; } } catch (_) {}
}

/* ═══════════════ diálogo de configuración: Inputs / Style (en inglés, real, con los componentes de indtb) ═══════════════ */
let _cfgTab = 'in';
function cerrarCfg() { const m = $('stb-cfg'); if (m) m.remove(); }
function abrirCfg() {
  cerrarCfg();
  const ov = document.createElement('div'); ov.className = 'stb-modal'; ov.id = 'stb-cfg';
  ov.innerHTML = `<div class="stb-modal-box stb-cfg-box"><div class="stb-modal-h"><b>S Trend Bot</b><div class="stb-tabs"><button data-tab="in" class="${_cfgTab === 'in' ? 'on' : ''}">Inputs</button><button data-tab="st" class="${_cfgTab === 'st' ? 'on' : ''}">Style</button></div><button class="stb-modal-x" id="stb-cfg-x">✕</button></div><div class="stb-cfg-b" id="stb-cfg-b"></div><div class="stb-cfg-f"><button id="stb-cfg-reset">Defaults</button><button class="ok" id="stb-cfg-ok">Ok</button></div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener('mousedown', (e) => e.stopPropagation(), true);
  ov.addEventListener('click', (e) => { if (e.target === ov) cerrarCfg(); });
  $('stb-cfg-x').onclick = cerrarCfg; $('stb-cfg-ok').onclick = cerrarCfg;
  $('stb-cfg-reset').onclick = () => { resetCfg(); pintarCfg(); };
  ov.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { _cfgTab = b.dataset.tab; ov.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('on', x === b)); pintarCfg(); });
  pintarCfg();
}
function pintarCfg() {
  const body = $('stb-cfg-b'); if (!body) return;
  const inp = S.bot.in, st = S.bot.st;
  const tgl = (k, lbl, on) => `<div class="indtb-row indtb-rowt"><span>${lbl}</span><button type="button" class="indtb-tgl ${on ? 'on' : ''}" data-tgl="${k}"><i></i></button></div>`;
  const sel = (k, lbl, val, opts) => `<div class="indtb-row"><span>${lbl}</span><select class="indtb-sel" data-sel="${k}">${opts.map(([v, l]) => `<option value="${v}" ${val === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
  const sw = (k, o, line) => `<label class="stb-sw ${o.a === 0 ? 'alpha0' : ''} ${line ? 'line' : ''}" style="--c:${o.col}" title="Color"><input type="color" data-col="${k}" value="${o.col}"><i style="${o.a === 0 ? '' : 'background:' + o.col}"></i></label>`;
  const srow = (k, lbl, o, line, sub) => `<div class="stb-srow ${sub ? 'sub' : ''}">${o.on != null ? `<button type="button" class="stb-chk ${o.on ? 'on' : ''}" data-chk="${k}">${IC_CHK}</button>` : '<span style="width:17px"></span>'}${sw(k, o, line)}<span>${lbl}</span></div>`;
  const NUM = {   // k: [get, set, step, min, max]
    atrLen: [() => inp.atrLen, (v) => inp.atrLen = v, 1, 1, 100], mult: [() => inp.mult, (v) => inp.mult = v, 0.1, 0.1, 100], skew: [() => inp.skew, (v) => inp.skew = v, 1, -200, 200], lev: [() => inp.lev, (v) => inp.lev = v, 0.5, 1, 125],
    ema0: [() => inp.ema[0], (v) => inp.ema[0] = v, 1, 1, 5000], ema1: [() => inp.ema[1], (v) => inp.ema[1] = v, 1, 1, 5000], ema2: [() => inp.ema[2], (v) => inp.ema[2] = v, 1, 1, 5000], ema3: [() => inp.ema[3], (v) => inp.ema[3] = v, 1, 1, 5000], ema4: [() => inp.ema[4], (v) => inp.ema[4] = v, 1, 1, 5000], ema5: [() => inp.ema[5], (v) => inp.ema[5] = v, 1, 1, 5000]
  };
  const num = (k, lbl) => `<div class="indtb-row"><span>${lbl}</span><div class="indtb-step"><button type="button" data-dec="${k}">−</button><input class="indtb-val" data-num="${k}" value="${NUM[k][0]()}" inputmode="decimal"><button type="button" data-inc="${k}">+</button></div></div>`;
  const SRC = [['open', 'open'], ['high', 'high'], ['low', 'low'], ['close', 'close'], ['hl2', '(H + L)/2'], ['hlc3', '(H + L + C)/3'], ['ohlc4', '(O + H + L + C)/4']];
  const EMA_LBL = ['EMA 1 Period: High-Frequency Component', 'EMA 2 Period: Mid-Frequency Component', 'EMA 3 Period: Low-Frequency Component', 'EMA 4 Period: Primary Convergence', 'EMA 5 Period: Global Harmonization', 'EMA 6 Period: Macro Temporal Perspective'];
  if (_cfgTab === 'in') {
    body.innerHTML =
      `<div class="stb-sec ok">✔ Dynamic Trend Module</div>` + num('atrLen', 'High-Frequency Volatile ATR Sensitivity Parameter') + sel('src', 'Weighted Input Vector', inp.src, SRC) + num('mult', 'Calibrated Standard Deviation Factor') + tgl('adaptive', 'Adaptive Algorithm Activation', inp.adaptive) + tgl('triggers', 'Execution Trigger Visualization (Long/Short)', inp.triggers) + tgl('impulse', 'Impulse Zone Visual Delimitation', inp.impulse) + tgl('sight', 'Strategic Sight Module ⌖', inp.sight) +
      `<div class="stb-sec">Exponential Moving Average Convergence System</div>` + EMA_LBL.map((l, i) => num('ema' + i, l)).join('') +
      `<div class="stb-sec">Predictive Trajectory Algorithm</div>` + num('skew', 'Dynamic Skewness Coefficient') +
      `<div class="stb-sec">Advanced Visualization Interface</div>` + tgl('chromatic', 'Chromatic Trend Segment', inp.chromatic) + tgl('emaBand', 'Inter-EMA Fluidity Band', inp.emaBand) + tgl('console', 'Status Console', inp.console) +
      `<div class="stb-sec">⚙ Position and Risk Management</div>` + tgl('tpsl', 'Display TP/SL Lines on Chart', inp.tpsl) + num('lev', 'Leverage Level');
  } else {
    body.innerHTML =
      `<div class="stb-sec">Trend</div>` + srow('bullTrend', 'Bullish Trend', st.bullTrend, true) + srow('bullStart', 'Bullish Trend Starts', st.bullStart) + srow('buy', 'BUY', st.buy) + srow('sightBuy', 'Sight BUY', st.sightBuy) + srow('bearTrend', 'Bearish Trend', st.bearTrend, true) + srow('bearStart', 'Bearish Trend Starts', st.bearStart) + srow('sell', 'SELL', st.sell) + srow('sightSell', 'Sight SELL', st.sightSell) +
      `<div class="stb-sec">Moving averages</div>` + st.ema.map((o, i) => srow('ema' + i, 'EMA ' + (i + 1), o, true)).join('') +
      `<div class="stb-sec">Bar Color</div>` + srow('barUp', 'Color 0', { col: st.barUp }, false, true) + srow('barDn', 'Color 1', { col: st.barDn }, false, true) +
      `<div class="stb-sec">Position management</div>` + ['lo1L:Limit Order 1 Long', 'lo2L:Limit Order 2 Long', 'lo3L:Limit Order 3 Long', 'tp1L:TP1 Long', 'tp2L:TP2 Long', 'lo1S:Limit Order 1 Short', 'lo2S:Limit Order 2 Short', 'lo3S:Limit Order 3 Short', 'tp1S:TP1 Short', 'tp2S:TP2 Short'].map((s) => { const [k, l] = s.split(':'); return srow(k, l, st[k], true); }).join('') +
      `<div class="stb-sec">Fills</div>` + srow('hlBull', 'Bullish Trend Highlight', st.hlBull) + srow('hlBear', 'Bearish Trend Highlight', st.hlBear) + srow('bandA', 'EMA Band 1-3', st.bandA) + srow('bandB', 'EMA Band 4-6', st.bandB);
  }
  const setNum = (k, v) => { const d = NUM[k]; if (!d) return; const [get, set, step, min, max] = d; let nv = Math.max(min, Math.min(max, v)); nv = Math.round(nv / step) * step; nv = Math.round(nv * 1000) / 1000; set(nv); const i = body.querySelector('[data-num="' + k + '"]'); if (i) i.value = nv; aplicarCambioBot(); };
  body.querySelectorAll('[data-dec]').forEach((b) => b.onclick = () => { const k = b.dataset.dec; setNum(k, NUM[k][0]() - NUM[k][2]); });
  body.querySelectorAll('[data-inc]').forEach((b) => b.onclick = () => { const k = b.dataset.inc; setNum(k, NUM[k][0]() + NUM[k][2]); });
  body.querySelectorAll('[data-num]').forEach((i) => i.onchange = () => { const nv = parseFloat(i.value); if (isFinite(nv)) setNum(i.dataset.num, nv); else i.value = NUM[i.dataset.num][0](); });
  body.querySelectorAll('[data-tgl]').forEach((b) => b.onclick = () => { const k = b.dataset.tgl; inp[k] = !inp[k]; b.classList.toggle('on', !!inp[k]); aplicarCambioBot(); });
  body.querySelectorAll('[data-sel]').forEach((s) => s.onchange = () => { inp[s.dataset.sel] = s.value; aplicarCambioBot(); });
  const objDe = (k) => k.startsWith('ema') && /^ema\d$/.test(k) ? st.ema[+k.slice(3)] : st[k];
  body.querySelectorAll('[data-chk]').forEach((b) => b.onclick = () => { const o = objDe(b.dataset.chk); if (!o) return; o.on = !o.on; b.classList.toggle('on', !!o.on); aplicarCambioBot(); });
  body.querySelectorAll('[data-col]').forEach((c) => c.oninput = () => { const k = c.dataset.col; if (k === 'barUp' || k === 'barDn') st[k] = c.value; else { const o = objDe(k); if (!o) return; o.col = c.value; if (o.a === 0) o.a = 0.15; } const lab = c.closest('.stb-sw'); if (lab) { lab.classList.remove('alpha0'); lab.style.setProperty('--c', c.value); const i = lab.querySelector('i'); if (i) i.style.background = c.value; } aplicarCambioBot(); });
}

/* ═══════════════ panel (dashboard) inferior DERECHO: solo si Status Console está activo ═══════════════ */
let _panelKey = '';
function renderPanel(force) {
  const el = $('stb-panel'); if (!el) return;
  const st = S._ST, es = S.lang === 'es', fmt = EST.fmt;
  if (!S.bot.in.console) { el.hidden = true; _panelKey = ''; return; } el.hidden = false;
  try { const w = ($('stb-cvwrap') || {}).clientWidth || 0, x1 = S.chart ? S.chart.timeScale().width() : w; el.style.right = Math.max(12, (w - x1) + 10) + 'px'; } catch (_) {}   // a la izquierda del eje de precios
  const tfTxt = (TFS.find((t) => t.id === S.tf) || {}).n || S.tf, trTxt = st ? ((st.trend === 1 ? (es ? 'ALCISTA' : 'BULLISH') : (es ? 'BAJISTA' : 'BEARISH')) + ' | ' + tfTxt) : '--';
  let rows;
  if (st && st.pos) { const p = st.pos; rows = [['1️⃣ Limit Order 1', fmt(p.entry), ''], ['2️⃣ Limit Order 2', fmt(p.lo2), ''], ['3️⃣ Limit Order 3', fmt(p.lo3), ''], ['🎯 TP1 (25%)', fmt(p.tp1), 'tp'], ['🎯 TP2 (50%)', fmt(p.tp2), 'tp'], ['⚜️ ' + (es ? 'Tendencia' : 'Trend'), trTxt, 'tr ' + (st.trend === 1 ? 'bull' : 'bear')]]; }
  else rows = [['⚠️ ' + (es ? 'SIN' : 'NO'), es ? 'POSICIÓN' : 'POSITION', 'none'], ['⚜️ ' + (es ? 'Tendencia' : 'Trend'), trTxt, 'tr ' + (st && st.trend === 1 ? 'bull' : 'bear')]];
  const key = JSON.stringify(rows); if (!force && key === _panelKey) return; _panelKey = key;
  el.innerHTML = '<table>' + rows.map((r) => `<tr class="${r[2]}"><td>${r[0]}</td><td class="${r[2].indexOf('tr') === 0 ? (r[2].indexOf('bull') >= 0 ? 'bull' : 'bear') : ''}">${r[1]}</td></tr>`).join('') + '</table>';
}

/* ═══════════════ "Show me the entry": flecha animada (reciclada de Sweep/Catalyst) a la Orden Límite 1 ═══════════════ */
function mostrarEntrada() {
  const st = S._ST, p = st && st.pos, v = S.velas;
  if (!p || !v || !v[p.i]) {
    const es = { v: 'Sin señal activa', lead: 'Ahora mismo no hay una señal BUY o SELL vigente. Espera al próximo cambio del umbral confirmado por la segunda vela y te marco la entrada.', steps: [], risk: 'No fuerces entradas fuera del sistema.' };
    const en = { v: 'No active signal', lead: 'There is no BUY or SELL signal in force right now. Wait for the next threshold flip confirmed by the second candle and I will mark the entry.', steps: [], risk: 'Do not force entries outside the system.' };
    S._anData = { es, en }; S._anV = null; renderAnalista({ typ: true }); return;
  }
  S.showMe = { time: v[p.i].time, price: p.entry, long: p.side === 'long' }; S._smAnim = null;
  const L = p.side === 'long', f = EST.fmt;
  const es = { v: L ? 'Entrada BUY marcada' : 'Entrada SELL marcada', lead: 'La flecha te señala la Orden Límite 1 en ' + f(p.entry) + ', donde nació la señal. Desde ahí escalas con la 2 y la 3.', steps: ['Límite 1 ' + f(p.entry) + ' → TP2 ' + f(p.tp2) + ' (stop en el nivel del Límite 2).', 'Límite 2 ' + f(p.lo2) + ' → TP1 ' + f(p.tp1) + ' (stop en el nivel del Límite 3).', 'Límite 3 ' + f(p.lo3) + ' → Límite 1 (stop en ' + f(p.sl3) + ').'], risk: 'Parciales a mitad de camino y stop a precio de entrada. No garantizo ningún beneficio.' };
  const en = { v: L ? 'BUY entry marked' : 'SELL entry marked', lead: 'The arrow points to Limit Order 1 at ' + f(p.entry) + ', where the signal was born. From there you scale in with 2 and 3.', steps: ['Limit 1 ' + f(p.entry) + ' → TP2 ' + f(p.tp2) + ' (stop at the Limit 2 level).', 'Limit 2 ' + f(p.lo2) + ' → TP1 ' + f(p.tp1) + ' (stop at the Limit 3 level).', 'Limit 3 ' + f(p.lo3) + ' → Limit 1 (stop at ' + f(p.sl3) + ').'], risk: 'Partials halfway and stop to breakeven. I do not guarantee any profit.' };
  S._anData = { es, en }; S._anV = null; renderAnalista({ typ: true });
}
function dibujarFlechaEntrada(g, W, H) {
  if (!S.showMe) return;
  const sm = S.showMe; { const p = S._ST && S._ST.pos, vb = p && S.velas[p.i]; if (!vb || vb.time !== sm.time) { S.showMe = null; S._smAnim = null; return; } }   // la señal cambió: la flecha vieja se retira
  let cx, cy; try { cx = S.chart.timeScale().timeToCoordinate(sm.time); cy = S.serie.priceToCoordinate(sm.price); } catch (_) { return; }
  if (cx == null || cy == null) return;
  const now = performance.now(), DUR = { in: 520, hold: 2600, out: 420, gap: 1100 }, ease = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
  let A = S._smAnim; if (!A) A = S._smAnim = { fase: 'in', t0: now, veces: 0 };
  let el = now - A.t0, guard = 0;
  while (A.fase !== 'done' && el >= DUR[A.fase] && guard++ < 12) { el -= DUR[A.fase]; if (A.fase === 'in') A.fase = 'hold'; else if (A.fase === 'hold') A.fase = 'out'; else if (A.fase === 'out') { A.veces++; A.fase = A.veces >= 10 ? 'done' : 'gap'; } else A.fase = 'in'; A.t0 = now - el; }
  if (A.fase === 'done') { S.showMe = null; S._smAnim = null; return; }
  if (A.fase === 'gap') return;
  const fromRight = cx < W * 0.6;
  const s0 = { x: Math.max(16, Math.min(W - 16, cx + (fromRight ? 155 : -155))), y: Math.max(14, cy - 118) };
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
  g.restore();
}

/* ═══════════════ Cómo funciona ═══════════════ */
function cerrarComoFunciona() { const m = $('stb-modal'); if (m) m.remove(); }
function abrirComoFunciona() {
  cerrarComoFunciona();
  const es = S.lang !== 'en', lev = S.bot.in.lev || 10;
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">S Trend Bot</b> es un sistema de seguimiento de tendencia: una línea amarilla, el <b>umbral de la tendencia</b> (SuperTrend con ATR 2 y multiplicador 19), acompaña al precio. Pincharlo con una mecha no vale nada. Cuando una vela <b>cierra al otro lado</b> el ciclo cambia y aparece <b>BUY</b> o <b>SELL</b> en la gráfica; la <b>alerta</b> salta cuando la <b>siguiente</b> vela nace y cierra también al otro lado.</p>
    <h4>Cuándo usarlo</h4><p>Calibrado para operar en <b>5m a 15m</b>. En otras temporalidades las señales pierden fiabilidad; el analista te lo recuerda.</p>
    <h4>Tres entradas, dos objetivos (${lev}x aislado)</h4>
    <ol><li><b>Orden Límite 1</b> a mercado en la señal, objetivo <b>TP2</b> (5%, +50%). Stop a 2.5% en contra (nivel del Límite 2).</li><li><b>Orden Límite 2</b> a 2.5% en contra, objetivo <b>TP1</b> (2.5%, +25%). Stop en el nivel del Límite 3.</li><li><b>Orden Límite 3</b> a 5% en contra, objetivo el <b>Límite 1</b>. Stop a 2.5% más allá.</li><li>A mitad de camino de cada objetivo: parcial y stop a precio de entrada. Una señal contraria lo cancela todo y abre el otro lado.</li></ol>
    <h4>Ajustes</h4><p>Pasa el cursor por cualquier parte del indicador (la línea amarilla, una EMA, una línea de gestión o una etiqueta), haz clic y arriba sale su barra; el <b>engranaje</b> abre <b>Inputs</b> y <b>Style</b> con todos los parámetros. La <b>campana</b> te avisa con sonido y notificación del navegador en cada señal confirmada.</p>
    <div class="stb-modal-dis">Esto no es asesoría financiera y no garantiza ningún beneficio. Operar con apalancamiento puede hacerte perder todo tu capital. Cada decisión es tuya.</div>`
  : `
    <p><b style="color:#eef4fb">S Trend Bot</b> is a trend-following system: a yellow line, the <b>trend threshold</b> (SuperTrend with ATR 2 and multiplier 19), tracks price. A wick through it means nothing. When a candle <b>closes on the other side</b> the cycle flips and <b>BUY</b> or <b>SELL</b> appears on the chart; the <b>alert</b> fires when the <b>next</b> candle opens and closes on the other side too.</p>
    <h4>When to use it</h4><p>Tuned to trade on <b>5m to 15m</b>. On other timeframes the signals lose reliability; the analyst reminds you.</p>
    <h4>Three entries, two targets (${lev}x isolated)</h4>
    <ol><li><b>Limit Order 1</b> at market on the signal, target <b>TP2</b> (5%, +50%). Stop 2.5% against (the Limit 2 level).</li><li><b>Limit Order 2</b> 2.5% against, target <b>TP1</b> (2.5%, +25%). Stop at the Limit 3 level.</li><li><b>Limit Order 3</b> 5% against, target <b>Limit 1</b>. Stop 2.5% beyond.</li><li>Halfway to each target: partial and stop to breakeven. An opposite signal cancels everything and opens the other side.</li></ol>
    <h4>Settings</h4><p>Hover any part of the indicator (the yellow line, an EMA, a management line or a label), click and its bar appears on top; the <b>gear</b> opens <b>Inputs</b> and <b>Style</b> with every parameter. The <b>bell</b> notifies you with sound and a browser notification on each confirmed signal.</p>
    <div class="stb-modal-dis">This is not financial advice and guarantees no profit. Trading with leverage can cost you all of your capital. Every decision is yours.</div>`;
  const ov = document.createElement('div'); ov.className = 'stb-modal'; ov.id = 'stb-modal';
  ov.innerHTML = `<div class="stb-modal-box"><div class="stb-modal-h"><b>S Trend Bot · ${es ? 'cómo funciona' : 'how it works'}</b><button class="stb-modal-x" id="stb-modal-x">✕</button></div><div class="stb-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov);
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
function precisionDe(p) { const a = Math.abs(p); if (a >= 1000) return { p: 2, m: 0.01 }; if (a >= 100) return { p: 2, m: 0.01 }; if (a >= 10) return { p: 3, m: 0.001 }; if (a >= 1) return { p: 5, m: 0.00001 }; if (a >= 0.1) return { p: 5, m: 0.00001 }; if (a >= 0.01) return { p: 6, m: 0.000001 }; return { p: 8, m: 0.00000001 }; }
function fmtPrecio(p) { const d = precisionDe(p).p; return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; const d = precisionDe(v[v.length - 1].close); S._tick = d.m; try { S.serie.applyOptions({ priceFormat: { type: 'price', precision: d.p, minMove: d.m } }); } catch (_) {} }

/* ═══════════════ hook de estrategia + analista ═══════════════ */
let _dibEstrategia = null;
function registrarEstrategia(fn) { _dibEstrategia = fn; }
function analista(data) { if (data && (data.es || data.en)) S._anData = data; renderAnalista(); }
function _esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
function _pasosHtml(r) { let h = ''; if (r.steps && r.steps.length) h += '<ol class="stb-an-steps">' + r.steps.map((s) => '<li>' + _esc(s) + '</li>').join('') + '</ol>'; if (r.risk) h += '<p class="stb-an-risk">' + _esc(r.risk) + '</p>'; return h; }
function _escribirAnalista(t, r) {
  try { clearInterval(S._anTyp); } catch (_) {}
  const lead = r.lead || ''; t.innerHTML = '<p class="stb-an-lead"></p>'; const p = t.querySelector('.stb-an-lead'); let i = 0;
  S._anTyp = setInterval(() => { if (!p || !p.isConnected) { try { clearInterval(S._anTyp); } catch (_) {} return; } i += 2; p.textContent = lead.slice(0, i); if (i >= lead.length) { try { clearInterval(S._anTyp); } catch (_) {} p.textContent = lead; t.insertAdjacentHTML('beforeend', _pasosHtml(r)); } }, 16);   // si el texto se volvió a pintar, no duplicar los pasos
}
function renderAnalista(opts) {
  const L = (S.lang === 'en') ? 'en' : 'es', d = S._anData;
  const v = $('stb-an-verdict'), t = $('stb-an-text');
  if (d && d[L]) { const r = d[L]; const cambio = S._anV !== (L + '|' + (r.v || '')); S._anV = L + '|' + (r.v || '');
    if (v) { v.textContent = r.v || ''; v.style.color = /BULL|ALCISTA|BUY/.test(r.v || '') && !/BEAR|BAJISTA/.test(r.v || '') ? '#2ee86a' : /BEAR|BAJISTA|SELL/.test(r.v || '') ? '#ff5b6e' : ''; }
    if (t) { if ((opts && opts.typ) || cambio) _escribirAnalista(t, r); else t.innerHTML = (r.lead ? '<p class="stb-an-lead">' + _esc(r.lead) + '</p>' : '') + _pasosHtml(r); } }
  const sub = $('stb-an-sub'); if (sub) sub.textContent = (L === 'en') ? 'Support only · not financial advice' : 'Solo apoyo · no es asesoría financiera';
  const dis = $('stb-an-dis'); if (dis) dis.textContent = (L === 'en') ? 'This is not financial advice. The analyst only helps you follow the system correctly and guarantees no result.' : 'Esto no es asesoría financiera. El analista solo te acompaña para seguir bien el sistema; no garantiza ningún resultado.';
  const lb = $('stb-an-lang'); if (lb) lb.textContent = (L === 'en') ? 'ES' : 'EN';
  const mb = $('stb-showme'); if (mb) mb.textContent = (L === 'en') ? 'Show me the entry' : 'Señálame la entrada';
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
function rafLoop() {
  S._raf = requestAnimationFrame(rafLoop);
  dibujarCruz();
  if (S.barra) { const gb = geoBar(); if (gb) { try { S.barra.redibujar(gb, S.velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })), S.activo.s); } catch (_) {} } }
  const fx = $('stb-fx'), wrap = $('stb-cvwrap'); if (!fx || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (_dibEstrategia) { try { _dibEstrategia(g, W, H, S); } catch (_) {} }
  if (S.showMe) { try { dibujarFlechaEntrada(g, W, H); } catch (_) {} }
  renderPanel();
}

/* ═══════════════ datos (clon de Sweep: velas reales SIN HUECOS, stream en vivo) ═══════════════ */
function fijarVelaViva(c) {
  if (!(c && c.close > 0) || !S.serie) return;
  const d = { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close };
  if (S.bot.in.chromatic && S._ST) { const t = S._ST.trend === -1 ? S.bot.st.barDn : S.bot.st.barUp; d.color = t; d.wickColor = t; d.borderColor = t; }
  try { S.serie.update(d); } catch (_) {}
}
async function cargar(soft) {
  const gen = ++S._gen;
  try {
    const rv = await D.velas(simboloDato(S.activo), S.tf, 1000, true);   // 1000 velas: así la EMA 700 tiene datos
    if (gen !== S._gen || !S.serie) return;
    const velas = (rv && rv.velas) || [];
    if (!velas.length) { const sp = $('stb-spin'); if (sp) { sp.textContent = S.lang === 'es' ? 'Datos no disponibles ahora mismo. Reintentando…' : 'Market data unavailable right now. Retrying…'; sp.style.display = 'grid'; } if (!S._timer) S._timer = setInterval(() => cargar(true), 20000); return; }
    const limpias = conectarVelas(saneaVelas(velas));
    const wsVivo = !!S._ws && (Date.now() - (S._wsTickAt || 0)) < 60000;
    if (soft && S.velas.length && wsVivo) { const prev = S.velas, restLastT = limpias[limpias.length - 1].time, wsLastT = prev[prev.length - 1].time; if (restLastT <= wsLastT) { S._fetchAt = Date.now(); try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} pintarPrecio(); return; } }
    if (soft && S.velas.length) {
      const prev = S.velas, lastT = prev[prev.length - 1].time, finalT = limpias[limpias.length - 1].time;
      for (const c of limpias) { if (c.time < lastT) continue; if (!wsVivo && c.time === finalT) fijarVelaViva(c); else { try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {} } }
      S.velas = limpias;
    } else {
      S.velas = limpias; aplicarPrecision(limpias);
      S.serie.setData(limpias.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
      if (!S._vistaSet) { vistaDefecto(); S._vistaSet = true; }
    }
    S._fetchAt = Date.now();
    try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {}
    pintarPrecio();
    const sp = $('stb-spin'); if (sp) sp.style.display = 'none';
    sincronizarStream();
    if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
  } catch (_) {
    const sp = $('stb-spin'); if (sp) { sp.textContent = S.lang === 'es' ? 'Datos no disponibles ahora mismo. Reintentando…' : 'Market data unavailable right now. Retrying…'; sp.style.display = 'grid'; }
    if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
  }
}
function vistaDefecto() { try { const n = S.velas.length; if (n > 3 && S.chart) S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 160), to: n + 3 }); } catch (_) {} }
function saneaVelas(v) { if (!Array.isArray(v) || !v.length) return v || []; const m = new Map(); for (const c of v) { if (!c || c.time == null || !(c.close > 0)) continue; m.set(c.time, c); } return Array.from(m.values()).sort((a, b) => a.time - b.time); }
/* GRÁFICA SIN HUECOS (igual que Sweep): la vela N abre EXACTAMENTE donde cerró la N-1. Solo la apertura; high/low/close reales. */
function conectarVelas(v) { if (!Array.isArray(v) || v.length < 2) return v || []; for (let i = 1; i < v.length; i++) { const o = v[i - 1].close, c = v[i]; if (!(o > 0) || !c) continue; v[i] = { ...c, open: o, high: Math.max(c.high, o), low: Math.min(c.low, o) }; } return v; }
const BINANCE_IV = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h', '4h': '4h' };
function cerrarStream() { try { if (S._ws) S._ws.cerrar(); } catch (_) {} S._ws = null; S._wsKey = ''; S._wsTickAt = 0; }
function sincronizarStream() {
  const iv = BINANCE_IV[S.tf], key = iv ? (S.activo.s + '|' + iv) : '';
  if (!key) { cerrarStream(); return; }
  if (S._wsKey === key && S._ws) return;
  cerrarStream(); S._wsKey = key;
  try {
    S._ws = streamVelas(S.activo.s, iv, (k) => {
      if (!S.serie || S._wsKey !== key) return;
      S._wsTickAt = Date.now();
      const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c };
      if (!(c.close > 0)) return;
      const v = S.velas, last = v[v.length - 1];
      if (last && c.time === last.time) { c.open = last.open; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); v[v.length - 1] = c; }
      else if (!last || c.time > last.time) { if (last) { c.open = last.close; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); } v.push(c); if (v.length > 1500) v.shift(); S._fetchAt = Date.now(); }
      fijarVelaViva(c); pintarPrecio();
    });
  } catch (_) { S._ws = null; S._wsKey = ''; }
}
const HRS_TF = { '1m': 1 / 60, '2m': 1 / 30, '3m': 0.05, '5m': 1 / 12, '10m': 1 / 6, '15m': 0.25, '30m': 0.5, '45m': 0.75, '1h': 1, '2h': 2, '3h': 3, '4h': 4 };
function pintarPrecio() {
  const v = S.velas; if (!v || !v.length) return;
  const last = v[v.length - 1], px = $('stb-px'), chg = $('stb-chg');
  if (px) px.textContent = fmtPrecio(last.close);
  const back = Math.max(1, Math.round(24 / (HRS_TF[S.tf] || 1))), ref = v[Math.max(0, v.length - 1 - back)], d = (ref && ref.open) ? (last.close / ref.open - 1) * 100 : 0;
  if (chg) { chg.textContent = (d >= 0 ? '+' : '') + d.toFixed(2) + '%'; chg.style.color = d >= 0 ? '#2ee86a' : '#ff5b6e'; }
}

/* ═══════════════ selector (el compartido) + temporalidades ═══════════════ */
function pintarCoin() { const cr = S.activo, cic = $('stb-cripto-ic'), cn = $('stb-cripto-nm'); if (cn) cn.textContent = parLabel(cr); if (cic) { cic.dataset.cg = cr.cg || ''; cic.dataset.ico = cr.ico || ''; try { pintarLogoPar(cic); } catch (_) {} } }
function reiniciarSimbolo() { S.velas = []; S._vistaSet = false; S._ST = null; S._tr = null; S.showMe = null; S._smAnim = null; try { cerrarBarraInd(); } catch (_) {} cerrarStream(); limpiarST(); try { EST.resetSenal(); } catch (_) {} pintarCoin(); pintarTfs(); renderPanel(true); const sp = $('stb-spin'); if (sp) sp.style.display = 'grid'; cargar(); }
function elegir(par) { if (!par) return; const obj = { id: par.id, s: par.s, n: par.n, grupo: 'cripto', ico: par.ico || '', cg: par.cg || '', logo: par.logo }; S.slotCri = obj; S.activo = obj; reiniciarSimbolo(); }
function pintarTfs() { const el = $('stb-tfsel-n'); if (el) el.textContent = (TFS.find((t) => t.id === S.tf) || TFS[3]).n; }
let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTfs(ancla) {
  cerrarMenu();
  const m = document.createElement('div'); m.className = 'stb-tfmenu-wrap'; _menu = m;
  m.innerHTML = `<div class="stb-tfmenu">` + TFS.map((t) => `<button class="stb-tfi ${t.id === S.tf ? 'on' : ''} ${(t.id === '5m' || t.id === '10m' || t.id === '15m') ? 'best' : ''}" data-tf="${t.id}" title="${(t.id === '5m' || t.id === '10m' || t.id === '15m') ? 'Recommended' : ''}">${t.n}</button>`).join('') + `</div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 210;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { S.tf = b.dataset.tf; cerrarMenu(); reiniciarSimbolo(); });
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
  const es = (S.lang === 'es'), par = parLabel(S.activo), tf = (TFS.find((t) => t.id === S.tf) || {}).n || S.tf, L = sg.side === 'long', f = EST.fmt, lev = S.bot.in.lev || 10;
  const title = es ? (par + ' · ' + (L ? 'BUY' : 'SELL') + ' (' + tf + ')') : (par + ' · ' + (L ? 'BUY' : 'SELL') + ' (' + tf + ')');
  const lead = es ? ((L ? 'BUY' : 'SELL') + ' confirmada') : ((L ? 'BUY' : 'SELL') + ' confirmed');
  const body = es
    ? ('La segunda vela cerró entera ' + (L ? 'por encima' : 'por debajo') + ' del umbral. Límite 1 a mercado en ' + f(sg.entry) + ' (→ TP2 ' + f(sg.tp2) + '). Límite 2 en ' + f(sg.lo2) + ' (→ TP1 ' + f(sg.tp1) + '). Límite 3 en ' + f(sg.lo3) + ' (→ Límite 1; stop ' + f(sg.sl3) + '). Cada entrada con stop a 2.5%; parciales a mitad de camino y stop a la entrada. ' + lev + 'x aislado.')
    : ('The second candle closed fully ' + (L ? 'above' : 'below') + ' the threshold. Limit 1 at market at ' + f(sg.entry) + ' (→ TP2 ' + f(sg.tp2) + '). Limit 2 at ' + f(sg.lo2) + ' (→ TP1 ' + f(sg.tp1) + '). Limit 3 at ' + f(sg.lo3) + ' (→ Limit 1; stop ' + f(sg.sl3) + '). Each entry with a 2.5% stop; partials halfway and stop to entry. ' + lev + 'x isolated.');
  const ok = (S.tf === '5m' || S.tf === '10m' || S.tf === '15m');
  const sess = ok ? (es ? 'Estás en la temporalidad ideal del sistema (5m a 15m).' : 'You are on the system\'s ideal timeframe (5m to 15m).') : (es ? 'Ojo: estás fuera de 5m a 15m; fuera de ese rango la señal pierde fiabilidad.' : 'Heads up: you are outside 5m to 15m; beyond that range the signal loses reliability.');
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
  .stb-alert-badge{display:inline-block;font:800 10px 'Saira Condensed',sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#06110b;background:#E8B84B;padding:2px 8px;border-radius:999px;margin-bottom:5px}
  .stb-alert-short .stb-alert-badge{background:#ff5b6e;color:#1a0608}
  .stb-alert-long .stb-alert-badge{background:#2ee86a;color:#04120a}
  .stb-alert-ti{font:800 14px 'Saira Condensed',sans-serif;letter-spacing:.02em;color:#fff;margin-bottom:3px}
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
  g.save(); g.font = '600 ' + Math.round(11 * esc) + 'px "Saira Condensed",sans-serif';
  const pad = 10 * esc, lh = 22 * esc, w = Math.max(188 * esc, Math.max(...rows.map((r) => g.measureText(r.a).width + g.measureText(r.b).width)) + pad * 3), h = rows.length * lh + 2;
  const right = parseFloat(el.style.right || '70') * esc, x = W - right - w, y = H - 40 * esc - h;
  g.fillStyle = 'rgba(19,23,34,.9)'; g.strokeStyle = '#75036c'; g.lineWidth = 1; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 9 * esc) : g.rect(x, y, w, h); g.fill(); g.stroke();
  rows.forEach((r, i) => { const yy = y + i * lh + lh / 2 + 1; if (i) { g.strokeStyle = 'rgba(117,3,108,.45)'; g.beginPath(); g.moveTo(x, y + i * lh); g.lineTo(x + w, y + i * lh); g.stroke(); }
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = r.cls.indexOf('tp') === 0 ? '#11ff00' : r.cls.indexOf('tr') === 0 ? '#00ccff' : r.cls.indexOf('none') === 0 ? '#8b95a1' : '#fff'; g.fillText(r.a, x + pad, yy);
    g.textAlign = 'right'; g.font = '700 ' + Math.round(11.5 * esc) + 'px "IBM Plex Mono",monospace'; g.fillStyle = r.cls.indexOf('tp') === 0 ? '#11ff00' : r.cb === 'bull' ? '#01fc09' : r.cb === 'bear' ? '#ff0202' : r.cls.indexOf('none') === 0 ? '#8b95a1' : '#fbff00'; g.fillText(r.b, x + w - pad, yy); g.font = '600 ' + Math.round(11 * esc) + 'px "Saira Condensed",sans-serif'; });
  g.restore();
}
async function exportar() {
  if (!S.chart || !S.serie) return;
  const base = _lienzoCompleto(); if (!base) return;
  const W = base.width, H = base.height, esc = Math.max(1, W / (($('stb-cvwrap') || {}).clientWidth || W)), top = Math.max(56, Math.round(H * 0.085)), sym = S.activo.id || '';
  const imgCoin = await _cargarLogoActivo(), imgWm = await imgLista(BRAND_IMG);
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top); g.fillStyle = '#0b1118'; g.fillRect(0, 0, W, top); g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  const r = 15, cx = 20 + r, cy = Math.round(top * 0.47);
  if (imgCoin && imgCoin.width) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.closePath(); g.clip(); g.fillStyle = '#0b1118'; g.fill(); try { g.drawImage(imgCoin, cx - r, cy - r, r * 2, r * 2); } catch (_) {} g.restore(); }
  else { g.fillStyle = '#232b36'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#c9d1d9'; g.font = '800 14px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((sym || '?')[0], cx, cy + 1); g.textBaseline = 'alphabetic'; }
  const tx = cx + r + 12; g.textAlign = 'left';
  g.font = '800 18px "Saira Condensed",sans-serif'; g.fillStyle = '#eaecef'; g.fillText(parLabel(S.activo), tx, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText(String((TFS.find((t) => t.id === S.tf) || {}).n || S.tf).toUpperCase() + '  ·  ' + new Date().toLocaleString('en-US'), tx, cy + 15);
  g.textAlign = 'right'; g.font = '800 15px "Saira Condensed",sans-serif'; g.fillStyle = '#E8B84B'; g.fillText('S Trend Bot', W - 18, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText('decfreedom.com', W - 18, cy + 15);
  try { g.drawImage(base, 0, top); } catch (_) {}
  try { g.save(); g.translate(0, top); _pintarPanelEn(g, W, H, esc); g.restore(); } catch (_) {}
  if (imgWm) { const wmH = 24, wmW = imgWm.naturalWidth * (wmH / imgWm.naturalHeight); g.save(); g.globalAlpha = .82; g.drawImage(imgWm, 18, out.height - wmH - 30, wmW, wmH); g.restore(); }
  try { const a = document.createElement('a'); a.download = 'DecFreedom-STrendBot-' + sym + '-' + S.tf + '.png'; a.href = out.toDataURL('image/png'); a.click(); } catch (_) {}
}

function onResize() {}

export { S };
