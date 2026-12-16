/* confluence.js · Confluence — sección de Análisis.
 *
 * Tres osciladores flotantes con glow sobre la gráfica (MACD 12/26/9, RSI 14, Estocástico 14/3/3) y un analista
 * que vigila en tiempo real la CONFLUENCIA de 2 o más de ellos y canta cuándo entrar en largo o en corto.
 *
 * REUTILIZA todo lo aprobado, sin inventar plumbing: lightweight-charts local, cruceta UNIFORME, selector de
 * pares compartido, barra de dibujo compartida (herramientas de posición + papelera) vía montarBarra + su
 * redibujar(geo) por frame (esto es lo que hace que la cruceta, el cursor y las posiciones SE VEAN), stream de
 * velas de Trading Demo, Spot/posiciones por orden.js, formato de precio y export (con logo + Entry/Stop/TP
 * estilo Share Signal) clonados de S Trend Bot.
 */
import { pintarCruceta } from '../../assets/js/niveles/cruceta.js?v=1';
import { abrirSelectorPares, pintarLogoPar, parDe, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=2';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=33';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import { guardarDib, cargarDib } from '../../assets/js/niveles/dibujo.js?v=13';
import { streamVelas, logos as cargarLogos } from '../trading-demo/datos.js?v=3';
import { macd, rsi, stoch, leer } from './indicadores.js?v=1';

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const AVATAR = new URL('../../assets/img/jesus-avatar.webp', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;

const TFS = [{ id: '5m', n: '5m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' }, { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '4h', n: '4H' }, { id: '6h', n: '6H' }, { id: '12h', n: '12H' }, { id: '1d', n: '1D' }, { id: '1w', n: '1W' }];
const BTC = { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', ico: '', cg: 'bitcoin' };
const MIRROR = 'https://api.binance.com/api/v3';
// colores vivos (verde brillante / rojo YouTube / azul / naranja / violeta)
const C = { bull: '#01fe0a', bear: '#ff0000', macd: '#3ea6ff', sig: '#ff9d3b', rsi: '#b06cff', k: '#3ea6ff', d: '#ff9d3b', line: 'rgba(255,255,255,.28)', ob: '#ff2a2a', os: '#01fe0a' };

const S = {
  activo: Object.assign({}, BTC), tf: '15m', velas: [], chart: null, serie: null, LC: null, barra: null,
  _cursor: null, _raf: null, _loadGen: 0, _vistaSet: false, _histLoading: false, _hayMas: true, _stream: null, _streamKey: '',
  _eDispC: null, _eDispH: null, _eDispL: null, _eTarget: null, _eRaf: null, lang: 'en', logos: {},
  conf: null, _anKey: '', _anFull: '', _anShown: 0, _anTimer: null, _anVer: 'neutral'
};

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
  .cf-ico{width:34px;height:34px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}
  .cf-ico:hover{color:#fff;border-color:#C9A84B}
  .cf-anbtn{border-radius:50%;overflow:hidden;padding:0}.cf-anbtn img{width:100%;height:100%;object-fit:cover;border-radius:50%}
  .cf-stage{flex:1 1 auto;display:flex;min-height:0}
  .cf-main{flex:1 1 auto;min-width:0;position:relative;display:flex;flex-direction:column}
  .cf-cvwrap{flex:1 1 auto;min-height:0;position:relative}
  .cf-cv{position:absolute;inset:0;z-index:1}
  .cf-fx{position:absolute;inset:0;pointer-events:none;z-index:4}
  .cf-cross{position:absolute;inset:0;pointer-events:none;z-index:6}
  .cf-spin{position:absolute;inset:0;display:none;place-items:center;z-index:7;background:rgba(5,7,10,.4)}
  .cf-spin i{width:34px;height:34px;border-radius:50%;border:3px solid #2b3139;border-top-color:#E8B84B;animation:cfsp 1s linear infinite;display:block}
  @keyframes cfsp{to{transform:rotate(1turn)}}
  .cf-hist{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:8;background:rgba(13,17,24,.9);border:1px solid #2b3139;border-radius:999px;padding:5px 12px;font:600 11px 'Plus Jakarta Sans';color:#cdd7e2;display:none}
  .cf-wm{position:absolute;left:56px;bottom:30px;z-index:2;opacity:.72;pointer-events:none}.cf-wm img{height:40px;width:auto;display:block;filter:drop-shadow(0 2px 6px rgba(0,0,0,.85))}
  .cf-goright{position:absolute;right:12px;bottom:30px;z-index:8;width:30px;height:30px;border-radius:50%;border:1px solid #2b3139;background:rgba(13,17,24,.92);color:#aeb9c6;cursor:pointer;display:none;place-items:center}
  .cf-goright:hover{color:#E8B84B;border-color:rgba(232,184,75,.55)}.cf-goright svg{width:15px;height:15px}
  .cf-side{flex:0 0 auto;width:272px;border-left:1px solid #1b222c;display:flex;flex-direction:column;min-height:0}
  .cf-an-top{display:flex;align-items:center;gap:10px;padding:14px 14px 8px}
  .cf-an-top img{width:42px;height:42px;border-radius:50%;object-fit:cover;border:1px solid #2b3139}
  .cf-an-top b{font:800 15px 'Chakra Petch',sans-serif;color:#eef4fb;display:block}
  .cf-an-top span{font:600 11px 'Plus Jakarta Sans';color:#7d8794}
  .cf-an-id{flex:1 1 auto;min-width:0}
  .cf-lang{flex:0 0 auto;width:40px;height:28px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#E8B84B;font:800 12px 'Chakra Petch',sans-serif;cursor:pointer}
  .cf-ver{margin:4px 14px 2px;padding:10px;border-radius:11px;text-align:center;font:800 22px 'Chakra Petch',sans-serif;letter-spacing:.05em;border:1px solid #232c38;background:#0d1117}
  .cf-ver.bull{color:#01fe0a;border-color:rgba(1,254,10,.4);background:rgba(1,254,10,.07);text-shadow:0 0 14px rgba(1,254,10,.5)}
  .cf-ver.bear{color:#ff0000;border-color:rgba(255,0,0,.4);background:rgba(255,0,0,.08);text-shadow:0 0 14px rgba(255,0,0,.5)}
  .cf-ver small{display:block;font:700 10px 'IBM Plex Mono',monospace;letter-spacing:.1em;color:#7d8794;margin-top:3px}
  .cf-an-text{padding:6px 14px 14px;font:500 13.5px 'Plus Jakarta Sans';line-height:1.55;color:#c4ccd4;overflow:auto;flex:1 1 auto;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .cf-an-text::-webkit-scrollbar{width:8px}.cf-an-text::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .cf-an-text .cf-cur{color:#E8B84B}
  .cf-chip{display:inline-block;padding:1px 7px;border-radius:6px;font:700 11px 'IBM Plex Mono',monospace;margin-right:5px}
  .cf-an-dis{padding:8px 14px 14px;font:600 10px 'Plus Jakarta Sans';color:#6b7580;border-top:1px solid #1b222c}
  .cf-menu-wrap{position:fixed;z-index:4200;background:#0d1117;border:1px solid #2b3139;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .cf-menu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:210px}
  .cf-mi{height:30px;border-radius:7px;border:1px solid #232c38;background:#12161c;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer;padding:0 10px}
  .cf-mi:hover{border-color:#3a4654;color:#eaf0f6}.cf-mi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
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
  .cf-modal{position:fixed;inset:0;z-index:10050;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .cf-modal-box{width:min(600px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #2b3139;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .cf-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #1b222c;position:sticky;top:0;background:#0b0f15}
  .cf-modal-h b{font:800 17px 'Chakra Petch',sans-serif;color:#E8B84B;flex:1}
  .cf-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;cursor:pointer}
  .cf-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Plus Jakarta Sans';line-height:1.55}
  .cf-modal-b h4{margin:14px 0 7px;font:800 12px 'Chakra Petch',sans-serif;color:#eef4fb;letter-spacing:.04em;text-transform:uppercase}.cf-modal-b p{margin:0 0 10px}
  .cf-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Plus Jakarta Sans';line-height:1.5}
  @media(max-width:900px){.cf-side{display:none}}
  `;
  document.head.appendChild(s);
}
const CHEV = '<svg class="cf-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC = {
  back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  help: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>',
  exp: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>',
  go: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5l7 7-7 7"/><path d="M4 12h16"/></svg>'
};

/* ════════════ apertura ════════════ */
export async function abrirConfluence(opts) {
  if ($('cf-overlay')) return;
  if (opts && opts.par) { const q = parDe(String(opts.par).toUpperCase().replace(/USDT$/, '')); if (q && q.s) S.activo = { id: q.id, s: q.s, n: q.n, grupo: 'cripto', ico: q.ico || '', cg: q.cg || '' }; }
  if (opts && opts.tf && TFS.some((t) => t.id === opts.tf)) S.tf = opts.tf;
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
      <button class="cf-ico cf-anbtn on" id="cf-anbtn" title="Analyst"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"></button>
      <button class="cf-ico" id="cf-exp" title="Export image">${IC.exp}</button>
    </div>
    <div class="cf-stage">
      <div class="cf-main">
        <div class="cf-cvwrap" id="cf-cvwrap">
          <div class="cf-cv" id="cf-cv"></div>
          <canvas class="cf-fx" id="cf-fx"></canvas>
          <canvas class="cf-cross" id="cf-cross"></canvas>
          <div class="cf-spin" id="cf-spin"><i></i></div>
          <div class="cf-hist" id="cf-hist">Loading history…</div>
          <div class="cf-wm"><img src="${LOGO}" alt=""></div>
          <button class="cf-goright" id="cf-goright" title="Go to current price">${IC.go}</button>
        </div>
      </div>
      <aside class="cf-side" id="cf-side">
        <div class="cf-an-top"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"><div class="cf-an-id"><b>Jesús</b><span id="cf-an-sub">Confluence analyst · not financial advice</span></div><button class="cf-lang" id="cf-lang">ES</button></div>
        <div class="cf-ver" id="cf-ver">—<small id="cf-ver-s"></small></div>
        <div class="cf-an-text" id="cf-an-text"></div>
        <div class="cf-an-dis" id="cf-an-dis">This is not financial advice. Confluence raises the odds, it does not guarantee any result.</div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('cf-back').onclick = cerrar;
  $('cf-help').onclick = (e) => { e.stopPropagation(); comoFunciona(); };
  $('cf-parsel').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('cf-parsel'), { actual: S.activo.id, soloCripto: true, alSeleccionar: (id, p) => { S.activo = { id: p.id, s: p.s, n: p.n, grupo: 'cripto', ico: p.ico || '', cg: p.cg || '' }; S._hayMas = true; S._vistaSet = false; pintarPar(); cargar(); } }); };
  $('cf-tfsel').onclick = (e) => { e.stopPropagation(); if (_menu) { cerrarMenu(); return; } menuTf($('cf-tfsel')); };
  $('cf-exp').onclick = exportar;
  $('cf-goright').onclick = irAlPresente;
  $('cf-anbtn').onclick = () => { const sd = $('cf-side'); if (sd) sd.style.display = sd.style.display === 'none' ? '' : 'none'; };
  $('cf-lang').onclick = (e) => { e.stopPropagation(); S.lang = S.lang === 'en' ? 'es' : 'en'; $('cf-lang').textContent = S.lang === 'es' ? 'EN' : 'ES'; pintarTf(); S._anKey = ''; renderAnalista(); };
  pintarPar(); pintarTf();
  try { cargarLogos().then((g) => { S.logos = g || {}; pintarPar(); }).catch(() => {}); } catch (_) {}
  cursorTracking();
  await cargar();
  if (!discOK()) mostrarDisc();
}
function cerrar() {
  S._loadGen++; try { if (S._stream) S._stream.cerrar(); } catch (_) {} S._stream = null; S._streamKey = '';
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null; try { clearInterval(S._anTimer); } catch (_) {} S._anTimer = null;
  try { if (S.chart) S.chart.remove(); } catch (_) {} S.chart = null; S.serie = null;
  cerrarMenu(); const m = $('cf-modal'); if (m) m.remove();
  const ov = $('cf-overlay'); if (ov) ov.remove();
}

/* ════════════ par / tf ════════════ */
function pintarPar() {
  const id = $('cf-parid'); if (id) id.textContent = S.activo.id;
  const lg = $('cf-parlogo'); if (lg) { const url = S.activo.cg && S.logos[S.activo.cg]; if (url) { lg.style.backgroundImage = `url(${url})`; lg.textContent = ''; } else { lg.style.backgroundImage = ''; lg.textContent = (S.activo.id || '?')[0]; } }
}
function pintarTf() { const a = $('cf-tfn'); if (a) a.textContent = (TFS.find((t) => t.id === S.tf) || TFS[1]).n; }
let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTf(ancla) {
  cerrarMenu(); const m = document.createElement('div'); m.className = 'cf-menu-wrap'; _menu = m;
  m.innerHTML = `<div class="cf-menu">${TFS.map((t) => `<button class="cf-mi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('')}</div>`;
  document.body.appendChild(m); const r = ancla.getBoundingClientRect(); m.style.left = Math.max(8, r.left) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-tf]').forEach((b) => b.onclick = () => { S.tf = b.dataset.tf; cerrarMenu(); pintarTf(); S._hayMas = true; S._vistaSet = false; cargar(); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
}

/* ════════════ datos ════════════ */
const mapK = (k) => ({ time: Math.floor(k[0] / 1000), open: +k[1], high: +k[2], low: +k[3], close: +k[4], volume: +k[5] });
async function klines(sym, iv, endTime, limit) {
  const u = MIRROR + '/klines?symbol=' + sym + '&interval=' + iv + '&limit=' + (limit || 1000) + (endTime ? '&endTime=' + endTime : '');
  const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 20000);
  try { const r = await fetch(u, { signal: ctl.signal }); if (!r.ok) return null; const j = await r.json(); return Array.isArray(j) ? j.map(mapK).filter((c) => c.close > 0) : null; } catch (_) { return null; } finally { clearTimeout(to); }
}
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
  if (S._stream) { try { S._stream.cerrar(); } catch (_) {} S._stream = null; } S._streamKey = key;
  try { S._stream = streamVelas(S.activo.s, S.tf, (k) => onKline(k)); } catch (_) { S._stream = null; }
}

/* ════════════ gráfica ════════════ */
function pintarChart() {
  const LC = window.LightweightCharts, cv = $('cf-cv'); if (!LC || !cv || !S.velas.length) return;
  try { if (S.chart) S.chart.remove(); } catch (_) {} S.chart = null; S.serie = null; S.LC = LC;
  const chart = LC.createChart(cv, {
    autoSize: true, localization: { locale: 'en', priceFormatter: (p) => fmtPrecio(+p) },
    layout: { background: { color: 'transparent' }, textColor: '#7d8794', fontFamily: '"Chakra Petch", ui-monospace, monospace', attributionLogo: false },
    grid: { vertLines: { color: 'rgba(35,43,53,.4)' }, horzLines: { color: 'rgba(35,43,53,.4)' } },
    rightPriceScale: { borderColor: '#232b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#232b35', timeVisible: true, secondsVisible: false, barSpacing: 8, rightOffset: 8, minBarSpacing: 0.5 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart;
  const vela = chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e' });
  vela.setData(S.velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }))); S.serie = vela;
  aplicarPrecision(S.velas);
  const V = S.velas, ts = chart.timeScale();
  try { if (!S._vistaSet) { ts.setVisibleLogicalRange({ from: Math.max(0, V.length - 150), to: V.length + 8 }); S._vistaSet = true; } } catch (_) {}
  try { ts.subscribeVisibleLogicalRangeChange(onRango); } catch (_) {}
  NIV.seccion = 'confluence';
  try { S.barra = montarBarra($('cf-cvwrap')); } catch (_) { S.barra = null; }
  conectarOrdenes();
  if (!S._raf) rafLoop();
}
function precisionDe(p) { const a = Math.abs(p); if (a >= 100) return { p: 2, m: 0.01 }; if (a >= 10) return { p: 3, m: 0.001 }; if (a >= 1) return { p: 4, m: 0.0001 }; if (a >= 0.1) return { p: 5, m: 0.00001 }; if (a >= 0.01) return { p: 6, m: 0.000001 }; return { p: 8, m: 0.00000001 }; }
function fmtPrecio(p) { if (!isFinite(p)) return ''; const d = precisionDe(p).p; return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; const d = precisionDe(v[v.length - 1].close); try { S.serie.applyOptions({ priceFormat: { type: 'price', precision: d.p, minMove: d.m } }); } catch (_) {} }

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
    try { S.serie.setData(S.velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }))); } catch (_) {}
    try { if (vis) S.chart.timeScale().setVisibleRange(vis); } catch (_) {}
    recalcular();
  }).catch(() => {}).finally(() => { if (gen === S._loadGen) { S._histLoading = false; const h = $('cf-hist'); if (h) h.style.display = 'none'; } });
}
function irAlPresente() { try { S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, S.velas.length - 150), to: S.velas.length + 8 }); } catch (_) {} }

function easeVela() {
  if (S._eRaf) return;
  const paso = () => { S._eRaf = null; const c = S._eTarget; if (!c || !S.serie) return; const k = 0.25;
    S._eDispC += (c.close - S._eDispC) * k; S._eDispH += (c.high - S._eDispH) * k; S._eDispL += (c.low - S._eDispL) * k;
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
  recalcular(); if (nueva || !S._anTimer) renderAnalista();
}

/* ════════════ geometría (como S Trend Bot) ════════════ */
function geoBar() {
  const chart = S.chart, serie = S.serie, body = $('cf-cvwrap'); if (!chart || !serie || !body || !S.velas.length) return null;
  let ts; try { ts = chart.timeScale(); } catch (_) { return null; }
  const W = body.clientWidth, H = body.clientHeight; let x1; try { x1 = ts.width(); } catch (_) { x1 = W; } if (!(x1 > 0)) x1 = W;
  let y1 = H; try { const pn = chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) { y1 = H; } if (!(y1 > 0)) y1 = H;
  let vr; try { vr = ts.getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return null;
  const nV = S.velas.length, iA = Math.max(0, Math.min(nV - 1, Math.ceil(vr.from))), iB = Math.max(0, Math.min(nV - 1, iA + 1));
  let paso, b; const xA = ts.logicalToCoordinate(iA), xB = ts.logicalToCoordinate(iB);
  if (xA == null || xB == null || iB === iA) { paso = (ts.options().barSpacing) || 7; b = (xA != null) ? xA - paso * iA : 0; } else { paso = (xB - xA) / (iB - iA); b = xA - paso * iA; }
  if (!(paso > 0)) paso = 7;
  const pMax = serie.coordinateToPrice(0), pMin = serie.coordinateToPrice(y1); if (pMax == null || pMin == null) return null;
  const Y = (pp) => { const c = serie.priceToCoordinate(pp); return (c == null) ? (y1 * (pMax - pp) / ((pMax - pMin) || 1)) : c; };
  return { W, H, x1, y1, pMin, pMax, Y, ancho: x1 / paso, paso, fin: 0 };
}

/* ════════════ loop ════════════ */
function rafLoop() {
  S._raf = requestAnimationFrame(rafLoop);
  dibujarCruz();
  if (S.barra) { const gb = geoBar(); if (gb) { try { S.barra.redibujar(gb, S.velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })), S.activo.s); } catch (_) {} } }
  const fx = $('cf-fx'), wrap = $('cf-cvwrap'); if (!fx || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1); if (!W || !H) return;
  if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  try { pintarOsciladores(g, W, H); } catch (_) {}
  try { pintarOrdenes(g, W, H); } catch (_) {}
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
  wrap.addEventListener('mousemove', (e) => { const r = wrap.getBoundingClientRect(); S._cursor = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; });
}

/* ════════════ osciladores (3 paneles flotantes con glow) ════════════ */
function recalcular() { try { S.conf = leer(S.velas); } catch (_) { S.conf = null; } }
function panelGlass(g, x, y, w, h) {
  g.save(); rr(g, x, y, w, h, 12); g.fillStyle = 'rgba(12,17,24,.62)'; g.fill();
  const lg = g.createLinearGradient(0, y, 0, y + h); lg.addColorStop(0, 'rgba(255,255,255,.06)'); lg.addColorStop(0.18, 'rgba(255,255,255,0)'); g.fillStyle = lg; g.fill();
  g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,.1)'; g.stroke(); g.restore();
}
function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function linea(g, pts, col, w, glow) { if (pts.length < 2) return; g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = col; g.lineWidth = w; if (glow) { g.shadowColor = col; g.shadowBlur = 9; } g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); g.restore(); }
function refLine(g, x0, x1, y, col, label) { g.save(); g.strokeStyle = col; g.globalAlpha = .55; g.setLineDash([4, 4]); g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y); g.lineTo(x1, y); g.stroke(); g.restore(); if (label != null) { g.save(); g.fillStyle = col; g.globalAlpha = .9; g.font = "700 9px 'IBM Plex Mono',monospace"; g.textAlign = 'left'; g.fillText(String(label), x0 + 3, y - 2.5); g.restore(); } }
function pintarOsciladores(g, W, H) {
  if (!S.velas || S.velas.length < 40 || !S.chart) return;
  const gb = geoBar(); const plotR = gb ? gb.x1 : W - 60;
  const win = 70, n = S.velas.length, a = Math.max(0, n - win);
  const M = macd(S.velas), R = rsi(S.velas), ST = stoch(S.velas);
  const PW = Math.max(230, Math.min(360, plotR * 0.34)), RM = 16, px1 = plotR - RM, px0 = px1 - PW;
  const panelH = Math.min(150, H * 0.2), gap = Math.min(30, H * 0.045), totalH = panelH * 3 + gap * 2;
  let top = Math.max(14, (H - totalH) / 2 - H * 0.02);
  const pad = 12, plot = (py) => ({ x0: px0 + pad, x1: px1 - pad, y0: py + 22, y1: py + panelH - 10 });
  const xs = (i) => { const pl = plot(0); return pl.x0 + (pl.x1 - pl.x0) * (i - a) / Math.max(1, (n - 1 - a)); };
  const titulo = (py, t, col) => { g.save(); g.font = "700 11px 'Chakra Petch',sans-serif"; g.fillStyle = col; g.textAlign = 'right'; g.shadowColor = col; g.shadowBlur = 8; g.fillText(t, px1 - pad, py + 15); g.restore(); };

  // ── MACD ──
  let py = top; panelGlass(g, px0, py, PW, panelH); let pl = plot(py);
  { let lo = Infinity, hi = -Infinity; for (let i = a; i < n; i++) { lo = Math.min(lo, M.line[i], M.signal[i], M.hist[i]); hi = Math.max(hi, M.line[i], M.signal[i], M.hist[i]); } const rng = (hi - lo) || 1; const Y = (v) => pl.y1 - (v - lo) / rng * (pl.y1 - pl.y0);
    const zeroY = Y(0); refLine(g, pl.x0, pl.x1, zeroY, C.line, null);
    const bw = Math.max(1.5, (pl.x1 - pl.x0) / (n - a) * 0.6);
    for (let i = a; i < n; i++) { const x = xs(i), hv = M.hist[i], y = Y(hv), col = hv >= 0 ? C.bull : C.bear; g.save(); g.fillStyle = col; g.globalAlpha = .5; g.shadowColor = col; g.shadowBlur = 5; g.fillRect(x - bw / 2, Math.min(y, zeroY), bw, Math.abs(y - zeroY) || 1); g.restore(); }
    const lM = [], lS = []; for (let i = a; i < n; i++) { lM.push([xs(i), Y(M.line[i])]); lS.push([xs(i), Y(M.signal[i])]); }
    linea(g, lS, C.sig, 1.6, true); linea(g, lM, C.macd, 2.2, true); titulo(py, 'MACD 12 26 9', C.macd); }

  // ── RSI ──
  py = top + panelH + gap; panelGlass(g, px0, py, PW, panelH); pl = plot(py);
  { const Y = (v) => pl.y1 - v / 100 * (pl.y1 - pl.y0);
    refLine(g, pl.x0, pl.x1, Y(70), C.ob, 70); refLine(g, pl.x0, pl.x1, Y(30), C.os, 30); refLine(g, pl.x0, pl.x1, Y(50), C.line, null);
    const ln = []; for (let i = a; i < n; i++) ln.push([xs(i), Y(R[i])]); linea(g, ln, C.rsi, 2.2, true); titulo(py, 'RSI 14', C.rsi); }

  // ── Estocástico ──
  py = top + (panelH + gap) * 2; panelGlass(g, px0, py, PW, panelH); pl = plot(py);
  { const Y = (v) => pl.y1 - v / 100 * (pl.y1 - pl.y0);
    refLine(g, pl.x0, pl.x1, Y(80), C.ob, 80); refLine(g, pl.x0, pl.x1, Y(20), C.os, 20); refLine(g, pl.x0, pl.x1, Y(50), C.line, null);
    const lk = [], ld = []; for (let i = a; i < n; i++) { lk.push([xs(i), Y(ST.k[i])]); ld.push([xs(i), Y(ST.d[i])]); }
    linea(g, ld, C.d, 1.6, true); linea(g, lk, C.k, 2.2, true); titulo(py, 'STOCH 14 3 3', C.k); }
}

/* ════════════ analista de confluencia (efecto de escritura) ════════════ */
function textoConf() {
  const es = S.lang === 'es', c = S.conf; if (!c) return { ver: 'neutral', body: es ? 'Cargando lecturas de los osciladores…' : 'Loading the oscillator readings…' };
  const partes = [];
  // MACD
  if (c.macd.crossUp) partes.push(es ? 'el MACD acaba de cruzarse al alza' : 'the MACD just crossed up');
  else if (c.macd.crossDn) partes.push(es ? 'el MACD acaba de cruzarse a la baja' : 'the MACD just crossed down');
  else if (c.macd.dir > 0) partes.push(es ? 'el MACD empuja al alza' + (c.macd.hist > 0 ? ' con histograma verde creciendo' : '') : 'the MACD is pushing up' + (c.macd.hist > 0 ? ' with a rising green histogram' : ''));
  else if (c.macd.dir < 0) partes.push(es ? 'el MACD empuja a la baja' + (c.macd.hist < 0 ? ', entra volumen bajista' : '') : 'the MACD is pushing down' + (c.macd.hist < 0 ? ', bearish volume coming in' : ''));
  else partes.push(es ? 'el MACD está plano' : 'the MACD is flat');
  // RSI
  if (c.rsi.zona === 'os') partes.push(es ? 'el RSI está en sobreventa tocando la línea verde' + (c.rsi.sube ? ' y rebotando' : '') : 'the RSI is oversold at the green line' + (c.rsi.sube ? ' and bouncing' : ''));
  else if (c.rsi.zona === 'ob') partes.push(es ? 'el RSI está en sobrecompra tocando la línea roja' + (!c.rsi.sube ? ' y girando' : '') : 'the RSI is overbought at the red line' + (!c.rsi.sube ? ' and turning down' : ''));
  else partes.push(es ? ('el RSI está en ' + Math.round(c.rsi.val) + ' ' + (c.rsi.sube ? 'subiendo' : 'bajando')) : ('the RSI is at ' + Math.round(c.rsi.val) + ', ' + (c.rsi.sube ? 'rising' : 'falling')));
  // Stoch
  if (c.stoch.crossUp) partes.push(es ? 'el estocástico se cruza de abajo hacia arriba' : 'the stochastic is crossing up from below');
  else if (c.stoch.crossDn) partes.push(es ? 'el estocástico se cruza de arriba hacia abajo' : 'the stochastic is crossing down from above');
  else if (c.stoch.zona === 'os') partes.push(es ? 'el estocástico está abajo, en sobreventa' : 'the stochastic is low, oversold');
  else if (c.stoch.zona === 'ob') partes.push(es ? 'el estocástico está arriba, en sobrecompra' : 'the stochastic is high, overbought');
  else partes.push(es ? 'el estocástico va en el medio' : 'the stochastic sits in the middle');
  let head, tail;
  if (c.veredicto === 'bull') { head = es ? `Confluencia ALCISTA: ${c.bull} de 3 sistemas apuntan arriba.` : `BULLISH confluence: ${c.bull} of 3 systems point up.`; tail = es ? 'Es momento de comprar: las condiciones para largo están sobre la mesa.' : 'It is time to buy: the long conditions are on the table.'; }
  else if (c.veredicto === 'bear') { head = es ? `Confluencia BAJISTA: ${c.bear} de 3 sistemas apuntan abajo.` : `BEARISH confluence: ${c.bear} of 3 systems point down.`; tail = es ? 'Es momento de vender: mis sistemas se alinean para un corto.' : 'It is time to sell: my systems line up for a short.'; }
  else { head = es ? 'Sin confluencia clara: los 3 osciladores no se ponen de acuerdo.' : 'No clear confluence: the 3 oscillators do not agree.'; tail = es ? 'Zona muerta: mejor esperar a que dos o más se alineen.' : 'Dead zone: better wait for two or more to line up.'; }
  const cuerpo = (es ? 'Ahora mismo, ' : 'Right now, ') + partes.join(es ? '; ' : '; ') + '. ' + tail;
  return { ver: c.veredicto, body: head + '\n\n' + cuerpo };
}
function renderAnalista() {
  const t = $('cf-an-text'); if (!t) return; const es = S.lang === 'es';
  const sub = $('cf-an-sub'); if (sub) sub.textContent = es ? 'Analista de confluencia · no es asesoría' : 'Confluence analyst · not financial advice';
  const dis = $('cf-an-dis'); if (dis) dis.textContent = es ? 'Esto no es asesoría financiera. La confluencia sube las probabilidades, no garantiza ningún resultado.' : 'This is not financial advice. Confluence raises the odds, it does not guarantee any result.';
  const r = textoConf(), key = r.ver + '|' + r.body;
  // veredicto grande
  const vEl = $('cf-ver'), vS = $('cf-ver-s');
  if (vEl) { vEl.className = 'cf-ver ' + (r.ver === 'bull' ? 'bull' : r.ver === 'bear' ? 'bear' : ''); vEl.childNodes[0] && (vEl.childNodes[0].nodeValue = r.ver === 'bull' ? (es ? 'COMPRAR' : 'BUY') : r.ver === 'bear' ? (es ? 'VENDER' : 'SELL') : (es ? 'ESPERAR' : 'WAIT')); if (vS) vS.textContent = S.conf ? (S.conf.bull + '↑ / ' + S.conf.bear + '↓ ' + (es ? 'de 3' : 'of 3')) : ''; }
  if (key === S._anKey) return;   // sin cambios: no reescribe (deja terminar el tecleo)
  S._anKey = key; S._anFull = r.body; S._anShown = 0; try { clearInterval(S._anTimer); } catch (_) {} S._anTimer = null;
  const paint = () => { const shown = S._anFull.slice(0, S._anShown); t.innerHTML = esc(shown).replace(/\n\n/g, '<br><br>') + (S._anShown < S._anFull.length ? '<span class="cf-cur">▋</span>' : ''); };
  paint();
  S._anTimer = setInterval(() => { S._anShown = Math.min(S._anFull.length, S._anShown + 2); paint(); if (S._anShown >= S._anFull.length) { try { clearInterval(S._anTimer); } catch (_) {} S._anTimer = null; } }, 16);
}

/* ════════════ Spot / posiciones (orden.js) ════════════ */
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
  const T = es ? { h: 'Aviso importante', p1: 'Confluence muestra MACD, RSI y Estocástico y señala cuándo coinciden, con fines exclusivamente informativos y educativos. No es asesoría financiera. DecFreedom no garantiza ningún resultado.', p2: 'Una confluencia sube las probabilidades, no es una certeza: puede fallar. Operar con apalancamiento conlleva un riesgo muy alto y puedes perder todo tu capital. Cada decisión es TUYA.', chk: 'He leído y acepto. Entiendo que la confluencia no garantiza ningún resultado y que uso la herramienta bajo mi responsabilidad.', ok: 'Aceptar' }
    : { h: 'Important notice', p1: 'Confluence shows MACD, RSI and Stochastic and flags when they agree, for informational and educational purposes only. It is not financial advice. DecFreedom guarantees no result.', p2: 'A confluence raises the odds, it is not a certainty: it can fail. Trading with leverage carries a very high risk and you may lose all your capital. Every decision is YOURS.', chk: 'I have read and accept. I understand confluence guarantees no result and I use the tool at my own risk.', ok: 'Accept' };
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
    <p><b style="color:#eef4fb">Confluence</b> pone tres osciladores flotantes sobre la gráfica y vigila cuándo coinciden. Una sola sección, limpia, solo para buscar confluencias.</p>
    <h4>Los tres sistemas</h4><p><b>MACD (12,26,9)</b>: cruce e impulso con su histograma. <b>RSI (14)</b>: sobrecompra en la línea roja (70) y sobreventa en la verde (30). <b>Estocástico (14,3,3)</b>: cruces de %K y %D entre 80 y 20.</p>
    <h4>Confluencia</h4><p>El analista habla en tiempo real. Cuando <b>2 o más</b> de los tres apuntan al mismo lado, lo canta: si el RSI rebota en la verde, el MACD se cruza al alza y el estocástico sube, es señal de <b style="color:#01fe0a">compra</b>; si el RSI gira en la roja, el MACD se cruza a la baja y el estocástico cae desde arriba, es señal de <b style="color:#ff0000">venta</b>. Si no coinciden, zona muerta: esperar.</p>
    <h4>Operar y exportar</h4><p>Clic derecho para Spot o marcar una posición; la herramienta de posición larga/corta de la barra izquierda también sirve. El botón de exportar guarda la imagen con el logo de la moneda y, si hay una posición, con Entry/Stop/Take Profit estilo Share Signal. Funciona en todas las temporalidades y monedas.</p>
    <div class="cf-modal-dis">Esto no es asesoría financiera. La confluencia sube las probabilidades, no garantiza ningún resultado.</div>`
  : `
    <p><b style="color:#eef4fb">Confluence</b> puts three floating oscillators over the chart and watches when they agree. One clean section, only for hunting confluences.</p>
    <h4>The three systems</h4><p><b>MACD (12,26,9)</b>: cross and momentum with its histogram. <b>RSI (14)</b>: overbought at the red line (70), oversold at the green (30). <b>Stochastic (14,3,3)</b>: %K/%D crosses between 80 and 20.</p>
    <h4>Confluence</h4><p>The analyst talks in real time. When <b>2 or more</b> of the three point the same way, it calls it: RSI bouncing off the green, MACD crossing up and stochastic rising is a <b style="color:#01fe0a">buy</b>; RSI turning at the red, MACD crossing down and stochastic falling from the top is a <b style="color:#ff0000">sell</b>. If they disagree, dead zone: wait.</p>
    <h4>Trade and export</h4><p>Right-click for Spot or to place a position; the left bar's long/short position tool works too. Export saves the image with the coin logo and, if a position is on the chart, with Entry/Stop/Take Profit in Share Signal style. Works on every timeframe and coin.</p>
    <div class="cf-modal-dis">This is not financial advice. Confluence raises the odds, it does not guarantee any result.</div>`;
  const ov = document.createElement('div'); ov.className = 'cf-modal'; ov.id = 'cf-modal';
  ov.innerHTML = `<div class="cf-modal-box"><div class="cf-modal-h"><b>Confluence · ${es ? 'cómo funciona' : 'how it works'}</b><button class="cf-modal-x" id="cf-modal-x">✕</button></div><div class="cf-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov); ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); }); $('cf-modal-x').onclick = () => ov.remove();
}

/* ════════════ export (clonado de S Trend Bot: lienzo completo + Share Signal) ════════════ */
function imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
function cargarImgCORS(url) { return new Promise((res) => { if (!url) return res(null); const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); im.src = url; }); }
async function logoActivo() { const url = S.activo.cg && S.logos[S.activo.cg]; return url ? await cargarImgCORS(url) : null; }
function posicionesActivas() { return (NIV.dibujos || []).filter((d) => d && (d.tipo === 'poslarga' || d.tipo === 'poscorta')); }
function lienzoCompleto() {
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { return null; } if (!shot || !shot.width) return null;
  const cw = shot.width, ch = shot.height, base = document.createElement('canvas'); base.width = cw; base.height = ch; const bg = base.getContext('2d');
  try { bg.drawImage(shot, 0, 0); } catch (_) {}
  try { const fx = $('cf-fx'); if (fx && fx.width) bg.drawImage(fx, 0, 0, cw, ch); } catch (_) {}
  try { const nv = $('cf-cvwrap').querySelector('.nv-cvh'); if (nv && nv.width) bg.drawImage(nv, 0, 0, cw, ch); } catch (_) {}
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
  const rr0 = sig.length ? Math.abs(sig[0].pT - sig[0].pe) / (Math.abs(sig[0].pe - sig[0].pS) || 1) : 2, rrTxt = '1 : ' + (Math.round(rr0 * 2) / 2).toString();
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
