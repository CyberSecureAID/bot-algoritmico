/* ============================================================================
   velas-replay.js — TIPO DE VELA y REPRODUCCIÓN (bar replay) compartidos.
   Es el mismo botón de velitas, la misma ventana emergente con los ejemplos y el
   mismo replay animado (la vela sube y baja hasta que se agota su tiempo y pasa a
   la siguiente) que tiene la sección Chart, empaquetados para que CUALQUIER otra
   sección de Análisis los monte con tres llamadas:

     const sv = serieVirtual({ chart, LC });          // sustituye a chart.addSeries(Candlestick)
     sv.setData(ohlc); sv.update(c);                  // la sección sigue hablando en OHLC
     botonTipo(el, { serie: sv });                    // el botón de las velitas
     const rep = crearReplay({ host, chart, serie: sv, getVelas, aplicar, alSalir });

   El tipo elegido se guarda en localStorage (df-tipo-vela-v1) y es el mismo en todas
   las secciones (Chart incluida, que lo lee de su propia clave df-chart-tipo-v1).

   Reglas de la casa: nada de red aquí; las secciones siguen pidiendo sus datos a
   Binance como siempre. Este módulo solo pinta y anima.
   ============================================================================ */

import { N as NIV } from './niveles/estado.js?v=1';   // posiciones DEMO del replay: se dibujan con la herramienta de posición de niveles (solo dibujo, nunca contrato)

export const TIPOS = ['velas', 'huecas', 'barras', 'ha', 'linea', 'marcadores', 'escalon', 'area', 'base', 'hlc', 'columnas', 'renko'];
export const TIPO_NOM = { velas: 'Candles', huecas: 'Hollow candles', barras: 'Bars', ha: 'Heikin Ashi', linea: 'Line', marcadores: 'Line with markers', escalon: 'Step line', area: 'Area', base: 'Baseline', hlc: 'HLC area', columnas: 'Columns', renko: 'Renko' };
export const TIPO_NOM_ES = { velas: 'Velas', huecas: 'Velas huecas', barras: 'Barras', ha: 'Heikin Ashi', linea: 'Línea', marcadores: 'Línea con marcas', escalon: 'Escalonada', area: 'Área', base: 'Línea base', hlc: 'Área HLC', columnas: 'Columnas', renko: 'Renko' };
export const UP = '#2ee86a', DN = '#ff5b6e', ORO = '#E8B84B';
const KEY = 'df-tipo-vela-v1';

export const IC = {
  velas: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3v3M8 18v3M16 7v2M16 15v2"/><rect x="5" y="6" width="6" height="12" rx="1"/><rect x="13" y="9" width="6" height="6" rx="1"/></svg>',
  replay: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/><path d="M11 9v6l5-3z" fill="currentColor"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M7 5v14l12-7z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg>',
  step: '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor"><path d="M6 5v14l9-7z"/><path d="M17 5h2v14h-2z"/></svg>',
  pick: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3v18M5 8l7-5 7 5"/></svg>'
};

/* ───────── estilos (una vez) ───────── */
let _css = false;
function css() {
  if (_css) return; _css = true;
  const st = document.createElement('style'); st.id = 'vr-css';
  st.textContent = `
  .vr-ico{width:34px;height:34px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#aeb9c6;cursor:pointer;display:grid;place-items:center;flex:0 0 auto}
  .vr-ico:hover{color:#fff;border-color:#C9A84B}.vr-ico.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .vr-ico.txt{width:auto;padding:0 11px;gap:6px;display:inline-flex;align-items:center;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif}
  .vr-ico.sm{width:30px;height:30px;border-radius:8px}
  .vr-tipos{position:fixed;z-index:2147483000;width:min(420px,calc(100vw - 16px));padding:8px;border-radius:14px;background:#0d1117;border:1px solid #2b3139;box-shadow:0 20px 44px rgba(0,0,0,.55);display:grid;grid-template-columns:1fr 1fr;gap:4px}
  .vr-tipos button{display:flex;align-items:center;gap:10px;height:48px;padding:0 10px;border-radius:10px;border:1px solid transparent;background:transparent;color:#d7dde6;font:600 12.5px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer;text-align:left}
  .vr-tipos button:hover{background:#161b22}.vr-tipos button.on{border-color:#C9A84B;background:#1b1407;color:#E8B84B}
  .vr-tipos svg{flex:0 0 auto;background:#05070a;border-radius:6px;padding:2px}
  .vr-hint{position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:6;padding:7px 12px;border-radius:9px;background:#1b1407;border:1px solid #C9A84B;color:#E8B84B;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;pointer-events:none;white-space:nowrap}
  .vr-rep{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);z-index:7;display:flex;align-items:center;gap:4px;padding:5px 7px;border-radius:12px;background:linear-gradient(180deg,rgba(24,30,40,.96),rgba(14,18,26,.96));border:1px solid rgba(255,255,255,.12);box-shadow:0 14px 40px rgba(0,0,0,.6);width:max-content;max-width:calc(100% - 16px);flex-wrap:wrap;justify-content:center}
  .vr-rep button{height:28px;min-width:28px;padding:0 7px;border-radius:7px;border:1px solid #2b3139;background:#12161c;color:#cfd8e2;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:4px;font:700 11px 'IBM Plex Mono',monospace}
  .vr-rep button:hover{border-color:#C9A84B;color:#fff}.vr-rep button.on{background:#1b1407;color:#E8B84B;border-color:#C9A84B}
  .vr-rep .lbl{font:600 11px 'IBM Plex Mono',monospace;color:#8b95a1;padding:0 6px;white-space:nowrap}
  .vr-rep .cd{display:inline-flex;align-items:center;gap:6px;font:800 12px 'IBM Plex Mono',monospace;color:#E8B84B;padding:0 8px;min-width:58px}
  .vr-rep .cd i{width:12px;height:12px;border-radius:50%;background:conic-gradient(#E8B84B calc(var(--p,0)*1turn),#2b3139 0);display:inline-block}
  .vr-conf{position:fixed;inset:0;z-index:2147483001;background:rgba(3,5,8,.6);display:grid;place-items:center;padding:16px}
  .vr-conf .bx{width:min(380px,100%);padding:16px;border-radius:14px;background:#0d1117;border:1px solid #2b3139;box-shadow:0 20px 50px rgba(0,0,0,.6);color:#d7dde6;font:500 13px 'Plus Jakarta Sans',system-ui,sans-serif;line-height:1.5}
  .vr-conf .bx b{color:#E8B84B}.vr-conf .row{display:flex;gap:8px;margin-top:14px;justify-content:flex-end}
  .vr-conf .row button{height:34px;padding:0 14px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#d7dde6;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .vr-conf .row button.go{background:linear-gradient(180deg,#E8B84B,#C9A84B);color:#1a1405;border-color:transparent}
  /* ── Trading DEMO dentro del replay (opcional). Botones con el 3D de Trading Demo. ── */
  .vr-rep .sep,.ch-rep .sep{width:1px;height:20px;background:rgba(255,255,255,.12);margin:0 3px;flex:0 0 auto}
  .vr-rep .bal,.ch-rep .bal{display:inline-flex;align-items:center;gap:6px;font:700 11px 'IBM Plex Mono',monospace;color:#8b95a1;white-space:nowrap}
  .vr-rep .bal input,.ch-rep .bal input{width:6ch;min-width:6ch;max-width:18ch;-moz-appearance:textfield;appearance:textfield;height:26px;border-radius:7px;border:1px solid #2b3139;background:#0d1117;color:#eef2f7;font:700 11.5px 'IBM Plex Mono',monospace;text-align:right;padding:0 7px;color-scheme:dark;transition:width .12s}
  .vr-rep .bal input::-webkit-inner-spin-button,.ch-rep .bal input::-webkit-inner-spin-button,.vr-rep .bal input::-webkit-outer-spin-button,.ch-rep .bal input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}.vr-rep .bal input:disabled{opacity:.55}
  .vr-rep .bal .st,.ch-rep .bal .st{display:inline-flex;flex-direction:column;gap:5px;margin-left:1px}
  .vr-rep .bal .st b,.ch-rep .bal .st b{display:block;width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;cursor:pointer;opacity:.7}
  .vr-rep .bal .st b:hover,.ch-rep .bal .st b:hover{opacity:1}.vr-rep .bal .st b.up{border-bottom:5px solid #8b95a1}.vr-rep .bal .st b.dn{border-top:5px solid #8b95a1}
  .vr-rep .bal.off .st b,.ch-rep .bal.off .st b{opacity:.25;cursor:not-allowed}
  .vr-rep .op,.ch-rep .op{height:28px;min-width:60px;padding:0 10px;border-radius:8px;border:none;font:800 11.5px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.05em;cursor:pointer;transition:transform .06s,filter .12s,box-shadow .06s}
  .vr-rep .op.long,.ch-rep .op.long{background:linear-gradient(180deg,#4dffa0,#1fc96e);color:#04210f;box-shadow:0 3px 0 #11813f}
  .vr-rep .op.short,.ch-rep .op.short{background:linear-gradient(180deg,#ff8a95,#e03546);color:#2a0509;box-shadow:0 3px 0 #8f1f2a}
  .vr-rep .op:hover,.ch-rep .op:hover{filter:brightness(1.06);border-color:transparent;color:inherit}
  .vr-rep .op:active,.ch-rep .op:active{transform:translateY(2px);box-shadow:none}
  .vr-rep .op:disabled,.ch-rep .op:disabled{opacity:.38;cursor:not-allowed;transform:none;filter:none}
  .vr-rep .pnl,.ch-rep .pnl{font:800 12px 'IBM Plex Mono',monospace;padding:0 6px;text-align:right;white-space:nowrap;color:#8b95a1}
  .vr-rep .pnl:empty,.ch-rep .pnl:empty{display:none}.vr-rep .pnl.up{color:#2ee86a}.vr-rep .pnl.dn{color:#ff5b6e}
  .vr-pickline{position:absolute;top:0;bottom:0;width:0;border-left:2px dashed #E8B84B;pointer-events:none;z-index:6;animation:vrpl 1s ease-in-out infinite}
  .vr-pickline::after{content:'';position:absolute;left:-7px;top:50%;width:12px;height:12px;border-radius:50%;border:2px solid #E8B84B;transform:translateY(-50%);animation:vrpp 1s ease-out infinite}
  @keyframes vrpl{0%,100%{opacity:.35}50%{opacity:1}}
  @keyframes vrpp{0%{transform:translateY(-50%) scale(.6);opacity:1}100%{transform:translateY(-50%) scale(2.2);opacity:0}}
  .vr-res{position:fixed;inset:0;z-index:2147483001;background:rgba(3,5,8,.74);display:grid;place-items:center;padding:16px}
  .vr-res .bx{width:min(620px,100%);max-height:92vh;overflow:auto;padding:14px;border-radius:16px;background:#0d1117;border:1px solid #2b3139;box-shadow:0 20px 50px rgba(0,0,0,.6);color:#d7dde6;font:500 13px 'Plus Jakarta Sans',system-ui,sans-serif}
  .vr-res canvas{width:100%;height:auto;border-radius:10px;display:block}
  .vr-res .row{display:flex;gap:8px;margin-top:12px;justify-content:flex-end}
  .vr-res .row button{height:34px;padding:0 14px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#d7dde6;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .vr-res .row button.go{background:linear-gradient(180deg,#E8B84B,#C9A84B);color:#1a1405;border-color:transparent}
  @media(max-width:600px){.vr-tipos{grid-template-columns:1fr}}`;
  document.head.appendChild(st);
}

