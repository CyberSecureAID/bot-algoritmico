/* sweep.js · Sweep Reversal — sección de Análisis.
 *
 * Estrategia de barrido de liquidez + FVG para EUR/USD (y cualquier cripto).
 * REUTILIZA lo ya aprobado de la plataforma, sin inventar:
 *   - lightweight-charts con la MISMA config que Catalyst (colores, ejes, cruceta nativa apagada).
 *   - cruceta UNIFORME (assets/js/niveles/cruceta.js).
 *   - lista de pares compartida (assets/js/niveles/config.js → PARES) con el grupo Forex (EUR/USD) y Crypto.
 *   - capa de datos propia FINA sobre la de Catalyst (modules/sweep/datos.js), con las 12 temporalidades.
 *
 * Este archivo trae el SHELL (gráfica, cruceta, selectores EUR/USD↔cripto con atenuado, temporalidades,
 * relojes de sesión, panel Confirmaciones, export). La lógica de las 3 fases se dibuja desde estrategia.js
 * en el rafLoop (hook dibujarEstrategia), para no mezclar shell y estrategia.
 */
import { pintarCruceta, cursorDeEje } from '../../assets/js/niveles/cruceta.js?v=1';
import { PARES, pintarIcono } from '../../assets/js/niveles/config.js?v=2';
import * as D from './datos.js?v=2';

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;   // MISMO archivo local que Catalyst/OrderBlock (el CDN está bloqueado en el sitio)
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;      // marca de agua del chart
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;     // marca del export

/* Las 12 temporalidades EXACTAS de esta sección (default 1h). Mismo chip/menú que el resto. */
const TFS = [
  { id: '4h', n: '4H' }, { id: '3h', n: '3H' }, { id: '2h', n: '2H' }, { id: '1h', n: '1H' },
  { id: '45m', n: '45m' }, { id: '30m', n: '30m' }, { id: '15m', n: '15m' }, { id: '10m', n: '10m' },
  { id: '5m', n: '5m' }, { id: '3m', n: '3m' }, { id: '2m', n: '2m' }, { id: '1m', n: '1m' }
];
const FASE1_TFS = ['4h', '3h', '2h', '1h'];        // fase 1 válida de 1h a 4h
const ENTRY_TFS = ['15m', '10m', '5m', '3m'];      // fase 3: buscar FVG (preferente 15m/5m)

const S = {
  // dos slots con atenuado, como Catalyst: izquierda el forex (EUR por defecto), derecha la cripto.
  slotDiv: { id: 'EUR', s: 'EURUSDT', n: 'Euro', grupo: 'divisa', ico: '€' },
  slotCri: null,
  activo: { id: 'EUR', s: 'EURUSDT', n: 'Euro', grupo: 'divisa', ico: '€' },
  tf: '1h', velas: [], chart: null, serie: null, LC: null,
  _cursor: null, _raf: null, _timer: null, gen: 0, _fetchAt: 0
};

const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;

