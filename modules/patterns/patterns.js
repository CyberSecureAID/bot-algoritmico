/* patterns.js · Pattern Hunter — sección de Análisis.
 *
 * Detecta y DIBUJA en vivo las FIGURAS de precio (hombro-cabeza-hombro y su invertido, dobles, triángulos,
 * cuñas, banderas, banderines y rectángulo) sobre la gráfica, en el presente (en formación) y en el pasado.
 * NO patrones de vela japonesa. Galería con todas las figuras: el usuario activa/desactiva la que quiere cazar.
 *
 * REUTILIZA lo ya aprobado, sin reinventar: lightweight-charts local, cruceta UNIFORME, selector de pares
 * compartido (solo cripto con liquidez), barra de dibujo compartida (con su papelera arreglada), stream de
 * velas en vivo de Trading Demo, posiciones/Spot por orden.js, y export con logo + marca (estilo Chart Signal).
 * Lo propio del módulo: el motor de detección (deteccion.js), la capa de dibujo de patrones y la galería.
 */
import { pintarCruceta } from '../../assets/js/niveles/cruceta.js?v=1';
import { abrirSelectorPares, pintarLogoPar, parDe, cerrarSelector } from '../../assets/js/niveles/selector-pares.js?v=2';
import { montarBarra } from '../../assets/js/niveles/barra.js?v=33';
import { guardarDib, cargarDib } from '../../assets/js/niveles/dibujo.js?v=13';
import { streamVelas, logos as cargarLogos } from '../trading-demo/datos.js?v=3';
import { PATRONES, POR_ID, detectar, tendencia } from './deteccion.js?v=3';

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const LOGO = new URL('../../assets/img/cco-full.webp', import.meta.url).href;
const BRAND = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const AVATAR = new URL('../../assets/img/jesus-avatar.webp', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;
const BRAND_IMG = new Image(); BRAND_IMG.src = BRAND;

const TFS = [
  { id: '5m', n: '5m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' }, { id: '1h', n: '1H' },
  { id: '2h', n: '2H' }, { id: '4h', n: '4H' }, { id: '6h', n: '6H' }, { id: '12h', n: '12H' },
  { id: '1d', n: '1D' }, { id: '1w', n: '1W' }
];
const BTC = { id: 'BTC', s: 'BTCUSDT', n: 'Bitcoin', grupo: 'cripto', ico: '', cg: 'bitcoin' };
const MIRROR = 'https://api.binance.com/api/v3';

const S = {
  activo: Object.assign({}, BTC), tf: '15m', velas: [], chart: null, serie: null, LC: null, barra: null,
  pats: [], activos: new Set(PATRONES.map((p) => p.id)), sel: null, lang: 'en', logos: {},
  _cursor: null, _raf: null, _gen: 0, _vistaSet: false, _histLoading: false, _hayMas: true, _stream: null, _streamKey: '',
  _eDispC: null, _eDispH: null, _eDispL: null, _eTarget: null, _eRaf: null, _loadGen: 0, _redrawT: 0
};

/* ════════════ estilos (misma paleta y fuentes que el resto: Jakarta + Chakra) ════════════ */
function estilos() {
  if ($('ph-css')) return;
  if (!document.getElementById('ph-font')) { const l = document.createElement('link'); l.id = 'ph-font'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=IBM+Plex+Mono:wght@400;500;600;700&display=swap'; document.head.appendChild(l); }
  const s = document.createElement('style'); s.id = 'ph-css';
  s.textContent = `
  #ph-overlay{position:fixed;inset:0;z-index:4000;background:#05070a;color:#e8ecf1;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  .ph-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #1b222c;flex:0 0 auto;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}
  .ph-top::-webkit-scrollbar{display:none}
  .ph-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 13px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;font:700 13px 'Plus Jakarta Sans',sans-serif;cursor:pointer;flex:0 0 auto}
  .ph-back:hover{color:#E8B84B;border-color:#C9A84B}
  .ph-sep{width:1px;height:22px;background:#232c38;flex:0 0 auto}
  .ph-sel{display:inline-flex;align-items:center;gap:8px;height:34px;padding:0 11px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#eaf0f6;font:700 13px 'Plus Jakarta Sans',sans-serif;cursor:pointer;white-space:nowrap;flex:0 0 auto}
  .ph-sel:hover{border-color:#C9A84B}
  .ph-logo{width:22px;height:22px;border-radius:50%;background:#1c2530 center/contain no-repeat;display:inline-block;flex:0 0 auto;font-size:11px;line-height:22px;text-align:center;color:#cfd8e3}
  .ph-logo.con{color:transparent}
  .ph-chev{opacity:.7;display:inline-flex}
  .ph-title{display:inline-flex;align-items:baseline;gap:8px;flex:0 0 auto}
  .ph-title b{font:800 17px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;letter-spacing:.03em}
  .ph-title span{font:600 11px 'IBM Plex Mono',monospace;color:#7d8794}
  .ph-px{display:inline-flex;align-items:baseline;gap:8px;flex:0 0 auto;margin-left:2px}
  .ph-px b{font:800 16px 'IBM Plex Mono',monospace;color:#eef4fb}
  .ph-px i{font:700 12px 'IBM Plex Mono',monospace;font-style:normal}
  .ph-up{color:#2ee86a}.ph-dn{color:#ff5b6e}
  .ph-spacer{flex:1 1 auto}
  .ph-ico{width:34px;height:34px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}
  .ph-ico:hover{color:#fff;border-color:#C9A84B}
  .ph-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .ph-anbtn{border-radius:50%;overflow:hidden;padding:0}.ph-anbtn img{width:100%;height:100%;object-fit:cover;border-radius:50%}
  .ph-stage{flex:1 1 auto;display:flex;min-height:0}
  .ph-main{flex:1 1 auto;min-width:0;position:relative;display:flex;flex-direction:column}
  .ph-cvwrap{flex:1 1 auto;min-height:0;position:relative}
  .ph-cv{position:absolute;inset:0}
  .ph-fx,.ph-cross{position:absolute;inset:0;pointer-events:none}
  .ph-spin{position:absolute;inset:0;display:none;place-items:center;z-index:5;background:rgba(5,7,10,.4)}
  .ph-spin i{width:34px;height:34px;border-radius:50%;border:3px solid #2b3139;border-top-color:#E8B84B;animation:phsp 1s linear infinite;display:block}
  @keyframes phsp{to{transform:rotate(1turn)}}
  .ph-hist{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:6;background:rgba(13,17,24,.9);border:1px solid #2b3139;border-radius:999px;padding:5px 12px;font:600 11px 'Plus Jakarta Sans';color:#cdd7e2;display:none}
  .ph-wm{position:absolute;left:56px;bottom:30px;z-index:1;opacity:.72;pointer-events:none}.ph-wm img{height:40px;width:auto;display:block;filter:drop-shadow(0 2px 6px rgba(0,0,0,.85))}
  .ph-goright{position:absolute;right:12px;bottom:30px;z-index:7;width:30px;height:30px;border-radius:50%;border:1px solid #2b3139;background:rgba(13,17,24,.92);color:#aeb9c6;cursor:pointer;display:none;place-items:center}
  .ph-goright:hover{color:#E8B84B;border-color:rgba(232,184,75,.55)}.ph-goright svg{width:15px;height:15px}
  /* galería (panel flotante anclado al botón) */
  .ph-gal{position:fixed;width:288px;max-height:min(72vh,560px);z-index:4200;background:#0d1117;border:1px solid #2b3139;border-radius:13px;box-shadow:0 20px 46px rgba(0,0,0,.6);display:none;flex-direction:column;overflow:hidden}
  .ph-gal.on{display:flex}
  .ph-gal-h{display:flex;align-items:center;gap:8px;padding:12px 13px;border-bottom:1px solid #1b222c}
  .ph-gal-h b{font:800 15px 'Chakra Petch',sans-serif;color:#eef4fb;flex:1}
  .ph-gal-x{width:28px;height:28px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;cursor:pointer}
  .ph-gal-act{display:flex;gap:6px;padding:9px 13px;border-bottom:1px solid #1b222c}
  .ph-gal-act button{flex:1;height:30px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;font:700 11px 'Plus Jakarta Sans';cursor:pointer}
  .ph-gal-act button:hover{color:#eaf0f6;border-color:#3a4654}
  .ph-gal-list{flex:1 1 auto;overflow:auto;padding:8px;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .ph-gal-list::-webkit-scrollbar{width:8px}.ph-gal-list::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .ph-gcat{font:700 10px 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase;color:#6b7580;margin:10px 6px 5px}
  .ph-card{display:flex;align-items:center;gap:9px;padding:7px;border-radius:9px;border:1px solid #1b222c;background:#0d1117;margin-bottom:6px;cursor:pointer}
  .ph-card:hover{border-color:#3a4654}
  .ph-card.sel{border-color:#C9A84B;background:#15130a}
  .ph-card.off{opacity:.4}
  .ph-card canvas{width:52px;height:38px;flex:0 0 auto;border-radius:6px;background:#06080b}
  .ph-card .ph-cinfo{flex:1;min-width:0}
  .ph-card .ph-cname{font:700 12.5px 'Plus Jakarta Sans';color:#eef4fb;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .ph-card .ph-ctag{font:600 10px 'IBM Plex Mono',monospace;margin-top:1px}
  .ph-dot{width:16px;height:16px;border-radius:5px;border:1px solid #2b3139;flex:0 0 auto;display:grid;place-items:center;color:#06110b}
  .ph-dot.on{background:#E8B84B;border-color:#c79426}
  /* analista (panel derecho) */
  .ph-side{flex:0 0 auto;width:264px;border-left:1px solid #1b222c;display:flex;flex-direction:column;min-height:0}
  .ph-an-top{display:flex;align-items:center;gap:10px;padding:14px 14px 8px}
  .ph-an-top img{width:42px;height:42px;border-radius:50%;object-fit:cover;border:1px solid #2b3139}
  .ph-an-top b{font:800 15px 'Chakra Petch',sans-serif;color:#eef4fb;display:block}
  .ph-an-top span{font:600 11px 'Plus Jakarta Sans';color:#7d8794}
  .ph-an-id{flex:1 1 auto;min-width:0}
  .ph-lang{flex:0 0 auto;width:40px;height:28px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#E8B84B;font:800 12px 'Chakra Petch',sans-serif;cursor:pointer}
  .ph-an-text{padding:4px 14px 14px;font:500 13px 'Plus Jakarta Sans';line-height:1.5;color:#c4ccd4;overflow:auto;flex:1 1 auto;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .ph-an-text::-webkit-scrollbar{width:8px}.ph-an-text::-webkit-scrollbar-thumb{background:rgba(232,184,75,.45);border-radius:5px;border:2px solid transparent;background-clip:padding-box}
  .ph-an-text p{margin:0 0 10px}
  .ph-an-h{font:700 11px 'Chakra Petch',sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#E8B84B;margin:4px 0 5px}
  .ph-an-kv{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid #12171f;font:600 12px 'IBM Plex Mono',monospace}
  .ph-an-kv span{color:#8b96a3}.ph-an-kv b{color:#eef4fb}
  .ph-an-dis{padding:8px 14px 14px;font:600 10px 'Plus Jakarta Sans';color:#6b7580;border-top:1px solid #1b222c}
  .ph-menu-wrap{position:fixed;z-index:4200;background:#0d1117;border:1px solid #2b3139;border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.55);padding:7px}
  .ph-menu{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;min-width:210px}
  .ph-mi{height:30px;border-radius:7px;border:1px solid #232c38;background:#12161c;color:#aeb9c6;font:700 12px 'IBM Plex Mono',monospace;cursor:pointer;padding:0 10px}
  .ph-mi:hover{border-color:#3a4654;color:#eaf0f6}.ph-mi.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:#c79426}
  .ph-discov{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;padding:18px;box-sizing:border-box;background:rgba(6,8,11,.8);backdrop-filter:blur(3px);opacity:0;transition:opacity .3s}
  .ph-discov.on{opacity:1}
  .ph-disc-card{width:min(560px,100%);max-height:calc(100dvh - 36px);overflow:auto;box-sizing:border-box;padding:22px 24px;border-radius:16px;display:flow-root;background:linear-gradient(180deg,rgba(15,17,21,.99),rgba(9,10,13,.99));border:1px solid #5c4a1e;box-shadow:0 26px 70px rgba(0,0,0,.66),0 6px 0 #352810;color:#d4dae1;transform:translateY(14px);transition:transform .3s}
  .ph-discov.on .ph-disc-card{transform:none}
  .ph-disc-fl{float:right;width:120px;height:120px;margin:0 0 8px 18px;shape-outside:margin-box;pointer-events:none}.ph-disc-fl img{width:100%;height:auto;display:block;filter:drop-shadow(0 6px 15px rgba(0,0,0,.55))}
  .ph-disc-h{font:700 16px 'Chakra Petch',system-ui,sans-serif;color:#E8B84B;margin:0 0 10px}
  .ph-disc-card p{font-size:12.7px;line-height:1.6;color:#c4ccd4;margin:0 0 9px}
  .ph-disc-chk{display:flex;align-items:flex-start;gap:10px;clear:both;margin:12px 0 0;cursor:pointer;font-size:12.3px;line-height:1.5;color:#d4dae1}
  .ph-disc-chk input{flex:none;width:19px;height:19px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer}
  .ph-disc-ok{clear:both;display:block;width:100%;margin-top:16px;height:46px;border:1px solid #C9A84B;border-radius:12px;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font:800 14px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}
  .ph-disc-ok:disabled{opacity:.45;cursor:not-allowed}
  .ph-modal{position:fixed;inset:0;z-index:10050;background:rgba(3,5,8,.72);display:flex;align-items:center;justify-content:center;padding:18px}
  .ph-modal-box{width:min(600px,100%);max-height:86vh;overflow:auto;background:#0b0f15;border:1px solid #2b3139;border-radius:16px;box-shadow:0 30px 70px rgba(0,0,0,.6);scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .ph-modal-h{display:flex;align-items:center;gap:10px;padding:15px 18px;border-bottom:1px solid #1b222c;position:sticky;top:0;background:#0b0f15}
  .ph-modal-h b{font:800 17px 'Chakra Petch',sans-serif;color:#E8B84B;flex:1}
  .ph-modal-x{width:30px;height:30px;border-radius:8px;border:1px solid #2b3139;background:#12161c;color:#cdd7e2;cursor:pointer}
  .ph-modal-b{padding:16px 18px;color:#c4ccd4;font:500 13.5px 'Plus Jakarta Sans';line-height:1.55}
  .ph-modal-b h4{margin:14px 0 7px;font:800 12px 'Chakra Petch',sans-serif;color:#eef4fb;letter-spacing:.04em;text-transform:uppercase}
  .ph-modal-b p{margin:0 0 10px}
  .ph-modal-dis{margin-top:14px;padding:10px 12px;border-radius:9px;background:rgba(255,176,32,.08);border:1px solid rgba(255,176,32,.3);color:#ffd79a;font:600 12px 'Plus Jakarta Sans';line-height:1.5}
  @media(max-width:900px){.ph-side{display:none}}
  `;
  document.head.appendChild(s);
}
const CHEV = '<svg class="ph-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';
const IC = {
  back: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  help: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg>',
  exp: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>',
  gal: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="7" height="7" rx="1"/><rect x="14" y="4" width="7" height="7" rx="1"/><rect x="3" y="15" width="7" height="5" rx="1"/><rect x="14" y="15" width="7" height="5" rx="1"/></svg>',
  go: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5l7 7-7 7"/><path d="M4 12h16"/></svg>'
};

/* ════════════ apertura ════════════ */
export async function abrirPatternHunter(opts) {
  if ($('ph-overlay')) return;
  if (opts && opts.par) { const q = parDe(String(opts.par).toUpperCase().replace(/USDT$/, '')); if (q && q.s) S.activo = { id: q.id, s: q.s, n: q.n, grupo: 'cripto', ico: q.ico || '', cg: q.cg || '' }; }
  if (opts && opts.tf && TFS.some((t) => t.id === opts.tf)) S.tf = opts.tf;
  estilos();
  const ov = document.createElement('div'); ov.id = 'ph-overlay';
  ov.innerHTML = `
    <div class="ph-top">
      <button class="ph-back" id="ph-back">${IC.back}Back</button>
      <button class="ph-ico" id="ph-help" title="How it works">${IC.help}</button>
      <div class="ph-sep"></div>
      <button class="ph-sel" id="ph-parsel"><span class="ph-logo" id="ph-parlogo"></span><b id="ph-parid">BTC</b>${CHEV}</button>
      <button class="ph-sel" id="ph-tfsel"><b id="ph-tfn">15m</b>${CHEV}</button>
      <button class="ph-ico" id="ph-galbtn" title="Pattern library">${IC.gal}</button>
      <div class="ph-px"><b id="ph-mark">—</b><i id="ph-chg"></i></div>
      <div class="ph-spacer"></div>
      <button class="ph-ico ph-anbtn on" id="ph-anbtn" title="Analyst"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"></button>
      <button class="ph-ico" id="ph-exp" title="Export image">${IC.exp}</button>
    </div>
    <div class="ph-stage">
      <div class="ph-main">
        <div class="ph-cvwrap" id="ph-cvwrap">
          <div class="ph-cv" id="ph-cv"></div>
          <canvas class="ph-fx" id="ph-fx"></canvas>
          <canvas class="ph-cross" id="ph-cross"></canvas>
          <div class="ph-spin" id="ph-spin"><i></i></div>
          <div class="ph-hist" id="ph-hist">Loading history…</div>
          <div class="ph-wm"><img src="${LOGO}" alt=""></div>
          <button class="ph-goright" id="ph-goright" title="Go to current price">${IC.go}</button>
          <aside class="ph-gal" id="ph-gal"></aside>
        </div>
      </div>
      <aside class="ph-side" id="ph-side">
        <div class="ph-an-top"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"><div class="ph-an-id"><b>Jesús</b><span id="ph-an-sub">Pattern specialist · not financial advice</span></div><button class="ph-lang" id="ph-lang">ES</button></div>
        <div class="ph-an-text" id="ph-an-text"></div>
        <div class="ph-an-dis" id="ph-an-dis">This is not financial advice. Patterns are probabilities, never a promise of any result.</div>
      </aside>
    </div>`;
  document.body.appendChild(ov);
  $('ph-back').onclick = cerrar;
  $('ph-help').onclick = (e) => { e.stopPropagation(); comoFunciona(); };
  $('ph-parsel').onclick = (e) => { e.stopPropagation(); if (document.querySelector('.psel-menu')) { cerrarSelector(); return; } abrirSelectorPares($('ph-parsel'), { actual: S.activo.id, soloCripto: true, alSeleccionar: (id, p) => { S.activo = { id: p.id, s: p.s, n: p.n, grupo: 'cripto', ico: p.ico || '', cg: p.cg || '' }; S._hayMas = true; S._vistaSet = false; pintarPar(); cargar(); } }); };
  $('ph-tfsel').onclick = (e) => { e.stopPropagation(); if (_menu) { cerrarMenu(); return; } menuTf($('ph-tfsel')); };
  $('ph-galbtn').onclick = (e) => { e.stopPropagation(); toggleGaleria(); };
  $('ph-exp').onclick = exportar;
  $('ph-goright').onclick = () => irAlPresente();
  $('ph-anbtn').onclick = () => { const sd = $('ph-side'); if (sd) sd.style.display = sd.style.display === 'none' ? '' : 'none'; };
  $('ph-lang').onclick = (e) => { e.stopPropagation(); S.lang = S.lang === 'en' ? 'es' : 'en'; renderGaleria(); renderAnalista(); pintarTf(); $('ph-lang').textContent = S.lang === 'es' ? 'EN' : 'ES'; };
  pintarPar(); pintarTf(); construirGaleria();
  try { cargarLogos().then((g) => { S.logos = g || {}; pintarPar(); renderGaleria(); }).catch(() => {}); } catch (_) {}
  cursorTracking();
  await cargar();
  if (!discOK()) mostrarDisc();
}
function cerrar() {
  S._gen++; try { if (S._stream) S._stream.cerrar(); } catch (_) {} S._stream = null; S._streamKey = '';
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { if (S.chart) S.chart.remove(); } catch (_) {} S.chart = null; S.serie = null;
  cerrarMenu(); const m = $('ph-modal'); if (m) m.remove();
  const ov = $('ph-overlay'); if (ov) ov.remove();
}

/* ════════════ par / tf ════════════ */
function pintarPar() {
  const id = $('ph-parid'); if (id) id.textContent = S.activo.id;
  const lg = $('ph-parlogo'); if (lg) { const url = S.activo.cg && S.logos[S.activo.cg]; if (url) { lg.style.backgroundImage = `url(${url})`; lg.classList.add('con'); lg.textContent = ''; } else { lg.style.backgroundImage = ''; lg.classList.remove('con'); lg.textContent = (S.activo.id || '?')[0]; } }
}
function pintarTf() { const a = $('ph-tfn'); if (a) a.textContent = (TFS.find((t) => t.id === S.tf) || TFS[1]).n; }
let _menu = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } document.removeEventListener('click', cerrarMenu); }
function menuTf(ancla) {
  cerrarMenu(); const m = document.createElement('div'); m.className = 'ph-menu-wrap'; _menu = m;
  m.innerHTML = `<div class="ph-menu">${TFS.map((t) => `<button class="ph-mi ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('')}</div>`;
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
  const gen = (S._loadGen = (S._loadGen | 0) + 1); const sp = $('ph-spin'); if (sp) sp.style.display = 'grid';
  try {
    await lib(); const v = await klines(S.activo.s, S.tf, null, 1000);
    if (gen !== S._loadGen) return;
    if (!v || v.length < 10) { if (sp) sp.style.display = 'none'; return; }
    S.velas = v; S._hayMas = v.length >= 1000;
    try { cargarDib('patterns|' + S.activo.id); } catch (_) {}
    pintarChart(); conectarStream(); recalcular(); renderAnalista();
  } catch (_) {}
  if (gen === S._loadGen && sp) sp.style.display = 'none';
}
function conectarStream() {
  const key = S.activo.s + '|' + S.tf; if (S._stream && S._streamKey === key) return;
  if (S._stream) { try { S._stream.cerrar(); } catch (_) {} S._stream = null; }
  S._streamKey = key;
  try { S._stream = streamVelas(S.activo.s, S.tf, (k) => onKline(k)); } catch (_) { S._stream = null; }
}

