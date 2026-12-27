/* ranking.js — Ranking de traders (lobby) + modal Track Record + certificado descargable.
   - Solo lectura: no custodia, sin keeper, sin servidor. Perfiles (nombre+foto) de Firestore
     (lectura publica) y PnL on-chain de Spot. Trading REAL de Spot, nada del Trading Demo.
   - Defensivo: si Firestore o la cadena fallan, se muestran los traders de ejemplo y la
     seccion NO se rompe.
   - Todo el DOM (ventana y modal) vive DENTRO de #pt y usa solo clases propias (rk-/trk-),
     para heredar los tokens del lobby y no chocar con styles.css (.amt, .sel...).
   - USUARIOS DE EJEMPLO (DEMO) abajo: quitar poniendo DEMO = [] cuando haya traders reales. */

import { listarPerfiles } from './firebase-perfil.js?v=5';
import { LOGOS } from './movil/fmt.js?v=3';
import * as ethers from './vendor/ethers-6.13.4.min.js?v=129';
import { LISTA_MONEDAS } from './tokens.js?v=125';
import { EXTRA } from './niveles/tokens-bsc-extra.js?v=2';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const usd = (n) => (n < 0 ? '-' : '+') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const pct = (n) => (n >= 0 ? '+' : '') + (Math.round(n * 10) / 10) + '%';
const last4 = (w) => w ? ('…' + w.slice(-4)) : '';
const iniciales = (nm) => (nm || '?').trim().slice(0, 2).toUpperCase();
const ud = (n) => n >= 0 ? 'up' : 'down';
const sparkPts = (eq) => { const n = eq.length, mx = Math.max(...eq), mn = Math.min(...eq), r = (mx - mn) || 1; return eq.map((v, i) => `${(i / (n - 1) * 52).toFixed(1)},${(17 - (v - mn) / r * 14).toFixed(1)}`).join(' '); };
const curvaPath = (eq, W, H) => { const n = eq.length, mx = Math.max(...eq), mn = Math.min(...eq), r = (mx - mn) || 1; return eq.map((v, i) => `${(i / (n - 1) * W).toFixed(1)},${(H - (v - mn) / r * (H - 8) - 4).toFixed(1)}`).map((p, i) => (i ? 'L' : 'M') + p).join(' '); };

/* ───────── USUARIOS DE EJEMPLO (QUITAR cuando haya traders reales: DEMO = []) ───────── */
/* Usuarios de EJEMPLO retirados (24 dic 2026). El ranking de DecFreedom se llena
   solo con wallets reales: perfiles con nombre + posiciones reales de Spot. */
const DEMO = [];

let TRADERS = [];
let orden = 'desc';
let filtro = '';
let selActual = null;
let HOST = null;
let pestana = 'sig'; // por defecto los analistas de Signals. 'df' = traders DecFreedom | 'chain' = wallets externas | 'sig' = analistas | 'pro' = traders certificados
/* Signals: los cinco analistas de la casa (reglas deterministas sobre velas publicas) y los traders certificados.
   El resumen lo deja guardado la pagina de Signals (sg-resumen); si no esta o es viejo, se calcula aqui bajo
   demanda con el mismo motor (descarga velas: solo cuando se abre la pestaña). */
const SIG = { estado: 'nada', lista: [], pro: [] };
const FOTO_SIG = (id) => '/assets/img/analistas/' + id + '.webp';
async function cargarSignals(host) {
  if (SIG.estado === 'cargando' || SIG.estado === 'ok') return;
  try { const c = JSON.parse(localStorage.getItem('sg-resumen') || 'null'); if (c && Date.now() - c.t < 30 * 60000 && Array.isArray(c.lista)) { SIG.lista = c.lista; SIG.pro = c.pro || []; SIG.estado = 'ok'; pintarVentana(host); return; } } catch (_) {}
  SIG.estado = 'cargando'; pintarVentana(host);
  try {
    const m = await import('/assets/js/signals/analistas.js?v=47');
    const an = await m.cargarAnalistas();
    SIG.lista = an.map((a) => ({ id: a.id, nombre: a.n, foto: FOTO_SIG(a.id), hit: a.hit, pruebas: !!a.pruebas, puntuadas: a.puntuadas, sig: a.señales.length, won: a.won, lost: a.lost, wk: a.rSemana, coin: a.coin, iv: a.iv, estrategia: a.estrategia, capital: (m.CAPITAL && m.CAPITAL[a.id]) || null }));
    SIG.estado = 'ok';
    try { localStorage.setItem('sg-resumen', JSON.stringify({ t: Date.now(), lista: SIG.lista, pro: [] })); } catch (_) {}
  } catch (e) { console.warn('[ranking] signals:', e); SIG.estado = 'error'; }
  pintarVentana(host);
}
const filaSig = (t, i) => `<div class="rk-row rk-row--sig" data-sig="${esc(t.id)}" role="button" tabindex="0">${rango(i + 1)}
      <div class="rk-who">${avatar(t)}<div class="rk-two"><span class="rk-name">${esc(t.nombre)}</span><span class="rk-sub">${esc(t.coin || '')}${t.estrategia ? ' · ' + esc(t.estrategia) : ''}</span></div></div>
      <span class="rk-pnl">${t.capital != null ? '$' + t.capital.toLocaleString('en-US') : ''}</span></div>`;