/* ───────── miniaturas de ejemplo (idénticas a Chart) ───────── */
export function miniTipo(t) {
  const U = UP, D = DN, G = ORO;
  const c = (x, o, cl, h, l, hollow) => `<line x1="${x}" y1="${h}" x2="${x}" y2="${l}" stroke="${cl}" stroke-width="1.2"/><rect x="${x - 3}" y="${Math.min(o, cl === U ? o - 8 : o + 8)}" width="6" height="8" fill="${hollow ? 'none' : cl}" stroke="${cl}" stroke-width="1.2"/>`;
  const velas = (hollow) => [[8, 26, U, 14, 32], [20, 20, U, 8, 26], [32, 12, D, 8, 26], [44, 18, D, 14, 30], [56, 24, U, 12, 30]].map(([x, o, cl, h, l]) => c(x, o, cl, h, l, hollow)).join('');
  const bars = [[8, 26, U, 14, 32], [20, 20, U, 8, 26], [32, 12, D, 8, 26], [44, 18, D, 14, 30], [56, 24, U, 12, 30]].map(([x, o, cl, h, l]) => `<line x1="${x}" y1="${h}" x2="${x}" y2="${l}" stroke="${cl}" stroke-width="1.6"/><line x1="${x - 4}" y1="${o}" x2="${x}" y2="${o}" stroke="${cl}" stroke-width="1.6"/><line x1="${x}" y1="${cl === U ? o - 8 : o + 8}" x2="${x + 4}" y2="${cl === U ? o - 8 : o + 8}" stroke="${cl}" stroke-width="1.6"/>`).join('');
  const pts = '4,28 14,18 24,22 34,10 44,16 54,8 62,14', poly = (extra) => `<polyline points="${pts}" fill="none" stroke="${G}" stroke-width="1.8" ${extra || ''}/>`;
  const step = `<polyline points="4,28 14,28 14,18 24,18 24,22 34,22 34,10 44,10 44,16 54,16 54,8 62,8" fill="none" stroke="${G}" stroke-width="1.8"/>`;
  const body = {
    velas: velas(false), huecas: velas(true), barras: bars, ha: velas(false).replace(/stroke-width="1.2"/g, 'stroke-width="1.2" opacity=".85"'),
    linea: poly(), marcadores: poly() + pts.split(' ').map((p) => { const [x, y] = p.split(','); return `<circle cx="${x}" cy="${y}" r="2" fill="${G}"/>`; }).join(''), escalon: step,
    area: `<polygon points="4,34 ${pts} 62,34" fill="rgba(232,184,75,.28)"/>` + poly(),
    base: `<line x1="2" y1="18" x2="64" y2="18" stroke="#5c6672" stroke-dasharray="3 2"/><polygon points="4,18 ${pts} 62,18" fill="rgba(46,232,106,.3)"/><polyline points="${pts}" fill="none" stroke="${U}" stroke-width="1.6"/>`,
    hlc: `<polygon points="4,24 14,14 24,18 34,6 44,12 54,4 62,10 62,18 54,12 44,20 34,14 24,26 14,22 4,32" fill="rgba(232,184,75,.22)"/>` + poly('stroke="#fff" stroke-width="1.2"'),
    columnas: [8, 20, 32, 44, 56].map((x, i) => `<rect x="${x - 4}" y="${[20, 14, 8, 16, 11][i]}" width="8" height="${34 - [20, 14, 8, 16, 11][i]}" fill="${i === 3 ? D : U}" opacity=".85"/>`).join(''),
    renko: [[4, 24, U], [14, 16, U], [24, 8, U], [34, 16, D], [44, 24, D], [54, 16, U]].map(([x, y, cl]) => `<rect x="${x}" y="${y}" width="9" height="8" fill="${cl}" opacity=".9"/>`).join('')
  }[t] || '';
  return `<svg viewBox="0 0 66 36" width="66" height="36" aria-hidden="true">${body}</svg>`;
}

/* El tipo de vela es POR SECCIÓN (clave): cada gráfica recuerda el suyo y no afecta a las demás.
   Sin clave usa la llave base (compatibilidad). */
function _llaveTipo(clave) { return clave ? KEY + ':' + clave : KEY; }
export function tipoGuardado(clave) { try { const t = localStorage.getItem(_llaveTipo(clave)); if (TIPOS.includes(t)) return t; } catch (_) {} return 'velas'; }
export function guardarTipo(t, clave) { try { localStorage.setItem(_llaveTipo(clave), t); } catch (_) {} }