/* ════════════ gráfica ════════════ */
function pintarChart() {
  const LC = window.LightweightCharts, cv = $('ph-cv'); if (!LC || !cv || !S.velas.length) return;
  try { if (S.chart) S.chart.remove(); } catch (_) {}
  S.chart = null; S.serie = null; S.LC = LC;
  const chart = LC.createChart(cv, {
    autoSize: true, localization: { locale: 'en', priceFormatter: (p) => fmtP(+p) },
    layout: { background: { color: 'transparent' }, textColor: '#7d8794', fontFamily: '"Chakra Petch", ui-monospace, monospace', attributionLogo: false },
    grid: { vertLines: { color: 'rgba(35,43,53,.4)' }, horzLines: { color: 'rgba(35,43,53,.4)' } },
    rightPriceScale: { borderColor: '#232b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#232b35', timeVisible: true, secondsVisible: false, barSpacing: 8, rightOffset: 8, minBarSpacing: 0.5 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }
  });
  S.chart = chart;
  const vela = chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e' });
  vela.setData(S.velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
  S.serie = vela;
  try { aplicarPrecision(S.velas); } catch (_) {}
  const V = S.velas, ts = chart.timeScale();
  try { if (!S._vistaSet) { ts.setVisibleLogicalRange({ from: Math.max(0, V.length - 150), to: V.length + 8 }); S._vistaSet = true; } } catch (_) {}
  try { ts.subscribeVisibleLogicalRangeChange(onRango); } catch (_) {}
  try { S.barra = montarBarra($('ph-cvwrap')); } catch (_) { S.barra = null; }
  conectarOrdenes();
  if (!S._raf) loop();
}
function aplicarPrecision(v) { if (!v || !v.length || !S.serie) return; const a = Math.abs(v[v.length - 1].close); const p = a >= 1000 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : 8; try { S.serie.applyOptions({ priceFormat: { type: 'price', precision: p, minMove: Math.pow(10, -p) } }); } catch (_) {} }
function fmtP(p) { if (!isFinite(p)) return ''; const a = Math.abs(p); const d = a >= 1000 ? 2 : a >= 1 ? 2 : a >= 0.1 ? 4 : a >= 0.001 ? 6 : 8; return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); }

