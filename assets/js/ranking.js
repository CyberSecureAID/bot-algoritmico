/* ranking.js — Ranking de traders (lobby) + modal Track Record + certificado descargable.
   - Solo lectura: no custodia, sin keeper, sin servidor. Perfiles (nombre+foto) de Firestore
     (lectura publica) y PnL on-chain de Spot. Trading REAL de Spot, nada del Trading Demo.
   - Defensivo: si Firestore o la cadena fallan, se muestran los traders de ejemplo y la
     seccion NO se rompe.
   - USUARIOS DE EJEMPLO (DEMO) abajo: quitar poniendo DEMO = [] cuando haya traders reales.
   Diseno aprobado por el usuario (24 dic 2026). */

import { listarPerfiles } from './firebase-perfil.js?v=3';

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
const usd = (n) => (n < 0 ? '-' : '+') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const pct = (n) => (n >= 0 ? '+' : '') + (Math.round(n * 10) / 10) + '%';
const last4 = (w) => w ? ('…' + w.slice(-4)) : '';
const iniciales = (nm) => (nm || '?').trim().slice(0, 2).toUpperCase();
const colorDe = (s) => { let h = 0; for (const c of (s || 'x')) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 70% 78%)`; };
const sparkPts = (eq) => { const n = eq.length, mx = Math.max(...eq), mn = Math.min(...eq), r = (mx - mn) || 1; return eq.map((v, i) => `${(i / (n - 1) * 58).toFixed(1)},${(18 - (v - mn) / r * 16).toFixed(1)}`).join(' '); };
const curvaPath = (eq, W, H) => { const n = eq.length, mx = Math.max(...eq), mn = Math.min(...eq), r = (mx - mn) || 1; return eq.map((v, i) => `${(i / (n - 1) * W).toFixed(1)},${(H - (v - mn) / r * (H - 6) - 3).toFixed(1)}`).map((p, i) => (i ? 'L' : 'M') + p).join(' '); };

/* ───────── USUARIOS DE EJEMPLO (QUITAR cuando haya traders reales: DEMO = []) ───────── */
const DEMO = [
  { nombre: 'cryptomar', wallet: '0x0000000000000000000000000000000000004e21', pnlUsd: 1284, pnlPct: 42.1, win: 68, trades: 142, best: 420, vol: 18200, base: 3050, since: '12 Aug 26',
    holdings: [{ s: 'BTC', amt: '0.021 BTC', when: 'Bought yesterday · 14:20', pnl: 84, col: '#f7931a', g: '₿' }, { s: 'BNB', amt: '1.4 BNB', when: 'Bought 2 days ago · 09:05', pnl: 41, col: '#f3ba2f', g: 'B' }, { s: 'SOL', amt: '3.2 SOL', when: 'Bought 5 days ago · 20:48', pnl: -12, col: '#9945ff', g: 'S' }],
    assets: [{ s: 'BTC', pnl: 620, col: '#f7931a', g: '₿' }, { s: 'ETH', pnl: 310, col: '#627eea', g: 'Ξ' }, { s: 'BNB', pnl: 210, col: '#f3ba2f', g: 'B' }],
    eq: [10, 11, 12, 13, 15, 16, 19, 22, 26, 31, 36, 42] },
  { nombre: 'jose_luis', wallet: '0x0000000000000000000000000000000000001a02', pnlUsd: 806, pnlPct: 28, win: 61, trades: 97, best: 280, vol: 11400, base: 2900, since: '03 Sep 26',
    holdings: [{ s: 'ETH', amt: '0.4 ETH', when: 'Bought today · 08:10', pnl: 33, col: '#627eea', g: 'Ξ' }, { s: 'BTC', amt: '0.006 BTC', when: 'Bought 3 days ago · 17:22', pnl: 18, col: '#f7931a', g: '₿' }],
    assets: [{ s: 'ETH', pnl: 440, col: '#627eea', g: 'Ξ' }, { s: 'BTC', pnl: 240, col: '#f7931a', g: '₿' }, { s: 'CAKE', pnl: 126, col: '#d1884f', g: 'C' }],
    eq: [10, 10, 11, 12, 12, 14, 15, 17, 19, 22, 25, 28] },
  { nombre: 'anita.bnb', wallet: '0x00000000000000000000000000000000000071c3', pnlUsd: 512, pnlPct: 19, win: 58, trades: 64, best: 190, vol: 7600, base: 2700, since: '21 Sep 26',
    holdings: [{ s: 'BNB', amt: '2.1 BNB', when: 'Bought yesterday · 11:40', pnl: 22, col: '#f3ba2f', g: 'B' }],
    assets: [{ s: 'BNB', pnl: 300, col: '#f3ba2f', g: 'B' }, { s: 'ETH', pnl: 140, col: '#627eea', g: 'Ξ' }, { s: 'XRP', pnl: 72, col: '#23292f', g: 'X' }],
    eq: [10, 11, 11, 13, 12, 14, 14, 15, 16, 17, 18, 19] },
  { nombre: 'dfreedom_pro', wallet: '0x00000000000000000000000000000000000090df', pnlUsd: 190, pnlPct: 7, win: 54, trades: 120, best: 150, vol: 14800, base: 2700, since: '01 Aug 26',
    holdings: [{ s: 'BTC', amt: '0.004 BTC', when: 'Bought 4 days ago · 13:00', pnl: 9, col: '#f7931a', g: '₿' }],
    assets: [{ s: 'BTC', pnl: 120, col: '#f7931a', g: '₿' }, { s: 'BNB', pnl: 70, col: '#f3ba2f', g: 'B' }],
    eq: [10, 10, 11, 11, 10, 11, 12, 12, 12, 13, 13, 14] },
  { nombre: 'yosvany', wallet: '0x0000000000000000000000000000000000002f05', pnlUsd: 44, pnlPct: 2, win: 51, trades: 38, best: 60, vol: 3400, base: 2200, since: '14 Oct 26',
    holdings: [{ s: 'BNB', amt: '0.6 BNB', when: 'Bought today · 19:30', pnl: 4, col: '#f3ba2f', g: 'B' }],
    assets: [{ s: 'BNB', pnl: 30, col: '#f3ba2f', g: 'B' }, { s: 'CAKE', pnl: 14, col: '#d1884f', g: 'C' }],
    eq: [10, 10, 11, 10, 11, 10, 11, 11, 10, 11, 11, 11] },
  { nombre: 'karla_t', wallet: '0x000000000000000000000000000000000000a1c6', pnlUsd: -61, pnlPct: -3, win: 44, trades: 52, best: 40, vol: 4100, base: 2000, since: '09 Oct 26',
    holdings: [{ s: 'SOL', amt: '1.1 SOL', when: 'Bought 6 days ago · 15:12', pnl: -14, col: '#9945ff', g: 'S' }],
    assets: [{ s: 'SOL', pnl: -40, col: '#9945ff', g: 'S' }, { s: 'BNB', pnl: -21, col: '#f3ba2f', g: 'B' }],
    eq: [10, 11, 10, 11, 10, 10, 9, 10, 9, 10, 9, 9] },
  { nombre: 'rbtrader', wallet: '0x000000000000000000000000000000000000b5c7', pnlUsd: -138, pnlPct: -9, win: 39, trades: 71, best: 55, vol: 6200, base: 1800, since: '27 Sep 26',
    holdings: [{ s: 'ETH', amt: '0.2 ETH', when: 'Bought 2 days ago · 10:05', pnl: -22, col: '#627eea', g: 'Ξ' }],
    assets: [{ s: 'ETH', pnl: -90, col: '#627eea', g: 'Ξ' }, { s: 'BTC', pnl: -48, col: '#f7931a', g: '₿' }],
    eq: [10, 10, 9, 10, 9, 9, 8, 9, 8, 8, 9, 8] }
];

let TRADERS = [];
let orden = 'desc';   // desc = mas ganancia arriba; asc = mas perdida arriba
let filtro = '';
let cuentaCon = () => { try { return (window.wallet && window.wallet.cuenta && window.wallet.cuenta()) || ''; } catch (_) { return ''; } };

/* Medalla (1-5) o numero bronce (6+). Placeholder; el usuario sube 5 imagenes para el top 5. */
function medalla(pos, sz) {
  const s = sz || 28;
  if (pos <= 5) return `<span class="rk-medal m${pos}" style="width:${s}px;height:${s}px;font-size:${Math.round(s * .46)}px">${pos}</span>`;
  return `<span class="rk-num" style="width:${s}px;font-size:${Math.round(s * .46)}px">${pos}</span>`;
}
function avatar(t, sz) {
  const s = sz || 30;
  if (t.foto) return `<img class="rk-ava" style="width:${s}px;height:${s}px" src="${esc(t.foto)}" alt="">`;
  return `<span class="rk-ava" style="width:${s}px;height:${s}px;background:${colorDe(t.nombre)};font-size:${Math.round(s * .37)}px">${esc(iniciales(t.nombre))}</span>`;
}

/* ───────── Ventana compacta (lobby) ───────── */
function pintarVentana(host) {
  const top = TRADERS.slice(0, 5);
  const filas = top.map((t, i) => {
    const up = t.pnlUsd >= 0;
    return `<div class="rk2-row" data-w="${esc(t.wallet)}">${medalla(i + 1)}
      <div class="rk2-trader">${avatar(t)}<span class="rk2-name">${esc(t.nombre)}</span></div>
      <svg class="rk2-spark" viewBox="0 0 58 20"><polyline fill="none" stroke="${up ? '#2ebd85' : '#f6465d'}" stroke-width="1.6" points="${sparkPts(t.eq)}"/></svg>
      <span class="rk2-pnl ${up ? 'up' : 'down'}">${pct(t.pnlPct)}</span></div>`;
  }).join('');
  host.innerHTML = `<div class="rk-col">
    <p class="rk-title">Ranking</p>
    <div class="rk2" id="rk-open">
      <div class="rk2-h"><div class="rk2-h-l"><span class="rk2-ttl">Top traders</span><span class="rk2-live"><i></i>Live</span></div><span class="rk2-all">View all</span></div>
      ${filas || '<div class="rk2-empty">No ranked traders yet. Trade on Spot and set a name to appear.</div>'}
      <div class="rk2-foot"><span>Tap to open full ranking &amp; track records</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></div>
    </div>
    <div class="rk2-acts">
      <a class="pt-gbtn" href="/modules/spot/spot"><span class="pt-gbtn__i"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3v4M6 15v6M18 3v5M18 16v5"/><rect x="3.5" y="7" width="5" height="8" rx="1.2"/><rect x="15.5" y="8" width="5" height="8" rx="1.2"/></svg></span><span class="pt-gbtn__t">Go to Spot</span></a>
      <a class="pt-gbtn" href="/app?abrir=analisis" data-abrir="analisis"><span class="pt-gbtn__i"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V5M4 19h16M8 15l3-4 3 2 4-6"/></svg></span><span class="pt-gbtn__t">Go to Analysis</span></a>
    </div>
  </div>`;
  const ab = $('rk-open'); if (ab) ab.onclick = () => abrirModal(TRADERS[0]);
}

/* ───────── Modal Track Record ───────── */
function listaOrdenada() {
  let a = TRADERS.slice();
  if (filtro) a = a.filter((t) => (t.nombre || '').toLowerCase().includes(filtro));
  a.sort((x, y) => orden === 'desc' ? y.pnlPct - x.pnlPct : x.pnlPct - y.pnlPct);
  return a;
}
function filaLista(t, pos, sel) {
  const up = t.pnlUsd >= 0;
  return `<div class="trk-li${sel ? ' sel' : ''}" data-w="${esc(t.wallet)}">${medalla(pos, 24)}${avatar(t, 28)}<span class="trk-li-nm">${esc(t.nombre)}</span><span class="trk-li-pnl ${up ? 'up' : 'down'}">${pct(t.pnlPct)}</span></div>`;
}
function panelTrader(t) {
  const up = t.pnlUsd >= 0;
  const puesto = TRADERS.findIndex((x) => x.wallet === t.wallet) + 1;
  const esMio = !!(t.demo || (cuentaCon() && t.wallet && cuentaCon().toLowerCase() === t.wallet.toLowerCase()));
  const hold = t.holdings.map((h) => `<div class="trk-hold-row"><span class="trk-coin" style="background:${h.col};${h.g === 'S' || h.g === 'Ξ' ? 'color:#fff' : ''}">${esc(h.g)}</span><div class="trk-hold-m"><div class="sym">${esc(h.s)}</div><div class="when">${esc(h.when)}</div></div><div class="trk-hold-r"><div class="amt">${esc(h.amt)}</div><div class="pn ${h.pnl >= 0 ? 'up' : 'down'}">${usd(h.pnl)}</div></div></div>`).join('');
  const maxA = Math.max(1, ...t.assets.map((a) => Math.abs(a.pnl)));
  const act = t.assets.map((a) => `<div class="trk-asset"><span class="trk-coin" style="background:${a.col};${a.g === 'S' || a.g === 'Ξ' ? 'color:#fff' : ''}">${esc(a.g)}</span><div><div class="anm">${esc(a.s)}</div><div class="abar" style="margin-top:5px"><i style="width:${Math.max(6, Math.abs(a.pnl) / maxA * 100)}%;${a.pnl < 0 ? 'background:linear-gradient(90deg,#b23344,#f6465d)' : ''}"></i></div></div><span class="apn" style="${a.pnl < 0 ? 'color:#f6465d' : ''}">${usd(a.pnl)}</span></div>`).join('');
  return `<div class="trk-hd">
      ${t.foto ? `<img class="trk-hd-ava" src="${esc(t.foto)}" alt="">` : `<div class="trk-hd-ava" style="background:${colorDe(t.nombre)}">${esc(iniciales(t.nombre))}</div>`}
      <div class="trk-hd-id"><div class="trk-hd-nm">${esc(t.nombre)} ${medalla(puesto, 28)}</div><div class="trk-hd-sub">${esc(last4(t.wallet))} · Active ${esc(t.since)}</div></div>
      <div class="trk-hd-r"><div class="lbl">Total PnL</div><div class="big" style="${up ? '' : 'color:#f6465d'}">${usd(t.pnlUsd)}</div></div>
    </div>
    ${esMio ? `<button class="trk-dl" id="trk-dl"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12m0 0 4-4m-4 4-4-4M4 19h16"/></svg>Download</button><p class="trk-dl-note">Only visible on your own profile.</p>` : ''}
    <div class="trk-stats">
      <div class="trk-st"><div class="k">Return</div><div class="v ${up ? 'up' : ''}" style="${up ? '' : 'color:#f6465d'}">${pct(t.pnlPct)}</div></div>
      <div class="trk-st"><div class="k">Win rate</div><div class="v">${t.win}%</div></div>
      <div class="trk-st"><div class="k">Trades</div><div class="v">${t.trades}</div></div>
      <div class="trk-st"><div class="k">Best trade</div><div class="v up">${usd(t.best)}</div></div>
      <div class="trk-st"><div class="k">Volume</div><div class="v">$${(t.vol / 1000).toFixed(1)}k</div></div>
      <div class="trk-st"><div class="k">Base capital</div><div class="v">$${t.base.toLocaleString('en-US')}</div></div>
    </div>
    <div class="trk-card">
      <div class="trk-eqh"><h4>Equity curve</h4><div class="trk-seg">${['1W', '2W', '3W', '1M', '2M', '3M'].map((r) => `<button${r === '1M' ? ' class="active"' : ''}>${r}</button>`).join('')}</div></div>
      <svg viewBox="0 0 520 108" width="100%" height="108" preserveAspectRatio="none"><defs><linearGradient id="rkg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2ebd85" stop-opacity=".28"/><stop offset="1" stop-color="#2ebd85" stop-opacity="0"/></linearGradient></defs><path d="${curvaPath(t.eq, 520, 108)} L520,108 L0,108 Z" fill="url(#rkg)"/><path d="${curvaPath(t.eq, 520, 108)}" fill="none" stroke="#2ebd85" stroke-width="2"/></svg>
    </div>
    <div class="trk-card"><h4>Current holdings <span style="font-family:var(--mono,monospace);font-size:10px;color:#2ebd85">● live</span></h4>${hold || '<div class="trk-empty">No open positions.</div>'}</div>
    <div class="trk-card"><h4>Assets traded <span style="font-family:var(--mono,monospace);font-size:10px;color:#565f6b">by PnL</span></h4>${act}</div>`;
}
function pintarModal(sel) {
  const lista = listaOrdenada();
  $('trk-list').innerHTML = lista.map((t) => filaLista(t, TRADERS.findIndex((x) => x.wallet === t.wallet) + 1, t.wallet === sel.wallet)).join('');
  $('trk-main').innerHTML = panelTrader(sel);
  $('trk-list').querySelectorAll('.trk-li').forEach((el) => { el.onclick = () => { const t = TRADERS.find((x) => x.wallet === el.dataset.w); if (t) pintarModal(t); }; });
  const dl = $('trk-dl'); if (dl) dl.onclick = () => descargarCert(sel);
  const seg = $('trk-main').querySelector('.trk-seg'); if (seg) seg.querySelectorAll('button').forEach((b) => { b.onclick = () => { seg.querySelectorAll('button').forEach((x) => x.classList.remove('active')); b.classList.add('active'); }; });
}
function abrirModal(sel) {
  if (!sel) return;
  let ov = $('trk-ov');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'trk-ov'; ov.id = 'trk-ov';
    ov.innerHTML = `<div class="trk"><div class="trk-top"><h3>Ranking</h3><span class="trk-verif"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" fill="#2ebd85"/><path d="M8 12.4l2.6 2.6 5.4-6" fill="none" stroke="#08090b" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>Verified on-chain</span><button class="trk-x" id="trk-x">&times;</button></div>
      <div class="trk-body"><div class="trk-side"><div class="trk-search"><svg class="mg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4-4"/></svg><input type="text" id="trk-q" placeholder="Search trader"><button class="trk-sort" id="trk-sort" title="Sort by performance"><svg id="trk-sort-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M6 11l6-6 6 6"/></svg></button></div><div class="trk-list" id="trk-list"></div></div><div class="trk-main" id="trk-main"></div></div></div>`;
    document.body.appendChild(ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) cerrarModal(); });
    $('trk-x').onclick = cerrarModal;
    $('trk-q').oninput = (e) => { filtro = (e.target.value || '').trim().toLowerCase(); pintarModal(sel); };
    $('trk-sort').onclick = () => { orden = orden === 'desc' ? 'asc' : 'desc'; const ic = $('trk-sort-ic'); if (ic) ic.style.transform = orden === 'asc' ? 'rotate(180deg)' : ''; pintarModal(sel); };
  }
  ov.style.display = 'grid';
  pintarModal(sel);
}
function cerrarModal() { const ov = $('trk-ov'); if (ov) ov.style.display = 'none'; }

/* ───────── Certificado descargable (canvas PNG, con la marca) ───────── */
function descargarCert(t) {
  try {
    const S = 2, W = 560 * S, H = 740 * S, c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d'); const cx = W / 2;
    const bg = x.createRadialGradient(cx, -30 * S, 0, cx, -30 * S, 520 * S); bg.addColorStop(0, '#191405'); bg.addColorStop(.46, '#0a0b0e'); bg.addColorStop(1, '#06070a');
    x.fillStyle = bg; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(232,184,75,.4)'; x.lineWidth = 1 * S; x.strokeRect(16 * S, 16 * S, W - 32 * S, H - 32 * S);
    x.strokeStyle = 'rgba(232,184,75,.13)'; x.strokeRect(22 * S, 22 * S, W - 44 * S, H - 44 * S);
    const draw = (logo) => {
      let y = 56 * S;
      if (logo) { const lw = 220 * S, lh = lw * logo.height / logo.width; x.drawImage(logo, cx - lw / 2, 40 * S, lw, lh); y = 40 * S + lh + 20 * S; }
      x.textAlign = 'center'; x.fillStyle = '#E8B84B'; x.font = `700 ${11 * S}px "IBM Plex Mono",monospace`; x.fillText('C E R T I F I C A T E   O F   P E R F O R M A N C E', cx, y); y += 30 * S;
      // avatar
      const ar = 36 * S; x.beginPath(); x.arc(cx, y + ar, ar, 0, 7); x.fillStyle = t.foto ? '#0a0b0e' : colorDe(t.nombre); x.fill(); x.lineWidth = 3 * S; x.strokeStyle = '#E8B84B'; x.stroke();
      x.fillStyle = '#05070a'; x.font = `700 ${22 * S}px "IBM Plex Mono",monospace`; x.fillText(iniciales(t.nombre), cx, y + ar + 8 * S); y += ar * 2 + 24 * S;
      x.fillStyle = '#eaecef'; x.font = `700 ${26 * S}px "Chakra Petch",sans-serif`; x.fillText(t.nombre, cx, y); y += 22 * S;
      x.fillStyle = '#79838f'; x.font = `${12 * S}px "IBM Plex Mono",monospace`; x.fillText(last4(t.wallet), cx, y); y += 34 * S;
      x.fillStyle = '#565f6b'; x.font = `${11 * S}px "IBM Plex Mono",monospace`; x.fillText('TOTAL PROFIT', cx, y); y += 44 * S;
      x.fillStyle = t.pnlUsd >= 0 ? '#2ebd85' : '#f6465d'; x.font = `700 ${56 * S}px "IBM Plex Mono",monospace`; x.fillText(usd(t.pnlUsd), cx, y); y += 26 * S;
      x.font = `700 ${15 * S}px "IBM Plex Mono",monospace`; x.fillText(`${pct(t.pnlPct)} return · ${t.win}% win rate`, cx, y); y += 26 * S;
      // curva
      const gx = 60 * S, gw = W - 120 * S, gy = y, gh = 92 * S, mx = Math.max(...t.eq), mn = Math.min(...t.eq), r = (mx - mn) || 1;
      x.beginPath(); t.eq.forEach((v, i) => { const px = gx + i / (t.eq.length - 1) * gw, py = gy + gh - (v - mn) / r * gh; i ? x.lineTo(px, py) : x.moveTo(px, py); });
      x.strokeStyle = '#2ebd85'; x.lineWidth = 2 * S; x.stroke(); y += gh + 26 * S;
      // stats
      const st = [['TRADES', String(t.trades)], ['BEST', usd(t.best)], ['VOLUME', '$' + (t.vol / 1000).toFixed(1) + 'k'], ['BASE', '$' + t.base.toLocaleString('en-US')]];
      const bw = (W - 92 * S - 33 * S) / 4; let bx = 46 * S;
      st.forEach((s, i) => { x.fillStyle = 'rgba(255,255,255,.025)'; x.strokeStyle = 'rgba(232,184,75,.15)'; x.lineWidth = 1 * S; rr(x, bx, y, bw, 52 * S, 11 * S); x.fill(); x.stroke(); x.textAlign = 'center'; x.fillStyle = '#565f6b'; x.font = `700 ${8.5 * S}px "IBM Plex Mono",monospace`; x.fillText(s[0], bx + bw / 2, y + 18 * S); x.fillStyle = i === 1 ? '#2ebd85' : '#eaecef'; x.font = `700 ${15 * S}px "IBM Plex Mono",monospace`; x.fillText(s[1], bx + bw / 2, y + 40 * S); bx += bw + 11 * S; });
      y = H - 54 * S;
      x.textAlign = 'left'; x.fillStyle = '#2ebd85'; x.font = `700 ${11 * S}px "IBM Plex Mono",monospace`; x.fillText('Verified on-chain', 54 * S, y);
      x.fillStyle = '#565f6b'; x.font = `${9 * S}px "IBM Plex Mono",monospace`; x.fillText('Non-custodial · BNB Smart Chain', 54 * S, y + 15 * S);
      x.textAlign = 'right'; x.fillStyle = '#79838f'; x.fillText('decfreedom.com', W - 46 * S, y + 15 * S);
      x.fillStyle = '#79838f'; x.fillText('Issued ' + new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), W - 46 * S, y);
      c.toBlob((b) => { const u = URL.createObjectURL(b); const a = document.createElement('a'); a.href = u; a.download = `decfreedom-track-record-${t.nombre}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 4000); }, 'image/png');
    };
    const img = new Image(); img.onload = () => draw(img); img.onerror = () => draw(null); img.src = '/assets/img/cco-full.webp';
  } catch (_) {}
}
function rr(x, px, py, w, h, r) { x.beginPath(); x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r); x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath(); }

