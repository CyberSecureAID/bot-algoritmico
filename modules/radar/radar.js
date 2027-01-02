/* radar.js · Radar — el escáner del mercado con nuestros sistemas (sección de Análisis).
 *
 * Vigila los pares USDT de Binance Spot (Top 50 / Top 100 / Todos por volumen de 24 h) y aplica S Trend 2.0 en la
 * temporalidad elegida. Responde "qué comprar o vender ahora": BUY/SELL recién confirmadas, monedas en zona premium
 * (precio dentro del rango rojo/verde-amarillo), rechazos del umbral de reacción, retrocesos cerca y el resto esperando.
 * Un toque en una fila abre la moneda en S Trend 2.0 en esa misma temporalidad.
 *
 * REUTILIZA (regla 1 del plan): el núcleo del sistema (estrategia.js: evaluarVelas / estadoDe / referenciaDe), el
 * catálogo y los logos del selector universal (selector-pares.js / config.js), la barra superior, paleta, tipografías,
 * disclaimer, campana (permiso + chime + toast), marca de agua y export del shell aprobado de S Trend 2.0. Datos solo de
 * Binance Spot por el espejo (el feed-shim reescribe el host), con cola de peticiones para respetar el peso de la API.
 */
import { PARES } from '../../assets/js/niveles/config.js?v=2';
import { pintarLogoPar, operables } from '../../assets/js/niveles/selector-pares.js?v=12';
import { evaluarVelas, estadoDe, referenciaDe, DEFAULTS, fmt } from '../strendbot/estrategia.js?v=23';
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';   // botón ES / EN del aviso

