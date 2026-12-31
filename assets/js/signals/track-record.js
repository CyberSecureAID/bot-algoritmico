/* assets/js/signals/track-record.js — Ventana de TRACK RECORD compartida (lobby y Signals).
   Lista a la izquierda: todos los analistas (los de la casa con backtest de 7 meses; los traders
   registrados con su historial real de operaciones). Derecha: resumen, curva de capital, resultado
   mensual e HISTORIAL COMPLETO de operaciones. Autocontenida: inyecta su CSS, se monta en <body>,
   centrada y con scroll propio. Idioma por parametro (por defecto ingles).

   abrirTrackRecord({ analistas, seleccionado, lang, modo, alAbrir, alDescargar })
     analistas: [{ id, nombre, foto, coin, estrategia, iv, capital, pro, hit, won, lost, sig, historial }]
     modo: 'lobby' (boton "Open in Signals" como enlace) | 'signals' (boton que llama alAbrir(id))
     alDescargar(id, datosBacktest): opcional; si existe se muestra "Download report". */

import { fmtPrecio } from '../precio.js?v=4';   // formato de precio unico de la plataforma (decimales segun magnitud, sin ceros de cola)
const BT = {};
const IDS_CASA = ['atlas', 'nova', 'helios', 'tide', 'argos', 'forge'];
async function construirDesk() {   // Apex: los 6 analistas como un solo libro diversificado (suma real, no un promedio)
  const parts = await Promise.all(IDS_CASA.map(fetchBT));
  const live = parts.filter((b) => b && b.resumen);
  if (!live.length) return null;
  const mm = {};
  live.forEach((b) => (b.mensual || []).forEach((x) => { mm[x.m] = (mm[x.m] || 0) + x.pnl; }));
  const mensual = Object.keys(mm).sort().map((m) => ({ m, pnl: +mm[m].toFixed(2) }));
  const cap0 = live.reduce((s, b) => s + (b.resumen.capitalInicial || 0), 0);
  const ops = [];
  live.forEach((b) => (b.operaciones || []).forEach((o) => ops.push(Object.assign({}, o, { par: (b.meta && (b.meta.moneda || b.meta.par)) || '' }))));
  ops.sort((a, b) => (a.tFin || a.t) - (b.tFin || b.t));
  let cap = cap0, peak = cap0, dd = 0;
  ops.forEach((o) => { cap = +(cap + (o.pnl || 0)).toFixed(2); o.capital = cap; peak = Math.max(peak, cap); dd = Math.min(dd, (cap - peak) / peak); });
  const won = ops.filter((o) => o.estado === 'won').length, lost = ops.filter((o) => o.estado === 'lost').length;
  const mesesNeg = mensual.filter((x) => x.pnl < 0).length;
  const t0 = ops.length ? (ops[0].t || ops[0].tFin) : 0, t1 = ops.length ? (ops[ops.length - 1].tFin || ops[ops.length - 1].t) : 0;
  const dias = t1 > t0 ? (t1 - t0) / 86400000 : 1;
  const resumen = { señales: ops.length, porDia: +(ops.length / dias).toFixed(2), ganadas: won, perdidas: lost, aciertoPct: (won + lost) ? +(100 * won / (won + lost)).toFixed(1) : 0, capitalInicial: cap0, capitalFinal: cap, retornoPct: +(100 * (cap / cap0 - 1)).toFixed(2), ddMax: +(dd * 100).toFixed(2), mesesNeg, mesesPos: mensual.length - mesesNeg, meses: mensual.length };
  return { resumen, meta: { capitalInicial: cap0, par: '', estrategia: 'Cartera de 6 · S-Trend 2.0' }, operaciones: ops, mensual };
}
const fetchBT = async (id) => {
  if (BT[id] !== undefined) return BT[id];
  if (id === 'desk') { BT.desk = await construirDesk(); return BT.desk; }
  try { const r = await fetch('/assets/js/signals/backtests/' + id + '.json?v=18'); BT[id] = r.ok ? await r.json() : null; } catch (_) { BT[id] = null; }
  return BT[id];
};
export const backtestDe = fetchBT;