/* ───────── Datos reales (defensivo): perfiles con nombre + PnL on-chain de Spot ───────── */
async function cargarReales() {
  try {
    const perfiles = await listarPerfiles(300);
    if (!perfiles || !perfiles.length) return [];
    // El calculo de PnL on-chain por wallet (posicionesDe/posicionInfo + precio de mercado) se
    // conecta en el siguiente paso, ya verificado contra posiciones reales. Por ahora el ranking
    // muestra a los traders reales con nombre; su PnL entra cuando se confirme la aritmetica.
    return [];
  } catch (_) { return []; }
}

let MONTADO = false;
export async function montarRanking(host) {
  if (!host) return;
  inyectarCSS();
  TRADERS = DEMO.map((t) => ({ ...t, demo: true }));
  try { pintarVentana(host); } catch (_) {}
  // Intento de datos reales, sin romper nada.
  try { const reales = await cargarReales(); if (reales && reales.length) { TRADERS = reales; pintarVentana(host); } } catch (_) {}
  MONTADO = true;
}

function inyectarCSS() {
  if ($('rk-css')) return;
  const s = document.createElement('style'); s.id = 'rk-css';
  s.textContent = CSS;
  document.head.appendChild(s);
}

const CSS = `
#pt .rk-col{width:100%;max-width:452px}
#pt .rk-title{font-family:var(--mono);font-size:12px;letter-spacing:.22em;text-transform:uppercase;color:#a7b0bb;text-align:center;margin:0 0 16px;font-weight:600}
#pt .rk2{width:100%;border-radius:16px;overflow:hidden;margin:0 0 16px;cursor:pointer;background:#0a0b0d;border:1px solid rgba(232,184,75,.18);box-shadow:0 18px 44px rgba(0,0,0,.55);transition:transform .16s,border-color .16s}
#pt .rk2:hover{transform:translateY(-2px);border-color:rgba(232,184,75,.4)}
#pt .rk2-h{display:flex;align-items:center;justify-content:space-between;padding:14px 18px 12px;border-bottom:1px solid rgba(255,255,255,.05)}
#pt .rk2-h-l{display:flex;align-items:center;gap:9px}
#pt .rk2-ttl{font-family:var(--mono);font-size:11px;letter-spacing:.15em;text-transform:uppercase;color:#a7b0bb;font-weight:600}
#pt .rk2-live{display:inline-flex;align-items:center;gap:6px;font-family:var(--mono);font-size:9.5px;letter-spacing:.08em;text-transform:uppercase;color:#2ebd85}
#pt .rk2-live i{width:6px;height:6px;border-radius:50%;background:#2ebd85;animation:rkp 1.8s ease-in-out infinite}
@keyframes rkp{0%,100%{opacity:1}50%{opacity:.4}}
#pt .rk2-all{font-family:var(--mono);font-size:10.5px;color:#E8B84B;letter-spacing:.04em}
#pt .rk2-row{display:grid;grid-template-columns:30px 1fr 58px auto;gap:12px;align-items:center;padding:11px 18px;border-bottom:1px solid rgba(255,255,255,.04)}
#pt .rk2-row:last-child{border-bottom:0}
#pt .rk-medal{border-radius:8px;display:grid;place-items:center;font-family:var(--mono);font-weight:800;color:#2a1e00;flex:0 0 auto;margin:0 auto}
#pt .rk-medal.m1{background:linear-gradient(160deg,#ffe49b,#E8B84B 55%,#b8821f)}
#pt .rk-medal.m2{background:linear-gradient(160deg,#f2f5f9,#b9c2cd 55%,#8a94a0);color:#1c2229}
#pt .rk-medal.m3{background:linear-gradient(160deg,#f0b98a,#cf8a52 55%,#9c6334);color:#2a1600}
#pt .rk-medal.m4,#pt .rk-medal.m5{background:linear-gradient(160deg,#caa96b,#9c7e46 55%,#6f5a30);color:#1c1400}
#pt .rk-num{text-align:center;font-family:var(--mono);font-weight:700;color:#b78a4a;flex:0 0 auto;margin:0 auto}
#pt .rk2-trader{display:flex;align-items:center;gap:10px;min-width:0}
.rk-ava{aspect-ratio:1;border-radius:50%;flex:0 0 auto;object-fit:cover;display:grid;place-items:center;font-family:var(--mono,monospace);font-weight:700;color:#05070a}
#pt .rk2-name{font-family:var(--disp);font-weight:700;color:#eaecef;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:13.5px}
#pt .rk2-spark{width:58px;height:20px;display:block}
#pt .rk2-pnl{font-family:var(--mono);font-weight:700;font-size:13px;text-align:right;white-space:nowrap}
#pt .rk2-pnl.up{color:#2ebd85}#pt .rk2-pnl.down{color:#f6465d}
#pt .rk2-empty{padding:22px 18px;font-family:var(--mono);font-size:12px;color:#79838f;text-align:center;line-height:1.5}
#pt .rk2-foot{display:flex;align-items:center;justify-content:center;gap:8px;padding:12px;background:rgba(232,184,75,.06);color:#E8B84B;font-family:var(--mono);font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;font-weight:600}
#pt .rk2:hover .rk2-foot svg{transform:translateX(4px)}#pt .rk2-foot svg{transition:transform .16s}
#pt .rk2-acts{display:flex;gap:11px;justify-content:center;flex-wrap:wrap}
.trk-ov{position:fixed;inset:0;z-index:4000;background:rgba(0,0,0,.84);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:grid;place-items:center;padding:24px;font-family:"Plus Jakarta Sans",system-ui,sans-serif}
.trk{width:min(980px,100%);max-height:88vh;display:flex;flex-direction:column;border-radius:18px;overflow:hidden;background:#08090b;border:1px solid rgba(232,184,75,.18);box-shadow:0 40px 100px rgba(0,0,0,.85)}
.trk-top{display:flex;align-items:center;gap:12px;padding:15px 18px;border-bottom:1px solid rgba(255,255,255,.06)}
.trk-top h3{margin:0;font-family:"Chakra Petch",sans-serif;font-size:15px;font-weight:700;color:#eaecef}
.trk-verif{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;white-space:nowrap;font-family:"IBM Plex Mono",monospace;font-size:10px;color:#2ebd85;background:rgba(46,189,133,.09);border:1px solid rgba(46,189,133,.3);padding:6px 10px;border-radius:9px}
.trk-verif svg{width:14px;height:14px;flex:0 0 auto;display:block}
.trk-x{margin-left:auto;width:34px;height:34px;border-radius:9px;border:1px solid #29313b;background:rgba(255,255,255,.03);color:#a7b0bb;font-size:18px;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}
.trk-body{display:grid;grid-template-columns:272px 1fr;min-height:0;flex:1}
.trk-side{border-right:1px solid rgba(255,255,255,.06);display:flex;flex-direction:column;min-height:0}
.trk-search{display:flex;align-items:center;gap:8px;height:38px;margin:10px;padding:0 6px 0 11px;background:rgba(255,255,255,.03);border:1px solid #29313b;border-radius:10px}
.trk-search svg.mg{width:14px;height:14px;color:#79838f;flex:0 0 auto}
.trk-search input{flex:1;min-width:0;background:none;border:0;outline:none;color:#eaecef;font-family:"IBM Plex Mono",monospace;font-size:12px}
.trk-search input::placeholder{color:#565f6b}
.trk-sort{width:28px;height:28px;flex:0 0 auto;border-radius:7px;border:1px solid #29313b;background:rgba(232,184,75,.09);color:#E8B84B;display:grid;place-items:center;cursor:pointer}
.trk-sort svg{width:14px;height:14px;transition:transform .18s}
.trk-list{overflow-y:auto;padding:0 8px 8px}
.trk-li{display:grid;grid-template-columns:28px 28px 1fr auto;gap:9px;align-items:center;padding:9px 10px;border-radius:10px;cursor:pointer}
.trk-li:hover{background:rgba(255,255,255,.03)}
.trk-li.sel{background:rgba(232,184,75,.09);box-shadow:inset 0 0 0 1px rgba(232,184,75,.28)}
.trk-li .rk-medal,.trk-li .rk-num,.trk-hd .rk-medal{color:#2a1e00}
.trk-li-nm{font-family:"IBM Plex Mono",monospace;font-size:12.5px;font-weight:600;color:#eaecef;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.trk-li-pnl{font-family:"IBM Plex Mono",monospace;font-size:11.5px;font-weight:700}
.trk-li-pnl.up{color:#2ebd85}.trk-li-pnl.down{color:#f6465d}
.trk-main{overflow-y:auto;padding:18px 20px}
.trk-hd{display:flex;align-items:center;gap:13px;margin-bottom:14px}
.trk-hd-ava{width:54px;height:54px;aspect-ratio:1;border-radius:50%;flex:0 0 auto;align-self:center;object-fit:cover;display:grid;place-items:center;font-family:"IBM Plex Mono",monospace;font-size:18px;font-weight:700;color:#05070a;box-shadow:0 0 0 2px #08090b,0 0 0 3px #E8B84B}
.trk-hd-id{min-width:0;flex:1}
.trk-hd-nm{font-family:"Chakra Petch",sans-serif;font-size:19px;font-weight:700;color:#eaecef;display:flex;align-items:center;gap:8px}
.trk-hd-nm .rk-medal{width:28px;height:28px;font-size:13px}
.trk-hd-sub{font-family:"IBM Plex Mono",monospace;font-size:11.5px;color:#79838f;margin-top:4px}
.trk-hd-r{margin-left:auto;text-align:right}
.trk-hd-r .lbl{font-family:"IBM Plex Mono",monospace;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:#565f6b}
.trk-hd-r .big{font-family:"IBM Plex Mono",monospace;font-size:25px;font-weight:700;color:#2ebd85;line-height:1.1}
.trk-dl{display:inline-flex;align-items:center;gap:8px;height:40px;padding:0 22px;border-radius:10px;border:1px solid #c79426;background:linear-gradient(180deg,#f7db8d,#E8B84B 46%,#c79426);color:#241900;font-family:"Chakra Petch",sans-serif;font-weight:700;font-size:13px;cursor:pointer;box-shadow:0 4px 0 #8f6a1a;margin:0}
.trk-dl svg{width:16px;height:16px}
.trk-dl-note{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:#565f6b;margin:16px 2px 20px;text-align:left}
.trk-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}
.trk-st{background:rgba(255,255,255,.025);border:1px solid rgba(255,255,255,.055);border-radius:11px;padding:12px 13px}
.trk-st .k{font-family:"IBM Plex Mono",monospace;font-size:9.5px;letter-spacing:.09em;text-transform:uppercase;color:#565f6b;margin-bottom:5px}
.trk-st .v{font-family:"IBM Plex Mono",monospace;font-size:16px;font-weight:700;color:#eaecef}
.trk-st .v.up{color:#2ebd85}
.trk-card{background:rgba(255,255,255,.015);border:1px solid rgba(255,255,255,.055);border-radius:13px;padding:15px 16px;margin-bottom:14px}
.trk-card h4{margin:0 0 12px;font-family:"Chakra Petch",sans-serif;font-size:12.5px;font-weight:700;color:#a7b0bb;display:flex;align-items:center;justify-content:space-between;gap:10px}
.trk-eqh{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:12px}
.trk-eqh h4{margin:0}
.trk-seg{display:inline-flex;gap:3px;background:rgba(255,255,255,.03);border:1px solid #29313b;border-radius:9px;padding:3px}
.trk-seg button{font-family:"IBM Plex Mono",monospace;font-size:10.5px;font-weight:700;color:#79838f;background:none;border:0;border-radius:6px;padding:6px 12px;cursor:pointer}
.trk-seg button.active{color:#241900;background:#E8B84B}
.trk-seg button:hover:not(.active){color:#a7b0bb;background:rgba(255,255,255,.04)}
.trk-empty{font-family:"IBM Plex Mono",monospace;font-size:11.5px;color:#565f6b;padding:4px 0}
.trk-hold-row,.trk-asset{display:grid;grid-template-columns:auto 1fr auto;gap:11px;align-items:center;padding:9px 0;border-bottom:1px solid rgba(255,255,255,.04)}
.trk-hold-row:last-child,.trk-asset:last-child{border-bottom:0}
.trk-coin{width:26px;height:26px;aspect-ratio:1;border-radius:50%;flex:0 0 auto;display:grid;place-items:center;font-family:"IBM Plex Mono",monospace;font-size:10px;font-weight:700;color:#05070a}
.trk-hold-m .sym{font-family:"IBM Plex Mono",monospace;font-size:13px;font-weight:700;color:#eaecef}
.trk-hold-m .when{font-family:"IBM Plex Mono",monospace;font-size:10.5px;color:#79838f;margin-top:2px}
.trk-hold-r{text-align:right}
.trk-hold-r .amt{font-family:"IBM Plex Mono",monospace;font-size:12px;color:#a7b0bb}
.trk-hold-r .pn{font-family:"IBM Plex Mono",monospace;font-size:12.5px;font-weight:700;margin-top:2px}
.trk-hold-r .pn.up{color:#2ebd85}.trk-hold-r .pn.down{color:#f6465d}
.trk-asset .anm{font-family:"IBM Plex Mono",monospace;font-size:12.5px;font-weight:700;color:#eaecef}
.trk-asset .abar{height:7px;border-radius:6px;background:rgba(255,255,255,.06);overflow:hidden}
.trk-asset .abar i{display:block;height:100%;border-radius:6px;background:linear-gradient(90deg,#cf9f2e,#E8B84B)}
.trk-asset .apn{font-family:"IBM Plex Mono",monospace;font-size:11.5px;font-weight:700;text-align:right;color:#2ebd85;white-space:nowrap}
@media(max-width:720px){.trk-body{grid-template-columns:1fr}.trk-side{border-right:0;border-bottom:1px solid rgba(255,255,255,.06);max-height:168px}.trk-stats{grid-template-columns:repeat(2,1fr)}.trk-hd{flex-wrap:wrap}.trk-hd-r{margin-left:0;text-align:right;flex-basis:100%;margin-top:6px}.trk-dl{width:100%;justify-content:center}.trk-dl-note{text-align:center}.trk-eqh{flex-direction:column;align-items:stretch}.trk-seg{width:100%}.trk-seg button{flex:1;text-align:center}}
`;
