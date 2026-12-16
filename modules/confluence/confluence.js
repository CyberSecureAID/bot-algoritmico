/* confluence.js · Confluence — sección de Análisis.
 *
 * Una sola gráfica grande. Los TRES indicadores de confluencia (MACD, RSI, Estocástico por defecto) van en
 * TRES TARJETAS flotantes a la DERECHA, sobre la gráfica, separadas del precio por una LÍNEA DIVISORIA
 * punteada, animada e iluminada (estilo Liquidity Pulse): las velas no pasan por detrás de las tarjetas. El
 * eje de precios queda a la derecha de las tarjetas (no es el divisor). El usuario intercambia cualquiera de
 * las tres por cualquiera de los 50 indicadores y las configura. El analista lee la confluencia y canta la
 * entrada. Reutiliza todo lo aprobado: lightweight-charts, cruceta uniforme, barra de dibujo, la librería de
 * indicadores, stream de Trading Demo, Spot/posiciones por orden.js, y export con logo + Entry/Stop/TP.
 */
import { pintarCruceta } from '../../assets/js/niveles/cruceta.js?v=1';
import { abrirSelectorPares, parDe, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=2';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=34';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import { streamVelas, logos as cargarLogos } from '../trading-demo/datos.js?v=3';
import { INDICADORES, calcular, cfgInicial, nombreInd } from '../indicadores/libreria.js?v=7';
import { abrirBarraInd } from '../indicadores/ui.js?v=8';
import { montarCapaInd } from '../indicadores/capa.js?v=11';
import { buscarInd, leerConfluencia } from './indicadores.js?v=2';

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const AVATAR = new URL('../../assets/img/jesus-avatar.webp', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;

const TFS = [{ id: '1m', n: '1m' }, { id: '2m', n: '2m' }, { id: '5m', n: '5m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' }, { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '4h', n: '4H' }, { id: '6h', n: '6H' }, { id: '12h', n: '12H' }, { id: '1d', n: '1D' }, { id: '1w', n: '1W' }];
// 2m no existe en Binance: se arma agrupando velas de 1m de 2 en 2 (REST y streaming).
const TF_SYN = { '2m': { base: '1m', factor: 2, baseSeg: 60 } };
const BTC = { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', ico: '', cg: 'bitcoin' };
const MIRROR = 'https://api.binance.com/api/v3';
const RR = 1.5;
const DEF_OSC = ['macd', 'rsi', 'stoch'];
const COMBOS = [
  { ids: ['macd', 'rsi', 'stoch'], es: 'El trío clásico: tendencia (MACD), fuerza (RSI) y timing (Estocástico). Equilibrado para casi todo.', en: 'The classic trio: trend (MACD), strength (RSI) and timing (Stochastic). Balanced for almost anything.' },
  { ids: ['macd', 'rsi', 'adx'], es: 'MACD y RSI para la señal, ADX para confirmar que la tendencia tiene fuerza real antes de entrar.', en: 'MACD and RSI for the signal, ADX to confirm the trend has real strength before entering.' },
  { ids: ['stochrsi', 'macd', 'cci'], es: 'Muy sensible: Stoch RSI y CCI cazan giros tempranos, MACD confirma la dirección.', en: 'Very sensitive: Stoch RSI and CCI catch early turns, MACD confirms direction.' },
  { ids: ['rsi', 'mfi', 'cci'], es: 'Fuerza más dinero: RSI con MFI (volumen) y CCI para los extremos.', en: 'Strength plus money: RSI with MFI (volume) and CCI for extremes.' },
  { ids: ['macd', 'stoch', 'willr'], es: 'Timing fino para scalping: Estocástico y Williams %R marcan extremos, MACD la dirección.', en: 'Sharp timing for scalping: Stochastic and Williams %R mark extremes, MACD the direction.' },
  { ids: ['rsi', 'adx', 'ao'], es: 'Tendencia con momentum: ADX mide fuerza, Awesome el impulso, RSI el agotamiento.', en: 'Trend with momentum: ADX measures strength, Awesome the impulse, RSI exhaustion.' },
  { ids: ['cci', 'stoch', 'mom'], es: 'Agresivo: CCI, Estocástico y Momentum para mercados rápidos y rangos.', en: 'Aggressive: CCI, Stochastic and Momentum for fast markets and ranges.' },
  { ids: ['macd', 'cmf', 'rsi'], es: 'MACD y RSI con Chaikin Money Flow: confirma que el dinero acompaña el movimiento.', en: 'MACD and RSI with Chaikin Money Flow: confirms money backs the move.' },
  { ids: ['uo', 'rsi', 'macd'], es: 'Ultimate Oscillator reduce falsas señales; RSI y MACD confirman.', en: 'Ultimate Oscillator cuts false signals; RSI and MACD confirm.' },
  { ids: ['ppo', 'stoch', 'adx'], es: 'PPO (MACD en %) para comparar entre monedas, con Estocástico y ADX.', en: 'PPO (MACD in %) to compare across coins, with Stochastic and ADX.' },
  { ids: ['fisher', 'rsi', 'macd'], es: 'Fisher Transform afila los giros; RSI y MACD filtran el ruido.', en: 'Fisher Transform sharpens turns; RSI and MACD filter the noise.' },
  { ids: ['stochrsi', 'mfi', 'macd'], es: 'Giros tempranos con volumen: Stoch RSI y MFI, confirmados por MACD.', en: 'Early turns with volume: Stoch RSI and MFI, confirmed by MACD.' }
];
const C = { bull: '#01fe0a', bear: '#ff0000', l1: '#3ea6ff', l2: '#ff9d3b', l3: '#b06cff', ref: 'rgba(255,255,255,.26)', ob: '#ff2a2a', os: '#01fe0a' };

const S = {
  activo: Object.assign({}, BTC), tf: '15m', velas: [], chart: null, serie: null, LC: null, barra: null, capa: null,
  _cursor: null, _raf: null, _loadGen: 0, _vistaSet: false, _histLoading: false, _hayMas: true, _stream: null, _streamKey: '',
  _eDispC: null, _eDispH: null, _eDispL: null, _eTarget: null, _eRaf: null, lang: 'en', logos: {}, heikin: false,
  slots: [], conf: null, _comboIx: 0,
  _anKey: '', _anFull: '', _anShown: 0, _anTimer: null
};

function nuevoSlot(id) { const def = buscarInd(id) || buscarInd('rsi'); return { def, cfg: cfgInicial(def) }; }
function resetSlots(ids) { S.slots = (ids || DEF_OSC).map(nuevoSlot); }

/* ════════════ estilos ════════════ */
function estilos() {
  if ($('cf-css')) return;
  if (!document.getElementById('cf-font')) { const l = document.createElement('link'); l.id = 'cf-font'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600;700&display=swap'; document.head.appendChild(l); }
  const s = document.createElement('style'); s.id = 'cf-css';
  s.textContent = `
  #cf-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .cf-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #1b222c;flex:0 0 auto;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  .cf-top::-webkit-scrollbar{display:none}
  .cf-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',sans-serif;cursor:pointer;flex:0 0 auto}
  .cf-back:hover{color:#E8B84B;border-color:#C9A84B}
  .cf-sep{width:1px;height:22px;background:#232c38;flex:0 0 auto}
  .cf-sel{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto}
  .cf-sel:hover{border-color:#C9A84B}
  .cf-logo{width:22px;height:22px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;flex:0 0 auto;font-size:11px;line-height:22px;text-align:center;color:#cfd8e3}
  .cf-chev{opacity:.7;display:inline-flex}
  .cf-px{display:inline-flex;align-items:baseline;gap:8px;flex:0 0 auto;margin-left:2px}
  .cf-px b{font:800 16px 'IBM Plex Mono',monospace;color:#eef4fb}.cf-px i{font:700 12px 'IBM Plex Mono',monospace;font-style:normal}
  .cf-up{color:#01fe0a}.cf-dn{color:#ff4d5e}
  .cf-spacer{flex:1 1 auto}
  .cf-topver{font:800 20px 'Chakra Petch',sans-serif;letter-spacing:.05em;padding:0 10px;text-transform:uppercase;white-space:nowrap;flex:0 0 auto;color:#8b96a3;line-height:34px}
  .cf-topver.bull{color:#01fe0a;text-shadow:0 0 7px rgba(1,254,10,.55),0 0 14px rgba(1,254,10,.25)}
  .cf-topver.bear{color:#ff0000;text-shadow:0 0 7px rgba(255,0,0,.55),0 0 14px rgba(255,0,0,.25)}
  .cf-verbox{display:flex;align-items:center;gap:8px;flex:0 0 auto;padding:0 4px 0 10px}
  .cf-verbox .cf-topver{padding:0}
  .cf-vercount{font:700 11px 'IBM Plex Mono',monospace;color:#c7d0da;background:#12161c;border:1px solid #2b3139;border-radius:8px;padding:5px 9px;line-height:1;white-space:nowrap;letter-spacing:.02em}
  .cf-ico{width:34px;height:34px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;cursor:pointer;display:grid;place-items:center;flex:0 0 auto;font:800 14px 'IBM Plex Mono',monospace}
  .cf-ico:hover{color:#fff;border-color:#C9A84B}.cf-ico.on{color:#C9A84B;border-color:rgba(201,168,75,.55)}
  .cf-anbtn{border-radius:50%;overflow:hidden;padding:0}.cf-anbtn img{width:100%;height:100%;object-fit:cover;border-radius:50%}
  .cf-stage{flex:1 1 auto;display:flex;min-height:0}
  .cf-main{flex:1 1 auto;min-width:0;position:relative;display:flex;flex-direction:column}
  .cf-cvwrap{flex:1 1 auto;min-height:0;position:relative;cursor:crosshair}
  .cf-cvwrap.ns{cursor:ns-resize}.cf-cvwrap.ew{cursor:ew-resize}.cf-cvwrap.copiar{cursor:pointer}
  .cf-cv{position:absolute;inset:0;z-index:1;cursor:inherit}.cf-cv canvas{cursor:inherit}
  .cf-fx{position:absolute;inset:0;pointer-events:none;z-index:4}
  /* línea divisoria punteada, animada e iluminada (estilo Liquidity Pulse) */
  .cf-divline{position:absolute;width:2px;z-index:5;pointer-events:none;background:repeating-linear-gradient(180deg,#E8B84B 0 6px,transparent 6px 13px);background-size:2px 13px;animation:cfDash .7s linear infinite;box-shadow:0 0 8px rgba(232,184,75,.75),0 0 18px rgba(232,184,75,.4)}
  @keyframes cfDash{to{background-position:0 13px}}
  /* panel OPACO de las 3 tarjetas: la gráfica no pasa por detrás */
  .cf-oscwrap{position:absolute;z-index:5;display:flex;flex-direction:column;gap:7px;padding:7px;box-sizing:border-box;background:#05070a;overflow:hidden}
  .cf-osc{flex:1 1 0;min-height:0;position:relative;border-radius:13px;overflow:hidden;background:linear-gradient(180deg,#0e141c,#0a0e14);border:1px solid rgba(255,255,255,.1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 4px 14px rgba(0,0,0,.4);transition:transform .16s ease,border-color .16s ease}
  .cf-osc:hover{transform:scale(1.02);border-color:rgba(201,168,75,.5);z-index:3}
  .cf-osc canvas{position:absolute;inset:0;width:100%;height:100%}
  .cf-osc-h{position:absolute;left:0;top:0;right:0;z-index:2;display:flex;align-items:center;gap:7px;padding:6px 8px;pointer-events:none}
  .cf-osc-nm{font:700 11px 'Chakra Petch',sans-serif;letter-spacing:.02em;text-shadow:0 0 10px rgba(0,0,0,.9)}
  .cf-osc-val{font:700 11px 'IBM Plex Mono',monospace;color:#cfd8e3}
  .cf-osc-sp{flex:1 1 auto}
  .cf-osc-b{width:23px;height:23px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:rgba(10,14,20,.85);color:#aeb9c6;cursor:pointer;display:grid;place-items:center;pointer-events:auto;padding:0}
  .cf-osc-b:hover{color:#E8B84B;border-color:rgba(232,184,75,.55)}.cf-osc-b svg{width:13px;height:13px}
  .cf-spin{position:absolute;inset:0;display:none;place-items:center;z-index:7;background:rgba(5,7,10,.4)}
  .cf-spin i{width:34px;height:34px;border-radius:50%;border:3px solid #2b3139;border-top-color:#E8B84B;animation:cfsp 1s linear infinite;display:block}
  @keyframes cfsp{to{transform:rotate(1turn)}}
  .cf-hist{position:absolute;left:33%;top:12px;transform:translateX(-50%);z-index:8;background:rgba(13,17,24,.9);border:1px solid #2b3139;border-radius:999px;padding:5px 12px;font:600 11px 'Plus Jakarta Sans';color:#cdd7e2;display:none}
  .cf-cross{position:absolute;inset:0;pointer-events:none;z-index:6}
  .cf-wm{position:absolute;left:56px;bottom:30px;z-index:2;opacity:.72;pointer-events:none}.cf-wm img{height:40px;width:auto;display:block;filter:drop-shadow(0 2px 6px rgba(0,0,0,.85))}
  .cf-goright{position:absolute;right:12px;bottom:30px;z-index:8;width:30px;height:30px;border-radius:50%;border:1px solid #2b3139;background:rgba(13,17,24,.92);color:#aeb9c6;cursor:pointer;display:none;place-items:center}
  .cf-goright:hover{color:#E8B84B;border-color:rgba(232,184,75,.55)}.cf-goright svg{width:15px;height:15px}
  .cf-side{flex:0 0 auto;width:252px;border-left:1px solid #1b222c;display:flex;flex-direction:column;min-height:0;background:#070a0e}
  .cf-side.hidden{display:none}
  .cf-an-top{display:flex;align-items:center;gap:10px;padding:14px 14px 8px}
  .cf-an-top img{width:42px;height:42px;border-radius:50%;object-fit:cover;border:1px solid #2b3139}
  .cf-an-top b{font:800 15px 'Chakra Petch',sans-serif;color:#eef4fb;display:block}
  .cf-an-top span{font:600 11px 'Plus Jakarta Sans';color:#7d8794}
  .cf-an-id{flex:1 1 auto;min-width:0}
  .cf-lang{flex:0 0 auto;width:40px;height:28px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#E8B84B;font:800 12px 'Chakra Petch',sans-serif;cursor:pointer}
  .cf-an-btns{padding:8px 14px 2px;display:flex;flex-direction:column;gap:7px}
  .cf-an-act{height:38px;border-radius:9px;border:1px solid #C9A84B;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 12.5px 'Plus Jakarta Sans',sans-serif;letter-spacing:.03em;cursor:pointer;box-shadow:0 2px 7px rgba(0,0,0,.28),inset 0 1px 0 rgba(255,255,255,.4)}
  .cf-an-act:hover{filter:brightness(1.07)}
  .cf-an-act.ghost{background:#12161c;color:#E8B84B;border-color:#2b3139;box-shadow:none}
  .cf-an-act.ghost:hover{border-color:#C9A84B;filter:none}
  .cf-an-count{padding:6px 14px 2px;font:700 11px 'IBM Plex Mono',monospace;color:#7d8794}
  .cf-an-text{padding:6px 14px 10px;font:500 13.5px 'Plus Jakarta Sans';line-height:1.55;color:#c4ccd4;overflow:auto;flex:1 1 auto;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .cf-an-text::-webkit-scrollbar{width:8px}.cf-an-text::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .cf-an-text .cf-cur{color:#E8B84B}
  .cf-an-dis{padding:8px 14px 14px;font:600 10px 'Plus Jakarta Sans';color:#6b7580;border-top:1px solid #1b222c}
  .cf-menu-wrap{position:fixed;z-index:4200;background:#0d1117;border:1px solid #2b3139;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .cf-menu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:210px}
  .cf-mi{height:30px;border-radius:7px;border:1px solid #232c38;background:#12161c;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer;padding:0 10px}
  .cf-mi:hover{border-color:#3a4654;color:#eaf0f6}.cf-mi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .cf-pick{position:fixed;inset:0;z-index:10040;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .cf-pick-bx{width:min(560px,100%);max-height:84vh;display:flex;flex-direction:column;background:#0b0f15;border:1px solid #2b3139;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);overflow:hidden}
  .cf-pick-h{display:flex;align-items:center;gap:10px;padding:13px 16px;border-bottom:1px solid #1b222c}
  .cf-pick-h b{font:800 15px 'Chakra Petch',sans-serif;color:#E8B84B;flex:1}
  .cf-pick-h input{height:32px;border-radius:8px;border:1px solid #2b3139;background:#0d1219;color:#eaf0f6;padding:0 10px;font:600 12px 'Plus Jakarta Sans';outline:none;width:160px}
  .cf-pick-x{width:30px;height:30px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;cursor:pointer}
  .cf-pick-list{padding:10px;overflow:auto;display:grid;grid-template-columns:repeat(2,1fr);gap:6px;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .cf-pick-list::-webkit-scrollbar{width:8px}.cf-pick-list::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px}
  .cf-pi{display:flex;align-items:center;gap:8px;height:38px;padding:0 10px;border-radius:9px;border:1px solid #232c38;background:#12161c;color:#cdd7e2;cursor:pointer;font:700 12px 'Plus Jakarta Sans';text-align:left}
  .cf-pi:hover{border-color:#C9A84B;color:#fff}.cf-pi.on{border-color:#c79426;background:rgba(232,184,75,.12)}
  .cf-pi i{width:10px;height:10px;border-radius:3px;flex:0 0 auto}.cf-pi .g{font:600 10px 'IBM Plex Mono',monospace;color:#6b7580;margin-left:auto}
  .cf-modal{position:fixed;inset:0;z-index:10050;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .cf-modal-box{width:min(600px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #2b3139;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .cf-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #1b222c;position:sticky;top:0;background:#0b0f15}
  .cf-modal-h b{font:800 17px 'Chakra Petch',sans-serif;color:#E8B84B;flex:1}
  .cf-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;cursor:pointer}
  .cf-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Plus Jakarta Sans';line-height:1.55}
  .cf-modal-b h4{margin:14px 0 7px;font:800 12px 'Chakra Petch',sans-serif;color:#eef4fb;letter-spacing:.04em;text-transform:uppercase}.cf-modal-b p{margin:0 0 10px}
  .cf-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Plus Jakarta Sans';line-height:1.5}
  .cf-discov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(6,8,11,.8);backdrop-filter:blur(3px);opacity:0;transition:opacity .3s}
  .cf-discov.on{opacity:1}
  .cf-disc-card{width:min(560px,100%);max-height:calc(100dvh - 36px);overflow:auto;box-sizing:border-box;padding:22px 24px;border-radius:16px;display:flow-root;background:linear-gradient(180deg,rgba(15,17,21,.99),rgba(9,10,13,.99));border:1px solid #5c4a1e;box-shadow:0 26px 70px rgba(0,0,0,.66),0 6px 0 #352810;color:#d4dae1;transform:translateY(14px);transition:transform .3s}
  .cf-discov.on .cf-disc-card{transform:none}
  .cf-disc-fl{float:right;width:120px;height:120px;margin:0 0 8px 18px;shape-outside:margin-box;pointer-events:none}.cf-disc-fl img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 15px rgba(0,0,0,.55))}
  .cf-disc-h{font:700 16px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;margin:0 0 10px}
  .cf-disc-card p{font-size:12.7px;line-height:1.6;color:#c4ccd4;margin:0 0 9px}
  .cf-disc-chk{display:flex;align-items:flex-start;gap:10px;clear:both;margin:12px 0 0;cursor:pointer;font-size:12.3px;line-height:1.5;color:#d4dae1}
  .cf-disc-chk input{flex:none;width:19px;height:19px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer}
  .cf-disc-ok{clear:both;display:block;width:100%;margin-top:16px;height:46px;border:1px solid #C9A84B;border-radius:12px;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 14px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}
  .cf-disc-ok:disabled{opacity:.45;cursor:not-allowed}
  @media(max-width:820px){.cf-side{display:none}}
  `;
  document.head.appendChild(s);
}
const CHEV = '<svg class="cf-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC = {
  back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  help: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>',
  exp: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>',
  go: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5l7 7-7 7"/><path d="M4 12h16"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 10l-3 3 3 3"/><path d="M4 13h13"/><path d="M17 20l3-3-3-3"/><path d="M20 17H7"/></svg>'
};

/* ════════════ apertura ════════════ */
export async function abrirConfluence(opts) {
  if ($('cf-overlay')) return;
  if (opts && opts.par) { const q = parDe(String(opts.par).toUpperCase().replace(/USDT$/, '')); if (q && q.s) S.activo = { id: q.id, s: q.s, n: q.n, grupo: 'cripto', ico: q.ico || '', cg: q.cg || '' }; }
  if (opts && opts.tf && TFS.some((t) => t.id === opts.tf)) S.tf = opts.tf;
  if (!S.slots.length) resetSlots();
  estilos();
  const ov = document.createElement('div'); ov.id = 'cf-overlay';
  ov.innerHTML = `
    <div class="cf-top">
      <button class="cf-back" id="cf-back">${IC.back}Back</button>
      <button class="cf-ico" id="cf-help" title="How it works">${IC.help}</button>
      <div class="cf-sep"></div>
      <button class="cf-sel" id="cf-parsel"><span class="cf-logo" id="cf-parlogo"></span><b id="cf-parid">BTC</b>${CHEV}</button>
      <button class="cf-sel" id="cf-tfsel"><b id="cf-tfn">15m</b>${CHEV}</button>
      <div class="cf-px"><b id="cf-mark">—</b><i id="cf-chg"></i></div>
      <div class="cf-spacer"></div>
      <div class="cf-verbox"><span class="cf-topver" id="cf-ver-top">Analyzing</span><span class="cf-vercount" id="cf-ver-s"></span></div>
      <button class="cf-ico cf-sync" id="cf-sync" title="Sync the 3 cards' zoom"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 0 1 0 10h-2"/><line x1="8" y1="12" x2="16" y2="12"/></svg></button>
      <button class="cf-ico" id="cf-ha" title="Heikin Ashi">HA</button>
      <button class="cf-ico" id="cf-ind" data-ind title="Indicators on price">I</button>
      <button class="cf-ico cf-anbtn on" id="cf-anbtn" title="Analyst"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"></button>
      <button class="cf-ico" id="cf-exp" title="Export image">${IC.exp}</button>
    </div>
    <div class="cf-stage">
      <div class="cf-main">
        <div class="cf-cvwrap" id="cf-cvwrap">
          <div class="cf-cv" id="cf-cv"></div>
          <canvas class="cf-fx" id="cf-fx"></canvas>
          <div class="cf-divline" id="cf-divline"></div>
          <div class="cf-oscwrap" id="cf-oscwrap"></div>
          <canvas class="cf-cross" id="cf-cross"></canvas>
          <div class="cf-spin" id="cf-spin"><i></i></div>
          <div class="cf-hist" id="cf-hist">Loading history…</div>
          <div class="cf-wm"><img src="${LOGO}" alt=""></div>
          <button class="cf-goright" id="cf-goright" title="Go to current price">${IC.go}</button>
        </div>
      </div>
      <aside class="cf-side" id="cf-side">
        <div class="cf-an-top"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"><div class="cf-an-id"><b>Jesús</b><span id="cf-an-sub">Confluence analyst · not financial advice</span></div><button class="cf-lang" id="cf-lang">ES</button></div>
        <div class="cf-an-btns">
          <button class="cf-an-act" id="cf-an-entry">Show me the entry</button>
          <button class="cf-an-act ghost" id="cf-an-combo">Recommended combos</button>
        </div>
        <div class="cf-an-text" id="cf-an-text"></div>
        <div class="cf-an-dis" id="cf-an-dis">This is not financial advice. Confluence raises the odds, it does not guarantee any result.</div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  montarTarjetas();
  $('cf-back').onclick = cerrar;
  $('cf-help').onclick = (e) => { e.stopPropagation(); comoFunciona(); };
  $('cf-parsel').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('cf-parsel'), { actual: S.activo.id, soloCripto: true, alSeleccionar: (id, p) => { S.activo = { id: p.id, s: p.s, n: p.n, grupo: 'cripto', ico: p.ico || '', cg: p.cg || '' }; S._hayMas = true; S._vistaSet = false; pintarPar(); cargar(); } }); };
  $('cf-tfsel').onclick = (e) => { e.stopPropagation(); if (_menu) { cerrarMenu(); return; } menuTf($('cf-tfsel')); };
  $('cf-ha').onclick = () => { S.heikin = !S.heikin; $('cf-ha').classList.toggle('on', S.heikin); if (S.serie) { try { S.serie.setData(datosVela()); aplicarPrecision(S.velas); } catch (_) {} } };
  if (S.sync == null) S.sync = false;   // desactivado por defecto
  $('cf-sync').classList.toggle('on', S.sync);
  $('cf-sync').onclick = () => { S.sync = !S.sync; $('cf-sync').classList.toggle('on', S.sync); };
  $('cf-exp').onclick = exportar;
  $('cf-goright').onclick = irAlPresente;
  $('cf-anbtn').onclick = () => { const sd = $('cf-side'); if (sd) sd.classList.toggle('hidden'); };
  $('cf-lang').onclick = (e) => { e.stopPropagation(); S.lang = S.lang === 'en' ? 'es' : 'en'; $('cf-lang').textContent = S.lang === 'es' ? 'EN' : 'ES'; pintarTf(); S._anKey = ''; renderAnalista(); };
  $('cf-an-entry').onclick = senalarEntrada;
  $('cf-an-combo').onclick = combinacionRecomendada;
  actualizarBtnsIdioma();
  pintarPar(); pintarTf();
  try { cargarLogos().then((g) => { S.logos = g || {}; pintarPar(); }).catch(() => {}); } catch (_) {}
  cursorTracking();
  await cargar();
  if (!discOK()) mostrarDisc();
}
function montarTarjetas() {
  const ow = $('cf-oscwrap'); if (!ow) return;
  ow.innerHTML = S.slots.map((_, i) => `<div class="cf-osc" id="cf-osc-${i}"><canvas id="cf-osc-cv-${i}"></canvas><div class="cf-osc-h"><span class="cf-osc-nm" id="cf-osc-nm-${i}"></span><span class="cf-osc-val" id="cf-osc-val-${i}"></span><span class="cf-osc-sp"></span><button class="cf-osc-b" id="cf-osc-cfg-${i}" title="Configure">${IC.gear}</button><button class="cf-osc-b" id="cf-osc-swap-${i}" title="Swap indicator">${IC.swap}</button></div></div>`).join('');
  const AXV = 46, AXH = 22;   // ancho de la franja de valores (derecha) y alto de la franja de fechas (abajo)
  S.slots.forEach((sl, i) => { sl.canvas = $('cf-osc-cv-' + i); const g = $('cf-osc-cfg-' + i), sw = $('cf-osc-swap-' + i), cv = sl.canvas;
    if (g) g.onclick = (e) => { e.stopPropagation(); abrirConfig(i); };
    if (sw) sw.onclick = (e) => { e.stopPropagation(); pickerSlot(i); };
    if (cv) {
      // Tres zonas en cada tarjeta, como una gráfica de verdad. TODO es LOCAL a las tarjetas: NUNCA tocan la
      // gráfica grande (esa se mueve sola con el cursor sobre las velas).
      //  · franja DERECHA (eje de valores): cursor ns-resize, arrastre vertical = estira/contrae el rango.
      //  · franja ABAJO (eje de fechas): cursor ew-resize, arrastre horizontal = acerca/aleja en el tiempo.
      //  · cuerpo: cursor grab, arrastre horizontal = mueve adelante/atrás.
      //  El botón de sincronía (arriba) decide si el tiempo afecta a LAS 3 tarjetas o solo a la de abajo del cursor.
      const zona = (e) => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return (x > r.width - AXV) ? 'val' : (y > r.height - AXH) ? 'time' : 'body'; };
      cv.style.cursor = 'grab';
      cv.addEventListener('mousemove', (e) => { if (_dragOsc || _dragT) return; const z = zona(e); cv.style.cursor = z === 'val' ? 'ns-resize' : z === 'time' ? 'ew-resize' : 'grab'; });
      cv.addEventListener('mousedown', (e) => { const z = zona(e); e.preventDefault(); e.stopPropagation();
        if (z === 'val') { _dragOsc = { sl, y0: e.clientY, lo: sl._lo, hi: sl._hi }; }
        else { const b = cardRango(sl); _dragT = { sl, mode: z === 'time' ? 'zoom' : 'pan', x0: e.clientX, from0: b.from, to0: b.to, plotW: Math.max(40, cv.clientWidth - 46) }; document.body.style.cursor = z === 'time' ? 'ew-resize' : 'grabbing'; }
      });
      cv.addEventListener('dblclick', (e) => { e.preventDefault(); e.stopPropagation(); if (zona(e) === 'val') { if (S.sync) S.slots.forEach((s) => s.view = null); else sl.view = null; } else setTv(sl, null, null); });
      cv.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation();
        if (zona(e) === 'val') { const lo = sl._lo != null ? sl._lo : 0, hi = sl._hi != null ? sl._hi : 1, cc = (lo + hi) / 2, f = e.deltaY > 0 ? 1.12 : 1 / 1.12, half = Math.max(1e-9, (hi - lo) / 2 * f); sl.view = { lo: cc - half, hi: cc + half }; }
        else { const b = cardRango(sl), c = (b.from + b.to) / 2, f = e.deltaY > 0 ? 1.12 : 1 / 1.12, half = Math.max(2, (b.to - b.from) / 2 * f); setTv(sl, c - half, c + half); }
      }, { passive: false });
    }
  });
  if (!S._oscDragWired) { S._oscDragWired = true;
    window.addEventListener('mousemove', (e) => {
      if (_dragOsc) { const dy = e.clientY - _dragOsc.y0, f = Math.exp(dy * 0.006), cc = (_dragOsc.lo + _dragOsc.hi) / 2, half = Math.max(1e-9, (_dragOsc.hi - _dragOsc.lo) / 2 * f); _dragOsc.sl.view = { lo: cc - half, hi: cc + half }; return; }
      if (_dragT) { const dx = e.clientX - _dragT.x0, span = _dragT.to0 - _dragT.from0;
        if (_dragT.mode === 'zoom') { const f = Math.exp(-dx * 0.006), c = (_dragT.from0 + _dragT.to0) / 2, half = Math.max(2, span / 2 * f); setTv(_dragT.sl, c - half, c + half); }
        else { const bs = _dragT.plotW / Math.max(1, span), db = dx / bs; setTv(_dragT.sl, _dragT.from0 - db, _dragT.to0 - db); }
      }
    });
    window.addEventListener('mouseup', () => { _dragOsc = null; _dragT = null; document.body.style.cursor = ''; });
  }
}
// Ventana de tiempo de una tarjeta: la suya propia (sl.tv) o, si no la ha tocado, la de la gráfica grande.
function cardRango(sl) { if (sl.tv) return { from: sl.tv.from, to: sl.tv.to }; const v = S._vr; return v ? { from: v.from, to: v.to } : { from: 0, to: Math.max(1, S.velas.length - 1) }; }
// Fija la ventana de una tarjeta. Con sincronía ON afecta a las 3; OFF solo a la del cursor. null = volver a seguir a la grande.
function setTv(sl, from, to) {
  if (from == null) { if (S.sync) S.slots.forEach((s) => { s.tv = null; }); else sl.tv = null; return; }
  if (S.sync) S.slots.forEach((s) => { s.tv = { from, to }; }); else sl.tv = { from, to };
}
function abrirConfig(i) {
  const s2 = S.slots[i], el = $('cf-osc-' + i); if (!s2 || !el) return; const r = el.getBoundingClientRect(), es = S.lang === 'es';
  const params = (s2.def.params || []).slice(), ref = s2.def.ref || [];
  // OB/OS editables (RSI 30/70, Estocástico 20/80, etc.): se añaden como parámetros numéricos sintéticos.
  if (s2.def.rango && ref.length >= 2) {
    const rlo = s2.def.rango[0], rhi = s2.def.rango[1];
    if (s2.cfg._os == null) s2.cfg._os = Math.min(ref[0], ref[1]);
    if (s2.cfg._ob == null) s2.cfg._ob = Math.max(ref[0], ref[1]);
    params.push({ k: '_os', lbl: es ? 'Sobreventa' : 'Oversold', min: rlo, max: rhi, step: 1 });
    params.push({ k: '_ob', lbl: es ? 'Sobrecompra' : 'Overbought', min: rlo, max: rhi, step: 1 });
  }
  abrirBarraInd({ cfg: s2.cfg, params, opc: s2.def.op || [], tipo: s2.def.tipo, nombre: s2.def.nom, nombreDe: () => s2.def.nom, cx: r.left + r.width / 2, cy: r.top + 8, onCambio: () => { recalcular(); renderAnalista(); } });
}
function cerrar() {
  S._loadGen++; try { if (S._stream) S._stream.cerrar(); } catch (_) {} S._stream = null; S._streamKey = '';
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null; try { clearInterval(S._anTimer); } catch (_) {} S._anTimer = null;
  try { if (S.capa) S.capa.destruir(); } catch (_) {} S.capa = null;
  try { if (S.chart) S.chart.remove(); } catch (_) {} S.chart = null; S.serie = null;
  cerrarMenu(); const m = $('cf-modal'); if (m) m.remove(); const pk = $('cf-pick'); if (pk) pk.remove();
  const ov = $('cf-overlay'); if (ov) ov.remove();
}
function actualizarBtnsIdioma() {
  const es = S.lang === 'es';
  const e = $('cf-an-entry'); if (e) e.textContent = S._entryOn ? (es ? 'Ocultar entrada' : 'Hide entry') : (es ? 'Señálame la entrada' : 'Show me the entry');
  const c = $('cf-an-combo'); if (c) c.textContent = es ? 'Combinaciones recomendadas' : 'Recommended combos';
  const b = $('cf-back'); if (b) b.innerHTML = IC.back + (es ? 'Volver' : 'Back');
  const sy = $('cf-sync'); if (sy) sy.title = es ? 'Sincronizar el zoom de las 3 tarjetas' : "Sync the 3 cards' zoom";
  const hp = $('cf-help'); if (hp) hp.title = es ? 'Cómo funciona' : 'How it works';
  const hv = $('cf-ha'); if (hv) hv.title = es ? 'Velas Heikin Ashi' : 'Heikin Ashi';
  const ii = $('cf-ind'); if (ii) ii.title = es ? 'Indicadores sobre el precio' : 'Indicators on price';
  const ex = $('cf-exp'); if (ex) ex.title = es ? 'Exportar imagen' : 'Export image';
}

/* ════════════ par / tf ════════════ */
function pintarPar() {
  const id = $('cf-parid'); if (id) id.textContent = S.activo.id;
  const lg = $('cf-parlogo'); if (lg) { const url = S.activo.cg && S.logos[S.activo.cg]; if (url) { lg.style.backgroundImage = `url(${url})`; lg.textContent = ''; } else { lg.style.backgroundImage = ''; lg.textContent = (S.activo.id || '?')[0]; } }
}
function pintarTf() { const a = $('cf-tfn'); if (a) a.textContent = (TFS.find((t) => t.id === S.tf) || TFS[1]).n; }
let _menu = null, _dragOsc = null, _dragT = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTf(ancla) {
  cerrarMenu(); const m = document.createElement('div'); m.className = 'cf-menu-wrap'; _menu = m;
  m.innerHTML = `<div class="cf-menu">${TFS.map((t) => `<button class="cf-mi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('')}</div>`;
  document.body.appendChild(m); const r = ancla.getBoundingClientRect(); m.style.left = Math.max(8, r.left) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { S.tf = b.dataset.tf; cerrarMenu(); pintarTf(); S._hayMas = true; S._vistaSet = false; cargar(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}
function pickerSlot(i) {
  const old = $('cf-pick'); if (old) old.remove();
  const es = S.lang === 'es', actual = S.slots[i].def.id;
  const ov = document.createElement('div'); ov.className = 'cf-pick'; ov.id = 'cf-pick';
  const rows = INDICADORES.map((d) => `<button class="cf-pi ${d.id === actual ? 'on' : ''}" data-id="${d.id}"><i style="background:${d.estilo.col}"></i>${esc(d.nom)}<span class="g">${d.tipo === 'osc' ? 'Panel' : 'Precio'}</span></button>`).join('');
  ov.innerHTML = `<div class="cf-pick-bx"><div class="cf-pick-h"><b>${es ? 'Elegir indicador' : 'Choose indicator'}</b><input id="cf-pick-q" placeholder="${es ? 'Buscar…' : 'Search…'}"><button class="cf-pick-x" id="cf-pick-x">✕</button></div><div class="cf-pick-list">${rows}</div></div>`;
  document.body.appendChild(ov);
  ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
  $('cf-pick-x').onclick = () => ov.remove();
  const q = $('cf-pick-q'); if (q) { q.oninput = () => { const t = q.value.trim().toLowerCase(); ov.querySelectorAll('.cf-pi').forEach((b) => { const d = buscarInd(b.dataset.id); b.style.display = (!t || (d && d.nom.toLowerCase().indexOf(t) >= 0)) ? '' : 'none'; }); }; setTimeout(() => { try { q.focus(); } catch (_) {} }, 40); }
  ov.querySelectorAll('.cf-pi').forEach((b) => b.onclick = () => { S.slots[i] = nuevoSlot(b.dataset.id); ov.remove(); montarTarjetas(); recalcular(); S._anKey = ''; renderAnalista(); });
}

/* ════════════ datos ════════════ */
const mapK = (k) => ({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] });
async function klinesRaw(sym, iv, endTime, limit) {
  const u = MIRROR + '/klines?symbol=' + sym + '&interval=' + iv + '&limit=' + (limit || 1000) + (endTime ? '&endTime=' + endTime : '');
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
  try { const r = await fetch(u, { signal: ctl.signal }); if (!r.ok) return null; const j = await r.json(); return Array.isArray(j) ? j.map(mapK).filter((c) => c.close > 0) : null; } catch (_) { return null; } finally { clearTimeout(to); }
}
// Agrupa velas base (p. ej. 1m) en buckets alineados por tiempo (p. ej. 2m).
function agrupar(base, factor, baseSeg) {
  if (!base || !base.length) return base; const bucket = baseSeg * factor, out = []; let cur = null;
  for (let i = 0; i < base.length; i++) { const c = base[i], bt = Math.floor(c.time / bucket) * bucket;
    if (!cur || cur.time !== bt) { cur = { time: bt, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 }; out.push(cur); }
    else { cur.high = Math.max(cur.high, c.high); cur.low = Math.min(cur.low, c.low); cur.close = c.close; cur.volume += (c.volume || 0); } }
  return out;
}
async function klines(sym, iv, endTime, limit) {
  const syn = TF_SYN[iv];
  if (syn) { const base = await klinesRaw(sym, syn.base, endTime, Math.min(1000, (limit || 500) * syn.factor)); return base ? agrupar(base, syn.factor, syn.baseSeg) : null; }
  return klinesRaw(sym, iv, endTime, limit);
}
function heikinOf(v) { const o = []; for (let i = 0; i < v.length; i++) { const c = v[i], hc = (c.open + c.high + c.low + c.close) / 4; const ho = i ? (o[i - 1].open + o[i - 1].close) / 2 : (c.open + c.close) / 2; o.push({ time: c.time, open: ho, high: Math.max(c.high, ho, hc), low: Math.min(c.low, ho, hc), close: hc }); } return o; }
function datosVela() { return S.heikin ? heikinOf(S.velas) : S.velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })); }
async function cargar() {
  const gen = (S._loadGen = (S._loadGen | 0) + 1), sp = $('cf-spin'); if (sp) sp.style.display = 'grid';
  try {
    await lib(); const v = await klines(S.activo.s, S.tf, null, 1000); if (gen !== S._loadGen) return;
    if (!v || v.length < 40) { if (sp) sp.style.display = 'none'; return; }
    S.velas = v; S._hayMas = v.length >= 1000;
    pintarChart(); conectarStream(); recalcular(); marcarPrecio(); S._anKey = ''; renderAnalista();
  } catch (_) {}
  if (gen === S._loadGen && sp) sp.style.display = 'none';
}
function conectarStream() {
  const key = S.activo.s + '|' + S.tf; if (S._stream && S._streamKey === key) return;
  if (S._stream) { try { S._stream.cerrar(); } catch (_) {} S._stream = null; } S._streamKey = key; S._aggBucket = null;
  const syn = TF_SYN[S.tf];
  try { S._stream = streamVelas(S.activo.s, syn ? syn.base : S.tf, syn ? (k) => onKlineAgg(k, syn) : (k) => onKline(k)); } catch (_) { S._stream = null; }
}
// Para 2m: llega el stream de 1m y se agrega al bucket de 2m antes de pasar a onKline.
function onKlineAgg(k, syn) {
  const tS = Math.floor(k.t / 1000), bucket = syn.baseSeg * syn.factor, bt = Math.floor(tS / bucket) * bucket;
  const o = +k.o, h = +k.h, l = +k.l, c = +k.c, v = +k.v || 0;
  let b = S._aggBucket;
  if (!b || b.time !== bt) { b = S._aggBucket = { time: bt, open: o, high: h, low: l, close: c, vols: {} }; }
  else { b.high = Math.max(b.high, h); b.low = Math.min(b.low, l); b.close = c; }
  b.vols[tS] = v; let vol = 0; for (const kk in b.vols) vol += b.vols[kk];
  onKline({ t: bt * 1000, o: b.open, h: b.high, l: b.low, c: b.close, v: vol });
}

/* ════════════ gráfica ════════════ */
function pintarChart() {
  const LC = window.LightweightCharts, cv = $('cf-cv'); if (!LC || !cv || !S.velas.length) return;
  try { if (S.capa) S.capa.destruir(); } catch (_) {} S.capa = null;
  try { if (S.chart) S.chart.remove(); } catch (_) {} S.chart = null; S.serie = null; S.LC = LC;
  const chart = LC.createChart(cv, {
    autoSize: true, localization: { locale: 'en' },
    layout: { background: { color: 'transparent' }, textColor: '#7d8794', fontFamily: '"Chakra Petch", ui-monospace, monospace', attributionLogo: false },
    grid: { vertLines: { color: 'rgba(35,43,53,.4)' }, horzLines: { color: 'rgba(35,43,53,.4)' } },
    rightPriceScale: { borderColor: '#232b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#232b35', timeVisible: true, secondsVisible: false, barSpacing: 8, rightOffset: 8, minBarSpacing: 0.5 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart;
  const vela = chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e' });
  vela.setData(datosVela()); S.serie = vela;
  aplicarPrecision(S.velas);
  const V = S.velas, ts = chart.timeScale();
  try { if (!S._vistaSet) { ts.setVisibleLogicalRange({ from: Math.max(0, V.length - 150), to: V.length + 8 }); S._vistaSet = true; } } catch (_) {}
  try { ts.subscribeVisibleLogicalRangeChange(onRango); } catch (_) {}
  NIV.seccion = 'confluence';
  try { S.barra = montarBarra($('cf-cvwrap')); } catch (_) { S.barra = null; }
  try { S.capa = montarCapaInd({ chart, serie: vela, body: $('cf-cvwrap'), el: $('cf-ind'), getVelas: () => S.velas, maxOsc: 0, lang: () => S.lang }); } catch (_) { S.capa = null; }
  conectarOrdenes();
  if (!S._raf) rafLoop();
}
function precisionDe(px) { const a = Math.abs(+px || 0); if (a >= 1000) return 0; if (a >= 100) return 2; if (a >= 1) return 4; if (a >= 0.1) return 5; if (a >= 0.01) return 6; return 8; }
function fmtPrecio(p) { if (!isFinite(p)) return ''; const d = precisionDe(p); return (+p).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; const d = precisionDe(v[v.length - 1].close); try { S.serie.applyOptions({ priceFormat: { type: 'price', precision: d, minMove: Math.pow(10, -d) } }); } catch (_) {} }

function onRango(r) {
  const gr = $('cf-goright'); if (gr && S.chart) { try { const vr = S.chart.timeScale().getVisibleLogicalRange(); gr.style.display = (vr && vr.to < S.velas.length - 2) ? 'grid' : 'none'; } catch (_) {} }
  if (!r || r.from > 12 || S._histLoading || !S._hayMas || !S.velas.length) return;
  S._histLoading = true; const hb = $('cf-hist'); if (hb) hb.style.display = 'block';
  const gen = S._loadGen, sym = S.activo.s, iv = S.tf, end = S.velas[0].time * 1000 - 1;
  klines(sym, iv, end, 1000).then((mas) => {
    if (gen !== S._loadGen) return; if (!mas || !mas.length) { S._hayMas = false; return; }
    const ts0 = new Set(S.velas.map((c) => c.time)), nuevas = mas.filter((c) => !ts0.has(c.time)); if (!nuevas.length) { S._hayMas = false; return; }
    let vis = null; try { vis = S.chart.timeScale().getVisibleRange(); } catch (_) {}
    S.velas = nuevas.concat(S.velas); if (mas.length < 1000) S._hayMas = false;
    S.slots.forEach((s) => { if (s.tv) { s.tv.from += nuevas.length; s.tv.to += nuevas.length; } });   // mantener la ventana de cada tarjeta sobre sus mismas velas
    try { S.serie.setData(datosVela()); } catch (_) {}
    try { if (vis) S.chart.timeScale().setVisibleRange(vis); } catch (_) {}
    if (S.capa) try { S.capa.recalc(); } catch (_) {}
    recalcular();
  }).catch(() => {}).finally(() => { if (gen === S._loadGen) { S._histLoading = false; const h = $('cf-hist'); if (h) h.style.display = 'none'; } });
}
function irAlPresente() { S._atLive = true; const eb = S._eBars || 8; try { S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, S.velas.length - 150), to: S.velas.length - 1 + eb }); } catch (_) {} }

function easeVela() {
  if (S._eRaf) return;
  const paso = () => { S._eRaf = null; const c = S._eTarget; if (!c || !S.serie) return;
    if (S.heikin) { try { const ha = heikinOf(S.velas); S.serie.update(ha[ha.length - 1]); } catch (_) {} return; }
    const k = 0.25; S._eDispC += (c.close - S._eDispC) * k; S._eDispH += (c.high - S._eDispH) * k; S._eDispL += (c.low - S._eDispL) * k;
    const h = Math.max(S._eDispH, c.open, S._eDispC), l = Math.min(S._eDispL, c.open, S._eDispC);
    try { S.serie.update({ time: c.time, open: c.open, high: h, low: l, close: S._eDispC }); } catch (_) {}
    const rng = Math.abs(c.high - c.low) || Math.abs(c.close) * 1e-4 || 1;
    if ((Math.abs(c.close - S._eDispC) + Math.abs(c.high - S._eDispH) + Math.abs(c.low - S._eDispL)) / rng > 1.5e-3) S._eRaf = requestAnimationFrame(paso);
    else { S._eDispC = c.close; S._eDispH = c.high; S._eDispL = c.low; try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {} } };
  S._eRaf = requestAnimationFrame(paso);
}
function marcarPrecio() {
  const v = S.velas; if (!v || !v.length) return; const c = v[v.length - 1];
  const m = $('cf-mark'); if (m) m.textContent = fmtPrecio(c.close);
  const chg = $('cf-chg'); if (chg && v.length > 1) { const o = v[v.length - 2].close, p = o ? (c.close - o) / o * 100 : 0; chg.textContent = (p >= 0 ? '+' : '') + p.toFixed(2) + '%'; chg.className = p >= 0 ? 'cf-up' : 'cf-dn'; }
}
function onKline(k) {
  if (!S.serie) return; const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v }; if (!(c.close > 0)) return;
  const last = S.velas[S.velas.length - 1]; let nueva = false;
  if (last && c.time === last.time) S.velas[S.velas.length - 1] = c; else if (!last || c.time > last.time) { S.velas.push(c); nueva = true; if (S.velas.length > 3000) S.velas.shift(); } else return;
  if (nueva) { S._eDispC = c.open; S._eDispH = c.open; S._eDispL = c.open; } else if (S._eDispC == null) { S._eDispC = c.close; S._eDispH = c.high; S._eDispL = c.low; }
  S._eTarget = c; easeVela(); marcarPrecio();
  if (S.capa) { try { S.capa.recalc(); } catch (_) {} }
  recalcular(); renderAnalista();   // la clave gruesa evita reescribir salvo que cambie el veredicto/indicadores
}

/* ════════════ geometría (idéntica a Catalyst: dibujos anclados) ════════════ */
function geoBar() {
  const chart = S.chart, serie = S.serie, body = $('cf-cvwrap'); if (!chart || !serie || !body || !S.velas.length) return null;
  let ts; try { ts = chart.timeScale(); } catch (_) { return null; }
  const W = body.clientWidth, H = body.clientHeight; let x1f; try { x1f = ts.width(); } catch (_) { x1f = W; } if (!(x1f > 0)) x1f = W;
  const x1 = (S._divX && S._divX > 40 && S._divX < x1f) ? S._divX : x1f;   // borde = línea divisoria: posiciones/copiar quedan DELANTE de las tarjetas, sin tocar el eje
  let y1 = H; try { const pn = chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) { y1 = H; } if (!(y1 > 0)) y1 = H;
  let vr; try { vr = ts.getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return null;
  const nV = S.velas.length, iA = Math.max(0, Math.min(nV - 1, Math.ceil(vr.from))), iB = Math.max(0, Math.min(nV - 1, iA + 1));
  let paso, b; const xA = ts.logicalToCoordinate(iA), xB = ts.logicalToCoordinate(iB);
  if (xA == null || xB == null || iB === iA) { paso = (ts.options().barSpacing) || 7; b = (xA != null) ? xA - paso * iA : 0; } else { paso = (xB - xA) / (iB - iA); b = xA - paso * iA; }
  if (!(paso > 0)) paso = 7;
  const pri = 0.5 - b / paso, ancho = x1 / paso, fin = pri + ancho;
  const pMax = serie.coordinateToPrice(0), pMin = serie.coordinateToPrice(y1); if (pMax == null || pMin == null) return null;
  const Y = (pp) => { const c = serie.priceToCoordinate(pp); return (c == null) ? (y1 * (pMax - pp) / ((pMax - pMin) || 1)) : c; };
  return { W, H, x1, y1, pMin, pMax, Y, ancho, paso, fin };
}

/* ════════════ layout de las tarjetas (sobre la derecha de la gráfica, antes del eje) ════════════ */
function layoutTarjetas() {
  const wrap = $('cf-cvwrap'), ow = $('cf-oscwrap'), dl = $('cf-divline'); if (!wrap || !S.chart) return;
  let plotW = wrap.clientWidth; try { plotW = S.chart.timeScale().width() || plotW; } catch (_) {}
  let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const H = wrap.clientHeight, cardsW = Math.max(230, Math.min(380, plotW * 0.4)), left = Math.max(90, plotW - cardsW), h = Math.max(60, H - tsH);
  S._divX = left;   // la barra de dibujo/posiciones usa este borde: todo queda a la izquierda de las tarjetas
  if (ow) { ow.style.left = left + 'px'; ow.style.width = (plotW - left) + 'px'; ow.style.top = '0px'; ow.style.height = h + 'px'; }
  if (dl) { dl.style.left = (left - 1) + 'px'; dl.style.top = '0px'; dl.style.height = h + 'px'; }
  // La gráfica grande NO puede pasar la divisoria: la última vela queda SIEMPRE anclada a la divisoria, así
  // las velas nunca se meten detrás de las tarjetas. Se puede hacer ZOOM (cambia barSpacing); aquí solo se
  // corrige la posición horizontal (scrollToPosition), nunca el zoom, por eso el zoom sigue funcionando.
  try {
    const ts = S.chart.timeScale(), L = S.velas.length - 1;
    if (L > 2 && plotW > 10) {
      const bs = ts.options().barSpacing || 8, eb = Math.max(1, (plotW - left) / bs), xNew = ts.logicalToCoordinate(L);
      if (xNew == null || Math.abs(xNew - left) > 3) ts.scrollToPosition(eb, false);
    }
  } catch (_) {}
}

/* ════════════ loop ════════════ */
function rafLoop() {
  S._raf = requestAnimationFrame(rafLoop);
  layoutTarjetas();
  dibujarCruz();
  if (S.barra) { const gb = geoBar(); if (gb) { try { S.barra.redibujar(gb, S.velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })), S.activo.s); } catch (_) {} } }
  const fx = $('cf-fx'), wrap = $('cf-cvwrap'); if (fx && wrap) {
    const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (W && H) {
      if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
      const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
      try { pintarSR(g, W, H); } catch (_) {}
      try { pintarOrdenes(g, W, H); } catch (_) {}
    }
  }
  try { pintarOsciladores(); } catch (_) {}
  // Refresca los indicadores sobre el precio (capa "I": VWAP, EMA, Bollinger…) para que aparezcan a la PRIMERA
  // vez que se agregan, sin esperar al siguiente tick del stream. Throttle para no recalcular cada fotograma.
  if (S.capa && ((S._capaTick = (S._capaTick | 0) + 1) % 14 === 0)) { try { S.capa.recalc(); } catch (_) {} }
}
function dibujarCruz() {
  const cross = $('cf-cross'), wrap = $('cf-cvwrap'); if (!cross || !wrap || !S.chart || !S.serie) return;
  let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
  let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const H = wrap.clientHeight, W = wrap.clientWidth, ts = S.chart.timeScale();
  pintarCruceta(cross, wrap, { x1, y1: H - tsH, mDer: Math.max(44, W - x1), yTime: H - tsH,
    priceAt: (cy) => { try { const p = S.serie.coordinateToPrice(cy); return p == null ? null : p; } catch (_) { return null; } },
    timeAt: (cx) => { try { const lg = ts.coordinateToLogical(cx); if (lg == null) return null; const v = S.velas; const i = Math.max(0, Math.min(v.length - 1, Math.round(lg))); return v[i] ? v[i].time : null; } catch (_) { return null; } },
    fmt: fmtPrecio, fmtFecha: (t) => new Date(t * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) }, S._cursor);
}
function cursorTracking() {
  const wrap = $('cf-cvwrap'); if (!wrap) return;
  wrap.addEventListener('mousemove', (e) => { const r = wrap.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; S._cursor = { x, y };
    let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
    const herr = NIV.herr && NIV.herr !== 'cursor';
    wrap.classList.remove('ns', 'ew', 'copiar');
    // Sobre un botón de copiar precio de la posición → manita (pointer).
    const hits = NIV._copyHits || []; let onCopy = false;
    for (let i = 0; i < hits.length; i++) { const h = hits[i]; if (h && x >= h.x - 2 && x <= h.x + h.w + 3 && y >= h.y - 2 && y <= h.y + h.h + 3) { onCopy = true; break; } }
    if (onCopy) { wrap.classList.add('copiar'); return; }
    if (!herr) { if (x > x1) wrap.classList.add('ns'); else if (y > wrap.clientHeight - 26) wrap.classList.add('ew'); }
  });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; const w = $('cf-cvwrap'); if (w) w.classList.remove('ns', 'ew', 'copiar'); });
}

