/* vwap.js: VWAP de sesion + Volumen. MODULO INDEPENDIENTE (mismo patron que maxmin-dia.js).
 *
 * Se dibuja sobre el canvas fx y NO toca el sistema de series del chart, asi que trabajar aqui
 * nunca puede romper la linea de tendencia, las bandas ni el resto. Es autocontenido: trae su
 * propio redondeado y sus colores. catalyst.js envuelve la llamada en try/catch, de modo que un
 * error aqui jamas congela la grafica.
 *
 * Exports:
 *   vwapSerie(velas, cfg)                    calculo puro: VWAP anclado al dia local + bandas
 *   dibujarVWAP(g, W, H, ctx)                dibuja volumen + VWAP + bandas + iluminacion en fx
 *   vwapRead(velas, cfg)                     lectura para el analista (sobre/bajo, cruce, distancia)
 *   vwapNota(read, lang, dir)                frase experta del analista (es/en), sin guiones largos
 *   abrirVWAPWin(host, cfg, onChange, lang)  ventana de ajustes estilo TradingView
 *
 * cfg (S.vwapCfg): { on, volOn, source, bands, bandK, col, volUp, volDn, ilum }
 */

const COL = '138,180,255';            // azul VWAP por defecto (rgb sin envolver)
const V_UP = '46,232,106';            // volumen alcista
const V_DN = '255,91,110';            // volumen bajista
const PAL = ['138,180,255', '122,240,210', '246,217,143', '143,124,240', '73,182,255', '255,143,191'];

function redondeado(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r); g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h); g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r); g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath(); }

/* Precio tipico de la vela segun la fuente elegida (como en TradingView). */
function tp(v, src) {
  switch (src) {
    case 'close': return v.close;
    case 'open': return v.open;
    case 'high': return v.high;
    case 'low': return v.low;
    case 'hl2': return (v.high + v.low) / 2;
    case 'ohlc4': return (v.open + v.high + v.low + v.close) / 4;
    case 'hlc3': default: return (v.high + v.low + v.close) / 3;
  }
}
/* VWAP CONTINUO de ventana movil (rolling): en cada vela, el precio medio ponderado por volumen de
   las ultimas W velas. UNA sola linea limpia que sigue el precio, sin reinicios diarios que la
   partian en trozos a lo largo de la grafica (lo que el usuario veia "partido"). W se adapta al
   numero de velas cargadas. Bandas = desviacion ponderada de esa misma ventana. Si una vela no trae
   volumen, pesa 1 (sin volumen el VWAP degenera a una media de precio: es correcto). */
export function vwapSerie(velas, cfg) {
  const src = (cfg && cfg.source) || 'hlc3', k = (cfg && +cfg.bandK) || 2, conBandas = !!(cfg && cfg.bands);
  const n = velas.length, W = Math.max(30, Math.min(80, Math.round(n * 0.14)));
  const out = [], pv = [], vv = [], p2 = [];
  let cumPV = 0, cumV = 0, cumP2V = 0;
  for (let i = 0; i < n; i++) {
    const v = velas[i], p = tp(v, src), vol = (v.volume > 0 ? v.volume : 1);
    const a = p * vol, bb = p * p * vol;
    pv.push(a); vv.push(vol); p2.push(bb);
    cumPV += a; cumV += vol; cumP2V += bb;
    if (i >= W) { cumPV -= pv[i - W]; cumV -= vv[i - W]; cumP2V -= p2[i - W]; }   // ventana movil
    const vw = cumV > 0 ? cumPV / cumV : p;
    let up = null, dn = null;
    if (conBandas) { const varr = Math.max(0, cumP2V / cumV - vw * vw), sd = Math.sqrt(varr); up = vw + k * sd; dn = vw - k * sd; }
    out.push({ time: v.time, vw, up, dn, vol: (v.volume > 0 ? v.volume : 0), subio: v.close >= v.open });
  }
  return out;
}

