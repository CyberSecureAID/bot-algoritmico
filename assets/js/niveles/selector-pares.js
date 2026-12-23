/* niveles/selector-pares.js — EL selector de monedas de la sección de Análisis, uno para todas.
 *
 * La MISMA lista en todas las gráficas (Liquidity Pools, Heat Pools, Smart Pools, VWAP Pro, Reaction, Demo,
 * Multichart, Cycles, Footprint, Prediction, Order Block, Catalyst, Sweep, STrendBot, Confluence).
 *
 *   · Solo monedas que SE PUEDEN OPERAR desde la plataforma: la lista cripto se filtra con la liquidez REAL
 *     medida por el mismo router V2 de PancakeSwap y las mismas rutas que usa el contrato de Spot
 *     (liquidez-dex.js). Sin ruta o con un desplazamiento absurdo, la moneda no se ofrece. El antiguo filtro
 *     "Only the ones I can trade" desaparece: ya no hace falta.
 *   · Cada fila: logo · ticker + nombre · precio (columna alineada) · cambio 24 h · liquidez (desplazamiento de
 *     precio de una compra de 300 USDT). Precio y 24 h vienen de Binance Spot (espejo en EE. UU. vía shim).
 *   · Tocar el botón de nuevo CIERRA el menú (antes lo volvía a abrir).
 *
 *   abrirSelectorPares(anclaje, { actual, alSeleccionar(id, par), lista, soloCripto })
 *   operables()  Set de ids con contrato en BSC (resolución estática; la liquidez viva la pone liquidez-dex)
 *   cerrarSelector() · parDe(id) · pintarLogoPar(el)
 */
import { PARES, pintarIcono } from './config.js?v=2';
import { liquidez, nivelDe, fmtImpacto, REF_USDT } from './liquidez-dex.js?v=5';

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const ES = () => { try { return (navigator.language || '').toLowerCase().startsWith('es'); } catch (_) { return false; } };