let HL = null;           // modulo ranking-hl.js (carga perezosa)
let EXT = { estado: 'idle', personas: [] };   // idle | cargando | ok | error
const fmtUsd = (n) => { const s = n < 0 ? '-' : ''; n = Math.abs(n); return s + (n >= 1e9 ? '$' + (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? '$' + Math.round(n / 1e3) + 'k' : '$' + Math.round(n).toLocaleString('en-US')); };
const fmtPnl = (n) => (n >= 0 ? '+' : '') + fmtUsd(n);
const fmtQty = (q) => q >= 1000 ? Math.round(q).toLocaleString('en-US') : q >= 1 ? (Math.round(q * 100) / 100).toLocaleString('en-US') : q.toFixed(4);
const fecha = (t) => t ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' · ' + new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : '';
const retorno = (w, cuenta) => { const base = cuenta - w.pnl; if (!(base > 1000)) return null; const r = w.pnl / base; return Math.abs(r) > 5 ? null : r * 100; };
const EXT_ACTIVO = true;
async function cargarExternos(host) {
  if (!EXT_ACTIVO) return;
  if (EXT.estado === 'cargando' || EXT.estado === 'ok') return;
  EXT.estado = 'cargando'; pintarVentana(host);
  try {
    HL = HL || await import('./ranking-hl.js?v=4');
    const r = await HL.resumenTodos();
    const per = r.filter((x) => x.ok).map((x) => ({ ...x, nombre: x.n, wallet: x.a, pnlUsd: x.mes.pnl, pnlPct: retorno(x.mes, x.cuenta) }));
    EXT = { estado: per.length ? 'ok' : 'error', personas: per };
  } catch (_) { EXT.estado = 'error'; }
  pintarVentana(host);
}
const cuentaCon = () => { try { return (window.wallet && window.wallet.cuenta && window.wallet.cuenta()) || ''; } catch (_) { return ''; } };

/* Insignias: medalla metalica con cinta para todos. 1-3 oro, plata, bronce; del 4 en adelante
   colores propios. SVG inline, sin neon. Los degradados viven en #rk-defs. */
/* Medallas de colores para el 4 en adelante (ninguno repite oro, plata ni bronce). */
const MED_X = [
  { g: 'rk-m4', ink: '#0b1a2a', rib: '#2b4d75' },   // azul acero
  { g: 'rk-m5', ink: '#06211a', rib: '#1f6b55' },   // esmeralda
  { g: 'rk-m6', ink: '#24102a', rib: '#6a3b78' },   // ciruela
  { g: 'rk-m7', ink: '#062426', rib: '#1f6b6e' },   // verde azulado
  { g: 'rk-m8', ink: '#2a1216', rib: '#8a3f4a' },   // granate
  { g: 'rk-m9', ink: '#161a22', rib: '#4b5563' }    // grafito
];
function rango(pos) {
  let g, ink, rib;
  if (pos <= 3) { g = ['rk-m1', 'rk-m2', 'rk-m3'][pos - 1]; ink = ['#2a1e00', '#1c2229', '#2a1600'][pos - 1]; rib = ['#8f6a1a', '#6f7983', '#7a4a25'][pos - 1]; }
  else { const m = MED_X[(pos - 4) % MED_X.length]; g = m.g; ink = m.ink; rib = m.rib; }
  const fs = pos >= 100 ? 8 : pos >= 10 ? 10 : 11.5;
  return `<svg class="rk-rank rk-rank--medal" viewBox="0 0 26 30" aria-label="#${pos}"><path d="M8 0h4l1 7-3.5 2L8 0Z" fill="${rib}"/><path d="M14 0h4l-1.5 9L13 7l1-7Z" fill="${rib}" opacity=".8"/><circle cx="13" cy="18" r="11" fill="url(#${g})"/><circle cx="13" cy="18" r="8.6" fill="none" stroke="rgba(0,0,0,.28)" stroke-width=".8"/><text x="13" y="22" text-anchor="middle" font-family="IBM Plex Mono,ui-monospace,monospace" font-size="${fs}" font-weight="700" fill="${ink}">${pos}</text></svg>`;
}
const avatar = (t, cls) => t.foto
  ? `<img class="rk-ava ${cls || ''}" src="${esc(t.foto)}" alt="">`
  : `<span class="rk-ava ${cls || ''}">${esc(iniciales(t.nombre))}</span>`;
const LOGO_FIX = { BNB: 'https://raw.githubusercontent.com/trustwallet/assets/master/blockchains/smartchain/info/logo.png' };
const logo = (sym) => { const k = String(sym).toUpperCase(); const u = LOGO_FIX[k] || LOGOS[k]; return u
  ? `<img class="trk-coin" src="${esc(u)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'trk-coin',textContent:'${esc(String(sym)[0])}'))">`
  : `<span class="trk-coin">${esc(String(sym)[0])}</span>`; };

/* ───────── Ventana compacta (lobby) ───────── */
function pintarVentana(host) {
  let filas = '';
  if (pestana === 'df') {
    filas = TRADERS.slice(0, 5).map((t, i) => `<div class="rk-row">${rango(i + 1)}
      <div class="rk-who">${avatar(t)}<span class="rk-name">${esc(t.nombre)}</span></div>
      <svg class="rk-spark" viewBox="0 0 52 18">${(t.eq && t.eq.length > 1) ? `<polyline fill="none" stroke="currentColor" class="${ud(t.pnlUsd)}" stroke-width="1.5" points="${sparkPts(t.eq)}"/>` : `<line x1="0" y1="9" x2="52" y2="9" stroke="currentColor" class="${ud(t.pnlUsd)}" stroke-width="1.5" opacity=".5"/>`}</svg>
      <span class="rk-pnl ${ud(t.pnlUsd)}">${t.pnlPct == null ? fmtPnl(t.pnlUsd) : pct(t.pnlPct)}</span></div>`).join('');
  } else if (EXT.estado === 'ok') {
    filas = EXT.personas.slice(0, 5).map((t, i) => `<div class="rk-row">${rango(i + 1)}
      <div class="rk-who">${avatar(t)}<span class="rk-name">${esc(t.nombre)}</span></div>
      <svg class="rk-spark" viewBox="0 0 52 18"><polyline fill="none" stroke="currentColor" class="${ud(t.pnlUsd)}" stroke-width="1.5" points="${t.eq.length > 1 ? sparkPts(t.eq) : ''}"/></svg>
      <span class="rk-pnl ${ud(t.pnlUsd)}">${fmtPnl(t.pnlUsd)}</span></div>`).join('');
  }
  if (pestana === 'sig' && SIG.estado === 'ok') filas = [...SIG.lista].sort((a, b) => (b.wk - a.wk) || ((b.hit || 0) - (a.hit || 0))).slice(0, 6).map(filaSig).join('');
  if (pestana === 'pro' && SIG.estado === 'ok') filas = [...SIG.pro].sort((a, b) => b.wk - a.wk).slice(0, 6).map(filaSig).join('');
  const vacio = pestana === 'sig' ? (SIG.estado === 'cargando' ? '<span class="rk-spin"></span>Scoring the analysts against public candles…' : SIG.estado === 'error' ? 'Could not load market data right now. Open Signals to see them.' : 'Open Signals to see the house analysts.')
    : pestana === 'pro' ? (SIG.estado === 'cargando' ? '<span class="rk-spin"></span>Reading…' : 'No certified traders yet. The Pro Traders Program is opening: the first verified traders will appear here with their hit rate.')
    : pestana === 'df' ? 'No ranked traders yet. Trade on Spot and set a name to appear.'
    : EXT.estado === 'cargando' ? '<span class="rk-spin"></span>Reading Hyperliquid…'
    : EXT.estado === 'error' ? 'Could not reach Hyperliquid right now. Try again in a moment.'
    : 'Top on-chain traders, read live from Hyperliquid.';
  host.innerHTML = `<div class="rk-col">
    <p class="pt-eye">Ranking</p>
    <div class="rk-grid">
    <div class="rk-left">
    <div class="rk-win">
      <div class="rk-tabs" role="tablist">
        <button type="button" role="tab" class="rk-tab${pestana === 'df' ? ' on' : ''}" data-tab="df">DecFreedom traders</button>
        <button type="button" role="tab" class="rk-tab${pestana === 'chain' ? ' on' : ''}" data-tab="chain">Top on-chain wallets</button>
        <button type="button" role="tab" class="rk-tab${pestana === 'sig' ? ' on' : ''}" data-tab="sig">Signal analysts</button>
        <button type="button" role="tab" class="rk-tab${pestana === 'pro' ? ' on' : ''}" data-tab="pro">Certified signal traders</button>
      </div>
      <div class="rk-body" id="rk-open" role="button" tabindex="0">
      ${filas || `<div class="rk-empty">${vacio}</div>`}
      <div class="rk-foot"><span>${pestana === 'sig' || pestana === 'pro' ? 'Open Signals: full ranking and every call' : 'Open full ranking and track records'}</span><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div>
      </div>
    </div>
    </div>
    <div class="rk-text">
      <h2 class="rk-h">Proven on chain.</h2>
      <p class="rk-sub">Your real Spot results, ranked.</p>
      <p class="rk-p">Set a name and photo in your profile and trade on Spot: your track record builds itself from the blockchain. No screenshots, no claims, every trade verifiable. Download your official certificate and share it.</p>
      <div class="rk-acts">
        <button type="button" class="pt-gbtn" id="rk-gow"><span class="pt-gbtn__i"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 6V4.5A1.5 1.5 0 0 1 8.5 3h7A1.5 1.5 0 0 1 17 4.5V6"/><circle cx="16.5" cy="14.5" r="1.2" fill="currentColor" stroke="none"/></svg></span><span class="pt-gbtn__t">Go wallets</span></button>
        <a class="pt-gbtn" href="/modules/spot/spot"><span class="pt-gbtn__i"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v4M6 15v6M18 3v5M18 16v5"/><rect x="3.5" y="7" width="5" height="8" rx="1.2"/><rect x="15.5" y="8" width="5" height="8" rx="1.2"/></svg></span><span class="pt-gbtn__t">Go to Spot</span></a>
        <a class="pt-gbtn" href="/app?abrir=analisis" data-abrir="analisis"><span class="pt-gbtn__i"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16M8 15l3-4 3 2 4-6"/></svg></span><span class="pt-gbtn__t">Go to Analysis</span></a>
        <a class="pt-gbtn" href="/modules/listing/listing"><span class="pt-gbtn__i"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/></svg></span><span class="pt-gbtn__t">Go to Sale</span></a>
      </div>
    </div>
    </div>
  </div>`;
  const gw = $('rk-gow'); if (gw) gw.onclick = () => { if (pestana === 'sig' || pestana === 'pro') { location.href = '/signals'; return; } if (pestana === 'df') { if (TRADERS.length) abrirModal(TRADERS[0]); } else if (EXT.estado === 'ok' && EXT.personas.length) abrirModal(EXT.personas[0]); else { pestana = 'df'; pintarVentana(host); if (TRADERS.length) abrirModal(TRADERS[0]); } };
  host.querySelectorAll('.rk-tab').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); pestana = b.dataset.tab; pintarVentana(host); if (pestana === 'chain') cargarExternos(host); if (pestana === 'sig' || pestana === 'pro') cargarSignals(host); }; });
  const ab = $('rk-open'); const abre = () => { if (pestana === 'sig' || pestana === 'pro') { location.href = '/signals'; return; } if (pestana === 'df') { if (TRADERS.length) abrirModal(TRADERS[0]); } else if (EXT.estado === 'ok' && EXT.personas.length) abrirModal(EXT.personas[0]); };
  if (ab) { ab.onclick = abre; ab.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); abre(); } }; }
  host.querySelectorAll('.rk-row--sig').forEach((el) => { el.onclick = (e) => { e.stopPropagation(); abrirModalAnalista(el.dataset.sig); }; el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); abrirModalAnalista(el.dataset.sig); } }; });
}