const $ = (id) => document.getElementById(id);
const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const AVATAR = new URL('../../assets/img/file_6-sellada.webp', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;

const TFS = [{ id: '45m', n: '45m' }, { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '3h', n: '3H' }, { id: '4h', n: '4H' }, { id: '6h', n: '6H' }, { id: '8h', n: '8H' }, { id: '12h', n: '12H' }, { id: '1d', n: '1D' }];
const TF_IDEAL = { '45m': 1, '1h': 1 };
const BIN_NATIVO = { '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '8h': '8h', '12h': '12h', '1d': '1d' };
const BIN_EXTRA = { '45m': { base: '15m', sec: 2700 }, '3h': { base: '1h', sec: 10800 } };
const UNIVERSOS = [{ id: 0, n: 'Spot coins' }];
const NO_CRIPTO = new Set(['PAXG', 'XAUT', 'USDT', 'USDC', 'EUR', 'GBP', 'JPY']);
const ESTABLES = new Set(['USDC', 'FDUSD', 'TUSD', 'BUSD', 'DAI', 'USDP', 'EUR', 'EURI', 'AEUR', 'USD1', 'USDE', 'XUSD', 'BFUSD', 'FRAX', 'LUSD', 'USTC', 'UST', 'GUSD', 'PYUSD', 'RLUSD']);
const ESCANEO_MS = 180000;   // nuevo escaneo cada 3 min
const FRESH_BARS = 6;   // una señal se considera "nueva" hasta 6 velas después de confirmarse (4.5 h en 45m)
function estTxt(f, es) {
  const L = !f.bear, dir = es ? (L ? 'largo' : 'corto') : (L ? 'long' : 'short'), sig = L ? 'BUY' : 'SELL';
  if (es) return ({ 4: sig + ' ahora', 5: 'Rechazo', 3: 'Zona premium', 2: 'Tocando', 1: 'Cerca', 0: 'Sin entrada' })[f.est];
  return ({ 4: sig + ' now', 5: 'Rejection', 3: 'Premium zone', 2: 'Touching', 1: 'Near', 0: 'No trade' })[f.est];
}
function estCorto(f, es) { return ({ en: { 4: 'fresh ' + (f.bear ? 'SELL' : 'BUY'), 5: 'rejection', 3: 'premium zone', 2: 'touching', 1: 'near the line', 0: 'waiting' }, es: { 4: (f.bear ? 'SELL' : 'BUY') + ' nueva', 5: 'rechazo', 3: 'zona premium', 2: 'tocando', 1: 'cerca de la línea', 0: 'esperando' } })[es ? 'es' : 'en'][f.est]; }
const FILTROS = [['all', 'All', 'Todas'], ['fresh', 'New BUY / SELL', 'BUY / SELL nuevas'], ['premium', 'Premium zone', 'Zona premium'], ['setup', 'Rejection', 'Rechazo'], ['near', 'Pullback near', 'Retroceso cerca'], ['bull', 'Bullish', 'Alcistas'], ['bear', 'Bearish', 'Bajistas']];

const S = {
  tf: '45m', uni: 0, filtro: 'all', q: '', orden: { k: 'score', dir: -1 }, lang: 'en',
  filas: new Map(), universo: [], ticker: new Map(), escaneando: false, progreso: 0, total: 0, ultimo: 0, proximo: 0,
  alertOn: 0, ops: new Set(), _audioCtx: null, _timer: null, _clk: null, _gen: 0, _err: '', _prevFresh: new Set(), velasCache: new Map()
};
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ═══════════════ CSS (misma paleta y componentes que S Trend 2.0, prefijo rd-) ═══════════════ */
function estilos() {
  if ($('rd-css')) return;
  const s = document.createElement('style'); s.id = 'rd-css';
  s.textContent = `
  #rd-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .rd-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #13151a;flex:0 0 auto;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  .rd-top::-webkit-scrollbar{display:none}
  .rd-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;flex:0 0 auto}
  .rd-back:hover{color:#E8B84B;border-color:#C9A84B}
  .rd-sep{width:1px;height:22px;background:#232c38;flex:0 0 auto}
  .rd-sel{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto}
  .rd-sel:hover{border-color:#C9A84B}
  .rd-sel-static{cursor:default;color:#E8B84B}.rd-sel-static:hover{border-color:#1d2026}
  .rd-chev{opacity:.7;display:inline-flex}
  .rd-title{display:inline-flex;align-items:baseline;gap:8px;flex:0 0 auto}
  .rd-title b{font:800 17px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;letter-spacing:.03em}
  .rd-title span{font:600 11px 'IBM Plex Mono',monospace;color:#7d8794}
  .rd-search{height:34px;width:170px;box-sizing:border-box;padding:0 11px;border-radius:9px;border:1px solid #1d2026;background:#08090c;color:#eaf0f6;font:600 13px 'Plus Jakarta Sans',system-ui,sans-serif;outline:0;flex:0 0 auto}
  .rd-search:focus{border-color:#C9A84B}
  .rd-spacer{flex:1 1 auto}
  .rd-ico{width:34px;height:34px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#aeb9c6;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}
  .rd-ico:hover{color:#fff;border-color:#C9A84B}
  .rd-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .rd-cd{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px 0 9px;border-radius:9px;border:1px solid #1d2026;background:#08090c;flex:0 0 auto;cursor:pointer}
  .rd-cd b{font:800 13px 'IBM Plex Mono',monospace;color:#e8eef5;min-width:40px;text-align:right}
  .rd-cd-ring{width:16px;height:16px;border-radius:50%;background:conic-gradient(#E8B84B calc(var(--p,0)*1turn), #1d2026 0);position:relative;flex:0 0 auto}
  .rd-cd-ring::after{content:'';position:absolute;inset:3px;border-radius:50%;background:#08090c}
  .rd-cd.scan .rd-cd-ring{animation:rdSpin 1s linear infinite}
  @keyframes rdSpin{to{transform:rotate(1turn)}}
  .rd-anbtn{border-radius:50%;overflow:hidden;padding:0}
  .rd-anbtn img{width:100%;height:100%;object-fit:cover;border-radius:50%}
  .rd-anbtn.on{border-color:#E8B84B;box-shadow:0 0 0 2px rgba(232,184,75,.35)}
  .rd-stage{flex:1 1 auto;display:flex;min-height:0}
  .rd-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;position:relative}
  .rd-filters{display:flex;align-items:center;gap:6px;padding:9px 13px;border-bottom:1px solid #13151a;flex:0 0 auto;overflow-x:auto;scrollbar-width:none}
  .rd-filters::-webkit-scrollbar{display:none}
  .rd-chip{height:28px;padding:0 11px;border-radius:999px;border:1px solid #1d2026;background:#08090c;color:#aeb9c6;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.02em;cursor:pointer;white-space:nowrap;display:inline-flex;align-items:center;gap:6px}
  .rd-chip:hover{border-color:#3a4654;color:#eaf0f6}
  .rd-chip.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .rd-chip i{font:700 11px 'IBM Plex Mono',monospace;opacity:.8}
  .rd-chip.on i{opacity:.9}
  .rd-hint{margin-left:auto;padding-left:12px;font:500 11.5px 'Plus Jakarta Sans',system-ui,sans-serif;color:#6b7580;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;flex:0 1 auto}
  .rd-prog{height:2px;background:#0c0d11;flex:0 0 auto;position:relative;overflow:hidden}
  .rd-prog>i{position:absolute;left:0;top:0;bottom:0;width:var(--w,0%);background:linear-gradient(90deg,#c79426,#E8B84B);transition:width .3s}
  .rd-wrap{flex:1 1 auto;min-height:0;overflow:auto;position:relative;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .rd-wrap::-webkit-scrollbar{width:8px;height:8px}.rd-wrap::-webkit-scrollbar-track{background:transparent}.rd-wrap::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  table.rd-t{width:100%;border-collapse:separate;border-spacing:0;min-width:860px;margin-bottom:64px}
  .rd-t thead th{position:sticky;top:0;z-index:2;background:#090c11;color:#7d8794;font:700 10.5px 'IBM Plex Mono',monospace;letter-spacing:.06em;text-transform:uppercase;text-align:left;padding:10px 9px;border-bottom:1px solid #13151a;white-space:nowrap;cursor:pointer;user-select:none}
  .rd-t thead th:hover{color:#eaf0f6}
  .rd-t thead th.on{color:#E8B84B}
  .rd-t thead th.r,.rd-t td.r{text-align:right}
  .rd-t tbody tr{cursor:pointer}
  .rd-t tbody tr:hover td{background:rgba(232,184,75,.05)}
  .rd-t td{padding:7px 9px;border-bottom:1px solid #12171f;font:600 12.5px 'IBM Plex Mono',monospace;color:#d4dae1;white-space:nowrap;vertical-align:middle}
  .rd-coin{display:flex;align-items:center;gap:9px}
  .rd-coin i.psel-logo{width:24px;height:24px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;flex:0 0 auto;font-size:12px;line-height:24px;text-align:center}
  .rd-coin i.psel-logo svg{width:100%;height:100%;border-radius:50%;display:block}
  .rd-coin b{font:700 13.5px 'Chakra Petch',system-ui,sans-serif;color:#eef4fb;letter-spacing:.02em}
  .rd-spot{display:inline-block;margin-left:6px;vertical-align:1px;padding:1px 5px;border-radius:5px;font:700 9px 'IBM Plex Mono',monospace;letter-spacing:.06em;color:#E8B84B;border:1px solid rgba(232,184,75,.45);background:rgba(232,184,75,.1)}
  .rd-coin small{font:600 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#7d8794;display:block;margin-top:-2px}
  .rd-up{color:#2ee86a}.rd-dn{color:#ff5b6e}
  .rd-mk{display:block;font:500 10px 'Plus Jakarta Sans',system-ui,sans-serif;color:#6b7580;margin-top:-1px}
  .rd-bias{display:inline-flex;align-items:center;gap:6px;font:800 12px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.05em}
  .rd-bias::before{content:'';width:8px;height:8px;border-radius:50%;background:currentColor;box-shadow:0 0 8px currentColor}
  .rd-bias.bull{color:#01fe0a}.rd-bias.bear{color:#ff2a2a}
  .rd-bias small{font:600 11px 'IBM Plex Mono',monospace;color:#7d8794;letter-spacing:0}
  .rd-st{display:inline-flex;align-items:center;height:24px;padding:0 8px;white-space:nowrap;border-radius:7px;font:700 11px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.04em;border:1px solid transparent}
  .rd-st.e4{background:rgba(232,184,75,.16);color:#E8B84B;border-color:rgba(232,184,75,.5);animation:rdPulse 1.6s ease-in-out infinite}
  .rd-st.e5{background:rgba(46,232,106,.14);color:#2ee86a;border-color:rgba(46,232,106,.45)}
  .rd-st.e3{background:rgba(1,254,10,.1);color:#9dffa3;border-color:rgba(1,254,10,.35)}
  .rd-st.e2{background:rgba(255,176,32,.12);color:#ffd79a;border-color:rgba(255,176,32,.4)}
  .rd-st.e1{background:rgba(174,185,198,.1);color:#cdd7e2;border-color:rgba(174,185,198,.3)}
  .rd-st.e0{background:transparent;color:#6b7580;border-color:#232c38}
  .rd-st.bear.e3,.rd-st.bear.e5{background:rgba(255,42,42,.12);color:#ff8a8a;border-color:rgba(255,42,42,.4)}
  @keyframes rdPulse{0%,100%{box-shadow:0 0 0 0 rgba(232,184,75,.0)}50%{box-shadow:0 0 0 4px rgba(232,184,75,.18)}}
  .rd-spark{width:96px;height:28px;display:block;margin-left:auto}
  .rd-t td:last-child{width:110px}
  .rd-empty{padding:60px 20px;text-align:center;color:#7d8794;font:600 14px 'Plus Jakarta Sans',system-ui,sans-serif}
  .rd-wm{position:absolute;left:18px;bottom:14px;z-index:1;opacity:.72;pointer-events:none}
  .rd-wm img{height:36px;width:auto;display:block;filter:drop-shadow(0 2px 6px rgba(0,0,0,.85))}
  .rd-side{flex:0 0 auto;width:258px;border-left:1px solid #13151a;display:flex;flex-direction:column;min-height:0}
  .rd-an-top{display:flex;align-items:center;gap:10px;padding:14px 14px 8px}
  .rd-an-top img{width:42px;height:42px;border-radius:50%;object-fit:cover;border:1px solid #1d2026}
  .rd-an-top b{font:800 15px 'Chakra Petch',system-ui,sans-serif;color:#eef4fb;display:block}
  .rd-an-top span{font:600 11px 'Plus Jakarta Sans',system-ui,sans-serif;color:#7d8794}
  .rd-an-id{flex:1 1 auto;min-width:0}
  .rd-lang{flex:0 0 auto;margin-left:auto;width:40px;height:28px;border-radius:9px;border:1px solid #1d2026;background:#0c0d11;color:#E8B84B;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.04em;cursor:pointer}
  .rd-lang:hover{border-color:#E8B84B}
  .rd-kpis{display:grid;grid-template-columns:1fr 1fr;gap:8px;padding:6px 14px 10px}
  .rd-kpi{border:1px solid #1d2026;border-radius:10px;background:#08090c;padding:9px 10px}
  .rd-kpi b{display:block;font:800 22px 'Chakra Petch',system-ui,sans-serif;line-height:1;color:#eef4fb}
  .rd-kpi span{display:block;margin-top:3px;font:600 10.5px 'Plus Jakarta Sans',system-ui,sans-serif;color:#7d8794;letter-spacing:.04em;text-transform:uppercase}
  .rd-kpi.bull b{color:#01fe0a}.rd-kpi.bear b{color:#ff2a2a}.rd-kpi.gold b{color:#E8B84B}.rd-kpi.prem b{color:#9dffa3}
  .rd-an-text{padding:4px 14px 14px;font:500 13px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5;color:#c4ccd4;overflow:auto;flex:1 1 auto;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .rd-an-text::-webkit-scrollbar{width:8px}.rd-an-text::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .rd-an-text p{margin:0 0 10px}
  .rd-an-h{font:700 11px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.08em;text-transform:uppercase;color:#E8B84B;margin:6px 0 4px !important}
  .rd-an-ctx{color:#9fb0c2;font-size:12.5px;border-top:1px solid #12171f;padding-top:8px}
  .rd-an-text li i{font-style:normal;font-weight:800}
  .rd-an-text ul{margin:0 0 10px;padding:0;list-style:none}
  .rd-an-text li{padding:6px 0;border-top:1px solid #12171f;display:flex;align-items:flex-start;gap:8px;cursor:pointer}
  .rd-an-text li:hover b{color:#E8B84B}
  .rd-an-text li b{font:800 13px 'Plus Jakarta Sans',system-ui,sans-serif;color:#eef4fb;min-width:46px}
  .rd-an-text li span{font:600 10.5px 'IBM Plex Mono',monospace;color:#9fb0c2;flex:1;line-height:1.5}
  .rd-an-dis{padding:8px 14px 14px;font:600 10px 'Plus Jakarta Sans',system-ui,sans-serif;color:#6b7580;border-top:1px solid #13151a}
  .rd-menu-wrap{position:fixed;z-index:4200;background:#08090c;border:1px solid #1d2026;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .rd-menu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:200px}
  .rd-menu.one{grid-template-columns:1fr;min-width:150px}
  .rd-mi{height:30px;border-radius:7px;border:1px solid #232c38;background:#0c0d11;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer;padding:0 10px}
  .rd-mi:hover{border-color:#3a4654;color:#eaf0f6}
  .rd-mi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .rd-mi.best{box-shadow:inset 0 0 0 1px rgba(232,184,75,.45)}
  .rd-discov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(6,8,11,.8);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);opacity:0;transition:opacity .3s ease}
  .rd-discov.on{opacity:1}
  .rd-disc-card{width:min(560px,100%);max-height:calc(100dvh - 36px);overflow:auto;box-sizing:border-box;padding:22px 24px;border-radius:16px;display:flow-root;background:linear-gradient(180deg,rgba(15,17,21,.99),rgba(9,10,13,.99));border:1px solid #5c4a1e;box-shadow:0 26px 70px rgba(0,0,0,.66),inset 0 1px 0 rgba(247,219,141,.12),0 6px 0 #352810;color:#d4dae1;font-family:'Plus Jakarta Sans',system-ui,sans-serif;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent;transform:translateY(14px);transition:transform .3s ease}
  .rd-discov.on .rd-disc-card{transform:none}
  .rd-disc-fl{float:right;width:130px;height:130px;margin:0 0 8px 18px;shape-outside:margin-box;user-select:none;pointer-events:none}
  .rd-disc-fl img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 15px rgba(0,0,0,.55))}
  .rd-disc-h{font:700 16px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;color:#E8B84B;margin:0 0 10px}
  .rd-disc-card p{font-size:12.7px;line-height:1.6;color:#c4ccd4;margin:0 0 9px}
  .rd-disc-chk{display:flex;align-items:flex-start;gap:10px;clear:both;margin:12px 0 0;cursor:pointer;font-size:12.3px;line-height:1.5;color:#d4dae1}
  .rd-disc-chk input{flex:none;width:19px;height:19px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer}
  .rd-disc-ok{clear:both;display:block;width:100%;margin-top:16px;height:46px;border:1px solid #C9A84B;border-radius:12px;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 14px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.03em;cursor:pointer}
  .rd-disc-ok:disabled{opacity:.45;cursor:not-allowed}
  .rd-modal{position:fixed;inset:0;z-index:10050;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .rd-modal-box{width:min(560px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #1d2026;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .rd-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #13151a;position:sticky;top:0;background:#0b0f15;z-index:1}
  .rd-modal-h b{font:800 17px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;letter-spacing:.02em;flex:1}
  .rd-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #1d2026;background:#0c0d11;color:#cdd7e2;cursor:pointer;font-size:16px}
  .rd-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.55}
  .rd-modal-b p{margin:0 0 10px}
  .rd-modal-b h4{margin:14px 0 7px;font:800 12px 'Plus Jakarta Sans',system-ui,sans-serif;color:#eef4fb;letter-spacing:.06em;text-transform:uppercase}
  .rd-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5}
  @media(max-width:900px){.rd-side{display:none}}
  `;
  document.head.appendChild(s);
}
const CHEV = '<svg class="rd-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
const IC_EXP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>';
const IC_HELP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>';
const IC_BELL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';
const IC_RADAR = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4.5"/><path d="M12 12l6-6"/></svg>';

/* ═══════════════ apertura ═══════════════ */
export async function abrirRadar() {
  if ($('rd-overlay')) return;
  estilos();
  const ov = document.createElement('div'); ov.id = 'rd-overlay';
  ov.innerHTML = `
    <div class="rd-top">
      <button class="rd-back" id="rd-back">${IC_BACK}Back</button>
      <button class="rd-ico" id="rd-help" title="How it works">${IC_HELP}</button>
      <div class="rd-sep"></div>
      <div class="rd-title"><b>RADAR</b><span>S Trend 2.0 · Binance Spot</span></div>
      <div class="rd-sep"></div>
      <button class="rd-sel" id="rd-tfsel"><b id="rd-tfsel-n">45m</b>${CHEV}</button>
      <span class="rd-sel rd-sel-static" id="rd-unisel" title="Only coins you can trade in Spot on chain from the chart (BSC contract)"><b id="rd-unisel-n">Spot coins</b></span>
      <input class="rd-search" id="rd-q" placeholder="Search coin…" autocomplete="off">
      <div class="rd-spacer"></div>
      <button class="rd-chip" id="rd-track" title="7-month track record of the house analysts (S-Trend 2.0)">Track record</button>
      <button class="rd-ico" id="rd-bell" title="Alert me when a coin reaches an entry (fresh BUY / SELL, rejection, premium zone)">${IC_BELL}</button>
      <div class="rd-cd" id="rd-cd" title="Next scan · click to scan now"><span class="rd-cd-ring" id="rd-cd-ring"></span><b id="rd-cd-v">--:--</b></div>
      <button class="rd-ico rd-anbtn on" id="rd-an" title="Analyst (Jesús)"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"></button>
      <button class="rd-ico" id="rd-exp" title="Export image">${IC_EXP}</button>
    </div>
    <div class="rd-stage">
      <div class="rd-main">
        <div class="rd-filters" id="rd-filters"></div>
        <div class="rd-prog"><i id="rd-prog"></i></div>
        <div class="rd-wrap" id="rd-wrap"><div class="rd-empty" id="rd-empty">Scanning the market…</div></div>
        <div class="rd-wm"><img src="${LOGO}" alt=""></div>
      </div>
      <aside class="rd-side" id="rd-side">
        <div class="rd-an-top"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"><div class="rd-an-id"><b>Bot 7</b><span id="rd-an-sub">Support only · not financial advice</span></div><button class="rd-lang" id="rd-lang" title="Idioma / Language">ES</button></div>
        <div class="rd-kpis" id="rd-kpis"></div>
        <div class="rd-an-text" id="rd-an-text"></div>
        <div class="rd-an-dis" id="rd-an-dis">This is not financial advice. The radar only applies the system's rules to the market and guarantees no result.</div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('rd-back').onclick = cerrar;
  $('rd-help').onclick = (e) => { e.stopPropagation(); abrirComoFunciona(); };
  // "How it works" guiado (26 dic): 1ª vez recorrido completo (y al entrar por primera vez tras el disclaimer); despues, la guia escrita.
  import(new URL('../../assets/js/tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('../../assets/js/tutor/guias/radar.js?v=1', import.meta.url).href);
    const vivo = () => !!document.getElementById('rd-wrap') && !document.querySelector('.rd-disc-card'); const hb = $('rd-help'); if (!hb) return;
    hb.onclick = async (e) => { e.stopPropagation(); if (TU.primeraVez('radar')) await TU.guiar({ id: 'radar', pasos: G.pasos(), vivo }); else abrirComoFunciona(); };
    let n = 0; const esp = setInterval(() => { n++; if (!document.getElementById('rd-wrap') || n > 600) { clearInterval(esp); return; } if (document.querySelector('.rd-disc-card')) return; clearInterval(esp); TU.autoArrancar({ id: 'radar', pasos: G.pasos, espera: 3000, vivo }); }, 500);
  }).catch(() => {});
  $('rd-tfsel').onclick = (e) => { e.stopPropagation(); if (_menu) { cerrarMenu(); return; } menuTfs($('rd-tfsel')); };
  $('rd-q').oninput = () => { S.q = $('rd-q').value.trim().toUpperCase(); renderTabla(); };
  $('rd-cd').onclick = () => { if (!S.escaneando) escanear(); };
  $('rd-exp').onclick = exportar;
  { const tb = $('rd-track'); if (tb) tb.onclick = async (e) => { e.stopPropagation(); try { const m = await import('../../assets/js/signals/track-record.js?v=26'); m.abrirCasa('en'); } catch (_) {} }; }
  $('rd-an').onclick = () => { const sd = $('rd-side'); if (sd) sd.style.display = sd.style.display === 'none' ? '' : 'none'; };
  { const bl = $('rd-bell'); bl.classList.toggle('on', !!S.alertOn); bl.onclick = (e) => { e.stopPropagation(); toggleAlerta(bl); }; }
  { const lb = $('rd-lang'); lb.onclick = (e) => { e.stopPropagation(); S.lang = S.lang === 'en' ? 'es' : 'en'; renderTodo(); }; }
  // Si CUALQUIER paso del montaje falla, no dejamos un rd-overlay a medias (overlay fijo que congela la pantalla
  // y, en modo overlay sobre la portada, bloquea su scroll para siempre): lo quitamos y propagamos el error para
  // que quien abrió el radar (p.ej. el bot) restaure su propia vista.
  try {
    pintarFiltros(); pintarTfs(); renderKpis(); renderAnalista();
    tick1s(); if (!S._clk) S._clk = setInterval(tick1s, 1000);
    escanear();
    if (!discOK()) mostrarDisc();
  } catch (e) {
    try { cerrar(); } catch (_) {} try { const o = $('rd-overlay'); if (o) o.remove(); } catch (_) {}
    throw e;
  }
}
function cerrar() {
  S._gen++; S.escaneando = false;
  try { clearInterval(S._clk); } catch (_) {} S._clk = null;
  try { clearTimeout(S._timer); } catch (_) {} S._timer = null;
  cerrarMenu(); cerrarComoFunciona();
  try { const st = document.getElementById('rd-alert-stack'); if (st) st.remove(); } catch (_) {}
  const ov = $('rd-overlay'); if (ov) ov.remove();
}

/* ═══════════════ disclaimer (misma dinámica de la plataforma) ═══════════════ */
function discOK() { try { return localStorage.getItem('radar_disc_ok') === '1'; } catch (_) { return false; } }
function mostrarDisc() {
  const host = $('rd-overlay') || document.body; if (host.querySelector('#rd-disc')) return;
  const es = discEs(false);
  const T = es ? { h: 'Aviso importante', p1: 'Radar es una herramienta de análisis con fines exclusivamente informativos y educativos. Aplica las reglas de S Trend 2.0 al mercado y ordena los resultados: no son recomendaciones ni asesoría financiera, de inversión, legal ni fiscal. DecFreedom no garantiza ningún resultado, beneficio ni rendimiento.', p2: 'Operar con apalancamiento conlleva un riesgo muy alto y puedes perder la totalidad de tu capital. Cada análisis, interpretación y decisión es TUYA y solo tú respondes por ella.', p3: 'En la máxima medida que permita la ley, DecFreedom, sus dueños, colaboradores y afiliados quedan exonerados de toda responsabilidad por cualquier pérdida, daño, reclamación o demanda derivada del uso de esta herramienta. Al continuar aceptas este aviso y los Términos y Condiciones.', chk: 'He leído y acepto este aviso y los Términos y Condiciones. Entiendo que el radar no garantiza ningún resultado y que uso la herramienta bajo mi entera responsabilidad.', ok: 'Aceptar' }
    : { h: 'Important notice', p1: 'Radar is an analysis tool for informational and educational purposes only. It applies the S Trend 2.0 rules to the market and ranks the results: they are not recommendations nor financial, investment, legal or tax advice. DecFreedom does not guarantee any result, profit or performance.', p2: 'Trading with leverage carries a very high risk and you may lose all of your capital. Every analysis, interpretation and decision is YOURS and you alone are responsible for it.', p3: 'To the maximum extent permitted by law, DecFreedom, its owners, contributors and affiliates are released from any liability for any loss, damage, claim or lawsuit arising from the use of this tool. By continuing you accept this notice and the Terms and Conditions.', chk: 'I have read and I accept this notice and the Terms and Conditions. I understand the radar guarantees no result and that I use the tool entirely at my own risk.', ok: 'Accept' };
  const m = document.createElement('div'); m.className = 'rd-discov'; m.id = 'rd-disc';
  m.innerHTML = `<div class="rd-disc-card"><img class="rd-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'"><div class="rd-disc-h">${T.h}</div><p>${T.p1}</p><p>${T.p2}</p><p>${T.p3}</p><label class="rd-disc-chk"><input type="checkbox" id="rd-disc-agree"><span>${T.chk}</span></label><button class="rd-disc-ok" id="rd-disc-ok" disabled>${T.ok}</button></div>`;
  host.appendChild(m); requestAnimationFrame(() => m.classList.add('on'));
  botonIdiomaDisc(m.querySelector('.rd-disc-card'), es, () => { m.remove(); mostrarDisc(); });
  const chk = m.querySelector('#rd-disc-agree'), ok = m.querySelector('#rd-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) ok.removeAttribute('disabled'); else ok.setAttribute('disabled', ''); });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('radar_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}

/* ═══════════════ menús (temporalidad y universo), como en S Trend 2.0 ═══════════════ */
let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function montarMenu(ancla, html, cls) {
  cerrarMenu(); const m = document.createElement('div'); m.className = 'rd-menu-wrap'; _menu = m; m.innerHTML = `<div class="rd-menu ${cls || ''}">${html}</div>`; document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 210; m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation()); setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10); return m;
}
function menuTfs(ancla) {
  const m = montarMenu(ancla, TFS.map((t) => `<button class="rd-mi ${t.id === S.tf ? 'on' : ''} ${TF_IDEAL[t.id] ? 'best' : ''}" data-tf="${t.id}">${t.n}</button>`).join(''));
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { S.tf = b.dataset.tf; cerrarMenu(); pintarTfs(); S.filas.clear(); S.velasCache.clear(); renderTabla(); escanear(); });
}
function menuUni(ancla) {
  const m = montarMenu(ancla, UNIVERSOS.map((u) => `<button class="rd-mi ${u.id === S.uni ? 'on' : ''}" data-u="${u.id}">${u.n}</button>`).join(''), 'one');
  m.querySelectorAll('[data-u]').forEach((b) => b.onclick = () => { S.uni = +b.dataset.u; cerrarMenu(); pintarTfs(); escanear(); });
}
function pintarTfs() { const a = $('rd-tfsel-n'); if (a) a.textContent = (TFS.find((t) => t.id === S.tf) || TFS[0]).n; const b = $('rd-unisel-n'); if (b) b.textContent = (UNIVERSOS.find((u) => u.id === S.uni) || UNIVERSOS[1]).n; }
function pintarFiltros() {
  const el = $('rd-filters'); if (!el) return; const es = S.lang === 'es', c = contar();
  el.innerHTML = FILTROS.map(([id, en, esn]) => `<button class="rd-chip ${S.filtro === id ? 'on' : ''}" data-f="${id}">${es ? esn : en}<i>${c[id] != null ? c[id] : ''}</i></button>`).join('') + `<span class="rd-hint">${es ? 'Toca una moneda: se abre en S Trend 2.0' : 'Tap a coin: it opens in S Trend 2.0'}</span>`;
  el.querySelectorAll('[data-f]').forEach((b) => b.onclick = () => { S.filtro = b.dataset.f; pintarFiltros(); renderTabla(); });
}

/* ═══════════════ datos: universo por volumen + velas por par (cola con peso controlado) ═══════════════ */
async function fetchJSON(u, ms) { const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), ms || 20000); try { const r = await fetch(u, { signal: ctl.signal }); if (!r.ok) { S._err = 'HTTP ' + r.status; return null; } const j = await r.json(); return j; } catch (e) { S._err = (e && e.name === 'AbortError') ? 'timeout' : 'network'; return null; } finally { clearTimeout(to); } }
async function cargarUniverso() {
  const j = await fetchJSON('https://api.binance.com/api/v3/ticker/24hr', 25000); if (!Array.isArray(j)) return null;
  // Solo monedas de NUESTRO catálogo cripto (con logo y id de CoinGecko): nunca acciones, tokenizados, oro ni estables. Datos únicamente de Binance Spot (sin API keys).
  let ops = S.ops; if (!ops || !ops.size) { try { ops = S.ops = (await operables()) || new Set(); } catch (_) { ops = new Set(); } }
  // SOLO las que se pueden operar en Spot on chain desde la gráfica del bot (contrato en BSC): nunca monedas sin liquidez
  const porId = new Map(PARES.filter((p) => p.s && /USDT$/.test(p.s) && p.cg && (!p.grupo || p.grupo === 'cripto') && !NO_CRIPTO.has(p.id) && !ESTABLES.has(p.id) && ops.has(p.id)).map((p) => [p.s, p]));
  const lista = j.filter((t) => porId.has(t.symbol) && +t.quoteVolume > 0 && +t.lastPrice > 0)
    .map((t) => ({ s: t.symbol, id: t.symbol.replace(/USDT$/, ''), px: +t.lastPrice, chg: +t.priceChangePercent, vol: +t.quoteVolume, cat: porId.get(t.symbol) }))
    .sort((a, b) => b.vol - a.vol);
  S.ticker = new Map(lista.map((x) => [x.s, x]));
  return S.uni ? lista.slice(0, S.uni) : lista;
}
function agregarVelas(base, sec) { const out = [], m = new Map(); for (const c of base) { const b = Math.floor(c.time / sec) * sec; let g = m.get(b); if (!g) { g = { time: b, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 }; m.set(b, g); out.push(g); } else { g.high = Math.max(g.high, c.high); g.low = Math.min(g.low, c.low); g.close = c.close; g.volume += c.volume || 0; } } return out; }
function conectarVelas(v) { for (let i = 1; i < v.length; i++) { const o = v[i - 1].close, c = v[i]; if (!(o > 0)) continue; v[i] = Object.assign({}, c, { open: o, high: Math.max(c.high, o), low: Math.min(c.low, o) }); } return v; }
async function velasPar(sym, tf) {
  const ex = BIN_EXTRA[tf], iv = ex ? ex.base : (BIN_NATIVO[tf] || '1h'), lim = ex ? 1000 : 400;
  const j = await fetchJSON('https://api.binance.com/api/v3/klines?symbol=' + sym + '&interval=' + iv + '&limit=' + lim, 20000); if (!Array.isArray(j) || j.length < 60) return null;
  const v = j.map((c) => ({ time: Math.floor(c[0] / 1000), open: +c[1], high: +c[2], low: +c[3], close: +c[4], volume: +(c[5] || 0) })).filter((x) => x.close > 0);
  return conectarVelas(ex ? agregarVelas(v, ex.sec) : v);
}
/* Analiza un par con el núcleo de S Trend 2.0 y devuelve la fila del radar. */
function analizar(u, v) {
  const ST = evaluarVelas(v, DEFAULTS.in); if (!ST) return null;
  const n = v.length; let est = estadoDe(v, ST); if (ST.pos && n - 1 - ST.pos.i <= FRESH_BARS) est = 4; const REF = referenciaDe(v, ST, est), bear = ST.trend === -1, p = ST.pos, c = v[n - 1];
  const barSec = n > 1 ? v[n - 1].time - v[n - 2].time : 3600, edadBars = p ? (n - 1 - p.i) : n, edadSec = edadBars * barSec, edadMin = !p;
  const rx = ST.rx[n - 1], yl = bear ? ST.dn[n - 1] : ST.up[n - 1], dRx = rx != null ? Math.abs(c.close - rx) / c.close * 100 : null;
  const rz = (ST.rechazos || []).length ? ST.rechazos[ST.rechazos.length - 1] : -1, rechazoReciente = rz >= 0 && n - 1 - rz <= 2 && (!p || rz > p.i);
  // puntuación para ordenar por oportunidad: señal nueva > rechazo > zona premium > tocando > cerca > esperando (más cerca, mejor)
  const score = (est === 4 ? 100 : est === 5 ? 90 : est === 3 ? 80 : est === 2 ? 70 : est === 1 ? 60 : 40) + (rechazoReciente ? 8 : 0) - Math.min(30, (dRx || 0) * 2);
  // Señal nueva = plan base del bot (Entrada 1 a mercado en la señal, stop del plan, TP1 +2.5%); lo demás = operativa de continuación (referenciaDe)
  let entry = REF.entry, stop = REF.stop, tgt = REF.tgt, mercado = REF.mercado, rrTxt = '1:' + (REF.rr || 2), banda = REF.riesgoPct;
  if (est === 4 && p) { entry = p.entry; stop = p.sl3; tgt = p.tp1; mercado = true; rrTxt = 'TP1 +2.5%'; banda = Math.abs(p.sl3 - p.entry) / p.entry * 100; }
  return { s: u.s, id: u.id, nom: (u.cat && u.cat.n) || u.id, cg: u.cat ? u.cat.cg : '', px: c.close, chg: u.chg, vol: u.vol, bear, edadSec, edadBars, edadMin, score, est, rechazoReciente, dRx, banda, rr: REF.rr, rrTxt, entry, stop, tgt, mercado, toques: (ST.toques || []).length, closes: v.slice(-60).map((x) => x.close), rxUlt: rx, ylUlt: yl, t: Date.now() };
}
async function escanear() {
  if (S.escaneando) return; const gen = ++S._gen; S.escaneando = true; S.progreso = 0; S._err = '';
  const cd = $('rd-cd'); if (cd) cd.classList.add('scan');
  try {
    const uni = await cargarUniverso(); if (gen !== S._gen) return;
    if (!uni) { mostrarVacio((S.lang === 'es' ? 'Datos no disponibles ahora mismo' : 'Market data unavailable right now') + (S._err ? ' (' + S._err + ')' : '') + (S.lang === 'es' ? '. Reintentando…' : '. Retrying…')); programar(20000); return; }
    S.universo = uni; S.total = uni.length;
    const vivos = new Set(uni.map((u) => u.s)); Array.from(S.filas.keys()).forEach((k) => { if (!vivos.has(k)) S.filas.delete(k); });
    // cola: 4 a la vez, pausa corta entre lotes (peso de klines ≤ 500 = 2, 1000 = 5; 100 pares a 45m ≈ 500 de 1200/min)
    let i = 0; const nuevosFresh = [];
    const worker = async () => { while (i < uni.length) { const u = uni[i++]; if (gen !== S._gen) return; const v = await velasPar(u.s, S.tf); if (gen !== S._gen) return; if (v) { const f = analizar(u, v); if (f) { const prev = S.filas.get(u.s); S.filas.set(u.s, f); const enEntrada = f.est === 4 || f.est === 5 || f.est === 3, clave = u.s + '|' + f.bear + '|' + f.est; if (enEntrada && !(prev && prev.est === f.est) && !S._prevFresh.has(clave)) nuevosFresh.push(f); } } S.progreso++; if (S.progreso % 6 === 0) { pintarProgreso(); renderTabla(); } await new Promise((r) => setTimeout(r, 120)); } };
    await Promise.all([worker(), worker(), worker(), worker()]); if (gen !== S._gen) return;
    S.ultimo = Date.now(); pintarProgreso(); renderTodo();
    nuevosFresh.forEach((f) => S._prevFresh.add(f.s + '|' + f.bear + '|' + f.est));
  if (S.alertOn && nuevosFresh.length) { if (nuevosFresh.length <= 3) nuevosFresh.forEach(avisarSenal); else avisarVarias(nuevosFresh); }
    programar(ESCANEO_MS);
  } finally { if (gen === S._gen) { S.escaneando = false; if (cd) cd.classList.remove('scan'); } }
}
function programar(ms) { try { clearTimeout(S._timer); } catch (_) {} S.proximo = Date.now() + ms; S._timer = setTimeout(() => { S._timer = null; escanear(); }, ms); }
function pintarProgreso() { const p = $('rd-prog'); if (p) p.style.setProperty('--w', S.total ? Math.round(100 * S.progreso / S.total) + '%' : '0%'); if (!S.escaneando && p) setTimeout(() => p.style.setProperty('--w', '0%'), 800); }
function mostrarVacio(txt) { const w = $('rd-wrap'); if (!w) return; w.innerHTML = `<div class="rd-empty" id="rd-empty">${esc(txt)}</div>`; }

/* ═══════════════ tabla ═══════════════ */
function contar() { const c = { all: 0, fresh: 0, premium: 0, setup: 0, near: 0, bull: 0, bear: 0 }; S.filas.forEach((f) => { c.all++; if (f.est === 4) c.fresh++; if (f.est === 3) c.premium++; if (f.est === 5 || f.rechazoReciente) c.setup++; if (f.est === 1 || f.est === 2) c.near++; if (f.bear) c.bear++; else c.bull++; }); return c; }
function pasaFiltro(f) { switch (S.filtro) { case 'fresh': return f.est === 4; case 'premium': return f.est === 3; case 'setup': return f.est === 5 || f.rechazoReciente; case 'near': return f.est === 1 || f.est === 2; case 'bull': return !f.bear; case 'bear': return f.bear; default: return true; } }
function filasVisibles() {
  let arr = Array.from(S.filas.values()).filter(pasaFiltro); if (S.q) arr = arr.filter((f) => f.id.indexOf(S.q) >= 0 || f.nom.toUpperCase().indexOf(S.q) >= 0);
  const k = S.orden.k, d = S.orden.dir; arr.sort((a, b) => { let x = a[k], y = b[k]; if (k === 'bias') { x = a.bear ? 0 : 1; y = b.bear ? 0 : 1; } if (k === 'id') return d * a.id.localeCompare(b.id); if (x == null) return 1; if (y == null) return -1; return d * (x - y); }); return arr;
}
const hace = (sec, es) => { if (sec == null) return '--'; const d = sec / 86400, h = sec / 3600; return d >= 1.5 ? Math.round(d) + (es ? ' d' : ' d') : h >= 1.5 ? Math.round(h) + ' h' : Math.max(1, Math.round(sec / 60)) + ' min'; };
const pct = (x, sg) => x == null ? '--' : ((sg && x >= 0 ? '+' : '') + x.toFixed(2) + '%');
function renderTabla() {
  const w = $('rd-wrap'); if (!w) return; const es = S.lang === 'es', arr = filasVisibles();
  if (!arr.length) { mostrarVacio(S.escaneando ? (es ? 'Escaneando el mercado…' : 'Scanning the market…') : (es ? 'Ninguna moneda cumple este filtro ahora mismo.' : 'No coin matches this filter right now.')); return; }
  const H = [['id', es ? 'Moneda' : 'Coin', ''], ['px', es ? 'Precio' : 'Price', 'r'], ['chg', '24h', 'r'], ['bias', es ? 'Sesgo · desde' : 'Bias · since', ''], ['score', es ? 'Estado' : 'Status', ''], ['entry', es ? 'Entrada' : 'Entry', 'r'], ['stop', 'Stop', 'r'], ['tgt', es ? 'Objetivo' : 'Target', 'r'], ['rr', 'R:R', 'r'], ['spark', '', '']];
  const th = H.map(([k, t, cls]) => `<th class="${cls} ${S.orden.k === k ? 'on' : ''}" data-k="${k}">${t}${S.orden.k === k ? (S.orden.dir < 0 ? ' ▾' : ' ▴') : ''}</th>`).join('');
  const rows = arr.map((f) => { const stTxt = estTxt(f, es) + (f.rechazoReciente && f.est !== 5 && f.est !== 4 ? ' ★' : '');
    return `<tr data-s="${f.s}" data-id="${f.id}"><td><div class="rd-coin"><i class="psel-logo" data-cg="${esc(f.cg)}" data-ico=""></i><div><b>${esc(f.id)}/USDT</b><small>${esc(f.nom)}</small></div></div></td><td class="r">${fmt(f.px)}</td><td class="r ${f.chg >= 0 ? 'rd-up' : 'rd-dn'}">${pct(f.chg, true)}</td><td><span class="rd-bias ${f.bear ? 'bear' : 'bull'}">${f.bear ? (es ? 'BAJISTA' : 'BEARISH') : (es ? 'ALCISTA' : 'BULLISH')}<small>${(f.edadMin ? '> ' : '') + hace(f.edadSec, es)}</small></span></td><td><span class="rd-st e${f.est} ${f.bear ? 'bear' : 'bull'}">${stTxt}</span></td><td class="r">${fmt(f.entry)}<small class="rd-mk">${f.mercado ? (es ? 'mercado' : 'market') : (es ? 'límite' : 'limit')}</small></td><td class="r rd-dn">${fmt(f.stop)}</td><td class="r rd-up">${fmt(f.tgt)}</td><td class="r">${f.rrTxt}<small class="rd-mk">stop ${pct(f.banda)}</small></td><td><canvas class="rd-spark" width="192" height="56" data-s="${f.s}"></canvas></td></tr>`; }).join('');
  w.innerHTML = `<table class="rd-t"><thead><tr>${th}</tr></thead><tbody>${rows}</tbody></table>`;
  w.querySelectorAll('th[data-k]').forEach((h) => h.onclick = () => { const k = h.dataset.k; if (k === 'spark') return; if (S.orden.k === k) S.orden.dir = -S.orden.dir; else S.orden = { k, dir: (k === 'id') ? 1 : -1 }; renderTabla(); });
  w.querySelectorAll('tbody tr').forEach((tr) => tr.onclick = () => abrirEnBot(tr.dataset.id));
  w.querySelectorAll('i.psel-logo').forEach((i) => { const tr = i.closest('tr'), id = tr ? tr.dataset.id : ''; i.textContent = id ? id[0] : ''; if (i.dataset.cg) { try { Promise.resolve(pintarLogoPar(i)).then(() => { if (!i.classList.contains('con')) i.textContent = id ? id[0] : ''; }).catch(() => {}); } catch (_) {} } });
  w.querySelectorAll('canvas.rd-spark').forEach((cv) => { const f = S.filas.get(cv.dataset.s); if (f) sparkline(cv, f); });
}
function volTxt(v) { if (v == null) return '--'; return v >= 1e9 ? (v / 1e9).toFixed(2) + 'B' : v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : v >= 1e3 ? (v / 1e3).toFixed(0) + 'K' : v.toFixed(0); }
function sparkline(cv, f) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, c = f.closes; if (!c || c.length < 2) return; g.clearRect(0, 0, W, H);
  const mn = Math.min(...c), mx = Math.max(...c), sp = (mx - mn) || 1, Y = (p) => H - 4 - (p - mn) / sp * (H - 8), X = (i) => 4 + i / (c.length - 1) * (W - 8);
  const up = c[c.length - 1] >= c[0]; g.strokeStyle = up ? '#2ee86a' : '#ff5b6e'; g.lineWidth = 2.2; g.lineJoin = 'round'; g.beginPath(); c.forEach((p, i) => i ? g.lineTo(X(i), Y(p)) : g.moveTo(X(i), Y(p))); g.stroke();
  g.fillStyle = up ? '#2ee86a' : '#ff5b6e'; g.beginPath(); g.arc(X(c.length - 1), Y(c[c.length - 1]), 3.2, 0, 7); g.fill();
}
/* Abre la moneda en S Trend 2.0. El overlay del radar NO se elimina: se oculta y se vuelve a mostrar cuando el usuario cierra el bot
 * (Back del bot = vuelve al radar). Causa raíz del fallo anterior: analisis.js vigila los elementos que la herramienta añadió al body y,
 * en cuanto el overlay del radar desaparecía, barría también el overlay recién creado del bot y reabría el selector de Análisis. */
async function abrirEnBot(id) {
  if (S._abriendo) return; S._abriendo = true; const ov = $('rd-overlay');
  try {
    const m = await import(new URL('../strendbot/strendbot.js?v=100', import.meta.url).href);
    if (ov) ov.style.display = 'none'; cerrarMenu(); cerrarComoFunciona();
    await m.abrirSTrendBot({ par: id, tf: S.tf });
    if (!document.getElementById('stb-overlay')) throw new Error('bot sin overlay');
    const volver = () => { if (document.getElementById('stb-overlay')) return; clearInterval(t); try { obs.disconnect(); } catch (_) {} const o = $('rd-overlay'); if (o) { o.style.display = ''; renderTodo(); } };
    const obs = new MutationObserver(volver); obs.observe(document.body, { childList: true }); const t = setInterval(volver, 500);
  } catch (e) {
    if (ov) ov.style.display = '';
    try { console.warn('[radar] abrir en S Trend 2.0', e); } catch (_) {}
    toast({ accent: 'info', title: S.lang === 'es' ? 'No pude abrir ' + id : 'Could not open ' + id, body: S.lang === 'es' ? 'Vuelve a intentarlo en un momento.' : 'Please try again in a moment.', dur: 6000 });
  } finally { S._abriendo = false; }
}

/* ═══════════════ KPIs + analista del radar ═══════════════ */
function renderKpis() {
  const el = $('rd-kpis'); if (!el) return; const es = S.lang === 'es', c = contar(), all = c.all || 1;
  const filas = Array.from(S.filas.values()), rojas = filas.filter((f) => f.chg < 0).length, pRojas = Math.round(100 * rojas / all), pBull = Math.round(100 * c.bull / all);
  const ya = c.fresh + c.setup + c.premium;
  el.innerHTML = `<div class="rd-kpi gold"><b>${ya}</b><span>${es ? 'Operables ya' : 'Trade now'}</span></div><div class="rd-kpi prem"><b>${c.near}</b><span>${es ? 'Preparándose' : 'Setting up'}</span></div><div class="rd-kpi ${pBull >= 50 ? 'bull' : 'bear'}"><b>${pBull}%</b><span>${es ? 'Ciclos alcistas' : 'Bullish cycles'}</span></div><div class="rd-kpi ${pRojas >= 50 ? 'bear' : 'bull'}"><b>${pRojas}%</b><span>${es ? 'En rojo 24h' : 'Red on 24h'}</span></div>`;
}
function renderAnalista() {
  const t = $('rd-an-text'); if (!t) return; const es = S.lang === 'es', c = contar();
  const sub = $('rd-an-sub'); if (sub) sub.textContent = es ? 'Solo apoyo · no es asesoría financiera' : 'Support only · not financial advice';
  const dis = $('rd-an-dis'); if (dis) dis.textContent = es ? 'Esto no es asesoría financiera. El radar solo aplica las reglas del sistema al mercado y no garantiza ningún resultado.' : 'This is not financial advice. The radar only applies the system\'s rules to the market and guarantees no result.';
  const lb = $('rd-lang'); if (lb) lb.textContent = es ? 'EN' : 'ES';
  if (!c.all) { t.innerHTML = `<p>${es ? 'Escaneando. En segundos te digo qué se puede operar ya y qué se está preparando.' : 'Scanning. In seconds I will tell you what can be traded now and what is setting up.'}</p>`; return; }
  const filas = Array.from(S.filas.values()), all = c.all || 1, rojas = filas.filter((f) => f.chg < 0).length, pRojas = Math.round(100 * rojas / all), pBull = Math.round(100 * c.bull / all);
  const ya = filasVisiblesPara(['fresh', 'setup', 'premium'], 6);
  const fila = (f, extra) => `<li data-id="${f.id}"><b>${esc(f.id)}</b><span>${extra}</span></li>`;
  const dirTxt = (f) => f.bear ? (es ? 'SHORT' : 'SHORT') : 'LONG';
  let html = '';
  // 1) lo operable ya, con los números de la operación (lo que importa)
  html += `<p class="rd-an-h">${es ? 'Operables ya' : 'Trade now'}</p>`;
  if (ya.length) html += '<ul>' + ya.map((f) => fila(f, `<i class="${f.bear ? 'rd-dn' : 'rd-up'}">${dirTxt(f)}</i> ${estCorto(f, es)}<br>${es ? 'entra' : 'in'} ${fmt(f.entry)} · stop ${fmt(f.stop)} · tp ${fmt(f.tgt)} · ${f.rrTxt}`)).join('') + '</ul>';
  else html += `<p>${es ? 'Ninguna ahora mismo. Deja la campana activada: te aviso en cuanto una llegue.' : 'None right now. Leave the bell on: I will ping you as soon as one arrives.'}</p>`;
  // 2) las más cercanas a su línea de reacción (lo normal es que no haya entrada: aquí se ve cuál llegará antes y qué orden límite dejar)
  const cerca = filas.filter((f) => f.est < 3 && f.dRx != null).sort((x, y) => x.dRx - y.dRx).slice(0, 5);
  html += `<p class="rd-an-h">${es ? 'Más cerca de su línea' : 'Closest to their line'}</p>`;
  if (cerca.length) html += '<ul>' + cerca.map((f) => fila(f, `<i class="${f.bear ? 'rd-dn' : 'rd-up'}">${dirTxt(f)}</i> ${pct(f.dRx)} ${es ? 'de la línea' : 'away'}${f.est === 2 ? (es ? ' · tocando' : ' · touching') : ''}<br>${es ? 'límite' : 'limit'} ${fmt(f.entry)} · stop ${fmt(f.stop)} · ${f.rrTxt}`)).join('') + '</ul>';
  // 3) últimas señales del sistema (cuándo cambió cada ciclo)
  const ult = filas.filter((f) => !f.edadMin).sort((x, y) => x.edadSec - y.edadSec).slice(0, 4);
  if (ult.length) html += `<p class="rd-an-h">${es ? 'Últimas señales' : 'Latest signals'}</p><ul>` + ult.map((f) => fila(f, `<i class="${f.bear ? 'rd-dn' : 'rd-up'}">${f.bear ? 'SELL' : 'BUY'}</i> ${es ? 'hace' : ''} ${hace(f.edadSec, es)}${es ? '' : ' ago'} · ${pct(f.chg, true)} 24h`)).join('') + '</ul>';
  // 3) una sola frase de contexto que cambia la decisión
  let ctx;
  if (pRojas >= 65 && pBull >= 50) ctx = es ? `Ojo: ${pBull}% de ciclos siguen alcistas pero ${pRojas}% cae hoy. Es retroceso dentro de ciclos vivos: el largo solo con rechazo de la verde; si rompe la amarilla, cambia a SELL.` : `Careful: ${pBull}% of cycles are still bullish but ${pRojas}% are falling today. That is a pullback inside live cycles: long only on a green-line rejection; if the yellow breaks, it flips to SELL.`;
  else if (pRojas >= 65) ctx = es ? `Mercado vendedor (${pRojas}% en rojo, ${100 - pBull}% de ciclos bajistas): prioriza los cortos de la lista.` : `Seller's market (${pRojas}% red, ${100 - pBull}% bearish cycles): prioritise the shorts on the list.`;
  else if (pRojas <= 35 && pBull <= 50) ctx = es ? `Ojo: ${100 - pBull}% de ciclos siguen bajistas pero ${100 - pRojas}% sube hoy. Es rebote: el corto solo con rechazo de la roja; si rompe la amarilla, cambia a BUY.` : `Careful: ${100 - pBull}% of cycles are still bearish but ${100 - pRojas}% are rising today. That is a bounce: short only on a red-line rejection; if the yellow breaks, it flips to BUY.`;
  else if (pRojas <= 35) ctx = es ? `Mercado comprador (${100 - pRojas}% en verde, ${pBull}% de ciclos alcistas): prioriza los largos de la lista.` : `Buyer's market (${100 - pRojas}% green, ${pBull}% bullish cycles): prioritise the longs on the list.`;
  else ctx = es ? `Mercado mixto hoy: decide moneda a moneda, no por el ambiente.` : `Mixed market today: decide coin by coin, not by the mood.`;
  html += `<p class="rd-an-ctx">${ctx}</p>`;
  t.innerHTML = html; t.querySelectorAll('li[data-id]').forEach((li) => li.onclick = () => abrirEnBot(li.dataset.id));
}
function filasVisiblesPara(filtros, max) { const prev = S.filtro, out = []; for (const f of filtros) { S.filtro = f; filasVisibles().forEach((x) => { if (out.length < max && !out.find((y) => y.s === x.s)) out.push(x); }); } S.filtro = prev; return out; }
function renderTodo() { pintarFiltros(); renderTabla(); renderKpis(); renderAnalista(); }

/* ═══════════════ cuenta regresiva ═══════════════ */
function tick1s() { const el = $('rd-cd-v'), ring = $('rd-cd-ring'); if (!el) return; if (S.escaneando) { el.textContent = (S.lang === 'es' ? 'scan ' : 'scan ') + (S.total ? Math.round(100 * S.progreso / S.total) + '%' : ''); if (ring) ring.style.setProperty('--p', S.total ? (S.progreso / S.total).toFixed(3) : 0); return; } const rem = Math.max(0, Math.ceil((S.proximo - Date.now()) / 1000)), m = Math.floor(rem / 60), s = rem % 60; el.textContent = (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s); if (ring) ring.style.setProperty('--p', (1 - rem / (ESCANEO_MS / 1000)).toFixed(3)); }

/* ═══════════════ campana (clon del sistema de S Trend 2.0) ═══════════════ */
function pedirPermisoNotif(cb) { if (!('Notification' in window)) { cb('unsupported'); return; } if (Notification.permission !== 'default') { cb(Notification.permission); return; } let hecho = false; const fin = (p) => { if (hecho) return; hecho = true; cb(p || Notification.permission || 'default'); }; try { const r = Notification.requestPermission(fin); if (r && typeof r.then === 'function') r.then(fin).catch(() => fin('default')); } catch (_) { fin('default'); } }
function toggleAlerta(btn) {
  S.alertOn = S.alertOn ? 0 : 1; if (btn) btn.classList.toggle('on', !!S.alertOn); if (!S.alertOn) return; const es = S.lang === 'es';
  pedirPermisoNotif((estado) => { const granted = estado === 'granted'; const body = granted ? (es ? 'Las notificaciones de este sitio ya están permitidas en tu navegador, por eso no te volvió a preguntar. Acabas de oír el sonido: te avisaré así y con notificación cada vez que una moneda llegue a punto de entrada en esta temporalidad (BUY o SELL nueva, rechazo o zona premium), aunque tengas la pestaña en segundo plano.' : 'Notifications for this site are already allowed in your browser, that is why it did not ask again. You just heard the sound: I will ping you like this plus a notification every time a coin reaches an entry point on this timeframe (fresh BUY or SELL, rejection or premium zone), even with the tab in the background.') : estado === 'denied' ? (es ? 'El navegador tiene las notificaciones bloqueadas para este sitio (en incógnito Chrome las bloquea siempre). Actívalas en el candado junto a la dirección. Mientras, cada señal sonará y saldrá aquí.' : 'The browser has notifications blocked for this site (Chrome always blocks them in Incognito). Allow them from the lock icon next to the address. Meanwhile every signal will sound and show here.') : (es ? 'Cada señal sonará y saldrá aquí mientras el radar esté abierto.' : 'Every signal will sound and show here while the radar is open.'); toast({ accent: 'info', title: es ? 'Alertas activadas' : 'Alerts on', body, dur: 8000 }); });
  try { const AC = window.AudioContext || window.webkitAudioContext; if (AC) { S._audioCtx = S._audioCtx || new AC(); if (S._audioCtx.state === 'suspended') S._audioCtx.resume().catch(() => {}); } } catch (_) {}
  try { sonar(); } catch (_) {}
}
function avisarSenal(f) {
  const es = S.lang === 'es', L = !f.bear, tf = (TFS.find((x) => x.id === S.tf) || {}).n || S.tf, que = estCorto(f, es), title = f.id + '/USDT · ' + que.toUpperCase() + ' (' + tf + ')';
  const body = es ? (f.id + ' entró en ' + que + ' a ' + fmt(f.px) + ' (' + (L ? 'largo' : 'corto') + '). Entrada ' + fmt(f.entry) + ' · stop ' + fmt(f.stop) + ' · objetivo ' + fmt(f.tgt) + '. Tócala en la lista y la abro en S Trend 2.0.') : (f.id + ' is now a ' + que + ' at ' + fmt(f.px) + ' (' + (L ? 'long' : 'short') + '). Entry ' + fmt(f.entry) + ' · stop ' + fmt(f.stop) + ' · target ' + fmt(f.tgt) + '. Tap it in the list and I open it in S Trend 2.0.');
  try { sonar(); } catch (_) {} try { if ('Notification' in window && Notification.permission === 'granted') { const n = new Notification(title, { body, icon: LOGO, tag: 'rd-' + f.s, renotify: true, silent: true }); n.onclick = () => { try { window.focus(); } catch (_) {} try { n.close(); } catch (_) {} }; setTimeout(() => { try { n.close(); } catch (_) {} }, 12000); } } catch (_) {}
  toast({ accent: L ? 'long' : 'short', title, lead: (L ? 'BUY' : 'SELL') + (es ? ' nueva' : ' new'), body, dur: 14000 });
}
function avisarVarias(lista) {
  const es = S.lang === 'es', tf = (TFS.find((x) => x.id === S.tf) || {}).n || S.tf, nombres = lista.slice(0, 8).map((f) => f.id + ' ' + (f.bear ? '↓' : '↑')).join(', ') + (lista.length > 8 ? '…' : '');
  const title = (es ? lista.length + ' monedas en punto de entrada (' : lista.length + ' coins at an entry point (') + tf + ')', body = nombres + (es ? '. Ábrelas desde la lista.' : '. Open them from the list.');
  try { sonar(); } catch (_) {} try { if ('Notification' in window && Notification.permission === 'granted') { const n = new Notification(title, { body, icon: LOGO, tag: 'rd-multi', renotify: true, silent: true }); setTimeout(() => { try { n.close(); } catch (_) {} }, 12000); } } catch (_) {}
  toast({ accent: 'info', title, lead: 'RADAR', body, dur: 14000 });
}
function sonar() { const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; let ctx = S._audioCtx; if (!ctx) ctx = S._audioCtx = new AC(); if (ctx.state === 'suspended') ctx.resume().catch(() => {}); const now = ctx.currentTime, master = ctx.createGain(); master.gain.setValueAtTime(0.0001, now); master.gain.exponentialRampToValueAtTime(0.6, now + 0.02); master.gain.exponentialRampToValueAtTime(0.0001, now + 1.25); master.connect(ctx.destination); [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), t = now + i * 0.1; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.9, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5); o.connect(g); g.connect(master); o.start(t); o.stop(t + 0.55); }); }
function toast(o) {
  estiloAlerta(); let stack = document.getElementById('rd-alert-stack'); if (!stack) { stack = document.createElement('div'); stack.id = 'rd-alert-stack'; stack.className = 'rd-alert-stack'; document.body.appendChild(stack); }
  const card = document.createElement('div'), acc = o.accent === 'long' ? 'long' : o.accent === 'short' ? 'short' : 'info'; card.className = 'rd-alert rd-alert-' + acc;
  card.innerHTML = '<div class="rd-alert-ic">' + IC_RADAR + '</div><div class="rd-alert-bd">' + (o.lead ? '<span class="rd-alert-badge">' + o.lead + '</span>' : '') + '<div class="rd-alert-ti">' + o.title + '</div>' + (o.body ? '<div class="rd-alert-tx">' + o.body + '</div>' : '') + '</div><button class="rd-alert-x" title="Dismiss">&times;</button><span class="rd-alert-bar"></span>';
  stack.appendChild(card); requestAnimationFrame(() => card.classList.add('in')); const quitar = () => { card.classList.remove('in'); setTimeout(() => { try { card.remove(); } catch (_) {} }, 320); }; card.querySelector('.rd-alert-x').onclick = quitar; const dur = o.dur || 10000, bar = card.querySelector('.rd-alert-bar'); if (bar) { bar.style.transition = 'transform ' + dur + 'ms linear'; requestAnimationFrame(() => { bar.style.transform = 'scaleX(0)'; }); } setTimeout(quitar, dur);
}
function estiloAlerta() {
  if (document.getElementById('rd-alert-css')) return; const s = document.createElement('style'); s.id = 'rd-alert-css';
  s.textContent = `.rd-alert-stack{position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:100000;display:flex;flex-direction:column;gap:10px;width:min(440px,calc(100vw - 24px));pointer-events:none}
  .rd-alert{position:relative;overflow:hidden;display:flex;gap:11px;padding:13px 13px 15px;border-radius:15px;background:linear-gradient(180deg,#121823,#0c1017);border:1px solid #273142;box-shadow:0 18px 44px rgba(0,0,0,.55);color:#eaf1fb;pointer-events:auto;opacity:0;transform:translateY(-14px) scale(.98);transition:opacity .3s ease,transform .3s cubic-bezier(.2,.9,.3,1.2)}
  .rd-alert.in{opacity:1;transform:none}.rd-alert-ic{flex:0 0 auto;width:34px;height:34px;border-radius:10px;display:grid;place-items:center;background:rgba(232,184,75,.14);color:#E8B84B;border:1px solid rgba(232,184,75,.3)}
  .rd-alert-short .rd-alert-ic{background:rgba(255,91,110,.14);color:#ff7b89;border-color:rgba(255,91,110,.32)}.rd-alert-long .rd-alert-ic{background:rgba(46,232,106,.14);color:#2ee86a;border-color:rgba(46,232,106,.32)}
  .rd-alert-bd{flex:1 1 auto;min-width:0}.rd-alert-badge{display:inline-block;font:800 10px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.09em;text-transform:uppercase;color:#06110b;background:#E8B84B;padding:2px 8px;border-radius:999px;margin-bottom:5px}
  .rd-alert-short .rd-alert-badge{background:#ff5b6e;color:#1a0608}.rd-alert-long .rd-alert-badge{background:#2ee86a;color:#04120a}
  .rd-alert-ti{font:800 14px 'Chakra Petch',system-ui,sans-serif;letter-spacing:.02em;color:#fff;margin-bottom:3px}.rd-alert-tx{font:500 12.5px/1.45 'Inter',system-ui,sans-serif;color:#c3cedb}
  .rd-alert-x{position:absolute;top:8px;right:9px;width:20px;height:20px;border:none;background:transparent;color:#8794a3;font-size:18px;line-height:1;cursor:pointer;border-radius:6px}.rd-alert-x:hover{color:#fff;background:rgba(255,255,255,.08)}
  .rd-alert-bar{position:absolute;left:0;bottom:0;height:3px;width:100%;transform-origin:left;transform:scaleX(1);background:#E8B84B}.rd-alert-short .rd-alert-bar{background:#ff5b6e}.rd-alert-long .rd-alert-bar{background:#2ee86a}`;
  document.head.appendChild(s);
}