/* historial perezoso: al acercarse al borde izquierdo, antepone un lote REAL más viejo */
function onRango(r) {
  const gr = $('ph-goright'); if (gr && S.chart) { try { const vr = S.chart.timeScale().getVisibleLogicalRange(); gr.style.display = (vr && vr.to < S.velas.length - 2) ? 'grid' : 'none'; } catch (_) {} }
  if (!r || r.from > 12 || S._histLoading || !S._hayMas || !S.velas.length) return;
  S._histLoading = true; const hb = $('ph-hist'); if (hb) hb.style.display = 'block';
  const gen = S._loadGen, sym = S.activo.s, iv = S.tf, end = S.velas[0].time * 1000 - 1;
  klines(sym, iv, end, 1000).then((mas) => {
    if (gen !== S._loadGen) return;
    if (!mas || !mas.length) { S._hayMas = false; return; }
    const ts0 = new Set(S.velas.map((c) => c.time)); const nuevas = mas.filter((c) => !ts0.has(c.time));
    if (!nuevas.length) { S._hayMas = false; return; }
    let vis = null; try { vis = S.chart.timeScale().getVisibleRange(); } catch (_) {}
    S.velas = nuevas.concat(S.velas); if (mas.length < 1000) S._hayMas = false;
    try { S.serie.setData(S.velas.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }))); } catch (_) {}
    try { if (vis) S.chart.timeScale().setVisibleRange(vis); } catch (_) {}
    recalcular();
  }).catch(() => {}).finally(() => { if (gen === S._loadGen) { S._histLoading = false; const h = $('ph-hist'); if (h) h.style.display = 'none'; } });
}
function irAlPresente() { try { const ts = S.chart.timeScale(); ts.setVisibleLogicalRange({ from: Math.max(0, S.velas.length - 150), to: S.velas.length + 8 }); } catch (_) {} }