/* ════════════ osciladores (3 tarjetas, desde la librería, con iluminación cometa) ════════════ */
function efDef(s) { const d = s.def; if (d.rango && s.cfg && s.cfg._ob != null && s.cfg._os != null) return Object.assign({}, d, { ref: [s.cfg._os, s.cfg._ob] }); return d; }
function recalcular() { try { S.conf = leerConfluencia(S.slots.map((s) => ({ def: efDef(s), cfg: s.cfg })), S.velas, S.lang); } catch (_) { S.conf = null; } }
function refLine(g, x0, x1, y, col, label) { g.save(); g.strokeStyle = col; g.globalAlpha = .5; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.restore(); if (label != null) { g.save(); g.fillStyle = col; g.globalAlpha = .92; g.font = "700 9px 'IBM Plex Mono',monospace"; g.textAlign = 'left'; g.fillText(String(label), x0 + 3, y - 2.5); g.restore(); } }
function lineaLuz(g, pts, col, gr, now, seed) {
  if (pts.length < 2) return;
  // Línea NÍTIDA (sin halo): se entiende el indicador. El brillo es solo un cometa pequeño que viaja por la
  // línea, no un glow sobre todo el trazo (eso la volvía borrosa).
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.shadowBlur = 0; g.strokeStyle = col; g.lineWidth = gr; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke();
  const period = 4200, span = pts[pts.length - 1][0] - pts[0][0] + 160, head = pts[0][0] - 80 + ((now + seed * 760) % period) / period * span, tail = 90;
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], mx = (a[0] + b[0]) / 2, dd = Math.abs(mx - head); if (dd > tail) continue; const al = 1 - dd / tail;
    g.shadowColor = col; g.shadowBlur = 4; g.strokeStyle = '#ffffff'; g.lineWidth = gr; g.globalAlpha = 0.5 * al * al; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  g.shadowBlur = 0; g.globalAlpha = 1; g.restore();
}
/* Franja horizontal de fechas al pie de cada tarjeta: muestra la hora y marca la zona donde el cursor pasa a
   ew-resize para estirar/contraer y mover en el tiempo (arrastrando esa franja o el cuerpo). */