/* ═══════════════ CSS ═══════════════ */
function estilos() {
  if ($('sw-css')) return;
  const s = document.createElement('style'); s.id = 'sw-css';
  s.textContent = `
  #sw-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Saira Condensed','IBM Plex Mono',system-ui,sans-serif}
  .sw-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #1b222c;flex:0 0 auto;flex-wrap:nowrap}
  .sw-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;font:700 13px 'Saira Condensed',sans-serif;cursor:pointer}
  .sw-back:hover{color:#E8B84B;border-color:#C9A84B}
  .sw-sep{width:1px;height:22px;background:#232c38}
  .sw-coin,.sw-cripto,.sw-tfsel{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#eaf0f6;font:700 13px 'Saira Condensed',sans-serif;cursor:pointer;white-space:nowrap}
  .sw-coin:hover,.sw-cripto:hover,.sw-tfsel:hover{border-color:#C9A84B}
  .sw-coin i,.sw-cripto i{width:19px;height:19px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;font-size:12px;line-height:19px;text-align:center;flex:0 0 auto}
  .sw-coin b,.sw-cripto b{font-weight:800}
  .sw-coin span,.sw-cripto span{color:#8b95a1;font-weight:600;font-size:12px}
  .sw-chev{opacity:.7;display:inline-flex}
  .sw-sel-off{opacity:.4;filter:saturate(.3)}
  .sw-pxbox{display:inline-flex;align-items:baseline;gap:7px;margin-left:2px}
  .sw-px{font:700 15px 'IBM Plex Mono',monospace;color:#eef4fb}
  .sw-chg{font:600 12px 'IBM Plex Mono',monospace}
  .sw-spacer{flex:1 1 auto}
  .sw-ico{width:34px;height:34px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;cursor:pointer;display:grid;place-items:center}
  .sw-ico:hover{color:#fff;border-color:#C9A84B}
  .sw-stage{flex:1 1 auto;display:flex;min-height:0}
  .sw-cvwrap{position:relative;flex:1 1 auto;min-width:0;cursor:crosshair}
  .sw-cv{position:absolute;inset:0}
  .sw-fx,.sw-cross{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
  .sw-fx{z-index:2}.sw-cross{z-index:3}
  .sw-wm{position:absolute;left:16px;bottom:34px;z-index:1;opacity:.5;pointer-events:none}
  .sw-wm img{height:30px;width:auto;display:block}
  .sw-spin{position:absolute;inset:0;display:grid;place-items:center;z-index:5;color:#8b95a1;font:600 14px 'Saira Condensed',sans-serif;background:#05070a}
  .sw-side{flex:0 0 auto;width:250px;border-left:1px solid #1b222c;display:flex;flex-direction:column;min-height:0}
  /* relojes de sesión */
  .sw-clocks{display:flex;gap:10px;padding:12px 12px 6px}
  .sw-clock{flex:1 1 0;border:1px solid #232c38;border-radius:12px;padding:9px 8px;text-align:center;background:#0b0f15}
  .sw-clock.sw-on{border-color:#2ee86a;box-shadow:0 0 0 1px rgba(46,232,106,.25) inset}
  .sw-clock h4{margin:0 0 6px;font:800 11px 'Saira Condensed',sans-serif;letter-spacing:.08em;color:#cdd7e2}
  .sw-dial{width:54px;height:54px;margin:0 auto 6px;position:relative}
  .sw-clock .sw-rng{font:700 12px 'IBM Plex Mono',monospace;color:#eaf0f6}
  .sw-clock .sw-loc{font:600 10px 'Saira Condensed',sans-serif;color:#7d8794;margin-top:2px}
  .sw-sess{font:700 11px 'Saira Condensed',sans-serif;text-align:center;padding:2px 12px 8px;letter-spacing:.04em}
  .sw-sess.in{color:#2ee86a}.sw-sess.out{color:#8b95a1}
  /* panel Confirmaciones */
  .sw-conf-h{font:800 13px 'Saira Condensed',sans-serif;letter-spacing:.06em;color:#eef4fb;padding:8px 14px 6px;border-top:1px solid #1b222c}
  .sw-conf{list-style:none;margin:0;padding:4px 10px 12px;overflow:auto;flex:1 1 auto}
  .sw-conf li{display:flex;align-items:center;gap:9px;padding:9px 10px;margin:6px 0;border:1px solid #232c38;border-radius:11px;background:#0d1219;font:700 12px 'Saira Condensed',sans-serif;color:#aeb9c6;transition:.25s}
  .sw-conf li .sw-tick{width:20px;height:20px;border-radius:6px;border:1.5px solid #39434f;display:grid;place-items:center;flex:0 0 auto}
  .sw-conf li .sw-tick svg{width:13px;height:13px;opacity:0;transition:.2s}
  .sw-conf li.sw-ok{color:#eaf6ee;border-color:rgba(46,232,106,.5);background:rgba(20,54,38,.5)}
  .sw-conf li.sw-ok .sw-tick{background:#2ee86a;border-color:#2ee86a}
  .sw-conf li.sw-ok .sw-tick svg{opacity:1}
  /* menú de selección (pares / temporalidades) */
  .sw-menu{position:fixed;z-index:4200;background:#0d1117;border:1px solid #2b3139;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px;max-height:70vh;overflow:auto}
  .sw-menu .sw-cat{font:700 10px 'Saira Condensed',sans-serif;letter-spacing:.12em;text-transform:uppercase;color:#7d8794;padding:7px 8px 4px}
  .sw-op{display:flex;align-items:center;gap:9px;width:100%;min-width:200px;padding:8px 9px;border:0;border-radius:8px;background:transparent;color:#eaf0f6;font:700 13px 'Saira Condensed',sans-serif;cursor:pointer;text-align:left}
  .sw-op:hover{background:#171f2a}
  .sw-op i{width:20px;height:20px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;font-size:12px;line-height:20px;text-align:center;flex:0 0 auto}
  .sw-op b{font-weight:800}.sw-op span{color:#8b95a1;font-weight:600;font-size:12px;flex:1 1 auto}
  .sw-op.on{color:#E8B84B}
  .sw-buscar{width:100%;box-sizing:border-box;height:34px;margin-bottom:6px;padding:0 11px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#eaf0f6;font:600 13px 'Saira Condensed',sans-serif;outline:none}
  .sw-tfmenu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:200px}
  .sw-tfi{height:30px;border-radius:7px;border:1px solid #232c38;background:#12161c;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer}
  .sw-tfi:hover{border-color:#3a4654;color:#eaf0f6}
  .sw-tfi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  @media(max-width:820px){.sw-side{display:none}}
  `;
  document.head.appendChild(s);
}

