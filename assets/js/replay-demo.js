/* assets/js/replay-demo.js — Trading DEMO dentro del bar replay (compartido por todas las secciones con replay).

   Misma experiencia que Trading Demo, en pequeño: capital por operación + apalancamiento, botones LONG/SHORT
   (varias posiciones a la vez, sin bloqueos), y las posiciones se ven EN LA GRÁFICA como en Trading Demo:
   línea de entrada con P&L en vivo, X para cerrar, botones TP/SL que se crean y se ARRASTRAN, liquidación.
   Motor en memoria con las mismas reglas que modules/trading-demo/motor.js (margen aislado, liq por umbral de ROE,
   comisión taker 0,04 % por lado al cerrar, la pérdida nunca supera el margen). Nada se persiste.

   Es un simulador VISUAL: nunca toca el contrato ni el clic derecho de "set position" (las posiciones REALES las
   pinta orden.js por su cuenta). La geometría de precio sale de NIV._geo (la misma que usa la capa de dibujos de
   niveles), así que el overlay funciona igual en secciones Lightweight Charts y en secciones canvas.

   cx = { host(), es(), activo(), precio(), barMs(), par() } */

import { N as NIV } from './niveles/estado.js?v=1';

const FEE = 0;   // el replay es para PROBAR estrategias: sin comision. Antes cobraba 0,04%x2 y abrir+cerrar sin moverse el precio restaba ~8 USD (10x sobre 1000) sin que el usuario hubiera "operado".
const r2 = (x) => Math.round((x + Number.EPSILON) * 100) / 100;
let _id = 1; const nid = () => 'r' + Date.now().toString(36) + (_id++);
const dec = (x) => { const a = Math.abs(+x || 0); return a >= 1000 ? 2 : a >= 1 ? 4 : a >= 0.01 ? 6 : 8; };
const fmtP = (x) => (isFinite(x) && x > 0) ? x.toLocaleString('en-US', { minimumFractionDigits: dec(x), maximumFractionDigits: dec(x) }) : '—';
const fmtMoney = (n) => (n >= 0 ? '+' : '-') + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtPct = (x) => (x >= 0 ? '+' : '') + (isFinite(x) ? x : 0).toFixed(2) + '%';
const fmtN = (n) => (+n).toLocaleString('en-US', { maximumFractionDigits: 2 });
const CAP_MAX = 1e9, LEV_MAX = 200;

