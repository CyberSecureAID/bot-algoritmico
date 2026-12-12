/* niveles/selector-pares.js — EL selector de monedas de la sección de Análisis, uno para todas.
 *
 * Es el MISMO desplegable que Liquidity Pools (aprobado), copiado tal cual: buscador arriba, el
 * filtro "Only the ones I can trade", grupos Crypto / Forex / Commodities, logo + ticker + nombre,
 * marca en la moneda actual, "analysis only" en las que no se pueden operar on chain. Mismo HTML,
 * mismo CSS, mismos logos (CoinGecko, guardados un día en el navegador).
 *
 * Antes cada herramienta tenía su propia variante (placeholder distinto, sin filtro, sin grupos,
 * letras en vez de logos...). Ahora todas llaman a esto y solo deciden QUÉ hacer al elegir.
 *
 *   abrirSelectorPares(anclaje, { actual, alSeleccionar(id, par), lista, soloCripto })
 *     anclaje        el botón bajo el que se despliega
 *     actual         id de la moneda marcada (BTC, EUR, PAXG...)
 *     alSeleccionar  callback con el id elegido y el objeto del catálogo
 *     lista          por defecto PARES (el catálogo único); una sección puede pasar un subconjunto
 *     soloCripto     true para dejar fuera Forex y Commodities (secciones que no las soportan)
 *
 *   operables()     Set de ids con contrato en BSC (los que Spot puede abrir on chain)
 *   cerrarSelector()
 */
import { PARES, pintarIcono } from './config.js?v=1';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CLAVE_SOLO_OP = 'an-sel-solo-operables';   // el filtro se recuerda entre secciones