/* ───────── ventana emergente de tipos (la misma de Chart) ───────── */
let _menu = null, _menuAncla = null;
function cerrarMenu() { if (_menu) { _menu.remove(); _menu = null; } if (_menuAncla) { try { _menuAncla.classList.remove('on'); } catch (_) {} } _menuAncla = null; document.removeEventListener('click', cerrarMenu); }
export function abrirMenuTipos({ ancla, actual, onPick, excluir, es } = {}) {
  css(); cerrarMenu();
  const nom = es ? TIPO_NOM_ES : TIPO_NOM, lista = TIPOS.filter((t) => !(excluir || []).includes(t));
  const m = document.createElement('div'); m.className = 'vr-tipos'; _menu = m; _menuAncla = ancla;
  m.innerHTML = lista.map((t) => `<button class="${t === actual ? 'on' : ''}" data-t="${t}">${miniTipo(t)}<span>${nom[t]}</span></button>`).join('');
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(); const w = m.offsetWidth, h = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
  m.style.top = (r.bottom + 6 + h > window.innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';   // si no cabe abajo, se abre hacia arriba
  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { m.querySelectorAll('[data-t]').forEach((x) => x.classList.toggle('on', x === b)); onPick && onPick(b.dataset.t); });
  setTimeout(() => document.addEventListener('click', cerrarMenu, { once: true }), 10);
  return m;
}
/* Botón de las velitas listo para usar: `el` es un <button> ya en el DOM (de la sección), `serie` es la serieVirtual
   (o un objeto con cambiarTipo(t) y tipo). Al elegir, se guarda y se avisa a onCambio. */
export function botonTipo(el, { serie, onCambio, excluir, es, clave } = {}) {
  css(); if (!el) return;
  if (!el.innerHTML.trim()) el.innerHTML = IC.velas;
  if (!el.title) el.title = es ? 'Tipo de gráfica' : 'Chart type';
  el.onclick = (e) => { e.stopPropagation(); if (_menu && _menuAncla === el) { cerrarMenu(); el.classList.remove('on'); return; }   // mismo botón → cerrar (toggle)
    el.classList.add('on'); abrirMenuTipos({ ancla: el, actual: serie ? serie.tipo : tipoGuardado(clave), excluir, es, onPick: (t) => { guardarTipo(t, clave); if (serie) serie.cambiarTipo(t); onCambio && onCambio(t); } }); };
}

/* ───────── transformaciones de datos ───────── */
export function heikin(v) { const out = []; let pO = null, pC = null; for (const c of v) { const ha = { time: c.time, close: (c.open + c.high + c.low + c.close) / 4, volume: c.volume }; ha.open = pO == null ? (c.open + c.close) / 2 : (pO + pC) / 2; ha.high = Math.max(c.high, ha.open, ha.close); ha.low = Math.min(c.low, ha.open, ha.close); pO = ha.open; pC = ha.close; out.push(ha); } return out; }
export function renko(v) {
  if (v.length < 20) return v;
  let atr = 0; for (let i = v.length - 15; i < v.length; i++) atr += v[i].high - v[i].low; atr /= 14; const b = atr || (v[v.length - 1].close * 0.01);
  const out = []; let ref = v[0].close, lastT = 0;
  for (const c of v) { let up = Math.floor((c.close - ref) / b), dn = Math.floor((ref - c.close) / b); let t = Math.max(c.time, lastT + 1);
    while (up-- > 0) { out.push({ time: t, open: ref, high: ref + b, low: ref, close: ref + b }); ref += b; lastT = t; t++; }
    while (dn-- > 0) { out.push({ time: t, open: ref, high: ref, low: ref - b, close: ref - b }); ref -= b; lastT = t; t++; } }
  return out;
}
/* OHLC (con color opcional por vela) → datos que entiende la serie del tipo. */
export function datosTipo(v, tipo, up = UP, dn = DN) {
  switch (tipo) {
    case 'ha': return heikin(v);
    case 'renko': return renko(v);
    case 'huecas': return v.map((c) => { const col = c.close >= c.open ? (c.color || up) : (c.color || dn); return { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, color: 'rgba(0,0,0,0)', borderColor: col, wickColor: col }; });
    case 'barras': return v.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close, color: c.color }));
    case 'linea': case 'marcadores': case 'escalon': case 'area': case 'base': return v.map((c) => ({ time: c.time, value: c.close }));
    case 'columnas': return v.map((c) => ({ time: c.time, value: c.close, color: c.color || (c.close >= c.open ? up : dn) }));
    default: return v.map((c) => { const o = { time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }; if (c.color) { o.color = c.color; o.wickColor = c.wickColor || c.color; o.borderColor = c.borderColor || c.color; } return o; });
  }
}
function crearSerieTipo(chart, LC, tipo, { up, dn, opciones, base }) {
  const ex = Object.assign({ priceLineVisible: true, lastValueVisible: true }, opciones || {});
  const lin = (extra) => chart.addSeries(LC.LineSeries, Object.assign({ color: ORO, lineWidth: 2 }, ex, extra || {}));
  if (tipo === 'huecas') return chart.addSeries(LC.CandlestickSeries, Object.assign({ upColor: 'rgba(0,0,0,0)', downColor: dn, borderVisible: true, borderUpColor: up, borderDownColor: dn, wickUpColor: up, wickDownColor: dn }, ex));
  if (tipo === 'barras') return chart.addSeries(LC.BarSeries, Object.assign({ upColor: up, downColor: dn, thinBars: false }, ex));
  if (tipo === 'linea') return lin();
  if (tipo === 'marcadores') return lin({ pointMarkersVisible: true, pointMarkersRadius: 3 });
  if (tipo === 'escalon') return lin({ lineType: 1 });
  if (tipo === 'area') return chart.addSeries(LC.AreaSeries, Object.assign({ lineColor: ORO, topColor: 'rgba(232,184,75,.35)', bottomColor: 'rgba(232,184,75,.02)', lineWidth: 2 }, ex));
  if (tipo === 'base') return chart.addSeries(LC.BaselineSeries, Object.assign({ baseValue: { type: 'price', price: base || 0 }, topLineColor: up, topFillColor1: 'rgba(46,232,106,.32)', topFillColor2: 'rgba(46,232,106,.03)', bottomLineColor: dn, bottomFillColor1: 'rgba(255,91,110,.03)', bottomFillColor2: 'rgba(255,91,110,.32)', lineWidth: 2 }, ex));
  if (tipo === 'hlc') return lin({ color: '#fff', lineWidth: 1.5 });
  if (tipo === 'columnas') return chart.addSeries(LC.HistogramSeries, Object.assign({ priceFormat: { type: 'price' }, base: 0 }, ex));
  return chart.addSeries(LC.CandlestickSeries, Object.assign({ upColor: up, downColor: dn, borderVisible: false, wickUpColor: up, wickDownColor: dn }, ex));
}

/* ───────── SERIE VIRTUAL ─────────
   Sustituye a `chart.addSeries(LC.CandlestickSeries, …)`. La sección le da OHLC (setData / update) y ella pinta según el
   tipo elegido; al cambiar de tipo crea la serie nueva, vuelve a cargar los datos y avisa (onCambio) para que la sección
   reenganche lo que dependa de la serie (capa de indicadores, marcadores). Todo lo demás (priceScale, priceToCoordinate,
   createPriceLine, applyOptions…) se delega a la serie real del momento. */