const T = {
  en: { title: 'Track record', house: 'House analyst · verified backtest', live: 'Verified trader · live record', ret: 'Return', dd: 'Max drawdown', trades: 'Trades', hit: 'Hit rate', green: 'Green months', cap: 'Capital', acap: 'Analyst capital', eq: 'Equity curve', mon: 'Monthly P&L', hist: 'Trade history', open: 'Open in Signals', openA: 'Open analyst', dl: 'Download report', none: 'Track record in preparation for this analyst: the backtest is being built. Follow the live calls meanwhile.', note: 'Strategy: entries with the trend, each closed when the trend flips; many small losses cut on the yellow line and a few winners that run the whole trend. Real Binance candles, 45m, net of 0.1 % round-trip fees. 2 % of current capital risked per entry, gains reinvested (compounding). Same engine that posts live; every browser can recompute it. Signals are analysis, not financial advice.', noteLive: 'Built from this trader\'s real published signals, scored against public candles. Not financial advice.', date: 'Date', side: 'Side', entry: 'Entry', exit: 'Exit', res: 'Result', pnl: 'P&L', won: 'Won', lost: 'Lost', nofill: 'No fill', exp: 'Expired', perDay: '/day', close: 'Close', wl: 'Won / lost', week: 'This week', back: 'Analysts', pick: 'Tap an analyst' },
  es: { title: 'Track record', house: 'Analista de la casa · backtest verificado', live: 'Trader verificado · historial real', ret: 'Retorno', dd: 'Bajón máximo', trades: 'Operaciones', hit: 'Acierto', green: 'Meses verdes', cap: 'Capital', acap: 'Capital del analista', eq: 'Curva de capital', mon: 'Resultado mensual', hist: 'Historial de operaciones', open: 'Abrir en Signals', openA: 'Abrir analista', dl: 'Descargar informe', none: 'Track record en preparación para este analista: su backtest está en construcción. Mientras, sigue sus señales en vivo.', note: 'Estrategia: entradas a favor de la tendencia, cada una se cierra cuando la tendencia gira; muchas pérdidas pequeñas cortadas en la línea amarilla y pocas ganadoras que corren toda la tendencia. Velas reales de Binance, 45m, neto de 0,1 % de comisión (ida y vuelta). Riesgo del 2 % del capital por entrada, con ganancias reinvertidas (interés compuesto). Mismo motor que publica en vivo; cualquier navegador puede recomputarlo. Las señales son análisis, no asesoría financiera.', noteLive: 'Construido con las señales reales publicadas por este trader, puntuadas contra velas públicas. No es asesoría financiera.', date: 'Fecha', side: 'Lado', entry: 'Entrada', exit: 'Salida', res: 'Resultado', pnl: 'Ganancia', won: 'Ganada', lost: 'Perdida', nofill: 'No llenó', exp: 'Caducó', perDay: '/día', close: 'Cerrar', wl: 'Ganadas / perdidas', week: 'Esta semana', back: 'Analistas', pick: 'Toca un analista' }
};
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const usd = (v) => '$' + Number(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
const money = (v) => (v > 0 ? '+$' : v < 0 ? '-$' : '$') + Math.abs(v).toFixed(2);
const UP = '#2ee86a', DN = '#ff5b6e';

function equitySVG(ops, cap0) {
  const W = 640, H = 200, pad = 30;
  const pts = [cap0].concat(ops.map((o) => o.capital)); if (pts.length < 2) return '';
  const mn = Math.min(...pts), mx = Math.max(...pts), rng = (mx - mn) || 1;
  const X = (i) => pad + (i / (pts.length - 1)) * (W - 2 * pad), Y = (v) => H - pad - ((v - mn) / rng) * (H - 2 * pad);
  const line = pts.map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(v).toFixed(1)).join(' ');
  const fin = pts[pts.length - 1], col = fin >= cap0 ? UP : DN;
  return `<svg viewBox="0 0 ${W} ${H}"><line x1="${pad}" y1="${Y(cap0).toFixed(1)}" x2="${W - pad}" y2="${Y(cap0).toFixed(1)}" stroke="rgba(255,255,255,.2)" stroke-dasharray="3 4"/><path d="${line} L${X(pts.length - 1).toFixed(1)},${Y(mn).toFixed(1)} L${X(0).toFixed(1)},${Y(mn).toFixed(1)} Z" fill="${col}" fill-opacity=".14"/><path d="${line}" fill="none" stroke="${col}" stroke-width="2.2" stroke-linejoin="round"/><text x="${pad}" y="15" fill="#8a93a0" font-family="IBM Plex Mono,monospace" font-size="10">${usd(cap0)}</text><text x="${W - pad}" y="16" text-anchor="end" fill="${col}" font-family="IBM Plex Mono,monospace" font-size="15" font-weight="700">${usd(fin)}</text></svg>`;
}
function monthlySVG(bt) {
  const W = 640, H = 200, pad = 30; const by = {}; let ms;
  if (bt && bt.mensual && bt.mensual.length) { bt.mensual.forEach((x) => { by[x.m] = x.pnl; }); ms = bt.mensual.map((x) => x.m); }   // mark-to-market: P&L repartido por los meses que la operacion estuvo viva
  else { (bt && bt.operaciones || []).forEach((o) => { if (!o.pnl) return; const m = new Date(o.t).toISOString().slice(0, 7); by[m] = (by[m] || 0) + o.pnl; }); ms = Object.keys(by).sort(); }
  if (!ms.length) return '';
  const mx = Math.max(1, ...ms.map((m) => Math.abs(by[m]))), bw = (W - 2 * pad) / ms.length, zY = H / 2;
  const bars = ms.map((m, i) => { const v = by[m], h = (Math.abs(v) / mx) * (H / 2 - pad), x = pad + i * bw + bw * .15, w = bw * .7, y = v >= 0 ? zY - h : zY, col = v >= 0 ? UP : DN; return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${Math.max(1, h).toFixed(1)}" rx="2" fill="${col}" fill-opacity=".85"/><text x="${(x + w / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" fill="#8a93a0" font-family="IBM Plex Mono,monospace" font-size="9">${m.slice(5)}</text><text x="${(x + w / 2).toFixed(1)}" y="${(v >= 0 ? y - 4 : y + h + 10).toFixed(1)}" text-anchor="middle" fill="${col}" font-family="IBM Plex Mono,monospace" font-size="9">${v >= 0 ? '+' : '-'}$${Math.abs(Math.round(v))}</text>`; }).join('');
  return `<svg viewBox="0 0 ${W} ${H}"><line x1="${pad}" y1="${zY}" x2="${W - pad}" y2="${zY}" stroke="rgba(255,255,255,.2)"/>${bars}</svg>`;
}

const CSS = `
.trr-ov{position:fixed;inset:0;z-index:9000;background:rgba(3,5,9,.88);display:flex;align-items:center;justify-content:center;padding:14px;backdrop-filter:blur(6px)}
.trr{width:min(1180px,97vw);aspect-ratio:16/9;max-height:94vh;background:#0b0e13;border:1px solid rgba(255,255,255,.1);border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.7);display:grid;grid-template-rows:auto 1fr;overflow:hidden;color:#e8edf2;font-family:Inter,system-ui,sans-serif}
.trr-top{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.08)}
.trr-top b{font:800 16px 'Chakra Petch',system-ui,sans-serif;color:#fff}
.trr-top .n{font:600 11px 'IBM Plex Mono',ui-monospace,monospace;color:#8a93a0;margin-left:4px}
.trr-lg{margin-left:auto;height:32px;padding:0 10px;border-radius:9px;border:1px solid rgba(232,184,75,.45);background:none;color:#E8B84B;font:700 11px 'IBM Plex Mono',ui-monospace,monospace;cursor:pointer}
.trr-lg:hover{background:rgba(232,184,75,.1)}
.trr-x{width:32px;height:32px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:none;color:#c4cad3;cursor:pointer;font-size:16px;line-height:1}
.trr-body{display:grid;grid-template-columns:272px 1fr;min-height:0}
.trr-side{border-right:1px solid rgba(255,255,255,.08);overflow:auto;padding:8px}
.trr-li{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:10px;cursor:pointer;border:1px solid transparent}
.trr-li:hover{background:rgba(255,255,255,.04)}
.trr-li.on{background:rgba(232,184,75,.08);border-color:rgba(232,184,75,.35)}
.trr-li img,.trr-li .av{width:34px;height:34px;border-radius:50%;object-fit:cover;flex:none;background:#1a2230;display:grid;place-items:center;font:700 12px system-ui;color:#cbd5e1}
.trr-li .nm{font-weight:700;font-size:13.5px;color:#fff;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.trr-li .co{font:700 11px 'IBM Plex Mono',ui-monospace,monospace;color:#8a93a0;margin-left:6px}
.trr-li .rt{margin-left:auto;font:700 12.5px 'IBM Plex Mono',ui-monospace,monospace}
.trr-main{overflow:auto;padding:18px 20px 20px;min-width:0;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.45) rgba(255,255,255,.04)}
.trr-main::-webkit-scrollbar,.trr-tbl::-webkit-scrollbar,.trr-side::-webkit-scrollbar{width:8px;height:8px}.trr-main::-webkit-scrollbar-thumb,.trr-tbl::-webkit-scrollbar-thumb,.trr-side::-webkit-scrollbar-thumb{background:rgba(232,184,75,.4);border-radius:8px;border:2px solid #0b0e13}.trr-main::-webkit-scrollbar-track,.trr-tbl::-webkit-scrollbar-track,.trr-side::-webkit-scrollbar-track{background:rgba(255,255,255,.04)}
.trr-hd{display:flex;align-items:center;gap:14px;margin-bottom:14px}
.trr-hd img,.trr-hd .av{width:58px;height:58px;border-radius:50%;object-fit:cover;background:#1a2230;display:grid;place-items:center;font:700 18px system-ui;color:#cbd5e1}
.trr-hd h3{margin:0;font:800 21px 'Chakra Petch',system-ui,sans-serif;color:#fff}
.trr-hd small{display:block;color:#8a93a0;font:600 11.5px 'IBM Plex Mono',ui-monospace,monospace;margin-top:3px}
.trr-badge{display:inline-flex;align-items:center;gap:6px;margin-top:6px;padding:3px 9px;border-radius:6px;border:1px solid rgba(46,232,106,.4);color:#2ee86a;font:700 10px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.04em}
.trr-badge.live{border-color:rgba(232,184,75,.45);color:#E8B84B}
.trr-acap{margin-left:auto;text-align:right}.trr-acap span{display:block;font:600 10px 'IBM Plex Mono',ui-monospace,monospace;color:#8a93a0;text-transform:uppercase;letter-spacing:.06em}.trr-acap b{font:800 22px 'IBM Plex Mono',ui-monospace,monospace;color:#fff}
.trr-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-bottom:14px}
.trr-st{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:10px;padding:9px 12px}
.trr-st span{display:block;font:600 9.5px 'IBM Plex Mono',ui-monospace,monospace;color:#8a93a0;text-transform:uppercase;letter-spacing:.06em}
.trr-st{min-width:0}.trr-st b{display:block;font:700 14px 'IBM Plex Mono',ui-monospace,monospace;color:#E8B84B;overflow-wrap:anywhere;line-height:1.25}.trr-st b.up{color:#2ee86a}.trr-st b.dn{color:#ff5b6e}
.trr-charts{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:14px}
.trr-ch{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:12px;cursor:zoom-in}
.trr-ch:hover{border-color:rgba(232,184,75,.4)}
.trr-ch h5{margin:0 0 8px;font:700 10px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#8a93a0}
.trr-ch h5::after{content:' ⤢';color:#E8B84B}
.trr-ch svg{width:100%;height:auto;display:block}
.trr-tbl{border:1px solid rgba(255,255,255,.08);border-radius:10px;overflow:auto;max-height:340px;margin-bottom:14px;scrollbar-width:thin;scrollbar-color:rgba(232,184,75,.45) rgba(255,255,255,.04)}
.trr-tbl table{width:100%;border-collapse:collapse;font:500 11.5px 'IBM Plex Mono',ui-monospace,monospace}
.trr-tbl th{position:sticky;top:0;background:#0d1117;color:#8a93a0;text-align:left;padding:7px 10px;border-bottom:1px solid rgba(255,255,255,.12)}
.trr-tbl td{padding:6px 10px;border-bottom:1px solid rgba(255,255,255,.05);color:#c4cad3;white-space:nowrap}
.trr-acts{display:flex;gap:10px;flex-wrap:wrap;margin:0 0 14px}
.trr-btn:active{transform:scale(.97)}
.trr-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:44px;padding:0 20px;border-radius:12px;border:0;background:linear-gradient(180deg,#f3cd6a,#d9a63a);color:#141004;font:800 14px 'Chakra Petch',system-ui,sans-serif;cursor:pointer;text-decoration:none;flex:1 1 200px}
.trr-btn.ghost{background:none;border:1px solid rgba(232,184,75,.5);color:#E8B84B}
.trr-note{font-size:11px;color:#6b7280;line-height:1.55;margin:0}
.trr-back{display:none}
.trr-st--cap{display:none}
.trr-empty{padding:40px 16px;text-align:center;color:#aab2bd;line-height:1.6}
.trr-zoom{position:fixed;inset:0;z-index:9100;background:rgba(3,5,9,.94);display:flex;align-items:center;justify-content:center;padding:20px;cursor:zoom-out}
.trr-zoom .zc{width:min(1150px,96vw);background:#0b1017;border:1px solid #1c2530;border-radius:14px;padding:22px}
.trr-zoom h5{margin:0 0 12px;font:700 12px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#E8B84B}
.trr-zoom svg{width:100%;height:auto;display:block}
@media(max-width:820px){.trr{aspect-ratio:auto;height:min(900px,96vh)}.trr-body{grid-template-columns:1fr;grid-template-rows:1fr}.trr-side{border-right:0;padding:8px}.trr-li{padding:11px 10px}.trr-li img,.trr-li .av{width:40px;height:40px}.trr-li .nm{font-size:15px}.trr.v-detalle .trr-side{display:none}.trr.v-lista .trr-main{display:none}.trr-back{display:inline-flex;align-items:center;height:32px;padding:0 10px;margin:0 0 10px;border-radius:9px;border:1px solid rgba(255,255,255,.16);background:none;color:#c4cad3;font:700 12px 'Chakra Petch',system-ui,sans-serif;cursor:pointer}.trr-hd{gap:12px;margin-bottom:12px}.trr-hd img,.trr-hd .av{width:48px;height:48px}.trr-hd h3{font-size:19px}.trr-hd small{font-size:11px;white-space:normal}.trr-badge{display:none}.trr-acap{display:none}.trr-st--cap{display:block}.trr-stats{grid-template-columns:1fr 1fr}.trr-main{padding:14px}.trr-charts{grid-template-columns:1fr}.trr-tbl{max-height:260px}.trr-acts .trr-btn{flex:1 1 100%}}
`;

let OV = null, SEL = null, CFG = null, _langAbierta = '';
const $ = (s) => OV && OV.querySelector(s);
const av = (a, cls) => a.foto ? `<img class="${cls || ''}" src="${esc(a.foto)}" alt="">` : `<span class="av ${cls || ''}">${esc((a.nombre || '?').slice(0, 2).toUpperCase())}</span>`;
const resTxt = (o, L) => o.estado === 'won' ? L.won : o.estado === 'lost' ? L.lost : o.estado === 'cancelled' ? L.nofill : o.estado === 'expired' ? L.exp : o.estado;

function retornoDe(a) { const b = BT[a.id]; if (b && b.resumen) return b.resumen.retornoPct; if (a.saldo0 && a.saldo && a.saldo !== a.saldo0) return +(((a.saldo / a.saldo0) - 1) * 100).toFixed(2); return null; }
function filaLista(a, L) {
  const r = retornoDe(a); const txt = r == null ? (a.hit != null ? a.hit + '%' : '—') : (r >= 0 ? '+' : '') + r.toFixed(1) + '%';
  return `<div class="trr-li${a.id === SEL ? ' on' : ''}" data-id="${esc(a.id)}">${av(a)}<span class="nm">${esc(a.nombre)}</span><span class="co">${esc(a.coin || '')}</span><span class="rt ${r == null ? '' : r >= 0 ? 'up' : 'dn'}" style="color:${r == null ? '#8a93a0' : r >= 0 ? UP : DN}">${txt}</span></div>`;
}
function tabla(ops, L) {
  const rows = ops.map((o) => { const dt = new Date(o.t).toISOString().slice(0, 16).replace('T', ' '); const rc = o.estado === 'won' ? UP : o.estado === 'lost' ? DN : '#8a93a0'; const pc = o.pnl > 0 ? UP : o.pnl < 0 ? DN : '#8a93a0'; return `<tr><td>${dt}</td><td>${esc(o.par || '')}${o.par ? ' ' : ''}${esc(o.lado)}</td><td>${o.e != null ? fmtPrecio(o.e) : ''}</td><td>${o.sl != null ? fmtPrecio(o.sl) : ''}</td><td>${o.px != null ? fmtPrecio(o.px) : (o.tp != null ? fmtPrecio(o.tp) : '')}</td><td style="color:${rc}">${resTxt(o, L)}</td><td style="color:${rc};font-weight:700">${o.R != null ? (o.R > 0 ? '+' : '') + Number(o.R).toFixed(2) + 'R' : ''}</td><td style="color:${pc};font-weight:700">${o.pnl ? money(o.pnl) : '—'}</td><td>${o.capital != null ? usd(o.capital) : ''}</td></tr>`; }).join('');
  return `<div class="trr-tbl"><table><thead><tr><th>${L.date}</th><th>${L.side}</th><th>${L.entry}</th><th>SL</th><th>${L.exit}</th><th>${L.res}</th><th>R</th><th>${L.pnl}</th><th>${L.cap}</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function panel(a, bt, L) {
  const acap = a.capital != null ? `<div class="trr-acap"><span>${L.acap}</span><b>${usd(a.capital)}</b></div>` : '';
  const back = `<button class="trr-back" type="button" data-act="back">‹ ${L.back}</button>`;
  const stCap = a.capital != null ? `<div class="trr-st trr-st--cap"><span>${L.acap}</span><b>${usd(a.capital)}</b></div>` : '';
  const head = back + `<div class="trr-hd">${av(a)}<div><h3>${esc(a.nombre)}</h3><small>${esc(a.coin || '')}${a.estrategia ? ' · ' + esc(a.estrategia) : ''}${a.iv ? ' · ' + esc(a.iv) : ''}</small><span class="trr-badge${a.pro ? ' live' : ''}">${a.id === 'desk' ? (CFG.lang === 'es' ? 'Cartera · 6 analistas' : 'Portfolio · 6 analysts') : (a.pro ? L.live : L.house)}</span></div>${acap}</div>`;
  const acts = `<div class="trr-acts">${a.id === 'desk' ? '' : (CFG.modo === 'lobby' ? `<a class="trr-btn" href="/signals?trader=${encodeURIComponent(a.id)}">→ ${L.open}</a>` : `<button class="trr-btn" type="button" data-act="abrir">→ ${L.openA}</button>`)}${bt && CFG.alDescargar ? `<button class="trr-btn ghost" type="button" data-act="dl">⬇ ${L.dl}</button>` : ''}</div>`;
  if (bt && bt.resumen) {
    const R = bt.resumen, M = bt.meta, up = R.retornoPct >= 0, ops = bt.operaciones;
    const st = (l, v, c) => `<div class="trr-st"><span>${l}</span><b class="${c || ''}">${v}</b></div>`;
    return head + acts + `<div class="trr-stats">` + stCap
      + st(L.ret, (up ? '+' : '') + R.retornoPct + '%', up ? 'up' : 'dn') + st(L.dd, R.ddMax + '%', 'dn')
      + st(L.trades, R.señales + ' · ' + R.porDia + L.perDay) + st(L.hit, R.aciertoPct + '%')
      + st(L.green, (R.mesesPos != null ? R.mesesPos : (R.meses || 0) - (R.mesesNeg || 0)) + '/' + (R.meses || 0), 'up') + st(L.cap, usd(M.capitalInicial) + ' → ' + usd(R.capitalFinal), up ? 'up' : 'dn')
      + `</div><div class="trr-charts"><div class="trr-ch"><h5>${L.eq}</h5>${equitySVG(ops, M.capitalInicial)}</div><div class="trr-ch"><h5>${L.mon}</h5>${monthlySVG(bt)}</div></div>`
      + `<h5 style="margin:0 0 8px;font:700 10px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#8a93a0">${L.hist} (${ops.length})</h5>` + tabla(ops, L) + `<p class="trr-note">${L.note}</p>`;
  }
  // Trader sin backtest: historial real
  const h = a.historial || [];
  const won = a.won || 0, lost = a.lost || 0, n = won + lost;
  if (!h.length && !n) return head + acts + `<div class="trr-empty">${L.none}</div>`;
  const st = (l, v, c) => `<div class="trr-st"><span>${l}</span><b class="${c || ''}">${v}</b></div>`;
  return head + acts + `<div class="trr-stats">` + stCap + st(L.trades, a.sig != null ? a.sig : h.length) + st(L.wl, `<i style="color:${UP};font-style:normal">${won}</i> / <i style="color:${DN};font-style:normal">${lost}</i>`) + st(L.hit, n ? Math.round(100 * won / n) + '%' : '—') + (a.wk != null ? st(L.week, (a.wk >= 0 ? '+' : '') + a.wk.toFixed(1) + 'R', a.wk >= 0 ? 'up' : 'dn') : '') + `</div>`
    + (h.length ? `<h5 style="margin:0 0 8px;font:700 10px 'IBM Plex Mono',ui-monospace,monospace;letter-spacing:.1em;text-transform:uppercase;color:#8a93a0">${L.hist} (${h.length})</h5>` + tabla(h, L) : '') + `<p class="trr-note">${L.noteLive}</p>`;
}
function vista(v) { if (OV) { OV.querySelector('.trr').classList.toggle('v-lista', v === 'lista'); OV.querySelector('.trr').classList.toggle('v-detalle', v === 'detalle'); } }
async function pintar(id) {
  SEL = id; vista('detalle'); const L = T[CFG.lang] || T.en; const a = CFG.analistas.find((x) => x.id === id) || CFG.analistas[0]; if (!a) return;
  $('.trr-side').innerHTML = CFG.analistas.map((x) => filaLista(x, L)).join('');
  $('.trr-main').innerHTML = `<div class="trr-empty">…</div>`;
  const bt = a.pro ? null : await fetchBT(a.id);
  if (SEL !== id || !OV) return;
  $('.trr-side').innerHTML = CFG.analistas.map((x) => filaLista(x, L)).join('');   // con el retorno ya cargado
  $('.trr-main').innerHTML = panel(a, bt, L); $('.trr-main').scrollTop = 0;
  OV.querySelectorAll('.trr-li').forEach((el) => { el.onclick = () => pintar(el.dataset.id); });
  const ab = $('[data-act="abrir"]'); if (ab) ab.onclick = () => { cerrar(); CFG.alAbrir && CFG.alAbrir(a.id); };
  const dl = $('[data-act="dl"]'); if (dl) dl.onclick = () => CFG.alDescargar && CFG.alDescargar(a.id, bt);
  const bk = $('[data-act="back"]'); if (bk) bk.onclick = () => { vista('lista'); $('.trr-main').innerHTML = `<div class="trr-empty">${L.pick}</div>`; SEL = null; $('.trr-side').innerHTML = CFG.analistas.map((x) => filaLista(x, L)).join(''); OV.querySelectorAll('.trr-li').forEach((el) => { el.onclick = () => pintar(el.dataset.id); }); };
  OV.querySelectorAll('.trr-ch').forEach((ch) => { ch.onclick = () => { const z = document.createElement('div'); z.className = 'trr-zoom'; z.innerHTML = `<div class="zc">${ch.innerHTML}</div>`; z.onclick = () => z.remove(); document.body.appendChild(z); }; });
}
export function cerrar() { if (OV) { OV.remove(); OV = null; _langAbierta = ''; } document.documentElement.style.overflow = ''; }
export async function abrirTrackRecord(cfg) {
  CFG = Object.assign({ lang: 'en', modo: 'lobby', analistas: [] }, cfg || {});
  if (!document.getElementById('trr-css')) { const s = document.createElement('style'); s.id = 'trr-css'; s.textContent = CSS; document.head.appendChild(s); }
  if (OV && (!cfg || !cfg.lang || cfg.lang === _langAbierta)) { if (cfg && cfg.seleccionado && cfg.seleccionado !== SEL) pintar(cfg.seleccionado); return; }   // ya abierta: no se recrea (el scroll del usuario se respeta)
  _langAbierta = CFG.lang;
  cerrar();
  const L = T[CFG.lang] || T.en;
  OV = document.createElement('div'); OV.className = 'trr-ov';
  OV.innerHTML = `<div class="trr" role="dialog" aria-modal="true"><div class="trr-top"><b>${L.title}</b><span class="n">${CFG.analistas.length}</span><button class="trr-lg" type="button" title="${CFG.lang === 'es' ? 'Read in English' : 'Leer en español'}">${CFG.lang === 'es' ? 'EN' : 'ES'}</button><button class="trr-x" type="button" aria-label="${L.close}">✕</button></div><div class="trr-body"><div class="trr-side"></div><div class="trr-main"></div></div></div>`;
  document.body.appendChild(OV); document.documentElement.style.overflow = 'hidden';
  OV.addEventListener('click', (e) => { if (e.target === OV) cerrar(); });
  $('.trr-x').onclick = cerrar;
  $('.trr-lg').onclick = () => { const sel = SEL; abrirTrackRecord(Object.assign({}, CFG, { lang: CFG.lang === 'es' ? 'en' : 'es', seleccionado: sel })); };
  const onKey = (e) => { if (e.key === 'Escape') { cerrar(); document.removeEventListener('keydown', onKey); } }; document.addEventListener('keydown', onKey);
  // precargar backtests de la casa para que la lista muestre su retorno
  await Promise.all(CFG.analistas.filter((a) => !a.pro).map((a) => fetchBT(a.id)));
  const conBT = CFG.analistas.find((a) => BT[a.id] && BT[a.id].resumen);
  const movil = window.matchMedia && window.matchMedia('(max-width:820px)').matches;
  if (movil && !CFG.seleccionado) { vista('lista'); $('.trr-side').innerHTML = CFG.analistas.map((x) => filaLista(x, L)).join(''); $('.trr-main').innerHTML = `<div class="trr-empty">${L.pick}</div>`; OV.querySelectorAll('.trr-li').forEach((el) => { el.onclick = () => pintar(el.dataset.id); }); return; }
  pintar(CFG.seleccionado || (conBT && conBT.id) || (CFG.analistas[0] && CFG.analistas[0].id));
}
/* Atajo para abrir el Track Record con los 6 analistas de la casa (S-Trend 2.0), desde Radar / Trend Bot. */
// Rutas de foto ABSOLUTAS: este modulo se abre tambien desde /modules/strendbot y /modules/radar, donde una ruta relativa fallaria.
export const ANALISTAS_CASA = [
  { id: 'desk', nombre: 'Apex', coin: '×6', estrategia: 'Cartera de 6 · S-Trend 2.0', iv: '45m' },
  { id: 'atlas', nombre: 'Atlas', coin: 'DOT', estrategia: 'S-Trend 2.0', iv: '45m', foto: '/assets/img/analistas/atlas.webp' },
  { id: 'nova', nombre: 'Nova', coin: 'LINK', estrategia: 'S-Trend 2.0', iv: '45m', foto: '/assets/img/analistas/nova.webp' },
  { id: 'helios', nombre: 'Helios', coin: 'SOL', estrategia: 'S-Trend 2.0', iv: '45m', foto: '/assets/img/analistas/helios.webp?v=2' },
  { id: 'tide', nombre: 'Tide', coin: 'BTC', estrategia: 'S-Trend 2.0', iv: '45m', foto: '/assets/img/analistas/tide.webp' },
  { id: 'argos', nombre: 'Argos', coin: 'ADA', estrategia: 'S-Trend 2.0', iv: '45m', foto: '/assets/img/analistas/argos.webp' },
  { id: 'forge', nombre: 'Forge', coin: 'AAVE', estrategia: 'S-Trend 2.0', iv: '45m', foto: '/assets/img/analistas/forge.webp' }
];
export function abrirCasa(lang) { return abrirTrackRecord({ lang: lang || 'en', modo: 'lobby', analistas: ANALISTAS_CASA }); }