/* ───────── Modal Track Record ───────── */
function listaOrdenada() {
  if (pestana === 'chain') { let a = EXT.personas.slice(); if (filtro) a = a.filter((t) => (t.nombre || '').toLowerCase().includes(filtro)); a.sort((x, y) => orden === 'desc' ? y.pnlUsd - x.pnlUsd : x.pnlUsd - y.pnlUsd); return a; }
  let a = TRADERS.slice();
  if (filtro) a = a.filter((t) => (t.nombre || '').toLowerCase().includes(filtro));
  a.sort((x, y) => orden === 'desc' ? y.pnlPct - x.pnlPct : x.pnlPct - y.pnlPct);
  return a;
}
const puestoDe = (t) => (pestana === 'chain' ? EXT.personas : TRADERS).findIndex((x) => x.wallet === t.wallet) + 1;
function filaLista(t, sel) {
  const der = pestana === 'chain' ? `<span class="trk-li-pnl ${ud(t.pnlUsd)}">${fmtPnl(t.pnlUsd)}</span>` : `<span class="trk-li-pnl ${ud(t.pnlUsd)}">${t.pnlPct == null ? fmtPnl(t.pnlUsd) : pct(t.pnlPct)}</span>`;
  return `<div class="trk-li${sel ? ' trk-li--sel' : ''}" data-w="${esc(t.wallet)}">${rango(puestoDe(t))}${avatar(t)}<span class="trk-li-nm">${esc(t.nombre)}</span>${der}</div>`;
}
/* Ficha de un trader de Hyperliquid: PnL 30d, cuenta, curva, posiciones, operaciones. Datos de la cadena. */
function panelPersona(t) {
  const ret = t.pnlPct;
  return `<div class="trk-hd">
      ${avatar(t, 'rk-ava--lg')}
      <div class="trk-id"><div class="trk-nm">${esc(t.nombre)} ${rango(puestoDe(t))}</div><div class="trk-sub">Hyperliquid · <a class="trk-link" href="${HL ? HL.explorador(t.wallet) : '#'}" target="_blank" rel="noopener">${esc(last4(t.wallet))} ↗</a></div></div>
      <div class="trk-tot"><span>30-day PnL</span><b class="${ud(t.pnlUsd)}">${fmtPnl(t.pnlUsd)}</b></div>
    </div>
    <div class="trk-stats">
      <div class="trk-st"><span>Account value</span><b>${fmtUsd(t.cuenta)}</b></div>
      <div class="trk-st"><span>30-day return</span><b class="${ret == null ? '' : ud(ret)}">${ret == null ? '—' : pct(ret)}</b></div>
      <div class="trk-st"><span>30-day volume</span><b>${fmtUsd(t.mes.vlm)}</b></div>
      <div class="trk-st"><span>All-time PnL</span><b class="${ud(t.total.pnl)}">${fmtPnl(t.total.pnl)}</b></div>
      <div class="trk-st" id="trk-st-win"><span>Win rate</span><b>…</b></div>
      <div class="trk-st" id="trk-st-ops"><span>Trades · 30d</span><b>…</b></div>
    </div>
    <div class="trk-card">
      <div class="trk-ch"><h4>Equity curve</h4><div class="trk-seg" id="trk-segp">${[['1D', 'dia'], ['1W', 'semana'], ['1M', 'mes'], ['ALL', 'total']].map(([l, k]) => `<button type="button" data-k="${k}"${k === 'mes' ? ' class="on"' : ''}>${l}</button>`).join('')}</div></div>
      <div id="trk-eqwrap">${curvaSvg(t.eq, t.pnlUsd >= 0)}</div>
    </div>
    <div class="trk-card" id="trk-pos"><div class="trk-ch"><h4>Open positions</h4><span class="trk-tag up"><i></i>live</span></div><div class="trk-empty"><span class="rk-spin"></span>Loading…</div></div>
    <div class="trk-card" id="trk-ops"><div class="trk-ch"><h4>Recent trades</h4><span class="trk-tag">last 30 days</span></div><div class="trk-empty"><span class="rk-spin"></span>Loading…</div></div>
    <div class="trk-card" id="trk-act"><div class="trk-ch"><h4>Assets traded</h4><span class="trk-tag">by realized PnL · 30d</span></div><div class="trk-empty"><span class="rk-spin"></span>Loading…</div></div>
    <p class="trk-note">Source: Hyperliquid on-chain data, read live. Names are the public display names set by each account on Hyperliquid. Figures include leveraged perpetuals; past results are not a guarantee. Not financial advice.</p>`;
}
function curvaSvg(eq, up) {
  if (!eq || eq.length < 2) return '<div class="trk-empty">No curve data.</div>';
  const col = up ? '#2ebd85' : '#f6465d';
  return `<svg class="trk-eq" viewBox="0 0 520 110" preserveAspectRatio="none"><defs><linearGradient id="rk-g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${col}" stop-opacity=".22"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><path d="${curvaPath(eq, 520, 110)} L520,110 L0,110 Z" fill="url(#rk-g2)"/><path d="${curvaPath(eq, 520, 110)}" fill="none" stroke="${col}" stroke-width="1.8"/></svg>`;
}
const coinLogo = (c) => logo(String(c).toUpperCase().replace(/^K/, '').replace('XAUT', 'GOLD'));
async function cargarMovs(t) {
  if (!HL) return;
  const seg = $('trk-segp'); if (seg) seg.querySelectorAll('button').forEach((b) => { b.onclick = () => { seg.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); const w = t[b.dataset.k]; const wrap = $('trk-eqwrap'); if (wrap) wrap.innerHTML = curvaSvg(w && w.curva, (w ? w.pnl : 0) >= 0); }; });
  try {
    const d = await HL.detalleDe(t.wallet);
    if (selActual !== t || !$('trk-pos')) return;
    const win = $('trk-st-win'); if (win) win.querySelector('b').textContent = !d.fillsOk || d.win == null ? '—' : d.win + '%';
    const ops = $('trk-st-ops'); if (ops) ops.querySelector('b').textContent = !d.fillsOk ? '—' : d.nOps >= 2000 ? '2,000+' : String(d.nOps);
    const sinFills = '<div class="trk-empty">Trade history could not be loaded right now.</div>';
    $('trk-pos').innerHTML = `<div class="trk-ch"><h4>Open positions</h4><span class="trk-tag up"><i></i>${d.pos.length} open</span></div>` + (d.pos.slice(0, 8).map((p) => `<div class="trk-hrow">${coinLogo(p.coin)}<div class="trk-hmid"><b>${esc(p.coin)} <i class="trk-side ${p.lado === 'Long' ? 'up' : 'down'}">${p.lado}${p.lev ? ' · ' + p.lev + 'x' : ''}</i></b><span>${esc(fmtQty(p.sz))} ${esc(p.coin)} · entry $${p.entry.toLocaleString('en-US', { maximumFractionDigits: p.entry < 10 ? 4 : 2 })}</span></div><div class="trk-hend"><span>${fmtUsd(p.valor)}</span><b class="${ud(p.upnl)}">${fmtPnl(p.upnl)}</b></div></div>`).join('') || '<div class="trk-empty">No open positions.</div>');
    $('trk-ops').innerHTML = `<div class="trk-ch"><h4>Recent trades</h4><span class="trk-tag">last 30 days</span></div>` + (!d.fillsOk ? sinFills : d.ops.slice(0, 10).map((o) => `<div class="trk-hrow">${coinLogo(o.coin)}<div class="trk-hmid"><b>${esc(o.dir)} ${esc(o.coin)}</b><span>${esc(fecha(o.t))} · ${esc(fmtQty(o.sz))} @ $${o.px.toLocaleString('en-US', { maximumFractionDigits: o.px < 10 ? 4 : 2 })}${o.n > 1 ? ' · ' + o.n + ' fills' : ''}</span></div><div class="trk-hend">${o.pnl ? `<b class="${ud(o.pnl)}">${fmtPnl(o.pnl)}</b>` : '<span>—</span>'}</div></div>`).join('') || '<div class="trk-empty">No trades in the last 30 days.</div>');
    const maxA = Math.max(1, ...d.activos.map((x) => Math.abs(x.pnl)));
    $('trk-act').innerHTML = `<div class="trk-ch"><h4>Assets traded</h4><span class="trk-tag">by realized PnL · 30d</span></div>` + (!d.fillsOk ? sinFills : d.activos.map((x) => `<div class="trk-arow">${coinLogo(x.coin)}<div class="trk-amid"><b>${esc(x.coin)}</b><i class="trk-bar"><u class="${ud(x.pnl)}" style="width:${Math.max(6, Math.abs(x.pnl) / maxA * 100)}%"></u></i></div><b class="trk-apn ${ud(x.pnl)}">${fmtPnl(x.pnl)}</b></div>`).join('') || '<div class="trk-empty">No realized trades in the last 30 days.</div>');
  } catch (_) { ['trk-pos', 'trk-ops', 'trk-act'].forEach((id) => { const e = $(id); if (e) e.querySelector('.trk-empty').textContent = 'Could not load right now.'; }); }
}
function panelTrader(t) {
  const esMio = !!(cuentaCon() && t.wallet && cuentaCon().toLowerCase() === t.wallet.toLowerCase());
  const hold = (t.holdings || []).map((h) => `<div class="trk-hrow">${logo(h.s)}<div class="trk-hmid"><b>${esc(h.s)}</b><span>${esc(h.when)}</span></div><div class="trk-hend"><span>${esc(h.amt)}</span>${h.pnlNull ? `<span>${fmtUsd(h.value || 0)}</span>` : `<b class="${ud(h.pnl)}">${usd(h.pnl)}</b>`}</div></div>`).join('');
  const assets = t.assets || [];
  const maxA = Math.max(1, ...assets.map((a) => Math.abs(a.pnl)));
  const act = assets.map((a) => `<div class="trk-arow">${logo(a.s)}<div class="trk-amid"><b>${esc(a.s)}</b><i class="trk-bar"><u class="${ud(a.pnl)}" style="width:${Math.max(6, Math.abs(a.pnl) / maxA * 100)}%"></u></i></div><b class="trk-apn ${ud(a.pnl)}">${usd(a.pnl)}</b></div>`).join('');
  const val = (x, suf) => (x == null ? '—' : (suf || '') + x);
  return `<div class="trk-hd">
      ${avatar(t, 'rk-ava--lg')}
      <div class="trk-id"><div class="trk-nm">${esc(t.nombre)} ${rango(puestoDe(t))}</div><div class="trk-sub">${esc(last4(t.wallet))}${t.since ? ' · Active ' + esc(t.since) : ''}</div></div>
      <div class="trk-tot"><span>Open PnL</span><b class="${ud(t.pnlUsd)}">${usd(t.pnlUsd)}</b></div>
    </div>
    ${esMio ? `<div class="trk-dlrow"><button class="trk-dl" id="trk-dl" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16"/></svg>Download</button><span class="trk-dlnote">Only visible on your own profile.</span></div>` : ''}
    <div class="trk-stats">
      <div class="trk-st"><span>Open PnL %</span><b class="${t.pnlPct == null ? '' : ud(t.pnlPct)}">${t.pnlPct == null ? '—' : pct(t.pnlPct)}</b></div>
      <div class="trk-st"><span>Win rate</span><b>${val(t.win, '') }${t.win == null ? '' : '%'}</b></div>
      <div class="trk-st"><span>Trades</span><b>${val(t.trades)}</b></div>
      <div class="trk-st"><span>Best trade</span><b class="${t.best == null ? '' : 'up'}">${t.best == null ? '—' : usd(t.best)}</b></div>
      <div class="trk-st"><span>Volume</span><b>${t.vol == null ? '—' : '$' + (t.vol / 1000).toFixed(1) + 'k'}</b></div>
      <div class="trk-st"><span>Base capital</span><b>${t.base == null ? '—' : '$' + Math.round(t.base).toLocaleString('en-US')}</b></div>
    </div>
    ${(t.eq && t.eq.length > 1) ? `<div class="trk-card">
      <div class="trk-ch"><h4>Equity curve</h4></div>
      <svg class="trk-eq" viewBox="0 0 520 110" preserveAspectRatio="none"><defs><linearGradient id="rk-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2ebd85" stop-opacity=".22"/><stop offset="1" stop-color="#2ebd85" stop-opacity="0"/></linearGradient></defs><path d="${curvaPath(t.eq, 520, 110)} L520,110 L0,110 Z" fill="url(#rk-g)"/><path d="${curvaPath(t.eq, 520, 110)}" fill="none" stroke="#2ebd85" stroke-width="1.8"/></svg>
    </div>` : ''}
    <div class="trk-card"><div class="trk-ch"><h4>Current holdings</h4><span class="trk-tag up"><i></i>live</span></div>${hold || '<div class="trk-empty">No open positions.</div>'}</div>
    ${act ? `<div class="trk-card"><div class="trk-ch"><h4>Assets traded</h4><span class="trk-tag">open · by PnL</span></div>${act}</div>` : ''}
    <p class="trk-note">Figures above are this trader's OPEN Spot positions, valued live on BNB Smart Chain. Win rate, trade count and equity curve build from closed-trade history (coming soon). Not financial advice.</p>`;
}
function pintarModal(sel) {
  selActual = sel;
  const lista = listaOrdenada();
  $('trk-list').innerHTML = lista.map((t) => filaLista(t, t.wallet === sel.wallet)).join('') || '<div class="trk-empty" style="padding:14px 12px">No trader found.</div>';
  $('trk-main').innerHTML = pestana === 'chain' ? panelPersona(sel) : panelTrader(sel);
  if (pestana === 'chain') cargarMovs(sel);
  $('trk-list').querySelectorAll('.trk-li').forEach((el) => { el.onclick = () => { const t = (pestana === 'chain' ? EXT.personas : TRADERS).find((x) => x.wallet === el.dataset.w); if (t) pintarModal(t); }; });
  const dl = $('trk-dl'); if (dl) dl.onclick = () => descargarCert(sel);
  const seg = $('trk-main').querySelector('.trk-seg'); if (seg) seg.querySelectorAll('button').forEach((b) => { b.onclick = () => { seg.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); }; });
}
function abrirModal(sel) {
  if (!sel) return;
  let ov = $('trk-ov');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'trk-ov'; ov.id = 'trk-ov';
    ov.innerHTML = `<div class="trk" role="dialog" aria-modal="true" aria-label="Ranking">
      <div class="trk-top">
        <span class="trk-pill">Ranking</span>
        <button type="button" class="trk-pill trk-pill--btn" id="trk-swap">Top on-chain wallets</button>
        <span class="trk-pill trk-pill--ok"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M8 12.4l2.6 2.6 5.4-6" fill="none" stroke="#06100b" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>Verified on-chain</span>
        <button class="trk-x" id="trk-x" type="button" aria-label="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <div class="trk-body">
        <div class="trk-side">
          <div class="trk-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4-4"/></svg><input type="text" id="trk-q" placeholder="Search trader" autocomplete="off"><button class="trk-sort" id="trk-sort" type="button" title="Sort by performance"><svg id="trk-sort-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></div>
          <div class="trk-list" id="trk-list"></div>
        </div>
        <div class="trk-main" id="trk-main"></div>
      </div></div>`;
    ($('pt') || document.body).appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) cerrarModal(); });
    $('trk-x').onclick = cerrarModal;
    $('trk-swap').onclick = async () => {
      const b = $('trk-swap');
      if (pestana === 'df') {
        pestana = 'chain'; if (HOST) pintarVentana(HOST);
        if (EXT.estado !== 'ok') { b.disabled = true; b.innerHTML = '<span class="rk-spin"></span>Reading Hyperliquid…'; await cargarExternos(HOST); b.disabled = false; }
        if (EXT.estado === 'ok' && EXT.personas.length) { filtro = ''; $('trk-q').value = ''; actualizarCabecera(); pintarModal(EXT.personas[0]); }
        else { pestana = 'df'; if (HOST) pintarVentana(HOST); actualizarCabecera(); }
      } else {
        pestana = 'df'; if (HOST) pintarVentana(HOST); filtro = ''; $('trk-q').value = ''; actualizarCabecera(); if (TRADERS.length) pintarModal(TRADERS[0]);
      }
    };
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ov.style.display !== 'none') cerrarModal(); });
    $('trk-q').oninput = (e) => { filtro = (e.target.value || '').trim().toLowerCase(); pintarModal(selActual || sel); };
    $('trk-sort').onclick = () => { orden = orden === 'desc' ? 'asc' : 'desc'; const ic = $('trk-sort-ic'); if (ic) ic.style.transform = orden === 'asc' ? 'rotate(180deg)' : ''; pintarModal(selActual || sel); };
  }
  ov.style.display = 'grid';
  document.documentElement.style.overflow = 'hidden';
  actualizarCabecera();
  pintarModal(sel);
}
function actualizarCabecera() {
  const ov = $('trk-ov'); if (!ov) return;
  const vb = ov.querySelector('.trk-pill--ok'); if (vb) vb.lastChild.textContent = pestana === 'chain' ? 'Live from Hyperliquid' : 'Verified on-chain';
  const b = $('trk-swap'); if (b) { b.textContent = pestana === 'chain' ? 'DecFreedom traders' : 'Top on-chain wallets'; b.classList.toggle('on', pestana === 'chain'); }
}
function cerrarModal() { const ov = $('trk-ov'); if (ov) ov.style.display = 'none'; document.documentElement.style.overflow = ''; }