const CHEV = '<svg class="sw-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC_BACK = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>';
const IC_EXP = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>';
const IC_CHK = '<svg viewBox="0 0 24 24" fill="none" stroke="#06110b" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12l4 4L19 6"/></svg>';

/* ═══════════════ apertura ═══════════════ */
export async function abrirSweep() {
  if ($('sw-overlay')) return;
  estilos();
  const ov = document.createElement('div'); ov.id = 'sw-overlay';
  ov.innerHTML = `
    <div class="sw-top">
      <button class="sw-back" id="sw-back">${IC_BACK}Back</button>
      <div class="sw-sep"></div>
      <button class="sw-coin" id="sw-coin"><i id="sw-coin-lg">€</i><b id="sw-coin-id">EUR</b><span id="sw-coin-nm">Euro</span>${CHEV}</button>
      <button class="sw-cripto" id="sw-cripto"><i id="sw-cripto-ic"></i><span id="sw-cripto-nm">Crypto</span>${CHEV}</button>
      <button class="sw-tfsel" id="sw-tfsel"><b id="sw-tfsel-n">1H</b>${CHEV}</button>
      <div class="sw-pxbox"><b class="sw-px" id="sw-px">—</b><span class="sw-chg" id="sw-chg"></span></div>
      <div class="sw-spacer"></div>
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
        <div class="sw-clocks">
          <div class="sw-clock" id="sw-clk-ldn"><h4>LONDON</h4><div class="sw-dial"><canvas id="sw-dial-ldn" width="108" height="108" style="width:54px;height:54px"></canvas></div><div class="sw-rng">09:00 – 11:00</div><div class="sw-loc" id="sw-loc-ldn"></div></div>
          <div class="sw-clock" id="sw-clk-ny"><h4>NEW YORK</h4><div class="sw-dial"><canvas id="sw-dial-ny" width="108" height="108" style="width:54px;height:54px"></canvas></div><div class="sw-rng">08:00 – 10:30</div><div class="sw-loc" id="sw-loc-ny"></div></div>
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
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('sw-back').onclick = cerrar;
  $('sw-coin').onclick = (e) => { e.stopPropagation(); menuPares('divisa', $('sw-coin')); };
  $('sw-cripto').onclick = (e) => { e.stopPropagation(); menuPares('cripto', $('sw-cripto')); };
  $('sw-tfsel').onclick = (e) => { e.stopPropagation(); menuTfs($('sw-tfsel')); };
  $('sw-exp').onclick = exportar;
  window.addEventListener('resize', onResize);
  pintarCoin(); pintarSelActivo(); pintarTfs();
  try { D.cargarLogosCripto().then(() => pintarCoin()).catch(() => {}); } catch (_) {}   // logos de cripto (CoinGecko, caché del sitio)
  dibujarRelojes();
  if (!S._clk) S._clk = setInterval(dibujarRelojes, 30000);
  await montarChart();
  try { const est = await import('./estrategia.js?v=1'); est.iniciar({ S, registrar: registrarEstrategia, marcar: marcarConfirmacion, reset: resetConfirmaciones, enSesion }); } catch (_) {}
  S._raf = requestAnimationFrame(rafLoop);
  cargar();
}

function cerrar() {
  try { clearInterval(S._timer); } catch (_) {} S._timer = null;
  try { clearInterval(S._clk); } catch (_) {} S._clk = null;
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { S.chart && S.chart.remove(); } catch (_) {} S.chart = null;
  window.removeEventListener('resize', onResize);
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
  S.chart = chart;
  S.serie = chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e', priceLineVisible: true, lastValueVisible: true });
  const wrap = $('sw-cvwrap'), cvEl = $('sw-cv');
  wrap.addEventListener('mousemove', (e) => {
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    S._cursor = { x, y };
    // cursor del eje (igual que el resto: flecha vertical en precios, horizontal en fechas)
    let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
    let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
    const cur = cursorDeEje(x, y, { x1, y1: wrap.clientHeight - tsH, yTime: wrap.clientHeight - tsH });
    cvEl.style.cursor = (cur === 'crosshair') ? '' : cur;
    dibujarCruz();
  });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; dibujarCruz(); });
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

function fmtPrecio(p) { const a = Math.abs(p); const d = a >= 100 ? 2 : a >= 1 ? 4 : a >= 0.1 ? 5 : 6; return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }

/* hook de estrategia: estrategia.js lo asigna (dibujarEstrategia(g, W, H, S)); por ahora no hay nada. */
let _dibEstrategia = null;
export function registrarEstrategia(fn) { _dibEstrategia = fn; }

function rafLoop() {
  S._raf = requestAnimationFrame(rafLoop);
  dibujarCruz();
  const fx = $('sw-fx'), wrap = $('sw-cvwrap'); if (!fx || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (_dibEstrategia) { try { _dibEstrategia(g, W, H, S); } catch (_) {} }
}

/* ═══════════════ datos ═══════════════ */
async function cargar(soft) {
  const sp = $('sw-spin'); if (sp && !soft) sp.style.display = 'grid';
  const gen = (S.gen = (S.gen || 0) + 1);
  try {
    const rv = await D.velas(S.activo.s, S.tf, 500, S.activo.cripto !== false);
    if (gen !== S.gen) return;
    const velas = (rv && rv.velas) || [];
    if (!velas.length) {
      if (sp) { sp.textContent = (S._noDataN = (S._noDataN || 0) + 1) >= 4 ? 'Market data unavailable right now' : 'Loading market data…'; sp.style.display = 'grid'; }
      if (!soft) { clearTimeout(S._retry); S._retry = setTimeout(() => { if (!S.velas.length) cargar(); }, 2500); }
      return;
    }
    clearTimeout(S._retry); S._noDataN = 0;
    S.velas = velas; S._fetchAt = Date.now();
    S.serie.setData(velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    try { S.chart.timeScale().applyOptions({ timeVisible: true }); } catch (_) {}
    vistaDefecto();
    pintarPrecio();
    if (sp) sp.style.display = 'none';
    if (!S._timer) S._timer = setInterval(() => cargar(true), 20000);
  } catch (_) {
    if (sp) { sp.textContent = 'Market data unavailable right now'; sp.style.display = 'grid'; }
    if (!soft) { clearTimeout(S._retry); S._retry = setTimeout(() => { if (!S.velas.length) cargar(); }, 3000); }
  }
}

function vistaDefecto() { try { const n = S.velas.length; if (n > 3 && S.chart) S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 130), to: n + 3 }); } catch (_) {} }

function pintarPrecio() {
  const v = S.velas; if (!v || !v.length) return;
  const last = v[v.length - 1], px = $('sw-px'), chg = $('sw-chg');
  if (px) px.textContent = fmtPrecio(last.close);
  if (chg) { const p0 = v.length > 1 ? v[0].open : last.open, d = p0 ? (last.close - p0) / p0 * 100 : 0; chg.textContent = (d >= 0 ? '+' : '') + d.toFixed(2) + '%'; chg.style.color = d >= 0 ? '#2ee86a' : '#ff5b6e'; }
}

/* ═══════════════ selectores (EUR/USD ↔ cripto, con atenuado) ═══════════════ */
function logoDe(p) { if (!p || (p.grupo || 'cripto') !== 'cripto') return ''; try { return D.logoCriptoUrl(p) || ''; } catch (_) { return ''; } }
function ponLogo(el, p) { if (!el) return; const u = logoDe(p); if (u) { el.style.backgroundImage = `url('${u}')`; el.textContent = ''; } else { el.style.backgroundImage = ''; el.textContent = (p && p.ico) || (p && p.id ? p.id[0] : ''); } }
function pintarCoin() {
  // izquierda: slot FOREX (EUR). derecha: slot CRIPTO (o "Crypto").
  const dv = S.slotDiv, cr = S.slotCri;
  const lg = $('sw-coin-lg'); if (lg) { lg.textContent = dv.ico || '€'; lg.style.backgroundImage = ''; }
  $('sw-coin-id').textContent = dv.id; $('sw-coin-nm').textContent = dv.n || '';
  const ci = $('sw-cripto-ic'), cn = $('sw-cripto-nm');
  if (cr) { if (cn) cn.textContent = cr.id; ponLogo(ci, cr); }
  else { if (cn) cn.textContent = 'Crypto'; if (ci) { ci.style.backgroundImage = ''; ci.textContent = ''; } }
}
/* atenúa el selector del grupo que NO está activo (pista de en qué estás). */
function pintarSelActivo() {
  const esDiv = (S.activo.grupo || 'cripto') === 'divisa';
  const coin = $('sw-coin'), crip = $('sw-cripto');
  if (coin) coin.classList.toggle('sw-sel-off', !esDiv);
  if (crip) crip.classList.toggle('sw-sel-off', esDiv);
}

let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuPares(grupo, ancla) {
  cerrarMenu();
  const lista = PARES.filter((p) => (p.grupo || 'cripto') === grupo);
  const m = document.createElement('div'); m.className = 'sw-menu'; _menu = m;
  const cat = { cripto: 'Crypto', divisa: 'Forex', materia: 'Commodities' }[grupo] || '';
  const filas = lista.map((p) => `<button class="sw-op ${p.id === S.activo.id ? 'on' : ''}" data-id="${p.id}" data-busca="${(p.id + ' ' + (p.n || '')).toLowerCase()}"><i data-cg="${p.cg || ''}" data-ico="${p.ico || ''}">${p.ico || ''}</i><b>${p.id}</b><span>${p.n || ''}</span></button>`).join('');
  m.innerHTML = (grupo === 'cripto' ? `<input class="sw-buscar" id="sw-buscar" placeholder="Search…" autocomplete="off">` : '') + `<div class="sw-cat">${cat}</div>` + filas;
  document.body.appendChild(m);
  m.querySelectorAll('.sw-op i').forEach((el) => {
    if (grupo === 'cripto') ponLogo(el, { grupo: 'cripto', cg: el.dataset.cg, ico: el.dataset.ico, id: (el.closest('.sw-op') || {}).dataset ? el.closest('.sw-op').dataset.id : '' });
    else { try { pintarIcono(el); } catch (_) {} }
  });
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 230;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-id]').forEach((b) => b.onclick = () => { elegir(b.dataset.id, lista); cerrarMenu(); });
  const bus = m.querySelector('#sw-buscar'); if (bus) { bus.oninput = () => { const q = bus.value.toLowerCase().trim(); m.querySelectorAll('[data-id]').forEach((x) => { x.style.display = (!q || x.dataset.busca.includes(q)) ? '' : 'none'; }); }; setTimeout(() => { try { bus.focus(); } catch (_) {} }, 50); }
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}
function elegir(id, lista) {
  const p = (lista || PARES).find((x) => x.id === id) || PARES.find((x) => x.id === id); if (!p) return;
  const obj = { id: p.id, s: p.s, n: p.n, grupo: p.grupo || 'cripto', ico: p.ico || '', cg: p.cg || '' };
  if (obj.grupo === 'divisa') S.slotDiv = obj; else S.slotCri = obj;
  S.activo = obj; S.velas = [];
  pintarCoin(); pintarSelActivo();
  if (sp()) sp().style.display = 'grid';
  cargar();
}
function sp() { return $('sw-spin'); }

/* ═══════════════ temporalidades ═══════════════ */
function pintarTfs() { const el = $('sw-tfsel-n'); if (el) el.textContent = (TFS.find((t) => t.id === S.tf) || TFS[3]).n; }
function menuTfs(ancla) {
  cerrarMenu();
  const m = document.createElement('div'); m.className = 'sw-menu'; _menu = m;
  m.innerHTML = `<div class="sw-tfmenu">` + TFS.map((t) => `<button class="sw-tfi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('') + `</div>`;
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 210;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { S.tf = b.dataset.tf; pintarTfs(); cerrarMenu(); if (sp()) sp().style.display = 'grid'; cargar(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}

/* ═══════════════ relojes de sesión (Londres / Nueva York) ═══════════════
   Las ventanas se definen en UTC para que valgan en CUALQUIER parte del mundo y el reloj
   muestre, además, la hora LOCAL del usuario. Londres 09:00–11:00 y Nueva York 08:00–10:30
   son hora de cada ciudad; aquí se convierten a UTC fijo (sin DST, aproximación estable):
   Londres 09–11 → 09:00–11:00 UTC; Nueva York 08:00–10:30 ET → 13:00–15:30 UTC. */
const SESIONES = { ldn: { tz: 'Europe/London', iniUTC: 9 * 60, finUTC: 11 * 60 }, ny: { tz: 'America/New_York', iniUTC: 13 * 60, finUTC: 15 * 60 + 30 } };
function minUTC() { const d = new Date(); return d.getUTCHours() * 60 + d.getUTCMinutes(); }
function enSesion() { const m = minUTC(); return (m >= SESIONES.ldn.iniUTC && m <= SESIONES.ldn.finUTC) || (m >= SESIONES.ny.iniUTC && m <= SESIONES.ny.finUTC); }
function dibujarRelojes() {
  relojEsfera('sw-dial-ldn', 'Europe/London'); relojEsfera('sw-dial-ny', 'America/New_York');
  const m = minUTC();
  const onL = m >= SESIONES.ldn.iniUTC && m <= SESIONES.ldn.finUTC, onN = m >= SESIONES.ny.iniUTC && m <= SESIONES.ny.finUTC;
  const cl = $('sw-clk-ldn'), cn = $('sw-clk-ny'); if (cl) cl.classList.toggle('sw-on', onL); if (cn) cn.classList.toggle('sw-on', onN);
  const ses = $('sw-sess'); if (ses) { const inn = onL || onN; ses.textContent = inn ? 'In session — strategy active' : 'Outside session window'; ses.className = 'sw-sess ' + (inn ? 'in' : 'out'); }
  const ll = $('sw-loc-ldn'), ln = $('sw-loc-ny'); try { if (ll) ll.textContent = horaEn('Europe/London'); if (ln) ln.textContent = horaEn('America/New_York'); } catch (_) {}
}
function horaEn(tz) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); } catch (_) { return ''; } }
function relojEsfera(id, tz) {
  const cv = $(id); if (!cv) return; const g = cv.getContext('2d'); const W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, r = Math.min(cx, cy) - 6;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(205,215,226,.4)'; g.lineWidth = 3; g.beginPath(); g.arc(cx, cy, r, 0, 6.2832); g.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832 - Math.PI / 2; g.strokeStyle = 'rgba(205,215,226,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4)); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.stroke(); }
  let hh = 0, mm = 0; try { const p = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(new Date()); hh = +(p.find((x) => x.type === 'hour').value) % 12; mm = +(p.find((x) => x.type === 'minute').value); } catch (_) {}
  const am = (mm / 60) * 6.2832 - Math.PI / 2, ah = ((hh + mm / 60) / 12) * 6.2832 - Math.PI / 2;
  g.strokeStyle = '#eaf0f6'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(ah) * r * 0.5, cy + Math.sin(ah) * r * 0.5); g.stroke();
  g.strokeStyle = '#E8B84B'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(am) * r * 0.78, cy + Math.sin(am) * r * 0.78); g.stroke();
  g.fillStyle = '#eaf0f6'; g.beginPath(); g.arc(cx, cy, 3, 0, 6.2832); g.fill();
}