export function dibujarVWAP(g, W, H, ctx) {
  const v = ctx && ctx.velas, serie = ctx && ctx.serie, chart = ctx && ctx.chart, cfg = (ctx && ctx.cfg) || {};
  if (!g || !v || !v.length || !serie || !chart) return;
  let ts; try { ts = chart.timeScale(); } catch (_) { return; }
  const now = (ctx && ctx.now) || (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const ser = vwapSerie(v, cfg);
  const X = (t) => { let x; try { x = ts.timeToCoordinate(t); } catch (_) { x = null; } return x; };
  const Y = (p) => { let y; try { y = serie.priceToCoordinate(p); } catch (_) { y = null; } return y; };
  const col = cfg.col || COL;
  // base del volumen: PEGADO a la linea divisoria donde empiezan las fechas (nunca por debajo, sobre las fechas)
  let taxH = 0; try { taxH = (ctx && ctx.taxH) || ts.height() || 0; } catch (_) { taxH = 0; }
  const base = H - (taxH > 0 ? taxH : 24) - 1, logo = (ctx && ctx.logo) || null;
  // una sola cometa: la MISMA cabeza ilumina la linea VWAP y el volumen, en sincronia
  const period = 3600, frac = ((now % period) / period), headX = frac * (W + 260) - 130, tail = 170;

  // El VOLUMEN ya NO se dibuja aqui: vive en su propio modulo (volumen.js), con su hover y zoom.
  if (!cfg.on) return;   // VWAP apagado: no se dibuja la linea

  // puntos de la linea VWAP (CONTINUA: una sola linea, sin cortes por dia)
  const pts = [];
  for (let i = 0; i < ser.length; i++) { const s = ser[i], x = X(s.time), y = Y(s.vw); if (x == null || y == null) continue; pts.push([x, y]); }

  // 2) BANDAS de desviacion (si estan activadas)
  if (cfg.bands) {
    for (const band of ['up', 'dn']) {
      g.save(); g.strokeStyle = `rgba(${col},.40)`; g.lineWidth = 1; g.setLineDash([5, 4]);
      g.beginPath(); let started = false;
      for (let i = 0; i < ser.length; i++) { const s = ser[i], p = s[band]; if (p == null) continue; const x = X(s.time), y = Y(p); if (x == null || y == null) continue; if (!started) { g.moveTo(x, y); started = true; } else g.lineTo(x, y); }
      g.stroke(); g.setLineDash([]); g.restore();
    }
  }

  // 3) LINEA VWAP
  if (pts.length > 1) {
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = `rgba(${col},.95)`; g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < pts.length; i++) { const [x, y] = pts[i]; if (i === 0) g.moveTo(x, y); else g.lineTo(x, y); }
    g.stroke(); g.restore();
    // etiqueta VWAP al final de la linea
    const [lx, ly] = pts[pts.length - 1];
    g.save(); g.font = '800 10px "IBM Plex Mono",monospace'; const txt = 'VWAP', tw = g.measureText(txt).width;
    const bx = Math.min(W - tw - 13, lx + 6), by = Math.max(2, Math.min(H - 18, ly - 8));
    g.fillStyle = 'rgba(13,18,25,.92)'; redondeado(g, bx, by, tw + 10, 16, 5); g.fill();
    g.fillStyle = `rgba(${col},1)`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(txt, bx + 5, by + 8.5); g.restore();
  }

  // 4) ILUMINACION: cometa MAS visible sobre la linea VWAP, con cabeza brillante
  if (cfg.ilum !== false && pts.length > 1) {
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.shadowColor = `rgba(${col},.95)`; g.shadowBlur = 14; g.lineWidth = 2.6;
    let hx = null, hy = null, hbest = 0;
    for (let i = 1; i < pts.length; i++) {
      const mx = (pts[i - 1][0] + pts[i][0]) / 2, dd = Math.abs(mx - headX); if (dd > tail) continue;
      const a = 1 - dd / tail; g.strokeStyle = `rgba(${col},${(0.16 + 0.84 * a * a).toFixed(3)})`;
      g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke();
      if (a > hbest) { hbest = a; hx = mx; hy = (pts[i - 1][1] + pts[i][1]) / 2; }
    }
    if (hx != null && hbest > 0.5) { g.shadowBlur = 16; g.fillStyle = 'rgba(240,246,255,.96)'; g.beginPath(); g.arc(hx, hy, 2.6, 0, 6.2832); g.fill(); }
    g.restore();
  }
}