let _css = false;
function css() {
  if (_css) return; _css = true;
  const st = document.createElement('style'); st.id = 'rd-css';
  st.textContent = `
  .rd-fx{position:absolute;inset:0;z-index:5;pointer-events:none}
  .vr-rep .sep,.ch-rep .sep{width:1px;height:20px;background:rgba(255,255,255,.12);margin:0 3px;flex:0 0 auto}
  .vr-rep .fld,.ch-rep .fld{display:inline-flex;align-items:center;gap:4px;font:700 11px 'IBM Plex Mono',monospace;color:#8b95a1;white-space:nowrap}
  .vr-rep .fld input,.ch-rep .fld input{height:26px;border-radius:7px;border:1px solid #2b3139;background:#0d1117;color:#eef2f7;font:700 11.5px 'IBM Plex Mono',monospace;text-align:right;padding:0 7px;color-scheme:dark;transition:width .12s;-moz-appearance:textfield;appearance:textfield}
  .vr-rep .fld input::-webkit-inner-spin-button,.vr-rep .fld input::-webkit-outer-spin-button,.ch-rep .fld input::-webkit-inner-spin-button,.ch-rep .fld input::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
  .vr-rep .fld input:focus,.ch-rep .fld input:focus{outline:none;border-color:#C9A84B}
  .vr-rep .fld.lev input,.ch-rep .fld.lev input{width:6ch;min-width:6ch;text-align:center;padding:0 4px;color:#E8B84B}
  .vr-rep .op,.ch-rep .op{height:28px;min-width:60px;padding:0 10px;border-radius:8px;border:none;font:800 11.5px 'Plus Jakarta Sans',system-ui,sans-serif;letter-spacing:.05em;cursor:pointer;transition:transform .06s,filter .12s,box-shadow .06s}
  .vr-rep .op.long,.ch-rep .op.long,.vr-rep .op.long:hover,.ch-rep .op.long:hover,.vr-rep .op.long:active,.ch-rep .op.long:active{background:linear-gradient(180deg,#4dffa0,#1fc96e);color:#04210f;border:none}
  .vr-rep .op.short,.ch-rep .op.short,.vr-rep .op.short:hover,.ch-rep .op.short:hover,.vr-rep .op.short:active,.ch-rep .op.short:active{background:linear-gradient(180deg,#ff8a95,#e03546);color:#2a0509;border:none}
  .vr-rep .op.long,.ch-rep .op.long{box-shadow:0 3px 0 #11813f}.vr-rep .op.short,.ch-rep .op.short{box-shadow:0 3px 0 #8f1f2a}
  .vr-rep .op:hover,.ch-rep .op:hover{filter:brightness(1.06)}
  .vr-rep .op:active,.ch-rep .op:active{transform:translateY(2px);box-shadow:none!important}
  .vr-rep .pnl,.ch-rep .pnl{font:800 12px 'IBM Plex Mono',monospace;padding:0 6px;text-align:right;white-space:nowrap;color:#8b95a1}
  .vr-rep .pnl:empty,.ch-rep .pnl:empty{display:none}
  .vr-rep .pnl b,.ch-rep .pnl b{font-weight:800}.vr-rep .pnl .up,.ch-rep .pnl .up{color:#2ee86a}.vr-rep .pnl .dn,.ch-rep .pnl .dn{color:#ff5b6e}.vr-rep .pnl .mu,.ch-rep .pnl .mu{color:#6b7684;font-weight:600;padding:0 4px}
  .rd-res{position:fixed;inset:0;z-index:2147483001;background:rgba(3,5,8,.74);display:grid;place-items:center;padding:16px}
  .rd-res .bx{width:min(640px,100%);max-height:92vh;overflow:auto;padding:14px;border-radius:16px;background:#0d1117;border:1px solid #2b3139;box-shadow:0 20px 50px rgba(0,0,0,.6);color:#d7dde6;font:500 13px 'Plus Jakarta Sans',system-ui,sans-serif}
  .rd-res canvas{width:100%;height:auto;border-radius:10px;display:block}
  .rd-res .row{display:flex;gap:8px;margin-top:12px;justify-content:flex-end}
  .rd-res .row button{height:34px;padding:0 14px;border-radius:9px;border:1px solid #2b3139;background:#12161c;color:#d7dde6;font:700 12px 'Plus Jakarta Sans',system-ui,sans-serif;cursor:pointer}
  .rd-res .row button.go{background:linear-gradient(180deg,#E8B84B,#C9A84B);color:#1a1405;border-color:transparent}`;
  document.head.appendChild(st);
}