let _css = false;
function inyectarCSS() {
  if (_css) return; _css = true;
  const st = document.createElement('style'); st.id = 'psel-css';
  st.textContent = `
  .psel-menu{position:fixed;z-index:60020;width:min(440px,calc(100vw - 16px));max-height:min(460px,calc(100vh - 90px));overflow:hidden;
    display:flex;flex-direction:column;
    background:linear-gradient(180deg,#121419,#08090c);border:1px solid var(--gold-soft,#C9A84B);
    border-radius:13px;padding:6px;box-shadow:0 16px 44px rgba(0,0,0,.7)}
  .psel-menu .psel-lista{overflow-y:auto;display:flex;flex-direction:column;gap:1px;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.5) transparent}
  .psel-menu .psel-buscar{width:100%;box-sizing:border-box;padding:9px 11px;margin-bottom:6px;border-radius:9px;
    border:1px solid #2b3139;background:#060709;color:#eaecef;
    font-family:var(--sans,sans-serif);font-size:13px;min-height:38px}
  .psel-menu .psel-buscar:focus{outline:none;border-color:var(--gold-soft,#C9A84B)}
  .psel-menu .psel-cat{font-family:var(--mono,monospace);font-size:8.5px;color:var(--gold,#E8B84B);
    text-transform:uppercase;letter-spacing:1.3px;padding:9px 11px 4px;display:flex;align-items:center}
  .psel-menu .psel-cat em{margin-left:auto;font-style:normal;color:#5c6672;letter-spacing:.4px;text-transform:none;font-size:8.5px}
  .psel-menu .psel-op{display:grid;grid-template-columns:22px minmax(0,1fr) 92px 64px 58px;align-items:center;gap:9px;width:100%;padding:7px 10px;border-radius:9px;
    background:transparent;border:none;color:#b7bdc6;cursor:pointer;text-align:left;min-height:42px;font:inherit}
  .psel-menu .psel-op:hover{background:rgba(255,255,255,.05)}
  .psel-menu .psel-op.on{background:rgba(232,184,75,.1);color:var(--gold,#E8B84B)}
  .psel-menu .psel-op .psel-nm{min-width:0;display:flex;flex-direction:column;line-height:1.15}
  .psel-menu .psel-op b{font-family:var(--mono,monospace);font-size:12px;font-weight:700}
  .psel-menu .psel-op span{font-family:var(--sans,sans-serif);font-size:10.5px;color:#7d8794;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .psel-menu .psel-op.on span{color:#b7bdc6}
  .psel-menu .psel-px{font-family:var(--mono,monospace);font-size:11.5px;font-weight:600;color:#e8ecf2;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .psel-menu .psel-chg{font-family:var(--mono,monospace);font-size:11px;font-weight:700;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums;color:#7d8794}
  .psel-menu .psel-chg.up{color:#2ee86a}.psel-menu .psel-chg.dn{color:#ff5b6e}
  .psel-menu .psel-liq{justify-self:end;font-family:var(--mono,monospace);font-size:9px;font-weight:700;padding:3px 6px;border-radius:6px;white-space:nowrap;letter-spacing:.2px;
    border:1px solid #2b3139;color:#7d8794;background:rgba(255,255,255,.03)}
  .psel-menu .psel-liq.alta{color:#2ee86a;border-color:rgba(46,232,106,.35);background:rgba(46,232,106,.08)}
  .psel-menu .psel-liq.media{color:#E8B84B;border-color:rgba(232,184,75,.4);background:rgba(232,184,75,.1)}
  .psel-menu .psel-liq.baja{color:#ff8a5c;border-color:rgba(255,138,92,.45);background:rgba(255,138,92,.1)}
  .psel-menu .psel-liq.nd{color:#5c6672}
  .psel-menu .psel-op.psel-pending .psel-liq,.psel-menu .psel-op.psel-pending .psel-px{opacity:.45}
  .psel-menu .psel-op svg.psel-ok{position:absolute;width:0;height:0}
  .psel-menu .psel-pie{font-family:var(--sans,sans-serif);font-size:10px;color:#5c6672;padding:7px 10px 3px;border-top:1px dashed rgba(255,255,255,.06);margin-top:4px;line-height:1.35}
  .psel-menu .psel-vacio{padding:14px 10px;color:#7d8794;font-family:var(--sans,sans-serif);font-size:12px}
  .psel-logo{width:22px;height:22px;border-radius:50%;flex:0 0 auto;
    background:rgba(255,255,255,.06) center/cover no-repeat;border:1px solid #2b3139}
  .psel-logo.con-ico{background:#1c2127;color:#e8ecf2;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;line-height:1}
  .psel-logo.con{background-size:cover;background-position:center;background-color:transparent;border-color:transparent}
  .psel-logo.con-svg{background:none;border-color:transparent;overflow:hidden;padding:0}
  .psel-logo.con-svg svg{width:100%;height:100%;display:block;color:inherit}
  @media(max-width:520px){.psel-menu .psel-op{grid-template-columns:22px minmax(0,1fr) 80px 54px}.psel-menu .psel-liq{display:none}}`;
  document.head.appendChild(st);
}