/* Lectura para el analista: donde esta el precio respecto al VWAP y si acaba de cruzarlo. */
export function vwapRead(velas, cfg) {
  if (!velas || velas.length < 3) return { ok: false };
  const ser = vwapSerie(velas, cfg || { source: 'hlc3' });
  const n = ser.length, vw = ser[n - 1].vw, px = velas[n - 1].close;
  if (!(vw > 0)) return { ok: false };
  const distPct = ((px - vw) / vw) * 100, lado = px >= vw ? 'sobre' : 'bajo';
  let cruce = null;
  for (let i = n - 1; i >= Math.max(1, n - 4); i--) {
    const a = velas[i - 1].close - ser[i - 1].vw, b = velas[i].close - ser[i].vw;
    if (a < 0 && b >= 0) { cruce = 'reclaim'; break; }
    if (a > 0 && b <= 0) { cruce = 'perdida'; break; }
  }
  return { ok: true, vw, px, lado, distPct, cruce };
}

/* Frase experta, con criterio real y sin miedo: lado, cruce, confluencia con la linea de
   tendencia (dir: 'up'/'down'). Cuando no hay nada claro, invita a esperar la ruptura o el
   rechazo del VWAP en vez de decir que no hay nada. */
export function vwapNota(read, lang, dir) {
  if (!read || !read.ok) return '';
  const es = lang === 'es', d = read.distPct, ad = Math.abs(d), sg = (d >= 0 ? '+' : '') + d.toFixed(2);
  const alcista = dir === 'up', bajista = dir === 'down';
  if (read.cruce === 'reclaim') return es ? `el precio acaba de recuperar el VWAP: sesgo comprador mientras aguante por encima. El CALL tiene mas apoyo aqui.` : `price just reclaimed VWAP: buyer bias while it holds above. A CALL has more backing here.`;
  if (read.cruce === 'perdida') return es ? `el precio acaba de perder el VWAP: sesgo vendedor mientras siga por debajo. El PUT tiene mas apoyo aqui.` : `price just lost VWAP: seller bias while it stays below. A PUT has more backing here.`;
  if (ad < 0.15) return es ? `el precio esta pegado al VWAP (${sg}%): zona de decision. Espera a que lo rompa o lo rechace para tomar lado.` : `price is glued to VWAP (${sg}%): a decision zone. Wait for a clean break or a rejection before picking a side.`;
  if (read.lado === 'sobre') {
    const c = bajista ? (es ? ` Ojo: tu giro apunta a la baja pero el precio sigue sobre el VWAP, aun sin confluencia.` : ` Note: your turn points down but price is still above VWAP, no confluence yet.`) : '';
    return (es ? `el precio va ${ad.toFixed(2)}% sobre el VWAP: mandan los compradores mientras no lo pierda.` : `price is ${ad.toFixed(2)}% above VWAP: buyers are in control while it does not lose it.`) + c;
  }
  const c = alcista ? (es ? ` Ojo: tu giro apunta al alza pero el precio sigue bajo el VWAP, aun sin confluencia.` : ` Note: your turn points up but price is still below VWAP, no confluence yet.`) : '';
  return (es ? `el precio va ${ad.toFixed(2)}% bajo el VWAP: mandan los vendedores mientras no lo recupere.` : `price is ${ad.toFixed(2)}% below VWAP: sellers are in control while it does not reclaim it.`) + c;
}

/* ───────── Ventana de ajustes estilo TradingView (autocontenida) ─────────
   Reusa las clases cat-bbwin / cat-bw-* de catalyst.js para el marco, y controles propios con
   estilos en linea para lo especifico (segmentado de fuente, puntos de color), sin placeholders. */
