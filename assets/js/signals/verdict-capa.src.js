/* assets/js/signals/verdict-capa.js — CLON del pintado de The Verdict (modules/veredicto/veredicto.js) para la grafica de
   Señales (analista Argos). Mismo nucleo (smart-trend.js), mismos colores y la misma geometria: canal eu/el, barras
   desde la media blanca, medias con brillo que recorre la linea, conectores punteados, rombos con la punta estirada y la
   etiqueta LONG/SHORT en el primero de cada racha. Es una copia INDEPENDIENTE: no toca la seccion The Verdict ni su
   estado (S, NIV); solo pinta sobre el lienzo que le pasen. */
import { computar } from '../../../modules/veredicto/smart-trend.js?v=2';

export const CFG_VERDICT = { corto: 20, largo: 200, filtro: true, gE: 1.6, gB: 2.2, cE: '#E8B84B', cB: '#eef2f8', cLong: '#1ef257', cShort: '#ff0000', tLong: '#ffffff', tShort: '#ffe11a' };

/* El juez de The Verdict: sale pegado SOLO a la etiqueta LONG (juez verde, debajo) o SHORT (juez rojo, encima). Nunca en los
   rombos. PNG sin fondo; se carga una vez. Ruta absoluta desde la raiz para que no dependa de import.meta (sobrevive a la ofuscacion). */
const JUECES = { verde: null, rojo: null };
function jueces() {
  if (JUECES.verde) return JUECES;
  const mk = (src) => { try { const im = new Image(); im.decoding = 'async'; im.src = src; return im; } catch (_) { return null; } };
  JUECES.verde = mk('/assets/verdict/juez-verde.png');
  JUECES.rojo = mk('/assets/verdict/juez-rojo.png');
  return JUECES;
}
function dibujarJuez(g, x, ly, th, largo) {
  const J = jueces(), im = largo ? J.verde : J.rojo;
  if (!im || !im.complete || !im.naturalWidth) return;
  const jh = 66, jw = jh * (im.naturalWidth / im.naturalHeight), gap = 3;
  const jx = x - jw / 2, jy = largo ? (ly + th + gap) : (ly - gap - jh);   // verde debajo de la etiqueta, rojo encima
  g.save();
  g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 2;   // un poco de sombra, que no se vea recortado
  g.drawImage(im, jx, jy, jw, jh);
  g.restore();
}

export function computarVerdict(velas, cfg = CFG_VERDICT) { return computar(velas, { corto: cfg.corto, largo: cfg.largo, filtro: cfg.filtro }); }