/* ───────── Popup de analista (desempeño de su estrategia · desde su backtest) ───────── */
const BT_CACHE = {};
async function fetchBacktest(id) {
  if (BT_CACHE[id] !== undefined) return BT_CACHE[id];
  try { const r = await fetch('/assets/js/signals/backtests/' + id + '.json?v=3'); BT_CACHE[id] = r.ok ? await r.json() : null; } catch (_) { BT_CACHE[id] = null; }
  return BT_CACHE[id];
}
let anaSel = null;
const filaAna = (t, sel) => `<div class="trk-li${sel ? ' trk-li--sel' : ''}" data-ana="${esc(t.id)}">${avatar(t)}<span class="trk-li-nm">${esc(t.nombre)}</span><span class="trk-li-pnl">${esc(t.coin || '')}</span></div>`;
function panelAnalista(t, bt) {
  const cap = t.capital != null ? '$' + t.capital.toLocaleString('en-US') : '—';
  const head = `<div class="trk-hd">${avatar(t, 'rk-ava--lg')}<div class="trk-id"><div class="trk-nm">${esc(t.nombre)}</div><div class="trk-sub">${esc(t.coin || '')}${t.estrategia ? ' · ' + esc(t.estrategia) : ''}${t.iv ? ' · ' + esc(t.iv) : ''}</div></div><div class="trk-tot"><span>Capital del analista</span><b>${cap}</b></div></div>`;
  const irSignals = `<a class="trk-dl trk-dl--go" href="/signals?trader=${encodeURIComponent(t.id)}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>Abrir en Signals</a>`;
  if (!bt || !bt.resumen) {
    return head + `<div class="trk-card"><div class="trk-empty" style="padding:26px 16px;text-align:center;line-height:1.6">Backtest en preparación para este analista.<br>Ábrelo en Signals para ver sus señales en vivo.</div></div>` + irSignals;
  }
  const R = bt.resumen, M = bt.meta, up = R.retornoPct >= 0;
  const eq = [M.capitalInicial].concat(bt.operaciones.map((o) => o.capital));
  const st = (l, v, c) => `<div class="trk-st"><span>${l}</span><b class="${c || ''}">${v}</b></div>`;
  return head
    + `<div class="trk-stats">`
    + st('Retorno 6m', (R.retornoPct >= 0 ? '+' : '') + R.retornoPct + '%', up ? 'up' : 'down')
    + st('Bajón máximo', R.ddMax + '%', 'down')
    + st('Operaciones', R.señales + ' · ' + R.porDia + '/día')
    + st('Acierto', R.aciertoPct + '%')
    + st('Meses verdes', ((R.meses || 0) - (R.mesesNeg || 0)) + '/' + (R.meses || 0), 'up')
    + st('Capital', '$' + M.capitalInicial.toLocaleString('en-US') + ' → $' + R.capitalFinal.toLocaleString('en-US'), up ? 'up' : 'down')
    + `</div>`
    + `<div class="trk-card"><div class="trk-ch"><h4>Curva de capital</h4></div>${curvaSvg(eq, up)}</div>`
    + irSignals
    + `<p class="trk-note">Backtest de 6 meses sobre velas reales de Binance, comisiones de futuros. Mismo motor que publica en vivo; recomputable por cada navegador. Las señales son análisis, no asesoría financiera.</p>`;
}
async function pintarModalAna(id) {
  anaSel = id;
  const t = SIG.lista.find((x) => x.id === id) || { id, nombre: id };
  if ($('ana-list')) $('ana-list').innerHTML = SIG.lista.map((x) => filaAna(x, x.id === id)).join('');
  if ($('ana-main')) $('ana-main').innerHTML = `<div class="trk-empty" style="padding:34px"><span class="rk-spin"></span>Cargando…</div>`;
  const bt = await fetchBacktest(id);
  if (anaSel !== id || !$('ana-main')) return;
  $('ana-main').innerHTML = panelAnalista(t, bt);
  $('ana-list').querySelectorAll('.trk-li').forEach((el) => { el.onclick = () => pintarModalAna(el.dataset.ana); });
}
function abrirModalAnalista(id) {
  let ov = $('ana-ov');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'trk-ov'; ov.id = 'ana-ov';
    ov.innerHTML = `<div class="trk" role="dialog" aria-modal="true" aria-label="Analistas de Signals">
      <div class="trk-top">
        <span class="trk-pill">Signals</span>
        <span class="trk-pill trk-pill--ok"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="M8 12.4l2.6 2.6 5.4-6" fill="none" stroke="#06100b" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>Backtest verificable</span>
        <button class="trk-x" id="ana-x" type="button" aria-label="Cerrar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
      </div>
      <div class="trk-body"><div class="trk-side"><div class="trk-list" id="ana-list"></div></div><div class="trk-main" id="ana-main"></div></div></div>`;
    ($('pt') || document.body).appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) cerrarAna(); });
    $('ana-x').onclick = cerrarAna;
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('ana-ov') && $('ana-ov').style.display !== 'none') cerrarAna(); });
  }
  ov.style.display = 'flex'; document.documentElement.style.overflow = 'hidden';
  pintarModalAna(id);
}
function cerrarAna() { const ov = $('ana-ov'); if (ov) ov.style.display = 'none'; document.documentElement.style.overflow = ''; }