export function serieVirtual({ chart, LC, tipo, up = UP, dn = DN, opciones, onCambio, excluir, clave } = {}) {
  const st = { tipo: TIPOS.includes(tipo) ? tipo : tipoGuardado(clave), datos: [], real: null, extra: [], opts: opciones || {}, up, dn, onCambio };
  if ((excluir || []).includes(st.tipo)) st.tipo = 'velas';
  const baseDe = () => { const v = st.datos; return v.length ? v[Math.max(0, v.length - 160)].close : 0; };
  const crear = () => {
    st.real = crearSerieTipo(chart, LC, st.tipo, { up: st.up, dn: st.dn, opciones: st.opts, base: baseDe() });
    // Tras (re)crear la serie, lightweight-charts a veces no repinta el BORDE de las velas (se veían huecas sin cuerpo,
    // solo las mechas). Un applyOptions vacío en el siguiente frame fuerza el repintado completo, sin parpadeo ni resize.
    try { requestAnimationFrame(() => { try { chart.applyOptions({}); } catch (_) {} }); } catch (_) {}
    if (st.tipo === 'hlc') {
      const hi = chart.addSeries(LC.AreaSeries, { lineColor: 'rgba(232,184,75,.55)', topColor: 'rgba(232,184,75,.22)', bottomColor: 'rgba(232,184,75,.22)', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      const lo = chart.addSeries(LC.AreaSeries, { lineColor: 'rgba(232,184,75,.55)', topColor: '#05070a', bottomColor: '#05070a', lineWidth: 1, priceLineVisible: false, lastValueVisible: false });
      st.extra = [hi, lo];
    }
  };
  const pintarTodo = () => {
    try { st.real.setData(datosTipo(st.datos, st.tipo, st.up, st.dn)); } catch (_) {}
    if (st.extra.length === 2) { try { st.extra[0].setData(st.datos.map((c) => ({ time: c.time, value: c.high }))); st.extra[1].setData(st.datos.map((c) => ({ time: c.time, value: c.low }))); } catch (_) {} }
  };
  crear();
  const api = {
    get tipo() { return st.tipo; },
    get real() { return st.real; },
    get datos() { return st.datos; },
    setData(v) { st.datos = (v || []).slice(); pintarTodo(); },
    update(c) {
      if (!c) return;
      const n = st.datos.length;
      if (n && st.datos[n - 1].time === c.time) st.datos[n - 1] = c; else if (!n || c.time > st.datos[n - 1].time) st.datos.push(c); else return;
      if (st.tipo === 'ha' || st.tipo === 'renko') { pintarTodo(); return; }
      try {
        if (st.extra.length === 2) { st.extra[0].update({ time: c.time, value: c.high }); st.extra[1].update({ time: c.time, value: c.low }); }
        st.real.update(datosTipo([c], st.tipo, st.up, st.dn)[0]);
      } catch (_) {}
    },
    cambiarTipo(t) {
      if (!TIPOS.includes(t) || t === st.tipo) return;
      const vis = chart.timeScale().getVisibleLogicalRange && chart.timeScale().getVisibleLogicalRange();
      try { st.extra.forEach((x) => chart.removeSeries(x)); } catch (_) {} st.extra = [];
      try { chart.removeSeries(st.real); } catch (_) {}
      st.tipo = t; crear(); pintarTodo();
      try { if (vis) chart.timeScale().setVisibleLogicalRange(vis); } catch (_) {}
      try { st.onCambio && st.onCambio(t, api); } catch (_) {}
    },
    colores(u, d) { st.up = u || st.up; st.dn = d || st.dn; try { st.real.applyOptions(st.tipo === 'huecas' ? { borderUpColor: st.up, borderDownColor: st.dn, wickUpColor: st.up, wickDownColor: st.dn } : { upColor: st.up, downColor: st.dn, wickUpColor: st.up, wickDownColor: st.dn }); } catch (_) {} pintarTodo(); },
    remove() { try { st.extra.forEach((x) => chart.removeSeries(x)); } catch (_) {} try { chart.removeSeries(st.real); } catch (_) {} st.extra = []; st.real = null; },
    esVirtual: true
  };
  return new Proxy(api, {
    get(t, k) {
      if (k in t) return t[k];
      const r = st.real; if (!r) return undefined;
      const v = r[k]; return typeof v === 'function' ? v.bind(r) : v;
    },
    set(t, k, v) { if (k in t) { t[k] = v; return true; } try { st.real[k] = v; } catch (_) {} return true; }
  });
}

/* ───────── REPRODUCCIÓN (bar replay) ─────────
   crearReplay({
     host,                 // contenedor del gráfico (position:relative): ahí van la barra y la pista
     chart,                // chart de lightweight-charts (para elegir el punto de inicio con un clic); opcional
     indiceEn(x, y),       // alternativa para canvas: índice de vela bajo el cursor (x relativo al host)
     getVelas(),           // TODAS las velas de la sección (OHLC)
     aplicar(vis, viva),   // la sección repinta TODO con `vis` (velas visibles). `viva` = vela parcial en formación o null.
                           //   Aquí la sección debe recalcular sus indicadores base y la capa de indicadores (capa.recalc()).
     vivo(c),              // (opcional) actualización rápida de SOLO la última vela entre subpasos; si falta se usa aplicar()
     alSalir(),            // la sección vuelve al tiempo real (recarga / repinta con todas las velas)
     boton,                // <button> que activa el replay (se marca .on)
     es: () => bool        // idioma
   }) → { activo(), eligiendo(), toggle(), salir(), velasVisibles(), confirmar(que, cb), tick(c) }
   `tick(c)` lo llama la sección desde su stream: devuelve true si el replay está activo (la sección NO debe pintar). */
const SUBS = 16;
export function pathVela(c) {
  const up = c.close >= c.open, first = up ? c.low : c.high, second = up ? c.high : c.low;
  const keys = [[0, c.open], [0.3, first], [0.72, second], [1, c.close]], out = [];
  for (let i = 1; i <= SUBS; i++) {
    const t = i / SUBS; let k = 0; while (k < keys.length - 2 && t > keys[k + 1][0]) k++;
    const [t0, p0] = keys[k], [t1, p1] = keys[k + 1], u = (t - t0) / ((t1 - t0) || 1);
    let p = p0 + (p1 - p0) * (u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2);
    if (i < SUBS) p += (Math.sin(i * 12.9898 + c.time) * 0.5) * (c.high - c.low) * 0.12;
    out.push(Math.max(c.low, Math.min(c.high, p)));
  }
  return out;
}
/* Línea vertical punteada que late y sigue el puntero mientras se elige el inicio del replay: invita a hacer clic. */
export function crearLineaPick(h) {
  css();
  const ln = document.createElement('div'); ln.className = 'vr-pickline'; ln.style.left = '50%'; h.appendChild(ln);
  const mv = (e) => { const r = h.getBoundingClientRect(); ln.style.left = Math.max(0, Math.min(r.width, e.clientX - r.left)) + 'px'; };
  const tm = (e) => { if (e.touches && e.touches[0]) mv(e.touches[0]); };
  h.addEventListener('mousemove', mv); h.addEventListener('touchmove', tm, { passive: true });
  return { quitar() { try { h.removeEventListener('mousemove', mv); h.removeEventListener('touchmove', tm); ln.remove(); } catch (_) {} } };
}

/* ═══ Trading DEMO del bar replay (compartido). Simulador VISUAL y opcional: no toca contratos ni el clic derecho
   de "set position". La posición se dibuja con la herramienta de posición de niveles (SL/TP arrastrables, insignia S/L),
   marcada _replay (nunca se persiste). Saldo por defecto 1000 USD (editable), una posición a la vez, sin apalancamiento:
   P&L = variación % × saldo. SL/TP cierran solos al tocarse; la posición se cierra EN LA GRÁFICA borrándola (papelera).
   Al acabar el replay (o salir) se muestra el resumen con win rate e imagen descargable marcada DEMO.
   cx = { host(), es(), precio(), vela(), barMs(), activo(), par() } ═══ */
export function crearDemoReplay(cx) {
  css();
  const TR = { saldo: 1000, saldoIni: null, pos: null, hist: [], visto: false, vig: null };
  const hayNiv = () => { try { const h = cx.host(); return !!(h.querySelector('.nv-cvh') || h.querySelector('#nv-cv')); } catch (_) { return false; } };   // la sección dibuja niveles (capa compartida o Smart Levels): podemos pintar la posición
  const fmtP = (p) => { if (!(p > 0)) return '—'; const a = Math.abs(p), d = a >= 1000 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : 8; return p.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); };
  const SALDO_MAX = 1e9;   // tope: un saldo absurdo (muchos ceros) no rompe ni la barra ni la imagen final
  const saneaSaldo = (n) => (isFinite(n) && n > 0) ? Math.min(SALDO_MAX, Math.round(n * 100) / 100) : 1000;
  const fmtSaldo = (n) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
  const fmtUsd = (n) => (n >= 0 ? '+' : '-') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const ajustarAncho = (inp) => { inp.style.width = Math.max(7, Math.min(18, String(inp.value).length + 3.5)) + 'ch'; };
  const precioActual = () => { try { const p = cx.precio(); return p > 0 ? p : null; } catch (_) { return null; } };
  const barMs = () => { try { return cx.barMs() || 3600000; } catch (_) { return 3600000; } };
  function abrirDemo(lado) {
    if (TR.pos || !hayNiv()) return;
    const c = cx.vela(); const entry = precioActual() || (c && c.close); if (!c || !(entry > 0)) return;
    const saldo = +TR.saldo > 0 ? +TR.saldo : 1000; TR.saldo = saldo; if (TR.saldoIni == null) TR.saldoIni = saldo;
    // SL/TP iniciales con la MISMA regla de la herramienta de niveles (objetivo ~1 %, stop ~0.5 %, relativo a lo visible). Se arrastran.
    const vr = (NIV._geo && NIV._geo.pMax > NIV._geo.pMin) ? (NIV._geo.pMax - NIV._geo.pMin) : entry * 0.02;
    const off = Math.min(entry * 0.01, vr * 0.12) || entry * 0.01, largo = lado === 'long';
    const pT = largo ? entry + off : entry - off, pS = largo ? entry - off * 0.5 : entry + off * 0.5;
    const t0 = c.time * 1000, W = 18;
    const d = { tipo: largo ? 'poslarga' : 'poscorta', pts: [{ t: t0, p: entry }, { t: t0 + barMs() * W, p: pT }], pTarget: pT, pStop: pS, grosor: 2, intensidad: 1, oculto: true, _auto: true, _replay: true };
    NIV.dibujos = NIV.dibujos || []; NIV.dibujos.push(d);
    TR.pos = { lado, entrada: entry, saldo, dib: d, t: c.time };
    clearInterval(TR.vig); TR.vig = setInterval(() => { if (!TR.pos || !cx.activo()) { clearInterval(TR.vig); TR.vig = null; return; } if (!(NIV.dibujos || []).includes(TR.pos.dib)) renderTrade(); }, 300);
    renderTrade();
  }
  function cerrarDemo(precio, motivo) {
    const p = TR.pos; if (!p) return;
    const salida = precio > 0 ? precio : (precioActual() || p.entrada);
    const pct = p.lado === 'long' ? (salida - p.entrada) / p.entrada : (p.entrada - salida) / p.entrada;
    const pnl = p.saldo * pct;
    TR.saldo = Math.max(0, Math.round((p.saldo + pnl) * 100) / 100);
    TR.hist.push({ lado: p.lado, entrada: p.entrada, salida, pct, pnl, ganada: pnl >= 0, motivo: motivo || 'manual' });
    try { NIV.dibujos = (NIV.dibujos || []).filter((x) => x !== p.dib); NIV.sel = -1; } catch (_) {}
    clearInterval(TR.vig); TR.vig = null; TR.pos = null; renderTrade();
  }
  // En cada paso de precio, con el máximo y mínimo alcanzados: si toca el SL o el TP ACTUALES (arrastrables), cierra ahí.
  function chequearDemo(hi, lo) {
    const p = TR.pos; if (!p || !(hi > 0) || !(lo > 0)) return;
    const pS = p.dib.pStop, pT = p.dib.pTarget;
    if (p.lado === 'long') { if (pS != null && lo <= pS) return cerrarDemo(pS, 'stop'); if (pT != null && hi >= pT) return cerrarDemo(pT, 'target'); }
    else { if (pS != null && hi >= pS) return cerrarDemo(pS, 'stop'); if (pT != null && lo <= pT) return cerrarDemo(pT, 'target'); }
  }
  function renderTrade() {
    const b = cx.host().querySelector('.vr-rep, .ch-rep'); if (!b) return;
    const inp = b.querySelector('.bal input'); if (!inp) return;
    // Cierre EN LA GRÁFICA: si el usuario borró la posición (papelera / tecla Delete), se cierra al precio actual.
    if (TR.pos && !(NIV.dibujos || []).includes(TR.pos.dib)) { cerrarDemo(precioActual(), 'manual'); return; }
    const bl = b.querySelector('[data-a="long"]'), bs = b.querySelector('[data-a="short"]'), pn = b.querySelector('.pnl');
    const abierta = !!TR.pos;
    if (document.activeElement !== inp) { inp.value = fmtSaldo(TR.saldo); ajustarAncho(inp); }
    inp.disabled = abierta; inp.parentNode.classList.toggle('off', abierta); if (bl) bl.disabled = abierta; if (bs) bs.disabled = abierta;
    if (!pn) return;
    if (abierta) { const px = precioActual(); const pct = px ? (TR.pos.lado === 'long' ? (px - TR.pos.entrada) / TR.pos.entrada : (TR.pos.entrada - px) / TR.pos.entrada) : 0; const pnl = TR.pos.saldo * pct; pn.className = 'pnl ' + (pnl >= 0 ? 'up' : 'dn'); pn.textContent = fmtUsd(pnl) + ' (' + (pct >= 0 ? '+' : '') + (pct * 100).toFixed(2) + '%)'; }
    else if (TR.hist.length) { const tot = TR.hist.reduce((s, h) => s + h.pnl, 0); pn.className = 'pnl ' + (tot >= 0 ? 'up' : 'dn'); pn.textContent = fmtUsd(tot) + ' · ' + TR.hist.filter((h) => h.ganada).length + '/' + TR.hist.length + ' W'; }
    else { pn.className = 'pnl'; pn.textContent = ''; }
  }
  function limpiarDemo() { clearInterval(TR.vig); TR.vig = null; try { NIV.dibujos = (NIV.dibujos || []).filter((x) => !(x && x._replay)); NIV.sel = -1; } catch (_) {} TR.pos = null; }
  function resetDemo() { limpiarDemo(); TR.hist = []; TR.visto = false; TR.saldoIni = null; }
  /* Resumen al terminar: imagen descargable con todas las operaciones y el win rate, marcada DEMO (como TradingView). */
  function resumenDemo() {
    if (!TR.hist.length || TR.visto) return; TR.visto = true;
    const H = TR.hist, nW = H.filter((h) => h.ganada).length, nL = H.length - nW, wr = Math.round(nW / H.length * 100);
    const tot = H.reduce((s, h) => s + h.pnl, 0), ini = TR.saldoIni != null ? TR.saldoIni : 1000;
    const mins = Math.round(barMs() / 60000), tfTxt = mins >= 10080 ? Math.round(mins / 10080) + 'W' : mins >= 1440 ? Math.round(mins / 1440) + 'D' : mins >= 60 ? Math.round(mins / 60) + 'H' : mins + 'M';
    let par = ''; try { par = cx.par() || ''; } catch (_) {} const sym = String(par || NIV.par || '').toUpperCase() + '  ·  ' + tfTxt;
    const W = 1000, rowH = 34, head = 150, foot = 160, Hc = head + H.length * rowH + foot;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = Hc; const g = cv.getContext('2d');
    const rr = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };
    g.fillStyle = '#0a0d12'; g.fillRect(0, 0, W, Hc);
    g.fillStyle = '#E8B84B'; g.font = '800 30px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('BAR REPLAY · DEMO RESULTS', 40, 58);
    g.fillStyle = '#9aa7b5'; g.font = '600 15px "IBM Plex Mono",ui-monospace,monospace'; g.fillText((sym ? sym + '   ·   ' : '') + new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), 40, 88);
    const pintarLogo = (img) => { try { const h = 52, w = h * img.naturalWidth / img.naturalHeight; g.drawImage(img, W - 40 - w, 30, w, h); } catch (_) {} };
    let y = 130; const cols = [40, 92, 190, 390, 590, 880];
    g.fillStyle = '#6b7a8d'; g.font = '700 12px "IBM Plex Mono",ui-monospace,monospace'; ['#', 'SIDE', 'ENTRY', 'EXIT', 'P&L', 'RESULT'].forEach((t, i) => g.fillText(t, cols[i], y));
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(40, y + 10); g.lineTo(W - 40, y + 10); g.stroke(); y += rowH;
    H.forEach((h, i) => { g.font = '600 14px "IBM Plex Mono",ui-monospace,monospace'; g.fillStyle = '#d4dae1'; g.fillText(String(i + 1), cols[0], y); g.fillStyle = h.lado === 'long' ? '#2ee86a' : '#ff5b6e'; g.fillText(h.lado.toUpperCase(), cols[1], y); g.fillStyle = '#d4dae1'; g.fillText(fmtP(h.entrada), cols[2], y); g.fillText(fmtP(h.salida), cols[3], y); g.fillStyle = h.ganada ? '#2ee86a' : '#ff5b6e'; g.fillText(fmtUsd(h.pnl) + ' (' + (h.pct >= 0 ? '+' : '') + (h.pct * 100).toFixed(2) + '%)', cols[4], y); g.fillText(h.ganada ? 'WIN' : 'LOSS', cols[5], y); y += rowH; });
    y += 8; g.strokeStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(40, y); g.lineTo(W - 40, y); g.stroke(); y += 40;
    g.fillStyle = '#eef2f7'; g.font = '800 24px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('Win rate  ' + wr + '%', 40, y);
    g.fillStyle = '#9aa7b5'; g.font = '600 14px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(nW + ' wins  ·  ' + nL + ' losses  ·  ' + H.length + ' trades', 40, y + 28);
    g.textAlign = 'right'; g.fillStyle = tot >= 0 ? '#2ee86a' : '#ff5b6e'; g.font = '800 24px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(fmtUsd(tot) + ' USD', W - 40, y);
    g.fillStyle = '#9aa7b5'; g.font = '600 14px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(fmtSaldo(ini) + ' USD  →  ' + fmtSaldo(TR.saldo) + ' USD', W - 40, y + 28); g.textAlign = 'left';
    g.fillStyle = '#4a5561'; g.font = '600 12px "IBM Plex Mono",ui-monospace,monospace'; g.fillText('decfreedom.com  ·  Bar replay simulator. Demo only: no real funds, no contract, no guarantee of results.', 40, Hc - 26);
    try { const img = new Image(); img.onload = () => pintarLogo(img); img.src = new URL('../img/cco-marca.webp', import.meta.url).href; } catch (_) {}
    const m = document.createElement('div'); m.className = 'vr-res'; const t = TD();
    m.innerHTML = `<div class="bx"></div>`; const bx = m.querySelector('.bx'); bx.appendChild(cv);
    const row = document.createElement('div'); row.className = 'row'; row.innerHTML = `<button data-a="cerrar">${t.cerrarRes}</button><button class="go" data-a="dl">${t.descargar}</button>`; bx.appendChild(row);
    document.body.appendChild(m);
    row.querySelector('[data-a="cerrar"]').onclick = () => m.remove();
    row.querySelector('[data-a="dl"]').onclick = () => { try { cv.toBlob((bl) => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'replay-demo-results.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, 'image/png'); } catch (_) {} };
    m.onclick = (e) => { if (e.target === m) m.remove(); };
  }

  const TD = () => cx.es() ? { saldo: 'Saldo demo (USD)', long: 'Abrir LONG demo', short: 'Abrir SHORT demo', cerrarRes: 'Cerrar', descargar: 'Descargar imagen' }
    : { saldo: 'Demo balance (USD)', long: 'Open demo LONG', short: 'Open demo SHORT', cerrarRes: 'Close', descargar: 'Download image' };
  /* HTML de los controles (se inserta en la barra de replay antes de la X) y enganche de eventos. */
  function html() { const t = TD(); return hayNiv() ? `<span class="sep"></span><label class="bal" title="${t.saldo}">$<input type="text" inputmode="decimal" autocomplete="off" spellcheck="false"><span class="st"><b class="up" data-s="1"></b><b class="dn" data-s="-1"></b></span></label><button class="op long" data-a="long" title="${t.long}">LONG</button><button class="op short" data-a="short" title="${t.short}">SHORT</button><span class="pnl"></span>` : ''; }
  function montar(b) {
    const inp = b.querySelector('.bal input'); if (!inp) return;
    inp.value = fmtSaldo(TR.saldo); ajustarAncho(inp);
    inp.oninput = () => ajustarAncho(inp);
    inp.onchange = () => { if (TR.pos) { inp.value = fmtSaldo(TR.saldo); ajustarAncho(inp); return; } const n = parseFloat(String(inp.value).replace(/[^0-9.]/g, '')); TR.saldo = saneaSaldo(n); inp.value = fmtSaldo(TR.saldo); ajustarAncho(inp); };
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); };
    b.querySelectorAll('.bal .st b').forEach((x) => x.onclick = () => { if (TR.pos) return; const paso = TR.saldo >= 10000 ? 1000 : TR.saldo >= 1000 ? 100 : 10; TR.saldo = saneaSaldo(TR.saldo + paso * (+x.dataset.s)); inp.value = fmtSaldo(TR.saldo); ajustarAncho(inp); });
    b.querySelector('[data-a="long"]').onclick = () => abrirDemo('long');
    b.querySelector('[data-a="short"]').onclick = () => abrirDemo('short');
  }
  // Fin del replay (última vela): cierra lo abierto al último precio y muestra el resumen si hubo operaciones.
  function fin() { if (TR.pos) cerrarDemo(precioActual(), 'end'); resumenDemo(); }
  // Salida del replay: cierra lo abierto, muestra el resumen (salvo salida silenciosa) y deja todo a cero.
  function salir(silencio) { if (TR.pos) { try { cerrarDemo(precioActual(), 'exit'); } catch (_) {} } if (!silencio) resumenDemo(); resetDemo(); }
  // Nuevo punto de inicio: sesión nueva arranca de cero; "otro inicio" dentro de la misma solo quita la posición abierta.
  function iniciar(nuevaSesion) { if (nuevaSesion) resetDemo(); else limpiarDemo(); }
  return { TR, hayNiv, html, montar, abrir: abrirDemo, cerrar: cerrarDemo, chequear: chequearDemo, render: renderTrade, fin, salir, iniciar, resumen: resumenDemo };
}