let _css = false;
function inyectarCSS() {
  if (_css) return; _css = true;
  const st = document.createElement('style'); st.id = 'psel-css';
  st.textContent = `
  .psel-menu{position:fixed;z-index:9780;min-width:212px;max-height:340px;overflow:hidden;
    display:flex;flex-direction:column;
    background:linear-gradient(180deg,#1b2027,#0d1117);border:1px solid var(--gold-soft,#C9A84B);
    border-radius:13px;padding:6px;box-shadow:0 16px 44px rgba(0,0,0,.7)}
  .psel-menu .psel-lista{overflow-y:auto;display:flex;flex-direction:column;gap:2px}
  .psel-menu .psel-buscar{width:100%;box-sizing:border-box;padding:9px 11px;margin-bottom:6px;border-radius:9px;
    border:1px solid #2b3139;background:#0b0e12;color:#eaecef;
    font-family:var(--sans,sans-serif);font-size:13px;min-height:38px}
  .psel-menu .psel-buscar:focus{outline:none;border-color:var(--gold-soft,#C9A84B)}
  .psel-menu .psel-filtro{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;
    padding:0 11px;margin-bottom:6px;border-radius:9px;cursor:pointer;
    background:rgba(255,255,255,.04);border:1px solid #2b3139;color:#8b96a3;
    font-family:"Plus Jakarta Sans", system-ui, sans-serif;font-size:12px;text-align:left}
  .psel-menu .psel-filtro:hover{border-color:var(--gold-soft,#C9A84B)}
  .psel-menu .psel-filtro.on{background:rgba(232,184,75,.14);border-color:var(--gold,#E8B84B);
    color:var(--gold,#E8B84B);font-weight:600}
  .psel-menu .psel-fl-ic{font-size:12px;flex:0 0 auto}
  .psel-menu .psel-cat{font-family:var(--mono,monospace);font-size:8.5px;color:var(--gold,#E8B84B);
    text-transform:uppercase;letter-spacing:1.3px;padding:9px 11px 4px}
  .psel-menu .psel-op.no-operable b{color:#5c6672}
  .psel-menu .psel-op.no-operable:after{content:'analysis only';margin-left:auto;
    font-family:var(--mono,monospace);font-size:8px;color:#4a525c;flex:0 0 auto}
  .psel-menu .psel-op{display:flex;align-items:center;gap:9px;width:100%;padding:9px 11px;border-radius:9px;
    background:transparent;border:none;color:#b7bdc6;cursor:pointer;text-align:left;min-height:40px;font:inherit}
  .psel-menu .psel-op:hover{background:rgba(255,255,255,.05)}
  .psel-menu .psel-op.on{background:rgba(232,184,75,.1);color:var(--gold,#E8B84B)}
  .psel-menu .psel-op svg{width:14px;height:14px;flex:0 0 auto;color:var(--gold,#E8B84B)}
  .psel-logo{width:22px;height:22px;border-radius:50%;flex:0 0 auto;
    background:rgba(255,255,255,.06) center/cover no-repeat;border:1px solid #2b3139}
  .psel-logo.con-ico{background:#1c2127;color:#e8ecf2;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;line-height:1}
  .psel-logo.con{background-size:cover;background-position:center;background-color:transparent;border-color:transparent}
  .psel-logo.con-svg{background:none;border-color:transparent;overflow:hidden;padding:0}
  .psel-logo.con-svg svg{width:100%;height:100%;display:block;color:inherit}
  .psel-menu .psel-op b{font-family:var(--mono,monospace);font-size:12px;font-weight:700;min-width:44px}
  .psel-menu .psel-op span{flex:1;font-family:var(--sans,sans-serif);font-size:12px;color:#7d8794;
    overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .psel-menu .psel-op.on span{color:#b7bdc6}`;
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
/* Pinta el logo en un elemento con data-cg / data-ico (el del menú o el del botón de cabecera). */
export async function pintarLogoPar(el) {
  if (!el) return;
  const L = await cargarLogos();
  const url = L && el.dataset.cg && L[el.dataset.cg];
  if (url) { el.style.backgroundImage = `url(${url})`; el.classList.add('con'); el.textContent = ''; el.classList.remove('con-ico', 'con-svg'); }
  else if (el.dataset.ico) { el.style.backgroundImage = ''; el.classList.remove('con'); pintarIcono(el); }
  else { el.style.backgroundImage = ''; el.textContent = ''; el.classList.remove('con', 'con-ico', 'con-svg'); }
}
async function ponerLogos(m) { await cargarLogos(); m.querySelectorAll('.psel-logo').forEach(pintarLogoPar); }

/* ── Operables on chain: los que tienen contrato en BSC (tokens.js). Es lo que Spot puede abrir. ── */
let _operables = null;
export async function operables() {
  if (_operables) return _operables;
  try {
    const tk = await import('../tokens.js?v=125');
    _operables = new Set(Object.values(tk.MONEDAS).filter((x) => x.address !== undefined).map((x) => x.simbolo));
    if (_operables.has('BTCB')) _operables.add('BTC');   // en BSC, BTC se opera como BTCB (mismo alias que usa el contrato de Spot)
  } catch (_) { _operables = new Set(); }
  return _operables;
}
export function parDe(id) { return PARES.find((p) => p.id === id) || null; }

export function cerrarSelector() { document.querySelectorAll('.psel-menu').forEach((x) => x.remove()); }

export function abrirSelectorPares(anclaje, opts = {}) {
  inyectarCSS();
  cerrarSelector();
  const lista = (opts.lista || PARES).filter((p) => !opts.soloCripto || (p.grupo || 'cripto') === 'cripto');
  const actual = opts.actual || null;
  let soloOp = false; try { soloOp = localStorage.getItem(CLAVE_SOLO_OP) === '1'; } catch (_) {}

  const grupos = ['cripto', 'divisa', 'materia'].map((gr) => {
    const l = lista.filter((p) => (p.grupo || 'cripto') === gr);
    if (!l.length) return '';
    const tit = { cripto: 'Crypto', divisa: 'Forex', materia: 'Commodities' }[gr];
    return `<div class="psel-cat">${tit}</div>` + l.map((p) => `
      <button type="button" data-val="${esc(p.id)}" data-busca="${esc((p.id + ' ' + p.n).toLowerCase())}" class="psel-op ${p.id === actual ? 'on' : ''}">
        <i class="psel-logo" data-cg="${esc(p.cg || '')}" data-ico="${esc(p.ico || '')}"></i>
        <b>${esc(p.id)}</b><span>${esc(p.n)}</span>
        ${p.id === actual ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="m20 6-11 11-5-5"/></svg>' : ''}
      </button>`).join('');
  }).join('');

  const m = document.createElement('div');
  m.className = 'psel-menu';
  m.innerHTML = `<input class="psel-buscar" placeholder="Buscar…" autocomplete="off" spellcheck="false">`
    + `<button class="psel-filtro ${soloOp ? 'on' : ''}" type="button"><span class="psel-fl-ic">${soloOp ? '✓' : '○'}</span> Only the ones I can trade</button>`
    + `<div class="psel-lista">${grupos}</div>`;
  document.body.appendChild(m);

  // Bajo el botón, sin salirse de la pantalla (igual que Liquidity).
  const r = anclaje.getBoundingClientRect();
  const ancho = m.offsetWidth || 220;
  m.style.left = Math.max(8, Math.min(window.innerWidth - ancho - 8, r.left)) + 'px';
  m.style.top = (r.bottom + 6) + 'px';
  const alto = m.offsetHeight;
  if (r.bottom + 6 + alto > window.innerHeight - 8) m.style.maxHeight = Math.max(160, window.innerHeight - r.bottom - 18) + 'px';

  m.addEventListener('click', (e) => e.stopPropagation());
  m.addEventListener('mousedown', (e) => e.stopPropagation());
  m.addEventListener('pointerdown', (e) => e.stopPropagation());
  m.querySelectorAll('[data-val]').forEach((b) => b.onclick = () => {
    const id = b.dataset.val; cerrarSelector();
    try { opts.alSeleccionar && opts.alSeleccionar(id, parDe(id)); } catch (e) { console.warn('[selector-pares]', e); }
  });

  const ocultarVacios = () => m.querySelectorAll('.psel-cat').forEach((g) => {
    let hay = false, sig = g.nextElementSibling;
    while (sig && !sig.classList.contains('psel-cat')) { if (sig.style.display !== 'none') { hay = true; break; } sig = sig.nextElementSibling; }
    g.style.display = hay ? '' : 'none';
  });
  const bus = m.querySelector('.psel-buscar');
  const aplicar = () => {
    const q = (bus.value || '').toLowerCase().trim();
    m.querySelectorAll('[data-val]').forEach((x) => {
      const okB = !q || x.dataset.busca.includes(q);
      const okF = !soloOp || !x.classList.contains('no-operable');
      x.style.display = (okB && okF) ? '' : 'none';
    });
    ocultarVacios();
  };
  bus.oninput = aplicar;
  const bf = m.querySelector('.psel-filtro');
  bf.onclick = (e) => {
    e.stopPropagation(); soloOp = !soloOp;
    try { localStorage.setItem(CLAVE_SOLO_OP, soloOp ? '1' : '0'); } catch (_) {}
    bf.classList.toggle('on', soloOp); bf.querySelector('.psel-fl-ic').textContent = soloOp ? '✓' : '○';
    aplicar();
  };
  operables().then((set) => { m.querySelectorAll('[data-val]').forEach((x) => x.classList.toggle('no-operable', !set.has(x.dataset.val))); aplicar(); });
  ponerLogos(m);
  setTimeout(() => { try { bus.focus(); } catch (_) {} }, 60);
  setTimeout(() => document.addEventListener('click', cerrarSelector, { once: true }), 10);
  return m;
}