/* ═══════════════ cómo funciona ═══════════════ */
function cerrarComoFunciona() { const m = $('rd-modal'); if (m) m.remove(); }
function abrirComoFunciona() {
  cerrarComoFunciona(); const es = S.lang === 'es';
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">Radar</b> vigila los pares USDT de Binance Spot y aplica <b>S Trend 2.0</b> a cada uno en la temporalidad elegida. En vez de mirar moneda por moneda, el radar te dice dónde está pasando algo ahora mismo.</p>
    <h4>Estados</h4><p><b>Señal nueva</b>: BUY o SELL confirmada en las últimas velas (se opera con el plan base: Entrada 1 a mercado, 2 y 3 en contra). <b>Rechazo</b>: el precio tocó la línea roja/verde y cerró de vuelta (entrada de continuación). <b>Zona premium</b>: el precio está entre la línea roja/verde y la amarilla (territorio de short o long a favor del sesgo). <b>Tocando</b> y <b>Cerca</b>: prepárate. <b>Sin entrada</b>: nada que hacer. La ★ marca que además rechazó la amarilla hace poco (continuación).</p>
    <h4>Columnas</h4><p><b>Sesgo · desde</b>: ciclo alcista o bajista según la amarilla y hace cuánto salió la señal que lo abrió. <b>Entrada</b>: en una señal nueva, la Entrada 1 del plan base (a mercado en la señal, stop del plan y TP1 +2.5%); en lo demás, a mercado si el precio ya está en la zona o límite en la línea de reacción si hay que esperarlo, con el <b>stop</b> al otro lado de la amarilla y el <b>objetivo</b> según el tamaño del stop (1:2 si es menor del 4%, 1:1.5 hasta el 8%, 1:1 si es mayor). La mini gráfica muestra las últimas 60 velas.</p>
    <h4>Monedas y escaneo</h4><p>Solo las monedas que se pueden operar en Spot on chain desde la gráfica del bot (las que tienen contrato en BSC), ordenadas por volumen de 24 h en Binance Spot. Nunca acciones, oro, estables ni monedas sin liquidez; no se consume ninguna API key. Se vuelve a escanear cada 3 minutos; el reloj lo muestra y un toque escanea ya. Con la <b>campana</b> te aviso con sonido y notificación del navegador cuando una moneda llega a punto de entrada (BUY o SELL nueva, rechazo o zona premium), también con la pestaña en segundo plano.</p>
    <h4>Abrir una moneda</h4><p>Toca cualquier fila y la abro en S Trend 2.0 en esta temporalidad, con el analista, Señálame la entrada y Entradas escalonadas.</p>
    <div class="rd-modal-dis">Esto no es asesoría financiera y no garantiza ningún beneficio. Operar con apalancamiento puede hacerte perder todo tu capital. Cada decisión es tuya.</div>`
  : `
    <p><b style="color:#eef4fb">Radar</b> watches the USDT pairs on Binance Spot and applies <b>S Trend 2.0</b> to each of them on the chosen timeframe. Instead of checking coin by coin, the radar tells you where something is happening right now.</p>
    <h4>Statuses</h4><p><b>Fresh signal</b>: a BUY or SELL confirmed in the last candles (traded with the base plan: Entry 1 at market, 2 and 3 against). <b>Rejection</b>: price touched the red/green line and closed back (continuation entry). <b>Premium zone</b>: price is between the red/green line and the yellow one (short or long territory in favour of the bias). <b>Touching</b> and <b>Near</b>: get ready. <b>No trade</b>: nothing to do. The ★ marks a recent rejection of the yellow line as well (continuation).</p>
    <h4>Columns</h4><p><b>Bias · since</b>: bullish or bearish cycle by the yellow line and how long ago the signal that opened it printed. <b>Entry</b>: on a fresh signal, Entry 1 of the base plan (at market on the signal, plan stop and TP1 +2.5%); otherwise at market if price is already in the zone or a limit at the reaction line if it has to come to it, with the <b>stop</b> beyond the yellow line and the <b>target</b> by the stop size (1:2 under 4%, 1:1.5 up to 8%, 1:1 above). The mini chart shows the last 60 candles.</p>
    <h4>Coins and scanning</h4><p>Only the coins you can trade in Spot on chain from the bot's chart (the ones with a BSC contract), ranked by 24h volume on Binance Spot. Never stocks, gold, stablecoins or illiquid coins; no API key is used. It rescans every 3 minutes; the clock shows it and a tap scans now. With the <b>bell</b> I ping you with sound and a browser notification when a coin reaches an entry point (fresh BUY or SELL, rejection or premium zone), also with the tab in the background.</p>
    <h4>Open a coin</h4><p>Tap any row and I open it in S Trend 2.0 on this timeframe, with the analyst, Show me the entry and Split entries.</p>
    <div class="rd-modal-dis">This is not financial advice and guarantees no profit. Trading with leverage can cost you all of your capital. Every decision is yours.</div>`;
  const ov = document.createElement('div'); ov.className = 'rd-modal'; ov.id = 'rd-modal';
  ov.innerHTML = `<div class="rd-modal-box"><div class="rd-modal-h"><b>Radar · ${es ? 'cómo funciona' : 'how it works'}</b>${(window.__dfTutor && window.__dfTutor.guiaActual()) ? `<button class="rd-modal-x" id="rd-modal-tour" title="${es ? 'Recorrido guiado' : 'Guided tour'}"><svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M3 11l18-8-8 18-2-8z\"/></svg></button>` : ''}<button class="rd-modal-x" id="rd-modal-x">✕</button></div><div class="rd-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov); ov.addEventListener('click', (e) => { if (e.target === ov) cerrarComoFunciona(); }); $('rd-modal-x').onclick = cerrarComoFunciona;
  const tb = $('rd-modal-tour'); if (tb) tb.onclick = (e) => { e.stopPropagation(); cerrarComoFunciona(); try { window.__dfTutor.repetirGuia(); } catch (_) {} };   // [REGLA GLOBAL] relanzar el tutorial desde la ayuda
}