/* ───────── Certificado descargable (canvas PNG, lenguaje plano de la marca) ───────── */
function descargarCert(t) {
  try {
    const S = 2, W = 560 * S, H = 760 * S, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); const cx = W / 2;
    const MONO = '"IBM Plex Mono",ui-monospace,Menlo,monospace', DISP = '"Chakra Petch",system-ui,sans-serif';
    x.fillStyle = '#07090c'; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(232,184,75,.45)'; x.lineWidth = 1 * S; x.strokeRect(18 * S, 18 * S, W - 36 * S, H - 36 * S);
    const hair = (y) => { x.strokeStyle = 'rgba(255,255,255,.08)'; x.lineWidth = 1 * S; x.beginPath(); x.moveTo(46 * S, y); x.lineTo(W - 46 * S, y); x.stroke(); };
    const draw = (lg) => {
      let y = 54 * S;
      if (lg) { const lw = 200 * S, lh = lw * lg.height / lg.width; x.drawImage(lg, cx - lw / 2, 44 * S, lw, lh); y = 44 * S + lh + 26 * S; }
      x.textAlign = 'center'; x.fillStyle = '#E8B84B'; x.font = `600 ${10.5 * S}px ${MONO}`; x.fillText('CERTIFICATE OF PERFORMANCE', cx, y); y += 32 * S;
      const ar = 34 * S; x.beginPath(); x.arc(cx, y + ar, ar, 0, 7); x.fillStyle = '#12161c'; x.fill(); x.lineWidth = 1.5 * S; x.strokeStyle = '#E8B84B'; x.stroke();
      x.fillStyle = '#eaecef'; x.font = `600 ${22 * S}px ${MONO}`; x.fillText(iniciales(t.nombre), cx, y + ar + 8 * S); y += ar * 2 + 26 * S;
      x.fillStyle = '#eaecef'; x.font = `700 ${25 * S}px ${DISP}`; x.fillText(t.nombre, cx, y); y += 20 * S;
      x.fillStyle = '#79838f'; x.font = `${12 * S}px ${MONO}`; x.fillText(`${last4(t.wallet)}  ·  Rank #${puestoDe(t)}  ·  Active ${t.since}`, cx, y); y += 30 * S;
      hair(y); y += 34 * S;
      x.fillStyle = '#79838f'; x.font = `600 ${10.5 * S}px ${MONO}`; x.fillText('TOTAL PROFIT', cx, y); y += 54 * S;
      x.fillStyle = t.pnlUsd >= 0 ? '#2ebd85' : '#f6465d'; x.font = `600 ${54 * S}px ${MONO}`; x.fillText(usd(t.pnlUsd), cx, y); y += 34 * S;
      x.fillStyle = '#a7b0bb'; x.font = `${13 * S}px ${MONO}`; x.fillText(`${pct(t.pnlPct)} return   ·   ${t.win}% win rate`, cx, y); y += 34 * S;
      hair(y); y += 30 * S;
      const gx = 60 * S, gw = W - 120 * S, gh = 84 * S, mx = Math.max(...t.eq), mn = Math.min(...t.eq), r = (mx - mn) || 1;
      x.beginPath(); t.eq.forEach((v, i) => { const px = gx + i / (t.eq.length - 1) * gw, py = y + gh - (v - mn) / r * gh; i ? x.lineTo(px, py) : x.moveTo(px, py); });
      x.strokeStyle = '#2ebd85'; x.lineWidth = 1.8 * S; x.stroke(); y += gh + 32 * S;
      const st = [['TRADES', String(t.trades)], ['BEST TRADE', usd(t.best)], ['VOLUME', '$' + (t.vol / 1000).toFixed(1) + 'k'], ['BASE CAPITAL', '$' + t.base.toLocaleString('en-US')]];
      const bw = (W - 92 * S - 30 * S) / 4; let bx = 46 * S;
      st.forEach((s, i) => { x.strokeStyle = 'rgba(255,255,255,.1)'; x.lineWidth = 1 * S; rr(x, bx, y, bw, 56 * S, 10 * S); x.stroke(); x.textAlign = 'center'; x.fillStyle = '#565f6b'; x.font = `600 ${8.5 * S}px ${MONO}`; x.fillText(s[0], bx + bw / 2, y + 20 * S); x.fillStyle = i === 1 ? '#2ebd85' : '#eaecef'; x.font = `600 ${14 * S}px ${MONO}`; x.fillText(s[1], bx + bw / 2, y + 42 * S); bx += bw + 10 * S; });
      y = H - 52 * S;
      x.textAlign = 'left'; x.fillStyle = '#2ebd85'; x.font = `600 ${10.5 * S}px ${MONO}`; x.fillText('Verified on-chain', 50 * S, y);
      x.fillStyle = '#565f6b'; x.font = `${9 * S}px ${MONO}`; x.fillText('Non-custodial · BNB Smart Chain', 50 * S, y + 15 * S);
      x.textAlign = 'right'; x.fillStyle = '#79838f'; x.fillText('Issued ' + new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), W - 50 * S, y);
      x.fillText('decfreedom.com', W - 50 * S, y + 15 * S);
      c.toBlob((b) => { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = `decfreedom-track-record-${t.nombre}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/png');
    };
    const img = new Image(); img.onload = () => draw(img); img.onerror = () => draw(null); img.src = '/assets/img/cco-full.webp';
  } catch (_) {}
}
function rr(x, px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }

/* ───────── Datos reales (defensivo): perfiles con nombre + PnL on-chain de Spot ───────── */
const SPOT_ADDR = '0x18f8d4BCE71CF169Abf3fd7ba799b76069B0CfC6';
const SPOT_ABI = [
  'function posicionesDe(address w) view returns (uint256[])',
  'function posicionInfo(uint256 id) view returns (tuple(address user, address coin, bool esShort, uint256 qty, uint256 costo, uint256 refQty, uint256 floorOut, uint40 t, bool abierta))'
];
let _prov = null;
const lectorBSC = () => (_prov = _prov || new ethers.JsonRpcProvider('https://bsc-rpc.publicnode.com', 56, { staticNetwork: true }));

/* Mapa direccion -> {sym, dec, ref} con las mismas listas que usa la plataforma. */
let _byAddr = null;
function byAddr() {
  if (_byAddr) return _byAddr;
  const m = {};
  const WBNB = '0xbb4cdb9cbd36b01bd1cbaebf2de08d9173bc095c';
  m[WBNB] = { sym: 'BNB', dec: 18, ref: 0 };
  try { for (const t of LISTA_MONEDAS) { if (t.address) m[t.address.toLowerCase()] = { sym: t.simbolo, dec: +t.decimals || 18, ref: +t.precioUSD || 0 }; } } catch (_) {}
  try { for (const [k, v] of Object.entries(EXTRA)) { if (v && v.address) m[v.address.toLowerCase()] = { sym: k, dec: +v.decimals || 18, ref: 0 }; } } catch (_) {}
  _byAddr = m; return m;
}
const ESTABLE = (s) => ['USDT', 'USDC', 'DAI', 'BUSD', 'FDUSD', 'TUSD'].includes(String(s).toUpperCase());
const _pxCache = {};
/* Precio USD por el espejo de datos de Binance (el feed-shim reescribe el host); respaldo: precio de tokens.js. */
async function precioUSD(sym, ref) {
  const S = String(sym).toUpperCase();
  if (ESTABLE(S)) return 1;
  if (_pxCache[S] != null) return _pxCache[S];
  const base = S === 'BTCB' ? 'BTC' : S === 'WETH' ? 'ETH' : S === 'WBNB' ? 'BNB' : S;
  try {
    const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 9000);
    const r = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=' + base + 'USDT', { signal: ctl.signal });
    clearTimeout(to);
    if (r.ok) { const j = await r.json(); const v = Number(j.price); if (v > 0) return (_pxCache[S] = v); }
  } catch (_) {}
  return (_pxCache[S] = (ref > 0 ? ref : 0));
}

/* Lee las posiciones ABIERTAS de una wallet en Spot y las valora en USD.
   Unidades (del open path de contrato.js): costo = USDT 18 dec = base en USD; qty en decimales de la moneda. */
async function posicionesReales(wallet) {
  const c = new ethers.Contract(SPOT_ADDR, SPOT_ABI, lectorBSC());
  let ids = [];
  try { ids = await c.posicionesDe(wallet); } catch (_) { return null; }
  const map = byAddr();
  const hold = []; let pnlUsd = 0, base = 0, valor = 0; const porSym = {}; let tMin = 0;
  for (const id of ids) {
    let i; try { i = await c.posicionInfo(id); } catch (_) { continue; }
    if (!i.abierta) continue;
    const meta = map[String(i.coin).toLowerCase()] || { sym: '?', dec: 18, ref: 0 };
    const qty = Number(ethers.formatUnits(i.qty, meta.dec));
    const costo = Number(ethers.formatUnits(i.costo, 18));       // USDT 18 dec = USD
    if (!(qty > 0) || !(costo > 0)) continue;
    const px = await precioUSD(meta.sym, meta.ref);
    const val = qty * px;
    // Short: el PnL se invierte y depende del colateral; no lo afirmamos aun. Solo longs cuentan al PnL.
    const pnl = i.esShort ? null : (px > 0 ? val - costo : null);
    base += costo; if (px > 0) valor += val;
    if (pnl != null) { pnlUsd += pnl; porSym[meta.sym] = (porSym[meta.sym] || 0) + pnl; }
    const tt = Number(i.t) * 1000; if (!tMin || (tt && tt < tMin)) tMin = tt;
    hold.push({ s: meta.sym, amt: fmtQtyR(qty) + ' ' + meta.sym, when: (i.esShort ? 'Short · ' : '') + 'Opened ' + fechaCorta(tt), pnl: pnl == null ? 0 : pnl, pnlNull: pnl == null, value: val });
  }
  if (!hold.length) return { vacio: true };
  const assets = Object.entries(porSym).map(([s, pnl]) => ({ s, pnl })).sort((a, b) => Math.abs(b.pnl) - Math.abs(a.pnl)).slice(0, 6);
  return { pnlUsd, base, valor, holdings: hold, assets, since: fechaCorta(tMin) };
}
const fmtQtyR = (q) => q >= 1000 ? Math.round(q).toLocaleString('en-US') : q >= 1 ? (Math.round(q * 1000) / 1000).toLocaleString('en-US') : q.toPrecision(3);
const fechaCorta = (t) => t ? new Date(t).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' }) : '';

async function cargarReales() {
  try {
    const perfiles = await listarPerfiles(300);
    if (!perfiles || !perfiles.length) return [];
    const out = [];
    for (const p of perfiles) {
      if (!p.wallet) continue;
      const r = await posicionesReales(p.wallet);
      if (!r || r.vacio) continue;                      // solo aparecen wallets con posiciones reales
      out.push({ nombre: p.nombre, foto: p.foto, wallet: p.wallet,
        pnlUsd: r.pnlUsd, pnlPct: r.base > 0 ? r.pnlUsd / r.base * 100 : null,
        base: r.base, valor: r.valor, holdings: r.holdings, assets: r.assets, since: r.since,
        win: null, trades: null, best: null, vol: null, eq: null, real: true });
    }
    out.sort((a, b) => b.pnlUsd - a.pnlUsd);
    return out;
  } catch (_) { return []; }
}

export async function montarRanking(host) {
  if (!host) return;
  HOST = host;
  inyectarCSS();
  TRADERS = DEMO.slice();   // vacio: se llena con cargarReales()
  try { pintarVentana(host); } catch (_) {}
  if (pestana === 'sig' || pestana === 'pro') { try { cargarSignals(host); } catch (_) {} }
  try { const reales = await cargarReales(); if (reales && reales.length) { TRADERS = reales; if (pestana === 'df') pintarVentana(host); } } catch (_) {}
}

function inyectarCSS() {
  if ($('rk-css')) return;
  const s = document.createElement('style'); s.id = 'rk-css'; s.textContent = CSS; document.head.appendChild(s);
  const d = document.createElement('div'); d.id = 'rk-defs'; d.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
  d.innerHTML = `<svg width="0" height="0" aria-hidden="true"><defs>
    <radialGradient id="rk-m1" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#fbe6a8"/><stop offset=".45" stop-color="#E8B84B"/><stop offset="1" stop-color="#9a7320"/></radialGradient>
    <radialGradient id="rk-m2" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#c3ccd6"/><stop offset="1" stop-color="#737d88"/></radialGradient>
    <radialGradient id="rk-m3" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f6d0ae"/><stop offset=".45" stop-color="#cf8a52"/><stop offset="1" stop-color="#7a4a25"/></radialGradient>
    <radialGradient id="rk-m4" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#bfe0ff"/><stop offset=".45" stop-color="#5c93c9"/><stop offset="1" stop-color="#1f3f66"/></radialGradient>
    <radialGradient id="rk-m5" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#bff3dd"/><stop offset=".45" stop-color="#3fa883"/><stop offset="1" stop-color="#145542"/></radialGradient>
    <radialGradient id="rk-m6" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#ecd0f5"/><stop offset=".45" stop-color="#a06bb3"/><stop offset="1" stop-color="#4f2a5c"/></radialGradient>
    <radialGradient id="rk-m7" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#c2f1f3"/><stop offset=".45" stop-color="#3fa3a8"/><stop offset="1" stop-color="#145255"/></radialGradient>
    <radialGradient id="rk-m8" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#f7c9cf"/><stop offset=".45" stop-color="#c0616f"/><stop offset="1" stop-color="#5e2630"/></radialGradient>
    <radialGradient id="rk-m9" cx="35%" cy="30%" r="80%"><stop offset="0" stop-color="#e3e8ef"/><stop offset=".45" stop-color="#8b95a3"/><stop offset="1" stop-color="#3b434e"/></radialGradient>
  </defs></svg>`;
  document.body.appendChild(d);
}

const CSS = `
/* Seccion mas compacta que el bloque anterior para que la foto de fondo (cover) no haga zoom. */
#pt .pt-end__in:has(> #rk-mount){padding:46px 0 50px}
/* La seccion mide lo que mide la foto a todo el ancho (1884x835): con 'cover' se ve entera.
   Lleva el MISMO velo y la misma mascara que el resto de fondos del lobby (.pt-art):
   oscuro a la izquierda, donde va el contenido, y la foto respira a la derecha. */
#pt .pt-end:has(#rk-mount){min-height:calc(100vw * 835 / 1884);display:flex;align-items:center}
#pt .pt-end:has(#rk-mount) > .pt-wrap{width:100%}
#pt .pt-end__in:has(> #rk-mount){max-width:min(1120px,100%)}
#pt .rk-col{width:100%}
#pt .rk-col .pt-eye{margin-bottom:12px}
#pt .rk-grid{display:grid;grid-template-columns:minmax(0,520px) 1fr;gap:0 44px;align-items:start}
#pt .rk-left{min-width:0}
/* Texto a la derecha, separado por una linea vertical dorada que se apaga en los extremos. */
#pt .rk-text{position:relative;padding:6px 0 0 48px;align-self:stretch;display:flex;flex-direction:column}

#pt .rk-text .rk-p{margin-bottom:0}
#pt .rk-text::before{content:"";position:absolute;left:0;top:0;bottom:0;width:1px;background:linear-gradient(180deg,transparent,var(--gold) 14%,var(--gold) 86%,transparent)}
#pt .rk-h{font-family:var(--disp);font-weight:700;font-size:clamp(26px,2.6vw,38px);line-height:1.1;letter-spacing:-.012em;color:var(--ink);margin:0 0 10px;white-space:nowrap}
#pt .rk-sub{font-family:var(--disp);font-weight:600;font-size:clamp(16px,1.5vw,20px);color:var(--gold);margin:0 0 14px}
#pt .rk-p{font-size:14.5px;line-height:1.66;color:var(--ink2);margin:0;max-width:44ch}
@media(max-width:1000px){#pt .rk-grid{grid-template-columns:1fr;gap:22px}#pt .rk-text{order:-1;padding:0;align-self:auto}#pt .rk-acts{padding-top:18px}#pt .rk-tab{font-size:12px;padding:0 6px}#pt .rk-text::before{display:none}#pt .rk-p{max-width:none}}

/* Ventana */
#pt .rk-win{border:1px solid var(--line2);border-radius:14px;background:rgba(9,12,16,.97);margin:0;transition:border-color .16s;overflow:hidden}
#pt .rk-win:hover{border-color:rgba(232,184,75,.5)}
#pt .rk-body{cursor:pointer;min-height:303px;display:flex;flex-direction:column}
#pt .rk-body .rk-empty{flex:1;display:grid;place-items:center}
#pt .rk-foot{margin-top:auto}
/* Selector superior: dos pestañas, la activa con borde inferior dorado. */
#pt .rk-tabs{display:grid;grid-template-columns:1fr 1fr;border-bottom:1px solid rgba(255,255,255,.07);background:rgba(255,255,255,.02)}
#pt .rk-tabs .rk-tab:nth-child(-n+2){border-bottom:1px solid rgba(255,255,255,.07)}
#pt .rk-tabs .rk-tab.on:nth-child(-n+2){border-bottom-color:var(--gold)}
#pt .rk-row--sig{text-decoration:none;grid-template-columns:26px 1fr 64px;height:auto;min-height:48px;padding:7px 16px}
#pt .rk-two{display:flex;flex-direction:column;min-width:0;gap:1px}
#pt .rk-two .rk-name{line-height:1.2}
#pt .rk-row--sig:hover{background:rgba(255,255,255,.03)}
#pt .rk-sub{font-family:var(--mono);font-size:10px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pt .rk-tab{appearance:none;background:none;border:0;border-bottom:2px solid transparent;height:40px;padding:0 8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-family:var(--display);font-size:12.5px;font-weight:700;color:var(--ink3);cursor:pointer;white-space:nowrap}
#pt .rk-tab:hover{color:var(--ink2)}
#pt .rk-tab.on{color:var(--gold);border-bottom-color:var(--gold);background:rgba(232,184,75,.05)}
#pt .rk-head{display:flex;align-items:center;gap:10px;padding:12px 16px;border-bottom:1px solid rgba(255,255,255,.07)}
#pt .rk-ttl{font-family:var(--mono);font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--ink2)}
#pt .rk-live{display:inline-flex;align-items:center;gap:6px;font-family:var(--mono);font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--up)}
#pt .rk-live i{width:5px;height:5px;border-radius:50%;background:var(--up);animation:rk-p 1.8s ease-in-out infinite}
@keyframes rk-p{0%,100%{opacity:1}50%{opacity:.35}}
#pt .rk-all{margin-left:auto;font-family:var(--mono);font-size:11px;color:var(--gold)}
#pt .rk-row{display:grid;grid-template-columns:26px 1fr 52px 58px;gap:12px;align-items:center;height:44px;padding:0 16px;border-bottom:1px solid rgba(255,255,255,.06)}
#pt .rk-who{display:flex;align-items:center;gap:9px;min-width:0}
#pt .rk-name{font-size:13px;font-weight:600;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pt .rk-spark{width:52px;height:18px;display:block;color:var(--ink3)}
#pt .rk-spark .up{color:var(--up)}#pt .rk-spark .down{color:var(--down)}
#pt .rk-pnl{font-family:var(--mono);font-size:12.5px;font-weight:600;text-align:right;white-space:nowrap}
#pt .rk-empty,#pt .trk-empty{padding:28px 20px;text-align:center;font-family:var(--mono);font-size:11.5px;color:var(--ink3);line-height:1.5}
#pt .rk-foot{display:flex;align-items:center;justify-content:center;gap:7px;padding:11px;font-family:var(--mono);font-size:10.5px;color:var(--ink3)}
#pt .rk-foot svg{color:var(--gold);transition:transform .16s}
#pt .rk-win:hover .rk-foot{color:var(--ink2)}#pt .rk-win:hover .rk-foot svg{transform:translateX(3px)}
#pt .rk-row--eth{grid-template-columns:26px 1fr auto}
#pt .rk-who2{display:flex;flex-direction:column;min-width:0;line-height:1.15}
#pt .rk-role{font-family:var(--mono);font-size:10px;color:var(--ink3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
#pt .rk-usd{font-family:var(--mono);font-size:12.5px;font-weight:600;color:var(--ink);white-space:nowrap}
#pt .rk-spin{display:inline-block;width:12px;height:12px;border-radius:50%;border:2px solid rgba(232,184,75,.25);border-top-color:var(--gold);animation:rk-rot .8s linear infinite;vertical-align:-2px;margin-right:8px}
@keyframes rk-rot{to{transform:rotate(360deg)}}
#pt .trk-side{font-style:normal;font-family:var(--mono);font-size:10px;font-weight:600;margin-left:6px}
#pt .trk-link{color:var(--gold);text-decoration:none;font-family:var(--mono);font-size:11px}
#pt .trk-link:hover{text-decoration:underline}
#pt .trk-note{font-family:var(--mono);font-size:10.5px;line-height:1.55;color:var(--ink4);margin:4px 0 0}
/* Cuatro botones iguales en rejilla 2x2, alineados con el texto. */
#pt .rk-acts{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:auto;padding-top:22px;max-width:440px}
#pt .rk-acts .pt-gbtn{display:flex;width:100%;cursor:pointer}
#pt .rk-acts .pt-gbtn__t{white-space:nowrap}

/* Rango y avatar (compartidos) */
#pt .rk-rank{display:inline-grid;place-items:center;width:26px;height:26px;flex:0 0 auto;font-family:var(--mono);font-size:11px;font-weight:600;color:var(--ink3);line-height:1}
#pt svg.rk-rank--medal{height:30px;margin-top:-3px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45))}
#pt .trk-nm svg.rk-rank{width:28px;height:32px}
#pt .rk-ava{width:26px;height:26px;border-radius:50%;flex:0 0 auto;object-fit:cover;display:inline-grid;place-items:center;border:1px solid var(--line2);background:var(--surf);font-family:var(--mono);font-size:9.5px;font-weight:600;color:var(--ink2);line-height:1}
#pt .rk-ava--lg{width:48px;height:48px;font-size:15px;border-color:rgba(232,184,75,.6)}

/* Modal */
#pt .trk-ov{position:fixed;inset:0;z-index:120;background:rgba(0,0,0,.78);backdrop-filter:blur(6px);-webkit-backdrop-filter:blur(6px);display:grid;place-items:center;padding:20px}
#pt .trk{width:min(940px,100%);max-height:88vh;display:flex;flex-direction:column;border-radius:16px;overflow:hidden;background:#0a0d11;border:1px solid var(--line2);box-shadow:0 30px 80px rgba(0,0,0,.7)}
#pt .trk-top{display:flex;align-items:center;gap:8px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.07)}
#pt .trk-pill{display:inline-flex;align-items:center;gap:7px;height:32px;padding:0 13px;border-radius:9px;border:1px solid var(--line2);background:rgba(255,255,255,.025);font-family:var(--display);font-size:13px;font-weight:700;color:var(--ink);white-space:nowrap}
#pt .trk-pill--btn{cursor:pointer;color:var(--gold);border-color:rgba(232,184,75,.45);background:rgba(232,184,75,.06);font-size:12.5px}
#pt .trk-pill--btn:hover{background:rgba(232,184,75,.14)}
#pt .trk-pill--btn.on{color:var(--ink);border-color:var(--gold-lo);background:rgba(255,255,255,.03)}
#pt .trk-pill--btn::before{content:'';width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.8}
#pt .trk-pill--btn:disabled{opacity:.7;cursor:default}
#pt .trk-pill--ok{margin-left:auto;font-family:var(--mono);font-size:11px;font-weight:500;color:var(--up);border-color:rgba(46,189,133,.35);background:rgba(46,189,133,.06)}
#pt .trk-pill--ok svg{width:14px;height:14px;flex:0 0 auto}
#pt .trk-x{width:32px;height:32px;flex:0 0 auto;border-radius:9px;border:1px solid var(--line2);background:rgba(255,255,255,.025);color:var(--ink2);display:grid;place-items:center;cursor:pointer;padding:0}
#pt .trk-x svg{width:15px;height:15px}#pt .trk-x:hover{border-color:var(--gold-lo);color:var(--ink)}
#pt .trk-body{display:grid;grid-template-columns:262px 1fr;min-height:0;flex:1}
#pt .trk-side{border-right:1px solid rgba(255,255,255,.07);display:flex;flex-direction:column;min-height:0}
#pt .trk-search{display:flex;align-items:center;gap:8px;height:36px;margin:10px;padding:0 5px 0 10px;border:1px solid var(--line2);border-radius:9px;color:var(--ink3)}
#pt .trk-search > svg{width:14px;height:14px;flex:0 0 auto}
#pt .trk-search input{flex:1;min-width:0;background:none;border:0;outline:none;color:var(--ink);font-family:var(--mono);font-size:12px;padding:0}
#pt .trk-search input::placeholder{color:var(--ink4)}
#pt .trk-sort{width:26px;height:26px;flex:0 0 auto;border-radius:6px;border:1px solid rgba(232,184,75,.4);background:rgba(232,184,75,.06);color:var(--gold);display:grid;place-items:center;cursor:pointer;padding:0}
#pt .trk-sort svg{width:13px;height:13px;transition:transform .18s}
#pt .trk-list{overflow-y:auto;padding:0 6px 8px}
#pt .trk-li{display:grid;grid-template-columns:26px 26px 1fr auto;gap:9px;align-items:center;height:42px;padding:0 8px;border-radius:9px;cursor:pointer;border:1px solid transparent}
#pt .trk-li:hover{background:rgba(255,255,255,.03)}
#pt .trk-li--sel{background:rgba(232,184,75,.07);border-color:rgba(232,184,75,.35)}
#pt .trk-li-nm{font-family:var(--mono);font-size:12.5px;font-weight:500;color:var(--ink);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#pt .trk-li-pnl{font-family:var(--mono);font-size:11.5px;font-weight:600}
#pt .trk-main{overflow-y:auto;padding:18px 20px 20px}
#pt .trk-hd{display:flex;align-items:center;gap:13px;padding-bottom:16px;border-bottom:1px solid rgba(255,255,255,.07)}
#pt .trk-id{min-width:0;flex:1}
#pt .trk-nm{font-family:var(--display);font-size:18px;font-weight:700;color:var(--ink);display:flex;align-items:center;gap:9px}
#pt .trk-sub{font-family:var(--mono);font-size:11.5px;color:var(--ink3);margin-top:3px}
#pt .trk-tot{margin-left:auto;text-align:right;display:flex;flex-direction:column;gap:3px}
#pt .trk-tot span{font-family:var(--mono);font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink4)}
#pt .trk-tot b{font-family:var(--mono);font-size:24px;font-weight:600;line-height:1}
#pt .trk-dlrow{display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:14px 0 2px}
#pt .trk-dl{display:inline-flex;align-items:center;gap:8px;height:36px;padding:0 16px;border-radius:9px;border:1px solid var(--gold);background:none;color:var(--gold);font-family:var(--display);font-weight:700;font-size:13px;cursor:pointer}
#pt .trk-dl:hover{background:rgba(232,184,75,.12)}#pt .trk-dl svg{width:15px;height:15px}
#pt .trk-dl--go{display:flex;justify-content:center;width:100%;margin-top:14px;height:44px;text-decoration:none;background:linear-gradient(180deg,#f3cd6a,#d9a63a);color:#141004;border:0}
#pt .trk-dl--go:hover{filter:brightness(1.05);background:linear-gradient(180deg,#f3cd6a,#d9a63a)}
#pt .trk-dlnote{font-family:var(--mono);font-size:10.5px;color:var(--ink4)}
#pt .trk-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0 14px}
#pt .trk-st{border:1px solid var(--line);border-radius:10px;padding:11px 12px;display:flex;flex-direction:column;gap:5px}
#pt .trk-st span{font-family:var(--mono);font-size:9.5px;letter-spacing:.09em;text-transform:uppercase;color:var(--ink4)}
#pt .trk-st b{font-family:var(--mono);font-size:15px;font-weight:600;color:var(--ink)}
#pt .trk-card{border:1px solid var(--line);border-radius:12px;padding:13px 14px;margin-bottom:12px}
#pt .trk-ch{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
#pt .trk-ch h4{margin:0;font-family:var(--display);font-size:12.5px;font-weight:700;color:var(--ink2)}
#pt .trk-tag{display:inline-flex;align-items:center;gap:5px;font-family:var(--mono);font-size:10px;color:var(--ink4)}
#pt .trk-tag i{width:5px;height:5px;border-radius:50%;background:currentColor}
#pt .trk-seg{display:inline-flex;gap:4px}
#pt .trk-seg button{font-family:var(--mono);font-size:10.5px;font-weight:600;color:var(--ink3);background:none;border:1px solid var(--line2);border-radius:6px;height:24px;padding:0 9px;cursor:pointer}
#pt .trk-seg button.on{color:var(--gold);border-color:var(--gold);background:rgba(232,184,75,.1)}
#pt .trk-seg button:hover:not(.on){color:var(--ink2);border-color:var(--gold-lo)}
#pt .trk-eq{width:100%;height:110px;display:block}
#pt .trk-coin{width:26px;height:26px;border-radius:50%;flex:0 0 auto;object-fit:cover;display:inline-grid;place-items:center;border:1px solid var(--line2);background:var(--surf);font-family:var(--mono);font-size:10px;color:var(--ink2)}
#pt .trk-hrow,#pt .trk-arow{display:grid;grid-template-columns:26px 1fr auto;gap:11px;align-items:center;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.06)}
#pt .trk-hrow:last-child,#pt .trk-arow:last-child{border-bottom:0;padding-bottom:2px}
#pt .trk-hmid b,#pt .trk-amid b{display:block;font-family:var(--mono);font-size:12.5px;font-weight:600;color:var(--ink)}
#pt .trk-hmid span{display:block;font-family:var(--mono);font-size:10.5px;color:var(--ink3);margin-top:2px}
#pt .trk-hend{text-align:right;white-space:nowrap}
#pt .trk-hend span{display:block;font-family:var(--mono);font-size:12px;color:var(--ink2)}
#pt .trk-hend b{display:block;font-family:var(--mono);font-size:12px;font-weight:600;margin-top:2px}
#pt .trk-bar{display:block;height:4px;border-radius:4px;background:rgba(255,255,255,.07);overflow:hidden;margin-top:6px}
#pt .trk-bar u{display:block;height:100%;border-radius:4px;background:var(--gold)}
#pt .trk-bar u.down{background:var(--down)}
#pt .trk-apn{font-family:var(--mono);font-size:11.5px;font-weight:600;white-space:nowrap}
@media(max-width:720px){
  #pt .trk-ov{padding:10px}
  #pt .trk{max-height:94vh}
  #pt .trk-body{grid-template-columns:1fr}
  #pt .trk-side{border-right:0;border-bottom:1px solid rgba(255,255,255,.07);max-height:176px}
  #pt .trk-main{padding:14px 14px 16px}
  #pt .trk-hd{flex-wrap:wrap;gap:11px}
  /* Movil: Total PnL en su propia fila, etiqueta a la izquierda y saldo a la derecha. */
  #pt .trk-tot{flex-basis:100%;margin:4px 0 0;flex-direction:row;align-items:center;justify-content:space-between;text-align:left;padding:10px 12px;border:1px solid var(--line);border-radius:10px}
  #pt .trk-tot b{font-size:20px}
  #pt .trk-stats{grid-template-columns:repeat(2,1fr)}
  #pt .trk-stats .trk-st:last-child:nth-child(odd){grid-column:1/-1}
  #pt .trk-dlrow{flex-direction:column;align-items:stretch;gap:8px}
  #pt .trk-dl{justify-content:center}#pt .trk-dlnote{text-align:center}
  #pt .trk-seg{width:100%}#pt .trk-seg button{flex:1}
  #pt .trk-top{flex-wrap:wrap}#pt .trk-pill--ok{margin-left:0}#pt .trk-x{margin-left:auto}#pt .trk-pill--btn{order:5;flex-basis:100%;justify-content:center;height:34px}
}
`;
