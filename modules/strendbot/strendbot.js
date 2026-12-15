/* strendbot.js · S Trend Bot — sección de Análisis.
 *
 * CLON del shell aprobado de Sweep Reversal (modules/sweep/sweep.js), con la estrategia cambiada por el bot
 * SuperTrend 2/19 (estrategia.js de esta carpeta). REUTILIZA todo lo ya aprobado, sin inventar nada:
 *   - lightweight-charts LOCAL (../trading-demo/vendor), misma config que Catalyst/Sweep.
 *   - cruceta UNIFORME (niveles/cruceta.js) y SELECTOR de pares compartido (solo cripto; DOGE por default).
 *   - barra de dibujo compartida (niveles/barra.js) con su papelera, capa de indicadores (indicadores/capa.js).
 *   - datos de Sweep (../sweep/datos.js) + MISMO stream WebSocket que Orderblock; velas SIN HUECOS.
 *   - timer de vela, campana de alertas (permiso + sonido + toast), analista bilingüe, disclaimer y export.
 * Lo propio del bot: umbral de tendencia amarillo, 6 EMAs activables, Limit 1/2/3 + TP1/TP2, panel inferior
 * izquierdo y señales LONG/SHORT confirmadas al cierre, que disparan la campana.
 */
import { pintarCruceta, cursorDeEje } from '../../assets/js/niveles/cruceta.js?v=1';
import { abrirSelectorPares, pintarLogoPar, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=2';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=27';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import * as D from '../sweep/datos.js?v=4';
import { streamVelas } from '../trading-demo/datos.js?v=3';
import { montarCapaInd } from '../indicadores/capa.js?v=11';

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
const S = {
  activo: Object.assign({}, DOGE), slotCri: Object.assign({}, DOGE),
  tf: '5m', velas: [], chart: null, serie: null, LC: null, barra: null,
  _cursor: null, _raf: null, _timer: null, _clk: null, _fetchAt: 0, _vistaSet: false,
  lang: 'en', _anData: null, _anTyp: null,
  alertOn: 0, _audioCtx: null,
  bot: { st: true, ema: [0, 0, 0, 0, 0, 0], panel: true },   // umbral ON, EMAs OFF, panel ON (como pidió el usuario)
  _ST: null, _stHit: [],
  _capa: null, _capaEst: null,
  _ws: null, _wsKey: '', _wsTickAt: 0
};
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;
function esBinance() { return true; }   // el bot es SOLO cripto (Binance REST + WebSocket)
function parLabel(a) { return a.id + '/USDT'; }
function simboloDato(a) { return a.s; }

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
  /* panel (dashboard) del bot: esquina INFERIOR IZQUIERDA, como la tabla del Pine */
  .stb-panel{position:absolute;left:12px;bottom:84px;z-index:4;min-width:188px;border:1px solid #75036c;border-radius:9px;background:rgba(19,23,34,.86);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px);box-shadow:0 10px 26px rgba(0,0,0,.5);overflow:hidden;pointer-events:none;font-family:'IBM Plex Mono',monospace}
  .stb-panel[hidden]{display:none}
  .stb-panel table{border-collapse:collapse;width:100%}
  .stb-panel td{padding:5px 10px;font:600 11px 'Saira Condensed',sans-serif;color:#fff;border-top:1px solid rgba(117,3,108,.45);white-space:nowrap}
  .stb-panel tr:first-child td{border-top:0}
  .stb-panel td:last-child{text-align:right;font:700 11.5px 'IBM Plex Mono',monospace;color:#fbff00}
  .stb-panel tr.tp td:first-child{color:#11ff00}.stb-panel tr.tp td:last-child{color:#11ff00}
  .stb-panel tr.tr td:first-child{color:#00ccff}
  .stb-panel tr.tr td:last-child.bull{color:#01fc09}.stb-panel tr.tr td:last-child.bear{color:#ff0202}
  .stb-panel tr.none td{color:#8b95a1}
  /* barra de ajustes del bot (misma píldora que la de niveles de Sweep) */
  .stb-botbar{position:absolute;z-index:60;display:flex;align-items:center;gap:3px;padding:4px;border-radius:10px;background:#0d1117;border:1px solid #2b3139;box-shadow:0 12px 30px rgba(0,0,0,.6)}
  .stb-bb{height:26px;min-width:26px;padding:0 7px;border-radius:7px;border:1px solid #2b3139;background:#12161c;color:#cfd8e2;cursor:pointer;display:grid;place-items:center;font:800 11px 'Saira Condensed',sans-serif;letter-spacing:.02em;white-space:nowrap}
  .stb-bb:hover{border-color:#C9A84B;color:#fff}
  .stb-bb.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .stb-bb.st.on{color:#fbff00;border-color:#b9bb00;background:#1c1d06}
  .stb-bb.ema.on{color:#d49bf0;border-color:#9b4dcc;background:#1a0f22}
  .stb-bb-sep{width:1px;height:18px;background:#232c38;margin:0 1px}
  .stb-bb-t{padding:0 6px 0 4px;font:800 10px 'Saira Condensed',sans-serif;letter-spacing:.08em;color:#7d8794}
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
  .stb-an-text{padding:8px 14px 14px;font:500 13px 'Saira Condensed',sans-serif;line-height:1.5;color:#c4ccd4;overflow:auto;flex:1 1 auto}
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
  .stb-modal{position:fixed;inset:0;z-index:4300;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .stb-modal-box{width:min(560px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #2b3139;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6)}
  .stb-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #1b222c;position:sticky;top:0;background:#0b0f15}
  .stb-modal-h b{font:800 17px 'Saira Condensed',sans-serif;color:#E8B84B;letter-spacing:.02em;flex:1}
  .stb-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;cursor:pointer;font-size:16px}
  .stb-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Saira Condensed',sans-serif;line-height:1.55}
  .stb-modal-b p{margin:0 0 10px}
  .stb-modal-b h4{margin:14px 0 7px;font:800 12px 'Saira Condensed',sans-serif;color:#eef4fb;letter-spacing:.06em;text-transform:uppercase}
  .stb-modal-b ol{margin:0;padding:0;list-style:none;counter-reset:sm}
  .stb-modal-b ol li{counter-increment:sm;position:relative;padding:0 0 9px 30px;line-height:1.5}
  .stb-modal-b ol li::before{content:counter(sm);position:absolute;left:0;top:0;width:20px;height:20px;border-radius:6px;background:#12161c;border:1px solid #2b3139;color:#E8B84B;font:800 11px 'IBM Plex Mono',monospace;display:grid;place-items:center}
  .stb-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Saira Condensed',sans-serif;line-height:1.5}
  @media(max-width:820px){.stb-side{display:none}}
  `;
  document.head.appendChild(s);
}

const CHEV = '<svg class="stb-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
const IC_EXP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>';
const IC_HELP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>';
const IC_BELL = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>';

/* ═══════════════ apertura ═══════════════ */
export async function abrirSTrendBot() {
  if ($('stb-overlay')) return;
  estilos();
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
      <button class="stb-ico" id="stb-bell" title="Signal alerts (LONG / SHORT)">${IC_BELL}</button>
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
        <div class="stb-panel" id="stb-panel"></div>
        <div class="stb-spin" id="stb-spin">Loading market data…</div>
      </div>
      <aside class="stb-side" id="stb-side">
        <div class="stb-an-top"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"><div class="stb-an-id"><b>Jesús</b><span id="stb-an-sub">Support only · not financial advice</span></div><button class="stb-lang" id="stb-an-lang" title="Idioma / Language">ES</button></div>
        <div class="stb-an-verdict" id="stb-an-verdict">Analyzing</div>
        <div class="stb-an-text" id="stb-an-text">Open the chart and the analyst follows the system with you in real time.</div>
        <div class="stb-an-dis" id="stb-an-dis">This is not financial advice. The analyst only helps you follow the system correctly and guarantees no result.</div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('stb-back').onclick = cerrar;
  // Selector de CRIPTOS: el MISMO desplegable compartido (solo cripto). Re-tocar lo cierra.
  $('stb-cripto').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('stb-cripto'), { actual: (S.slotCri && S.slotCri.id) || null, soloCripto: true, alSeleccionar: (id, par) => elegir(par) }); };
  $('stb-tfsel').onclick = (e) => { e.stopPropagation(); menuTfs($('stb-tfsel')); };
  $('stb-an').onclick = () => { renderAnalista({ typ: true }); };   // vuelve a "redactar" la lectura
  { const bl = $('stb-bell'); if (bl) { bl.classList.toggle('on', !!S.alertOn); bl.onclick = (e) => { e.stopPropagation(); toggleAlerta(bl); }; } }
  { const lb = $('stb-an-lang'); if (lb) lb.onclick = (e) => { e.stopPropagation(); S.lang = (S.lang === 'en') ? 'es' : 'en'; renderAnalista({ typ: true }); renderPanel(true); }; }
  { const hb = $('stb-help'); if (hb) hb.onclick = (e) => { e.stopPropagation(); abrirComoFunciona(); }; }
  $('stb-exp').onclick = exportar;
  window.addEventListener('resize', onResize);
  pintarCoin(); pintarTfs();
  tick1s();
  if (!S._clk) S._clk = setInterval(tick1s, 1000);
  await montarChart();
  NIV.seccion = 'strendbot';
  try { S.barra = montarBarra($('stb-cvwrap')); } catch (_) { S.barra = null; }   // barra de dibujo compartida (con su papelera)
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S._capa = montarCapaInd({ chart: S.chart, serie: S.serie, body: $('stb-cvwrap'), el: $('stb-ind'), lang: () => S.lang, maxOsc: 2, hoverClic: true, getVelas: () => (S.velas || []).map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, volume: c.volume || 0 })), estado: S._capaEst }); } catch (_) { S._capa = null; }
  try { const est = await import('./estrategia.js?v=1'); S._est = est; est.iniciar({ S, registrar: registrarEstrategia, analista, senal: onSenal, lineaST }); } catch (_) {}
  S._raf = requestAnimationFrame(rafLoop);
  cargar();
  if (!discOK()) mostrarDisc();
}

/* ── Disclaimer del bot: MISMA dinámica de la plataforma (sello flotado + texto, casilla y Aceptar). Exonera a
   DecFreedom: el analista es solo apoyo, no hay garantía de beneficio, cada decisión es del usuario. ── */
function discOK() { try { return localStorage.getItem('strendbot_disc_ok') === '1'; } catch (_) { return false; } }
function mostrarDisc() {
  const host = $('stb-overlay') || document.body;
  if (host.querySelector('#stb-disc')) return;
  const es = S.lang === 'es';
  const T = es ? {
    p1: 'S Trend Bot es una herramienta de análisis y señales con fines exclusivamente informativos y educativos. Sus señales LONG y SHORT, niveles, órdenes límite y objetivos son cálculos automáticos sobre el precio: no son recomendaciones ni asesoría financiera, de inversión, legal ni fiscal. DecFreedom no garantiza ningún resultado, beneficio ni rendimiento.',
    p2: 'El analista solo es apoyo para seguir el sistema; no garantiza beneficios de ningún tipo ni te dice qué comprar o vender. Operar con apalancamiento conlleva un riesgo muy alto y puedes perder la totalidad de tu capital. Cada análisis, interpretación y decisión es TUYA y solo tú respondes por ella.',
    p3: 'En la máxima medida que permita la ley, DecFreedom, sus dueños, colaboradores y afiliados quedan exonerados de toda responsabilidad por cualquier pérdida, daño, reclamación o demanda derivada del uso de esta herramienta. Al continuar aceptas este aviso y los Términos y Condiciones.',
    chk: 'He leído y acepto este aviso y los Términos y Condiciones. Entiendo que las señales no garantizan ningún resultado y que uso la herramienta bajo mi entera responsabilidad.',
    ok: 'Aceptar'
  } : {
    p1: 'S Trend Bot is an analysis and signal tool for informational and educational purposes only. Its LONG and SHORT signals, levels, limit orders and targets are automatic calculations on price: they are not recommendations nor financial, investment, legal or tax advice. DecFreedom does not guarantee any result, profit or performance.',
    p2: 'The analyst is support only to help you follow the system; it guarantees no profit of any kind and never tells you what to buy or sell. Trading with leverage carries a very high risk and you may lose all of your capital. Every analysis, interpretation and decision is YOURS and you alone are responsible for it.',
    p3: 'To the maximum extent permitted by law, DecFreedom, its owners, contributors and affiliates are released from any liability for any loss, damage, claim or lawsuit arising from the use of this tool. By continuing you accept this notice and the Terms and Conditions.',
    chk: 'I have read and I accept this notice and the Terms and Conditions. I understand the signals do not guarantee any result and that I use the tool entirely at my own risk.',
    ok: 'Accept'
  };
  const m = document.createElement('div'); m.className = 'stb-discov'; m.id = 'stb-disc';
  m.innerHTML = `
    <div class="stb-disc-card">
      <img class="stb-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'">
      <div class="stb-disc-h">${es ? 'Aviso importante' : 'Important notice'}</div>
      <p>${T.p1}</p><p>${T.p2}</p><p>${T.p3}</p>
      <label class="stb-disc-chk"><input type="checkbox" id="stb-disc-agree"><span>${T.chk}</span></label>
      <button class="stb-disc-ok" id="stb-disc-ok" disabled>${T.ok}</button>
    </div>`;
  host.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  m.onclick = (e) => { if (e.target === m) { e.preventDefault(); e.stopPropagation(); } };
  const chk = m.querySelector('#stb-disc-agree'), ok = m.querySelector('#stb-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) { ok.removeAttribute('disabled'); ok.style.opacity = ''; ok.style.cursor = ''; } else { ok.setAttribute('disabled', ''); ok.style.opacity = '.45'; ok.style.cursor = 'not-allowed'; } });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('strendbot_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}

function cerrar() {
  cerrarStream();
  try { cerrarBarraBot(); } catch (_) {} try { cerrarComoFunciona(); } catch (_) {}
  try { clearInterval(S._timer); } catch (_) {} S._timer = null;
  try { clearInterval(S._clk); } catch (_) {} S._clk = null;
  try { clearInterval(S._anTyp); } catch (_) {} S._anTyp = null;
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { if (S._capa) { try { S._capaEst = S._capa.estado && S._capa.estado(); } catch (_) {} S._capa.destruir && S._capa.destruir(); } } catch (_) {} S._capa = null;
  try { NIV.herr = 'cursor'; NIV.sel = -1; } catch (_) {}
  try { S.barra && S.barra.desmontar && S.barra.desmontar(); } catch (_) {} S.barra = null;
  try { S.chart && S.chart.remove(); } catch (_) {} S.chart = null;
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
  // Umbral de la tendencia (SuperTrend) como DOS series nativas AMARILLAS (alcista / bajista), igual que los dos
  // plot del Pine: participan en el autoescalado, así el gráfico se abre para mostrar la línea como en TradingView.
  const stOpts = { color: '#fbff00', lineWidth: 2, lastValueVisible: false, priceLineVisible: false, crosshairMarkerVisible: false };
  try { S._stUp = chart.addSeries(LC.LineSeries, stOpts); S._stDn = chart.addSeries(LC.LineSeries, stOpts); } catch (_) { S._stUp = S._stDn = null; }
  const wrap = $('stb-cvwrap'), cvEl = $('stb-cv');
  wrap.addEventListener('mousemove', (e) => {
    try {   // reveal de la barra de herramientas al acercarse al borde izquierdo (misma dinámica que Sweep)
      const tl = S.barra && S.barra._tools;
      if (tl) {
        const rr0 = wrap.getBoundingClientRect(), lx0 = e.clientX - rr0.left;
        if (lx0 < 26) { clearTimeout(S._barHide); S._barHide = null; tl.classList.add('abierta'); }
        else if (lx0 > 112 && !S._barHide) { S._barHide = setTimeout(() => { S._barHide = null; if (NIV.herr === 'cursor' && !(tl.dataset && tl.dataset.pop)) tl.classList.remove('abierta'); }, 450); }
      }
    } catch (_) {}
    if ((NIV.herr && NIV.herr !== 'cursor') || (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-pop,.nv-topbar,.nv-tools-tab,.stb-botbar'))) { S._cursor = null; dibujarCruz(); return; }
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (lineaBotEn(x, y)) { cvEl.style.cursor = 'pointer'; S._cursor = { x, y }; dibujarCruz(); return; }                        // sobre el umbral/EMA del bot: manita (clic abre sus ajustes)
    if (S._capa && S._capa.lineaEn && S._capa.lineaEn(x, y)) { cvEl.style.cursor = 'pointer'; S._cursor = { x, y }; dibujarCruz(); return; }   // sobre la línea de un indicador: manita
    S._cursor = { x, y };
    let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
    let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
    const cur = cursorDeEje(x, y, { x1, y1: wrap.clientHeight - tsH, yTime: wrap.clientHeight - tsH });
    cvEl.style.cursor = (cur === 'crosshair') ? '' : cur;
    dibujarCruz();
  });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; dibujarCruz(); });
  // clic sobre el umbral/EMA del bot -> barra de ajustes del bot; sobre una línea de indicador -> su barra.
  wrap.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('.nv-tools,.nv-pop,.nv-topbar,.nv-tools-tab,.mc-modal,.mc-leg,.indtb,.indtb-pop,.stb-botbar')) return;
    if (NIV.herr && NIV.herr !== 'cursor') return;
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (lineaBotEn(x, y)) { e.preventDefault(); e.stopPropagation(); abrirBarraBot(x, y); return; }
    if (S._capa && S._capa.lineaEn) { const lid = S._capa.lineaEn(x, y); if (lid) { e.preventDefault(); e.stopPropagation(); try { S._capa.abrirLinea(lid); } catch (_) {} return; } }
    cerrarBarraBot();
  }, true);
}

/* ═══════════════ umbral (series LC): datos desde la estrategia + visibilidad ═══════════════ */
function lineaST(upD, dnD) { try { if (S._stUp) S._stUp.setData(upD || []); if (S._stDn) S._stDn.setData(dnD || []); } catch (_) {} aplicarVisST(); }
function aplicarVisST() { const on = S.bot.st !== false; try { if (S._stUp) S._stUp.applyOptions({ visible: on }); if (S._stDn) S._stDn.applyOptions({ visible: on }); } catch (_) {} }
function limpiarST() { try { if (S._stUp) S._stUp.setData([]); if (S._stDn) S._stDn.setData([]); } catch (_) {} }

/* ═══════════════ barra de ajustes del bot: umbral, EMAs 1-6 y panel ═══════════════ */
function distSeg(px, py, x1, y1, x2, y2) { const dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy; if (!l2) return Math.hypot(px - x1, py - y1); let t = ((px - x1) * dx + (py - y1) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy)); }
function lineaBotEn(x, y) { const arr = S._stHit || []; for (let a = arr.length - 1; a >= 0; a--) { const pts = arr[a].pts; for (let k = 1; k < pts.length; k++) if (distSeg(x, y, pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]) <= 6) return arr[a].id; } return null; }
function cerrarBarraBot() { const b = $('stb-botbar'); if (b) b.remove(); document.removeEventListener('mousedown', _fueraBarraBot, true); }
function _fueraBarraBot(e) { const b = $('stb-botbar'); if (b && !b.contains(e.target)) cerrarBarraBot(); }
function abrirBarraBot(x, y) {
  cerrarBarraBot();
  const wrap = $('stb-cvwrap'); if (!wrap) return;
  const es = S.lang === 'es', b = document.createElement('div'); b.className = 'stb-botbar'; b.id = 'stb-botbar';
  const bot = S.bot;
  b.innerHTML = `<span class="stb-bb-t">S TREND BOT</span>` +
    `<button class="stb-bb st ${bot.st !== false ? 'on' : ''}" data-k="st" title="${es ? 'Umbral de la tendencia' : 'Trend threshold'}">${es ? 'Umbral' : 'Threshold'}</button>` +
    `<span class="stb-bb-sep"></span>` +
    [50, 80, 110, 160, 320, 700].map((L, k) => `<button class="stb-bb ema ${bot.ema[k] ? 'on' : ''}" data-k="ema${k}" title="EMA ${L}">E${k + 1}</button>`).join('') +
    `<span class="stb-bb-sep"></span>` +
    `<button class="stb-bb ${bot.panel ? 'on' : ''}" data-k="panel" title="${es ? 'Panel' : 'Dashboard'}">${es ? 'Panel' : 'Dashboard'}</button>`;
  wrap.appendChild(b);
  const bw = b.offsetWidth || 420, bh = b.offsetHeight || 34;
  b.style.left = Math.max(8, Math.min(wrap.clientWidth - bw - 8, x - bw / 2)) + 'px';
  b.style.top = Math.max(8, Math.min(wrap.clientHeight - bh - 8, y - bh - 14)) + 'px';
  b.querySelectorAll('[data-k]').forEach((bt) => bt.onclick = (e) => {
    e.stopPropagation(); const k = bt.dataset.k;
    if (k === 'st') { bot.st = !(bot.st !== false); aplicarVisST(); }
    else if (k === 'panel') bot.panel = !bot.panel;
    else if (k.startsWith('ema')) { const i = +k.slice(3); bot.ema[i] = bot.ema[i] ? 0 : 1; }
    bt.classList.toggle('on', k === 'st' ? bot.st !== false : k === 'panel' ? !!bot.panel : !!bot.ema[+k.slice(3)]);
    renderPanel(true);
  });
  setTimeout(() => document.addEventListener('mousedown', _fueraBarraBot, true), 10);
}

/* ═══════════════ panel (dashboard) inferior izquierdo ═══════════════ */
let _panelKey = '';
function renderPanel(force) {
  const el = $('stb-panel'); if (!el) return;
  const st = S._ST, es = S.lang === 'es', fmt = (S._est && S._est.fmt) || ((p) => String(p));
  if (!S.bot.panel) { el.hidden = true; _panelKey = ''; return; } el.hidden = false;
  const tfTxt = (TFS.find((t) => t.id === S.tf) || {}).n || S.tf;
  let rows;
  if (st && st.pos) {
    const p = st.pos;
    rows = [['1️⃣ Limit Order 1', fmt(p.entry), ''], ['2️⃣ Limit Order 2', fmt(p.lo2), ''], ['3️⃣ Limit Order 3', fmt(p.lo3), ''], ['🎯 TP1 (25%)', fmt(p.tp1), 'tp'], ['🎯 TP2 (50%)', fmt(p.tp2), 'tp'], ['⚜️ ' + (es ? 'Tendencia' : 'Trend'), (st.trend === 1 ? (es ? 'ALCISTA' : 'BULLISH') : (es ? 'BAJISTA' : 'BEARISH')) + ' | ' + tfTxt, 'tr ' + (st.trend === 1 ? 'bull' : 'bear')]];
  } else {
    rows = [['⚠️ ' + (es ? 'SIN' : 'NO'), es ? 'POSICIÓN' : 'POSITION', 'none'], ['⚜️ ' + (es ? 'Tendencia' : 'Trend'), st ? ((st.trend === 1 ? (es ? 'ALCISTA' : 'BULLISH') : (es ? 'BAJISTA' : 'BEARISH')) + ' | ' + tfTxt) : '--', 'tr ' + (st && st.trend === 1 ? 'bull' : 'bear')]];
  }
  const key = JSON.stringify(rows); if (!force && key === _panelKey) return; _panelKey = key;
  el.innerHTML = '<table>' + rows.map((r) => `<tr class="${r[2]}"><td>${r[0]}</td><td class="${r[2].indexOf('tr') === 0 ? (r[2].indexOf('bull') >= 0 ? 'bull' : 'bear') : ''}">${r[1]}</td></tr>`).join('') + '</table>';
}

/* ═══════════════ Cómo funciona ═══════════════ */
function cerrarComoFunciona() { const m = $('stb-modal'); if (m) m.remove(); }
function abrirComoFunciona() {
  cerrarComoFunciona();
  const es = S.lang !== 'en';
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">S Trend Bot</b> es un sistema de seguimiento de tendencia: una línea amarilla, el <b>umbral de la tendencia</b> (SuperTrend con ATR 2 y multiplicador 19), acompaña al precio. Cuando una vela <b>cierra al otro lado</b> del umbral, el ciclo cambia y salta la señal <b>BUY (LONG)</b> o <b>SELL (SHORT)</b>.</p>
    <h4>Cuándo usarlo</h4>
    <p>Está calibrado para operar en <b>5m a 15m</b>. En otras temporalidades las señales pierden fiabilidad; el analista te lo recuerda.</p>
    <h4>Gestión (10x aislado)</h4>
    <ol>
      <li><b>Entrada 1</b> a mercado en la señal. <b>Límite 2</b> a 2.5% y <b>Límite 3</b> a 5% en contra, para escalar.</li>
      <li><b>TP1</b> a +2.5% (+25% a 10x): toma parcial y mueve el stop a la entrada.</li>
      <li><b>TP2</b> a +5% (+50% a 10x): cierra. El Límite 3 hace de nivel de protección una vez llenado el Límite 2.</li>
      <li>Una señal contraria cancela la posición y abre el otro lado.</li>
    </ol>
    <h4>Ajustes</h4>
    <p>Pasa el cursor por la línea amarilla y haz clic: ahí activas o desactivas el umbral, las <b>6 EMAs</b> (50, 80, 110, 160, 320, 700) y el <b>panel</b>. La <b>campana</b> te avisa con sonido y notificación del navegador en cada señal.</p>
    <div class="stb-modal-dis">Esto no es asesoría financiera y no garantiza ningún beneficio. Operar con apalancamiento puede hacerte perder todo tu capital. Cada decisión es tuya.</div>`
  : `
    <p><b style="color:#eef4fb">S Trend Bot</b> is a trend-following system: a yellow line, the <b>trend threshold</b> (SuperTrend with ATR 2 and multiplier 19), tracks price. When a candle <b>closes on the other side</b> of the threshold, the cycle flips and a <b>BUY (LONG)</b> or <b>SELL (SHORT)</b> signal fires.</p>
    <h4>When to use it</h4>
    <p>It is tuned to trade on <b>5m to 15m</b>. On other timeframes the signals lose reliability; the analyst reminds you.</p>
    <h4>Management (10x isolated)</h4>
    <ol>
      <li><b>Entry 1</b> at market on the signal. <b>Limit 2</b> 2.5% away and <b>Limit 3</b> 5% away, to scale in.</li>
      <li><b>TP1</b> at +2.5% (+25% at 10x): take partial profit and move the stop to entry.</li>
      <li><b>TP2</b> at +5% (+50% at 10x): close. Limit 3 doubles as the protective level once Limit 2 is filled.</li>
      <li>An opposite signal cancels the position and opens the other side.</li>
    </ol>
    <h4>Settings</h4>
    <p>Hover the yellow line and click: there you toggle the threshold, the <b>6 EMAs</b> (50, 80, 110, 160, 320, 700) and the <b>dashboard</b>. The <b>bell</b> notifies you with sound and a browser notification on every signal.</p>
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
  pintarCruceta(cross, wrap, {
    x1, y1: H - tsH, mDer: Math.max(44, W - x1), yTime: H - tsH,
    priceAt: (cy) => { try { const p = S.serie.coordinateToPrice(cy); return p == null ? null : p; } catch (_) { return null; } },
    timeAt: (cx) => { try { const lg = ts.coordinateToLogical(cx); if (lg == null) return null; const v = S.velas || []; const i = Math.max(0, Math.min(v.length - 1, Math.round(lg))); return v[i] ? v[i].time : null; } catch (_) { return null; } },
    fmt: fmtPrecio,
    fmtFecha: (t) => { const dd = new Date(t * 1000); return dd.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  }, S._cursor);
}
function precisionDe(p) { const a = Math.abs(p); if (a >= 1000) return { p: 2, m: 0.01 }; if (a >= 100) return { p: 2, m: 0.01 }; if (a >= 10) return { p: 3, m: 0.001 }; if (a >= 1) return { p: 5, m: 0.00001 }; if (a >= 0.1) return { p: 5, m: 0.00001 }; if (a >= 0.01) return { p: 6, m: 0.000001 }; return { p: 8, m: 0.00000001 }; }
function fmtPrecio(p) { const d = precisionDe(p).p; return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; const d = precisionDe(v[v.length - 1].close); try { S.serie.applyOptions({ priceFormat: { type: 'price', precision: d.p, minMove: d.m } }); } catch (_) {} }

/* ═══════════════ hook de estrategia + analista ═══════════════ */
let _dibEstrategia = null;
function registrarEstrategia(fn) { _dibEstrategia = fn; }
function analista(data) { if (data && (data.es || data.en)) S._anData = data; renderAnalista(); }
function _esc(s) { return String(s == null ? '' : s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])); }
function _pasosHtml(r) { let h = ''; if (r.steps && r.steps.length) h += '<ol class="stb-an-steps">' + r.steps.map((s) => '<li>' + _esc(s) + '</li>').join('') + '</ol>'; if (r.risk) h += '<p class="stb-an-risk">' + _esc(r.risk) + '</p>'; return h; }
function _escribirAnalista(t, r) {
  try { clearInterval(S._anTyp); } catch (_) {}
  const lead = r.lead || ''; t.innerHTML = '<p class="stb-an-lead"></p>'; const p = t.querySelector('.stb-an-lead'); let i = 0;
  S._anTyp = setInterval(() => { i += 2; if (p) p.textContent = lead.slice(0, i); if (i >= lead.length) { try { clearInterval(S._anTyp); } catch (_) {} if (p) p.textContent = lead; t.insertAdjacentHTML('beforeend', _pasosHtml(r)); } }, 16);
}
function renderAnalista(opts) {
  const L = (S.lang === 'en') ? 'en' : 'es', d = S._anData;
  const v = $('stb-an-verdict'), t = $('stb-an-text');
  if (d && d[L]) {
    const r = d[L];
    const cambio = S._anV !== (L + '|' + (r.v || '')); S._anV = L + '|' + (r.v || '');
    if (v) { v.textContent = r.v || ''; v.style.color = /BULL|ALCISTA/.test(r.v || '') ? '#2ee86a' : /BEAR|BAJISTA/.test(r.v || '') ? '#ff5b6e' : ''; }
    if (t) { if ((opts && opts.typ) || cambio) _escribirAnalista(t, r); else t.innerHTML = (r.lead ? '<p class="stb-an-lead">' + _esc(r.lead) + '</p>' : '') + _pasosHtml(r); }
  }
  const sub = $('stb-an-sub'); if (sub) sub.textContent = (L === 'en') ? 'Support only · not financial advice' : 'Solo apoyo · no es asesoría financiera';
  const dis = $('stb-an-dis'); if (dis) dis.textContent = (L === 'en') ? 'This is not financial advice. The analyst only helps you follow the system correctly and guarantees no result.' : 'Esto no es asesoría financiera. El analista solo te acompaña para seguir bien el sistema; no garantiza ningún resultado.';
  const lb = $('stb-an-lang'); if (lb) lb.textContent = (L === 'en') ? 'ES' : 'EN';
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
  const fx = $('stb-fx'), wrap = $('stb-cvwrap'); if (!fx || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (_dibEstrategia) { try { _dibEstrategia(g, W, H, S); } catch (_) {} }
  renderPanel();
}

/* ═══════════════ datos (clon de Sweep: velas reales SIN HUECOS, stream en vivo) ═══════════════ */
function resetEase() { S._eTarget = null; }
function fijarVelaViva(c) {   // pinta la vela en formación con su OHLC real (apertura conectada)
  if (!(c && c.close > 0) || !S.serie) return;
  try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {}
  S._eTarget = c;
}
async function cargar(soft) {
  const gen = ++S._gen;
  try {
    const rv = await D.velas(simboloDato(S.activo), S.tf, 1000, true);   // 1000 velas: así la EMA 700 tiene datos
    if (gen !== S._gen || !S.serie) return;
    const velas = (rv && rv.velas) || [];
    if (!velas.length) {
      const sp = $('stb-spin'); if (sp) { sp.textContent = S.lang === 'es' ? 'Datos no disponibles ahora mismo. Reintentando…' : 'Market data unavailable right now. Retrying…'; sp.style.display = 'grid'; }
      if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
      return;
    }
    const limpias = conectarVelas(saneaVelas(velas));
    const wsVivo = !!S._ws && (Date.now() - (S._wsTickAt || 0)) < 60000;
    if (soft && S.velas.length && wsVivo) {   // el stream manda: solo recalcula indicadores, no repinta
      const prev = S.velas, restLastT = limpias[limpias.length - 1].time, wsLastT = prev[prev.length - 1].time;
      if (restLastT <= wsLastT) { S._fetchAt = Date.now(); try { S._capa && S._capa.recalc && S._capa.recalc(); } catch (_) {} pintarPrecio(); return; }
    }
    if (soft && S.velas.length) {   // refresco suave: solo las velas nuevas/última (sin setData), como Sweep
      const prev = S.velas, lastT = prev[prev.length - 1].time, finalT = limpias[limpias.length - 1].time;
      for (const c of limpias) { if (c.time < lastT) continue; if (!wsVivo && c.time === finalT) fijarVelaViva(c); else { try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {} } }
      S.velas = limpias;
    } else {
      S.velas = limpias; resetEase();
      aplicarPrecision(limpias);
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
S._gen = 0;
function vistaDefecto() { try { const n = S.velas.length; if (n > 3 && S.chart) S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 160), to: n + 3 }); } catch (_) {} }
function saneaVelas(v) {
  if (!Array.isArray(v) || !v.length) return v || [];
  const m = new Map();
  for (const c of v) { if (!c || c.time == null || !(c.close > 0)) continue; m.set(c.time, c); }
  return Array.from(m.values()).sort((a, b) => a.time - b.time);
}
/* GRÁFICA SIN HUECOS (igual que Sweep): la vela N abre EXACTAMENTE donde cerró la N-1. Solo se fija la apertura;
   high/low/close reales. No es Heikin Ashi. Crea objetos nuevos (no muta la caché). */
function conectarVelas(v) {
  if (!Array.isArray(v) || v.length < 2) return v || [];
  for (let i = 1; i < v.length; i++) { const o = v[i - 1].close, c = v[i]; if (!(o > 0) || !c) continue; v[i] = { ...c, open: o, high: Math.max(c.high, o), low: Math.min(c.low, o) }; }
  return v;
}
const BINANCE_IV = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h', '4h': '4h' };
function cerrarStream() { try { if (S._ws) S._ws.cerrar(); } catch (_) {} S._ws = null; S._wsKey = ''; S._wsTickAt = 0; resetEase(); }
function sincronizarStream() {
  const iv = BINANCE_IV[S.tf];
  const key = iv ? (S.activo.s + '|' + iv) : '';
  if (!key) { cerrarStream(); return; }   // TF agregada (2m/10m/45m/3h): sin stream, va por refresco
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
      else if (!last || c.time > last.time) { if (last) { c.open = last.close; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); } v.push(c); if (v.length > 1500) v.shift(); S._fetchAt = Date.now(); }   // vela nueva: la estrategia recalcula (señal al cierre)
      fijarVelaViva(c);
      pintarPrecio();
    });
  } catch (_) { S._ws = null; S._wsKey = ''; }
}
const HRS_TF = { '1m': 1 / 60, '2m': 1 / 30, '3m': 0.05, '5m': 1 / 12, '10m': 1 / 6, '15m': 0.25, '30m': 0.5, '45m': 0.75, '1h': 1, '2h': 2, '3h': 3, '4h': 4 };
function pintarPrecio() {
  const v = S.velas; if (!v || !v.length) return;
  const last = v[v.length - 1], px = $('stb-px'), chg = $('stb-chg');
  if (px) px.textContent = fmtPrecio(last.close);
  const back = Math.max(1, Math.round(24 / (HRS_TF[S.tf] || 1)));
  const ref = v[Math.max(0, v.length - 1 - back)];
  const d = (ref && ref.open) ? (last.close / ref.open - 1) * 100 : 0;
  if (chg) { chg.textContent = (d >= 0 ? '+' : '') + d.toFixed(2) + '%'; chg.style.color = d >= 0 ? '#2ee86a' : '#ff5b6e'; }
}

/* ═══════════════ selector (el compartido) + temporalidades ═══════════════ */
function pintarCoin() {
  const cr = S.activo, cic = $('stb-cripto-ic'), cn = $('stb-cripto-nm');
  if (cn) cn.textContent = parLabel(cr);
  if (cic) { cic.dataset.cg = cr.cg || ''; cic.dataset.ico = cr.ico || ''; try { pintarLogoPar(cic); } catch (_) {} }
}
function elegir(par) {
  if (!par) return;
  const obj = { id: par.id, s: par.s, n: par.n, grupo: 'cripto', ico: par.ico || '', cg: par.cg || '', logo: par.logo };
  S.slotCri = obj; S.activo = obj; S.velas = []; S._vistaSet = false; S._ST = null; cerrarBarraBot(); cerrarStream(); limpiarST();
  try { S._est && S._est.resetSenal && S._est.resetSenal(); } catch (_) {}
  pintarCoin(); pintarTfs(); renderPanel(true);
  const sp = $('stb-spin'); if (sp) sp.style.display = 'grid';
  cargar();
}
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
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { S.tf = b.dataset.tf; S._vistaSet = false; S._ST = null; cerrarBarraBot(); cerrarStream(); limpiarST(); try { S._est && S._est.resetSenal && S._est.resetSenal(); } catch (_) {} pintarTfs(); cerrarMenu(); renderPanel(true); const sp = $('stb-spin'); if (sp) sp.style.display = 'grid'; cargar(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}

/* ═══════════════ tic de 1 s: cuenta regresiva de la vela ═══════════════ */
function tick1s() { tickCountdown(); }
function tickCountdown() {
  const el = $('stb-cd-v'), ring = $('stb-cd-ring'), box = $('stb-cd'); if (!el) return;
  const secs = Math.round((HRS_TF[S.tf] || 1) * 3600), now = Date.now() / 1000;
  const rem = Math.max(0, Math.ceil(now / secs) * secs - now);
  const h = Math.floor(rem / 3600), m = Math.floor((rem % 3600) / 60), s = Math.floor(rem % 60), z = (x) => (x < 10 ? '0' + x : '' + x);
  el.textContent = h > 0 ? (h + ':' + z(m) + ':' + z(s)) : (z(m) + ':' + z(s));
  if (ring) ring.style.setProperty('--p', (1 - rem / secs).toFixed(3));
  if (box) box.classList.toggle('soon', rem <= Math.min(60, secs * 0.1));
}

/* ═══════════════ CAMPANA: alertas de señal LONG / SHORT (clon del sistema de Sweep) ═══════════════
   Apagada por default. Al activar pide el permiso del navegador DENTRO del clic y prepara el audio. Cada señal
   confirmada al cierre -> notificación del navegador + chime + toast bonito, en inglés (español si la sección
   está en ES). */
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
}
function avisoAlerta(estado, es) {
  const granted = estado === 'granted'; let body;
  if (granted) body = es ? 'Te avisaremos en cada señal LONG o SHORT confirmada al cierre de vela. Deja la sección abierta (la pestaña puede estar en segundo plano).' : 'We will ping you on every LONG or SHORT signal confirmed at candle close. Keep this section open (the tab can be in the background).';
  else if (estado === 'denied') body = es ? 'Las notificaciones del navegador están bloqueadas para este sitio. Actívalas en los ajustes del navegador (icono del candado junto a la dirección) para recibirlas con la pestaña en segundo plano. Mientras, el aviso saldrá aquí con sonido.' : 'Browser notifications are blocked for this site. Enable them in your browser settings (the lock icon next to the address bar) to get them with the tab in the background. Meanwhile the alert shows here with sound.';
  else if (estado === 'unsupported') body = es ? 'Este navegador no admite notificaciones; el aviso saldrá aquí con sonido mientras la sección esté abierta.' : "This browser doesn't support notifications; the alert shows here with sound while the section is open.";
  else body = es ? 'Para recibir avisos con la pestaña en segundo plano, acepta el permiso de notificaciones del navegador. Mientras, el aviso saldrá aquí con sonido.' : 'To get alerts with the tab in the background, allow browser notifications. Meanwhile the alert shows here with sound.';
  swToast({ accent: 'info', title: es ? 'Alertas activadas' : 'Alerts on', body, dur: 7000 });
}
function onSenal(sg) {   // la estrategia confirma una señal al cierre de vela
  if (!S.alertOn || !sg) return;
  const t = textoSenal(sg);
  try { sonarAlerta(); } catch (_) {}
  try { notifNavegador(t.title, t.plain); } catch (_) {}
  try { swToast({ accent: sg.side, title: t.title, lead: t.lead, body: t.body, sess: t.sess, dur: 14000 }); } catch (_) {}
}
function textoSenal(sg) {
  const es = (S.lang === 'es'), par = parLabel(S.activo), tf = (TFS.find((t) => t.id === S.tf) || {}).n || S.tf, L = sg.side === 'long';
  const fmt = (S._est && S._est.fmt) || ((p) => String(p));
  const title = es ? (par + ' · señal ' + (L ? 'LONG' : 'SHORT') + ' (' + tf + ')') : (par + ' · ' + (L ? 'LONG' : 'SHORT') + ' signal (' + tf + ')');
  const lead = es ? ('La tendencia pasó a ' + (L ? 'alcista' : 'bajista')) : ('Trend flipped ' + (L ? 'bullish' : 'bearish'));
  const body = es
    ? ('El precio cerró ' + (L ? 'por encima' : 'por debajo') + ' del umbral de tendencia. Entrada 1 a mercado en ' + fmt(sg.entry) + '. Coloca la orden límite 2 en ' + fmt(sg.lo2) + ' (2.5%) y la 3 en ' + fmt(sg.lo3) + ' (5%). TP1 en ' + fmt(sg.tp1) + ' (+25% a 10x): toma parcial y mueve el stop a la entrada. TP2 en ' + fmt(sg.tp2) + ' (+50%). 10x aislado.')
    : ('Price closed ' + (L ? 'above' : 'below') + ' the trend threshold. Entry 1 at market at ' + fmt(sg.entry) + '. Place limit order 2 at ' + fmt(sg.lo2) + ' (2.5%) and 3 at ' + fmt(sg.lo3) + ' (5%). TP1 at ' + fmt(sg.tp1) + ' (+25% at 10x): take partial and move the stop to entry. TP2 at ' + fmt(sg.tp2) + ' (+50%). 10x isolated.');
  const ok = (S.tf === '5m' || S.tf === '10m' || S.tf === '15m');
  const sess = ok ? (es ? 'Estás en la temporalidad ideal del sistema (5m a 15m).' : 'You are on the system\'s ideal timeframe (5m to 15m).')
                  : (es ? 'Ojo: estás fuera de 5m a 15m; fuera de ese rango la señal pierde fiabilidad.' : 'Heads up: you are outside 5m to 15m; beyond that range the signal loses reliability.');
  return { title, lead, body, sess, plain: lead + '. ' + body + ' ' + sess };
}
function sonarAlerta() {   // chime agradable (triada mayor ascendente) con buen volumen; no estridente
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  let ctx = S._audioCtx; if (!ctx) ctx = S._audioCtx = new AC();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  const now = ctx.currentTime, master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now); master.gain.exponentialRampToValueAtTime(0.6, now + 0.02); master.gain.exponentialRampToValueAtTime(0.0001, now + 1.25);
  master.connect(ctx.destination);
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
  const card = document.createElement('div');
  const acc = o.accent === 'long' ? 'long' : o.accent === 'short' ? 'short' : 'info';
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

/* ═══════════════ export (COMPUESTO: gráfica + estrategia + dibujos + panel + logo + marca) ═══════════════
   takeScreenshot() solo devuelve la lona de lightweight-charts: por eso en Sweep faltaban la capa de estrategia,
   los dibujos y los logos. Aquí se compone todo en el mismo orden que en vivo. */
function cargarImgCORS(url) { return new Promise((res) => { if (!url) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }); }
function imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
function _logosActivoURLs() {
  const a = S.activo, out = [];
  try { const g = JSON.parse(localStorage.getItem('aurex-logos') || 'null'); if (g && g.datos && a.cg && g.datos[a.cg]) out.push(g.datos[a.cg]); } catch (_) {}
  if (a.id) out.push('https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/' + String(a.id).toLowerCase() + '.png');
  return out;
}
async function _cargarLogoActivo() { for (const u of _logosActivoURLs()) { const im = await cargarImgCORS(u); if (im && im.width) return im; } return null; }
function _lienzoCompleto() {
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { return null; }
  if (!shot || !shot.width) return null;
  const cw = shot.width, ch = shot.height, base = document.createElement('canvas'); base.width = cw; base.height = ch;
  const bg = base.getContext('2d'); try { bg.drawImage(shot, 0, 0); } catch (_) {}
  try { const fx = $('stb-fx'); if (fx && fx.width) bg.drawImage(fx, 0, 0, cw, ch); } catch (_) {}                                  // estrategia: umbral, EMAs, señales, gestión
  try { const nv = $('stb-cvwrap').querySelector('.nv-cvh'); if (nv && nv.width) bg.drawImage(nv, 0, 0, cw, ch); } catch (_) {}   // dibujos del usuario
  return base;
}
function _pintarPanelEn(g, W, H, esc) {   // el panel inferior izquierdo, dibujado en la imagen
  const el = $('stb-panel'); if (!el || el.hidden) return;
  const rows = Array.from(el.querySelectorAll('tr')).map((tr) => ({ a: tr.children[0].textContent, b: tr.children[1].textContent, cls: tr.className, cb: tr.children[1].className }));
  if (!rows.length) return;
  g.save(); g.font = '600 ' + Math.round(11 * esc) + 'px "Saira Condensed",sans-serif';
  const pad = 10 * esc, lh = 22 * esc, w = Math.max(188 * esc, Math.max(...rows.map((r) => g.measureText(r.a).width + g.measureText(r.b).width)) + pad * 3), h = rows.length * lh + 2;
  const x = 12 * esc, y = H - 84 * esc - h;
  g.fillStyle = 'rgba(19,23,34,.9)'; g.strokeStyle = '#75036c'; g.lineWidth = 1; g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, 9 * esc) : g.rect(x, y, w, h); g.fill(); g.stroke();
  rows.forEach((r, i) => {
    const yy = y + i * lh + lh / 2 + 1; if (i) { g.strokeStyle = 'rgba(117,3,108,.45)'; g.beginPath(); g.moveTo(x, y + i * lh); g.lineTo(x + w, y + i * lh); g.stroke(); }
    g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = r.cls.indexOf('tp') === 0 ? '#11ff00' : r.cls.indexOf('tr') === 0 ? '#00ccff' : r.cls.indexOf('none') === 0 ? '#8b95a1' : '#fff'; g.fillText(r.a, x + pad, yy);
    g.textAlign = 'right'; g.font = '700 ' + Math.round(11.5 * esc) + 'px "IBM Plex Mono",monospace'; g.fillStyle = r.cls.indexOf('tp') === 0 ? '#11ff00' : r.cb === 'bull' ? '#01fc09' : r.cb === 'bear' ? '#ff0202' : r.cls.indexOf('none') === 0 ? '#8b95a1' : '#fbff00'; g.fillText(r.b, x + w - pad, yy);
    g.font = '600 ' + Math.round(11 * esc) + 'px "Saira Condensed",sans-serif';
  });
  g.restore();
}
async function exportar() {
  if (!S.chart || !S.serie) return;
  const base = _lienzoCompleto(); if (!base) return;
  const W = base.width, H = base.height, esc = Math.max(1, W / (($('stb-cvwrap') || {}).clientWidth || W)), top = Math.max(56, Math.round(H * 0.085)), sym = S.activo.id || '';
  const imgCoin = await _cargarLogoActivo();
  const imgWm = await imgLista(BRAND_IMG);
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top);
  g.fillStyle = '#0b1118'; g.fillRect(0, 0, W, top);
  g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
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