function roundRect(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

function dibujarBarrasVol(g, res, v, iA, iB, X, Y, now) {
  const w = res.blanca, e = res.e; if (!w || !e) return;
  const span = Math.max(1, iB - iA), win = 22;
  const head = iA + ((now / 32) % (span + win * 2)) - win;
  let paso = 6; { const xa = X(iA), xb = X(iA + 1); if (xa != null && xb != null) paso = Math.abs(xb - xa) || 6; }
  const bw = Math.max(1.4, paso * 0.5);
  g.save();
  for (let i = iA; i <= iB; i++) {
    const wv = w[i], ev = e[i], c = v[i]; if (wv == null || ev == null || !c) continue;
    const x = X(i); if (x == null) continue;
    const yW = Y(wv); if (yW == null) continue;
    const up = ev > wv;
    const yCand = up ? Y(c.low) : Y(c.high); if (yCand == null) continue;
    if (up && !(yCand < yW)) continue;
    if (!up && !(yCand > yW)) continue;
    if (Math.abs(yCand - yW) < 4) continue;
    const d0 = Math.abs(i - head), k = d0 > win ? 0 : (1 - d0 / win);
    const aMax = 0.18 + 0.34 * k;
    const col = up ? '46,232,106' : '255,59,82';
    const grad = g.createLinearGradient(0, yW, 0, yCand);
    grad.addColorStop(0, `rgba(${col},${aMax.toFixed(3)})`);
    grad.addColorStop(0.45, `rgba(${col},${(aMax * 0.6).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = grad;
    const yTop = Math.min(yW, yCand); g.fillRect(x - bw / 2, yTop, bw, Math.abs(yCand - yW));
  }
  g.restore();
}

function dibujarConector(g, x, yAnchor, yR, largo, col, alpha) {
  const corto = 6; const yEdge = largo ? (yR - corto) : (yR + corto);
  g.save(); g.globalAlpha = Math.min(1, alpha + 0.1);
  g.strokeStyle = col; g.lineWidth = 1.1; g.setLineDash([2, 4]);
  g.beginPath(); g.moveTo(x, yAnchor); g.lineTo(x, yEdge); g.stroke(); g.setLineDash([]);
  g.fillStyle = col; g.beginPath(); g.arc(x, yAnchor, 2.6, 0, Math.PI * 2); g.fill();
  g.restore();
}

function dibujarRombo(g, x, y, largo, alpha, now, tip, cfg) {
  const b = 7, corto = 6, largoPunta = tip || 14;
  const col = largo ? cfg.cLong : cfg.cShort;
  const top = largo ? corto : largoPunta, bot = largo ? largoPunta : corto;
  const rombo = (bb, tt, bo) => { g.beginPath(); g.moveTo(x, y - tt); g.lineTo(x + bb, y); g.lineTo(x, y + bo); g.lineTo(x - bb, y); g.closePath(); };
  g.save();
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = alpha * (0.22 + 0.06 * (0.5 + 0.5 * Math.sin(now / 600 + x * 0.1)));
  g.fillStyle = col; rombo(b + 3.5, top + 3.5, bot + 3.5); g.fill();
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = alpha;
  g.fillStyle = col; rombo(b, top, bot); g.fill();
  g.lineWidth = 1.3; g.strokeStyle = 'rgba(255,255,255,.72)'; g.stroke();
  g.restore();
}

function dibujarEtiquetaSenal(g, x, yCentro, tip, largo, cfg) {
  const col = largo ? cfg.cLong : cfg.cShort, txt = largo ? 'LONG' : 'SHORT', fg = largo ? cfg.tLong : cfg.tShort;
  const tipY = largo ? (yCentro + tip) : (yCentro - tip);
  g.save();
  g.font = '800 11px "Plus Jakarta Sans",system-ui,sans-serif';
  const tw = g.measureText(txt).width + 16, th = 18, lx = x - tw / 2;
  const ly = largo ? (tipY + 5) : (tipY - 5 - th);
  g.strokeStyle = col; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, tipY); g.lineTo(x, largo ? ly : ly + th); g.stroke();
  g.fillStyle = col; roundRect(g, lx, ly, tw, th, 5); g.fill();
  g.lineWidth = 1; g.strokeStyle = 'rgba(0,0,0,.28)'; g.stroke();
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 2; g.shadowOffsetY = 1;
  g.fillText(txt, x, ly + th / 2 + 0.5);
  g.restore();
  dibujarJuez(g, x, ly, th, largo);   // el juez, pegado a la etiqueta (se mueve con ella, mismo bob)
}

/* Pinta el indicador completo. g: contexto 2d (coordenadas CSS). res: computarVerdict(velas). v: velas [{time,open,high,low,close}].
   X(i) / Y(p): indice de vela y precio a pixel. iA..iB: velas visibles. x1,y1: plot. now: performance.now(). */
export function pintarVerdict(g, res, v, X, Y, iA, iB, x1, y1, now, cfg = CFG_VERDICT) {
  if (!res || !v || !v.length) return;
  g.save(); g.beginPath(); g.rect(0, 0, x1, y1); g.clip();
  // canal eu/el
  { const ea = res.eu, eb = res.el; g.fillStyle = 'rgba(143,179,255,.06)'; let seg = [];
    const flush = () => { if (seg.length > 1) { g.beginPath(); seg.forEach((p, k) => k ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); for (let k = seg.length - 1; k >= 0; k--) g.lineTo(seg[k][0], seg[k][2]); g.closePath(); g.fill(); } seg = []; };
    for (let i = iA; i <= iB; i++) { if (ea[i] == null || eb[i] == null) { flush(); continue; } const x = X(i), ya = Y(ea[i]), yb = Y(eb[i]); if (x == null || ya == null || yb == null) { flush(); continue; } seg.push([x, ya, yb]); } flush(); }
  dibujarBarrasVol(g, res, v, iA, iB, X, Y, now);
  const linea = (arr, color, w, glow, fuerza) => {
    let pen = false; g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
    g.strokeStyle = color; g.lineWidth = w; g.beginPath();
    for (let i = iA; i <= iB; i++) { const val = arr[i]; if (val == null) { pen = false; continue; } const x = X(i), y = Y(val); if (x == null || y == null) { pen = false; continue; } if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y); }
    g.stroke();
    if (glow) {
      const F = fuerza || 1, span = Math.max(1, iB - iA), win = 22;
      const head = iA + ((now / 32) % (span + win * 2)) - win;
      g.globalCompositeOperation = 'lighter'; g.strokeStyle = color;
      for (let i = iA; i < iB; i++) { const val = arr[i], v2 = arr[i + 1]; if (val == null || v2 == null) continue; const d0 = Math.abs(i - head); if (d0 > win) continue; const k = 1 - d0 / win, a = k * 0.8 * F; if (a <= 0.03) continue; const x = X(i), y = Y(val), x2 = X(i + 1), y2 = Y(v2); if (x == null || y == null || x2 == null || y2 == null) continue; g.globalAlpha = a; g.lineWidth = w + 1.5 * k; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); }
      g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    }
    g.restore();
  };
  linea(res.blanca, cfg.cB, cfg.gB, true, 1);
  linea(res.e, cfg.cE, cfg.gE, true, 0.9);
  // rombos
  let rango = null; try { const top = res._pTop, bot = res._pBot; if (top != null && bot != null && top > bot) rango = top - bot; } catch (_) {}   // rango de precio a la vista (pico adaptativo)
  res.senales.forEach((sg) => {
    if (sg.i < iA || sg.i > iB) return;
    const largo = sg.side === 'long', x = X(sg.i); if (x == null) return;
    const c = v[sg.i], anchorP = largo ? c.low : c.high;
    const yAnchor = Y(anchorP); if (yAnchor == null) return;
    let alpha = Math.max(0.6, 1 - sg.k * 0.12);
    if (sg.ultimoDeRun) alpha = Math.max(alpha, 0.85);
    const whiteVal = res.blanca[sg.i];
    let tip = 16;
    if (whiteVal != null && rango) { const frac = Math.min(1, Math.abs(anchorP - whiteVal) / (rango * 0.3)); tip = 13 + frac * 22; }
    const yW = res.blanca[sg.i] != null ? Y(res.blanca[sg.i]) : yAnchor, yE = res.e[sg.i] != null ? Y(res.e[sg.i]) : yAnchor;
    const bob = Math.sin(now / 700 + sg.i * 0.5) * 2.0, margin = 26;
    let yR = largo ? (Math.max(yAnchor, yW, yE) + margin + bob) : (Math.min(yAnchor, yW, yE) - margin - bob);
    yR = Math.max(12, Math.min(y1 - 12, yR));
    dibujarConector(g, x, yAnchor, yR, largo, largo ? cfg.cLong : cfg.cShort, alpha);
    dibujarRombo(g, x, yR, largo, alpha, now, tip, cfg);
    if (sg.k === 0) dibujarEtiquetaSenal(g, x, yR, tip, largo, cfg);
  });
  g.restore();
}