/* ── Logos: CoinGecko, un día en el navegador. Misma caché que Liquidity (aurex-logos). ── */
const CLAVE_LOGOS = 'aurex-logos';
let _logos = null, _cargando = null;
async function cargarLogos() {
  if (_logos) return _logos;
  if (_cargando) return _cargando;
  _cargando = (async () => {
    try { const g = JSON.parse(localStorage.getItem(CLAVE_LOGOS) || 'null'); if (g && Date.now() - g.cuando < 86400000) _logos = g.datos; } catch (_) {}
    if (!_logos) {
      try {
        const ids = PARES.map((p) => p.cg).filter(Boolean).join(',');
        const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&per_page=250`);
        const j = await r.json(); _logos = {}; j.forEach((x) => { _logos[x.id] = x.image; });
        try { localStorage.setItem(CLAVE_LOGOS, JSON.stringify({ cuando: Date.now(), datos: _logos })); } catch (_) {}
      } catch (_) { _logos = {}; }
    }
    return _logos;
  })();
  return _cargando;
}
export async function pintarLogoPar(el) {
  if (!el) return;
  const L = await cargarLogos();
  const url = L && el.dataset.cg && L[el.dataset.cg];
  if (url) { el.style.backgroundImage = `url(${url})`; el.classList.add('con'); el.textContent = ''; el.classList.remove('con-ico', 'con-svg'); }
  else if (el.dataset.ico) { el.style.backgroundImage = ''; el.classList.remove('con'); pintarIcono(el); }
  else { el.style.backgroundImage = ''; el.textContent = ''; el.classList.remove('con', 'con-ico', 'con-svg'); }
}
async function ponerLogos(m) { await cargarLogos(); m.querySelectorAll('.psel-logo').forEach(pintarLogoPar); }

/* ── Operables on chain (resolución estática): los que tienen contrato en BSC (tokens.js). ── */
let _operables = null;
export async function operables() {
  if (_operables) return _operables;
  try {
    const tk = await import('../tokens.js?v=125');
    _operables = new Set(Object.values(tk.MONEDAS).filter((x) => x.address !== undefined).map((x) => x.simbolo));
    if (_operables.has('BTCB')) _operables.add('BTC');
  } catch (_) { _operables = new Set(); }
  try { const ex = await import('./tokens-bsc-extra.js?v=2'); Object.keys(ex.EXTRA).forEach((k) => _operables.add(k)); } catch (_) {}   // direcciones extra verificadas (lista oficial de PancakeSwap)
  return _operables;
}
export function parDe(id) { return PARES.find((p) => p.id === id) || null; }

/* ── Precio y cambio 24 h: Binance Spot, un solo request con todos los símbolos (el shim lo manda al espejo). ── */
let _tk = null, _tkTs = 0, _tkProm = null, _tkN = 0;
async function tickers(simbolos) {
  const k = simbolos.length; if (_tk && _tkN === k && Date.now() - _tkTs < 30e3) return _tk;
  if (_tkProm && _tkN === k) return _tkProm; _tkN = k;
  _tkProm = (async () => {
    try {
      const r = await fetch(simbolos.length > 120 ? 'https://api.binance.com/api/v3/ticker/24hr' : `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(simbolos))}`);
      const j = await r.json(); const o = {};
      if (Array.isArray(j)) j.forEach((t) => { o[t.symbol] = { px: +t.lastPrice, chg: +t.priceChangePercent }; });
      _tk = o; _tkTs = Date.now();
    } catch (_) { _tk = _tk || {}; }
    _tkProm = null; return _tk;
  })();
  return _tkProm;
}
const fmtPx = (p) => { if (!(p > 0)) return '—'; const a = Math.abs(p); const d = a >= 1000 ? 2 : a >= 1 ? 3 : a >= 0.01 ? 5 : 7; return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };
const DESV_POOL = 0.05;   // misma tolerancia que la guarda POOL_MALO de contrato.js
const fmtChg = (c) => (c == null || !isFinite(c)) ? '' : (c >= 0 ? '+' : '') + c.toFixed(2) + '%';

/* ── Estado del menú abierto (para que tocar el botón otra vez lo CIERRE) ── */
let _ancla = null, _cerradoAncla = null, _cerradoEn = 0;
export function cerrarSelector() {
  const abierto = document.querySelector('.psel-menu');
  if (abierto) { _cerradoAncla = _ancla; _cerradoEn = Date.now(); }
  document.querySelectorAll('.psel-menu').forEach((x) => x.remove()); _ancla = null;
}
// Abrir CUALQUIER otra ventana del top bar (tipo, indicadores, búsqueda...) cierra el selector de monedas: se superponían.
try { if (typeof document !== 'undefined' && !document.__pselCerrarReg) { document.__pselCerrarReg = true; document.addEventListener('nv-cerrar-flotantes', () => { try { cerrarSelector(); } catch (_) {} }); } } catch (_) {}

export function abrirSelectorPares(anclaje, opts = {}) {
  inyectarCSS();
  // Tocar el MISMO botón con el menú abierto: se cierra y punto (también si el clic del documento lo acaba de cerrar).
  if (anclaje && ((_ancla === anclaje && document.querySelector('.psel-menu')) || (_cerradoAncla === anclaje && Date.now() - _cerradoEn < 80))) { cerrarSelector(); _cerradoAncla = null; return null; }
  try { document.dispatchEvent(new CustomEvent('nv-cerrar-flotantes')); } catch (_) {}   // al abrir el selector, cierra las otras ventanas flotantes
  cerrarSelector(); _cerradoAncla = null; _ancla = anclaje || null;
  const es = ES();
  const lista = (opts.lista || PARES).filter((p) => !opts.soloCripto || (p.grupo || 'cripto') === 'cripto');
  const actual = opts.actual || null;
  const analisis = !!opts.analisis;   // modo ANALISIS (sección Chart): se lista TODO, sin filtro de operabilidad ni liquidez (aquí no se opera)
  const parDeLista = (id) => parDe(id) || lista.find((p) => p.id === id) || null;
  const TIT = { cripto: 'Crypto', divisa: 'Forex', materia: 'Commodities' };

  const fila = (p) => `
      <button type="button" data-val="${esc(p.id)}" data-sym="${esc(p.s || '')}" data-busca="${esc((p.id + ' ' + p.n).toLowerCase())}" class="psel-op psel-pending ${p.id === actual ? 'on' : ''}">
        <i class="psel-logo" data-cg="${esc(p.cg || '')}" data-ico="${esc(p.ico || '')}"></i>
        <span class="psel-nm"><b>${esc(p.id)}</b><span>${esc(p.n)}</span></span>
        <span class="psel-px">—</span><span class="psel-chg"></span><span class="psel-liq nd">…</span>
      </button>`;
  const grupos = ['cripto', 'divisa', 'materia'].map((gr) => {
    const l = lista.filter((p) => (p.grupo || 'cripto') === gr);
    if (!l.length) return '';
    const nota = gr === 'cripto' ? (analisis ? `<em>${l.length} ${es ? 'pares de Binance · solo análisis' : 'Binance pairs · analysis only'}</em>` : `<em>${es ? 'solo operables · liquidez en ' : 'tradable only · liquidity at '}${REF_USDT} USDT</em>`) : '';
    return `<div class="psel-cat" data-gr="${gr}">${TIT[gr]}${nota}</div>` + l.map(fila).join('');
  }).join('');

  const m = document.createElement('div');
  m.className = 'psel-menu';
  m.innerHTML = `<input class="psel-buscar" placeholder="${es ? 'Buscar…' : 'Search…'}" autocomplete="off" spellcheck="false">`
    + `<div class="psel-lista">${grupos}<div class="psel-vacio" style="display:none">${es ? 'Sin resultados' : 'No results'}</div></div>`
    + (analisis ? '' : `<div class="psel-pie">${es ? `Liquidez = desplazamiento de precio al comprar ${REF_USDT} USDT por la misma ruta on chain que usa Spot (PancakeSwap V2). Al vender pasa lo mismo.` : `Liquidity = price impact of buying ${REF_USDT} USDT through the same on chain route Spot uses (PancakeSwap V2). Selling moves it the same way.`}</div>`);
  document.body.appendChild(m);

  const r = anclaje.getBoundingClientRect();
  const ancho = m.offsetWidth || 400;
  m.style.left = Math.max(8, Math.min(window.innerWidth - ancho - 8, r.left)) + 'px';
  m.style.top = (r.bottom + 6) + 'px';
  const alto = m.offsetHeight;
  if (r.bottom + 6 + alto > window.innerHeight - 8) {
    const abajo = window.innerHeight - r.bottom - 18, arriba = r.top - 18;
    if (arriba > abajo && arriba >= 200) { const h = Math.min(alto, arriba); m.style.maxHeight = h + 'px'; m.style.top = Math.max(8, r.top - 6 - h) + 'px'; }   // hacia arriba
    else m.style.maxHeight = Math.max(200, abajo) + 'px';
  }

  m.addEventListener('click', (e) => e.stopPropagation());
  m.addEventListener('mousedown', (e) => e.stopPropagation());
  m.addEventListener('pointerdown', (e) => e.stopPropagation());
  m.querySelectorAll('[data-val]').forEach((b) => b.onclick = () => {
    const id = b.dataset.val; cerrarSelector(); _cerradoAncla = null;
    try { opts.alSeleccionar && opts.alSeleccionar(id, parDeLista(id)); } catch (e) { console.warn('[selector-pares]', e); }
  });

  const ocultarVacios = () => {
    let alguno = false;
    m.querySelectorAll('.psel-cat').forEach((g) => {
      let hay = false, sig = g.nextElementSibling;
      while (sig && !sig.classList.contains('psel-cat')) { if (sig.classList.contains('psel-op') && sig.style.display !== 'none') { hay = true; break; } sig = sig.nextElementSibling; }
      g.style.display = hay ? '' : 'none'; if (hay) alguno = true;
    });
    const v = m.querySelector('.psel-vacio'); if (v) v.style.display = alguno ? 'none' : '';
  };
  const bus = m.querySelector('.psel-buscar');
  const aplicar = () => {
    const q = (bus.value || '').toLowerCase().trim();
    m.querySelectorAll('[data-val]').forEach((x) => {
      const okB = !q || x.dataset.busca.includes(q);
      const okOp = x.dataset.op !== '0';   // cripto no operable: fuera de la lista
      x.style.display = (okB && okOp) ? '' : 'none';
    });
    ocultarVacios();
  };
  bus.oninput = aplicar;

  // 1) Operables por contrato (estático, inmediato): lo que no tiene dirección en BSC no se ofrece.
  const criptoRows = analisis ? [] : Array.from(m.querySelectorAll('[data-val]')).filter((x) => { const p = parDe(x.dataset.val); return (p && (p.grupo || 'cripto') === 'cripto'); });
  if (analisis) m.querySelectorAll('.psel-liq').forEach((el) => el.remove());   // sin badge de liquidez: aquí no se opera
  if (!analisis) operables().then((set) => { criptoRows.forEach((x) => { if (!set.has(x.dataset.val)) x.dataset.op = '0'; }); aplicar(); });
  // 2) Liquidez REAL on chain (misma ruta que Spot): badge por fila; sin ruta o impacto absurdo => fuera.
  if (!analisis) liquidez().then((L) => {
    if (!m.isConnected) return;
    criptoRows.forEach((x) => {
      const info = L[x.dataset.val]; const el = x.querySelector('.psel-liq'); const niv = nivelDe(info);
      if (!info) { if (el) { el.textContent = 'n/d'; el.className = 'psel-liq nd'; el.title = es ? 'Liquidez no medida' : 'Liquidity not measured'; } x.classList.remove('psel-pending'); return; }
      if (niv === 'no') { x.dataset.op = '0'; return; }
      if (el) { el.textContent = fmtImpacto(info.impacto); el.className = 'psel-liq ' + niv; el.title = (es ? 'Desplazamiento de precio al comprar ' : 'Price impact when buying ') + REF_USDT + ' USDT · ' + (niv === 'alta' ? (es ? 'liquidez alta' : 'high liquidity') : niv === 'media' ? (es ? 'liquidez media' : 'medium liquidity') : (es ? 'liquidez baja' : 'low liquidity')); }
      x.classList.remove('psel-pending');
    });
    aplicar();
  }).catch(() => { criptoRows.forEach((x) => { const el = x.querySelector('.psel-liq'); if (el) { el.textContent = 'n/d'; el.className = 'psel-liq nd'; el.title = es ? 'No se pudo medir la liquidez ahora (RPC)' : 'Could not measure liquidity now (RPC)'; } x.classList.remove('psel-pending'); }); });
  // 3) Precio y 24 h (Binance Spot, un request)
  const syms = Array.from(new Set(Array.from(m.querySelectorAll('[data-sym]')).map((x) => x.dataset.sym).filter(Boolean)));
  tickers(syms).then((T) => {
    if (!m.isConnected) return;
    m.querySelectorAll('[data-sym]').forEach((x) => {
      const t = T[x.dataset.sym]; const px = x.querySelector('.psel-px'), ch = x.querySelector('.psel-chg');
      if (!t) return; if (px) px.textContent = fmtPx(t.px); if (ch) { ch.textContent = fmtChg(t.chg); ch.className = 'psel-chg ' + (t.chg > 0 ? 'up' : t.chg < 0 ? 'dn' : ''); }
    });
  });
  // 4) VALORACION del pool: si el precio marginal on chain se aleja mas de DESV_POOL del precio real de mercado
  //    (Binance), el token pegged esta abandonado o manipulado (caso real: Binance-Peg EOS a 0.058 con EOS a 0.78).
  //    contrato.js bloquearia la operacion de todas formas (POOL_MALO), asi que no se ofrece: comprarlo es perder.
  if (!analisis) Promise.all([liquidez().catch(() => null), tickers(syms)]).then(([L, T]) => {
    if (!m.isConnected || !L) return; let toco = false;
    criptoRows.forEach((x) => {
      const info = L[x.dataset.val], t = T && T[x.dataset.sym];
      if (!info || !(info.precioUsdt > 0) || !t || !(t.px > 0)) return;
      if (Math.abs(info.precioUsdt - t.px) / t.px > DESV_POOL) { x.dataset.op = '0'; toco = true; }
    });
    if (toco) aplicar();
  });
  ponerLogos(m); aplicar();
  setTimeout(() => { try { bus.focus(); } catch (_) {} }, 60);
  setTimeout(() => document.addEventListener('click', cerrarSelector, { once: true }), 10);
  return m;
}