/* ═══════════════ export: ficha PNG con las filas visibles (cabecera + marca, como las demás secciones) ═══════════════ */
function imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
async function exportar() {
  const arr = filasVisibles().slice(0, 25); if (!arr.length) return; const es = S.lang === 'es', tf = (TFS.find((x) => x.id === S.tf) || {}).n || S.tf;
  const W = 1200, top = 118, rowH = 44, foot = 70, H = top + 40 + arr.length * rowH + foot, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
  const marca = await imgLista(BRAND_IMG);
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H); g.fillStyle = '#07080b'; g.fillRect(0, 0, W, top); g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  g.fillStyle = '#E8B84B'; g.font = '800 34px "Plus Jakarta Sans",system-ui,sans-serif'; g.textBaseline = 'alphabetic'; g.fillText('RADAR', 40, 52); const wT = g.measureText('RADAR').width; g.fillStyle = '#e8ecf2'; g.font = '800 20px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('S Trend 2.0 · Binance Spot · ' + tf, 40 + wT + 18, 52);
  g.fillStyle = '#8b96a3'; g.font = '600 15px "IBM Plex Mono",monospace'; const fTxt = (FILTROS.find((f) => f[0] === S.filtro) || FILTROS[0])[es ? 2 : 1]; g.fillText((UNIVERSOS.find((u) => u.id === S.uni) || {}).n + '  ·  ' + fTxt + '  ·  ' + new Date().toLocaleString('en-GB') + ' UTC', 40, 84);
  const cols = [[40, es ? 'MONEDA' : 'COIN', 'left'], [330, es ? 'PRECIO' : 'PRICE', 'right'], [420, '24H', 'right'], [470, es ? 'SESGO' : 'BIAS', 'left'], [640, es ? 'ESTADO' : 'STATUS', 'left'], [930, es ? 'ENTRADA' : 'ENTRY', 'right'], [1030, 'STOP', 'right'], [1130, es ? 'OBJETIVO' : 'TARGET', 'right']];
  g.font = '700 12px "IBM Plex Mono",monospace'; g.fillStyle = '#7d8794'; cols.forEach(([x, t, al]) => { g.textAlign = al; g.fillText(t, x, top + 26); }); g.strokeStyle = '#13151a'; g.beginPath(); g.moveTo(40, top + 34); g.lineTo(W - 40, top + 34); g.stroke();
  arr.forEach((f, i) => { const y = top + 40 + i * rowH + 28; if (i) { g.strokeStyle = '#12171f'; g.beginPath(); g.moveTo(40, y - 30); g.lineTo(W - 40, y - 30); g.stroke(); }
    g.textAlign = 'left'; g.fillStyle = '#eef4fb'; g.font = '800 18px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(f.id + '/USDT', 40, y); const wN = g.measureText(f.id + '/USDT').width; g.fillStyle = '#7d8794'; g.font = '600 12px "Plus Jakarta Sans",system-ui,sans-serif'; if (f.nom !== f.id) g.fillText(f.nom, 40 + wN + 10, y);
    g.textAlign = 'right'; g.fillStyle = '#eef4fb'; g.font = '700 15px "IBM Plex Mono",monospace'; g.fillText(fmt(f.px), 330, y); g.fillStyle = f.chg >= 0 ? '#2ee86a' : '#ff5b6e'; g.fillText(pct(f.chg, true), 420, y);
    g.textAlign = 'left'; g.fillStyle = f.bear ? '#ff2a2a' : '#01fe0a'; g.font = '800 14px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText((f.bear ? (es ? 'BAJISTA' : 'BEARISH') : (es ? 'ALCISTA' : 'BULLISH')) + '  ' + (f.edadMin ? '> ' : '') + hace(f.edadSec, es), 470, y);
    g.fillStyle = f.est >= 3 ? '#E8B84B' : '#cdd7e2'; g.font = '700 14px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(estTxt(f, es), 640, y);
    g.textAlign = 'right'; g.fillStyle = '#d4dae1'; g.font = '700 14px "IBM Plex Mono",monospace'; g.fillText(fmt(f.entry), 930, y); g.fillStyle = '#ff5b6e'; g.fillText(fmt(f.stop), 1030, y); g.fillStyle = '#2ee86a'; g.fillText(fmt(f.tgt) + '  ' + f.rrTxt, 1130, y); });
  const fy = H - foot; g.fillStyle = 'rgba(255,255,255,.03)'; g.fillRect(0, fy, W, foot); g.strokeStyle = 'rgba(232,184,75,.35)'; g.beginPath(); g.moveTo(0, fy + 0.5); g.lineTo(W, fy + 0.5); g.stroke();
  g.textAlign = 'left'; g.textBaseline = 'middle'; let dx = 40; if (marca && marca.naturalWidth) { const mh = 40, mw = marca.naturalWidth * (mh / marca.naturalHeight); try { g.drawImage(marca, 40, fy + (foot - mh) / 2, mw, mh); } catch (_) {} dx = 40 + mw + 16; }
  g.fillStyle = '#dfe5ec'; g.font = '700 17px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('decfreedom.com', dx, fy + foot / 2 + 1); g.textAlign = 'right'; g.fillStyle = '#E8B84B'; g.font = '800 17px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('Radar · S Trend 2.0', W - 40, fy + foot / 2 + 1);
  try { const a = document.createElement('a'); a.download = 'DecFreedom-Radar-' + S.tf + '.png'; a.href = cv.toDataURL('image/png'); a.click(); } catch (_) {}
}

export { S };