export function crearReplay(o) {
  css();
  const R = { on: null, pick: false, timer: null, clickSub: null, hostClick: null };
  const es = () => { try { return !!(o.es && o.es()); } catch (_) { return false; } };
  const T = () => es() ? { pista: 'Haz clic en la gráfica donde debe empezar la reproducción', otro: 'Elegir otro inicio', sig: 'Siguiente vela', salir: 'Salir de la reproducción', tiempo: 'Tiempo que le queda a esta vela', corre: 'La reproducción está en marcha.', para: 'Para {q} hay que detenerla. ¿Salir y continuar?', seguir: 'Seguir reproduciendo', ok: 'Salir' }
    : { pista: 'Click on the chart where the replay should start', otro: 'Pick another start', sig: 'Next bar', salir: 'Exit replay', tiempo: 'Time left for this candle', corre: 'Bar replay is running.', para: 'To {q} the replay has to stop. Exit replay and continue?', seguir: 'Keep replaying', ok: 'Exit replay' };
  const $h = () => (typeof o.host === 'function' ? o.host() : o.host);
  const ch = () => (o.getChart ? o.getChart() : o.chart);   // el chart puede reconstruirse (VWAP Pro): se pide cada vez
  const pista = (t) => { let h = $h().querySelector('.vr-hint'); if (!t) { if (h) h.remove(); return; } if (!h) { h = document.createElement('div'); h.className = 'vr-hint'; $h().appendChild(h); } h.textContent = t; };
  const leer = o.leer || ((c) => c), escribir = o.escribir || ((std) => std);   // secciones canvas con velas {t,o,h,l,c}: traducen aquí
  const velas = () => { try { return o.getVelas() || []; } catch (_) { return []; } };
  const std = (i) => leer(velas()[i]);
  const visibles = () => R.on ? velas().slice(0, R.on.idx) : velas();
  const aplicar = (viva) => { try { o.aplicar(visibles(), viva || null); } catch (e) { console.warn('[replay] aplicar', e); } };
  const vivo = (c) => { if (o.vivo) { try { o.vivo(c); return; } catch (_) {} } aplicar(c); };
  const msSub = () => Math.max(25, (R.on && R.on.vel ? 4000 / R.on.vel : 4000) / SUBS);
  const programar = () => { clearInterval(R.timer); R.timer = null; if (R.on && R.on.playing) R.timer = setInterval(tick, msSub()); };
  // Solo la FECHA (sin hora ni conteo de velas): deja sitio a los controles de trading demo.
  const texto = () => { const v = velas(); const c = v.length ? leer(v[Math.max(0, R.on.idx - 1)]) : null; const d = c ? new Date(c.time * 1000) : null; return d ? d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : ''; };
  const DEMO = crearDemoReplay({ host: $h, es, activo: () => !!R.on, precio: () => { const c = R.viva || (R.on ? std(R.on.idx - 1) : null); return c ? c.close : 0; }, vela: () => R.on ? std(R.on.idx - 1) : null, barMs: () => { const v = velas(); return ((v.length > 1 ? (leer(v[1]).time - leer(v[0]).time) : 3600) || 3600) * 1000; }, par: () => NIV.par });
  const TR = DEMO.TR;

  function tick() {
    if (!R.on || !R.on.playing) return;
    const v = velas(), S = R.on;
    if (S.idx >= v.length) { S.playing = false; barra(); DEMO.fin(); return; }
    if (!S.sub) { S.idx++; S.path = pathVela(std(S.idx - 1)); S.hi = -Infinity; S.lo = Infinity; }
    const c = std(S.idx - 1); S.sub++;
    const px = S.path[S.sub - 1]; S.hi = Math.max(S.hi, px, c.open); S.lo = Math.min(S.lo, px, c.open);
    const parcial = { time: c.time, open: c.open, high: S.hi, low: S.lo, close: px, volume: (c.volume || 0) * S.sub / SUBS };
    if (S.sub >= SUBS) { S.sub = 0; R.viva = null; aplicar(null); const el = $h().querySelector('.vr-rep .lbl'); if (el) el.textContent = texto(); }
    else { R.viva = escribir(parcial, v[S.idx - 1]); vivo(R.viva); }
    const cd = $h().querySelector('.vr-rep .cd'); if (cd) { const rest = (SUBS - S.sub) * msSub() / 1000; cd.querySelector('b').textContent = rest >= 60 ? Math.floor(rest / 60) + ':' + String(Math.round(rest % 60)).padStart(2, '0') : rest.toFixed(1) + 's'; cd.querySelector('i').style.setProperty('--p', (S.sub / SUBS).toFixed(3)); }
    o.alPaso && o.alPaso(S.sub ? parcial : c, S.sub === 0);
    if (TR.pos) { DEMO.chequear(S.hi, S.lo); DEMO.render(); }
  }
  function paso() {
    if (!R.on) return; const v = velas();
    if (R.on.sub) { R.on.sub = 0; R.viva = null; aplicar(null); barra(); return; }
    if (R.on.idx >= v.length) { R.on.playing = false; barra(); DEMO.fin(); return; }
    R.on.idx++; aplicar(null); barra();
    if (TR.pos) { const c = std(R.on.idx - 1); DEMO.chequear(c.high, c.low); DEMO.render(); }
  }
  function barra() {
    let b = $h().querySelector('.vr-rep'); if (!R.on) { if (b) b.remove(); return; }
    const t = T();
    if (!b) {
      b = document.createElement('div'); b.className = 'vr-rep';
      b.innerHTML = `<button data-a="pick" title="${t.otro}">${IC.pick}</button><button data-a="play"></button><button data-a="step" title="${t.sig}">${IC.step}</button>` +
        [1, 3, 10].map((v) => `<button data-vel="${v}">${v}x</button>`).join('') + `<span class="cd" title="${t.tiempo}"><i></i><b>—</b></span><span class="lbl"></span>` +
        DEMO.html() +
        `<button data-a="x" title="${t.salir}">${IC.x}</button>`;
      $h().appendChild(b);
      DEMO.montar(b);
      b.addEventListener('mousedown', (e) => e.stopPropagation()); b.addEventListener('click', (e) => e.stopPropagation());
      b.querySelector('[data-a="play"]').onclick = () => { R.on.playing = !R.on.playing; programar(); barra(); };
      b.querySelector('[data-a="step"]').onclick = () => { R.on.playing = false; programar(); paso(); };
      b.querySelector('[data-a="pick"]').onclick = () => { R.on.playing = false; programar(); empezarPick(); };
      b.querySelector('[data-a="x"]').onclick = () => salir();
      b.querySelectorAll('[data-vel]').forEach((x) => x.onclick = () => { R.on.vel = +x.dataset.vel; programar(); barra(); });
    }
    b.querySelector('[data-a="play"]').innerHTML = R.on.playing ? IC.pause : IC.play;
    b.querySelectorAll('[data-vel]').forEach((x) => x.classList.toggle('on', +x.dataset.vel === R.on.vel));
    b.querySelector('.lbl').textContent = texto();
    DEMO.render();
  }
  function indicePorTiempo(time) { const v = velas(); let i = v.findIndex((c) => leer(c).time >= time); if (i < 0) i = v.length - 1; return Math.max(1, i); }
  function empezarPick() {
    R.pick = true; pista(T().pista); if (o.boton) o.boton.classList.add('on'); $h().style.cursor = 'crosshair';
    if (!R.pickLine) R.pickLine = crearLineaPick($h());
    if (ch() && !R.clickSub) {
      R.clickSub = (p) => { if (!R.pick) return; let i = null; if (p && p.time != null) i = indicePorTiempo(p.time); else if (p && p.logical != null) i = Math.max(1, Math.min(velas().length - 1, Math.round(p.logical))); if (i != null) iniciar(i); };
      R.clickChart = ch(); try { R.clickChart.subscribeClick(R.clickSub); } catch (_) { R.clickSub = null; }
    }
    if (!ch() && !R.hostClick) {
      R.hostClick = (e) => { if (!R.pick) return; const r = $h().getBoundingClientRect(); let i = null; try { i = o.indiceEn ? o.indiceEn(e.clientX - r.left, e.clientY - r.top) : null; } catch (_) {} if (i != null) { e.stopPropagation(); e.preventDefault(); iniciar(Math.max(1, i)); } };
      $h().addEventListener('click', R.hostClick, true);
    }
  }
  function finPick() { R.pick = false; pista(''); $h().style.cursor = ''; if (R.pickLine) { R.pickLine.quitar(); R.pickLine = null; } if (R.hostClick) { $h().removeEventListener('click', R.hostClick, true); R.hostClick = null; } if (R.clickSub) { try { (R.clickChart || ch()).unsubscribeClick(R.clickSub); } catch (_) {} R.clickSub = null; R.clickChart = null; } }
  function iniciar(i) {
    finPick(); const v = velas(); if (!v.length) return;
    DEMO.iniciar(!R.on);
    R.on = { idx: Math.max(1, Math.min(v.length - 1, i)), playing: false, vel: 1, sub: 0 }; R.viva = null;
    if (o.boton) o.boton.classList.add('on');
    aplicar(null); barra();
    try { ch() && ch().timeScale().scrollToPosition(4, false); } catch (_) {}
  }
  function salir(silencio) {
    clearInterval(R.timer); R.timer = null; finPick();
    const b = $h().querySelector('.vr-rep'); if (b) b.remove();
    if (o.boton) o.boton.classList.remove('on');
    if (!R.on) return;
    DEMO.salir(silencio);   // antes de anular R.on: el precio de cierre sale de la vela actual
    R.on = null; R.viva = null;
    if (!silencio) { try { o.alSalir ? o.alSalir() : o.aplicar(velas(), null); } catch (_) {} }
  }
  function confirmar(que, cb) {
    if (!R.on && !R.pick) { cb(); return; }
    const t = T(); const m = document.createElement('div'); m.className = 'vr-conf';
    m.innerHTML = `<div class="bx"><b>${t.corre}</b><br>${t.para.replace('{q}', que)}<div class="row"><button data-a="no">${t.seguir}</button><button class="go" data-a="ok">${t.ok}</button></div></div>`;
    document.body.appendChild(m);
    m.querySelector('[data-a="no"]').onclick = () => m.remove();
    m.querySelector('[data-a="ok"]').onclick = () => { m.remove(); salir(true); cb(); };
    m.onclick = (e) => { if (e.target === m) m.remove(); };
  }
  if (o.boton) { if (!o.boton.innerHTML.trim()) o.boton.innerHTML = IC.replay; if (!o.boton.title) o.boton.title = es() ? 'Reproducción de velas' : 'Bar replay'; o.boton.onclick = (e) => { e.stopPropagation(); api.toggle(); }; }
  const api = {
    activo: () => !!R.on, eligiendo: () => R.pick, estado: () => R.on, viva: () => R.viva,
    toggle() { if (R.on || R.pick) salir(); else empezarPick(); },
    salir, confirmar, velasVisibles: visibles,
    tick(c) { return !!(R.on || R.pick); },   // la sección pregunta antes de pintar un tick del stream
    destruir() { salir(true); }
  };
  return api;
}