/* stream: vela en formación fluida */
function easeVela() {
  if (S._eRaf) return;
  const paso = () => {
    S._eRaf = null; const c = S._eTarget; if (!c || !S.serie) return; const k = 0.25;
    S._eDispC += (c.close - S._eDispC) * k; S._eDispH += (c.high - S._eDispH) * k; S._eDispL += (c.low - S._eDispL) * k;
    const h = Math.max(S._eDispH, c.open, S._eDispC), l = Math.min(S._eDispL, c.open, S._eDispC);
    try { S.serie.update({ time: c.time, open: c.open, high: h, low: l, close: S._eDispC }); } catch (_) {}
    const rng = Math.abs(c.high - c.low) || Math.abs(c.close) * 1e-4 || 1;
    if ((Math.abs(c.close - S._eDispC) + Math.abs(c.high - S._eDispH) + Math.abs(c.low - S._eDispL)) / rng > 1.5e-3) S._eRaf = requestAnimationFrame(paso);
    else { S._eDispC = c.close; S._eDispH = c.high; S._eDispL = c.low; try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {} }
  };
  S._eRaf = requestAnimationFrame(paso);
}
function onKline(k) {
  if (!S.serie) return; const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +k.v }; if (!(c.close > 0)) return;
  const last = S.velas[S.velas.length - 1]; let nueva = false;
  if (last && c.time === last.time) S.velas[S.velas.length - 1] = c;
  else if (!last || c.time > last.time) { S.velas.push(c); nueva = true; if (S.velas.length > 3000) S.velas.shift(); } else return;
  if (nueva) { S._eDispC = c.open; S._eDispH = c.open; S._eDispL = c.open; } else if (S._eDispC == null) { S._eDispC = c.close; S._eDispH = c.high; S._eDispL = c.low; }
  S._eTarget = c; easeVela();
  const m = $('ph-mark'); if (m) m.textContent = fmtP(c.close);
  if (k.x === true) { recalcular(); renderAnalista(); }               // al cerrar vela: re-detecta
  else if (Date.now() - S._redrawT > 1200) { S._redrawT = Date.now(); recalcular(true); }   // "en formación": re-chequea sin saturar
}

/* ════════════ detección + dibujo ════════════ */
function recalcular(soloUltimo) {
  if (!S.velas.length) { S.pats = []; return; }
  try { S.pats = detectar(S.velas, { activos: S.activos.size === PATRONES.length ? null : S.activos, desde: soloUltimo ? S.velas.length - 60 : 0 }); } catch (_) { S.pats = soloUltimo ? S.pats : []; }
}
function colorDir(d) { return d === 'bull' ? '#2ee86a' : d === 'bear' ? '#ff5b6e' : '#E8B84B'; }
/* Dibuja SOLO figuras, con su propia geometría (hombros, líneas del triángulo, canal de la bandera, mástil).
   Nada de líneas horizontales punteadas de soporte/resistencia ni de objetivo: eso vive en el analista. */