function ejeFechasCard(g, W, H, from, to, xAt) {
  const AXH = 18, y = H - AXH;
  g.save();
  g.fillStyle = 'rgba(8,11,16,.72)'; g.fillRect(0, y, W, AXH);
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke();
  g.fillStyle = 'rgba(175,190,205,.78)'; g.font = "8px 'IBM Plex Mono',monospace"; g.textBaseline = 'middle';
  for (let k = 0; k <= 3; k++) { const i = Math.round(from + (to - from) * k / 3), c = S.velas[i]; if (!c) continue; const x = xAt(i); if (x < 14 || x > W - 44) continue; g.textAlign = 'center'; g.fillText(new Date(c.time * 1000).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), x, y + AXH / 2 + .5); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.restore();
}
function pintarOsciladores() {
  if (!S.chart || !S.velas.length) return;
  let vr; try { vr = S.chart.timeScale().getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return;
  const now = performance.now();
  const nV = S.velas.length; S._vr = vr;   // rango de la gráfica grande, por si alguna tarjeta la sigue
  S.slots.forEach((sl, idx) => {
    const cv = sl.canvas; if (!cv) return; const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const def = sl.def;
    const er = sl.tv || vr;   // cada tarjeta tiene su PROPIA ventana de tiempo; independiente de la gráfica grande
    const from = Math.max(0, Math.floor(er.from)), to = Math.min(nV - 1, Math.ceil(er.to)); if (to <= from) return;
    const padT = 24, padB = 20, padL = 8, padR = 38, plotW = W - padL - padR, plotH = H - padT - padB;
    const xAt = (i) => padL + plotW * (i - er.from) / (er.to - er.from);
    const fmtN = (val) => (Math.abs(val) >= 1000 ? val.toFixed(0) : Math.abs(val) >= 1 ? val.toFixed(2) : val.toFixed(5));
    const r = calcular(def, S.velas, sl.cfg);
    ejeFechasCard(g, W, H, from, to, xAt);

    // ── OVERLAY (Bollinger, VWAP, medias…): mini gráfica REAL de velas de la temporalidad + sus líneas encima ──
    if (def.tipo === 'ovl') {
      const L = r.lineas || [];
      let plo = Infinity, phi = -Infinity;
      for (let i = from; i <= to; i++) { const c = S.velas[i]; if (c) { if (c.low < plo) plo = c.low; if (c.high > phi) phi = c.high; } }
      L.forEach((ln) => { const a = ln && ln.data; if (a) for (let i = from; i <= to; i++) { const x = a[i]; if (x != null && isFinite(x)) { if (x < plo) plo = x; if (x > phi) phi = x; } } });
      if (!(phi > plo)) { plo = 0; phi = 1; }
      const pd = (phi - plo) * 0.06 || 1; let Lo = plo - pd, Hi = phi + pd;
      if (sl.view) { Lo = sl.view.lo; Hi = sl.view.hi; }
      sl._lo = Lo; sl._hi = Hi;
      const Yp = (val) => padT + plotH - plotH * ((val - Lo) / Math.max(1e-12, Hi - Lo));
      const bw = Math.max(1.2, plotW / (to - from + 1) * 0.6);
      for (let i = from; i <= to; i++) { const c = S.velas[i]; if (!c) continue; const x = xAt(i), up = c.close >= c.open, col = up ? C.bull : C.bear; g.globalAlpha = .9; g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(x, Yp(c.high)); g.lineTo(x, Yp(c.low)); g.stroke(); g.fillStyle = col; const yo = Yp(c.open), yc = Yp(c.close); g.fillRect(x - bw / 2, Math.min(yo, yc), bw, Math.max(1, Math.abs(yc - yo))); }
      g.globalAlpha = 1;
      const colsO = [sl.cfg.col || def.estilo.col || C.l1, C.l2, C.l3];
      for (let li = L.length - 1; li >= 0; li--) { const a = L[li] && L[li].data; if (!a) continue; const pts = []; for (let i = from; i <= to; i++) { const vv = a[i]; if (vv == null) continue; pts.push([xAt(i), Yp(vv)]); } if (pts.length > 1) lineaLuz(g, pts, (L[li] && L[li].col) || colsO[li] || C.l1, (sl.cfg.gr || 2), now, idx * 3 + li); }
      g.fillStyle = 'rgba(255,255,255,.5)'; g.font = "9px 'IBM Plex Mono',monospace"; g.textAlign = 'left';
      [Hi, (Hi + Lo) / 2, Lo].forEach((val) => { let y = Yp(val); y = Math.max(padT + 8, Math.min(H - padB, y)); g.fillText(fmtN(val), padL + plotW + 4, y + 3); });
      const nmO = $('cf-osc-nm-' + idx); if (nmO) { nmO.textContent = nombreInd(def, sl.cfg); nmO.style.color = colsO[0]; }
      const vElO = $('cf-osc-val-' + idx); if (vElO) { const c = S.velas[to] || S.velas[S.velas.length - 1]; vElO.textContent = c ? fmtN(c.close) : ''; }
      return;
    }

    // ── OSCILADOR (RSI, MACD, Estocástico…) ──
    let lo, hi; let ref = def.ref || [];
    if (def.rango && sl.cfg._ob != null && sl.cfg._os != null) ref = [sl.cfg._os, sl.cfg._ob];   // OB/OS editables
    if (def.rango) { lo = def.rango[0]; hi = def.rango[1]; }
    else { lo = Infinity; hi = -Infinity; const scan = (a) => { if (!a) return; for (let i = from; i <= to; i++) { const x = a[i]; if (x != null && isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; } } }; scan(r.serie); scan(r.serie2); scan(r.serie3); scan(r.hist); if (!(hi > lo)) { lo = 0; hi = 1; } const pd = (hi - lo) * 0.14 || 1; lo -= pd; hi += pd; }
    if (sl.view) { lo = sl.view.lo; hi = sl.view.hi; }
    sl._lo = lo; sl._hi = hi;
    const Yo = (val) => padT + plotH - plotH * ((val - lo) / Math.max(1e-12, hi - lo));
    if (def.rango && ref.length >= 2) { const o1 = Math.max(ref[0], ref[1]), o2 = Math.min(ref[0], ref[1]); refLine(g, padL, padL + plotW, Yo(o1), C.ob, o1); refLine(g, padL, padL + plotW, Yo(o2), C.os, o2); refLine(g, padL, padL + plotW, Yo((o1 + o2) / 2), C.ref, null); }
    else (ref.length ? ref : [0]).forEach((rv) => { if (rv >= lo && rv <= hi) refLine(g, padL, padL + plotW, Yo(rv), C.ref, null); });
    if (r.hist) { const y0 = Yo(0), bw = Math.max(1.4, plotW / (to - from + 1) * 0.62); for (let i = from; i <= to; i++) { const hv = r.hist[i]; if (hv == null) continue; const x = xAt(i), y = Yo(hv), col = hv >= 0 ? C.bull : C.bear; g.fillStyle = col; g.globalAlpha = .6; g.fillRect(x - bw / 2, Math.min(y, y0), bw, Math.abs(y - y0) || 1); } g.globalAlpha = 1; }
    g.fillStyle = 'rgba(255,255,255,.5)'; g.font = "9px 'IBM Plex Mono',monospace"; g.textAlign = 'left';
    [hi, (hi + lo) / 2, lo].forEach((val) => { let y = Yo(val); y = Math.max(padT + 8, Math.min(H - padB, y)); g.fillText(fmtN(val), padL + plotW + 4, y + 3); });
    const serie = (arr) => { if (!arr) return null; const pts = []; for (let i = from; i <= to; i++) { const v = arr[i]; if (v == null) continue; pts.push([xAt(i), Yo(v)]); } return pts.length > 1 ? pts : null; };
    const cols = [sl.cfg.col || def.estilo.col || C.l1, r.col2 || C.l2, r.col3 || C.l3];
    const p3 = serie(r.serie3); if (p3) lineaLuz(g, p3, cols[2], (sl.cfg.gr || 2) - 0.4, now, idx * 3 + 2);
    const p2 = serie(r.serie2); if (p2) lineaLuz(g, p2, cols[1], (sl.cfg.gr || 2) - 0.2, now, idx * 3 + 1);
    const p1 = serie(r.serie); if (p1) lineaLuz(g, p1, cols[0], (sl.cfg.gr || 2) + 0.4, now, idx * 3);
    const nm = $('cf-osc-nm-' + idx); if (nm) { nm.textContent = nombreInd(def, sl.cfg); nm.style.color = cols[0]; }
    const vEl = $('cf-osc-val-' + idx); if (vEl) { const src = r.serie || r.hist; let lv = null; if (src) for (let i = src.length - 1; i >= 0; i--) { if (src[i] != null) { lv = src[i]; break; } } vEl.textContent = lv != null ? fmtN(lv) : ''; }
  });
}

/* ════════════ analista ════════════ */
function textoConf() {
  const es = S.lang === 'es', c = S.conf; if (!c) return { ver: 'neutral', body: es ? 'Cargando lecturas…' : 'Loading readings…' };
  const partes = c.lecturas.map((l) => l.texto);
  const tendTxt = c.tend > 0 ? (es ? 'La tendencia manda al alza' : 'The trend is up') : c.tend < 0 ? (es ? 'La tendencia manda a la baja' : 'The trend is down') : (es ? 'La tendencia está plana' : 'The trend is flat');
  // Niveles concretos: resistencia (máximo reciente) y soporte (mínimo reciente) con precios reales.
  let niv = null; try { const v = S.velas, n = v.length - 1, look = Math.min(60, n); let hi = -Infinity, lo = Infinity; for (let i = Math.max(0, n - look); i <= n; i++) { if (v[i].high > hi) hi = v[i].high; if (v[i].low < lo) lo = v[i].low; } const px = v[n].close; niv = { res: hi, sop: lo, px, dRes: ((hi - px) / px * 100), dSop: ((px - lo) / px * 100) }; } catch (_) {}
  const nivTxt = niv ? (es ? `Niveles: resistencia ${fmtPrecio(niv.res)} (${niv.dRes.toFixed(1)}% arriba) y soporte ${fmtPrecio(niv.sop)} (${niv.dSop.toFixed(1)}% abajo); ahora en ${fmtPrecio(niv.px)}.` : `Levels: resistance ${fmtPrecio(niv.res)} (${niv.dRes.toFixed(1)}% up) and support ${fmtPrecio(niv.sop)} (${niv.dSop.toFixed(1)}% down); now at ${fmtPrecio(niv.px)}.`) : '';
  // Capa de COMBINACIÓN por zonas: lo que un operador ve aunque la dirección aún no haya girado.
  // Doble sobreventa/sobrecompra, u oscilador en zona apoyado en un overlay (ej. precio en la media de
  // Bollinger con estocástico y CCI en sobreventa) = patrón concreto, no "zona muerta".
  const enOS = c.lecturas.filter((l) => l.zona === 'os'), enOB = c.lecturas.filter((l) => l.zona === 'ob');
  const ovls = c.lecturas.filter((l) => l.def && l.def.tipo === 'ovl');
  const nmL = (arr) => arr.map((l) => l.nom).join(' + ');
  let setup = '';
  if (enOS.length >= 2) setup = es ? `Doble sobreventa (${nmL(enOS)}): vendedores agotados, reversión a la media. Compra en el primer giro verde, stop bajo el mínimo reciente${c.tend < 0 ? '; a contratendencia, parcial y rápido' : ', a favor de la tendencia'}.` : `Double oversold (${nmL(enOS)}): sellers exhausted, mean-reversion setup. Buy on the first green turn, stop below the recent low${c.tend < 0 ? '; countertrend, keep it partial and quick' : ', with the trend'}.`;
  else if (enOB.length >= 2) setup = es ? `Doble sobrecompra (${nmL(enOB)}): compradores agotados. Vende en el primer giro rojo, stop sobre el máximo reciente${c.tend > 0 ? '; a contratendencia, parcial y rápido' : ', a favor de la tendencia'}.` : `Double overbought (${nmL(enOB)}): buyers exhausted. Sell on the first red turn, stop above the recent high${c.tend > 0 ? '; countertrend, keep it partial and quick' : ', with the trend'}.`;
  else if (enOS.length === 1 && ovls.length) setup = es ? `${enOS[0].nom} en sobreventa con el precio apoyado en ${ovls[0].nom}: rebote probable hacia la media; entra en el giro, objetivo la media o la banda alta.` : `${enOS[0].nom} oversold with price leaning on ${ovls[0].nom}: a bounce toward the mean is likely; enter on the turn, target the mean or upper band.`;
  else if (enOB.length === 1 && ovls.length) setup = es ? `${enOB[0].nom} en sobrecompra con el precio pegado a ${ovls[0].nom}: corrección probable hacia la media; entra en el giro, objetivo la media o la banda baja.` : `${enOB[0].nom} overbought with price stretched from ${ovls[0].nom}: a pullback toward the mean is likely; enter on the turn, target the mean or lower band.`;
  let head, tail;
  if (c.veredicto === 'bull') { head = es ? `Confluencia ALCISTA: ${c.bull} de ${c.total} sistemas apuntan arriba.` : `BULLISH confluence: ${c.bull} of ${c.total} systems point up.`; tail = (c.tend >= 0 ? (es ? 'A favor de la tendencia: es momento de comprar, entrada clara en largo.' : 'With the trend: it is time to buy, a clean long.') : (es ? 'Pero a CONTRATENDENCIA: solo un rebote. Espera a que giren ya y apunta al próximo nivel, con stop corto.' : 'But COUNTERTREND: only a bounce. Wait for them to turn and aim for the next level, tight stop.')) + (setup ? ' ' + setup : ''); }
  else if (c.veredicto === 'bear') { head = es ? `Confluencia BAJISTA: ${c.bear} de ${c.total} sistemas apuntan abajo.` : `BEARISH confluence: ${c.bear} of ${c.total} systems point down.`; tail = (c.tend <= 0 ? (es ? 'A favor de la tendencia: es momento de vender, entrada clara en corto.' : 'With the trend: it is time to sell, a clean short.') : (es ? 'Pero a CONTRATENDENCIA: solo una corrección. Espera a que giren ya y apunta al próximo nivel, con stop corto.' : 'But COUNTERTREND: only a pullback. Wait for them to turn and aim for the next level, tight stop.')) + (setup ? ' ' + setup : ''); }
  else if (setup) { head = es ? 'Aún sin confluencia de dirección, pero hay un patrón claro.' : 'No directional confluence yet, but there is a clear pattern.'; tail = setup; }
  else { head = es ? 'Sin confluencia clara: los sistemas no se ponen de acuerdo.' : 'No clear confluence: the systems do not agree.'; tail = es ? 'Zona muerta: espera a que al menos dos se alineen.' : 'Dead zone: wait for at least two to line up.'; }
  const cuerpo = head + '\n\n' + (es ? 'Lectura: ' : 'Reading: ') + partes.join('; ') + '. ' + tendTxt + '.'
    + (nivTxt ? '\n\n' + nivTxt : '')
    + '\n\n' + (es ? 'Plan: ' : 'Plan: ') + tail;
  return { ver: c.veredicto, body: cuerpo };
}
function renderAnalista() {
  const t = $('cf-an-text'); if (!t) return; const es = S.lang === 'es';
  const sub = $('cf-an-sub'); if (sub) sub.textContent = es ? 'Analista de confluencia · no es asesoría' : 'Confluence analyst · not financial advice';
  const dis = $('cf-an-dis'); if (dis) dis.textContent = es ? 'Esto no es asesoría financiera. La confluencia sube las probabilidades, no garantiza ningún resultado.' : 'This is not financial advice. Confluence raises the odds, it does not guarantee any result.';
  actualizarBtnsIdioma();
  const r = textoConf();
  // Clave GRUESA: el analista solo vuelve a escribir cuando cambia el veredicto, los indicadores, el idioma o
  // pasa de "cargando" a "listo". Así deja de escribir sin parar en cada tick y SÍ da tiempo a leerlo.
  const key = r.ver + '|' + S.slots.map((s) => s.def.id).join(',') + '|' + S.lang + '|' + (S.conf ? '1' : '0');
  const vEl = $('cf-ver-top'); if (vEl) { vEl.className = 'cf-topver ' + (r.ver === 'bull' ? 'bull' : r.ver === 'bear' ? 'bear' : ''); vEl.textContent = r.ver === 'bull' ? (es ? 'COMPRAR' : 'BUY') : r.ver === 'bear' ? (es ? 'VENDER' : 'SELL') : (es ? 'ESPERAR' : 'WAIT'); }
  const vS = $('cf-ver-s'); if (vS) vS.textContent = S.conf ? (S.conf.bull + '↑ / ' + S.conf.bear + '↓ ' + (es ? 'de ' + S.conf.total : 'of ' + S.conf.total)) : '';
  if (key === S._anKey) return;
  S._anKey = key; S._anFull = r.body; S._anShown = 0; try { clearInterval(S._anTimer); } catch (_) {} S._anTimer = null;
  const paint = () => { t.innerHTML = esc(S._anFull.slice(0, S._anShown)).replace(/\n\n/g, '<br><br>') + (S._anShown < S._anFull.length ? '<span class="cf-cur">▋</span>' : ''); };
  paint(); S._anTimer = setInterval(() => { S._anShown = Math.min(S._anFull.length, S._anShown + 4); paint(); if (S._anShown >= S._anFull.length) { try { clearInterval(S._anTimer); } catch (_) {} S._anTimer = null; } }, 14);
}
function escribir(full) {
  const t = $('cf-an-text'); if (!t) return; try { clearInterval(S._anTimer); } catch (_) {} S._anTimer = null;
  S._anKey = 'manual' + Date.now(); S._anFull = full; S._anShown = 0;
  const paint = () => { t.innerHTML = esc(S._anFull.slice(0, S._anShown)).replace(/\n\n/g, '<br><br>') + (S._anShown < S._anFull.length ? '<span class="cf-cur">▋</span>' : ''); };
  paint(); S._anTimer = setInterval(() => { S._anShown = Math.min(S._anFull.length, S._anShown + 2); paint(); if (S._anShown >= S._anFull.length) { clearInterval(S._anTimer); S._anTimer = null; } }, 16);
}
function combinacionRecomendada() {
  S._comboIx = (S._comboIx + 1) % COMBOS.length; const combo = COMBOS[S._comboIx], es = S.lang === 'es';
  resetSlots(combo.ids); montarTarjetas(); recalcular();
  escribir((es ? 'Combinación: ' : 'Combo: ') + combo.ids.map((id) => (buscarInd(id) || {}).nom).join(' + ') + '.\n\n' + (es ? combo.es : combo.en));
}
function senalarEntrada() {
  const btn = $('cf-an-entry'), es0 = S.lang === 'es';
  // TOGGLE: si ya hay una entrada puesta, este botón la QUITA (y se apaga).
  const hay = (NIV.dibujos || []).some((d) => d && (d.tipo === 'poslarga' || d.tipo === 'poscorta'));
  if (hay) { NIV.dibujos = (NIV.dibujos || []).filter((d) => !(d && (d.tipo === 'poslarga' || d.tipo === 'poscorta'))); S._entryOn = false; if (btn) { btn.classList.remove('on'); btn.textContent = es0 ? 'Señálame la entrada' : 'Show me the entry'; } return; }
  if (!S.velas.length) return; recalcular(); const c = S.conf; if (!c) return;
  const v = S.velas, n = v.length - 1, px = v[n].close, es = S.lang === 'es';
  let largo; if (c.veredicto === 'bull') largo = true; else if (c.veredicto === 'bear') largo = false; else largo = c.tend >= 0;
  const look = Math.min(24, n); let sl = Infinity, sh = -Infinity; for (let i = n - look; i <= n; i++) { if (i < 0) continue; sl = Math.min(sl, v[i].low); sh = Math.max(sh, v[i].high); }
  const buf = (sh - sl) * 0.06 || px * 0.001;
  const stop = largo ? (sl - buf) : (sh + buf), riesgo = Math.abs(px - stop) || px * 0.004, tp = largo ? (px + riesgo * RR) : (px - riesgo * RR);
  NIV.dibujos = (NIV.dibujos || []).filter((d) => !(d && (d.tipo === 'poslarga' || d.tipo === 'poscorta')));
  // La posición NACE a la izquierda (en la entrada) y se PROYECTA hacia la derecha hasta la divisoria (la última
  // vela). sinEje:true → sin la banda de etiquetas que cruzaba las tarjetas. oculto:true → sin la tarjeta grande
  // que tapaba; se ven las zonas de riesgo/beneficio, los niveles y los botones de copiar, pegados a la divisoria.
  let span = 30; try { const vr = S.chart.timeScale().getVisibleLogicalRange(); if (vr) span = Math.max(12, Math.min(70, Math.round((vr.to - vr.from) * 0.55))); } catch (_) {}
  const iA = Math.max(0, n - span);
  NIV.dibujos.push({ tipo: largo ? 'poslarga' : 'poscorta', pts: [{ t: v[iA].time, p: px }, { t: v[n].time, p: tp }], pTarget: tp, pStop: stop, grosor: 2, intensidad: 1.6, oculto: true, _auto: true, sinEje: true });
  S._entryOn = true; if (btn) { btn.classList.add('on'); btn.textContent = es ? 'Ocultar entrada' : 'Hide entry'; }
  escribir((es ? (largo ? 'Entrada en LARGO marcada.' : 'Entrada en CORTO marcada.') : (largo ? 'LONG entry marked.' : 'SHORT entry marked.')) + '\n\n' +
    (es ? `Entrada ${fmtPrecio(px)}, stop ${fmtPrecio(stop)} (por fuera del swing), objetivo ${fmtPrecio(tp)}. Riesgo:beneficio 1 : ${RR}. ` + (c.veredicto === 'neutral' ? 'Ojo: sin confluencia clara, es a discreción.' : (largo === (c.tend >= 0) ? 'A favor de la tendencia.' : 'A contratendencia: solo rebote, cuida el stop.'))
       : `Entry ${fmtPrecio(px)}, stop ${fmtPrecio(stop)} (beyond the swing), target ${fmtPrecio(tp)}. Risk:reward 1 : ${RR}. ` + (c.veredicto === 'neutral' ? 'Note: no clear confluence, discretionary.' : (largo === (c.tend >= 0) ? 'With the trend.' : 'Countertrend: a bounce only, mind the stop.'))));
}

/* ════════════ Zonas de soporte y resistencia (nacen en su vela y se PROYECTAN a la derecha, hasta la divisoria) ════════════ */
function pintarSR(g, W, H) {
  if (!S.serie || !S.velas.length || !S.chart) return;
  const v = S.velas, n = v.length - 1, look = Math.min(80, n); if (look < 6) return;
  let hi = -Infinity, lo = Infinity, hiI = n, loI = n;
  for (let i = Math.max(0, n - look); i <= n; i++) { if (v[i].high > hi) { hi = v[i].high; hiI = i; } if (v[i].low < lo) { lo = v[i].low; loI = i; } }
  let ts; try { ts = S.chart.timeScale(); } catch (_) { return; }
  const divX = (S._divX && S._divX > 40 && S._divX < W) ? S._divX : W, es = S.lang === 'es';
  const banda = (price, iOrig, rgb, lab) => {
    let y; try { y = S.serie.priceToCoordinate(price); } catch (_) { return; } if (y == null || !isFinite(y)) return;
    let x0 = 0; try { const c = ts.logicalToCoordinate(iOrig); if (c != null && isFinite(c)) x0 = Math.max(0, Math.min(c, divX - 24)); } catch (_) {}
    g.save();
    g.fillStyle = `rgba(${rgb},.10)`; g.fillRect(x0, y - 4, divX - x0, 8);
    g.setLineDash([5, 4]); g.lineWidth = 1; g.strokeStyle = `rgba(${rgb},.6)`; g.beginPath(); g.moveTo(x0, y); g.lineTo(divX, y); g.stroke(); g.setLineDash([]);
    g.fillStyle = `rgba(${rgb},.95)`; g.font = "700 9px 'IBM Plex Mono',monospace"; g.textAlign = 'left'; g.fillText(lab + ' ' + fmtPrecio(price), x0 + 4, y - 6);
    g.restore();
  };
  banda(hi, hiI, '255,91,110', es ? 'Resistencia' : 'Resistance');
  banda(lo, loI, '46,232,106', es ? 'Soporte' : 'Support');
}

/* ════════════ Spot / posiciones (orden.js, MISMO menú de clic derecho que las demás gráficas) ════════════ */
let _od = null, _zonasOd = [];
function conectarOrdenes() {
  const cv = $('cf-cvwrap'); if (!cv || cv.dataset.ordChart || cv.dataset.ordLoading) return; cv.dataset.ordLoading = '1';
  import(new URL('../../assets/js/orden.js?v=143', import.meta.url).href).then((od) => {
    _od = od; od.conectar({ canvas: cv, capturaDoc: true, precioEn: (yy) => { try { const p = S.serie && S.serie.coordinateToPrice(yy); return (p != null && isFinite(p) && p > 0) ? p : 0; } catch (_) { return 0; } }, precioActual: () => { const v = S.velas; return (v && v.length) ? v[v.length - 1].close : 0; }, par: () => S.activo.id, simbolo: () => S.activo.s, repintar: () => {} });
    od.clicCancelar(cv, () => _zonasOd, () => {}); cv.dataset.ordChart = '1'; delete cv.dataset.ordLoading;
  }).catch(() => { delete cv.dataset.ordLoading; });
}
function pintarOrdenes(g, W, H) {
  if (!_od || !S.serie || !S.velas.length) { _zonasOd = []; return; }
  try { let x1 = W; try { x1 = S.chart.timeScale().width() || W; } catch (_) {} let y1 = H; try { const pn = S.chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) {}
    const pMax = S.serie.coordinateToPrice(0), pMin = S.serie.coordinateToPrice(y1); if (!(isFinite(pMax) && isFinite(pMin) && pMax > pMin)) { _zonasOd = []; return; }
    const Y = (p) => { try { const y = S.serie.priceToCoordinate(p); if (y != null && isFinite(y)) return y; } catch (_) {} return y1 * (pMax - p) / (pMax - pMin); };
    _zonasOd = _od.pintar(g, { x1, y1, Y, pMin, pMax, simbolo: S.activo.s }) || [];
  } catch (_) { _zonasOd = []; }
}

/* ════════════ disclaimer / cómo funciona ════════════ */
function discOK() { try { return localStorage.getItem('confluence_disc_ok') === '1'; } catch (_) { return false; } }
function mostrarDisc() {
  const host = $('cf-overlay') || document.body; if (host.querySelector('#cf-disc')) return; const es = S.lang === 'es';
  const T = es ? { h: 'Aviso importante', p1: 'Confluence muestra tres indicadores y señala cuándo coinciden, con fines informativos y educativos. No es asesoría financiera. DecFreedom no garantiza ningún resultado.', p2: 'Una confluencia sube las probabilidades, no es una certeza: puede fallar. Operar con apalancamiento conlleva un riesgo muy alto y puedes perder todo tu capital. Cada decisión es TUYA.', chk: 'He leído y acepto. Entiendo que la confluencia no garantiza ningún resultado y que uso la herramienta bajo mi responsabilidad.', ok: 'Aceptar' }
    : { h: 'Important notice', p1: 'Confluence shows three indicators and flags when they agree, for informational and educational purposes only. It is not financial advice. DecFreedom guarantees no result.', p2: 'A confluence raises the odds, it is not a certainty: it can fail. Trading with leverage carries a very high risk and you may lose all your capital. Every decision is YOURS.', chk: 'I have read and accept. I understand confluence guarantees no result and I use the tool at my own risk.', ok: 'Accept' };
  const m = document.createElement('div'); m.className = 'cf-discov'; m.id = 'cf-disc';
  m.innerHTML = `<div class="cf-disc-card"><img class="cf-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'"><div class="cf-disc-h">${T.h}</div><p>${T.p1}</p><p>${T.p2}</p><label class="cf-disc-chk"><input type="checkbox" id="cf-disc-agree"><span>${T.chk}</span></label><button class="cf-disc-ok" id="cf-disc-ok" disabled>${T.ok}</button></div>`;
  host.appendChild(m); requestAnimationFrame(() => m.classList.add('on'));
  const chk = m.querySelector('#cf-disc-agree'), ok = m.querySelector('#cf-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) ok.removeAttribute('disabled'); else ok.setAttribute('disabled', ''); });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('confluence_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}
function comoFunciona() {
  const old = $('cf-modal'); if (old) old.remove(); const es = S.lang === 'es';
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">Confluence</b> pone tres indicadores en tres tarjetas a la derecha de la gráfica, separadas por una línea divisoria. El analista "Jesús" vigila en tiempo real cuándo coinciden.</p>
    <h4>La gráfica grande</h4><p>A la izquierda, con su barra de precios a la derecha. Haz zoom con la ruedita; la última vela queda anclada a la línea divisoria, así el precio nunca se mete detrás de las tarjetas.</p>
    <h4>Las tres tarjetas</h4><p>Por defecto MACD, RSI y Estocástico. El botón de intercambio (↔) de cada tarjeta pone CUALQUIERA de los 50 indicadores; la ruedita de ajustes configura sus parámetros y los niveles de sobrecompra/sobreventa. Si pones un indicador de precio (Bollinger, VWAP, media) la tarjeta muestra una mini gráfica real de velas.</p>
    <h4>Mover las tarjetas</h4><p>Cada tarjeta es su propia mini gráfica: arrastra el cuerpo para moverte en el tiempo, la franja de fechas (abajo) para acercar/alejar en el tiempo, y la franja de valores (derecha) para estirar/contraer el rango. El botón de sincronía (arriba) aplica el zoom a las 3 a la vez; apagado, solo a la tarjeta bajo el cursor. Nunca mueven la gráfica grande.</p>
    <h4>Confluencia y entrada</h4><p>Con que <b>2 sistemas</b> apunten al mismo lado ya hay señal; los 3, más probabilidad. El analista dice si es a favor o contra la tendencia y marca niveles de soporte/resistencia. "Señálame la entrada" dibuja la posición larga/corta con riesgo:beneficio 1 : ${RR} y el stop por fuera del swing; se activa y desactiva con el mismo botón. "Combinaciones recomendadas" prueba tríos que trabajan bien juntos.</p>
    <h4>Más</h4><p>Clic derecho = Spot. El botón "I" agrega indicadores sobre el precio. Velas Heikin Ashi (HA). El export guarda la imagen con el logo y, si hay posición, con Entry/Stop/Take Profit.</p>
    <div class="cf-modal-dis">Esto no es asesoría financiera. La confluencia sube las probabilidades, no garantiza ningún resultado.</div>`
  : `
    <p><b style="color:#eef4fb">Confluence</b> puts three indicators in three cards to the right of the chart, split by a divider line. The analyst "Jesús" watches in real time when they agree.</p>
    <h4>The main chart</h4><p>On the left, with its price axis on the right. Zoom with the wheel; the latest candle stays anchored to the divider line, so price never slips behind the cards.</p>
    <h4>The three cards</h4><p>MACD, RSI and Stochastic by default. Each card's swap button (↔) drops in any of the 50 indicators; the gear sets its parameters and the overbought/oversold levels. Put a price indicator (Bollinger, VWAP, a moving average) and the card shows a real mini candlestick chart.</p>
    <h4>Moving the cards</h4><p>Each card is its own mini chart: drag the body to move through time, the date strip (bottom) to zoom in/out in time, and the value strip (right) to stretch the range. The sync button (top) applies the zoom to all 3 at once; off, only to the card under the cursor. They never move the main chart.</p>
    <h4>Confluence and entry</h4><p>Just <b>2 systems</b> agreeing is a signal; all 3 means higher odds. The analyst says whether it is with or against the trend and marks support/resistance levels. "Show me the entry" draws the long/short position at risk:reward 1 : ${RR} with the stop beyond the swing; the same button toggles it off. "Recommended combos" tries trios that work well together.</p>
    <h4>More</h4><p>Right-click = Spot. The "I" button adds indicators over price. Heikin Ashi candles (HA). Export saves the image with the logo and, if a position is on the chart, with Entry/Stop/Take Profit.</p>
    <div class="cf-modal-dis">This is not financial advice. Confluence raises the odds, it does not guarantee any result.</div>`;
  const ov = document.createElement('div'); ov.className = 'cf-modal'; ov.id = 'cf-modal';
  ov.innerHTML = `<div class="cf-modal-box"><div class="cf-modal-h"><b>Confluence · ${es ? 'cómo funciona' : 'how it works'}</b><div style="display:flex;gap:7px"><button class="cf-modal-x" id="cf-modal-lang">${es ? 'EN' : 'ES'}</button><button class="cf-modal-x" id="cf-modal-x">✕</button></div></div><div class="cf-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov); ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); }); $('cf-modal-x').onclick = () => ov.remove();
  $('cf-modal-lang').onclick = () => { S.lang = S.lang === 'es' ? 'en' : 'es'; const lg = $('cf-lang'); if (lg) lg.textContent = S.lang === 'es' ? 'EN' : 'ES'; pintarTf(); S._anKey = ''; renderAnalista(); comoFunciona(); };
}

/* ════════════ export (clon de S Trend Bot: lienzo completo + Share Signal) ════════════ */
function imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
function cargarImgCORS(url) { return new Promise((res) => { if (!url) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); im.src = url; }); }
async function logoActivo() { const url = S.activo.cg && S.logos[S.activo.cg]; return url ? await cargarImgCORS(url) : null; }
function posicionesActivas() { return (NIV.dibujos || []).filter((d) => d && (d.tipo === 'poslarga' || d.tipo === 'poscorta')); }
function lienzoCompleto() {
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { return null; } if (!shot || !shot.width) return null;
  const cw = shot.width, ch = shot.height, base = document.createElement('canvas'); base.width = cw; base.height = ch; const bg = base.getContext('2d');
  const sx = cw / ($('cf-cvwrap').clientWidth || cw), sy = ch / ($('cf-cvwrap').clientHeight || ch);
  try { bg.drawImage(shot, 0, 0); } catch (_) {}
  try { const cap = $('cf-cvwrap').querySelector('.capa-indfx'); if (cap && cap.width) bg.drawImage(cap, 0, 0, cw, ch); } catch (_) {}
  try { const fx = $('cf-fx'); if (fx && fx.width) bg.drawImage(fx, 0, 0, cw, ch); } catch (_) {}
  try { const nv = $('cf-cvwrap').querySelector('.nv-cvh'); if (nv && nv.width) bg.drawImage(nv, 0, 0, cw, ch); } catch (_) {}
  // tarjetas de osciladores (opacas, con su panel) para que el export muestre lo mismo que la pantalla
  try { const ow = $('cf-oscwrap'); if (ow) { const owr = ow.getBoundingClientRect(), wr = $('cf-cvwrap').getBoundingClientRect(); const ox = (owr.left - wr.left) * sx, oy = (owr.top - wr.top) * sy, owd = owr.width * sx, ohd = owr.height * sy;
    bg.fillStyle = '#05070a'; bg.fillRect(ox, oy, owd, ohd);
    S.slots.forEach((sl, i) => { const el = $('cf-osc-' + i); if (!el) return; const er = el.getBoundingClientRect(), ex = (er.left - wr.left) * sx, ey = (er.top - wr.top) * sy, ew = er.width * sx, eh = er.height * sy; bg.fillStyle = '#0b1018'; bg.fillRect(ex, ey, ew, eh); if (sl.canvas && sl.canvas.width) try { bg.drawImage(sl.canvas, ex, ey, ew, eh); } catch (_) {} }); } } catch (_) {}
  return base;
}
async function exportar() {
  if (!S.chart || !S.serie) return;
  const pos = posicionesActivas(); if (pos.length) return compartirSenal(pos);
  const base = lienzoCompleto(); if (!base) return;
  const W = base.width, H = base.height, top = Math.max(56, Math.round(H * 0.085)), sym = S.activo.id || '';
  const coin = await logoActivo(), wm = await imgLista(BRAND_IMG);
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top); g.fillStyle = '#0b1118'; g.fillRect(0, 0, W, top); g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  const r = 15, cx = 20 + r, cy = Math.round(top * 0.47);
  if (coin && coin.width) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); try { g.drawImage(coin, cx - r, cy - r, r * 2, r * 2); } catch (_) {} g.restore(); }
  else { g.fillStyle = '#232b36'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#c9d1d9'; g.font = '800 14px "Plus Jakarta Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((sym || '?')[0], cx, cy + 1); g.textBaseline = 'alphabetic'; }
  const tx = cx + r + 12; g.textAlign = 'left'; g.font = '800 18px "Plus Jakarta Sans",sans-serif'; g.fillStyle = '#eaecef'; g.fillText(sym + '/USDT', tx, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText(String((TFS.find((t) => t.id === S.tf) || {}).n || S.tf).toUpperCase() + '  ·  Confluence', tx, cy + 15);
  g.textAlign = 'right'; g.font = '800 15px "Plus Jakarta Sans",sans-serif'; g.fillStyle = '#E8B84B'; g.fillText('decfreedom.com', W - 18, cy - 3);
  const c = S.conf; if (c) { g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = c.veredicto === 'bull' ? '#01fe0a' : c.veredicto === 'bear' ? '#ff0000' : '#8b96a3'; g.fillText(c.veredicto === 'bull' ? 'BUY' : c.veredicto === 'bear' ? 'SELL' : 'WAIT', W - 18, cy + 15); }
  try { g.drawImage(base, 0, top); } catch (_) {}
  if (wm && wm.naturalWidth) { const h = 24, w = wm.naturalWidth * (h / wm.naturalHeight); g.save(); g.globalAlpha = .82; g.drawImage(wm, 18, out.height - h - 30, w, h); g.restore(); }
  try { const a = document.createElement('a'); a.download = 'DecFreedom-Confluence-' + sym + '-' + S.tf + '.png'; a.href = out.toDataURL('image/png'); a.click(); } catch (_) {}
}
function efSenal(d) {
  const pe = d.pts[0].p, largo = d.tipo === 'poslarga';
  const geo = NIV._geo, vr = (geo && geo.pMax > geo.pMin) ? (geo.pMax - geo.pMin) : Math.abs(pe) * 0.02;
  const off = Math.min(Math.abs(pe) * 0.01, vr * 0.12) || Math.abs(pe) * 0.01;
  const pT = (d.pTarget != null) ? d.pTarget : pe + (largo ? off : -off), pS = (d.pStop != null) ? d.pStop : pe - (largo ? off : -off) * 0.5;
  return { largo, pe, pT, pS };
}
async function compartirSenal(pos) {
  const chart = lienzoCompleto(); if (!chart) return;
  const sym = S.activo.id || '', hora = new Date().toLocaleString('en-GB', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' });
  const precio = (S.velas && S.velas.length) ? fmtPrecio(S.velas[S.velas.length - 1].close) : '—';
  const sig = pos.map(efSenal), ents = sig.map((x) => fmtPrecio(x.pe)), sls = sig.map((x) => fmtPrecio(x.pS)), tps = sig.map((x) => fmtPrecio(x.pT)), n = ents.length;
  const rr0 = sig.length ? Math.abs(sig[0].pT - sig[0].pe) / (Math.abs(sig[0].pe - sig[0].pS) || 1) : RR, rrTxt = '1 : ' + (Math.round(rr0 * 10) / 10).toString();
  const W = 1180, BG = '#0a0d12', chartH = chart.width ? Math.round(W * (chart.height / chart.width)) : 0, padX = 54, headH = 150, rowH = 56, rrH = 88, footH = 84, H = chartH + headH + n * rowH + rrH + footH;
  const cv = document.createElement('canvas'), g = cv.getContext('2d'); cv.width = W; cv.height = H;
  const coin = await logoActivo(), marca = await imgLista(BRAND_IMG);
  g.fillStyle = BG; g.fillRect(0, 0, W, H); try { g.drawImage(chart, 0, 0, W, chartH); } catch (_) {}
  const y0 = chartH; g.strokeStyle = 'rgba(255,255,255,.06)'; g.beginPath(); g.moveTo(0, y0 + 0.5); g.lineTo(W, y0 + 0.5); g.stroke();
  const ls = 68, lx = padX, ly = y0 + 28;
  g.save(); g.beginPath(); g.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, 7); g.closePath(); g.fillStyle = coin ? '#fff' : '#141b25'; g.fill();
  if (coin) { g.clip(); try { g.drawImage(coin, lx, ly, ls, ls); } catch (_) {} } g.restore();
  if (!coin) { g.fillStyle = '#E8B84B'; g.font = '800 26px "Plus Jakarta Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((sym || '?')[0], lx + ls / 2, ly + ls / 2 + 1); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; }
  g.strokeStyle = 'rgba(232,184,75,.6)'; g.lineWidth = 2; g.beginPath(); g.arc(lx + ls / 2, ly + ls / 2, ls / 2, 0, 7); g.stroke();
  const tx = lx + ls + 22; g.textAlign = 'left'; g.fillStyle = '#E8B84B'; g.font = '800 36px "Plus Jakarta Sans",sans-serif'; g.fillText('Confluence', tx, y0 + 54);
  g.fillStyle = '#8b95a1'; g.font = '600 17px "IBM Plex Mono",monospace'; g.fillText(`${sym}/USDT   ·   ${String(S.tf).toUpperCase()}   ·   ${hora} UTC   ·   ${precio}`, tx, y0 + 84);
  const colBlock = 250, xs = [padX, Math.round(W / 2 - colBlock / 2), W - padX - colBlock], cols = [['ENTRY', ents, '#e8ecf2'], ['STOP LOSS', sls, '#ff0000'], ['TAKE PROFIT', tps, '#01fe0a']], colY = y0 + headH;
  cols.forEach((c, ci) => { const X = xs[ci]; g.textAlign = 'left'; g.fillStyle = c[2]; g.font = '800 20px "Plus Jakarta Sans",sans-serif'; g.fillText(c[0], X, colY); g.strokeStyle = c[2]; g.globalAlpha = .3; g.beginPath(); g.moveTo(X, colY + 13); g.lineTo(X + colBlock, colY + 13); g.stroke(); g.globalAlpha = 1;
    c[1].forEach((v, i) => { const ry = colY + 46 + i * rowH; g.fillStyle = '#5a6570'; g.font = '700 17px "IBM Plex Mono",monospace'; g.fillText(String(i + 1), X, ry); g.fillStyle = '#eef2f6'; g.font = '800 27px "IBM Plex Mono",monospace'; g.fillText(v, X + 30, ry + 2); }); });
  const rry = colY + 46 + n * rowH + 36; g.textAlign = 'center'; g.fillStyle = '#8b95a1'; g.font = '700 18px "Plus Jakarta Sans",sans-serif'; g.fillText('RISK : REWARD', W / 2 - 60, rry);
  g.fillStyle = '#E8B84B'; g.font = '800 26px "Plus Jakarta Sans",sans-serif'; g.fillText(rrTxt.replace(/ /g, ''), W / 2 + 90, rry + 1);
  const fy = H - footH; g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, fy, W, footH); g.strokeStyle = 'rgba(232,184,75,.35)'; g.beginPath(); g.moveTo(0, fy + 0.5); g.lineTo(W, fy + 0.5); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'middle'; let dx = padX;
  if (marca && marca.naturalWidth) { const mh = 44, mw = marca.naturalWidth * (mh / marca.naturalHeight); try { g.drawImage(marca, padX, fy + (footH - mh) / 2, mw, mh); } catch (_) {} dx = padX + mw + 18; }
  g.fillStyle = '#dfe5ec'; g.font = '700 19px "Plus Jakarta Sans",sans-serif'; g.fillText('decfreedom.com', dx, fy + footH / 2 + 1);
  g.textAlign = 'right'; g.fillStyle = '#E8B84B'; g.font = '800 19px "Plus Jakarta Sans",sans-serif'; g.fillText('Confluence', W - padX, fy + footH / 2 + 1);
  try { const a = document.createElement('a'); a.download = 'DecFreedom-Confluence-' + sym + '-' + S.tf + '-signal.png'; a.href = cv.toDataURL('image/png'); a.click(); } catch (_) {}
}

export { S };