/* ───────── S.velas "con replay" ─────────
   Convierte S[campo] en una propiedad: mientras el replay está activo devuelve SOLO las velas visibles (así TODO lo que
   lea S.velas (indicadores base, capa de indicadores, estrategias, etiquetas) reacciona solo, sin tocar cada función);
   fuera del replay devuelve el array completo. Asignar S.velas = … sigue guardando el array completo.
   Devuelve una función que da siempre el array completo (para getVelas del replay). */
export function velasConReplay(S, getRep, campo = 'velas') {
  let full = S[campo] || []; let cache = null;
  Object.defineProperty(S, campo, {
    configurable: true, enumerable: true,
    get() { const r = getRep && getRep(); if (!r || !r.activo()) return full; const st = r.estado(), vv = r.viva ? r.viva() : null; if (cache && cache.f === full && cache.n === full.length && cache.i === st.idx && cache.vv === vv) return cache.v; const v = vv ? full.slice(0, st.idx - 1).concat([vv]) : full.slice(0, st.idx); cache = { f: full, n: full.length, i: st.idx, vv, v }; return cache.v; },
    set(v) { full = v || []; cache = null; }
  });
  return () => full;
}

/* ───────── PINTOR DE VELAS PARA CANVAS ─────────
   Para las secciones que dibujan con canvas 2D. X(i) da el centro de la vela i, Y(p) la coordenada del precio,
   w el ancho útil del cuerpo. Admite los mismos tipos (renko se pinta como velas: en canvas el eje es de tiempo). */
