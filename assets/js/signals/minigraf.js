/* minigraf.js — minigráfica SVG de una señal para las tarjetas de Signals (estilo Confidential Signals).
   Velas reales de Binance (spot, el feed-shim las lleva al espejo abierto en EE. UU.) alrededor del momento de la señal,
   con las líneas de entrada / stop / objetivo, el punto donde conectó la entrada y el punto del resultado.
   Carga perezosa (solo cuando la tarjeta se ve), caché por símbolo + temporalidad y como mucho 4 descargas a la vez. */
const CACHE = new Map(); const COLA = []; let ACTIVAS = 0; const MAX = 4;
const MS = { '1m': 6e4, '3m': 18e4, '5m': 3e5, '15m': 9e5, '30m': 18e5, '1h': 36e5, '2h': 72e5, '4h': 144e5, '1d': 864e5 };
const N = 44;   // velas visibles
const MENOR = { '3m': '1m', '5m': '1m', '15m': '5m', '30m': '5m', '1h': '15m', '2h': '15m', '4h': '1h', '1d': '4h' };

function cola(fn) { return new Promise((ok, ko) => { COLA.push({ fn, ok, ko }); drenar(); }); }
function drenar() { while (ACTIVAS < MAX && COLA.length) { const j = COLA.shift(); ACTIVAS++; j.fn().then(j.ok, j.ko).finally(() => { ACTIVAS--; drenar(); }); } }

async function velas(sym, iv, fin, desde) {
  const ms = MS[iv] || MS['15m']; const cubo = Math.floor((desde || fin) / ms) * ms; const k = `${sym}|${iv}|${desde ? 'd' : 'f'}${cubo}`;
  if (CACHE.has(k)) return CACHE.get(k);
  const p = cola(async () => {
    const u = `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(sym)}&interval=${iv}&${desde ? 'startTime=' + cubo : 'endTime=' + (cubo + ms - 1)}&limit=${N}`;
    const r = await fetch(u); if (!r.ok) throw new Error('klines ' + r.status);
    const j = await r.json(); if (!Array.isArray(j) || !j.length) throw new Error('sin velas');
    return j.map((c) => ({ t: c[0], o: +c[1], h: +c[2], l: +c[3], c: +c[4] }));
  });
  CACHE.set(k, p); p.catch(() => CACHE.delete(k)); return p;
}

const fmt = (n) => { const a = Math.abs(n); return n.toLocaleString('en-US', { maximumFractionDigits: a >= 1000 ? 0 : a >= 1 ? 2 : a >= 0.01 ? 4 : 6 }); };

/** Dibuja la minigráfica en `el`. cfg: {sym, iv, t, tFin, tFill, e, sl, tp, lado, estado, bloqueada, lang} */
export function pintarMini(el, cfg) {
  if (!el || el.dataset.mini === '1') return; el.dataset.mini = '1';
  const es = cfg.lang === 'es';
  el.innerHTML = `<div class="mg-wait">${es ? 'Cargando velas…' : 'Loading candles…'}</div>`;
  const dibujar = async () => {
    try {
      const ms = MS[cfg.iv] || MS['15m'];
      const fin = cfg.tFin ? cfg.tFin + ms * 6 : Date.now();
      /* Ventana: termina poco después del cierre (o ahora). Si la señal es vieja y sigue abierta, la ventana arranca
         un poco antes de la señal para que se vea su contexto (entrada, stop y objetivo junto a las velas). */
      const vieja = !cfg.tFin && cfg.t && (Date.now() - cfg.t) > (N - 12) * ms;
      let iv = cfg.iv, vs = await velas(cfg.sym, iv, Math.min(fin, Date.now()), vieja ? cfg.t - 10 * ms : 0);
      /* Si la operación es muy pequeña frente a las velas de su temporalidad (stop y objetivo caben dentro de una
         sola vela), se baja a una temporalidad menor para que la posición se vea con su tamaño real. */
      if (cfg.e > 0 && cfg.sl > 0 && cfg.tp > 0 && !cfg.bloqueada) {
        const span = Math.abs(Math.max(cfg.sl, cfg.tp, cfg.e) - Math.min(cfg.sl, cfg.tp, cfg.e));
        const medio = vs.reduce((a, v) => a + (v.h - v.l), 0) / vs.length;
        const menor = MENOR[iv];
        if (menor && span < medio * 1.2) { const ms2 = MS[menor]; const fin2 = cfg.tFin ? cfg.tFin + ms2 * 6 : Date.now(); const vieja2 = !cfg.tFin && (Date.now() - cfg.t) > (N - 12) * ms2; try { vs = await velas(cfg.sym, menor, Math.min(fin2, Date.now()), vieja2 ? cfg.t - 10 * ms2 : 0); iv = menor; } catch (_) {} }
      }
      el.innerHTML = svg(vs, cfg, es, el.clientWidth || 320, el.clientHeight || 96) + (iv !== cfg.iv ? `<span class="mg-iv">${iv}</span>` : '');   // a tamaño real: nada se estira
    } catch (e) {
      // Un fallo de red puntual (data-api lenta o un corte) dejaba la grafica en "Sin grafica" para siempre
      // por el guard data-mini='1'. Reintentamos hasta 2 veces antes de rendirnos.
      const n = +(el.dataset.mr || 0);
      if (n < 4) { el.dataset.mr = n + 1; el.innerHTML = `<div class="mg-wait">${es ? 'Cargando velas…' : 'Loading candles…'}</div>`; setTimeout(dibujar, 1800 * (n + 1)); }
      else el.innerHTML = `<div class="mg-wait">${es ? 'Sin gráfica ahora mismo' : 'No chart right now'}</div>`;
    }
  };
  // Red de seguridad: si el IntersectionObserver no dispara (tarjeta pegada al pliegue, movil, re-render),
  // la minigrafica se quedaba en "Cargando velas" para siempre. `started` evita doble dibujo.
  let started = false;
  const go = () => { if (started) return; started = true; dibujar(); };
  if (cfg.eager || !('IntersectionObserver' in window)) { go(); }   // eager: dibuja ya (hero de Follow / detalle)
  else { const io = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { io.disconnect(); go(); } }, { rootMargin: '200px' }); io.observe(el); setTimeout(() => { io.disconnect(); go(); }, 5000); }
}