function pintarPatrones(g, W, H) {
  if (!S.serie || !S.chart || !S.velas.length) return;
  const ts = S.chart.timeScale(), n = S.velas.length;
  const X = (i) => { const c = S.velas[i]; if (!c) return null; try { const x = ts.timeToCoordinate(c.time); return (x == null || !isFinite(x)) ? null : x; } catch (_) { return null; } };
  const Y = (p) => { try { const y = S.serie.priceToCoordinate(p); return (y == null || !isFinite(y)) ? null : y; } catch (_) { return null; } };
  let vr = null; try { vr = ts.getVisibleLogicalRange(); } catch (_) {}
  const act = S.activos.size === PATRONES.length ? null : S.activos;
  const vis = S.pats.filter((pt) => (!act || act.has(pt.id)) && (!vr || (pt.i1 >= vr.from - 2 && pt.i0 <= vr.to + 2)));
  const puestas = []; let presup = 16;
  const choca = (x, y, w) => puestas.some((r) => !(x + w < r.x || x > r.x + r.w || y + 15 < r.y || y > r.y + 15));
  const ponEtiqueta = (cx, y, txt, col) => { if (presup <= 0) return; g.save(); g.font = "700 10px 'Plus Jakarta Sans', ui-monospace, monospace"; const w = g.measureText(txt).width + 12; const x = Math.max(2, Math.min(W - w - 2, cx - w / 2)); g.restore(); if (choca(x, y - 13, w)) return; puestas.push({ x, y: y - 13, w }); presup--; etiqueta(g, x + w / 2, y, txt, col); };
  const poli = (pts) => { g.beginPath(); let first = true; for (const q of pts) { const x = X(q.i), y = Y(q.p); if (x == null || y == null) continue; if (first) { g.moveTo(x, y); first = false; } else g.lineTo(x, y); } if (!first) g.stroke(); };
  for (const pt of vis) {
    const col = colorDir(pt.dirFinal || pt.dir), formando = pt.i1 >= n - 2;
    g.save(); g.lineWidth = formando ? 1.4 : 1.9; g.strokeStyle = col; g.globalAlpha = formando ? 0.72 : 1; g.lineJoin = 'round'; if (formando) g.setLineDash([5, 4]);
    if (pt.forma) poli(pt.forma);                         // HCH y dobles: la forma en zig-zag
    if (pt.cuello) { g.save(); g.lineWidth = 1.4; poli(pt.cuello); g.restore(); }   // cuello del HCH (segmento, no horizontal infinita)
    if (pt.mastil) { g.save(); g.lineWidth = 2.4; g.globalAlpha *= 0.9; poli(pt.mastil); g.restore(); }   // mástil de bandera/banderín
    if (pt.sup) linea2(g, X, Y, pt.sup);                  // triángulos, cuñas, rectángulo, canal de bandera
    if (pt.inf) linea2(g, X, Y, pt.inf);
    g.restore();
    const xm = X(Math.round((pt.i0 + pt.i1) / 2)), top = Y(maxHi(pt.i0, pt.i1));
    if (xm != null && top != null) ponEtiqueta(xm, top - 12, (pt.dirFinal === 'bear' ? '▼ ' : pt.dirFinal === 'bull' ? '▲ ' : '◆ ') + nombre(pt.id) + '  ' + (pt.prob || '') + '%', col);
  }
}
function maxHi(a, b) { let m = -Infinity; for (let i = Math.max(0, a); i <= Math.min(S.velas.length - 1, b); i++) m = Math.max(m, S.velas[i].high); return m; }
function linea2(g, X, Y, par) { const a = par[0], b = par[1]; const xa = X(a.i), ya = Y(a.p), xb = X(b.i), yb = Y(b.p); if (xa == null || ya == null || xb == null || yb == null) return; g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke(); }
function redondea(g, x, y, w, h, r) { r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function etiqueta(g, cx, y, txt, col) { g.save(); g.font = "700 10px 'Plus Jakarta Sans', ui-monospace, monospace"; const w = g.measureText(txt).width + 12; const x = Math.max(2, cx - w / 2); g.globalAlpha = 1; g.fillStyle = 'rgba(6,8,11,.86)'; redondea(g, x, y - 13, w, 16, 5); g.fill(); g.strokeStyle = col; g.lineWidth = 1; g.setLineDash([]); g.stroke(); g.fillStyle = col; g.textAlign = 'left'; g.fillText(txt, x + 6, y - 1.5); g.restore(); }
function nombre(id) { const m = POR_ID[id] || {}; return (S.lang === 'es' ? m.es : m.en) || id; }

/* ════════════ loop de render (fx + cruceta + órdenes) ════════════ */
function loop() {
  S._raf = requestAnimationFrame(loop);
  const fx = $('ph-fx'), wrap = $('ph-cvwrap'); if (!fx || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight; if (!W || !H) return;
  const d = Math.min(2, window.devicePixelRatio || 1);
  if (fx.width !== Math.round(W * d) || fx.height !== Math.round(H * d)) { fx.width = Math.round(W * d); fx.height = Math.round(H * d); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
  const g = fx.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  try { pintarPatrones(g, W, H); } catch (_) {}
  try { pintarOrdenes(g, W, H); } catch (_) {}
  dibujarCruz();
}
function dibujarCruz() {
  const cross = $('ph-cross'), wrap = $('ph-cvwrap'); if (!cross || !wrap || !S.chart || !S.serie) return;
  let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
  let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const H = wrap.clientHeight, W = wrap.clientWidth, ts = S.chart.timeScale();
  pintarCruceta(cross, wrap, { x1, y1: H - tsH, mDer: Math.max(44, W - x1), yTime: H - tsH,
    priceAt: (cy) => { try { const p = S.serie.coordinateToPrice(cy); return p == null ? null : p; } catch (_) { return null; } },
    timeAt: (cx) => { try { const lg = ts.coordinateToLogical(cx); if (lg == null) return null; const v = S.velas; const i = Math.max(0, Math.min(v.length - 1, Math.round(lg))); return v[i] ? v[i].time : null; } catch (_) { return null; } },
    fmt: fmtP, fmtFecha: (t) => new Date(t * 1000).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) }, S._cursor);
}
function cursorTracking() {
  const wrap = $('ph-cvwrap'); if (!wrap) return;
  wrap.addEventListener('mousemove', (e) => { const r = wrap.getBoundingClientRect(); S._cursor = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; });
}

/* Spot / posiciones por clic derecho (orden.js, el MISMO de las demás secciones) */
let _od = null, _zonasOd = [];
function conectarOrdenes() {
  const cv = $('ph-cvwrap'); if (!cv || cv.dataset.ordChart || cv.dataset.ordLoading) return; cv.dataset.ordLoading = '1';
  import(new URL('../../assets/js/orden.js?v=143', import.meta.url).href).then((od) => {
    _od = od;
    od.conectar({ canvas: cv, capturaDoc: true, precioEn: (yy) => { try { const p = S.serie && S.serie.coordinateToPrice(yy); return (p != null && isFinite(p) && p > 0) ? p : 0; } catch (_) { return 0; } }, precioActual: () => { const v = S.velas; return (v && v.length) ? v[v.length - 1].close : 0; }, par: () => S.activo.id, simbolo: () => S.activo.s, repintar: () => {} });
    od.clicCancelar(cv, () => _zonasOd, () => {});
    cv.dataset.ordChart = '1'; delete cv.dataset.ordLoading;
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

/* ════════════ galería de patrones (toggles) ════════════ */
function toggleGaleria() {
  const g = $('ph-gal'), btn = $('ph-galbtn'); if (!g || !btn) return;
  if (g.classList.contains('on')) { g.classList.remove('on'); return; }
  const r = btn.getBoundingClientRect(), w = 288; g.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px'; g.style.top = (r.bottom + 6) + 'px';
  g.classList.add('on');
}
function construirGaleria() {
  const g = $('ph-gal'); if (!g) return;
  g.innerHTML = `<div class="ph-gal-h"><b id="ph-gal-t">Patterns</b><button class="ph-gal-x" id="ph-gal-x">✕</button></div>
    <div class="ph-gal-act"><button id="ph-gal-all">All</button><button id="ph-gal-none">None</button></div>
    <div class="ph-gal-list" id="ph-gal-list"></div>`;
  $('ph-gal-x').onclick = toggleGaleria;
  $('ph-gal-all').onclick = () => { S.activos = new Set(PATRONES.map((p) => p.id)); recalcular(); renderGaleria(); };
  $('ph-gal-none').onclick = () => { S.activos = new Set(); recalcular(); renderGaleria(); };
  renderGaleria();
}
function renderGaleria() {
  const list = $('ph-gal-list'); if (!list) return; const es = S.lang === 'es';
  const t = $('ph-gal-t'); if (t) t.textContent = es ? 'Patrones' : 'Patterns';
  const grupos = [['reversion', es ? 'Reversión' : 'Reversal'], ['continuacion', es ? 'Continuación' : 'Continuation'], ['bilateral', es ? 'Bilaterales' : 'Bilateral']];
  let html = '';
  for (const [gr, tit] of grupos) {
    const lista = PATRONES.filter((x) => x.tipo === gr); if (!lista.length) continue;
    html += `<div class="ph-gcat">${tit}</div>`;
    for (const p of lista) {
      const on = S.activos.has(p.id), col = p.dir === 'bull' ? '#2ee86a' : p.dir === 'bear' ? '#ff5b6e' : '#E8B84B';
      const tag = (es ? ({ reversion: 'reversión', continuacion: 'continuación', bilateral: 'bilateral', indecision: 'indecisión' }[p.tipo]) : p.tipo) + ' · ' + (p.dir === 'bull' ? (es ? 'alcista' : 'bullish') : p.dir === 'bear' ? (es ? 'bajista' : 'bearish') : (es ? 'neutral' : 'neutral'));
      html += `<div class="ph-card ${on ? '' : 'off'} ${S.sel === p.id ? 'sel' : ''}" data-id="${p.id}"><canvas width="104" height="76" data-ill="${p.id}"></canvas><div class="ph-cinfo"><div class="ph-cname">${esc(es ? p.es : p.en)}</div><div class="ph-ctag" style="color:${col}">${esc(tag)}</div></div><div class="ph-dot ${on ? 'on' : ''}">${on ? '✓' : ''}</div></div>`;
    }
  }
  list.innerHTML = html;
  list.querySelectorAll('canvas[data-ill]').forEach((cv) => ilustrar(cv, cv.dataset.ill));
  list.querySelectorAll('.ph-card').forEach((cd) => {
    cd.onclick = (e) => {
      const id = cd.dataset.id;
      if (e.target.closest('.ph-dot')) { if (S.activos.has(id)) S.activos.delete(id); else S.activos.add(id); }
      else { S.sel = (S.sel === id) ? null : id; if (!S.activos.has(id)) S.activos.add(id); }
      recalcular(); renderGaleria(); renderAnalista();
    };
  });
}
/* ilustración esquemática de cada FIGURA en un mini-canvas */
function ilustrar(cv, id) {
  const g = cv.getContext('2d'), W = cv.width, H = cv.height; g.clearRect(0, 0, W, H); g.lineWidth = 2.2; g.lineCap = 'round'; g.lineJoin = 'round';
  const G = '#2ee86a', R = '#ff5b6e', Y = '#E8B84B';
  const fig = (pts, col, w) => { g.strokeStyle = col; g.lineWidth = w || 2.2; g.beginPath(); pts.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.stroke(); };
  switch (id) {
    case 'hs_top': fig([[8, 60], [22, 42], [32, 52], [52, 18], [72, 52], [82, 42], [96, 60]], R); fig([[22, 52], [82, 52]], '#8b96a3', 1.4); break;
    case 'hs_bottom': fig([[8, 16], [22, 34], [32, 24], [52, 58], [72, 24], [82, 34], [96, 16]], G); fig([[22, 24], [82, 24]], '#8b96a3', 1.4); break;
    case 'double_top': fig([[10, 60], [30, 22], [52, 44], [74, 22], [94, 60]], R); break;
    case 'double_bottom': fig([[10, 16], [30, 54], [52, 32], [74, 54], [94, 16]], G); break;
    case 'wedge_rising': fig([[12, 46], [92, 12]], R); fig([[12, 62], [92, 22]], R); break;
    case 'wedge_falling': fig([[12, 12], [92, 46]], G); fig([[12, 22], [92, 62]], G); break;
    case 'flag_bull': fig([[14, 66], [30, 16]], G, 3); fig([[34, 22], [84, 40]], G); fig([[40, 40], [90, 58]], G); break;
    case 'flag_bear': fig([[14, 10], [30, 60]], R, 3); fig([[34, 54], [84, 36]], R); fig([[40, 36], [90, 18]], R); break;
    case 'pennant_bull': fig([[14, 66], [32, 14]], G, 3); fig([[36, 22], [90, 38]], G); fig([[36, 54], [90, 38]], G); break;
    case 'pennant_bear': fig([[14, 10], [32, 62]], R, 3); fig([[36, 54], [90, 38]], R); fig([[36, 22], [90, 38]], R); break;
    case 'tri_asc': fig([[12, 20], [92, 20]], G); fig([[12, 62], [92, 26]], G); break;
    case 'tri_desc': fig([[12, 56], [92, 56]], R); fig([[12, 14], [92, 50]], R); break;
    case 'tri_sym': fig([[12, 14], [92, 38]], Y); fig([[12, 62], [92, 38]], Y); break;
    case 'rectangle': fig([[12, 20], [92, 20]], Y); fig([[12, 56], [92, 56]], Y); fig([[12, 20], [12, 56]], Y, 1.2); fig([[92, 20], [92, 56]], Y, 1.2); break;
    default: g.strokeStyle = Y; g.strokeRect(20, 20, 64, 36);
  }
}

/* ════════════ analista ════════════ */
/* Gatillo concreto por figura: cuándo se confirma y hacia dónde. */
const TRIG = {
  hs_top: { en: 'Short when a candle CLOSES below the neckline. Stop above the right shoulder.', es: 'Corto cuando una vela CIERRA bajo el cuello. Stop encima del hombro derecho.' },
  hs_bottom: { en: 'Long when a candle CLOSES above the neckline. Stop below the right shoulder.', es: 'Largo cuando una vela CIERRA sobre el cuello. Stop debajo del hombro derecho.' },
  double_top: { en: 'Short when price closes below the valley between the two tops. Stop above the tops.', es: 'Corto cuando el precio cierra bajo el valle entre los dos techos. Stop encima de los techos.' },
  double_bottom: { en: 'Long when price closes above the peak between the two bottoms. Stop below the bottoms.', es: 'Largo cuando el precio cierra sobre el pico entre los dos pisos. Stop debajo de los pisos.' },
  wedge_rising: { en: 'Bearish: short on the break of the lower line. Stop above the last high.', es: 'Bajista: corto en la ruptura de la línea inferior. Stop sobre el último máximo.' },
  wedge_falling: { en: 'Bullish: long on the break of the upper line. Stop below the last low.', es: 'Alcista: largo en la ruptura de la línea superior. Stop bajo el último mínimo.' },
  flag_bull: { en: 'Continuation up: long on the break of the flag’s upper line, with the pole. Stop below the flag.', es: 'Continuación al alza: largo en la ruptura de la línea superior de la bandera, a favor del mástil. Stop bajo la bandera.' },
  flag_bear: { en: 'Continuation down: short on the break of the flag’s lower line, with the pole. Stop above the flag.', es: 'Continuación a la baja: corto en la ruptura de la línea inferior de la bandera, a favor del mástil. Stop sobre la bandera.' },
  pennant_bull: { en: 'Continuation up: long on the break above the pennant, with the pole. Stop below it.', es: 'Continuación al alza: largo en la ruptura por arriba del banderín, a favor del mástil. Stop debajo.' },
  pennant_bear: { en: 'Continuation down: short on the break below the pennant, with the pole. Stop above it.', es: 'Continuación a la baja: corto en la ruptura por abajo del banderín, a favor del mástil. Stop encima.' },
  tri_asc: { en: 'Long on the break above the flat top. Stop below the rising lows.', es: 'Largo en la ruptura del techo plano. Stop bajo los mínimos ascendentes.' },
  tri_desc: { en: 'Short on the break below the flat bottom. Stop above the falling highs.', es: 'Corto en la ruptura del piso plano. Stop sobre los máximos descendentes.' },
  tri_sym: { en: 'Bilateral: trade the CONFIRMED break of either line, usually with the higher trend.', es: 'Bilateral: opera la ruptura CONFIRMADA de cualquier línea, normalmente a favor de la tendencia mayor.' },
  rectangle: { en: 'Bilateral: trade the CONFIRMED break of the range, usually with the higher trend.', es: 'Bilateral: opera la ruptura CONFIRMADA del rango, normalmente a favor de la tendencia mayor.' }
};
function renderAnalista() {
  const t = $('ph-an-text'); if (!t) return; const es = S.lang === 'es';
  const sub = $('ph-an-sub'); if (sub) sub.textContent = es ? 'Especialista en patrones · no es asesoría' : 'Pattern specialist · not financial advice';
  const dis = $('ph-an-dis'); if (dis) dis.textContent = es ? 'Esto no es asesoría financiera. Los patrones son probabilidades, nunca una promesa de resultado.' : 'This is not financial advice. Patterns are probabilities, never a promise of any result.';
  // figura a explicar: la seleccionada en la biblioteca, o la más reciente detectada en la vista
  let pat = null; if (S.sel) pat = [...S.pats].reverse().find((p) => p.id === S.sel) || null;
  if (!pat && S.pats.length) pat = S.pats[S.pats.length - 1];
  if (!pat) { t.innerHTML = `<p>${es ? 'No hay figuras en esta vista. Arrastra la gráfica hacia atrás o cambia de temporalidad; en la biblioteca (arriba) eliges qué figura cazar.' : 'No figures in this view. Drag the chart back or change timeframe; in the library (top) you pick which figure to hunt.'}</p>`; return; }
  const meta = POR_ID[pat.id] || {}, dir = pat.dirFinal || pat.dir, trig = TRIG[pat.id] || { en: '', es: '' };
  const ult = S.velas.length ? S.velas[S.velas.length - 1].close : 0;
  const dtx = dir === 'bull' ? (es ? 'alcista · LARGO' : 'bullish · LONG') : dir === 'bear' ? (es ? 'bajista · CORTO' : 'bearish · SHORT') : (es ? 'por confirmar' : 'to be confirmed');
  const formando = pat.i1 >= S.velas.length - 2;
  // stop aproximado: lado opuesto de la figura
  const alto = maxHi(pat.i0, pat.i1), bajo = (() => { let m = Infinity; for (let i = pat.i0; i <= Math.min(S.velas.length - 1, pat.i1); i++) m = Math.min(m, S.velas[i].low); return m; })();
  const stop = dir === 'bull' ? bajo : dir === 'bear' ? alto : null;
  let html = `<p class="ph-an-h">${esc(es ? meta.es : meta.en)}</p><p>${es ? trig.es : trig.en}</p>`;
  html += `<div class="ph-an-kv"><span>${es ? 'Sesgo' : 'Bias'}</span><b style="color:${colorDir(dir)}">${dtx}</b></div>`;
  html += `<div class="ph-an-kv"><span>${es ? 'Probabilidad' : 'Probability'}</span><b>${pat.prob || '—'}%</b></div>`;
  if (pat.gatillo != null) html += `<div class="ph-an-kv"><span>${es ? 'Entra al romper' : 'Enter on break of'}</span><b>${fmtP(pat.gatillo)}</b></div>`;
  if (stop != null) html += `<div class="ph-an-kv"><span>Stop</span><b style="color:#ff5b6e">${fmtP(stop)}</b></div>`;
  if (pat.obj != null) html += `<div class="ph-an-kv"><span>${es ? 'Objetivo' : 'Target'}</span><b style="color:#2ee86a">${fmtP(pat.obj)}</b></div>`;
  if (pat.gatillo != null && pat.obj != null && stop != null) { const rr = Math.abs(pat.obj - pat.gatillo) / (Math.abs(pat.gatillo - stop) || 1); html += `<div class="ph-an-kv"><span>R:R</span><b>1:${rr.toFixed(1)}</b></div>`; }
  html += `<div class="ph-an-kv"><span>${es ? 'Estado' : 'State'}</span><b>${formando ? (es ? 'en formación' : 'forming') : (es ? 'formada' : 'formed')}</b></div>`;
  const tnd = tendencia(S.velas); const align = (meta.tipo === 'continuacion') ? ((dir === 'bull' && tnd > 0) || (dir === 'bear' && tnd < 0)) : (meta.tipo === 'reversion') ? ((dir === 'bull' && tnd < 0) || (dir === 'bear' && tnd > 0)) : true;
  html += `<p style="margin-top:10px;color:${align ? '#9dffa3' : '#ffd79a'}">${align ? (es ? 'A favor del contexto: la tendencia mayor acompaña a esta figura.' : 'With the context: the higher trend supports this figure.') : (es ? 'Ojo: la tendencia mayor va en contra; pide confirmación clara antes de entrar.' : 'Careful: the higher trend is against it; demand a clean confirmation before entering.')}</p>`;
  if (!S.sel) html += `<p style="color:#9fb0c2">${es ? 'En la biblioteca puedes dejar solo la figura que quieres cazar y quitar el resto.' : 'In the library you can keep only the figure you want to hunt and drop the rest.'}</p>`;
  t.innerHTML = html;
}

/* ════════════ disclaimer / cómo funciona ════════════ */
function discOK() { try { return localStorage.getItem('patterns_disc_ok') === '1'; } catch (_) { return false; } }
function mostrarDisc() {
  const host = $('ph-overlay') || document.body; if (host.querySelector('#ph-disc')) return; const es = S.lang === 'es';
  const T = es ? { h: 'Aviso importante', p1: 'Pattern Hunter detecta figuras de precio (chart patterns) con fines exclusivamente informativos y educativos. No son recomendaciones ni asesoría financiera. DecFreedom no garantiza ningún resultado.', p2: 'Un patrón es una probabilidad, no una certeza: puede fallar. Operar con apalancamiento conlleva un riesgo muy alto y puedes perder todo tu capital. Cada decisión es TUYA.', chk: 'He leído y acepto. Entiendo que los patrones no garantizan ningún resultado y que uso la herramienta bajo mi responsabilidad.', ok: 'Aceptar' }
    : { h: 'Important notice', p1: 'Pattern Hunter detects chart patterns (figures) for informational and educational purposes only. They are not recommendations nor financial advice. DecFreedom guarantees no result.', p2: 'A pattern is a probability, not a certainty: it can fail. Trading with leverage carries a very high risk and you may lose all your capital. Every decision is YOURS.', chk: 'I have read and accept. I understand patterns guarantee no result and I use the tool at my own risk.', ok: 'Accept' };
  const m = document.createElement('div'); m.className = 'ph-discov'; m.id = 'ph-disc';
  m.innerHTML = `<div class="ph-disc-card"><img class="ph-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'"><div class="ph-disc-h">${T.h}</div><p>${T.p1}</p><p>${T.p2}</p><label class="ph-disc-chk"><input type="checkbox" id="ph-disc-agree"><span>${T.chk}</span></label><button class="ph-disc-ok" id="ph-disc-ok" disabled>${T.ok}</button></div>`;
  host.appendChild(m); requestAnimationFrame(() => m.classList.add('on'));
  const chk = m.querySelector('#ph-disc-agree'), ok = m.querySelector('#ph-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) ok.removeAttribute('disabled'); else ok.setAttribute('disabled', ''); });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('patterns_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}
function comoFunciona() {
  const old = $('ph-modal'); if (old) old.remove(); const es = S.lang === 'es';
  const cuerpo = es ? `
    <p><b style="color:#eef4fb">Pattern Hunter</b> busca solo, en vivo, las figuras de precio en la gráfica (hombro-cabeza-hombro, dobles, triángulos, cuñas, banderas y banderines), y las dibuja mientras se forman (en formación, punteado) y ya formadas en todo el historial.</p>
    <h4>Biblioteca de patrones</h4><p>Toca el icono de la cuadrícula (arriba) para abrir la biblioteca: ahí están TODAS las figuras con su dibujo. Por defecto se proyectan todas; si solo quieres cazar una (por ejemplo el hombro-cabeza-hombro), déjala activada y apaga las demás para quitar el ruido. Toca la tarjeta para que el analista la explique.</p>
    <h4>Sesgo y objetivo</h4><p>Cada patrón trae su dirección probable de ruptura (según las estadísticas de Bulkowski) ajustada por la tendencia jerárquica, su línea de confirmación y su objetivo medido. Un patrón no está confirmado hasta que una vela CIERRA más allá de su línea de ruptura.</p>
    <h4>Historial e ir al presente</h4><p>Arrastra la gráfica hacia atrás para ver patrones antiguos: el historial real se va cargando solo. El botón de la flecha (abajo a la derecha) te devuelve al precio actual.</p>
    <h4>Operar y exportar</h4><p>Clic derecho para marcar posición o Spot, como en el resto de la plataforma. El botón de exportar guarda la imagen con el logo de la moneda y nuestra marca; si tienes una posición en la gráfica, sale con Entry/Stop/Take Profit.</p>
    <div class="ph-modal-dis">Esto no es asesoría financiera y los patrones no garantizan ningún resultado. Cada decisión es tuya.</div>`
  : `
    <p><b style="color:#eef4fb">Pattern Hunter</b> finds price figures on the chart by itself, live (head & shoulders, double tops/bottoms, triangles, wedges, flags and pennants), and draws them as they form (forming = dashed) and already formed across all history.</p>
    <h4>Pattern library</h4><p>Tap the grid icon (top) to open the library: every figure is there with its drawing. By default all project; if you only want to hunt one (say Head & Shoulders), keep it on and turn the rest off to remove the noise. Tap a card and the analyst explains it.</p>
    <h4>Bias and target</h4><p>Each pattern carries its likely breakout direction (from Bulkowski's statistics) adjusted by the higher-timeframe trend, its confirmation line and its measured target. A pattern is not confirmed until a candle CLOSES beyond its breakout line.</p>
    <h4>History and go to present</h4><p>Drag the chart back to see older patterns: real history loads on its own. The arrow button (bottom right) brings you back to the current price.</p>
    <h4>Trade and export</h4><p>Right-click to mark a position or Spot, like everywhere else. Export saves the image with the coin logo and our brand; if you have a position on the chart, it goes out with Entry/Stop/Take Profit.</p>
    <div class="ph-modal-dis">This is not financial advice and patterns guarantee no result. Every decision is yours.</div>`;
  const ov = document.createElement('div'); ov.className = 'ph-modal'; ov.id = 'ph-modal';
  ov.innerHTML = `<div class="ph-modal-box"><div class="ph-modal-h"><b>Pattern Hunter · ${es ? 'cómo funciona' : 'how it works'}</b><button class="ph-modal-x" id="ph-modal-x">✕</button></div><div class="ph-modal-b">${cuerpo}</div></div>`;
  document.body.appendChild(ov); ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); }); $('ph-modal-x').onclick = () => ov.remove();
}

/* ════════════ export con logo + marca (estilo Chart Signal) ════════════ */
function imgLista(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); }); }
async function exportar() {
  const fx = $('ph-fx'), cvEl = $('ph-cv'); if (!S.chart || !cvEl) return;
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) {}
  const W = fx.clientWidth || 1200, H = fx.clientHeight || 640, top = 64;
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top);
  // cabecera: logo moneda + par + tf
  const logoUrl = S.activo.cg && S.logos[S.activo.cg]; let li = null; if (logoUrl) { li = new Image(); li.crossOrigin = 'anonymous'; li.src = logoUrl; li = await imgLista(li); }
  if (li) { try { g.save(); g.beginPath(); g.arc(34, top / 2, 16, 0, 7); g.clip(); g.drawImage(li, 18, top / 2 - 16, 32, 32); g.restore(); } catch (_) {} }
  else { g.fillStyle = '#1c2530'; g.beginPath(); g.arc(34, top / 2, 16, 0, 7); g.fill(); g.fillStyle = '#cfd8e3'; g.font = '700 15px "Chakra Petch",sans-serif'; g.textAlign = 'center'; g.fillText((S.activo.id || '?')[0], 34, top / 2 + 5); }
  g.textAlign = 'left'; g.fillStyle = '#eef4fb'; g.font = '800 19px "Chakra Petch",sans-serif'; g.fillText(S.activo.id + '/USDT', 60, top / 2 - 2);
  g.fillStyle = '#8b96a3'; g.font = '700 12px "IBM Plex Mono",monospace'; g.fillText((TFS.find((t) => t.id === S.tf) || {}).n + ' · Pattern Hunter', 60, top / 2 + 15);
  g.textAlign = 'right'; g.fillStyle = '#E8B84B'; g.font = '800 15px "Chakra Petch",sans-serif'; g.fillText('decfreedom.com', W - 16, top / 2 + 4);
  g.textAlign = 'left';
  // gráfica + capa de patrones
  if (shot) { try { g.drawImage(shot, 0, top, W, H); } catch (_) {} }
  try { g.drawImage(fx, 0, top, W, H); } catch (_) {}
  // marca de agua
  const marca = await imgLista(BRAND_IMG); if (marca && marca.naturalWidth) { const mh = 26, mw = marca.naturalWidth * (mh / marca.naturalHeight); try { g.globalAlpha = 0.85; g.drawImage(marca, 16, H + top - mh - 12, mw, mh); g.globalAlpha = 1; } catch (_) {} }
  try { const a = document.createElement('a'); a.download = 'DecFreedom-PatternHunter-' + S.activo.id + '-' + S.tf + '.png'; a.href = out.toDataURL('image/png'); a.click(); } catch (_) {}
}

export { S };
