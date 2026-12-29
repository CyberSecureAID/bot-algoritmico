/* confluence.js · Confluence — sección de Análisis.
 *
 * Una sola gráfica grande que TERMINA en una LÍNEA DIVISORIA punteada, animada e iluminada (estilo Liquidity
 * Pulse): es un muro, las velas nunca pasan detrás de las tarjetas, pero se mueven y hacen zoom libres a la
 * izquierda (historial). Los TRES indicadores de confluencia (MACD, RSI, Estocástico por defecto) van en TRES
 * TARJETAS a la DERECHA de la divisoria. El usuario intercambia cualquiera por cualquiera de los 50 indicadores,
 * los configura y le pone a CADA tarjeta su propia temporalidad (botón junto a la tuerca). El veredicto de
 * confluencia es una CÁPSULA contadora en la barra superior (sin analista). Reutiliza todo lo aprobado:
 * lightweight-charts, cruceta uniforme, barra de dibujo, la librería de indicadores, stream de Trading Demo,
 * Spot/posiciones por orden.js, y export con logo + Entry/Stop/TP.
 */
import { pintarCruceta } from '../../assets/js/niveles/cruceta.js?v=8';
import { abrirSelectorPares, parDe, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=12';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=82';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import { streamVelas, logos as cargarLogos } from '../trading-demo/datos.js?v=3';
import { INDICADORES, calcular, cfgInicial, nombreInd, transformar } from '../indicadores/libreria.js?v=8';
import { montarCapaInd } from '../indicadores/capa.js?v=22';
import { montarAjustes, setTipo } from '../../assets/js/ajustes-grafica.js?v=6';
import { buscarInd, leerConfluencia } from './indicadores.js?v=3';
import { serieVirtual, botonTipo, crearReplay, velasConReplay } from '../../assets/js/velas-replay.js?v=13';   // tipo de vela + replay (los mismos de Chart)
import { decimales as decPrecio, fmtPrecio as fmtPrecioU, formatoLC, aplicarEjeLC } from '../../assets/js/precio.js?v=3';   // formato de precio y eje UNIFORMES de la plataforma
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';   // botón ES / EN del aviso

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;

const TFS = [{ id: '1m', n: '1m' }, { id: '2m', n: '2m' }, { id: '5m', n: '5m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' }, { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '4h', n: '4H' }, { id: '6h', n: '6H' }, { id: '12h', n: '12H' }, { id: '1d', n: '1D' }, { id: '1w', n: '1W' }];
// 2m no existe en Binance: se arma agrupando velas de 1m de 2 en 2 (REST y streaming).
const TF_SYN = { '2m': { base: '1m', factor: 2, baseSeg: 60 } };
const TF_SEG = { '1m': 60, '2m': 120, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '12h': 43200, '1d': 86400, '1w': 604800 };
function tfSegundos(tf) { return TF_SEG[tf] || 900; }
function fmtDur(s) { s = Math.max(0, Math.floor(s)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = s % 60; return h > 0 ? (h + ':' + String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0')) : (String(m).padStart(2, '0') + ':' + String(ss).padStart(2, '0')); }
const BTC = { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', ico: '', cg: 'bitcoin' };
const MIRROR = 'https://api.binance.com/api/v3';
// Icono de la moneda servido por GitHub (spothq) CON CORS, como en Multichart: así el logo SÍ se dibuja en el
// canvas del export sin "contaminarlo" (CoinGecko a veces no manda CORS y el logo salía en blanco).
const ICONO = (s) => 'https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/' + String(s || '').toLowerCase() + '.png';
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
  .cf-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #13151a;flex:0 0 auto;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  .cf-top::-webkit-scrollbar{display:none}
  .cf-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',sans-serif;cursor:pointer;flex:0 0 auto}
  .cf-back:hover{color:#E8B84B;border-color:#C9A84B}
  .cf-sep{width:1px;height:22px;background:#232c38;flex:0 0 auto}
  .cf-sel{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto}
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
  .cf-verbox{flex:0 0 auto;display:flex;align-items:center;justify-content:center;min-width:152px;height:34px;padding:0 6px;border-radius:10px;background:linear-gradient(180deg,#141a22,#0e131a);border:1px solid #1d2026;box-sizing:border-box;margin-right:2px;box-shadow:inset 0 1px 0 rgba(255,255,255,.04)}
  .cf-verbox.bull{border-color:rgba(46,232,106,.5);background:linear-gradient(180deg,rgba(46,232,106,.12),rgba(46,232,106,.05))}
  .cf-verbox.bear{border-color:rgba(255,91,110,.5);background:linear-gradient(180deg,rgba(255,91,110,.12),rgba(255,91,110,.05))}
  .cf-vercount{display:inline-flex;align-items:center;gap:7px;line-height:1}
  .cf-vc-up,.cf-vc-dn{display:inline-flex;align-items:center;gap:3px;font:800 12px 'IBM Plex Mono',monospace;padding:3px 7px;border-radius:7px}
  .cf-vc-up{color:#2ee86a;background:rgba(46,232,106,.1)}
  .cf-vc-dn{color:#ff5b6e;background:rgba(255,91,110,.1)}
  .cf-vc-tot{font:800 11px 'IBM Plex Mono',monospace;color:#8b96a3;padding-left:7px;border-left:1px solid #1d2026}
  .cf-verbox.bull .cf-vc-tot{color:#2ee86a}.cf-verbox.bear .cf-vc-tot{color:#ff5b6e}
  .cf-vc-wait{font:800 13px 'IBM Plex Mono',monospace;color:#8b96a3}
  .cf-ico{width:34px;height:34px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;cursor:pointer;display:grid;place-items:center;flex:0 0 auto;font:800 14px 'IBM Plex Mono',monospace}
  .cf-ico:hover{color:#fff;border-color:#C9A84B}.cf-ico.on{color:#C9A84B;border-color:rgba(201,168,75,.55)}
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
  .cf-osc{flex:1 1 0;min-height:0;position:relative;border-radius:13px;overflow:hidden;background:linear-gradient(180deg,#08090c,#050607);border:1px solid rgba(255,255,255,.1);box-shadow:inset 0 1px 0 rgba(255,255,255,.05),0 4px 14px rgba(0,0,0,.4);transition:transform .16s ease,border-color .16s ease}
  .cf-osc:hover{transform:scale(1.02);border-color:rgba(201,168,75,.5);z-index:3}
  .cf-osc canvas{position:absolute;inset:0;width:100%;height:100%}
  .cf-osc-h{position:absolute;left:0;top:0;right:0;z-index:2;display:flex;align-items:center;gap:7px;padding:6px 8px;pointer-events:none}
  .cf-osc-nm{font:700 11px 'Chakra Petch',sans-serif;letter-spacing:.02em;text-shadow:0 0 10px rgba(0,0,0,.9)}
  .cf-osc-val{font:700 11px 'IBM Plex Mono',monospace;color:#cfd8e3}
  .cf-osc-sp{flex:1 1 auto}
  .cf-osc-b{width:23px;height:23px;border-radius:7px;border:1px solid rgba(255,255,255,.14);background:rgba(5,6,7,.85);color:#aeb9c6;cursor:pointer;display:grid;place-items:center;pointer-events:auto;padding:0}
  .cf-osc-b:hover{color:#E8B84B;border-color:rgba(232,184,75,.55)}.cf-osc-b svg{width:13px;height:13px}
  .cf-osc-tfb{width:auto;min-width:31px;padding:0 6px;font:800 9px 'IBM Plex Mono',monospace;color:#9aa6b3;letter-spacing:.02em}
  .cf-osc-tfb.own{color:#E8B84B;border-color:rgba(232,184,75,.55);background:rgba(232,184,75,.1)}
  .cf-spin{position:absolute;inset:0;display:none;place-items:center;z-index:7;background:rgba(5,7,10,.4)}
  .cf-spin i{width:34px;height:34px;border-radius:50%;border:3px solid #1d2026;border-top-color:#E8B84B;animation:cfsp 1s linear infinite;display:block}
  @keyframes cfsp{to{transform:rotate(1turn)}}
  .cf-hist{position:absolute;left:33%;top:12px;transform:translateX(-50%);z-index:8;background:rgba(13,17,24,.9);border:1px solid #1d2026;border-radius:999px;padding:5px 12px;font:600 11px 'Plus Jakarta Sans';color:#cdd7e2;display:none}
  .cf-cross{position:absolute;inset:0;pointer-events:none;z-index:6}
  .cf-wm{position:absolute;left:64px;bottom:40px;z-index:2;opacity:.85;pointer-events:none}.cf-wm img{height:42px;width:auto;display:block;filter:drop-shadow(0 2px 9px rgba(0,0,0,.95))}
  .cf-goright{position:absolute;right:12px;bottom:30px;z-index:8;width:30px;height:30px;border-radius:50%;border:1px solid #1d2026;background:rgba(13,17,24,.92);color:#aeb9c6;cursor:pointer;display:none;place-items:center}
  .cf-goright:hover{color:#E8B84B;border-color:rgba(232,184,75,.55)}.cf-goright svg{width:15px;height:15px}
  .cf-toast{position:fixed;left:50%;bottom:26px;transform:translate(-50%,12px);z-index:4300;max-width:min(520px,90vw);background:rgba(13,17,24,.97);border:1px solid #C9A84B;border-radius:12px;padding:11px 16px;color:#e8ecf1;font:600 12.5px 'Plus Jakarta Sans',sans-serif;line-height:1.45;box-shadow:0 16px 40px rgba(0,0,0,.5);opacity:0;pointer-events:none;transition:opacity .25s ease,transform .25s ease}
  .cf-toast.on{opacity:1;transform:translate(-50%,0)}
  .cf-menu-wrap{position:fixed;z-index:4200;background:#08090c;border:1px solid #1d2026;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .cf-menu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:210px}
  .cf-mi{height:30px;border-radius:7px;border:1px solid #232c38;background:#0c0d11;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer;padding:0 10px}
  .cf-mi:hover{border-color:#3a4654;color:#eaf0f6}.cf-mi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .cf-pick{position:fixed;inset:0;z-index:10040;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .cf-pick-bx{width:min(560px,100%);max-height:84vh;display:flex;flex-direction:column;background:#0b0f15;border:1px solid #1d2026;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);overflow:hidden}
  .cf-pick-h{display:flex;align-items:center;gap:10px;padding:13px 16px;border-bottom:1px solid #13151a}
  .cf-pick-h b{font:800 15px 'Chakra Petch',sans-serif;color:#E8B84B;flex:1}
  .cf-pick-h input{height:32px;border-radius:8px;border:1px solid #1d2026;background:#08090d;color:#eaf0f6;padding:0 10px;font:600 12px 'Plus Jakarta Sans';outline:none;width:160px}
  .cf-pick-x{width:30px;height:30px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;cursor:pointer}
  .cf-pick-list{padding:10px;overflow:auto;display:grid;grid-template-columns:repeat(2,1fr);gap:6px;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .cf-pick-list::-webkit-scrollbar{width:8px}.cf-pick-list::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px}
  .cf-pi{display:flex;align-items:center;gap:8px;height:38px;padding:0 10px;border-radius:9px;border:1px solid #232c38;background:#0c0d11;color:#cdd7e2;cursor:pointer;font:700 12px 'Plus Jakarta Sans';text-align:left}
  .cf-pi:hover{border-color:#C9A84B;color:#fff}.cf-pi.on{border-color:#c79426;background:rgba(232,184,75,.12)}
  .cf-pi i{width:10px;height:10px;border-radius:3px;flex:0 0 auto}.cf-pi .g{font:600 10px 'IBM Plex Mono',monospace;color:#6b7580;margin-left:auto}
  .cf-modal{position:fixed;inset:0;z-index:10050;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .cf-modal-box{width:min(600px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #1d2026;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .cf-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #13151a;position:sticky;top:0;background:#0b0f15}
  .cf-modal-h b{font:800 17px 'Chakra Petch',sans-serif;color:#E8B84B;flex:1}
  .cf-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;cursor:pointer}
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
  /* temporizador de vela */
  .cf-timer{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#8b96a3;font:700 12px 'IBM Plex Mono',monospace;flex:0 0 auto;white-space:nowrap}
  .cf-timer svg{width:13px;height:13px;opacity:.8}
  .cf-timer b{color:#cfd8e3;font-weight:800;letter-spacing:.03em}
  .cf-timer.cerca b{color:#ff9d3b}
  /* popup de ajustes de tarjeta (una sola ventana, sale directo) */
  .cf-cfg{position:fixed;z-index:4300;width:256px;max-height:min(76vh,540px);overflow-y:auto;overflow-x:hidden;background:linear-gradient(180deg,#08090c,#050607);border:1px solid #1d2026;border-radius:14px;box-shadow:0 22px 54px rgba(0,0,0,.62);padding:12px;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent;font-family:'Plus Jakarta Sans',sans-serif}
  .cf-cfg::-webkit-scrollbar{width:8px}.cf-cfg::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .cf-cfg-h{display:flex;align-items:center;gap:8px;margin:0 0 4px}
  .cf-cfg-h b{flex:1;font:800 13px 'Chakra Petch',sans-serif;color:#E8B84B;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .cf-cfg-x{width:26px;height:26px;border-radius:7px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;cursor:pointer;font-size:13px;flex:0 0 auto}
  .cf-cfg-x:hover{border-color:#C9A84B;color:#E8B84B}
  .cf-cfg-t{font:800 9px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#7d8794;margin:12px 2px 6px}
  .cf-cfg-row{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:7px 2px}
  .cf-cfg-row>span{font:600 11.5px 'Plus Jakarta Sans',sans-serif;color:#b7c0cb}
  .cf-cfg-step{display:inline-flex;align-items:center;gap:5px;flex:0 0 auto}
  .cf-cfg-step button{width:24px;height:24px;border-radius:7px;border:1px solid #1d2026;background:#0c0d11;color:#eaecef;cursor:pointer;font-size:14px;line-height:1;padding:0}
  .cf-cfg-step button:hover{border-color:#C9A84B;color:#E8B84B}
  .cf-cfg-val{width:54px;height:24px;text-align:center;border-radius:7px;border:1px solid #1d2026;background:#0b0f15;color:#eaecef;font:600 12px 'IBM Plex Mono',monospace;outline:none}
  .cf-cfg-val:focus{border-color:#C9A84B}
  .cf-cfg-sld{-webkit-appearance:none;appearance:none;display:block;width:calc(100% - 4px);height:4px;margin:3px 2px 10px;border-radius:3px;background:#1d2026;outline:none;cursor:pointer}
  .cf-cfg-sld::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:15px;height:15px;border-radius:50%;background:#E8B84B;border:2px solid #0b0f15;cursor:grab}
  .cf-cfg-sld::-moz-range-thumb{width:15px;height:15px;border-radius:50%;background:#E8B84B;border:2px solid #0b0f15;cursor:grab}
  .cf-cfg-cols{display:grid;grid-template-columns:repeat(7,1fr);gap:5px;margin:4px 2px 8px}
  .cf-cfg-pc{width:100%;aspect-ratio:1/1;border-radius:6px;border:2px solid transparent;cursor:pointer;padding:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.35)}
  .cf-cfg-pc:hover{border-color:rgba(255,255,255,.7)}.cf-cfg-pc.on{border-color:#fff}
  .cf-cfg-seg{display:flex;gap:5px;margin:4px 2px 9px}
  .cf-cfg-seg button{flex:1;height:26px;border-radius:7px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;cursor:pointer;font:700 10.5px 'Plus Jakarta Sans',sans-serif}
  .cf-cfg-seg button:hover{border-color:#C9A84B}.cf-cfg-seg button.on{background:rgba(232,184,75,.16);border-color:#C9A84B;color:#E8B84B}
  .cf-cfg-sel{width:124px;height:26px;border-radius:7px;border:1px solid #1d2026;background:#0b0f15;color:#eaecef;font:600 11px 'Plus Jakarta Sans',sans-serif;padding:0 6px;outline:none;cursor:pointer}
  .cf-cfg-sel option{background:#0e131a;color:#eaecef}
  .cf-cfg-tgl{width:38px;height:22px;border-radius:12px;border:1px solid #1d2026;background:#0c0d11;cursor:pointer;position:relative;padding:0;flex:0 0 auto}
  .cf-cfg-tgl i{position:absolute;top:2px;left:2px;width:16px;height:16px;border-radius:50%;background:#8b95a1;transition:left .14s,background .14s}
  .cf-cfg-tgl.on{background:rgba(232,184,75,.22);border-color:rgba(232,184,75,.5)}.cf-cfg-tgl.on i{left:18px;background:#E8B84B}
  .cf-cfg-hint{font:500 10px 'Plus Jakarta Sans',sans-serif;color:#6b7580;margin:-2px 2px 8px;line-height:1.35}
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
      <button class="cf-ico" id="cf-ha" title="Chart type"></button>
      <button class="cf-ico" id="cf-replay" title="Bar replay"></button>
      <div class="cf-px"><b id="cf-mark">—</b><i id="cf-chg"></i></div>
      <div class="cf-timer" id="cf-timer" title="Time to next candle"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5"/><path d="M9 2h6"/></svg><b id="cf-timer-v">—</b></div>
      <div class="cf-spacer"></div>
      <div class="cf-verbox" id="cf-verbox"><span class="cf-vercount" id="cf-ver-s">—</span></div>
      <button class="cf-ico cf-sync" id="cf-sync" title="Sync the 3 cards' zoom"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 17H7A5 5 0 0 1 7 7h2"/><path d="M15 7h2a5 5 0 0 1 0 10h-2"/><line x1="8" y1="12" x2="16" y2="12"/></svg></button>
      <button class="cf-ico" id="cf-ind" data-ind title="Indicators on price">I</button>
      <button class="cf-ico" id="cf-combo-btn" title="Recommended combos"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M21 3 9 15"/><path d="M21 16v5h-5"/><path d="M15 15l6 6"/><path d="M3 4l6 6"/></svg></button>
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
    </div>`;
  document.body.appendChild(ov);
  montarTarjetas();
  $('cf-back').onclick = cerrar;
  $('cf-help').onclick = (e) => { e.stopPropagation(); comoFunciona(); };
  // "How it works" guiado (26 dic): 1ª vez recorrido completo (y al entrar por primera vez tras el disclaimer); despues, la guia escrita.
  import(new URL('../../assets/js/tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('../../assets/js/tutor/guias/confluence.js?v=1', import.meta.url).href);
    const vivo = () => !!document.getElementById('cf-cvwrap') && !document.querySelector('.cf-discov'); const hb = $('cf-help'); if (!hb) return;
    hb.onclick = async (e) => { e.stopPropagation(); if (TU.primeraVez('confluence')) await TU.guiar({ id: 'confluence', pasos: G.pasos(), vivo }); else comoFunciona(); };
    let n = 0; const esp = setInterval(() => { n++; if (!document.getElementById('cf-cvwrap') || n > 600) { clearInterval(esp); return; } if (document.querySelector('.cf-discov')) return; clearInterval(esp); TU.autoArrancar({ id: 'confluence', pasos: G.pasos, espera: 3000, vivo }); }, 500);
  }).catch(() => {});
  $('cf-parsel').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('cf-parsel'), { actual: S.activo.id, soloCripto: true, alSeleccionar: (id, p) => { S.activo = { id: p.id, s: p.s, n: p.n, grupo: 'cripto', ico: p.ico || '', cg: p.cg || '' }; S._hayMas = true; S._vistaSet = false; pintarPar(); cargar(); } }); };
  $('cf-tfsel').onclick = (e) => { e.stopPropagation(); if (_menu) { cerrarMenu(); return; } menuTf($('cf-tfsel')); };
  botonTipo($('cf-ha'), { clave: 'confluence', serie: null, es: () => S.lang === 'es', onCambio: (t) => { try { S.serie && S.serie.cambiarTipo(t); } catch (_) {} } });   // botón de las velitas (los 12 tipos, como en Chart); antes solo alternaba Heikin Ashi
  if (S.sync == null) S.sync = false;   // desactivado por defecto
  $('cf-sync').classList.toggle('on', S.sync);
  $('cf-sync').onclick = () => { S.sync = !S.sync; $('cf-sync').classList.toggle('on', S.sync); };
  $('cf-exp').onclick = exportar;
  $('cf-goright').onclick = irAlPresente;
  $('cf-combo-btn').onclick = combinacionRecomendada;
  actualizarBtnsIdioma();
  pintarPar(); pintarTf();
  try { cargarLogos().then((g) => { S.logos = g || {}; pintarPar(); }).catch(() => {}); } catch (_) {}
  cursorTracking();
  await cargar();
  if (!discOK()) mostrarDisc();
}
function montarTarjetas() {
  const ow = $('cf-oscwrap'); if (!ow) return;
  cerrarCfg();   // los botones se recrean; cierra el popup de ajustes para no dejarlo colgado
  const tfLbl = (id) => (TFS.find((t) => t.id === id) || { n: id }).n;
  ow.innerHTML = S.slots.map((_, i) => `<div class="cf-osc" id="cf-osc-${i}"><canvas id="cf-osc-cv-${i}"></canvas><div class="cf-osc-h"><span class="cf-osc-nm" id="cf-osc-nm-${i}"></span><span class="cf-osc-val" id="cf-osc-val-${i}"></span><span class="cf-osc-sp"></span><button class="cf-osc-b cf-osc-tfb${(S.slots[i].tf && S.slots[i].tf !== S.tf) ? ' own' : ''}" id="cf-osc-tf-${i}" title="Card timeframe">${tfLbl(S.slots[i].tf || S.tf)}</button><button class="cf-osc-b" id="cf-osc-cfg-${i}" title="Configure">${IC.gear}</button><button class="cf-osc-b" id="cf-osc-swap-${i}" title="Swap indicator">${IC.swap}</button></div></div>`).join('');
  const AXV = 46, AXH = 22;   // ancho de la franja de valores (derecha) y alto de la franja de fechas (abajo)
  S.slots.forEach((sl, i) => { sl.canvas = $('cf-osc-cv-' + i); const g = $('cf-osc-cfg-' + i), sw = $('cf-osc-swap-' + i), cv = sl.canvas;
    if (g) g.onclick = (e) => { e.stopPropagation(); abrirConfig(i); };
    if (sw) sw.onclick = (e) => { e.stopPropagation(); pickerSlot(i); };
    const tb = $('cf-osc-tf-' + i); if (tb) tb.onclick = (e) => { e.stopPropagation(); menuTfCard(i, tb); };
    if (cv) {
      // Tres zonas en cada tarjeta, como una gráfica de verdad. TODO es LOCAL a las tarjetas: NUNCA tocan la
      // gráfica grande (esa se mueve sola con el cursor sobre las velas).
      //  · franja DERECHA (eje de valores): cursor ns-resize, arrastre vertical = estira/contrae el rango.
      //  · franja ABAJO (eje de fechas): cursor ew-resize, arrastre horizontal = acerca/aleja en el tiempo.
      //  · cuerpo: cursor grab, arrastre horizontal = mueve en el tiempo, arrastre VERTICAL = sube/baja el valor
      //    (igual que se puede agarrar y subir/bajar la gráfica grande). Todo LOCAL a la tarjeta.
      //  El botón de sincronía (arriba) decide si el tiempo afecta a LAS 3 tarjetas o solo a la de abajo del cursor.
      const zona = (e) => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return (x > r.width - AXV) ? 'val' : (y > r.height - AXH) ? 'time' : 'body'; };
      cv.style.cursor = 'grab';
      cv.addEventListener('mousemove', (e) => { if (_dragOsc || _dragT) return; const z = zona(e); cv.style.cursor = z === 'val' ? 'ns-resize' : z === 'time' ? 'ew-resize' : 'grab'; });
      cv.addEventListener('mousedown', (e) => { const z = zona(e); e.preventDefault(); e.stopPropagation();
        if (z === 'val') { _dragOsc = { sl, y0: e.clientY, lo: sl._lo, hi: sl._hi }; }
        else { const b = cardRango(sl); _dragT = { sl, mode: z === 'time' ? 'zoom' : 'pan', x0: e.clientX, y0: e.clientY, from0: b.from, to0: b.to, lo0: sl._lo, hi0: sl._hi, plotW: Math.max(40, cv.clientWidth - 46), plotH: Math.max(40, cv.clientHeight - 44), vmoved: false }; document.body.style.cursor = z === 'time' ? 'ew-resize' : 'grabbing'; }
      });
      cv.addEventListener('dblclick', (e) => { e.preventDefault(); e.stopPropagation(); if (zona(e) === 'val') { if (S.sync) S.slots.forEach((s) => s.view = null); else sl.view = null; } else { setTv(sl, null, null); sl.view = null; } });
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
        else { const bs = _dragT.plotW / Math.max(1, span), db = dx / bs; setTv(_dragT.sl, _dragT.from0 - db, _dragT.to0 - db);
          // Pan VERTICAL del cuerpo: subir/bajar mueve el rango de valores de ESA tarjeta (como la gráfica grande).
          // Solo se activa con movimiento vertical real (>2px) para no congelar el autoajuste en un arrastre horizontal.
          const dy = e.clientY - _dragT.y0;
          if (_dragT.vmoved || Math.abs(dy) > 2) { _dragT.vmoved = true; const lo0 = _dragT.lo0, hi0 = _dragT.hi0;
            if (lo0 != null && hi0 != null && isFinite(lo0) && isFinite(hi0) && hi0 > lo0) { const dv = dy / Math.max(1, _dragT.plotH) * (hi0 - lo0); _dragT.sl.view = { lo: lo0 + dv, hi: hi0 + dv }; } }
        }
      }
    });
    window.addEventListener('mouseup', () => { _dragOsc = null; _dragT = null; document.body.style.cursor = ''; });
  }
}
// Velas que dibuja una tarjeta: las suyas propias (temporalidad distinta) o, si sigue a la grande, S.velas.
function cardVelas(sl) { return (sl && sl.tf && sl.tf !== S.tf && sl.velasTf && sl.velasTf.length) ? sl.velasTf : S.velas; }
// ¿La tarjeta tiene temporalidad propia (otro espacio de índices que la gráfica grande)?
function cardPropia(sl) { return !!(sl && sl.tf && sl.tf !== S.tf); }
// Dos tarjetas comparten espacio de tiempo solo si su temporalidad efectiva coincide (para la sincronía).
function mismoEspacio(a, b) { return (a.tf || S.tf) === (b.tf || S.tf); }
// Ventana de tiempo de una tarjeta: la suya propia (sl.tv) o, si no la ha tocado, la de la gráfica grande
// (o sus últimas velas, si usa temporalidad propia: ahí los índices de la grande no valen).
function cardRango(sl) { if (sl.tv) return { from: sl.tv.from, to: sl.tv.to }; if (cardPropia(sl)) { const vs = cardVelas(sl); return { from: Math.max(0, vs.length - 150), to: Math.max(1, vs.length - 1) }; } const v = S._vr; return v ? { from: v.from, to: v.to } : { from: 0, to: Math.max(1, S.velas.length - 1) }; }
// Fija la ventana de una tarjeta. Con sincronía ON afecta a las que comparten temporalidad; OFF solo a la del
// cursor. null = volver a seguir a la grande (o a sus propias últimas velas).
function setTv(sl, from, to) {
  if (from == null) { if (S.sync) S.slots.forEach((s) => { if (mismoEspacio(s, sl)) s.tv = null; }); else sl.tv = null; return; }
  if (S.sync) S.slots.forEach((s) => { if (mismoEspacio(s, sl)) s.tv = { from, to }; }); else sl.tv = { from, to };
}
/* ════════════ ajustes de tarjeta (una sola ventana, sale DIRECTO al tocar la tuerca) ════════════ */
let _cfgPop = null, _cfgDoc = null;
const CFG_PAL = ['#E8B84B', '#49b6ff', '#2ee86a', '#ff5b6e', '#b07cff', '#2ee8c6', '#ff8fbf', '#ffa64d', '#8bd3ff', '#a3e635', '#f59e0b', '#ffffff', '#9aa7b5', '#22d3ee'];
function cerrarCfg() { if (_cfgPop) { _cfgPop.remove(); _cfgPop = null; } if (_cfgDoc) { document.removeEventListener('mousedown', _cfgDoc, true); _cfgDoc = null; } }
function nivelLabels(def, n, es) {
  if (def.rango && n >= 2) return es ? ['Sobreventa', 'Sobrecompra'] : ['Oversold', 'Overbought'];
  if (n === 2) return es ? ['Inferior', 'Superior'] : ['Lower', 'Upper'];
  if (n === 1) return [es ? 'Nivel' : 'Level'];
  return Array.from({ length: n }, (_, k) => (es ? 'Nivel ' : 'Level ') + (k + 1));
}
function nivelStep(def) { const r = def.ref || []; const mx = Math.max(1, ...r.map((x) => Math.abs(x))); return mx <= 2 ? 0.1 : 1; }
function abrirConfig(i) {
  const sl = S.slots[i], anchor = $('cf-osc-cfg-' + i) || $('cf-osc-' + i); if (!sl || !anchor) return;
  if (_cfgPop && _cfgPop.dataset.i === String(i)) { cerrarCfg(); return; }
  cerrarCfg();
  const def = sl.def, cfg = sl.cfg, es = S.lang === 'es';
  const onCh = () => { recalcular(); renderAnalista(); };
  const ref0 = efRef(sl).slice();
  const stepper = (key, val, step) => `<div class="cf-cfg-step"><button data-dec="${key}" data-step="${step}">−</button><input class="cf-cfg-val" data-val="${key}" value="${val}" inputmode="decimal"><button data-inc="${key}" data-step="${step}">+</button></div>`;
  const row = (lbl, inner) => `<div class="cf-cfg-row"><span>${esc(lbl)}</span>${inner}</div>`;
  let html = `<div class="cf-cfg-h"><b>${esc(def.nom)}</b><button class="cf-cfg-x" id="cf-cfg-x" title="${es ? 'Cerrar' : 'Close'}">✕</button></div>`;
  if (def.params && def.params.length) { html += `<div class="cf-cfg-t">${es ? 'Parámetros' : 'Parameters'}</div>`;
    def.params.forEach((p) => { html += row(p.lbl || p.k, stepper('P:' + p.k, cfg[p.k], p.step || 1)); }); }
  if (def.op && def.op.length) { html += `<div class="cf-cfg-t">${es ? 'Opciones' : 'Options'}</div>`;
    def.op.forEach((o) => {
      if (o.kind === 'toggle') html += row(o.lbl, `<button class="cf-cfg-tgl ${cfg[o.k] ? 'on' : ''}" data-tgl="O:${o.k}"><i></i></button>`);
      else if (o.kind === 'choice') html += row(o.lbl, `<select class="cf-cfg-sel" data-sel="O:${o.k}">${(o.opts || []).map(([v, l]) => `<option value="${v}" ${cfg[o.k] === v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`);
      else html += row(o.lbl + (o.suf ? ` (${o.suf})` : ''), stepper('O:' + o.k, cfg[o.k], o.step || 1));
    }); }
  if (ref0.length) { const labels = nivelLabels(def, ref0.length, es), st = nivelStep(def), lv = Array.isArray(cfg._lv) ? cfg._lv : ref0;
    html += `<div class="cf-cfg-t">${es ? 'Niveles (líneas)' : 'Levels (lines)'}</div>`;
    lv.forEach((v, k) => { html += row(labels[k], stepper('L:' + k, v, st)); });
    html += `<div class="cf-cfg-hint">${es ? 'Acerca o aleja estas líneas para hacer el indicador más o menos sensible.' : 'Move these lines closer or farther to make the indicator more or less sensitive.'}</div>`; }
  html += `<div class="cf-cfg-t">${es ? 'Estilo' : 'Style'}</div>`;
  html += `<div class="cf-cfg-cols">${CFG_PAL.map((c) => `<button class="cf-cfg-pc ${c.toLowerCase() === String(cfg.col).toLowerCase() ? 'on' : ''}" data-col="${c}" style="background:${c}"></button>`).join('')}</div>`;
  html += row(es ? 'Grosor' : 'Thickness', stepper('S:gr', cfg.gr || 2, 0.5));
  html += row(es ? 'Opacidad %' : 'Opacity %', stepper('S:op', cfg.op == null ? 100 : cfg.op, 5));
  html += `<div class="cf-cfg-row"><span>${es ? 'Línea' : 'Line'}</span></div><div class="cf-cfg-seg">${[['solid', es ? 'Sólida' : 'Solid'], ['dashed', es ? 'Guiones' : 'Dashed'], ['dotted', es ? 'Puntos' : 'Dotted']].map(([v, l]) => `<button class="${(cfg.ls || 'solid') === v ? 'on' : ''}" data-ls="${v}">${l}</button>`).join('')}</div>`;
  html += row(es ? 'Suavizado' : 'Smoothing', stepper('S:suave', cfg.suave || 0, 1));
  html += row(es ? 'Offset (barras)' : 'Offset (bars)', stepper('S:desp', cfg.desp || 0, 1));
  html += row(es ? 'Etiqueta de valor' : 'Value label', `<button class="cf-cfg-tgl ${cfg.tag ? 'on' : ''}" data-tgl="S:tag"><i></i></button>`);
  const pop = document.createElement('div'); pop.className = 'cf-cfg'; pop.id = 'cf-cfg'; pop.dataset.i = String(i); pop.innerHTML = html;
  document.body.appendChild(pop); _cfgPop = pop;
  const r = anchor.getBoundingClientRect();
  let left = Math.min(r.right - pop.offsetWidth, window.innerWidth - pop.offsetWidth - 8); left = Math.max(8, left);
  let top = r.bottom + 6; if (top + pop.offsetHeight > window.innerHeight - 8) top = Math.max(8, window.innerHeight - pop.offsetHeight - 8);
  pop.style.left = left + 'px'; pop.style.top = top + 'px';
  pop.addEventListener('mousedown', (e) => e.stopPropagation());
  const kindOf = (key) => key[0], rawOf = (key) => key.slice(2);
  const curVal = (key) => { const k = rawOf(key); if (kindOf(key) === 'L') return (Array.isArray(cfg._lv) ? cfg._lv[+k] : ref0[+k]) || 0; return +cfg[k] || 0; };
  const clampSet = (key, val) => { const kind = kindOf(key), k = rawOf(key);
    if (kind === 'P') { const p = (def.params || []).find((x) => x.k === k) || {}; const step = p.step || 1, min = p.min != null ? p.min : 1, max = p.max != null ? p.max : 400; let nv = Math.max(min, Math.min(max, val)); nv = step >= 1 ? Math.round(nv) : Math.round(nv / step) * step; cfg[k] = Math.round(nv * 1000) / 1000; }
    else if (kind === 'O') { const o = (def.op || []).find((x) => x.k === k) || {}; const step = o.step || 1, min = o.min != null ? o.min : 0, max = o.max != null ? o.max : 1e9; let nv = Math.max(min, Math.min(max, val)); nv = step >= 1 ? Math.round(nv) : Math.round(nv / step) * step; cfg[k] = Math.round(nv * 1000) / 1000; }
    else if (kind === 'L') { if (!Array.isArray(cfg._lv)) cfg._lv = ref0.slice(); cfg._lv[+k] = Math.round(val * 1000) / 1000; }
    else if (k === 'gr') cfg.gr = Math.max(0.5, Math.min(8, Math.round(val * 2) / 2));
    else if (k === 'op') cfg.op = Math.max(5, Math.min(100, Math.round(val)));
    else if (k === 'suave') cfg.suave = Math.max(0, Math.min(50, Math.round(val)));
    else if (k === 'desp') cfg.desp = Math.max(-50, Math.min(50, Math.round(val)));
    onCh(); };
  const refreshInput = (key) => { const inp = pop.querySelector('[data-val="' + key + '"]'); if (inp) inp.value = curVal(key); };
  pop.querySelectorAll('[data-dec]').forEach((b) => b.onclick = () => { const key = b.dataset.dec; clampSet(key, curVal(key) - (+b.dataset.step)); refreshInput(key); });
  pop.querySelectorAll('[data-inc]').forEach((b) => b.onclick = () => { const key = b.dataset.inc; clampSet(key, curVal(key) + (+b.dataset.step)); refreshInput(key); });
  pop.querySelectorAll('.cf-cfg-val').forEach((inp) => inp.onchange = () => { const key = inp.dataset.val, nv = parseFloat(inp.value); if (isFinite(nv)) clampSet(key, nv); refreshInput(key); });
  pop.querySelectorAll('[data-tgl]').forEach((b) => b.onclick = () => { const k = rawOf(b.dataset.tgl); cfg[k] = !cfg[k]; b.classList.toggle('on', cfg[k]); onCh(); });
  pop.querySelectorAll('[data-sel]').forEach((s) => s.onchange = () => { cfg[rawOf(s.dataset.sel)] = s.value; onCh(); });
  pop.querySelectorAll('[data-ls]').forEach((b) => b.onclick = () => { cfg.ls = b.dataset.ls; cfg.dash = cfg.ls === 'dashed'; pop.querySelectorAll('[data-ls]').forEach((x) => x.classList.toggle('on', x === b)); onCh(); });
  pop.querySelectorAll('[data-col]').forEach((b) => b.onclick = () => { cfg.col = b.dataset.col; pop.querySelectorAll('[data-col]').forEach((x) => x.classList.toggle('on', x === b)); onCh(); });
  const xb = $('cf-cfg-x'); if (xb) xb.onclick = cerrarCfg;
  _cfgDoc = (ev) => { if (pop.contains(ev.target) || (anchor && anchor.contains(ev.target))) return; cerrarCfg(); };
  setTimeout(() => { if (_cfgDoc) document.addEventListener('mousedown', _cfgDoc, true); }, 0);
}
function remontarCapa() {   // la capa de indicadores cuelga de la serie: al cambiar el tipo de vela se vuelve a montar
  try { if (S.capa) S.capa.destruir(); } catch (_) {} S.capa = null;
  try { S.capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('cf-cvwrap'), el: $('cf-ind'), getVelas: () => S.velas, maxOsc: 0, lang: () => S.lang }); } catch (_) { S.capa = null; }
}
function cerrar() {
  cerrarCfg(); try { S._rep && S._rep.destruir(); } catch (_) {} S._rep = null;
  S._loadGen++; try { if (S._stream) S._stream.cerrar(); } catch (_) {} S._stream = null; S._streamKey = '';
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null; try { clearInterval(S._anTimer); } catch (_) {} S._anTimer = null;
  try { if (S.capa) S.capa.destruir(); } catch (_) {} S.capa = null;
  try { if (S.chart) S.chart.remove(); } catch (_) {} S.chart = null; S.serie = null;
  cerrarMenu(); const m = $('cf-modal'); if (m) m.remove(); const pk = $('cf-pick'); if (pk) pk.remove();
  const ov = $('cf-overlay'); if (ov) ov.remove();
}
function actualizarBtnsIdioma() {
  const es = S.lang === 'es';
  const b = $('cf-back'); if (b) b.innerHTML = IC.back + (es ? 'Volver' : 'Back');
  const sy = $('cf-sync'); if (sy) sy.title = es ? 'Sincronizar el zoom de las tarjetas' : "Sync the cards' zoom";
  const hp = $('cf-help'); if (hp) hp.title = es ? 'Cómo funciona' : 'How it works';
  const hv = $('cf-ha'); if (hv) hv.title = es ? 'Tipo de gráfica' : 'Chart type'; const rv = $('cf-replay'); if (rv) rv.title = es ? 'Reproducción de velas' : 'Bar replay';
  const ii = $('cf-ind'); if (ii) ii.title = es ? 'Indicadores sobre el precio' : 'Indicators on price';
  const cb = $('cf-combo-btn'); if (cb) cb.title = es ? 'Combinaciones recomendadas' : 'Recommended combos';
  const ex = $('cf-exp'); if (ex) ex.title = es ? 'Exportar imagen' : 'Export image';
}

/* ════════════ par / tf ════════════ */
function pintarPar() {
  const id = $('cf-parid'); if (id) id.textContent = S.activo.id;
  const lg = $('cf-parlogo'); if (!lg) return;
  let url = (S.activo.cg && S.logos && S.logos[S.activo.cg]) || null;
  // Respaldo: la misma caché de logos que usa el selector de pares (CoinGecko, guardada un día). Así el logo
  // del par SELECCIONADO aparece aunque el fetch propio falle.
  if (!url && S.activo.cg) { try { const g = JSON.parse(localStorage.getItem('aurex-logos') || 'null'); if (g && g.datos) url = g.datos[S.activo.cg]; } catch (_) {} }
  if (!url && S.activo.ico) url = S.activo.ico;
  if (url) { lg.style.backgroundImage = `url(${url})`; lg.style.backgroundSize = 'cover'; lg.style.backgroundPosition = 'center'; lg.textContent = ''; }
  else { lg.style.backgroundImage = ''; lg.textContent = (S.activo.id || '?')[0]; }
}
function pintarTf() { const a = $('cf-tfn'); if (a) a.textContent = (TFS.find((t) => t.id === S.tf) || TFS[1]).n; }
let _menu = null, _dragOsc = null, _dragT = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTf(ancla) {
  cerrarMenu(); const m = document.createElement('div'); m.className = 'cf-menu-wrap'; _menu = m;
  m.innerHTML = `<div class="cf-menu">${TFS.map((t) => `<button class="cf-mi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('')}</div>`;
  document.body.appendChild(m); const r = ancla.getBoundingClientRect(); m.style.left = Math.max(8, r.left) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { cerrarMenu(); S._rep.confirmar(S.lang === 'es' ? 'cambiar la temporalidad' : 'change the timeframe', () => b.onclick()); return; } S.tf = b.dataset.tf; cerrarMenu(); pintarTf(); S._hayMas = true; S._vistaSet = false; cargar(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}
// Menú de temporalidad de UNA tarjeta: idéntico menú (1m..1w) pero afecta solo a esa tarjeta, no a la gráfica.
function menuTfCard(i, ancla) {
  cerrarMenu(); const sl = S.slots[i]; if (!sl) return; const m = document.createElement('div'); m.className = 'cf-menu-wrap'; _menu = m;
  const cur = sl.tf || S.tf;
  m.innerHTML = `<div class="cf-menu">${TFS.map((t) => `<button class="cf-mi ${t.id === cur ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('')}</div>`;
  document.body.appendChild(m); const r = ancla.getBoundingClientRect();
  // Las tarjetas están a la derecha: alinea el menú por su borde derecho para que no se salga de la pantalla.
  m.style.left = Math.max(8, Math.min(r.right - 214, window.innerWidth - 224)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { setCardTf(i, b.dataset.tf); cerrarMenu(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}
function setCardTf(i, tf) {
  const sl = S.slots[i]; if (!sl) return;
  sl.tf = tf; sl.tv = null; sl.view = null; sl.velasTf = null;   // reinicia la ventana al nuevo espacio de índices
  const b = $('cf-osc-tf-' + i); if (b) { b.textContent = (TFS.find((t) => t.id === tf) || { n: tf }).n; b.classList.toggle('own', !!(tf && tf !== S.tf)); }
  if (tf && tf !== S.tf) cargarCardTf(sl);
}
// Descarga las velas de la temporalidad propia de una tarjeta (solo datos: mismo espejo que la gráfica grande).
async function cargarCardTf(sl) {
  if (!sl || !sl.tf || sl.tf === S.tf) { sl.velasTf = null; return; }
  const gen = S._loadGen, sym = S.activo.s, tf = sl.tf;
  try { const v = await klines(sym, tf, null, 1000); if (gen !== S._loadGen || sl.tf !== tf) return; if (v && v.length > 5) { sl.velasTf = v; sl.tv = null; sl.view = null; } } catch (_) {}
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
  ov.querySelectorAll('.cf-pi').forEach((b) => b.onclick = () => { const oldTf = S.slots[i].tf; S.slots[i] = nuevoSlot(b.dataset.id); S.slots[i].tf = oldTf; ov.remove(); montarTarjetas(); if (oldTf && oldTf !== S.tf) cargarCardTf(S.slots[i]); recalcular(); S._anKey = ''; renderAnalista(); });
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
function datosVela() { return S.velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })); }   // el tipo (Heikin Ashi, huecas, línea…) lo aplica la serie virtual
async function cargar() {
  if (S._rep && (S._rep.activo() || S._rep.eligiendo())) S._rep.salir(true);   // otro par/TF: se sale del replay
  const gen = (S._loadGen = (S._loadGen | 0) + 1), sp = $('cf-spin'); if (sp) sp.style.display = 'grid';
  try {
    await lib(); const v = await klines(S.activo.s, S.tf, null, 1000); if (gen !== S._loadGen) return;
    if (!v || v.length < 40) { if (sp) sp.style.display = 'none'; return; }
    S.velas = v; S._hayMas = v.length >= 1000;
    // Datos nuevos (cambio de par o temporalidad): las tarjetas vuelven a fijar su ventana a partir del nuevo
    // rango. Si no, su ventana vieja apunta a índices que ya no existen y la tarjeta sale EN BLANCO.
    S.slots.forEach((s) => { s.tv = null; s.view = null; s.velasTf = null; }); S._lastEb = null;
    // Las tarjetas con temporalidad propia descargan sus velas aparte (par o tf grande cambiaron).
    S.slots.forEach((s) => { if (s.tf && s.tf !== S.tf) cargarCardTf(s); });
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
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } },
    // La gráfica TERMINA en la divisoria (ver layoutTarjetas), así que el arrastre es LIBRE sin que las velas se
    // metan detrás de las tarjetas: se mueve a la izquierda cuanto quiera (historial). La ruedita hace zoom.
    handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
    handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
  });
  S.chart = chart; aplicarEjeLC(chart);
  const vela = serieVirtual({ clave: 'confluence', chart, LC, opciones: { priceLineVisible: true, lastValueVisible: true }, onCambio: () => remontarCapa() });   // serie "virtual": velas, huecas, barras, línea… (botón de las velitas)
  vela.setData(datosVela()); S.serie = vela;
  if (!S._velasFull) S._velasFull = velasConReplay(S, () => S._rep);   // durante el replay, S.velas = solo las velas visibles: tarjetas, confluencia, analista e indicadores reaccionan vela a vela
  try { S._rep && S._rep.destruir(); } catch (_) {}
  S._rep = crearReplay({ host: $('cf-cvwrap'), chart, boton: $('cf-replay'), es: () => S.lang === 'es', getVelas: () => S._velasFull(),
    aplicar: (vis, viva) => { try { S.serie.setData(vis); if (viva) S.serie.update(viva); } catch (_) {} try { S.capa && S.capa.recalc(); } catch (_) {} recalcular(); marcarPrecio(); S._anKey = ''; try { renderAnalista(); } catch (_) {} },
    vivo: (c) => { try { S.serie.update(c); } catch (_) {} },
    alSalir: () => { try { S.serie.setData(datosVela()); } catch (_) {} try { S.capa && S.capa.recalc(); } catch (_) {} recalcular(); marcarPrecio(); S._anKey = ''; try { renderAnalista(); } catch (_) {} try { S.chart.timeScale().scrollToRealTime(); } catch (_) {} } });
  aplicarPrecision(S.velas);
  const V = S.velas, ts = chart.timeScale();
  try { if (!S._vistaSet) { ts.setVisibleLogicalRange({ from: Math.max(0, V.length - 150), to: V.length + 8 }); S._vistaSet = true; } } catch (_) {}
  try { ts.subscribeVisibleLogicalRangeChange(onRango); } catch (_) {}
  NIV.seccion = 'confluence';
  try { S.barra = montarBarra($('cf-cvwrap')); } catch (_) { S.barra = null; }
  try { S.capa = montarCapaInd({ chart, serie: vela, body: $('cf-cvwrap'), el: $('cf-ind'), getVelas: () => S.velas, maxOsc: 0, lang: () => S.lang }); } catch (_) { S.capa = null; }
  // Ajustes de gráfica compartidos (⚙): velas, cuadrícula, cursor. Aquí además el tipo Velas / Heikin Ashi, que
  // Confluence ya soporta con S.heikin + datosVela(). El botón se coloca junto a la divisoria en layoutTarjetas.
  try { S._aj = montarAjustes({ host: $('cf-cvwrap'), getChart: () => S.chart, getSeries: () => [S.serie], caps: { cursor: false }, getLang: () => S.lang }); } catch (_) {}
  conectarOrdenes();
  if (!S._raf) rafLoop();
}
const precisionDe = decPrecio;   // regla única (assets/js/precio.js)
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
    // Mantener la ventana de cada tarjeta sobre sus mismas velas. Las de temporalidad propia NO se desplazan:
    // sus índices apuntan a su propio array (sl.velasTf), no a S.velas.
    S.slots.forEach((s) => { if (s.tv && !cardPropia(s)) { s.tv.from += nuevas.length; s.tv.to += nuevas.length; } });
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
// Cuenta regresiva a la próxima vela de la GRÁFICA GRANDE. Se calcula del tiempo REAL de la última vela
// (apertura + intervalo), no de un contador propio: cuando llega una vela nueva el stream mueve ese tiempo y el
// contador se reinicia solo. Si llega a 0 y la vela aún no ha cambiado (lag del servidor) se queda en 00:00 en
// vez de irse a negativo: así nunca hay desfase.
function actualizarTimer() {
  const el = $('cf-timer-v'), box = $('cf-timer'); if (!el) return;
  if (!S.velas || !S.velas.length) { el.textContent = '—'; return; }
  const seg = tfSegundos(S.tf), last = S.velas[S.velas.length - 1], rem = Math.max(0, (last.time + seg) - Date.now() / 1000);
  el.textContent = fmtDur(rem); if (box) box.classList.toggle('cerca', rem <= 10);
}
function onKline(k) {
  if (!S.serie) return; if (S._rep && S._rep.tick()) return;   // replay activo: el stream no pinta const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v }; if (!(c.close > 0)) return;
  const last = S.velas[S.velas.length - 1]; let nueva = false;
  if (last && c.time === last.time) S.velas[S.velas.length - 1] = c; else if (!last || c.time > last.time) { S.velas.push(c); nueva = true; if (S.velas.length > 3000) S.velas.shift(); } else return;
  if (nueva) { S._eDispC = c.open; S._eDispH = c.open; S._eDispL = c.open; } else if (S._eDispC == null) { S._eDispC = c.close; S._eDispH = c.high; S._eDispL = c.low; }
  S._eTarget = c; easeVela(); marcarPrecio();
  if (S.capa) { try { S.capa.recalc(); } catch (_) {} }
  // El veredicto se basa en velas CERRADAS: solo se recalcula al cerrar una vela nueva, no en cada tick.
  // Así el analista deja de cambiar su dictamen cada segundo.
  if (nueva) { recalcular(); renderAnalista(); }
}

/* ════════════ geometría (idéntica a Catalyst: dibujos anclados) ════════════ */
function geoBar() {
  const chart = S.chart, serie = S.serie, body = $('cf-cvwrap'); if (!chart || !serie || !body || !S.velas.length) return null;
  let ts; try { ts = chart.timeScale(); } catch (_) { return null; }
  const Wfull = body.clientWidth, H = body.clientHeight;
  // W = la DIVISORIA, no el ancho total: así el lienzo de dibujos y la banda del eje terminan en la divisoria y
  // NUNCA se pintan sobre las tarjetas. x1 (plot) sigue siendo el ancho real de la gráfica (sin su eje).
  const W = (S._divX && S._divX > 0) ? S._divX : Wfull;
  let x1f; try { x1f = ts.width(); } catch (_) { x1f = W; } if (!(x1f > 0)) x1f = W; if (x1f > W) x1f = W;
  const x1 = x1f;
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
  const wrap = $('cf-cvwrap'), ow = $('cf-oscwrap'), dl = $('cf-divline'), cv = $('cf-cv'); if (!wrap || !S.chart) return;
  // El ancho se toma del CONTENEDOR (fijo), no de la gráfica, para no crear un bucle al reencoger la gráfica.
  const wrapW = wrap.clientWidth, H = wrap.clientHeight;
  let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const cardsW = Math.max(230, Math.min(380, wrapW * 0.4)), left = Math.max(140, wrapW - cardsW), h = Math.max(60, H - tsH);
  S._divX = left;
  // TOPE REAL: la gráfica grande TERMINA en la línea divisoria (su ancho = divisoria). Así las velas nunca pueden
  // pasar al lado de las tarjetas; se mueven y hacen zoom libres a la izquierda, pero hay un muro a la derecha.
  if (cv) { cv.style.left = '0px'; cv.style.right = 'auto'; cv.style.width = left + 'px'; }
  if (ow) { ow.style.left = left + 'px'; ow.style.width = (wrapW - left) + 'px'; ow.style.top = '0px'; ow.style.height = h + 'px'; }
  if (dl) { dl.style.left = (left - 1) + 'px'; dl.style.top = '0px'; dl.style.height = h + 'px'; }
  // Botón "volver al presente" pegado a la esquina inferior DERECHA de la gráfica (justo antes de la divisoria),
  // sobre el eje de tiempo, no detrás de las tarjetas.
  const gr = $('cf-goright'); if (gr) { gr.style.left = (left - 42) + 'px'; gr.style.right = 'auto'; gr.style.bottom = (tsH + 10) + 'px'; }
  // Botón ⚙ de ajustes: esquina superior derecha de la GRÁFICA (justo antes de la divisoria), no sobre las tarjetas.
  const aj = wrap.querySelector(':scope > .ajg-btn'); if (aj) { aj.style.left = (left - 40) + 'px'; aj.style.right = 'auto'; }
}

/* ════════════ loop ════════════ */
function rafLoop() {
  S._raf = requestAnimationFrame(rafLoop);
  layoutTarjetas();
  const nowSec = Math.floor(Date.now() / 1000); if (nowSec !== S._timerSec) { S._timerSec = nowSec; actualizarTimer(); }
  dibujarCruz();
  if (S.barra) { const gb = geoBar(); if (gb) { try { S.barra.redibujar(gb, S.velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })), S.activo.s); } catch (_) {} } }
  const fx = $('cf-fx'), wrap = $('cf-cvwrap'); if (fx && wrap) {
    const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (W && H) {
      if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
      const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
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
  // W = la divisoria (no el ancho total): la etiqueta de precio de la cruceta queda en el eje, sin tocar tarjetas.
  const H = wrap.clientHeight, W = (S._divX && S._divX > 0) ? S._divX : wrap.clientWidth, ts = S.chart.timeScale();
  if (x1 > W) x1 = W;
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
// Niveles de referencia EFECTIVOS de una tarjeta (las líneas paralelas): los editados por el usuario (cfg._lv)
// o, si no, los OB/OS editables (cfg._os/_ob) o los de la definición. Son los que hacen al indicador más o menos
// sensible (ej. CCI ±100 → ±200) y los que lee la confluencia.
function efRef(s) { const d = s.def, c = s.cfg || {}; if (Array.isArray(c._lv) && c._lv.length) return c._lv; if (d.rango && c._os != null && c._ob != null) return [c._os, c._ob]; return d.ref || []; }
function efDef(s) { const d = s.def, ref = efRef(s); return (ref === d.ref) ? d : Object.assign({}, d, { ref }); }
// La confluencia se lee con las velas PROPIAS de cada tarjeta (su temporalidad), no la de la gráfica grande.
function recalcular() { try { const r = leerConfluencia(S.slots.map((s) => ({ def: efDef(s), cfg: s.cfg, velas: cardVelas(s) })), S.velas, S.lang); if (r) S.conf = r; } catch (_) {} }
function refLine(g, x0, x1, y, col, label) { g.save(); g.strokeStyle = col; g.globalAlpha = .5; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.restore(); if (label != null) { g.save(); g.fillStyle = col; g.globalAlpha = .92; g.font = "700 9px 'IBM Plex Mono',monospace"; g.textAlign = 'left'; g.fillText(String(label), x0 + 3, y - 2.5); g.restore(); } }
function dashDe(ls, gr) { return ls === 'dashed' ? [Math.max(5, gr * 3), Math.max(4, gr * 2)] : ls === 'dotted' ? [Math.max(1, gr), Math.max(3, gr * 2)] : []; }
function lineaLuz(g, pts, col, gr, now, seed, op, ls) {
  if (pts.length < 2) return;
  const alpha = (op == null ? 100 : op) / 100;
  // Línea NÍTIDA (sin halo): se entiende el indicador. El brillo es solo un cometa pequeño que viaja por la
  // línea, no un glow sobre todo el trazo (eso la volvía borrosa). Respeta opacidad y estilo (solid/dashed/dotted).
  g.save(); g.lineJoin = 'round'; g.lineCap = (ls && ls !== 'solid') ? 'butt' : 'round'; g.shadowBlur = 0; g.strokeStyle = col; g.lineWidth = gr; g.globalAlpha = alpha; g.setLineDash(dashDe(ls, gr)); g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.setLineDash([]);
  const period = 4200, span = pts[pts.length - 1][0] - pts[0][0] + 160, head = pts[0][0] - 80 + ((now + seed * 760) % period) / period * span, tail = 90;
  for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], mx = (a[0] + b[0]) / 2, dd = Math.abs(mx - head); if (dd > tail) continue; const al = 1 - dd / tail;
    g.shadowColor = col; g.shadowBlur = 4; g.strokeStyle = '#ffffff'; g.lineWidth = gr; g.globalAlpha = 0.5 * al * al * alpha; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); }
  g.shadowBlur = 0; g.globalAlpha = 1; g.restore();
}
/* Pastilla con el último valor pegada al borde derecho de la tarjeta (opción "Value label"). */
function tagVal(g, val, Y, col, W, padR, padT, padB, H) {
  if (val == null || !isFinite(val)) return;
  let y = Y(val); y = Math.max(padT + 9, Math.min(H - padB - 2, y));
  const fmtN = (v) => (Math.abs(v) >= 1000 ? v.toFixed(0) : Math.abs(v) >= 1 ? v.toFixed(2) : v.toFixed(5));
  g.save(); g.font = "700 9px 'IBM Plex Mono',monospace"; const t = fmtN(val), tw = Math.min(padR + 30, g.measureText(t).width + 9), bx = W - tw - 2;
  g.fillStyle = col; g.globalAlpha = .95; if (g.roundRect) { g.beginPath(); g.roundRect(bx, y - 8, tw, 16, 4); g.fill(); } else g.fillRect(bx, y - 8, tw, 16);
  g.globalAlpha = 1; g.fillStyle = '#04121a'; g.textAlign = 'left'; g.fillText(t, bx + 4, y + 3); g.restore();
}
/* Franja horizontal de fechas al pie de cada tarjeta: muestra la hora y marca la zona donde el cursor pasa a
   ew-resize para estirar/contraer y mover en el tiempo (arrastrando esa franja o el cuerpo). */
function ejeFechasCard(g, W, H, from, to, xAt, velas) {
  const AXH = 18, y = H - AXH, vs = velas || S.velas;
  g.save();
  g.fillStyle = 'rgba(8,11,16,.72)'; g.fillRect(0, y, W, AXH);
  g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, y + .5); g.lineTo(W, y + .5); g.stroke();
  g.fillStyle = 'rgba(175,190,205,.78)'; g.font = "8px 'IBM Plex Mono',monospace"; g.textBaseline = 'middle';
  // Si el paso entre velas es de ~un día o más (tarjeta en diario/semanal) se muestra la fecha, no la hora.
  const dz = (vs[from] && vs[to]) ? (vs[to].time - vs[from].time) / Math.max(1, to - from) : 0, diario = dz >= 82800;
  for (let k = 0; k <= 3; k++) { const i = Math.round(from + (to - from) * k / 3), c = vs[i]; if (!c) continue; const x = xAt(i); if (x < 14 || x > W - 44) continue; g.textAlign = 'center'; const dt = new Date(c.time * 1000); g.fillText(diario ? dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) : dt.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }), x, y + AXH / 2 + .5); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.restore();
}
function pintarOsciladores() {
  if (!S.chart || !S.velas.length) return;
  let vr; try { vr = S.chart.timeScale().getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return;
  const now = performance.now();
  S._vr = vr;   // rango de la gráfica grande, por si alguna tarjeta la sigue
  S.slots.forEach((sl, idx) => {
    const cv = sl.canvas; if (!cv) return; const W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    const d = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
    const def = sl.def;
    const velas = cardVelas(sl), propia = velas !== S.velas, nV = velas.length; if (!nV) return;   // velas de la tarjeta (su tf o la grande)
    // La ventana se fija UNA vez; desde ahí la tarjeta es independiente. Con temporalidad propia arranca en sus
    // últimas velas (otro espacio de índices que la grande); si sigue a la grande, copia su rango visible.
    if (!sl.tv) { if (propia) sl.tv = { from: Math.max(0, nV - 150), to: nV - 1 }; else if (vr) sl.tv = { from: vr.from, to: vr.to }; }
    const er = sl.tv || vr; if (!er) return;
    const from = Math.max(0, Math.floor(er.from)), to = Math.min(nV - 1, Math.ceil(er.to)); if (to <= from) return;
    const padT = 24, padB = 20, padL = 8, padR = 38, plotW = W - padL - padR, plotH = H - padT - padB;
    const xAt = (i) => padL + plotW * (i - er.from) / (er.to - er.from);
    const fmtN = (val) => (Math.abs(val) >= 1000 ? val.toFixed(0) : Math.abs(val) >= 1 ? val.toFixed(2) : val.toFixed(5));
    const r = calcular(def, velas, sl.cfg);
    // Opciones de estilo de la tarjeta, TODAS activas aquí: opacidad, estilo de línea, offset en barras, suavizado
    // y sesgo vertical (cosméticos), más los niveles editables. 'trN' aplica suavizado+sesgo; 'xAo' el offset.
    const c2 = sl.cfg || {}, op = c2.op == null ? 100 : c2.op, ls = c2.ls || 'solid', off = Math.round(c2.desp || 0);
    const trN = (arr) => transformar(arr, c2);
    const xAo = (i) => xAt(i + off);
    ejeFechasCard(g, W, H, from, to, xAt, velas);

    // ── OVERLAY (Bollinger, VWAP, medias…): mini gráfica REAL de velas de la temporalidad + sus líneas encima ──
    if (def.tipo === 'ovl') {
      const L = (r.lineas || []).map((ln) => Object.assign({}, ln, { data: trN(ln && ln.data) }));
      let plo = Infinity, phi = -Infinity;
      for (let i = from; i <= to; i++) { const c = velas[i]; if (c) { if (c.low < plo) plo = c.low; if (c.high > phi) phi = c.high; } }
      L.forEach((ln) => { const a = ln && ln.data; if (a) for (let i = from; i <= to; i++) { const x = a[i]; if (x != null && isFinite(x)) { if (x < plo) plo = x; if (x > phi) phi = x; } } });
      if (!(phi > plo)) { plo = 0; phi = 1; }
      const pd = (phi - plo) * 0.06 || 1; let Lo = plo - pd, Hi = phi + pd;
      if (sl.view) { Lo = sl.view.lo; Hi = sl.view.hi; }
      sl._lo = Lo; sl._hi = Hi;
      const Yp = (val) => padT + plotH - plotH * ((val - Lo) / Math.max(1e-12, Hi - Lo));
      const bw = Math.max(1.2, plotW / (to - from + 1) * 0.6);
      for (let i = from; i <= to; i++) { const c = velas[i]; if (!c) continue; const x = xAt(i), up = c.close >= c.open, col = up ? C.bull : C.bear; g.globalAlpha = .9; g.strokeStyle = col; g.lineWidth = 1; g.beginPath(); g.moveTo(x, Yp(c.high)); g.lineTo(x, Yp(c.low)); g.stroke(); g.fillStyle = col; const yo = Yp(c.open), yc = Yp(c.close); g.fillRect(x - bw / 2, Math.min(yo, yc), bw, Math.max(1, Math.abs(yc - yo))); }
      g.globalAlpha = 1;
      const colsO = [sl.cfg.col || def.estilo.col || C.l1, C.l2, C.l3];
      for (let li = L.length - 1; li >= 0; li--) { const a = L[li] && L[li].data; if (!a) continue; const pts = []; for (let i = from; i <= to; i++) { const vv = a[i]; if (vv == null) continue; pts.push([xAo(i), Yp(vv)]); } if (pts.length > 1) lineaLuz(g, pts, (L[li] && L[li].col) || colsO[li] || C.l1, (sl.cfg.gr || 2), now, idx * 3 + li, op, ls); }
      g.fillStyle = 'rgba(255,255,255,.5)'; g.font = "9px 'IBM Plex Mono',monospace"; g.textAlign = 'left';
      [Hi, (Hi + Lo) / 2, Lo].forEach((val) => { let y = Yp(val); y = Math.max(padT + 8, Math.min(H - padB, y)); g.fillText(fmtN(val), padL + plotW + 4, y + 3); });
      if (c2.tag) { const a0 = L[0] && L[0].data; let lv = null; if (a0) for (let i = a0.length - 1; i >= 0; i--) { if (a0[i] != null) { lv = a0[i]; break; } } tagVal(g, lv, Yp, colsO[0], W, padR, padT, padB, H); }
      const nmO = $('cf-osc-nm-' + idx); if (nmO) { nmO.textContent = nombreInd(def, sl.cfg); nmO.style.color = colsO[0]; }
      const vElO = $('cf-osc-val-' + idx); if (vElO) { const c = velas[to] || velas[velas.length - 1]; vElO.textContent = c ? fmtN(c.close) : ''; }
      return;
    }

    // ── OSCILADOR (RSI, MACD, Estocástico…) ──
    const sS = trN(r.serie), sS2 = trN(r.serie2), sS3 = trN(r.serie3);
    let lo, hi; const ref = efRef(sl);   // niveles editables (líneas paralelas)
    if (def.rango) { lo = def.rango[0]; hi = def.rango[1]; }
    else { lo = Infinity; hi = -Infinity; const scan = (a) => { if (!a) return; for (let i = from; i <= to; i++) { const x = a[i]; if (x != null && isFinite(x)) { if (x < lo) lo = x; if (x > hi) hi = x; } } }; scan(sS); scan(sS2); scan(sS3); scan(r.hist); ref.forEach((rv) => { if (rv < lo) lo = rv; if (rv > hi) hi = rv; }); if (!(hi > lo)) { lo = 0; hi = 1; } const pd = (hi - lo) * 0.14 || 1; lo -= pd; hi += pd; }
    if (sl.view) { lo = sl.view.lo; hi = sl.view.hi; }
    sl._lo = lo; sl._hi = hi;
    const Yo = (val) => padT + plotH - plotH * ((val - lo) / Math.max(1e-12, hi - lo));
    // Dos o más niveles → líneas de sobreventa/sobrecompra (coloreadas). Editarlas hace al indicador más/menos sensible.
    if (ref.length >= 2) { const o1 = Math.max(ref[0], ref[1]), o2 = Math.min(ref[0], ref[1]); refLine(g, padL, padL + plotW, Yo(o1), C.ob, o1); refLine(g, padL, padL + plotW, Yo(o2), C.os, o2); refLine(g, padL, padL + plotW, Yo((o1 + o2) / 2), C.ref, null); }
    else (ref.length ? ref : [0]).forEach((rv) => { if (rv >= lo && rv <= hi) refLine(g, padL, padL + plotW, Yo(rv), C.ref, rv !== 0 ? rv : null); });
    if (r.hist) { const y0 = Yo(0), bw = Math.max(1.4, plotW / (to - from + 1) * 0.62); for (let i = from; i <= to; i++) { const hv = r.hist[i]; if (hv == null) continue; const x = xAo(i), y = Yo(hv), col = hv >= 0 ? C.bull : C.bear; g.fillStyle = col; g.globalAlpha = .6 * op / 100; g.fillRect(x - bw / 2, Math.min(y, y0), bw, Math.abs(y - y0) || 1); } g.globalAlpha = 1; }
    g.fillStyle = 'rgba(255,255,255,.5)'; g.font = "9px 'IBM Plex Mono',monospace"; g.textAlign = 'left';
    [hi, (hi + lo) / 2, lo].forEach((val) => { let y = Yo(val); y = Math.max(padT + 8, Math.min(H - padB, y)); g.fillText(fmtN(val), padL + plotW + 4, y + 3); });
    const serie = (arr) => { if (!arr) return null; const pts = []; for (let i = from; i <= to; i++) { const v = arr[i]; if (v == null) continue; pts.push([xAo(i), Yo(v)]); } return pts.length > 1 ? pts : null; };
    const cols = [sl.cfg.col || def.estilo.col || C.l1, r.col2 || C.l2, r.col3 || C.l3];
    const p3 = serie(sS3); if (p3) lineaLuz(g, p3, cols[2], (sl.cfg.gr || 2) - 0.4, now, idx * 3 + 2, op, ls);
    const p2 = serie(sS2); if (p2) lineaLuz(g, p2, cols[1], (sl.cfg.gr || 2) - 0.2, now, idx * 3 + 1, op, ls);
    const p1 = serie(sS); if (p1) lineaLuz(g, p1, cols[0], (sl.cfg.gr || 2) + 0.4, now, idx * 3, op, ls);
    if (c2.tag) { let lv = null; const src = sS || r.hist; if (src) for (let i = src.length - 1; i >= 0; i--) { if (src[i] != null) { lv = src[i]; break; } } tagVal(g, lv, Yo, cols[0], W, padR, padT, padB, H); }
    const nm = $('cf-osc-nm-' + idx); if (nm) { nm.textContent = nombreInd(def, sl.cfg); nm.style.color = cols[0]; }
    const vEl = $('cf-osc-val-' + idx); if (vEl) { const src = r.serie || r.hist; let lv = null; if (src) for (let i = src.length - 1; i >= 0; i--) { if (src[i] != null) { lv = src[i]; break; } } vEl.textContent = lv != null ? fmtN(lv) : ''; }
  });
}

/* ════════════ veredicto (cápsula) ════════════ */
// Analista eliminado por completo: solo queda la CÁPSULA de veredicto (contador de confluencia) en la barra superior.
function renderAnalista() {
  actualizarBtnsIdioma();
  const vS = $('cf-ver-s'); if (!vS) return;
  const box = $('cf-verbox');
  if (!S.conf) { vS.innerHTML = '<span class="cf-vc-wait">—</span>'; if (box) box.className = 'cf-verbox'; return; }
  const r = S.conf, ver = r.veredicto;
  // Contador de confluencia entre las TRES tarjetas (cada una leída en SU propia temporalidad).
  vS.innerHTML = '<span class="cf-vc-up">▲ ' + r.bull + '</span><span class="cf-vc-dn">▼ ' + r.bear + '</span><span class="cf-vc-tot">' + Math.max(r.bull, r.bear) + '/' + r.total + '</span>';
  if (box) box.className = 'cf-verbox ' + (ver === 'bull' ? 'bull' : ver === 'bear' ? 'bear' : '');
}
// Toast breve (abajo, centrado): feedback efímero, p. ej. qué combinación de indicadores se acaba de aplicar.
let _toastT = null;
function cfToast(msg) {
  let el = $('cf-toast'); if (!el) { el = document.createElement('div'); el.id = 'cf-toast'; el.className = 'cf-toast'; ($('cf-overlay') || document.body).appendChild(el); }
  el.textContent = msg; requestAnimationFrame(() => el.classList.add('on'));
  try { clearTimeout(_toastT); } catch (_) {} _toastT = setTimeout(() => { const e = $('cf-toast'); if (e) e.classList.remove('on'); }, 4600);
}
function combinacionRecomendada() {
  S._comboIx = (S._comboIx + 1) % COMBOS.length; const combo = COMBOS[S._comboIx], es = S.lang === 'es';
  resetSlots(combo.ids); montarTarjetas(); recalcular(); renderAnalista();
  cfToast((es ? 'Combinación: ' : 'Combo: ') + combo.ids.map((id) => (buscarInd(id) || {}).nom).join(' + ') + '. ' + (es ? combo.es : combo.en));
}

/* ════════════ Spot / posiciones (orden.js, MISMO menú de clic derecho que las demás gráficas) ════════════ */
let _od = null, _zonasOd = [];
function conectarOrdenes() {
  const cv = $('cf-cvwrap'); if (!cv || cv.dataset.ordChart || cv.dataset.ordLoading) return; cv.dataset.ordLoading = '1';
  import(new URL('../../assets/js/orden.js?v=162', import.meta.url).href).then((od) => {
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
  const host = $('cf-overlay') || document.body; if (host.querySelector('#cf-disc')) return; const es = discEs(false);
  const T = es ? { h: 'Aviso importante', p1: 'Confluence muestra tres indicadores y señala cuándo coinciden, con fines informativos y educativos. No es asesoría financiera. DecFreedom no garantiza ningún resultado.', p2: 'Una confluencia sube las probabilidades, no es una certeza: puede fallar. Operar con apalancamiento conlleva un riesgo muy alto y puedes perder todo tu capital. Cada decisión es TUYA.', chk: 'He leído y acepto. Entiendo que la confluencia no garantiza ningún resultado y que uso la herramienta bajo mi responsabilidad.', ok: 'Aceptar' }
    : { h: 'Important notice', p1: 'Confluence shows three indicators and flags when they agree, for informational and educational purposes only. It is not financial advice. DecFreedom guarantees no result.', p2: 'A confluence raises the odds, it is not a certainty: it can fail. Trading with leverage carries a very high risk and you may lose all your capital. Every decision is YOURS.', chk: 'I have read and accept. I understand confluence guarantees no result and I use the tool at my own risk.', ok: 'Accept' };
  const m = document.createElement('div'); m.className = 'cf-discov'; m.id = 'cf-disc';
  m.innerHTML = `<div class="cf-disc-card"><img class="cf-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'"><div class="cf-disc-h">${T.h}</div><p>${T.p1}</p><p>${T.p2}</p><label class="cf-disc-chk"><input type="checkbox" id="cf-disc-agree"><span>${T.chk}</span></label><button class="cf-disc-ok" id="cf-disc-ok" disabled>${T.ok}</button></div>`;
  host.appendChild(m); requestAnimationFrame(() => m.classList.add('on'));
  botonIdiomaDisc(m.querySelector('.cf-disc-card'), es, () => { m.remove(); mostrarDisc(); });
  const chk = m.querySelector('#cf-disc-agree'), ok = m.querySelector('#cf-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) ok.removeAttribute('disabled'); else ok.setAttribute('disabled', ''); });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('confluence_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}
function comoFunciona() {
  const old = $('cf-modal'); if (old) old.remove(); const es = S.lang === 'es';
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">Confluence</b> pone tres indicadores en tres tarjetas a la derecha de la gráfica, separadas por una línea divisoria. La idea es simple: cuando varios sistemas distintos apuntan al mismo lado a la vez, la señal pesa más que la de uno solo.</p>
    <h4>La gráfica grande</h4><p>A la izquierda, con su eje de precios pegado a la divisoria. Arrástrala a la izquierda cuanto quieras para ver el historial; la ruedita hace zoom. La gráfica TERMINA en la divisoria: las velas nunca se meten detrás de las tarjetas, hay un tope ahí.</p>
    <h4>Las tres tarjetas</h4><p>Por defecto MACD, RSI y Estocástico. El botón de intercambio (↔) pone CUALQUIERA de los 50 indicadores. Un toque en la tuerca abre TODOS sus ajustes de una vez: parámetros (periodos), color, grosor, opacidad, estilo de línea, suavizado, offset y los niveles (las líneas paralelas). Acercar o alejar esos niveles hace al indicador más o menos sensible. Si pones un indicador de precio (Bollinger, VWAP, media) la tarjeta muestra una mini gráfica real de velas.</p>
    <h4>Temporalidad por tarjeta</h4><p>El botoncito cuadrado junto a la tuerca (1m, 15m, 1D…) cambia la temporalidad de ESA tarjeta sola, sin tocar la gráfica grande. Así puedes operar en 15m mientras el MACD de una tarjeta vigila el diario. Se pone dorado cuando la tarjeta va en su propia temporalidad.</p>
    <h4>Mover las tarjetas</h4><p>Cada tarjeta es su propia mini gráfica: arrastra el cuerpo para moverte en el tiempo, la franja de fechas (abajo) para acercar/alejar, y la franja de valores (derecha) para estirar/contraer el rango. El botón de sincronía (arriba) aplica el zoom a las tarjetas que comparten temporalidad; apagado, solo a la tarjeta bajo el cursor. Nunca mueven la gráfica grande.</p>
    <h4>El veredicto</h4><p>Con que <b>2 tarjetas</b> apunten al mismo lado ya hay señal; las 3, más probabilidad. La cápsula de arriba lleva la cuenta: cuántas apuntan arriba (▲), cuántas abajo (▼) y de cuántas en total, y se tiñe de verde o rojo. Cuenta el estado de las TRES tarjetas, cada una en SU propia temporalidad: puedes tener la tarjeta 1 en 1m, la 2 en 4H y la 3 en diario, y el veredicto junta las tres.</p>
    <h4>Cómo sacarle provecho</h4><p>La idea rentable es NO operar cada vela, sino esperar a que el mercado se te alinee. Reglas simples que funcionan:</p><p>1) <b>Multi-temporalidad:</b> pon las tres tarjetas en marcos distintos (ej. 1H, 15m, 5m). Opera solo cuando las tres coinciden: la grande te da la dirección, la pequeña el momento de entrada. 2) <b>Respeta la tendencia:</b> una confluencia alcista a favor de la tendencia del gráfico vale mucho más que una a contratendencia (esa, si acaso, es un rebote corto). 3) <b>Zonas, no cruces sueltos:</b> las señales más fiables salen cuando los osciladores vienen de sobreventa/sobrecompra (las líneas que configuras) y giran a la vez. 4) <b>Gestión:</b> dibuja la posición con el stop por fuera del último swing y apunta a un riesgo:beneficio de al menos 1:1.5. Sin confluencia clara, no hay operación: esperar también es operar.</p>
    <h4>Más</h4><p>El temporizador de arriba dice cuánto falta para que cierre la vela de la gráfica grande (buen momento para decidir). El botón de combos va rotando tríos que trabajan bien juntos. El botón de la esquina inferior derecha te regresa al presente si te fuiste al historial. Clic derecho = Spot. El botón "I" agrega indicadores sobre el precio. Velas Heikin Ashi (HA). El export guarda la imagen con el logo y, si dibujas una posición, con Entry/Stop/Take Profit.</p>
    <div class="cf-modal-dis">Esto no es asesoría financiera. La confluencia sube las probabilidades, no garantiza ningún resultado. Opera siempre con gestión de riesgo.</div>`
  : `
    <p><b style="color:#eef4fb">Confluence</b> puts three indicators in three cards to the right of the chart, split by a divider line. The idea is simple: when several different systems point the same way at once, the signal carries more weight than any one alone.</p>
    <h4>The main chart</h4><p>On the left, with its price axis against the divider. Drag it left as far as you like to read the history; the wheel zooms. The chart ENDS at the divider: candles never slip behind the cards, there is a hard stop there.</p>
    <h4>The three cards</h4><p>MACD, RSI and Stochastic by default. The swap button (↔) drops in any of the 50 indicators. One tap on the gear opens ALL its settings at once: parameters (lengths), color, thickness, opacity, line style, smoothing, offset and the levels (the parallel lines). Moving those levels closer or farther makes the indicator more or less sensitive. Put a price indicator (Bollinger, VWAP, a moving average) and the card shows a real mini candlestick chart.</p>
    <h4>Per-card timeframe</h4><p>The small square button next to the gear (1m, 15m, 1D…) changes THAT card's timeframe alone, without touching the main chart. So you can trade on 15m while one card's MACD watches the daily. It turns gold when the card is on its own timeframe.</p>
    <h4>Moving the cards</h4><p>Each card is its own mini chart: drag the body to move through time, the date strip (bottom) to zoom in/out, and the value strip (right) to stretch the range. The sync button (top) applies the zoom to the cards that share a timeframe; off, only to the card under the cursor. They never move the main chart.</p>
    <h4>The verdict</h4><p>Just <b>2 cards</b> agreeing is a signal; all 3 means higher odds. The capsule at the top keeps the count: how many point up (▲), how many down (▼) and out of how many, and it turns green or red. It counts the state of the THREE cards, each on ITS own timeframe: you can have card 1 on 1m, card 2 on 4H and card 3 on daily, and the verdict pools all three.</p>
    <h4>How to make it pay</h4><p>The profitable idea is NOT to trade every candle, but to wait until the market lines up for you. Simple rules that work:</p><p>1) <b>Multi-timeframe:</b> set the three cards to different frames (e.g. 1H, 15m, 5m) and act only when all three agree: the big frame gives direction, the small one the entry timing. 2) <b>Respect the trend:</b> a bullish confluence with the chart's trend is worth far more than a countertrend one (that, at best, is a short bounce). 3) <b>Zones, not lone crosses:</b> the most reliable signals come when the oscillators are coming out of oversold/overbought (the levels you set) and turn together. 4) <b>Management:</b> draw the position with the stop beyond the last swing and aim for at least 1:1.5 risk:reward. No clear confluence, no trade: waiting is also trading.</p>
    <h4>More</h4><p>The timer at the top shows how long until the main chart's candle closes (a good moment to decide). The combos button cycles trios that work well together. The button in the bottom-right corner snaps you back to the present if you scrolled into history. Right-click = Spot. The "I" button adds indicators over price. Heikin Ashi candles (HA). Export saves the image with the logo and, if you draw a position, with Entry/Stop/Take Profit.</p>
    <div class="cf-modal-dis">This is not financial advice. Confluence raises the odds, it does not guarantee any result. Always trade with risk management.</div>`;
  const ov = document.createElement('div'); ov.className = 'cf-modal'; ov.id = 'cf-modal';
  ov.innerHTML = `<div class="cf-modal-box"><div class="cf-modal-h"><b>Confluence · ${es ? 'cómo funciona' : 'how it works'}</b><div style="display:flex;gap:7px">${(window.__dfTutor && window.__dfTutor.guiaActual()) ? `<button class="cf-modal-x" id="cf-modal-tour" title="${es ? 'Recorrido guiado' : 'Guided tour'}"><svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 11l18-8-8 18-2-8z\"/></svg></button>` : ''}<button class="cf-modal-x" id="cf-modal-lang">${es ? 'EN' : 'ES'}</button><button class="cf-modal-x" id="cf-modal-x">✕</button></div></div><div class="cf-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov); ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); }); $('cf-modal-x').onclick = () => ov.remove();
  const tb = $('cf-modal-tour'); if (tb) tb.onclick = (e) => { e.stopPropagation(); ov.remove(); try { window.__dfTutor.repetirGuia(); } catch (_) {} };   // [REGLA GLOBAL] relanzar el tutorial desde la ayuda
  $('cf-modal-lang').onclick = () => { S.lang = S.lang === 'es' ? 'en' : 'es'; pintarTf(); S._anKey = ''; renderAnalista(); comoFunciona(); };
}

/* ════════════ export (clon de S Trend 2.0: lienzo completo + Share Signal) ════════════ */
function imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
function cargarImgCORS(url) { return new Promise((res) => { if (!url) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); im.src = url; }); }
// URL del logo de la moneda ACTIVA: el fetch propio, o la caché compartida (aurex-logos), o su ico. Igual que la
// barra superior y Multichart, para que el export SIEMPRE tenga logo aunque el fetch propio no haya cargado.
function logoUrlActivo() {
  let url = (S.activo.cg && S.logos && S.logos[S.activo.cg]) || null;
  if (!url && S.activo.cg) { try { const g = JSON.parse(localStorage.getItem('aurex-logos') || 'null'); if (g && g.datos) url = g.datos[S.activo.cg]; } catch (_) {} }
  if (!url && S.activo.ico) url = S.activo.ico;
  return url || null;
}
async function logoActivo() {
  // 1) spothq en GitHub (CORS) por el símbolo → el canvas queda limpio para descargar. 2) respaldo: CoinGecko / ico.
  const repo = S.activo.id ? ICONO(S.activo.id) : null;
  const img = repo ? await cargarImgCORS(repo) : null;
  if (img) return img;
  const url = logoUrlActivo();
  return url ? await cargarImgCORS(url) : null;
}
function posicionesActivas() { return (NIV.dibujos || []).filter((d) => d && (d.tipo === 'poslarga' || d.tipo === 'poscorta')); }
// Compone la imagen al TAMAÑO REAL del contenedor (no al de la captura de la gráfica, que ahora termina en la
// divisoria). Así la gráfica queda en SU zona (hasta la divisoria) y las tarjetas a la derecha, sin cortes ni
// nada "metido por detrás" del eje.
function lienzoCompleto() {
  const wrap = $('cf-cvwrap'); if (!wrap || !S.chart) return null;
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { shot = null; }
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  if (!W || !H) return null;
  const base = document.createElement('canvas'); base.width = Math.round(W * d); base.height = Math.round(H * d);
  const bg = base.getContext('2d'); bg.setTransform(d, 0, 0, d, 0, 0);
  bg.fillStyle = '#05070a'; bg.fillRect(0, 0, W, H);
  const wr = wrap.getBoundingClientRect();
  const rc = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - wr.left, y: r.top - wr.top, w: r.width, h: r.height }; };
  // la gráfica (lightweight-charts) dibujada EN SU ÁREA, que termina en la divisoria
  const cvEl = $('cf-cv'); if (shot && shot.width && cvEl) { const a = rc(cvEl); try { bg.drawImage(shot, a.x, a.y, a.w, a.h); } catch (_) {} }
  // capas sobre la gráfica (indicadores "I", dibujos, órdenes) al tamaño del contenedor
  const capa = wrap.querySelector('.capa-indfx'); if (capa && capa.width) try { bg.drawImage(capa, 0, 0, W, H); } catch (_) {}
  const fx = $('cf-fx'); if (fx && fx.width) try { bg.drawImage(fx, 0, 0, W, H); } catch (_) {}
  const nv = wrap.querySelector('.nv-cvh'); if (nv && nv.width) { const a = rc(nv); try { bg.drawImage(nv, a.x, a.y, a.w || W, a.h || H); } catch (_) {} }
  // tarjetas de osciladores (opacas, con su panel) a la derecha
  const ow = $('cf-oscwrap'); if (ow) { const o = rc(ow); bg.fillStyle = '#05070a'; bg.fillRect(o.x, o.y, o.w, o.h);
    S.slots.forEach((sl, i) => { const el = $('cf-osc-' + i); if (!el) return; const e = rc(el); bg.fillStyle = '#0b1018'; bg.fillRect(e.x, e.y, e.w, e.h); if (sl.canvas && sl.canvas.width) try { bg.drawImage(sl.canvas, e.x, e.y, e.w, e.h); } catch (_) {} }); }
  return base;
}
async function exportar() {
  if (!S.chart || !S.serie) return;
  const pos = posicionesActivas(); if (pos.length) return compartirSenal(pos);
  const base = lienzoCompleto(); if (!base) return;
  const W = base.width, H = base.height, top = Math.max(56, Math.round(H * 0.085)), sym = S.activo.id || '';
  const coin = await logoActivo(), wm = await imgLista(BRAND_IMG);
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top); g.fillStyle = '#07080b'; g.fillRect(0, 0, W, top); g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  const r = 15, cx = 20 + r, cy = Math.round(top * 0.47);
  if (coin && coin.width) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.clip(); try { g.drawImage(coin, cx - r, cy - r, r * 2, r * 2); } catch (_) {} g.restore(); }
  else { g.fillStyle = '#15181e'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#c9d1d9'; g.font = '800 14px "Plus Jakarta Sans",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((sym || '?')[0], cx, cy + 1); g.textBaseline = 'alphabetic'; }
  const tx = cx + r + 12; g.textAlign = 'left'; g.font = '800 18px "Plus Jakarta Sans",sans-serif'; g.fillStyle = '#eaecef'; g.fillText(sym + '/USDT', tx, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText(String((TFS.find((t) => t.id === S.tf) || {}).n || S.tf).toUpperCase() + '  ·  Confluence', tx, cy + 15);
  // Marca en la esquina superior derecha, centrada verticalmente en la banda. Sin BUY/SELL/WAIT.
  g.textAlign = 'right'; g.textBaseline = 'middle'; g.font = '800 16px "Plus Jakarta Sans",sans-serif'; g.fillStyle = '#E8B84B'; g.fillText('decfreedom.com', W - 20, cy + 1); g.textBaseline = 'alphabetic';
  try { g.drawImage(base, 0, top); } catch (_) {}
  // Logotipo (publicidad) en la esquina inferior IZQUIERDA, más grande.
  if (wm && wm.naturalWidth) { const h = 48, w = wm.naturalWidth * (h / wm.naturalHeight); g.save(); g.globalAlpha = .95; g.drawImage(wm, 22, out.height - h - 24, w, h); g.restore(); }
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
  const W = 1180, BG = '#050608', chartH = chart.width ? Math.round(W * (chart.height / chart.width)) : 0, padX = 54, headH = 150, rowH = 56, rrH = 88, footH = 84, H = chartH + headH + n * rowH + rrH + footH;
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