/* ═══════════════ panel Confirmaciones (API para la estrategia) ═══════════════ */
export function marcarConfirmacion(clave, ok) {
  const li = document.querySelector(`#sw-conf li[data-k="${clave}"]`); if (li) li.classList.toggle('sw-ok', !!ok);
}
export function resetConfirmaciones() { document.querySelectorAll('#sw-conf li').forEach((li) => li.classList.remove('sw-ok')); }

/* ═══════════════ export (logo de la moneda + marca de agua, como las demás secciones) ═══════════════ */
function cargarImgCORS(url) { return new Promise((res) => { if (!url) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; }); }
async function exportar() {
  if (!S.chart || !S.serie) return;
  let shot; try { shot = S.chart.takeScreenshot(); } catch (_) { return; }
  if (!shot || !shot.width) return;
  const W = shot.width, H = shot.height, top = Math.max(56, Math.round(H * 0.085)), sym = S.activo.id || '';
  const imgCoin = await cargarImgCORS('https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/' + String(sym).toLowerCase() + '.png');
  const imgWm = (BRAND_IMG && BRAND_IMG.complete && BRAND_IMG.naturalWidth) ? BRAND_IMG : null;
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top);
  g.fillStyle = '#0b1118'; g.fillRect(0, 0, W, top);
  g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  const r = 15, cx = 20 + r, cy = Math.round(top * 0.47);
  if (imgCoin && imgCoin.width) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.closePath(); g.clip(); g.fillStyle = '#0b1118'; g.fill(); try { g.drawImage(imgCoin, cx - r, cy - r, r * 2, r * 2); } catch (_) {} g.restore(); }
  else { g.fillStyle = '#232b36'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#c9d1d9'; g.font = '800 14px "Saira Condensed",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((sym || '?')[0], cx, cy + 1); g.textBaseline = 'alphabetic'; }
  const tx = cx + r + 12; g.textAlign = 'left';
  g.font = '800 18px "Saira Condensed",sans-serif'; g.fillStyle = '#eaecef'; g.fillText(sym + (S.activo.grupo === 'divisa' ? 'USD' : 'USDT'), tx, cy - 3);
  const px = (S.velas && S.velas.length) ? S.velas[S.velas.length - 1].close : 0;
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText(String(S.tf).toUpperCase() + '  ·  ' + new Date().toLocaleString('en-US'), tx, cy + 15);
  g.textAlign = 'right'; g.font = '800 15px "Saira Condensed",sans-serif'; g.fillStyle = '#E8B84B'; g.fillText('Sweep Reversal', W - 18, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText('decfreedom.com', W - 18, cy + 15);
  try { g.drawImage(shot, 0, top); } catch (_) {}
  if (imgWm) { const wmH = 24, wmW = imgWm.naturalWidth * (wmH / imgWm.naturalHeight); g.save(); g.globalAlpha = .82; g.drawImage(imgWm, 18, out.height - wmH - 30, wmW, wmH); g.restore(); }
  try { const a = document.createElement('a'); a.download = 'DecFreedom-SweepReversal-' + sym + '-' + S.tf + '.png'; a.href = out.toDataURL('image/png'); a.click(); } catch (_) {}
}

function onResize() { /* autoSize del chart se encarga; la cruceta/fx se redimensionan en el rafLoop */ }

/* exports para la estrategia (próxima fase) */
export { S, FASE1_TFS, ENTRY_TFS, enSesion };