function svg(vs, cfg, es, W, H) {
  const PT = 6, PB = 6, PR = 56, PL = 4;
  const abierta = !cfg.bloqueada && cfg.e > 0;
  let lo = Math.min(...vs.map((v) => v.l)), hi = Math.max(...vs.map((v) => v.h));
  if (abierta) {
    /* Zoom alrededor de la operación: el rango vertical lo manda la distancia entre stop y objetivo (la caja de la
       posición ocupa ~1/3 del alto y no sale aplastada); las velas que queden fuera se recortan. */
    const lMin = Math.min(cfg.sl, cfg.tp, cfg.e), lMax = Math.max(cfg.sl, cfg.tp, cfg.e), span = (lMax - lMin) || (cfg.e * 0.002);
    lo = lMin - span; hi = lMax + span;
  } else { const pad = (hi - lo) * 0.08 || 1; lo -= pad; hi += pad; }
  const Yr = (p) => PT + (hi - p) / (hi - lo) * (H - PT - PB);
  const Y = (p) => Math.max(PT - 2, Math.min(H - PB + 2, Yr(p)));   // recorta lo que quede fuera del rango
  const n = vs.length, paso = (W - PL - PR) / n, bw = Math.max(1.5, Math.min(7, paso * 0.62));
  const X = (i) => PL + i * paso + paso / 2;
  const idxDe = (t) => { if (!t) return -1; let k = -1; vs.forEach((v, i) => { if (v.t <= t) k = i; }); return k; };
  let out = `<svg class="mg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">`;
  // rejilla ligera
  for (let g = 1; g < 4; g++) { const y = PT + (H - PT - PB) * g / 4; out += `<line x1="${PL}" x2="${W - PR}" y1="${y}" y2="${y}" class="mg-grid"/>`; }
  // zona del momento de la señal
  const i0 = idxDe(cfg.t); if (i0 >= 0) out += `<line x1="${X(i0)}" x2="${X(i0)}" y1="${PT}" y2="${H - PB}" class="mg-t"/>`;
  // velas
  vs.forEach((v, i) => { if (Math.min(v.o, v.c) > hi || Math.max(v.o, v.c) < lo) return; const up = v.c >= v.o; const x = X(i); const yo = Y(v.o), yc = Y(v.c);   // una vela totalmente fuera del rango no se pinta
    out += `<line x1="${x}" x2="${x}" y1="${Y(v.h)}" y2="${Y(v.l)}" class="mg-w ${up ? 'u' : 'd'}"/><rect x="${x - bw / 2}" y="${Math.min(yo, yc)}" width="${bw}" height="${Math.max(1, Math.abs(yc - yo))}" class="mg-b ${up ? 'u' : 'd'}"/>`; });
  if (abierta) {
    const linea = (p, cls, txt) => `<line x1="${PL}" x2="${W - PR}" y1="${Y(p)}" y2="${Y(p)}" class="mg-lv ${cls}"/><text x="${W - PR + 4}" y="${Y(p) + 3}" class="mg-tx ${cls}">${txt} ${fmt(p)}</text>`;
    out += linea(cfg.tp, 'tp', 'TP') + linea(cfg.e, 'e', 'E') + linea(cfg.sl, 'sl', 'SL');
    // herramienta de posición compacta: desde la vela de la señal (o la de entrada), 10 velas de ancho o hasta el cierre
    const iF = idxDe(cfg.tFill || cfg.t); const xF = iF >= 0 ? X(iF) - paso / 2 : PL;
    const iR = cfg.tFin ? idxDe(cfg.tFin) : -1; const xR = iR >= 0 ? X(iR) + paso / 2 : Math.min(W - PR, xF + paso * 10);
    const wB = Math.max(paso * 3, xR - xF);
    out += `<rect x="${xF}" y="${Math.min(Y(cfg.e), Y(cfg.tp))}" width="${wB}" height="${Math.abs(Y(cfg.e) - Y(cfg.tp))}" class="mg-zona tp"/>`;
    out += `<rect x="${xF}" y="${Math.min(Y(cfg.e), Y(cfg.sl))}" width="${wB}" height="${Math.abs(Y(cfg.e) - Y(cfg.sl))}" class="mg-zona sl"/>`;
    if (cfg.tFill && iF >= 0) out += `<circle cx="${X(iF)}" cy="${Y(cfg.e)}" r="3.5" class="mg-pt e"/>`;
    if (cfg.tFin && (cfg.estado === 'won' || cfg.estado === 'lost')) { const iR = idxDe(cfg.tFin); if (iR >= 0) out += `<circle cx="${X(iR)}" cy="${Y(cfg.estado === 'won' ? cfg.tp : cfg.sl)}" r="4" class="mg-pt ${cfg.estado === 'won' ? 'tp' : 'sl'}"/>`; }
  } else {
    // bloqueada: las velas se ven (el precio es público), los niveles no
    out += `<text x="${W - PR + 4}" y="${PT + 12}" class="mg-tx lock">${es ? 'niveles' : 'levels'}</text><text x="${W - PR + 4}" y="${PT + 24}" class="mg-tx lock">${es ? 'protegidos' : 'protected'}</text>`;
  }
  // último precio
  const u = vs[vs.length - 1]; out += `<circle cx="${X(n - 1)}" cy="${Y(u.c)}" r="2.5" class="mg-pt now"/>`;
  return out + '</svg>';
}