/* ═══════════ Motor en memoria (mismas reglas que Trading Demo) ═══════════ */
function umbralLiq(lev) { return lev <= 10 ? 0.80 : lev >= 25 ? 0.75 : 0.80 - (lev - 10) * (0.05 / 15); }
function liqDe(lado, entrada, lev) { const u = umbralLiq(lev); return lado === 'long' ? entrada * (1 - u / lev) : entrada * (1 + u / lev); }
function pnlDe(p, mark) { const qty = p.tam / p.entrada; const pnl = p.lado === 'long' ? (mark - p.entrada) * qty : (p.entrada - mark) * qty; return { pnl, roe: p.margen > 0 ? (pnl / p.margen) * 100 : 0 }; }
function crearMotor() {
  const ST = { pos: [], hist: [], realizado: 0 };
  function registrar(p, salida, neto, fee, motivo) { neto = r2(neto); ST.hist.push({ id: p.id, lado: p.lado, lev: p.lev, tam: p.tam, margen: p.margen, entrada: p.entrada, salida, pnl: neto, fee: r2(fee), roe: p.margen > 0 ? (neto / p.margen) * 100 : 0, motivo, t: p.t }); ST.realizado = r2(ST.realizado + neto); }
  function cerrar(id, mark, motivo) {
    const i = ST.pos.findIndex((p) => p.id === id); if (i < 0) return null; const p = ST.pos[i]; if (!(mark > 0)) mark = p.entrada;
    const gross = pnlDe(p, mark).pnl, fee = p.tam * FEE * 2; let neto = gross - fee; if (neto < -p.margen) neto = -p.margen;
    registrar(p, mark, neto, fee, motivo || 'manual'); ST.pos.splice(i, 1);
    return { pos: p, pnl: neto, salida: mark };
  }
  return {
    ST, pnlDe,
    abrir(lado, margen, lev, mark, t) { if (!(mark > 0) || !(margen > 0)) return null; const tam = margen * lev; const p = { id: nid(), lado, entrada: mark, tam, lev, margen, liq: liqDe(lado, mark, lev), tp: null, sl: null, t }; ST.pos.push(p); return p; },
    cerrar,
    setTPSL(id, tp, sl) { const p = ST.pos.find((x) => x.id === id); if (!p) return; p.tp = tp > 0 ? tp : null; p.sl = sl > 0 ? sl : null; },
    /* Rango de la vela en curso: liquidación › SL › TP (anti gap, como Trading Demo). Devuelve los cierres. */
    onPrecio(mark, hi, lo) {
      const out = []; if (!(mark > 0)) return out; hi = hi > 0 ? Math.max(hi, mark) : mark; lo = lo > 0 ? Math.min(lo, mark) : mark;
      for (let i = ST.pos.length - 1; i >= 0; i--) {
        const p = ST.pos[i], esL = p.lado === 'long';
        if (esL ? lo <= p.liq : hi >= p.liq) { registrar(p, p.liq, -p.margen, 0, 'liq'); ST.pos.splice(i, 1); out.push({ pos: p, pnl: -p.margen, motivo: 'liq' }); }
        else if (p.sl && (esL ? lo <= p.sl : hi >= p.sl)) { const r = cerrar(p.id, p.sl, 'sl'); if (r) out.push(r); }
        else if (p.tp && (esL ? hi >= p.tp : lo <= p.tp)) { const r = cerrar(p.id, p.tp, 'tp'); if (r) out.push(r); }
      }
      return out;
    },
    cerrarTodo(mark, motivo) { const ids = ST.pos.map((p) => p.id); ids.forEach((id) => cerrar(id, mark, motivo)); },
    abiertoPnl(mark) { return ST.pos.reduce((s, p) => s + pnlDe(p, mark).pnl, 0); }
  };
}