function cerrarVWAPWin() { ['cat-vwapwin', 'cat-vwapwin-bd'].forEach((id) => { const e = document.getElementById(id); if (e) e.remove(); }); }
export function abrirVWAPWin(host, cfg, onChange, lang) {
  cerrarVWAPWin();
  const es = lang === 'es', T = (en, e) => (es ? e : en);
  const bd = document.createElement('div'); bd.id = 'cat-vwapwin-bd'; bd.className = 'cat-bbwin-bd';
  const w = document.createElement('div'); w.id = 'cat-vwapwin'; w.className = 'cat-bbwin';
  (host || document.body).appendChild(bd); (host || document.body).appendChild(w);
  const emit = () => { try { onChange && onChange(); } catch (_) {} };
  const SRC = [['hlc3', 'HLC3'], ['hl2', 'HL2'], ['ohlc4', 'OHLC4'], ['close', T('Close', 'Cierre')]];
  const ANCHOR = [['auto', T('Auto', 'Auto')], ['daily', T('Daily', 'Diario')], ['weekly', T('Weekly', 'Semanal')], ['monthly', T('Monthly', 'Mensual')]];
  const seg = (val, opts, attr) => `<span class="cat-vw-seg" data-seg="${attr}">` + opts.map(([v2, l]) => `<button type="button" data-v="${v2}" class="${String(val) === String(v2) ? 'on' : ''}">${l}</button>`).join('') + `</span>`;
  const tog = (on, f) => `<button type="button" class="cat-bw-tog ${on ? 'on' : ''}" data-t="${f}"><i></i></button>`;
  const dots = (cur, f, extra) => `<span class="cat-vw-dots" data-dot="${f}">` + (extra || []).concat(PAL).map((c) => `<button type="button" data-c="${c}" class="${String(cur || '') === String(c) ? 'on' : ''}" style="background:rgb(${c})"></button>`).join('') + `</span>`;
  const spin = (f, val) => `<span class="cat-vw-spin"><button type="button" data-sp="${f}" data-d="-1">−</button><b>${(+val).toFixed(1)}</b><button type="button" data-sp="${f}" data-d="1">+</button></span>`;
  const styleOnce = () => {
    if (!document.getElementById('cat-vwapwin-base-css')) {   // base de la ventana (para que sirva también fuera de Catalyst: VWAP Pro la reutiliza)
      const b = document.createElement('style'); b.id = 'cat-vwapwin-base-css';
      b.textContent = `
      #cat-vwapwin-bd{position:fixed;inset:0;z-index:2147482000;background:rgba(4,6,10,.55);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}
      #cat-vwapwin{position:fixed;z-index:2147482001;top:50%;left:50%;transform:translate(-50%,-50%);width:338px;max-width:calc(100vw - 28px);max-height:calc(100vh - 56px);display:flex;flex-direction:column;background:linear-gradient(180deg,#0d0e12,#08090c);border:1px solid #2b333d;border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.7);font-family:'Plus Jakarta Sans',system-ui,sans-serif;overflow:hidden}
      #cat-vwapwin .cat-bw-h{display:flex;align-items:center;gap:8px;padding:13px 14px;border-bottom:1px solid #222a33}
      #cat-vwapwin .cat-bw-h b{font-family:'Chakra Petch',system-ui,sans-serif;font-size:16px;color:#eaecef;letter-spacing:.03em}
      #cat-vwapwin .cat-bw-sp{flex:1}
      #cat-vwapwin .cat-bw-x{width:28px;height:28px;border-radius:8px;border:none;background:transparent;color:#8b95a1;font-size:14px;cursor:pointer}
      #cat-vwapwin .cat-bw-x:hover{background:rgba(255,255,255,.08);color:#eaecef}
      #cat-vwapwin .cat-bw-body{padding:12px 14px;overflow-y:auto;display:flex;flex-direction:column;gap:9px}
      #cat-vwapwin .cat-bw-r{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:30px}
      #cat-vwapwin .cat-bw-r>span{font-size:12.5px;color:#c4ccd4;flex:0 0 auto}
      #cat-vwapwin .cat-bw-sec{font-family:'IBM Plex Mono',monospace;font-size:9.5px;letter-spacing:.08em;color:#6b747e;margin:6px 0 1px;border-top:1px solid #1c232c;padding-top:10px}
      #cat-vwapwin .cat-bw-tog{width:38px;height:22px;border-radius:22px;border:none;background:#2b333d;cursor:pointer;position:relative;flex:0 0 auto;transition:background .17s}
      #cat-vwapwin .cat-bw-tog i{position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#8b95a1;transition:.17s}
      #cat-vwapwin .cat-bw-tog.on{background:linear-gradient(180deg,#f3d27a,#E8B84B)}
      #cat-vwapwin .cat-bw-tog.on i{left:18px;background:#1a1203}`;
      document.head.appendChild(b);
    }
    if (document.getElementById('cat-vwapwin-css')) return;
    const st = document.createElement('style'); st.id = 'cat-vwapwin-css';
    st.textContent = `
      #cat-vwapwin .cat-vw-seg{display:inline-flex;gap:3px;background:#10151d;border:1px solid #28303a;border-radius:9px;padding:3px}
      #cat-vwapwin .cat-vw-seg button{border:none;background:transparent;color:#aeb7c2;font:700 11px 'IBM Plex Mono',monospace;padding:4px 8px;border-radius:6px;cursor:pointer}
      #cat-vwapwin .cat-vw-seg button.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 60%,#c79426);color:#2a1c00}
      #cat-vwapwin .cat-vw-dots{display:inline-flex;gap:6px}
      #cat-vwapwin .cat-vw-dots button{width:16px;height:16px;border-radius:50%;border:2px solid transparent;cursor:pointer;padding:0}
      #cat-vwapwin .cat-vw-dots button.on{border-color:#fff;box-shadow:0 0 0 1px rgba(0,0,0,.5)}
      #cat-vwapwin .cat-vw-spin{display:inline-flex;align-items:center;gap:9px}
      #cat-vwapwin .cat-vw-spin button{width:24px;height:24px;border-radius:7px;border:1px solid #2b333d;background:#161c26;color:#e8ecf1;font-size:15px;line-height:1;cursor:pointer}
      #cat-vwapwin .cat-vw-spin b{min-width:30px;text-align:center;font:700 13px 'IBM Plex Mono',monospace;color:#e8ecf1}`;
    document.head.appendChild(st);
  };
  styleOnce();
  const render = () => {
    const c = cfg;
    w.innerHTML = `
      <div class="cat-bw-h"><b>VWAP & ${T('Volume', 'Volumen')}</b><span class="cat-bw-sp"></span><button type="button" class="cat-bw-x" data-x title="${T('Close', 'Cerrar')}">✕</button></div>
      <div class="cat-bw-body">
        <div class="cat-bw-sec">VWAP</div>
        <div class="cat-bw-r"><span>${T('Show VWAP', 'Mostrar VWAP')}</span>${tog(c.on, 'on')}</div>
        <div class="cat-bw-r"><span>${T('Source', 'Fuente')}</span>${seg(c.source || 'hlc3', SRC, 'source')}</div>
        <div class="cat-bw-r"><span>${T('Anchor', 'Anclaje')}</span>${seg(c.anchor || 'auto', ANCHOR, 'anchor')}</div>
        <div class="cat-bw-r"><span>${T('Deviation bands', 'Bandas de desviacion')}</span>${tog(c.bands, 'bands')}</div>
        <div class="cat-bw-r"><span>${T('Band multiplier', 'Multiplicador de banda')}</span>${spin('bandK', c.bandK || 2)}</div>
        <div class="cat-bw-r"><span>${T('Line color', 'Color de linea')}</span>${dots(c.col || COL, 'col')}</div>
        <div class="cat-bw-r"><span>${T('Line width', 'Grosor de linea')}</span>${spin('lw', c.lw || 2)}</div>
        <div class="cat-bw-r"><span>${T('Illumination', 'Iluminacion')}</span>${tog(c.ilum !== false, 'ilum')}</div>
        <div class="cat-bw-sec">${T('VOLUME', 'VOLUMEN')}</div>
        <div class="cat-bw-r"><span>${T('Show volume', 'Mostrar volumen')}</span>${tog(c.volOn, 'volOn')}</div>
        <div class="cat-bw-r"><span>${T('Up color', 'Color alcista')}</span>${dots(c.volUp || V_UP, 'volUp', [V_UP])}</div>
        <div class="cat-bw-r"><span>${T('Down color', 'Color bajista')}</span>${dots(c.volDn || V_DN, 'volDn', [V_DN])}</div>
      </div>`;
    w.querySelectorAll('[data-t]').forEach((b) => b.onclick = () => { const f = b.dataset.t; cfg[f] = (f === 'ilum') ? !(cfg.ilum !== false) : !cfg[f]; render(); emit(); });
    w.querySelectorAll('.cat-vw-seg').forEach((s) => s.querySelectorAll('button').forEach((b) => b.onclick = () => { cfg[s.dataset.seg] = b.dataset.v; render(); emit(); }));
    w.querySelectorAll('.cat-vw-dots').forEach((s) => s.querySelectorAll('button').forEach((b) => b.onclick = () => { cfg[s.dataset.dot] = b.dataset.c; render(); emit(); }));
    w.querySelectorAll('[data-sp]').forEach((b) => b.onclick = () => { const f = b.dataset.sp, d = +b.dataset.d; cfg[f] = Math.max(0.5, Math.min(5, +((+(cfg[f] || 2) + d * 0.5).toFixed(1)))); render(); emit(); });
    const x = w.querySelector('[data-x]'); if (x) x.onclick = cerrarVWAPWin;
  };
  render();
  bd.onclick = cerrarVWAPWin;
  return w;
}