export const CSS_MINI = `
.mg-box{position:relative;height:96px;border-radius:10px;overflow:hidden;background:rgba(0,0,0,.28);border:1px solid rgba(255,255,255,.06)}
.mg-box svg.mg{width:100%;height:100%;display:block}
.mg-iv{position:absolute;left:6px;top:5px;font-family:var(--mono,monospace);font-size:9.5px;color:rgba(255,255,255,.45);background:rgba(0,0,0,.45);border-radius:5px;padding:1px 5px}
.mg-wait{position:absolute;inset:0;display:grid;place-items:center;font-family:var(--mono,monospace);font-size:10.5px;color:var(--ink4,#6b7280)}
.mg-grid{stroke:rgba(255,255,255,.05);stroke-width:1}
.mg-t{stroke:rgba(232,184,75,.35);stroke-width:1;stroke-dasharray:3 3}
.mg-w{stroke-width:1} .mg-w.u,.mg-b.u{stroke:#2ebd85;fill:#2ebd85} .mg-w.d,.mg-b.d{stroke:#f6465d;fill:#f6465d}
.mg-lv{stroke-width:1;stroke-dasharray:4 3} .mg-lv.e{stroke:#e8b84b} .mg-lv.tp{stroke:#2ebd85} .mg-lv.sl{stroke:#f6465d}
.mg-tx{font-family:var(--mono,monospace);font-size:8.5px;font-weight:600} .mg-tx.e{fill:#e8b84b} .mg-tx.tp{fill:#2ebd85} .mg-tx.sl{fill:#f6465d} .mg-tx.lock{fill:rgba(255,255,255,.35)}
.mg-zona.tp{fill:rgba(46,189,133,.16);stroke:rgba(46,189,133,.5);stroke-width:1} .mg-zona.sl{fill:rgba(246,70,93,.16);stroke:rgba(246,70,93,.5);stroke-width:1}
.mg-pt.e{fill:#e8b84b;stroke:#0b0e13;stroke-width:1.5} .mg-pt.tp{fill:#2ebd85;stroke:#0b0e13;stroke-width:1.5} .mg-pt.sl{fill:#f6465d;stroke:#0b0e13;stroke-width:1.5} .mg-pt.now{fill:#fff}
`;