export function pintarVelasCanvas(g, velas, { X, Y, w, tipo = 'velas', up = UP, dn = DN, i0 = 0, i1, base, fondo = '#05070a', colorDe } = {}) {
  const n = velas.length; if (!n) return; const fin = i1 == null ? n : Math.min(n, i1);
  const t = tipo === 'renko' ? 'velas' : tipo;
  const src = t === 'ha' ? heikin(velas) : velas;
  const bw = Math.max(1, Math.min(w, 24));
  const col = (c, i) => (colorDe && colorDe(velas[i], i)) || (c.close >= c.open ? up : dn);
  if (t === 'velas' || t === 'ha' || t === 'huecas') {
    for (let i = i0; i < fin; i++) { const c = src[i]; if (!c) continue; const x = X(i), cl = col(c, i); const yo = Y(c.open), yc = Y(c.close), top = Math.min(yo, yc), h = Math.max(1, Math.abs(yc - yo));
      g.strokeStyle = cl; g.lineWidth = 1; g.beginPath(); g.moveTo(x + .5, Y(c.high)); g.lineTo(x + .5, Y(c.low)); g.stroke();
      if (t === 'huecas') { g.fillStyle = fondo; g.fillRect(x - bw / 2, top, bw, h); g.strokeRect(x - bw / 2 + .5, top + .5, bw - 1, Math.max(0, h - 1)); }
      else { g.fillStyle = cl; g.fillRect(x - bw / 2, top, bw, h); } }
    return;
  }
  if (t === 'barras') {
    for (let i = i0; i < fin; i++) { const c = src[i]; if (!c) continue; const x = X(i) + .5, cl = col(c, i); g.strokeStyle = cl; g.lineWidth = Math.max(1, Math.min(2, bw / 4)); g.beginPath(); g.moveTo(x, Y(c.high)); g.lineTo(x, Y(c.low)); g.moveTo(x - bw / 2, Y(c.open)); g.lineTo(x, Y(c.open)); g.moveTo(x, Y(c.close)); g.lineTo(x + bw / 2, Y(c.close)); g.stroke(); }
    return;
  }
  if (t === 'columnas') {
    const y0 = Y(base != null ? base : Math.min(...src.slice(i0, fin).map((c) => c.low)));
    for (let i = i0; i < fin; i++) { const c = src[i]; if (!c) continue; const x = X(i); g.fillStyle = col(c, i); g.globalAlpha = .85; const yc = Y(c.close); g.fillRect(x - bw / 2, Math.min(yc, y0), bw, Math.abs(y0 - yc)); g.globalAlpha = 1; }
    return;
  }
  // líneas / áreas
  const pts = []; for (let i = i0; i < fin; i++) { const c = src[i]; if (c) pts.push([X(i), Y(c.close), c]); }
  if (!pts.length) return;
  const trazo = (puntos, escalon) => { g.beginPath(); puntos.forEach(([x, y], k) => { if (!k) g.moveTo(x, y); else if (escalon) { g.lineTo(x, puntos[k - 1][1]); g.lineTo(x, y); } else g.lineTo(x, y); }); };
  if (t === 'hlc') {
    const hi = [], lo = []; for (let i = i0; i < fin; i++) { const c = src[i]; if (c) { hi.push([X(i), Y(c.high)]); lo.push([X(i), Y(c.low)]); } }
    g.fillStyle = 'rgba(232,184,75,.22)'; g.beginPath(); hi.forEach(([x, y], k) => k ? g.lineTo(x, y) : g.moveTo(x, y)); for (let k = lo.length - 1; k >= 0; k--) g.lineTo(lo[k][0], lo[k][1]); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(232,184,75,.55)'; g.lineWidth = 1; trazo(hi); g.stroke(); trazo(lo); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 1.5; trazo(pts); g.stroke(); return;
  }
  if (t === 'area') { const yb = Y(Math.min(...pts.map((p) => p[2].low))) + 40; const gr = g.createLinearGradient(0, Math.min(...pts.map((p) => p[1])), 0, yb); gr.addColorStop(0, 'rgba(232,184,75,.35)'); gr.addColorStop(1, 'rgba(232,184,75,.02)'); trazo(pts); g.lineTo(pts[pts.length - 1][0], yb); g.lineTo(pts[0][0], yb); g.closePath(); g.fillStyle = gr; g.fill(); }
  if (t === 'base') {
    const pb = base != null ? base : (src[Math.max(0, fin - 160)] || src[0]).close, yb = Y(pb);
    g.save(); g.beginPath(); g.rect(0, -1e5, 1e6, yb + 1e5); g.clip(); trazo(pts); g.lineTo(pts[pts.length - 1][0], yb); g.lineTo(pts[0][0], yb); g.closePath(); g.fillStyle = 'rgba(46,232,106,.25)'; g.fill(); g.strokeStyle = up; g.lineWidth = 2; trazo(pts); g.stroke(); g.restore();
    g.save(); g.beginPath(); g.rect(0, yb, 1e6, 1e5); g.clip(); trazo(pts); g.lineTo(pts[pts.length - 1][0], yb); g.lineTo(pts[0][0], yb); g.closePath(); g.fillStyle = 'rgba(255,91,110,.25)'; g.fill(); g.strokeStyle = dn; g.lineWidth = 2; trazo(pts); g.stroke(); g.restore();
    g.strokeStyle = '#5c6672'; g.setLineDash([3, 3]); g.beginPath(); g.moveTo(pts[0][0], yb); g.lineTo(pts[pts.length - 1][0], yb); g.stroke(); g.setLineDash([]); return;
  }
  g.strokeStyle = ORO; g.lineWidth = 2; g.lineJoin = 'round'; trazo(pts, t === 'escalon'); g.stroke();
  if (t === 'marcadores') { g.fillStyle = ORO; pts.forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 2.5, 0, Math.PI * 2); g.fill(); }); }
}