/* ═══════════ Overlay de posiciones (portado de Trading Demo: pintarFx + wireDrag) ═══════════ */
function redondea(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function etiqueta(g, xRight, y, txt, bg, fg) { g.save(); g.font = '700 10.5px "IBM Plex Mono", monospace'; const w = g.measureText(txt).width + 14; const x = xRight - w - 8; g.fillStyle = bg; redondea(g, x, y - 9, w, 18, 4); g.fill(); g.fillStyle = fg; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, x + 7, y + 0.5); g.restore(); return x; }
function botonAspa(g, x, y, w, h, colBorde, colAspa) { g.save(); g.fillStyle = 'rgba(10,14,20,.92)'; redondea(g, x, y, w, h, 4); g.fill(); g.strokeStyle = colBorde; g.lineWidth = 1.2; redondea(g, x + .7, y + .7, w - 1.4, h - 1.4, 4); g.stroke(); g.strokeStyle = colAspa; g.lineWidth = 1.7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x + 6, y + 5); g.lineTo(x + w - 6, y + h - 5); g.moveTo(x + w - 6, y + 5); g.lineTo(x + 6, y + h - 5); g.stroke(); g.restore(); }
function botonCuadro(g, x, y, w, h, col, txt, hueco) { g.save(); if (hueco) { g.fillStyle = 'rgba(10,14,20,.92)'; redondea(g, x, y, w, h, 4); g.fill(); g.strokeStyle = col; g.lineWidth = 1.3; redondea(g, x + .7, y + .7, w - 1.4, h - 1.4, 4); g.stroke(); g.fillStyle = col; } else { g.fillStyle = col; redondea(g, x, y, w, h, 4); g.fill(); g.fillStyle = '#04210f'; } g.font = '800 10px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, x + w / 2, y + h / 2 + .5); g.restore(); }

function crearCapa(host, M, mark, alCambiar) {
  const fx = document.createElement('canvas'); fx.className = 'rd-fx'; host.appendChild(fx);
  let handles = [], drag = null, raf = 0, vivo = true;
  const geo = () => NIV._geo;
  const Y = (p) => { const G = geo(); if (!G || typeof G.Y !== 'function') return null; try { const y = G.Y(p); return isFinite(y) ? y : null; } catch (_) { return null; } };
  const P = (y) => { const G = geo(); if (!G || !(G.pMax > G.pMin) || !(G.y1 > 0)) return null; return G.pMin + (G.pMax - G.pMin) * ((G.y1 - y) / G.y1); };
  const plotR = () => { const G = geo(); return (G && G.x1 > 0) ? G.x1 : fx.clientWidth; };
  function pintar() {
    if (!vivo) return; raf = requestAnimationFrame(pintar);
    const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (fx.width !== Math.round(W * dpr) || fx.height !== Math.round(H * dpr)) { fx.width = Math.round(W * dpr); fx.height = Math.round(H * dpr); fx.style.width = W + 'px'; fx.style.height = H + 'px'; }
    const g = fx.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    handles = []; const pos = M.ST.pos; if (!pos.length) return;
    const pr = plotR(), mk = mark(), markY = mk > 0 ? Y(mk) : null, gp = 0.5 + 0.5 * Math.sin(performance.now() / 600);
    // Franja entrada → precio actual: UNA por lado (la posición abierta más antigua de ese lado), verde si esa
    // posición va a favor y roja si va en contra. No se acumula aunque haya muchas posiciones.
    if (markY != null) ['long', 'short'].forEach((lado) => {
      const p = pos.find((x) => x.lado === lado); if (!p) return; const ey = Y(p.entrada); if (ey == null) return;
      const verde = pnlDe(p, mk > 0 ? mk : p.entrada).pnl >= 0;
      g.fillStyle = verde ? 'rgba(46,232,106,.055)' : 'rgba(255,91,110,.055)'; const a = Math.min(ey, markY), b = Math.max(ey, markY); g.fillRect(0, a, pr, b - a);
    });
    pos.forEach((p) => {
      const ey = Y(p.entrada), ly = Y(p.liq); if (ey == null) return;
      const { pnl, roe } = pnlDe(p, mk > 0 ? mk : p.entrada); const verde = pnl >= 0, colPos = verde ? '#2ee86a' : '#ff5b6e';
      g.save(); g.strokeStyle = colPos; g.lineWidth = 1.8; g.shadowColor = verde ? 'rgba(46,232,106,.95)' : 'rgba(255,91,110,.95)'; g.shadowBlur = 5 + 9 * gp; g.beginPath(); g.moveTo(0, ey); g.lineTo(pr, ey); g.stroke(); g.restore();
      if (ly != null) { g.save(); g.setLineDash([2, 4]); g.strokeStyle = 'rgba(255,91,110,.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, ly); g.lineTo(pr, ly); g.stroke(); etiqueta(g, pr, ly, 'LIQ ' + fmtP(p.liq), 'rgba(255,91,110,.85)', '#2a0509'); g.restore(); }
      const xbw = 18, xbx = pr - xbw - 2;
      botonAspa(g, xbx, ey - 9, xbw, 18, 'rgba(255,107,122,.75)', '#ff6b7a');
      handles.push({ cerrarPos: p.id, x0: xbx - 5, x1: pr, y0: ey - 11, y1: ey + 11 });
      const etqLeft = etiqueta(g, xbx - 5, ey, `${p.lado === 'long' ? 'LONG' : 'SHORT'} ${p.lev}x  ${fmtMoney(pnl)} (${fmtPct(roe)})`, colPos, '#04210f');
      let rx = etqLeft - 6;
      if (!p.sl) { const bw = 30, bx = rx - bw; botonCuadro(g, bx, ey - 9, bw, 18, '#ff5b6e', 'SL', true); handles.push({ id: p.id, cual: 'sl', creating: true, x0: bx - 4, x1: bx + bw + 4, y0: ey - 11, y1: ey + 11 }); rx = bx - 6; }
      if (!p.tp) { const bw = 30, bx = rx - bw; botonCuadro(g, bx, ey - 9, bw, 18, '#2ee86a', 'TP', true); handles.push({ id: p.id, cual: 'tp', creating: true, x0: bx - 4, x1: bx + bw + 4, y0: ey - 11, y1: ey + 11 }); rx = bx - 6; }
      ['tp', 'sl'].forEach((cual) => {
        const set = p[cual]; if (!set) return; const y = Y(set); if (y == null) return; const col = cual === 'tp' ? '#2ee86a' : '#ff5b6e';
        // Layout (como set position): tirador [TP] a la IZQUIERDA (arrastrable, cursor manita) · etiqueta TP precio · X a la DERECHA para quitar SOLO ese nivel.
        const xw = 18, xx = pr - xw - 2;
        botonAspa(g, xx, y - 9, xw, 18, col + 'aa', col);
        handles.push({ id: p.id, quitarTPSL: cual, x0: xx - 4, x1: pr, y0: y - 10, y1: y + 10 });
        const labLeft = etiqueta(g, xx - 6, y, (cual === 'tp' ? 'TP ' : 'SL ') + fmtP(set), col, '#04210f');
        const bw = 30, bh = 18, bx = labLeft - 6 - bw;
        g.save(); g.setLineDash([7, 4]); g.strokeStyle = col; g.lineWidth = 1.5; g.shadowColor = col; g.shadowBlur = 3 + 7 * gp; g.beginPath(); g.moveTo(0, y); g.lineTo(bx - 4, y); g.stroke(); g.setLineDash([]); g.restore();
        botonCuadro(g, bx, y - bh / 2, bw, bh, col, cual.toUpperCase(), false);
        handles.push({ id: p.id, cual, drag: true, x0: bx - 6, x1: labLeft, y0: y - 10, y1: y + 10 });   // tirador + etiqueta: arrastrable (se puede re-agarrar siempre)
      });
    });
  }
  const herrLibre = () => (NIV.herr === 'cursor' || NIV.herr == null);
  const handleEn = (cx, cy) => { if (!herrLibre()) return null; const r = host.getBoundingClientRect(); const x = cx - r.left, y = cy - r.top; for (const h of handles) if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) return h; return null; };
  const fijar = (p, cual, px) => { if (!(px > 0)) return; px = +(+px).toFixed(dec(px)); if (cual === 'sl') { const malo = p.lado === 'long' ? (px <= p.liq) : (px >= p.liq); if (malo) px = +(p.lado === 'long' ? p.liq * 1.0008 : p.liq * 0.9992).toFixed(dec(p.liq)); } M.setTPSL(p.id, cual === 'tp' ? px : (p.tp || 0), cual === 'sl' ? px : (p.sl || 0)); };
  function empezar(h, clientY) {
    if (h.cerrarPos) { const mk = mark(); const r = M.cerrar(h.cerrarPos, mk, 'manual'); if (r) alCambiar(r); return; }
    const p = M.ST.pos.find((x) => x.id === h.id); if (!p) return;
    if (h.quitarTPSL) { M.setTPSL(p.id, h.quitarTPSL === 'tp' ? 0 : (p.tp || 0), h.quitarTPSL === 'sl' ? 0 : (p.sl || 0)); alCambiar(null); return; }   // X: quita SOLO ese TP o SL, la posicion sigue abierta
    if (h.creating) { const r = host.getBoundingClientRect(); let px = P(clientY - r.top); if (!(px > 0)) px = p.entrada * (h.cual === 'tp' ? (p.lado === 'long' ? 1.01 : 0.99) : (p.lado === 'long' ? 0.99 : 1.01)); fijar(p, h.cual, px); }
    drag = { id: h.id, cual: h.cual };
  }
  function mover(clientY) { if (!drag) return; const r = host.getBoundingClientRect(); const px = P(clientY - r.top); const p = M.ST.pos.find((x) => x.id === drag.id); if (p && px > 0) fijar(p, drag.cual, px); }
  function soltar() { if (drag) { drag = null; fx.style.pointerEvents = 'none'; alCambiar(null); } }
  // Ratón: la capa deja pasar todo a la gráfica y solo "despierta" sobre un tirador (como Trading Demo).
  const onMove = (e) => { if (drag) return; const h = handleEn(e.clientX, e.clientY); fx.style.pointerEvents = h ? 'auto' : 'none'; fx.style.cursor = h ? ((h.cerrarPos || h.quitarTPSL) ? 'pointer' : (h.creating ? 'pointer' : 'grab')) : ''; };
  const onDown = (e) => { const h = handleEn(e.clientX, e.clientY); if (!h) return; e.stopPropagation(); e.preventDefault(); empezar(h, e.clientY); };
  const onWinMove = (e) => mover(e.clientY);
  // Táctil: no hay hover, así que se escucha touchstart en el host en fase de captura y se detiene si toca un tirador.
  const onTouch = (e) => { const t = e.touches && e.touches[0]; if (!t) return; const h = handleEn(t.clientX, t.clientY); if (!h) return; e.stopPropagation(); e.preventDefault(); empezar(h, t.clientY); };
  const onTouchMove = (e) => { if (!drag) return; const t = e.touches && e.touches[0]; if (t) { e.preventDefault(); mover(t.clientY); } };
  host.addEventListener('mousemove', onMove); fx.addEventListener('mousedown', onDown);
  window.addEventListener('mousemove', onWinMove); window.addEventListener('mouseup', soltar);
  host.addEventListener('touchstart', onTouch, { capture: true, passive: false }); window.addEventListener('touchmove', onTouchMove, { passive: false }); window.addEventListener('touchend', soltar);
  raf = requestAnimationFrame(pintar);
  return { destruir() { vivo = false; cancelAnimationFrame(raf); host.removeEventListener('mousemove', onMove); window.removeEventListener('mousemove', onWinMove); window.removeEventListener('mouseup', soltar); host.removeEventListener('touchstart', onTouch, { capture: true }); window.removeEventListener('touchmove', onTouchMove); window.removeEventListener('touchend', soltar); try { fx.remove(); } catch (_) {} } };
}

/* ═══════════ Fábrica: controles de la barra + motor + capa + resumen ═══════════ */
export function crearDemoReplay(cx) {
  css();
  const TR = { cap: 1000, lev: 10, M: crearMotor(), capa: null, visto: false };
  const TD = () => cx.es() ? { cap: 'Capital por operación (USD)', lev: 'Apalancamiento (1 a 200x)', long: 'Abrir LONG demo', short: 'Abrir SHORT demo', cerrarRes: 'Cerrar', descargar: 'Descargar imagen' }
    : { cap: 'Capital per trade (USD)', lev: 'Leverage (1 to 200x)', long: 'Open demo LONG', short: 'Open demo SHORT', cerrarRes: 'Close', descargar: 'Download image' };
  const hayNiv = () => { try { const h = cx.host(); return !!(h.querySelector('.nv-cvh') || h.querySelector('#nv-cv')); } catch (_) { return false; } };
  const precio = () => { try { const p = cx.precio(); return p > 0 ? p : 0; } catch (_) { return 0; } };
  const saneaCap = (n) => (isFinite(n) && n > 0) ? Math.min(CAP_MAX, Math.round(n * 100) / 100) : 1000;
  const saneaLev = (n) => (isFinite(n) && n >= 1) ? Math.min(LEV_MAX, Math.round(n)) : 10;
  const anchoCap = (inp) => { inp.style.width = Math.max(7, Math.min(18, String(inp.value).length + 3.5)) + 'ch'; };
  const capaOn = () => { if (!TR.capa && hayNiv()) TR.capa = crearCapa(cx.host(), TR.M, precio, () => render()); };
  const capaOff = () => { if (TR.capa) { TR.capa.destruir(); TR.capa = null; } };
  function html() { const t = TD(); return hayNiv() ? `<span class="sep"></span><label class="fld cap" title="${t.cap}"><input type="text" inputmode="decimal" autocomplete="off" spellcheck="false"></label><label class="fld lev" title="${t.lev}"><input type="text" inputmode="numeric" autocomplete="off" spellcheck="false"></label><button class="op long" data-a="long" title="${t.long}">LONG</button><button class="op short" data-a="short" title="${t.short}">SHORT</button><span class="pnl"></span>` : ''; }
  function montar(b) {
    const ic = b.querySelector('.fld.cap input'), il = b.querySelector('.fld.lev input'); if (!ic || !il) return;
    ic.value = fmtN(TR.cap); anchoCap(ic); il.value = TR.lev + 'x';
    ic.oninput = () => anchoCap(ic);
    ic.onchange = () => { TR.cap = saneaCap(parseFloat(String(ic.value).replace(/[^0-9.]/g, ''))); ic.value = fmtN(TR.cap); anchoCap(ic); };
    il.onchange = () => { TR.lev = saneaLev(parseInt(String(il.value).replace(/[^0-9]/g, ''), 10)); il.value = TR.lev + 'x'; };
    il.onfocus = () => { il.value = String(TR.lev); il.select(); }; il.onblur = () => { il.onchange(); };
    [ic, il].forEach((i) => { i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }; }); ic.onfocus = () => ic.select();
    b.querySelector('[data-a="long"]').onclick = () => abrir('long');
    b.querySelector('[data-a="short"]').onclick = () => abrir('short');
  }
  function abrir(lado) {
    // Si el replay ya llego a la ultima vela (se acabo la grafica), NO abrir al precio actual: volver a pedir el
    // punto de inicio (mensaje + linea de pick), para empezar una nueva sesion de testing desde donde se elija.
    if (cx.finReplay && cx.finReplay()) { if (cx.pedirInicio) cx.pedirInicio(); return; }
    const mk = precio(); if (!(mk > 0) || !hayNiv()) return;
    const b = cx.host().querySelector('.vr-rep, .ch-rep'); if (b) { const ic = b.querySelector('.fld.cap input'), il = b.querySelector('.fld.lev input'); if (ic) ic.onchange(); if (il) il.onchange(); }
    const c = cx.vela ? cx.vela() : null;
    TR.M.abrir(lado, TR.cap, TR.lev, mk, c ? c.time : 0); capaOn(); render();
  }
  function render() {
    const b = cx.host().querySelector('.vr-rep, .ch-rep'); if (!b) return; const pn = b.querySelector('.pnl'); if (!pn) return;
    const M = TR.M, mk = precio(); let h = '';
    if (M.ST.pos.length) { const o = M.abiertoPnl(mk); const mg = M.ST.pos.reduce((s, p) => s + p.margen, 0); h += `<b class="${o >= 0 ? 'up' : 'dn'}">${fmtMoney(o)} (${fmtPct(mg > 0 ? o / mg * 100 : 0)})</b>`; }
    if (M.ST.hist.length) { const w = M.ST.hist.filter((x) => x.pnl > 0).length; h += (h ? '<span class="mu">·</span>' : '') + `<b class="${M.ST.realizado >= 0 ? 'up' : 'dn'}">${fmtMoney(M.ST.realizado)}</b><span class="mu">·</span>${w}/${M.ST.hist.length} W`; }
    pn.innerHTML = h;
  }
  /* Cada paso del replay: máximo y mínimo de la vela en curso → liquidación / SL / TP. */
  function chequear(hi, lo) { const mk = precio(); if (!TR.M.ST.pos.length || !(mk > 0)) return; const r = TR.M.onPrecio(mk, hi, lo); if (r.length) render(); }
  function fin() { const mk = precio(); if (TR.M.ST.pos.length) { TR.M.cerrarTodo(mk, 'end'); render(); } resumen(); }
  function salir(silencio) { const mk = precio(); if (TR.M.ST.pos.length) { try { TR.M.cerrarTodo(mk, 'exit'); } catch (_) {} } if (!silencio) resumen(); reset(); }
  function iniciar(nuevaSesion) { if (nuevaSesion) reset(); else { const mk = precio(); if (TR.M.ST.pos.length) TR.M.cerrarTodo(mk, 'restart'); render(); } }
  function reset() { capaOff(); TR.M = crearMotor(); TR.visto = false; }
  /* Resumen al terminar: imagen descargable con todas las operaciones y el win rate (logo arriba a la derecha). */
  function resumen() {
    const H = TR.M.ST.hist; if (!H.length || TR.visto) return; TR.visto = true;
    const nW = H.filter((h) => h.pnl > 0).length, nL = H.length - nW, wr = Math.round(nW / H.length * 100), tot = TR.M.realizado || H.reduce((s, h) => s + h.pnl, 0);
    const mins = Math.round((cx.barMs() || 3600000) / 60000), tfTxt = mins >= 10080 ? Math.round(mins / 10080) + 'W' : mins >= 1440 ? Math.round(mins / 1440) + 'D' : mins >= 60 ? Math.round(mins / 60) + 'H' : mins + 'M';
    let par = ''; try { par = cx.par() || ''; } catch (_) {} const sym = String(par || NIV.par || '').toUpperCase() + '  ·  ' + tfTxt;
    const W = 1000, rowH = 34, head = 150, foot = 160, Hc = head + H.length * rowH + foot;   // alto adaptativo: una fila por operacion (70 trades caben sin recortar)
    const SC = 2;   // render a 2x para nitidez en pantallas retina y al ampliar la imagen
    const cv = document.createElement('canvas'); cv.width = W * SC; cv.height = Hc * SC; const g = cv.getContext('2d'); g.scale(SC, SC);
    g.fillStyle = '#0a0d12'; g.fillRect(0, 0, W, Hc);
    g.fillStyle = '#E8B84B'; g.font = '800 30px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('BAR REPLAY · DEMO RESULTS', 40, 58);
    g.fillStyle = '#9aa7b5'; g.font = '600 15px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(sym + '   ·   ' + new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), 40, 88);
    let y = 130; const cols = [40, 84, 170, 345, 520, 700, 880];
    g.fillStyle = '#6b7a8d'; g.font = '700 12px "IBM Plex Mono",ui-monospace,monospace'; ['#', 'SIDE', 'ENTRY', 'EXIT', 'P&L', 'ROE', 'RESULT'].forEach((t, i) => g.fillText(t, cols[i], y));
    g.strokeStyle = 'rgba(255,255,255,.08)'; g.lineWidth = 1; g.beginPath(); g.moveTo(40, y + 10); g.lineTo(W - 40, y + 10); g.stroke(); y += rowH;
    H.forEach((h, i) => { g.font = '600 14px "IBM Plex Mono",ui-monospace,monospace'; g.fillStyle = '#d4dae1'; g.fillText(String(i + 1), cols[0], y); g.fillStyle = h.lado === 'long' ? '#2ee86a' : '#ff5b6e'; g.fillText(h.lado.toUpperCase() + ' ' + h.lev + 'x', cols[1], y); g.fillStyle = '#d4dae1'; g.fillText(fmtP(h.entrada), cols[2], y); g.fillText(fmtP(h.salida), cols[3], y); const win = h.pnl > 0; g.fillStyle = win ? '#2ee86a' : '#ff5b6e'; g.fillText(fmtMoney(h.pnl), cols[4], y); g.fillText(fmtPct(h.roe), cols[5], y); g.fillText(h.motivo === 'liq' ? 'LIQ' : win ? 'WIN' : 'LOSS', cols[6], y); y += rowH; });
    y += 8; g.strokeStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(40, y); g.lineTo(W - 40, y); g.stroke(); y += 40;
    g.fillStyle = '#eef2f7'; g.font = '800 24px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText('Win rate  ' + wr + '%', 40, y);
    g.fillStyle = '#9aa7b5'; g.font = '600 14px "IBM Plex Mono",ui-monospace,monospace'; g.fillText(nW + ' wins  ·  ' + nL + ' losses  ·  ' + H.length + ' trades', 40, y + 28);
    g.textAlign = 'right'; g.fillStyle = tot >= 0 ? '#2ee86a' : '#ff5b6e'; g.font = '800 24px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillText(fmtMoney(tot) + ' USD', W - 40, y);
    g.fillStyle = '#9aa7b5'; g.font = '600 14px "IBM Plex Mono",ui-monospace,monospace'; g.fillText('Capital per trade ' + fmtN(TR.cap) + ' USD  ·  ' + TR.lev + 'x', W - 40, y + 28); g.textAlign = 'left';
    g.fillStyle = '#4a5561'; g.font = '600 12px "IBM Plex Mono",ui-monospace,monospace'; g.fillText('decfreedom.com  ·  Bar replay simulator. Demo only: no real funds, no contract, no guarantee of results.', 40, Hc - 26);
    try { const img = new Image(); img.onload = () => { try { const h = 52, w = h * img.naturalWidth / img.naturalHeight; g.drawImage(img, W - 40 - w, 30, w, h); } catch (_) {} }; img.src = new URL('../img/cco-marca.webp', import.meta.url).href; } catch (_) {}
    const m = document.createElement('div'); m.className = 'rd-res'; const t = TD();
    m.innerHTML = `<div class="bx"></div>`; const bx = m.querySelector('.bx'); bx.appendChild(cv);
    const row = document.createElement('div'); row.className = 'row'; row.innerHTML = `<button data-a="cerrar">${t.cerrarRes}</button><button class="go" data-a="dl">${t.descargar}</button>`; bx.appendChild(row);
    document.body.appendChild(m);
    row.querySelector('[data-a="cerrar"]').onclick = () => m.remove();
    row.querySelector('[data-a="dl"]').onclick = () => { try { cv.toBlob((bl) => { const a = document.createElement('a'); a.href = URL.createObjectURL(bl); a.download = 'replay-demo-results.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }, 'image/png'); } catch (_) {} };
    m.onclick = (e) => { if (e.target === m) m.remove(); };
  }
  return { TR, hayNiv, html, montar, abrir, chequear, render, fin, salir, iniciar, resumen, get activa() { return TR.M.ST.pos.length > 0; } };
}
