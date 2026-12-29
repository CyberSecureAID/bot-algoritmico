/* modules/superscalper/superscalper.js — "Prediction" (nombre de cara al usuario).
   El archivo NO se renombra (la carpeta queda como superscalper), igual que "VWAP Pro"
   vive en modules/institutional/ y "Footprint" en modules/footprint/.

   Servicio de Analysis. Reemplaza al antiguo Relative Rotation en el MISMO módulo,
   conservando el chrome y la arquitectura del resto (barra superior idéntica, selector de
   moneda, temporalidades, barra de dibujo lateral, órdenes por clic derecho, export con
   marca de agua y ayuda). La vista es una gráfica de VELAS con el indicador encima.

   INDICADOR: dos capas sobre la gráfica de velas.
     A) Ribbon de medias GMMA (Daryl Guppy): 12 EMAs (6 cortas + 6 largas) que convergen en
        lateral y se abren en tendencia. El color sigue la tendencia actual y emite señal
        LONG/SHORT solo en el giro confirmado (banda de histéresis sobre ATR contra el ruido),
        en tiempo real al cierre, nunca pintada hacia atrás.
     B) Zonas de Order Block (concepto de BigBeluga): cajas de demanda (verde) y oferta
        (roja) a partir de pivotes con volumen y desplazamiento ATR(100); se extienden a la
        derecha y se retiran al invalidarse. Implementación propia en JavaScript desde la
        especificación funcional (no se copia el Pine original).
   Las zonas y señales son INFERENCIAS del precio y el volumen, no órdenes institucionales
   verificadas ni garantía de resultado. Es información, no consejo.

   Datos: solo Binance SPOT (klines OHLCV + stream), regla de CLAUDE.md. Default 1H. */

import { montarBarra } from '../../assets/js/niveles/barra.js?v=82';
import { PARES, pintarIcono } from '../../assets/js/niveles/config.js?v=2';
import { abrirSelectorPares } from '../../assets/js/niveles/selector-pares.js?v=12';   // selector de monedas compartido (el de Liquidity Pools)
import { N } from '../../assets/js/niveles/estado.js?v=1';
import { cargarDib } from '../../assets/js/niveles/dibujo.js?v=35';
import { montarCapaCanvas } from '../indicadores/capa.js?v=22';
import { montarAjustes, pintarVela, pintarGrid, colVela, cerrarVelas, tipoCanvas } from '../../assets/js/ajustes-grafica.js?v=6';
import { botonTipo, crearReplay, velasConReplay } from '../../assets/js/velas-replay.js?v=13';   // tipo de vela + replay (los mismos de Chart)   // ⚙ ajustes compartidos: velas reales Y proyectadas, cuadricula, cursor
import { fmtPrecio as fmtPrecioU, pintarEjePrecio } from '../../assets/js/precio.js?v=3';   // formato de precio y eje UNIFORMES de la plataforma
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';   // botón ES / EN del aviso

const WEB = 'decfreedom.com';
const LOGO = new URL('../../assets/img/cco-marca.png', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;
const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
let _par = 'BTC';

const M = {
  tf: '1h', velas: [], precio: 0, dispC: null,        // DEFAULT 1H; dispC = cierre suavizado (easing)
  pred: null, estr: null, escena: null, predAlpha: 0, // predicciones por escenario + estructura + escenario activo
  ancho: window.innerWidth < 760 ? 56 : 84, desplaz: 0, zoomY: 1, offsetY: 0,
  _geo: null, _cursor: null, cargando: true, error: null
};
const FUT = 0.38;                                     // fracción derecha del gráfico reservada a la proyección futura
const COL = { gold: '232,184,75' };   // dorado de marca. El verde/rojo de las velas proyectadas es el MISMO de las reales: colVela() (Ajustes de grafica)
// Temporalidades (las normales); el indicador se calcula sobre la elegida. Default 1H.
const SS_TFS = [
  { id: '1s', n: '1s', sec: 1 }, { id: '5s', n: '5s', sec: 5 }, { id: '15s', n: '15s', sec: 15 }, { id: '30s', n: '30s', sec: 30 },
  { id: '1m', n: '1m' }, { id: '5m', n: '5m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' },
  { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '4h', n: '4H' }, { id: '1d', n: '1D' }
];
const tfDef = (id) => SS_TFS.find((t) => t.id === id) || SS_TFS.find((t) => t.id === '1h');
function agregar(velas, sec) {
  const out = []; let cur = null;
  for (const v of velas) { const bt = Math.floor(v.t / sec) * sec;
    if (!cur || cur.t !== bt) { if (cur) out.push(cur); cur = { t: bt, o: v.o, h: v.h, l: v.l, c: v.c, v: v.v }; }
    else { if (v.h > cur.h) cur.h = v.h; if (v.l < cur.l) cur.l = v.l; cur.c = v.c; cur.v += v.v; } }
  if (cur) out.push(cur); return out;
}
async function traerVelasTF(simbolo, tf) {
  const d = tfDef(tf);
  if (d.sec && d.sec > 1) { const base = await traerVelas(simbolo, '1s', 1000); return agregar(base, d.sec); }
  return traerVelas(simbolo, tf, 800);
}
const streamTF = () => { const d = tfDef(M.tf); return (d.sec && d.sec > 1) ? '1s' : M.tf; };
let _barra = null, _od = null, _zonasOd = null, _reloj = null, _pulso = null;

/* ── Datos: klines OHLCV de Binance con respaldo de hosts ── */
const HOSTS = ['https://api.binance.com', 'https://data-api.binance.vision', 'https://api-gcp.binance.com', 'https://api1.binance.com'];
let _host = 0;
async function rzFetch(path) {
  const orden = [_host, ...HOSTS.map((_, i) => i).filter((i) => i !== _host)];
  let err;
  for (const i of orden) {
    try { const ctl = new AbortController(); const to = setTimeout(() => ctl.abort(), 5000); const r = await fetch(HOSTS[i] + path, { signal: ctl.signal }); clearTimeout(to); if (r.ok) { _host = i; return r; } err = new Error('HTTP ' + r.status); }
    catch (e) { err = e; }
  }
  throw err || new Error('sin datos');
}
async function traerVelas(simbolo, tf, n = 800) {
  const r = await rzFetch(`/api/v3/klines?symbol=${simbolo}&interval=${tf}&limit=${n}`);
  const j = await r.json();
  return j.map((x) => { const o = +x[1], c = +x[4]; let h = +x[2], l = +x[3]; const base = c || o || 1;   // sanea datos corruptos: ninguna mecha absurda entra al histórico
    if (!(h > 0) || h > base * 3) h = Math.max(o, c); if (!(l > 0) || l < base / 3) l = Math.min(o, c);
    return { t: Math.floor(x[0] / 1000), o, h, l, c, v: (+x[7] || +x[5] || 0) }; });
}
let _ssStream = null, _ssStreamKey = '';
function streamVelasRz(simbolo, tf, onK) {
  const url = `wss://stream.binance.com:9443/ws/${String(simbolo).toLowerCase()}@kline_${tf}`;
  let ws = null, cerrado = false, tmr = null;
  const abrir = () => {
    if (cerrado) return;
    try { ws = new WebSocket(url); } catch (_) { tmr = setTimeout(abrir, 2500); return; }
    ws.onmessage = (ev) => { if (cerrado) return; try { const d = JSON.parse(ev.data); if (d && d.k) onK(d.k); } catch (_) {} };   // ignora frames rezagados tras cerrar
    ws.onclose = () => { if (!cerrado) { clearTimeout(tmr); tmr = setTimeout(abrir, 2500); } };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
  };
  abrir();
  return { cerrar: () => { cerrado = true; clearTimeout(tmr); try { if (ws) ws.close(); } catch (_) {} } };
}
function conectarStreamRz() {
  const p = PARES.find((x) => x.id === _par) || {};
  if (!p.s) return;
  const stf = streamTF(), key = p.s + '|' + stf;
  if (_ssStreamKey === key && _ssStream) return;
  if (_ssStream) { try { _ssStream.cerrar(); } catch (_) {} _ssStream = null; }
  _ssStreamKey = key;
  try { _ssStream = streamVelasRz(p.s, stf, onKlineRz); } catch (_) { _ssStream = null; }
}
function onKlineRz(k) {
  if (!k || !M.velas || !M.velas.length) return; if (M._rep && M._rep.tick()) return;   // replay activo: el stream no pinta
  const curS = (PARES.find((x) => x.id === _par) || {}).s;                  // ignora ticks rezagados de OTRA moneda (causa de la vela gigante al cambiar de par)
  if (k.s && curS && String(k.s).toUpperCase() !== String(curS).toUpperCase()) return;
  const raw = { t: Math.floor(k.t / 1000), o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: (+k.q || +k.v || 0) };
  if (!(raw.c > 0)) return;
  const d = tfDef(M.tf), sec = (d.sec && d.sec > 1) ? d.sec : 0;
  const last = M.velas[M.velas.length - 1];
  const ref = last ? last.c : raw.c;                                        // descarta un tick absurdo (dato corrupto / fuga de otra moneda): nunca aplasta la escala
  if (ref > 0 && (raw.c > ref * 3 || raw.c < ref / 3)) return;
  if (raw.h > raw.c * 2.5) raw.h = Math.max(raw.o, raw.c);
  if (raw.l > 0 && raw.l < raw.c / 2.5) raw.l = Math.min(raw.o, raw.c);
  let nueva = false;
  if (sec) {
    const bt = Math.floor(raw.t / sec) * sec;
    if (last && last.t === bt) { if (raw.h > last.h) last.h = raw.h; if (raw.l < last.l) last.l = raw.l; last.c = raw.c; last.v += 0; M.precio = raw.c; }
    else if (!last || bt > last.t) { M.velas.push({ t: bt, o: raw.o, h: raw.h, l: raw.l, c: raw.c, v: raw.v }); M.precio = raw.c; nueva = true; }
    else return;
  } else {
    if (raw.t === last.t) M.velas[M.velas.length - 1] = raw;
    else if (raw.t > last.t) { M.velas.push(raw); nueva = true; }
    else return;
    M.precio = raw.c;
  }
  if (nueva) { if (M.velas.length > 1500) M.velas.shift(); recalcPred(); if (M._capa) try { M._capa.recalc(); } catch (_) {} }   // recalcula el modelo (y los indicadores) al CERRAR una vela
}

const fmt = (p) => (p > 0 ? fmtPrecioU(p) : '—');   // regla única de decimales (assets/js/precio.js)
function fmtFecha(tsSec) {
  const d = new Date(tsSec * 1000);
  if (tfDef(M.tf).sec) return d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  const intradia = ['1m', '5m', '15m', '30m', '1h', '2h', '4h'].includes(M.tf);
  return intradia ? d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

/* ══════════════════ MOTOR: Sistema de Probabilidad (árbol de realidades) ══════════════════ */
function smaEn(arr, n, i) { if (i < n - 1) return null; let s = 0; for (let j = i - n + 1; j <= i; j++) s += arr[j]; return s / n; }
function calcATR(velas, n) {   // ATR(n) de Wilder (RMA del True Range)
  const tr = [], atr = new Array(velas.length).fill(null);
  for (let i = 0; i < velas.length; i++) { const h = velas[i].h, l = velas[i].l, pc = i ? velas[i - 1].c : velas[i].o; tr.push(Math.max(h - l, Math.abs(h - pc), Math.abs(l - pc))); }
  let prev = null;
  for (let i = 0; i < velas.length; i++) { if (i < n - 1) continue; if (i === n - 1) { let s = 0; for (let j = 0; j < n; j++) s += tr[j]; prev = s / n; } else prev = (prev * (n - 1) + tr[i]) / n; atr[i] = prev; }
  return atr;
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
function hashId(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function regPend(cl, L) {   // pendiente de regresión lineal (precio por vela) sobre las últimas L
  const n = Math.min(L, cl.length); if (n < 3) return 0; const a = cl.slice(-n);
  let sx = 0, sy = 0, sxy = 0, sxx = 0; for (let i = 0; i < n; i++) { sx += i; sy += a[i]; sxy += i * a[i]; sxx += i * i; }
  const d = n * sxx - sx * sx; return d ? (n * sxy - sx * sy) / d : 0;
}
function rsiEn(velas, n) {   // RSI(n) clásico
  const L = velas.length; if (L < n + 1) return 50; let g = 0, p = 0;
  for (let i = L - n; i < L; i++) { const d = velas[i].c - velas[i - 1].c; if (d >= 0) g += d; else p -= d; }
  const rs = p === 0 ? 100 : g / p; return 100 - 100 / (1 + rs);
}
function nivelesEn(velas, atr) {   // ANALIZADOR 4: soportes/resistencias (pivotes agrupados)
  const n = velas.length, sw = 3, piv = [];
  for (let i = sw; i < n - sw; i++) { let hi = true, lo = true;
    for (let j = i - sw; j <= i + sw; j++) { if (j === i) continue; if (velas[j].h >= velas[i].h) hi = false; if (velas[j].l <= velas[i].l) lo = false; }
    if (hi) piv.push({ p: velas[i].h, i }); if (lo) piv.push({ p: velas[i].l, i }); }
  const a = atr[n - 1] || velas[n - 1].c * 0.004; piv.sort((x, y) => x.p - y.p); const cl = [];
  for (const pv of piv) { const last = cl[cl.length - 1]; if (last && Math.abs(pv.p - last.p) < a * 0.6) { last.p = (last.p * last.w + pv.p) / (last.w + 1); last.w++; last.i = Math.max(last.i, pv.i); } else cl.push({ p: pv.p, w: 1, i: pv.i }); }
  return cl;
}
function ultimoImpulso(velas) {   // ANALIZADOR 5: último tramo (swing a swing)
  const n = velas.length, look = Math.min(n, 60); let hi = -Infinity, lo = Infinity, hiI = n - 1, loI = n - 1;
  for (let i = n - look; i < n; i++) { if (velas[i].h > hi) { hi = velas[i].h; hiI = i; } if (velas[i].l < lo) { lo = velas[i].l; loI = i; } }
  const dir = hiI >= loI ? 1 : -1; return { dir, hi, lo, magAbs: Math.abs(hi - lo) || velas[n - 1].c * 0.01 };
}
/* Reúne los 5 analizadores en un estado medible del mercado. */
/* ── ANÁLISIS ESTRUCTURAL: pivotes, niveles con memoria de reacción (cuánto reaccionó el
   precio ahí = combustible), tendencia, último impulso, rango actual y día de la semana.
   Es la base de las rutas: NO se dibujan soportes/resistencias, se usan como lógica. ── */
function nivelAlto(p, niv, a) { for (const L of niv) if (L.p > p + a * 0.4) return L; return null; }       // menor nivel por encima
function nivelBajo(p, niv, a) { for (let i = niv.length - 1; i >= 0; i--) if (niv[i].p < p - a * 0.4) return niv[i]; return null; }  // mayor nivel por debajo
function reaccionEn(p, niv, a) { let best = 0; for (const L of niv) if (Math.abs(L.p - p) < a * 0.9) best = Math.max(best, L.react); return best; }
function snap(p, niv, a) { for (const L of niv) if (Math.abs(L.p - p) < a * 0.7) return L.p; return p; }     // ajusta a un nivel cercano del pasado
function analizarEstructura(velas) {
  const n = velas.length, px = velas[n - 1].c, atr = calcATR(velas, 14), a = atr[n - 1] || px * 0.004, cl = velas.map((v) => v.c);
  const trend = clamp((regPend(cl, 50) * 0.6 + regPend(cl, 150) * 0.4) / (a * 0.12), -1, 1);
  const r = rsiEn(velas, 14), exUp = clamp((r - 55) / 35, 0, 1), exDn = clamp((45 - r) / 35, 0, 1);
  const vols = velas.map((v) => v.v), vMean = smaEn(vols, 20, n - 1) || vols[n - 1] || 1, volRel = vMean > 0 ? vols[n - 1] / vMean : 1;
  let aMean = 0, cnt = 0; for (let i = Math.max(0, n - 50); i < n; i++) if (atr[i]) { aMean += atr[i]; cnt++; } aMean = cnt ? aMean / cnt : a;
  const rango = clamp(1 - a / (aMean * 1.1), 0, 1);
  const look = Math.min(n, 170), sw = 3, piv = [];                          // pivotes (swings) del histórico reciente
  for (let i = n - look + sw; i < n - sw; i++) { let hi = true, lo = true;
    for (let j = i - sw; j <= i + sw; j++) { if (j === i) continue; if (velas[j].h >= velas[i].h) hi = false; if (velas[j].l <= velas[i].l) lo = false; }
    if (hi) piv.push({ i, p: velas[i].h, t: 'H' }); if (lo) piv.push({ i, p: velas[i].l, t: 'L' }); }
  piv.sort((x, y) => x.i - y.i);
  for (let k = 0; k < piv.length; k++) { let nx = null; for (let j = k + 1; j < piv.length; j++) if (piv[j].t !== piv[k].t) { nx = piv[j]; break; } piv[k].react = nx ? Math.abs(nx.p - piv[k].p) : a * 2; }
  const niv = []; for (const pv of piv.slice().sort((x, y) => x.p - y.p)) { const L = niv[niv.length - 1];  // agrupa niveles cercanos, guarda la reacción máxima
    if (L && Math.abs(pv.p - L.p) < a * 0.6) { L.p = (L.p * L.w + pv.p) / (L.w + 1); L.w++; L.react = Math.max(L.react, pv.react); } else niv.push({ p: pv.p, w: 1, react: pv.react }); }
  niv.sort((x, y) => x.p - y.p);
  let imp = { from: px, to: px, mag: a * 4, dir: trend >= 0 ? 1 : -1 };
  if (piv.length >= 2) { const b = piv[piv.length - 1], aa = piv[piv.length - 2]; imp = { from: aa.p, to: b.p, mag: Math.abs(b.p - aa.p) || a * 4, dir: b.p >= aa.p ? 1 : -1 }; }
  const dow = new Date(velas[n - 1].t * 1000).getUTCDay();
  // textura real de las velas, para que la proyección tenga el MISMO tamaño y carácter
  let mv = 0, mb = 0, mw = 0, cc = 0; for (let i = Math.max(1, n - 40); i < n; i++) { const v = velas[i]; mv += Math.abs(v.c - velas[i - 1].c); mb += Math.abs(v.c - v.o); mw += Math.max(0, (v.h - v.l) - Math.abs(v.c - v.o)); cc++; }
  const paso1 = cc ? mv / cc : a * 0.5, cuerpo1 = cc ? mb / cc : a * 0.5, mecha1 = cc ? mw / cc : a * 0.3;
  return { px, a, trend, r, exUp, exDn, volRel, rango, niv, imp, sup0: nivelBajo(px, niv, a), res0: nivelAlto(px, niv, a), dow, finde: dow === 6 || dow === 0, paso1, cuerpo1, mecha1, n };
}

/* ── RUTAS PREDICHAS. Un escenario = waypoints con lógica estructural + velas sólidas
   orgánicas. Combustible remanente: al revisitar una zona de reacción fuerte, rebota pero
   MODERADO (la mitad), no idéntico. Respeta la próxima barrera y los niveles de la izquierda. ── */
function waypointsEscena(E, tipo) {
  const a = E.a, px = E.px, niv = E.niv, wp = [{ p: px, k: 'ini' }]; let cur = px;
  const impBase = clamp(E.imp.mag, a * 3, a * 9);
  const topNext = (p) => { const L = nivelAlto(p, niv, a); return L ? L.p : p + impBase * 0.7; };
  const botNext = (p) => { const L = nivelBajo(p, niv, a); return L ? L.p : p - impBase * 0.7; };
  if (tipo === 'bull') {                                  // alcista: impulso y retroceso ~50%, máximos y mínimos crecientes
    for (let leg = 0; leg < 6; leg++) {
      let res = topNext(cur); if (res - cur < a * 1.2) res = cur + impBase * (0.82 - 0.08 * leg);
      wp.push({ p: res, k: 'imp' });
      let retr = Math.max(snap(res - 0.5 * (res - cur), niv, a), cur + 0.14 * (res - cur));
      wp.push({ p: retr, k: 'retr' }); cur = retr; if (res > px + impBase * 2.6) break; }
  } else if (tipo === 'bear') {                           // bajista: caídas con rebotes decrecientes (combustible remanente)
    for (let leg = 0; leg < 6; leg++) {
      let sup = botNext(cur); if (cur - sup < a * 1.2) sup = cur - impBase * (0.82 - 0.08 * leg);
      wp.push({ p: sup, k: 'imp' });
      const imp = cur - sup, react = reaccionEn(sup, niv, a), bounce = Math.min(react ? react * 0.5 : imp * 0.5, imp * 0.6);
      let bt = Math.min(snap(sup + bounce, niv, a), cur - 0.14 * imp);
      wp.push({ p: bt, k: 'bounce' }); cur = bt; if (sup < px - impBase * 2.6) break; }
  } else if (tipo === 'range') {                          // lateral: oscilación orgánica entre soporte y resistencia
    const hi = E.res0 ? E.res0.p : px + a * 2.2, lo = E.sup0 ? E.sup0.p : px - a * 2.2; let up = px < (hi + lo) / 2;
    for (let leg = 0; leg < 7; leg++) { wp.push({ p: up ? hi : lo, k: 'osc' }); up = !up; }
  } else {                                                // reversal: ruptura + retesteo (suelo pasa a techo) + nueva tendencia
    if (E.trend >= 0) { const brk = E.sup0 ? E.sup0.p : px - impBase * 0.6;
      wp.push({ p: brk - a * 1.6, k: 'break' }); wp.push({ p: brk - a * 0.2, k: 'retest' }); cur = brk - a * 0.2;
      for (let leg = 0; leg < 4; leg++) { let sup = botNext(cur); if (cur - sup < a * 1.2) sup = cur - impBase * (0.7 - 0.08 * leg); wp.push({ p: sup, k: 'imp' }); const imp = cur - sup; const bt = Math.min(snap(sup + imp * 0.45, niv, a), cur - 0.14 * imp); wp.push({ p: bt, k: 'bounce' }); cur = bt; } }
    else { const brk = E.res0 ? E.res0.p : px + impBase * 0.6;
      wp.push({ p: brk + a * 1.6, k: 'break' }); wp.push({ p: brk + a * 0.2, k: 'retest' }); cur = brk + a * 0.2;
      for (let leg = 0; leg < 4; leg++) { let res = topNext(cur); if (res - cur < a * 1.2) res = cur + impBase * (0.7 - 0.08 * leg); wp.push({ p: res, k: 'imp' }); const imp = res - cur; const rt = Math.max(snap(res - imp * 0.45, niv, a), cur + 0.14 * imp); wp.push({ p: rt, k: 'retr' }); cur = rt; } }
  }
  return wp;
}
function velasRuta(wp, E, seed) {
  const R = rng(seed), vel = [], a = E.a, paso1 = Math.max(E.paso1 || a * 0.5, a * 0.2), mecha1 = Math.max(E.mecha1 || a * 0.3, a * 0.1), H = 46;
  let tot = 0; const d = []; for (let k = 0; k < wp.length - 1; k++) { const dd = Math.abs(wp[k + 1].p - wp[k].p); d.push(dd); tot += dd; } tot = tot || 1;
  let prevC = wp[0].p, dirPrev = 1;
  for (let k = 0; k < wp.length - 1; k++) { const p1 = wp[k + 1].p, legDir = Math.sign(p1 - prevC) || 1, nc = clamp(Math.round(H * d[k] / tot), 3, 15), ultimoLeg = k === wp.length - 2;
    for (let i = 1; i <= nc; i++) {
      const rem = p1 - prevC, pull = rem / (nc - i + 1);
      const mom = dirPrev * paso1 * 0.3 * (R() < 0.68 ? 1 : -0.5);                       // momento: persiste la dirección, con retrocesos
      let step = i === nc ? rem : pull * (0.7 + R() * 0.7) + mom + (R() - 0.5) * paso1 * 0.95;   // caminata orgánica, ruido del tamaño real
      step = clamp(step, -paso1 * 3.5, paso1 * 3.5);
      const o = prevC, c = o + step; dirPrev = Math.sign(c - o) || dirPrev;
      const base = Math.max(o, c), bot = Math.min(o, c);
      let up = mecha1 * (0.35 + R() * 0.9), dn = mecha1 * (0.35 + R() * 0.9);
      if (i === nc && !ultimoLeg) { if (legDir > 0) up += mecha1 * (1.2 + R() * 1.6); else dn += mecha1 * (1.2 + R() * 1.6); }   // mecha de rechazo en el giro
      vel.push({ o, h: base + up, l: bot - dn, c }); prevC = c;
    } }
  let lo = Infinity, hi = -Infinity; for (const v of vel) { if (v.h > hi) hi = v.h; if (v.l < lo) lo = v.l; }
  return { velas: vel, lo, hi, fin: prevC };
}
function probsEscenas(E) {
  const up = clamp(E.trend, 0, 1), dn = clamp(-E.trend, 0, 1);
  const w = { bull: 0.14 + 0.6 * up + 0.12 * E.exDn, bear: 0.14 + 0.6 * dn + 0.12 * E.exUp, range: 0.12 + 0.6 * E.rango + (E.finde ? 0.22 : 0) + 0.12 * (1 - Math.abs(E.trend)) };
  const s = w.bull + w.bear + w.range || 1; return { bull: w.bull / s, bear: w.bear / s, range: w.range / s };
}
/* ── PROYECCIÓN FRACTAL: en vez de inventar velas, se busca en el histórico del propio activo
   un tramo REAL que encaje con el escenario (sube, baja o lateral) y se proyecta desde el precio
   actual, escalado a la volatilidad de ahora. El movimiento es orgánico porque es real. ── */
function mejorSegmento(velas, tipo, H) {
  const L = velas.length; if (L < H + 30) return -1;
  let best = -1, bestSc = -Infinity;
  for (let s = 8; s <= L - H - 3; s++) {
    const o0 = velas[s].o, net = velas[s + H - 1].c - o0; let path = 0, mx = -Infinity, mn = Infinity;
    for (let k = s; k < s + H; k++) { if (k > s) path += Math.abs(velas[k].c - velas[k - 1].c); if (velas[k].h > mx) mx = velas[k].h; if (velas[k].l < mn) mn = velas[k].l; }
    const span = (mx - mn) || 1, ef = net / (path || 1);                        // eficiencia: tendencia limpia vs ruido
    let sc;
    if (tipo === 'bull') sc = (net / span) + ef * 0.6;                          // net arriba y direccional
    else if (tipo === 'bear') sc = (-net / span) + (-ef) * 0.6;
    else sc = (path / span) * 0.5 - Math.abs(net) / span * 1.6;                 // oscila mucho, net casi cero
    sc += (s / L) * 0.05;                                                       // leve preferencia por lo más reciente
    if (sc > bestSc) { bestSc = sc; best = s; }
  }
  return best;
}
function rutaFractal(E, velas, tipo) {
  const H = 42, s = mejorSegmento(velas, tipo, H); if (s < 0) return null;
  const o0 = velas[s].o, px = E.px; let segR = 0; for (let k = s; k < s + H; k++) segR += (velas[k].h - velas[k].l); segR = (segR / H) || E.a;
  const scale = clamp(E.a / segR, 0.55, 2.2);                                   // ajusta la amplitud a la volatilidad actual
  const vel = []; for (let k = 0; k < H; k++) { const r = velas[s + k];
    vel.push({ o: px + (r.o - o0) * scale, h: px + (r.h - o0) * scale, l: px + (r.l - o0) * scale, c: px + (r.c - o0) * scale }); }
  vel[0].o = px;                                                               // pegada exacta al precio actual
  let lo = Infinity, hi = -Infinity; for (const v of vel) { if (v.h > hi) hi = v.h; if (v.l < lo) lo = v.l; }
  return { velas: vel, lo, hi, fin: vel[vel.length - 1].c };
}
/* ── PROYECCIÓN ESTRUCTURAL: el camino se arma en tramos (legs) según los NIVELES reales de
   esta gráfica (oscila, va a la próxima barrera, lateraliza, rompe, retrocede = techo a suelo,
   sigue a la siguiente), con duraciones variables (no copy pega); y cada tramo se RELLENA con
   una ventana REAL del histórico remapeada a su sitio, para que la vela sea orgánica. ── */
function nivelesArr(E) {
  const px = E.px, a = E.a;
  return { res: E.niv.filter((l) => l.p > px + 0.3 * a).sort((x, y) => x.p - y.p).map((l) => l.p),
    sup: E.niv.filter((l) => l.p < px - 0.3 * a).sort((x, y) => y.p - x.p).map((l) => l.p) };
}
function construirLegs(E, tipo, R) {
  const px = E.px, a = E.a, { res, sup } = nivelesArr(E), legs = [], H = 46; let budget = H;
  const ri = (lo, hi) => lo + Math.floor(R() * (hi - lo + 1));
  if (tipo === 'range') {                                   // lateral NATURAL: swings de alcance VARIABLE dentro de la caja, con ventanas reales direccionales (no oscilación de caja completa, nada de alfiletero)
    let ir = 0, is = 0, hi = res[ir], lo = sup[is];
    while (hi != null && hi - px < 1.3 * a && ir + 1 < res.length) hi = res[++ir];
    while (lo != null && px - lo < 1.3 * a && is + 1 < sup.length) lo = sup[++is];
    if (hi == null || hi - px < 1.3 * a) hi = px + (1.5 + R() * 0.8) * a;
    if (lo == null || px - lo < 1.3 * a) lo = px - (1.5 + R() * 0.8) * a;
    const mid = (lo + hi) / 2, half = (hi - lo) / 2; let side = px >= mid ? -1 : 1, b = H;
    while (b > 5) { const nn = ri(7, 13), reach = 0.45 + R() * 0.5;   // cada swing llega a una fracción distinta (0.45..0.95) del semirango: respira como el precio, no golpea el borde cada vez
      let to = clamp(mid + side * half * reach, lo + 0.1 * a, hi - 0.1 * a);
      legs.push({ tipo: 'imp', to, n: Math.min(nn, b) }); b -= nn; side = -side; }
    return legs;
  }
  const up = tipo === 'bull', dir = up ? 1 : -1, niv = up ? res : sup;
  const accN = ri(3, 6); legs.push({ tipo: 'osc', lo: px - (up ? 0.45 : 0.55) * a, hi: px + (up ? 0.55 : 0.45) * a, n: accN }); budget -= accN;
  let cur = px + dir * 0.2 * a, idx = 0;
  while (budget > 9) {
    const target = idx < niv.length ? niv[idx] : cur + dir * (1.5 + R() * 1.2) * a;      // próxima barrera o sintetizada
    const impN = clamp(Math.round(Math.abs(target - cur) / (a * 0.7)), 4, 14);   // más velas por impulso en TF alto: progresión real, no una vela larga ni escalera
    legs.push({ tipo: 'imp', to: target - dir * 0.1 * a, n: impN }); budget -= impN; cur = target - dir * 0.1 * a; if (budget <= 6) break;
    const extra = reaccionEn(target, E.niv, a) > a * 4 ? 0.5 : 0, amp = (0.5 + R() * 0.6 + extra) * a, oscN = ri(4, 8);   // lateraliza en la barrera (más fuerte si reaccionó fuerte)
    legs.push({ tipo: 'osc', lo: up ? target - amp : target - 0.1 * a, hi: up ? target + 0.1 * a : target + amp, n: oscN }); budget -= oscN; if (budget <= 6) break;
    const brkN = ri(2, 4); legs.push({ tipo: 'imp', to: target + dir * (0.4 + R() * 0.6) * a, n: brkN }); budget -= brkN; cur = target + dir * (0.5) * a; if (budget <= 6) break;   // rompe la barrera
    const reN = ri(3, 6); legs.push({ tipo: 'imp', to: target + dir * (0.05 + R() * 0.25) * a, n: reN }); budget -= reN; cur = target + dir * 0.15 * a; idx++;   // retrocede: barrera rota pasa a soporte/techo
  }
  return legs;
}
function ocupada(usadas, s, n) { if (!usadas) return false; for (let k = s - 2; k < s + n + 2; k++) if (usadas.has(k)) return true; return false; }   // evita reutilizar (ni solapar) una ventana ya usada
function marcar(usadas, s, n) { if (!usadas) return; for (let k = s; k < s + n; k++) usadas.add(k); }
function ventanaImp(velas, n, dir, mag, a, R, usadas) {
  const L = velas.length; if (L < n + 8) return -1;
  for (let pase = 0; pase < 2; pase++) { const chk = pase === 0 ? usadas : null, c = [];   // pase 2: ignora las ya usadas antes que caer al relleno sintético (escalera)
    for (let s = 5; s <= L - n - 2; s++) { if (ocupada(chk, s, n)) continue; const net = velas[s + n - 1].c - velas[s].o; if (net === 0) continue;
      const mis = Math.sign(net) !== dir ? 0.7 : 0;   // admite ventanas en dirección opuesta (se remapean en espejo, textura real) pero priorizando la correcta
      c.push({ s, sc: -Math.abs(Math.abs(net) - mag) / a - mis + (s / L) * 0.1 }); }
    if (c.length) { c.sort((x, y) => y.sc - x.sc); const top = c.slice(0, Math.min(8, c.length)); const pick = top[Math.floor(R() * top.length)].s; marcar(usadas, pick, n); return pick; } }
  return -1;
}
function ventanaOsc(velas, n, a, R, usadas) {
  const L = velas.length; if (L < n + 8) return -1;
  for (let pase = 0; pase < 2; pase++) { const chk = pase === 0 ? usadas : null, c = [];
    for (let s = 5; s <= L - n - 2; s++) { if (ocupada(chk, s, n)) continue; const net = Math.abs(velas[s + n - 1].c - velas[s].o); let hi = -1e18, lo = 1e18; for (let k = s; k < s + n; k++) { if (velas[k].h > hi) hi = velas[k].h; if (velas[k].l < lo) lo = velas[k].l; } const span = hi - lo; if (span <= 0) continue; c.push({ s, sc: (span / a) * 0.25 - (net / a) * 1.2 }); }
    if (c.length) { c.sort((x, y) => y.sc - x.sc); const top = c.slice(0, Math.min(8, c.length)); const pick = top[Math.floor(R() * top.length)].s; marcar(usadas, pick, n); return pick; } }
  return -1;
}
function remapImp(velas, s, n, p0, p1) {
  const w0 = velas[s].o, net = (velas[s + n - 1].c - w0) || (p1 - p0) || 1;
  let k = (p1 - p0) / net; const ak = Math.abs(k) || 1; if (ak < 0.12) k *= 0.12 / ak; else if (ak > 3.2) k *= 3.2 / ak;   // escala acotada: remapear no puede inventar una vela gigante
  const out = [];
  for (let i = 0; i < n; i++) { const r = velas[s + i], o = p0 + (r.o - w0) * k, c = p0 + (r.c - w0) * k, h = p0 + (r.h - w0) * k, l = p0 + (r.l - w0) * k; out.push({ o, c, h: Math.max(o, c, h, l), l: Math.min(o, c, h, l) }); }
  return out;
}
function remapOsc(velas, s, n, lo, hi) {
  let wlo = 1e18, whi = -1e18; for (let k = s; k < s + n; k++) { if (velas[k].h > whi) whi = velas[k].h; if (velas[k].l < wlo) wlo = velas[k].l; }
  let sc = (hi - lo) / ((whi - wlo) || 1); if (sc < 0.2) sc = 0.2; else if (sc > 3) sc = 3;   // escala acotada
  const out = []; for (let i = 0; i < n; i++) { const r = velas[s + i], o = lo + (r.o - wlo) * sc, c = lo + (r.c - wlo) * sc, h = lo + (r.h - wlo) * sc, l = lo + (r.l - wlo) * sc; out.push({ o, c, h: Math.max(o, c, h, l), l: Math.min(o, c, h, l) }); }
  return out;
}
function rutaEstructural(E, velas, tipo) {
  if (velas.length < 70) return null;
  const R = rng(hashId('E' + tipo + E.n + Math.round(E.px))), legs = construirLegs(E, tipo, R); if (!legs.length) return null;
  const a = E.a, seq = [], usadas = new Set(); let prevTo = E.px;   // cada tramo toma una ventana REAL distinta: ningún escenario repite el mismo conjunto de velas
  for (const leg of legs) {
    let seg;
    if (leg.tipo === 'imp') { const p0 = prevTo, p1 = leg.to, dir = Math.sign(p1 - p0) || 1, s = ventanaImp(velas, leg.n, dir, Math.abs(p1 - p0), a, R, usadas);
      seg = s >= 0 ? remapImp(velas, s, leg.n, p0, p1) : lineal(p0, p1, leg.n, a, R); prevTo = p1; }
    else { const s = ventanaOsc(velas, leg.n, a, R, usadas); seg = s >= 0 ? remapOsc(velas, s, leg.n, leg.lo, leg.hi) : oscil(leg.lo, leg.hi, leg.n, R); prevTo = seg[seg.length - 1].c; }
    for (const v of seg) seq.push({ dc: v.c - v.o, uw: Math.max(0, v.h - Math.max(v.o, v.c)), lw: Math.max(0, Math.min(v.o, v.c) - v.l) });
  }
  const out = []; let prevC = E.px, capV = a * 3.2;           // encadena las aperturas al cierre anterior: continuidad orgánica pegada al precio; cuerpo y mechas acotados por si una ventana trae un salto extremo
  for (const q of seq) { const o = prevC, c = o + clamp(q.dc, -capV, capV); out.push({ o, h: Math.max(o, c) + Math.min(q.uw, capV * 0.6), l: Math.min(o, c) - Math.min(q.lw, capV * 0.6), c }); prevC = c; }
  if (out.length) out[0].o = E.px;
  let lo = Infinity, hi = -Infinity; for (const v of out) { if (v.h > hi) hi = v.h; if (v.l < lo) lo = v.l; }
  return { velas: out, lo, hi, fin: prevC };
}
function lineal(p0, p1, n, a, R) { const out = []; let c = p0; for (let i = 1; i <= n; i++) { const cc = p0 + (p1 - p0) * (i / n) + (R() - 0.5) * a * 0.3, o = c; out.push({ o, h: Math.max(o, cc) + a * 0.2 * R(), l: Math.min(o, cc) - a * 0.2 * R(), c: cc }); c = cc; } return out; }
function oscil(lo, hi, n, R) { const out = [], mid = (lo + hi) / 2, amp = (hi - lo) / 2; let c = mid; for (let i = 0; i < n; i++) { const cc = mid + Math.sin(i / n * Math.PI * 2 + R() * 6) * amp * (0.6 + R() * 0.4), o = c; out.push({ o, h: Math.max(o, cc) + amp * 0.15, l: Math.min(o, cc) - amp * 0.15, c: cc }); c = cc; } return out; }
function recalcPred() {
  try {
    const E = analizarEstructura(M.velas); M.estr = E; const probs = probsEscenas(E), rutas = {};
    for (const tipo of ['bull', 'bear', 'range']) { let r = rutaEstructural(E, M.velas, tipo) || rutaFractal(E, M.velas, tipo); if (!r) { const wp = waypointsEscena(E, tipo); r = velasRuta(wp, E, hashId(tipo + E.n)); } rutas[tipo] = { velas: r.velas, lo: r.lo, hi: r.hi, fin: r.fin, prob: probs[tipo] }; }
    M.pred = { rutas, probs, px: E.px };
    if (!M.escena) M.escena = Object.keys(probs).sort((x, y) => probs[y] - probs[x])[0];   // arranca en el más probable
    M.predAlpha = 0; actualizarBotones();
  } catch (_) { M.pred = null; M.estr = null; }
}

/* ══════════════════ APERTURA ══════════════════ */
export async function abrirSuperScalper() {
  estilos();
  const prev = $('ss-overlay'); if (prev) prev.remove();
  M.velas = []; M.pred = null; M.estr = null; M.escena = null; M.predAlpha = 0; M.cargando = true; M.error = null; M.dispC = null;
  const p0 = PARES.find((p) => p.id === _par) || PARES[0]; _par = p0.id;
  const chev = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>';
  const d = document.createElement('div');
  d.id = 'ss-overlay';
  d.innerHTML = `<div class="ss-bg"></div>
    <div class="ss-c">
      <div class="ss-barra">
        <button class="ss-back" id="ss-back" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>Back</button>
        <button class="ss-sel" id="ss-sel"><i class="ss-logo" id="ss-logo" data-cg="${esc(p0.cg || '')}" data-ico="${esc(p0.ico || '')}"></i><b id="ss-par">${esc(_par)}</b><span id="ss-nm">${esc(p0.n || '')}</span>${chev}</button>
        <button class="ss-tfchip" id="ss-tfchip" type="button" title="Timeframe"><b id="ss-tfchip-t">${esc(tfDef(M.tf).n)}</b>${chev}</button>
      <button class="ss-ico" id="ss-tipo" title="Chart type"></button>
      <button class="ss-ico" id="ss-replay" title="Bar replay"></button>
        <div class="ss-px"><div class="ss-px-v" id="ss-px">·</div><div class="ss-hl"><span>H <b id="ss-hi">·</b></span><span>L <b id="ss-lo">·</b></span></div></div>
        <span id="ss-estado" class="ss-estado"></span>
        <div class="ss-der">
          <button class="ss-ico ss-indbtn" id="ss-ind" data-ind title="Indicators">I</button>
          <button class="ss-ico" id="ss-foto" title="Export image"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg></button>
          <button class="ss-ico" id="ss-ayuda" title="How it works"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.2 9.3a2.8 2.8 0 0 1 5.4 1c0 1.8-2.6 2.2-2.6 3.9"/><path d="M12 17.3h.01"/></svg></button>
        </div>
      </div>
      <div class="ss-graf" id="ss-graf">
        <canvas class="ss-cv" id="ss-cv"></canvas>
        <canvas class="ss-cross" id="ss-cross"></canvas>
        <div class="ss-esc" id="ss-esc">
          <button data-e="bull" type="button"><span>Bullish</span> <b>·</b></button>
          <button data-e="bear" type="button"><span>Bearish</span> <b>·</b></button>
          <button data-e="range" type="button"><span>Range</span> <b>·</b></button>
          <button data-e="all" type="button" title="All scenarios at once"><span>All</span></button>
        </div>
        <div class="ss-esperando" id="ss-esperando"><div class="ss-spin"></div><b>Reading the structure…</b><span>Projecting the most probable path of price on the ${esc(tfDef(M.tf).n)} chart.</span></div>
        <img class="ss-marca" id="ss-marca" src="${LOGO}" alt="">
      </div>
    </div>`;
  document.body.appendChild(d);
  d.querySelector('.ss-bg').onclick = cerrar;
  $('ss-back').onclick = cerrar;
  $('ss-sel').onclick = (e) => { e.stopPropagation(); menuPares(); };
  $('ss-ayuda').onclick = ayuda;
  // "How it works" guiado (26 dic): 1ª vez recorrido completo (y al entrar por primera vez tras el disclaimer); despues, la explicacion escrita.
  import(new URL('../../assets/js/tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('../../assets/js/tutor/guias/scalp.js?v=1', import.meta.url).href);
    const vivo = () => !!document.getElementById('ss-cv') && !document.getElementById('ss-disc'); const hb = $('ss-ayuda'); if (!hb) return;
    hb.onclick = async (e) => { if (e) e.stopPropagation(); if (TU.primeraVez('scalp')) await TU.guiar({ id: 'scalp', pasos: G.pasos(), vivo }); else ayuda(); };
    let n = 0; const esp = setInterval(() => { n++; if (!document.getElementById('ss-cv') || n > 600) { clearInterval(esp); return; } const w = document.getElementById('ss-esperando'); if (document.getElementById('ss-disc') || (w && w.style.display !== 'none')) return; clearInterval(esp); TU.autoArrancar({ id: 'scalp', pasos: G.pasos, espera: 2500, vivo }); }, 500);
  }).catch(() => {});
  $('ss-foto').onclick = guardarImagen;
  $('ss-tfchip').onclick = (e) => { e.stopPropagation(); menuTf(); };
  $('ss-esc').querySelectorAll('[data-e]').forEach((b) => b.onclick = () => { M.escena = b.dataset.e; M.predAlpha = 0; actualizarBotones(); dibujar(); });
  ponerLogos();
  cargarVelas();
  clearInterval(_pulso);
  _pulso = setInterval(() => {
    if (!$('ss-cv')) return;
    if (M.precio > 0) { if (M.dispC == null) M.dispC = M.precio; else M.dispC += (M.precio - M.dispC) * 0.22; }   // easing fluido del precio
    if (M.predAlpha < 1) M.predAlpha = Math.min(1, M.predAlpha + 0.06);   // el árbol aparece suave al recalcularse
    dibujar();
  }, 33);
  let _t = null; M._onResize = () => { clearTimeout(_t); _t = setTimeout(() => { if ($('ss-cv')) dibujar(); }, 200); };
  window.addEventListener('resize', M._onResize);
  discOB(false);
}

/* Disclaimer oficial (sello + aceptación obligatoria). Herramienta de análisis, no consejo. */
function discOB(reView) {
  if (!reView) { try { if (localStorage.getItem('ss-disc-mv2') === '1') return; } catch (_) {} }
  const vieja = $('ss-disc'); if (vieja) vieja.remove();
  const es = discEs(false);
  const d = document.createElement('div'); d.id = 'ss-disc'; d.className = 'ss-disc' + (reView ? ' rev' : '');
  if (es) d.innerHTML = `<div class="ss-disc-bg"></div><div class="ss-disc-c">
    ${reView ? '<button class="ss-disc-x" id="ss-disc-x" aria-label="Cerrar">✕</button>' : ''}
    <img class="ss-disc-sello" src="${DISC_IMG}" alt="">
    <h4>Antes de empezar</h4>
    <p>Lo que vas a ver es una <b>proyección basada en la lógica estructural de la gráfica</b>, no una afirmación de lo que va a pasar. En tiempo real lee la continuidad de la estructura del mercado (dónde rebotó el precio, dónde lateralizó, dónde nacieron los impulsos, junto con la tendencia, el impulso y el volumen actuales) y, para el escenario que elijas (alcista, bajista o rango), dibuja el <b>camino más lógico</b> en el que esa estructura podría continuar, como velas que fluyen desde el precio actual, cada una con una probabilidad estimada; el botón All superpone los tres. Las velas proyectadas <b>no son precio real</b>, las probabilidades son estimaciones de un modelo que fallará a menudo, y ningún camino, nivel ni probabilidad es una promesa de movimiento futuro.</p>
    <p>Nada en esta sección es asesoría financiera, de inversión, legal ni fiscal, ni una recomendación de comprar, vender o mantener nada. <b>No garantizamos ningún resultado, ganancia, beneficio ni rendimiento</b> por el uso de este sistema, y ningún comportamiento pasado o proyectado garantiza un resultado futuro. Cada entrada, cada salida y el tamaño de cada operación son tu propia decisión y tu exclusiva responsabilidad. Las herramientas se entregan <b>tal cual</b>, sin garantía de ningún tipo, y los datos de mercado vienen de terceros (Binance) y pueden llegar con retraso, incompletos o inexactos. En la máxima medida que permita la ley, DecFreedom, sus dueños, equipo y afiliados no aceptan responsabilidad por ninguna pérdida o daño derivado del uso de esta sección. Al continuar aceptas este aviso y nuestros Términos y Condiciones.</p>
    ${reView ? '' : '<label class="ss-disc-chk"><input type="checkbox" id="ss-disc-agree"><span>He leído y acepto este aviso y los Términos y Condiciones. Entiendo que esto es una proyección basada en lógica estructural, no una predicción de lo que pasará, que las velas proyectadas no son precio real, que no se garantiza ningún resultado, ganancia ni beneficio, y que uso esta herramienta y opero bajo mi entera responsabilidad.</span></label>'}
    <button class="ss-disc-ok" id="ss-disc-ok"${reView ? '' : ' disabled'}>${reView ? 'Cerrar' : 'Aceptar'}</button></div>`;
  else d.innerHTML = `<div class="ss-disc-bg"></div><div class="ss-disc-c">
    ${reView ? '<button class="ss-disc-x" id="ss-disc-x" aria-label="Close">✕</button>' : ''}
    <img class="ss-disc-sello" src="${DISC_IMG}" alt="">
    <h4>Before you start</h4>
    <p>What you are about to see is a <b>projection based on the structural logic of the chart</b>, not a statement of what will actually happen. In real time it reads the continuity of the market structure, where price bounced, where it ranged, where impulses were born, together with the current trend, momentum and volume, and, for the scenario you choose (bullish, bearish or range), it draws the <b>single most logical path</b> that structure could continue into, as candles that flow from the current price, each with an estimated probability; the All button overlays the three. The projected candles are <b>not real price</b>, the percentages are modelled estimates that will often be wrong, and no path, level or probability is a promise of any future movement.</p>
    <p>Nothing in this section is financial, investment, legal or tax advice, and it is not a recommendation to buy, sell or hold anything. <b>We do not guarantee any result, profit, benefit or performance</b> from the use of this system, and no past or projected behaviour ever guarantees a future outcome. Every entry, exit and the size of every trade are your own decision and your sole responsibility. The tools are provided <b>as is</b>, without warranty of any kind, and the market data comes from third parties (Binance) and may be delayed, incomplete or inaccurate. To the maximum extent permitted by law, DecFreedom, its owners, team and affiliates accept no liability for any loss or damage arising from the use of this section. By continuing you accept this notice and our Terms and Conditions.</p>
    ${reView ? '' : '<label class="ss-disc-chk"><input type="checkbox" id="ss-disc-agree"><span>I have read and I accept this notice and the Terms and Conditions. I understand this is a projection based on structural logic, not a prediction of what will happen, that the projected candles are not real price, that no result, profit or benefit is guaranteed, and that I use this tool and trade entirely at my own risk.</span></label>'}
    <button class="ss-disc-ok" id="ss-disc-ok"${reView ? '' : ' disabled'}>${reView ? 'Close' : 'Accept'}</button></div>`;
  document.body.appendChild(d);
  botonIdiomaDisc(d.querySelector('.ss-disc-c'), es, () => { d.remove(); discOB(reView); }, { izq: !!reView });
  const cerrarD = () => d.remove();
  if (reView) { $('ss-disc-x').onclick = cerrarD; d.querySelector('.ss-disc-bg').onclick = cerrarD; }
  else { d.querySelector('.ss-disc-bg').onclick = (e) => { e.preventDefault(); e.stopPropagation(); };
    const chk = $('ss-disc-agree'), ok = $('ss-disc-ok'); chk.addEventListener('change', () => { if (chk.checked) ok.removeAttribute('disabled'); else ok.setAttribute('disabled', ''); }); }
  $('ss-disc-ok').onclick = () => { if (!reView) { const chk = $('ss-disc-agree'); if (!chk || !chk.checked) return; try { localStorage.setItem('ss-disc-mv2', '1'); } catch (_) {} } cerrarD(); };
}

function cerrar() {
  clearInterval(_reloj); clearInterval(_pulso); try { M._rep && M._rep.destruir(); } catch (_) {} M._rep = null;
  if (_ssStream) { try { _ssStream.cerrar(); } catch (_) {} _ssStream = null; _ssStreamKey = ''; }
  if (M._onResize) window.removeEventListener('resize', M._onResize);
  if (_barra) { try { _barra.desmontar(); } catch (_) {} _barra = null; }
  document.querySelectorAll('#ss-picker, #ss-tfmenu, #ss-ayuda-box, #ss-disc').forEach((x) => x.remove());
  const e = $('ss-overlay'); if (e) e.remove();
  const sel = $('an-sel'); if (sel) sel.style.display = '';
}

async function cargarVelas() {
  if (M._rep && (M._rep.activo() || M._rep.eligiendo())) M._rep.salir(true);   // otra moneda/TF: se sale del replay
  M.cargando = true; M.dispC = null; M.precio = 0; M.pred = null; M.estr = null;   // limpia estado del par anterior: nada de precio viejo ni proyección vieja mientras carga
  if (_ssStream) { try { _ssStream.cerrar(); } catch (_) {} _ssStream = null; _ssStreamKey = ''; }
  const p = PARES.find((x) => x.id === _par) || {};
  try {
    M.velas = await traerVelasTF(p.s, M.tf);
    M.cargando = false;
    if (M.velas.length) M.precio = M.velas[M.velas.length - 1].c;
    recalcPred(); if (M._capa) try { M._capa.recalc(); } catch (_) {}
    const est = $('ss-estado'); if (est) est.textContent = '';
  } catch (e) { M.cargando = false; M.error = 'feed'; const est = $('ss-estado'); if (est) est.textContent = 'Market data unavailable.'; }
  dibujar();
  clearInterval(_reloj);
  _reloj = setInterval(async () => { if (M._rep && M._rep.activo()) return; try { const v = await traerVelasTF(p.s, M.tf); M.velas = v; if (v.length) M.precio = v[v.length - 1].c; recalcPred(); dibujar(); } catch (_) {} }, 20000);
  conectarStreamRz();
}

function refrescarCabecera() {
  const px = $('ss-px'), hi = $('ss-hi'), lo = $('ss-lo'); if (!M.velas.length) return;
  const u = M.velas[M.velas.length - 1]; const ref = u.c || u.o || 1; let dH = u.h, dL = u.l; const back = Math.min(M.velas.length, tfPorDia(M.tf));
  for (let k = M.velas.length - back; k < M.velas.length; k++) { const v = M.velas[k]; if (v.h < ref * 4 && v.h > dH) dH = v.h; if (v.l > ref / 4 && v.l < dL) dL = v.l; }   // ignora velas atípicas (dato corrupto transitorio)
  if (px) { px.textContent = fmt(M.precio); px.className = 'ss-px-v ' + (u.c >= u.o ? 'up' : 'down'); }
  if (hi) hi.textContent = fmt(dH); if (lo) lo.textContent = fmt(dL);
}
function tfPorDia(tf) { if (tfDef(tf).sec) return 800; const m = { '1m': 1440, '5m': 288, '15m': 96, '30m': 48, '1h': 24, '2h': 12, '4h': 6, '1d': 1 }; return m[tf] || 120; }

/* ══════════════════ RENDER ══════════════════ */
function pal() { return { fondo: '#050607', rejilla: 'rgba(255,255,255,.04)', ink: '#e7ebf0', dim: '#7d8794' }; }
function dibujar() {
  const cv = $('ss-cv'), zona = $('ss-graf'); if (!cv || !zona) return;
  const W = zona.clientWidth, H = zona.clientHeight; if (W < 50 || H < 50) return;
  if (!cv.dataset.listo) {
    engancharGestos(cv); cv.dataset.listo = '1'; _barra = montarBarra(zona);
    try { montarAjustes({ host: zona, onCambio: () => dibujar() }); } catch (_) {}
    botonTipo($('ss-tipo'), { serie: tipoCanvas(() => dibujar(), 'superscalper') });   // botón de las velitas (los 12 tipos, como en Chart)
    if (!M._velasFull) M._velasFull = velasConReplay(M, () => M._rep);   // durante el replay, M.velas = solo las velas visibles (la proyección y los indicadores reaccionan vela a vela)
    M._rep = crearReplay({ host: zona, indiceEn: (x) => { const G = M._geo; if (!G) return null; const i = Math.round(G.der - (G.x1 - G.paso / 2 - x) / G.paso); return (i >= 1 && i < M._velasFull().length) ? i : null; }, boton: $('ss-replay'), getVelas: () => M._velasFull(),
      leer: (c) => ({ time: c.t, open: c.o, high: c.h, low: c.l, close: c.c, volume: c.v }), escribir: (p) => ({ t: p.time, o: p.open, h: p.high, l: p.low, c: p.close, v: p.volume }),
      aplicar: (vis, viva) => { M.dispC = null; const u = viva || vis[vis.length - 1]; if (u) M.precio = u.c; recalcPred(); if (M._capa) try { M._capa.recalc(); } catch (_) {} dibujar(); },
      vivo: (c) => { M.precio = c.c; dibujar(); },
      alSalir: () => { const v = M._velasFull(); if (v.length) M.precio = v[v.length - 1].c; recalcPred(); if (M._capa) try { M._capa.recalc(); } catch (_) {} dibujar(); } });
    // Capa de indicadores de Multichart (overlays + oscilador en sub-panel), sobre canvas propio
    try { M._capa = montarCapaCanvas({ body: zona, el: document.getElementById('ss-ind'), getVelas: () => (M.velas || []).map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c, volume: v.v })), getGeo: () => { const G = M._geo; if (!G) return null; return { XL: (i) => G.Xc(i), Yp: (pr) => G.y1 - G.y1 * ((pr - G.pMin) / Math.max(1e-12, G.pMax - G.pMin)), x1: G.x1, y1: G.y1, oscTop: G.oscTop, oscBot: G.oscBot }; }, redibujar: () => dibujar() }); } catch (_) { M._capa = null; }
    try { N.seccion = 'superscalper'; N.par = _par; cargarDib(); } catch (_) { N.dibujos = N.dibujos || []; }
    import('../../assets/js/orden.js?v=162').then((od) => {
      od.conectar({ canvas: cv, precioEn: (y) => { if (!M._geo) return 0; const { pMin, pMax, y1 } = M._geo; return pMin + (pMax - pMin) * ((y1 - y) / y1); },
        precioActual: () => M.precio > 0 ? M.precio : (M.velas.length ? M.velas[M.velas.length - 1].c : 0), par: () => _par,
        simbolo: () => (PARES.find((p) => p.id === _par) || {}).s || '', repintar: () => dibujar() });
      _od = od; od.clicCancelar(cv, () => _zonasOd, () => dibujar()); dibujar();
    }).catch(() => {});
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
  const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const P = pal(); g.fillStyle = P.fondo; g.fillRect(0, 0, W, H);
  const esp = $('ss-esperando');
  if (M.cargando || !M.velas.length) { if (esp) esp.style.display = ''; return; }
  if (esp) esp.style.display = 'none';

  const mDer = 66, mAba = 22, yTime = H - mAba;
  const _capaOscH = (M._capa && M._capa.oscActivo && M._capa.oscActivo()) ? Math.max(70, Math.round(yTime * (M._capa.oscFrac ? M._capa.oscFrac() : 0.26))) : 0;
  const x1 = W - mDer, y1 = yTime - _capaOscH, Nv = M.velas.length;   // las velas dejan hueco para el sub-panel del oscilador
  // La proyección NO es una zona aparte: es una EXTENSIÓN del mismo gráfico. Barras reales 0..Nv-1 y
  // barras de futuro Nv..Nv+Hfut-1 comparten UN eje, UN paso y UN pan. Paneas y haces zoom sobre todo igual.
  const ancho = Math.min(Nv, M.ancho || 120);
  const paso = x1 / (ancho || 1), w = Math.max(1, paso * 0.62);
  const pc = (M.dispC != null && M.dispC > 0) ? M.dispC : M.precio;
  let Hfut = 0; const tiposV = [];
  if (M.pred && M.estr) { const tt = M.escena === 'all' ? ['bull', 'bear', 'range'] : [M.escena];
    for (const t of tt) { const R = M.pred.rutas[t]; if (R && R.velas && R.velas.length) { Hfut = Math.max(Hfut, R.velas.length); tiposV.push(t); } } }
  const futVis = Math.min(Hfut, Math.round(FUT * ancho));           // por defecto se ve ~FUT del ancho en futuro
  const derBase = (Nv - 1) + futVis;                               // barra del borde derecho en la vista por defecto
  let der = Math.round(derBase - (M.desplaz || 0));
  const margenDer = Math.round(ancho * 0.4);                       // margen a la derecha: permite ARRASTRAR la gráfica para despegarla de la barra de precios
  der = Math.max(ancho - 1, Math.min(der, (Nv - 1) + Hfut + margenDer));   // pan: del pasado (izq) hasta el futuro + margen (der)
  M.desplaz = derBase - der;
  const Xc = (barIdx) => x1 - paso / 2 - (der - barIdx) * paso;     // centro de la barra (reales y futuras, mismo sistema)

  const pri = Math.max(0, der - (ancho - 1)), finR = Math.min(Nv - 1, der);
  const vis = finR >= pri ? M.velas.slice(pri, finR + 1) : [];
  if (pc > 0 && finR === Nv - 1 && vis.length && !(M._rep && M._rep.activo())) { const u = vis[vis.length - 1]; const refU = u.o || pc; if (pc < refU * 3 && pc > refU / 3) { u.c = pc; if (pc > u.h) u.h = pc; if (pc < u.l) u.l = pc; } }   // precio en vivo en la última real (con guarda anti dato absurdo)
  const futDraw = [];                                               // velas de futuro realmente visibles (para rango vertical y dibujo)
  if (Hfut && der >= Nv) { for (const t of tiposV) { const vl = M.pred.rutas[t].velas;
    for (let j = 0; j < vl.length; j++) { const bi = Nv + j; if (bi > der) break; if (Xc(bi) < -paso) continue; futDraw.push(vl[j]); } } }

  // escala vertical ROBUSTA: una sola vela atípica (dato corrupto transitorio) no puede aplastar todo el gráfico
  const refC = (vis.length ? vis[vis.length - 1].c : 0) || M.velas[Nv - 1].c || 1;
  let pAlto = -Infinity, pBajo = Infinity;
  for (const v of vis) { if (v.h < refC * 4 && v.h > pAlto) pAlto = v.h; if (v.l > refC / 4 && v.l < pBajo) pBajo = v.l; }
  if (!isFinite(pAlto)) pAlto = refC; if (!isFinite(pBajo)) pBajo = refC;
  if (pc > 0 && pc < refC * 4 && pc > refC / 4) { pAlto = Math.max(pAlto, pc); pBajo = Math.min(pBajo, pc); }
  if (futDraw.length) { const a = M.estr.a || (pAlto - pBajo) * 0.1 || 1; let flo = Infinity, fhi = -Infinity;
    for (const v of futDraw) { if (v.h > fhi) fhi = v.h; if (v.l < flo) flo = v.l; }
    pAlto = Math.max(pAlto, Math.min(fhi, (pc || pAlto) + a * 7)); pBajo = Math.min(pBajo, Math.max(flo, (pc || pBajo) - a * 7)); }   // acota a ±7 ATR
  if (!isFinite(pAlto) || !isFinite(pBajo)) return;
  const rangoB = (pAlto - pBajo) || 1, despY = ((M.offsetY || 0) / Math.max(1, y1)) * rangoB;
  const centro = (pAlto + pBajo) / 2 + despY, semi = (rangoB / 2) * (M.zoomY || 1), pad = semi * 0.14 || 1;
  const pMax = centro + semi + pad, pMin = centro - semi - pad;
  const Y = (p) => y1 - y1 * ((p - pMin) / Math.max(1e-12, pMax - pMin));
  const xNow = Xc(Nv - 1) + paso / 2;                              // divisoria "ahora": borde derecho de la última vela real
  M._geo = { pMin, pMax, y1, xVelas: xNow, x1, n: vis.length, vis, paso, pri, fin: der + 1, ancho, Xc, der, Nv, oscTop: y1, oscBot: yTime };

  if (_od) _zonasOd = _od.pintar(g, { x1, Y, pMin, pMax, simbolo: (PARES.find((p) => p.id === _par) || {}).s || '' });
  // rejilla compartida (cuadricula como Confluence; verticales alineadas con las fechas del eje)
  { const cadaG = Math.max(1, Math.floor(vis.length / 7)), xsG = [];
    vis.forEach((v, i) => { if (i % cadaG === 0) xsG.push(Xc(pri + i)); });
    pintarGrid(g, x1, y1, { nH: 6, xs: xsG }); }

  dibujarVelas(g, vis, Y, paso, Xc, pri);
  if (xNow > 2 && xNow < x1 + 1) { g.save(); g.strokeStyle = 'rgba(232,184,75,.55)'; g.lineWidth = 1.5; g.setLineDash([5, 4]);   // divisoria "ahora": separa lo real de la proyección, más visible
    g.beginPath(); g.moveTo(xNow, 0); g.lineTo(xNow, y1); g.stroke(); g.restore(); g.setLineDash([]);
    g.save(); g.fillStyle = 'rgba(232,184,75,.9)'; g.font = '9px ui-monospace,monospace'; g.textAlign = 'center'; g.fillText('NOW', xNow, 11); g.restore(); }
  dibujarPrediccion(g, Y, Xc, x1, y1, Nv, w);               // la predicción, pegada a la última real, en el mismo eje

  if (pc > 0) {
    const yp = Y(pc); g.strokeStyle = 'rgba(232,184,75,.5)'; g.lineWidth = 1; g.setLineDash([3, 3]);
    g.beginPath(); g.moveTo(0, yp); g.lineTo(x1, yp); g.stroke(); g.setLineDash([]);
  }
  // eje de precios: el UNIFORME de la plataforma (assets/js/precio.js)
  { const u = M.velas[M.velas.length - 1]; pintarEjePrecio(g, { x1, y1, W, H, mDer, pMin, pMax, Y, precio: pc, sube: u ? pc >= u.o : null, guias: false }); }
  g.fillStyle = '#060709'; g.fillRect(0, yTime, W, mAba);
  g.fillStyle = pal().dim; g.font = '9px ui-monospace,monospace'; g.textAlign = 'center';
  const cadaX = Math.max(1, Math.floor(vis.length / 7));
  vis.forEach((v, i) => { if (i % cadaX !== 0) return; const x = Xc(pri + i); if (x < 2 || x > x1 - 8) return; g.fillText(fmtFecha(v.t), x, yTime + 14); });
  g.textAlign = 'left';

  /* La cruz del cursor va en su PROPIA capa (ss-cross) para seguir al cursor SIN
     lag, sin esperar al redibujo pesado de las velas. Aqui solo se guarda su
     geometria; el trazo lo hace dibujarCruzSS() en cada mousemove. */
  M._cruzGeo = { x1, y1, yTime, pMin, pMax, mDer, vis, xc0: Xc(pri), pasoX: (Xc(pri + 1) - Xc(pri)) || paso };
  dibujarCruzSS();
  refrescarCabecera();
  if (_barra && M._geo) _barra.redibujar({ W, H, x1, y1, pMin, pMax, Y, ancho, paso, fin: der + 1 }, M.velas, _par);
}

/* Dibuja SOLO la cruz del cursor en su capa ligera (ss-cross). Barata: corre en
   cada mousemove y sigue al cursor al instante, sin redibujar las velas. */
function dibujarCruzSS() {
  const cc = $('ss-cross'), cvm = $('ss-cv'), G = M._cruzGeo; if (!cc || !cvm || !G) return;
  const W = cvm.clientWidth, H = cvm.clientHeight; if (!W || !H) return;
  const d = Math.min(2, window.devicePixelRatio || 1);
  if (cc.width !== Math.round(W * d)) { cc.width = Math.round(W * d); cc.height = Math.round(H * d); cc.style.width = W + 'px'; cc.style.height = H + 'px'; }
  const g = cc.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  const C = M._cursor; if (!C) return;
  const x1 = G.x1, y1 = G.y1, yTime = G.yTime, pMin = G.pMin, pMax = G.pMax, mDer = G.mDer;
  if (!(C.x < x1 && C.y < y1 && C.x > 0 && C.y > 0)) return;
  const cx = C.x, cy = C.y, pCur = pMin + (pMax - pMin) * ((y1 - cy) / y1);
  g.save(); g.strokeStyle = 'rgba(255,255,255,.72)'; g.lineWidth = 1; g.setLineDash([4, 4]);
  g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, yTime); g.stroke(); g.beginPath(); g.moveTo(0, cy); g.lineTo(x1, cy); g.stroke(); g.restore(); g.setLineDash([]);
  g.fillStyle = '#E8B84B'; redondeado(g, x1 + 2, cy - 9, mDer - 4, 18, 4); g.fill();
  g.fillStyle = '#060709'; g.font = 'bold 10px ui-monospace,monospace'; g.textAlign = 'left'; g.fillText(fmt(pCur), x1 + 6, cy + 3.5);
  // etiqueta de FECHA abajo (amarilla), para igualar la cruceta del resto de servicios
  if (G.vis && G.vis.length && G.pasoX) {
    let idx = Math.round((cx - G.xc0) / G.pasoX); idx = Math.max(0, Math.min(G.vis.length - 1, idx));
    const ht = fmtFecha(G.vis[idx].t); g.font = 'bold 9px ui-monospace,monospace'; const hw = g.measureText(ht).width + 12;
    g.fillStyle = '#E8B84B'; redondeado(g, Math.max(2, Math.min(x1 - hw, cx - hw / 2)), yTime + 3, hw, 15, 4); g.fill();
    g.fillStyle = '#060709'; g.textAlign = 'center'; g.fillText(ht, Math.max(2 + hw / 2, Math.min(x1 - hw / 2, cx)), yTime + 13.5); g.textAlign = 'left';
  }
}
let _ssPend = false;
function ssVivo() { if (_ssPend) return; _ssPend = true; requestAnimationFrame(() => { _ssPend = false; try { dibujar(); } catch (_) {} }); }

function dibujarVelas(g, vis, Y, paso, Xc, pri) {
  const w = Math.max(1, paso * 0.62);
  for (let i = 0; i < vis.length; i++) {
    const c = vis[i], x = Xc(pri + i); if (x < -paso || x > 1e5) continue;
    pintarVela(g, x, w, Y(c.o), Y(c.c), Y(c.h), Y(c.l), c.c >= c.o, 1);   // colores: Ajustes de grafica (iguales a Confluence)
  }
  cerrarVelas(g, M._geo ? M._geo.y1 : undefined);   // tipos de línea / área / columnas (botón de las velitas)
}

/* ══ Predicción: velas SÓLIDAS del mismo tamaño que el gráfico, pegadas a la última real, con una
   LUZ que recorre la trayectoria de A a B mostrando la dirección. El botón "All" monta los tres
   escenarios a la vez, en capas con sombra. Sin etiqueta en la esquina. ══ */
function dibujarRuta(g, Y, xF, ruta, w, now, gA, conSombra, px, x1) {
  const vel = ruta.velas; if (!vel.length) return;
  g.save();
  if (conSombra) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 9; g.shadowOffsetY = 4; g.globalAlpha = 0.92 * gA; } else g.globalAlpha = gA;
  for (let j = 0; j < vel.length; j++) { const x = xF(j); if (x > x1 + 2) break; if (x < -w) continue;
    const v = vel[j];
    pintarVela(g, x, w, Y(v.o), Y(v.c), Y(v.h), Y(v.l), v.c >= v.o, 1); }   // EXACTAMENTE la misma vela que las reales (y sigue los Ajustes)
  cerrarVelas(g, M._geo ? M._geo.y1 : undefined);
  g.restore();
  const CV = colVela(), col = ruta.fin >= px ? CV.upRgb : CV.dnRgb, pts = [[xF(-0.5), Y(px)]];
  for (let j = 0; j < vel.length; j++) { const x = xF(j); if (x > x1 + 2) break; pts.push([x, Y(vel[j].c)]); }
  luzTrayectoria(g, pts, col, now, gA);
}
function luzTrayectoria(g, pts, col, now, gA) {   // cometa de luz que viaja A→B por la ruta (continuidad y dirección)
  if (pts.length < 2) return; const segs = []; let total = 0;
  for (let i = 1; i < pts.length; i++) { const L = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); segs.push(L); total += L; }
  if (total < 3) return;
  const en = (dist) => { dist = clamp(dist, 0, total); let acc = 0; for (let i = 0; i < segs.length; i++) { if (acc + segs[i] >= dist) { const t = segs[i] ? (dist - acc) / segs[i] : 0; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; } acc += segs[i]; } return pts[pts.length - 1]; };
  g.save(); g.lineCap = 'round';
  g.globalAlpha = gA; g.strokeStyle = `rgba(${col},.2)`; g.lineWidth = 1.4;   // trazo base tenue
  g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.stroke();
  const head = ((now % 1700) / 1700) * (total + 60) - 30, trail = 64, pasos = 16;
  g.shadowColor = `rgba(${col},.95)`;
  for (let s = 0; s < pasos; s++) { const d1 = head - trail * s / pasos, d0 = head - trail * (s + 1) / pasos; if (d1 < 0 || d0 > total) continue;
    const a = 1 - s / pasos, p0 = en(Math.max(0, d0)), p1 = en(d1); g.globalAlpha = gA * a; g.strokeStyle = `rgba(${col},${(0.95 * a).toFixed(3)})`; g.lineWidth = 1 + 2.6 * a; g.shadowBlur = 11 * a;
    g.beginPath(); g.moveTo(p0[0], p0[1]); g.lineTo(p1[0], p1[1]); g.stroke(); }
  g.restore();
}
function dibujarPrediccion(g, Y, Xc, x1, y1, N, w) {
  const P = M.pred, geo = M._geo; if (!P || !geo) return;
  const now = Date.now(), gA = M.predAlpha, paso = geo.paso || 8, xNow = geo.xVelas;
  const xF = (j) => Xc(N + j);                                                  // las barras de futuro siguen el MISMO eje: N, N+1, N+2…
  const cl = Math.max(0, xNow - 1); g.save(); g.beginPath(); g.rect(cl, 0, x1 - cl + 2, y1 + 2); g.clip();   // la proyección vive a la derecha de "ahora"
  const tipos = M.escena === 'all' ? ['bull', 'bear', 'range'].sort((x, y) => (P.probs[x] || 0) - (P.probs[y] || 0)) : [M.escena];   // all: el más probable encima
  for (const t of tipos) { const ruta = P.rutas[t]; if (ruta) dibujarRuta(g, Y, xF, ruta, w, now, gA, M.escena === 'all', P.px, x1); }
  g.restore();
}
/* Actualiza los botones (HTML): % en los tres escenarios, "All" sin %. */
function actualizarBotones() {
  const cont = $('ss-esc'); if (!cont || !M.pred) return;
  cont.querySelectorAll('[data-e]').forEach((b) => { const e = b.dataset.e, bb = b.querySelector('b');
    if (bb) bb.textContent = e === 'all' ? '' : (Math.round((M.pred.probs[e] || 0) * 100) + '%'); b.classList.toggle('on', e === M.escena); });
}
function redondeado(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }

/* ══════════════════ GESTOS ══════════════════ */
function engancharGestos(cv) {
  const zoom = (f) => { const maxA = Math.max(60, (M.velas.length || 800) - 2); M.ancho = Math.max(20, Math.min(maxA, Math.round((M.ancho || 120) * f))); dibujar(); };
  let ax = 0, ay = 0, arr = false, dragEsc = false, dragX = false;
  const enEscala = (x) => x > cv.clientWidth - 66, enEjeX = (x, y) => y > cv.clientHeight - 24 && x < cv.clientWidth - 66;
  cv.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.1 : 0.9); }, { passive: false });
  cv.addEventListener('mousedown', (e) => { const r = cv.getBoundingClientRect(), lx = e.clientX - r.left, ly = e.clientY - r.top; ax = lx; ay = ly; dragEsc = enEscala(lx); dragX = !dragEsc && enEjeX(lx, ly); arr = true; cv.style.cursor = dragX ? 'ew-resize' : (dragEsc ? 'ns-resize' : 'grabbing'); });
  window.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; M._cursor = { x, y };
    if (!arr) { cv.style.cursor = enEscala(x) ? 'ns-resize' : (enEjeX(x, y) ? 'ew-resize' : 'crosshair'); dibujarCruzSS(); if (M._geo) ssVivo(); return; }   // cruz al instante en su capa; velas throttled
    cv.style.cursor = dragEsc ? 'ns-resize' : (dragX ? 'ew-resize' : 'grabbing');   // re-impone el cursor del arrastre sobre el 'crosshair' que repone orden.js (si no, el eje de precios volvia a cruceta)
    if (dragEsc) { const dy = y - ay; if (Math.abs(dy) > 1) { M.zoomY = Math.max(0.2, Math.min(6, (M.zoomY || 1) * (1 + dy * 0.004))); ay = y; dibujar(); } return; }
    if (dragX) { const dxx = x - ax; if (Math.abs(dxx) > 2) { const maxA = Math.max(60, (M.velas.length || 800) - 2); M.ancho = Math.max(20, Math.min(maxA, Math.round((M.ancho || 120) * (1 + dxx * 0.006)))); ax = x; dibujar(); } return; }
    const paso = M._geo ? M._geo.paso : 8, dx = x - ax, dy = y - ay;
    if (Math.abs(dx) > paso) { M.desplaz = (M.desplaz || 0) + Math.round(dx / paso); ax = x; }
    M.offsetY = (M.offsetY || 0) + dy; ay = y; dibujar();
  });
  window.addEventListener('mouseup', (e) => { arr = false; dragEsc = false; dragX = false; const r = cv.getBoundingClientRect(), lx = e.clientX - r.left, ly = e.clientY - r.top; cv.style.cursor = (lx >= 0 && ly >= 0 && lx <= r.width && ly <= r.height) ? (enEscala(lx) ? 'ns-resize' : (enEjeX(lx, ly) ? 'ew-resize' : 'crosshair')) : 'crosshair'; });
  cv.addEventListener('mouseleave', () => { M._cursor = null; dibujarCruzSS(); });
  cv.addEventListener('dblclick', () => { M.ancho = window.innerWidth < 760 ? 56 : 84; M.desplaz = 0; M.zoomY = 1; M.offsetY = 0; dibujar(); });
}

/* ══════════════════ SELECTORES ══════════════════ */
/* [UNIFICADO] Selector de monedas compartido de Análisis (el de Liquidity Pools). */
function menuPares() {
  abrirSelectorPares($('ss-sel'), { actual: _par, alSeleccionar: (id) => {
    if (id === _par) return;
    _par = id; const p = PARES.find((x) => x.id === id) || {};
    const lg = $('ss-logo'); if (lg) { lg.dataset.cg = p.cg || ''; lg.dataset.ico = p.ico || ''; }
    $('ss-par').textContent = id; $('ss-nm').textContent = p.n || ''; ponerLogos(); cargarVelas();
  } });
}
function menuTf() {
  if ($('ss-tfmenu')) { $('ss-tfmenu').remove(); return; }
  const ancla = $('ss-tfchip'); const m = document.createElement('div'); m.id = 'ss-tfmenu'; m.className = 'ss-pop ss-tfpop';
  m.innerHTML = SS_TFS.map((t) => `<button class="ss-tf-it ${t.id === M.tf ? 'on' : ''}" data-tf="${t.id}">${esc(t.n)}</button>`).join('');
  document.body.appendChild(m);
  const r = ancla.getBoundingClientRect(), w = m.offsetWidth || 210; m.style.top = (r.bottom + 6) + 'px'; m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
  m.querySelectorAll('.ss-tf-it').forEach((b) => b.onclick = () => { M.tf = b.dataset.tf; $('ss-tfchip-t').textContent = (SS_TFS.find((t) => t.id === M.tf) || {}).n || M.tf; m.remove(); cargarVelas(); });
  const fuera = (ev) => { if (!m.contains(ev.target) && !ancla.contains(ev.target)) { m.remove(); document.removeEventListener('mousedown', fuera); } };
  setTimeout(() => document.addEventListener('mousedown', fuera), 10);
}
function ponerLogos(root) {
  (root || document).querySelectorAll('.ss-logo, .ss-mini').forEach((el) => { const cg = el.dataset.cg, ico = el.dataset.ico; el.style.backgroundImage = '';
    if (ico) { pintarIcono(el); return; }
    if (cg && window.__aurexLogos && window.__aurexLogos[cg]) { el.style.backgroundImage = `url(${window.__aurexLogos[cg]})`; el.classList.add('con'); el.textContent = ''; return; }
    el.textContent = (el.closest('[data-id]')?.dataset.id || _par || '?')[0]; });
  cargarLogosCache(root);
}
let _logosFetch = null;
function asegurarLogos() {
  if (window.__aurexLogos && Object.keys(window.__aurexLogos).length) return Promise.resolve();
  try { const g = JSON.parse(localStorage.getItem('aurex-logos') || 'null'); if (g && g.datos && Object.keys(g.datos).length) { window.__aurexLogos = g.datos; return Promise.resolve(); } } catch (_) {}
  if (!_logosFetch) { const ids = PARES.filter((p) => p.cg).map((p) => p.cg).join(',');
    _logosFetch = fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&per_page=250&page=1`).then((r) => r.json()).then((j) => { const m = {}; j.forEach((x) => { m[x.id] = x.image; }); window.__aurexLogos = m; try { localStorage.setItem('aurex-logos', JSON.stringify({ cuando: Date.now(), datos: m })); } catch (_) {} }).catch(() => { window.__aurexLogos = window.__aurexLogos || {}; }); }
  return _logosFetch;
}
function cargarLogosCache(root) { asegurarLogos().then(() => aplicarLogos(root)); }
function aplicarLogos(root) { if (!window.__aurexLogos) return; (root || document).querySelectorAll('.ss-logo, .ss-mini').forEach((el) => { if (el.dataset.ico) return; const cg = el.dataset.cg, url = cg && window.__aurexLogos[cg]; if (url) { el.style.backgroundImage = `url(${url})`; el.classList.add('con'); el.textContent = ''; } }); }

/* ══════════════════ EXPORT (logo en el pie) ══════════════════ */
function guardarImagen() {
  const cv = $('ss-cv'); if (!cv) return;
  const marca = $('ss-marca'); const antes = marca ? marca.style.display : null; if (marca) marca.style.display = 'none';
  const devolver = () => { if (marca) marca.style.display = antes || ''; };
  try {
    const e2 = cv.width / cv.clientWidth, barra = 78 * e2;
    const out = document.createElement('canvas'); out.width = cv.width; out.height = cv.height + barra;
    const g = out.getContext('2d'); g.fillStyle = '#050607'; g.fillRect(0, 0, out.width, out.height); g.drawImage(cv, 0, 0);
    try { const nv = $('ss-graf').querySelector('.nv-cvh'); if (nv && nv.width) g.drawImage(nv, 0, 0, cv.width, cv.height); } catch (_) {}   // los DIBUJOS del usuario
    const yB = cv.height; g.fillStyle = '#060709'; g.fillRect(0, yB, out.width, barra); g.fillStyle = 'rgba(232,184,75,.35)'; g.fillRect(0, yB, out.width, 2 * e2);
    const textos = (x) => {
      g.textAlign = 'left'; g.fillStyle = '#E8B84B'; g.font = `800 ${19 * e2}px system-ui,sans-serif`; g.fillText('Prediction', x, yB + 34 * e2);
      g.font = `700 ${14 * e2}px ui-monospace,monospace`; g.fillStyle = '#C9A84B'; g.fillText(WEB, x, yB + 56 * e2);
      g.textAlign = 'right'; g.fillStyle = '#8b96a3'; g.font = `700 ${14 * e2}px ui-monospace,monospace`; g.fillText(`${_par} · ${M.tf}`, out.width - 20 * e2, yB + 34 * e2);
      g.font = `${11 * e2}px ui-monospace,monospace`; g.fillStyle = '#6b7681'; g.fillText(new Date().toLocaleString('en', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }), out.width - 20 * e2, yB + 56 * e2);
      g.textAlign = 'left';
    };
    const bajar = () => out.toBlob((blob) => { devolver(); if (!blob) return; const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = `decfreedom-prediction-${_par}-${Date.now()}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500); }, 'image/png');
    const logo = new Image(); let hecho = false;
    const una = (w) => { if (hecho) return; hecho = true; textos(w ? 20 * e2 + w + 18 * e2 : 20 * e2); bajar(); };
    logo.onload = () => { try { const alto = 52 * e2, ancho = Math.round(logo.width * (alto / logo.height)); g.drawImage(logo, 20 * e2, yB + (barra - alto) / 2, ancho, alto); una(ancho); } catch (_) { una(0); } };
    logo.onerror = () => una(0); setTimeout(() => una(0), 1500); logo.src = LOGO;
  } catch (_) { devolver(); }
}

/* ══════════════════ AYUDA (guía interactiva, 8 componentes reales) ══════════════════ */
const PASOS_RZ = [
  { t: 'Structural Logic', d: 'The algorithm reads the <b>structure of the past</b>: where price bounced, where it ranged, where impulses were born, and the dominant trend. The projected future <b>respects that history</b>, it does not fall like a stone into the void or rise forever, it moves from level to level the way price actually tends to. Cycles are fractal, so it works on any timeframe, just change it.', x: 'The past tells the future where to bounce, where to stall and how far to go. The tool just follows that logic.' },
  { t: 'The Scenario Buttons', d: 'Instead of one noisy chart of everything at once, you pick a scenario with the <b>buttons</b>: Bullish, Bearish or Range, each with its <b>probability</b>. Only <b>one clean path</b> is drawn at a time, opening on the most probable for the current structure. The <b>All</b> button overlays the three together, layered with depth so they stay readable.', x: 'One scenario, one clear path. Use All to compare how each case would most logically unfold side by side.' },
  { t: 'Bullish', d: 'In the bullish case price moves up in <b>impulses and pullbacks</b>. Each pullback reaches about <b>50% of its impulse</b> or the oscillation plateau it came from, then price pushes to the <b>next resistance</b>, makes higher highs and higher lows, and climbs level by level, not in a straight line.', x: 'Up does not mean vertical. It means a staircase of impulses and healthy retracements.' },
  { t: 'Bearish', d: 'In the bearish case price falls to the <b>next support</b>, then <b>bounces</b>, but the bounce respects the zones on the left and is <b>moderate, decaying each time</b> (remnant fuel), making lower highs and lower lows. It is a staircase down, with real reactions at old levels, never a free fall.', x: 'Even a drop reacts at the levels where price reacted before. The path shows those bounces, smaller each time.' },
  { t: 'Range', d: 'The range case oscillates <b>organically between support and resistance</b>, in small swings that respect both edges, not a mechanical candle beside candle. Markets do this most on <b>weekends</b>, so on Saturday and Sunday the range scenario is weighted a little higher.', x: 'A range is price breathing between two walls, touching each and turning, not standing still.' },
  { t: 'Organic and Attached', d: 'The projected candles are <b>solid, the same size as the real ones, and start from the last candle</b>, so the path reads as a natural continuation of the chart, not a pasted shape. Each candle is an <b>organic step</b> with its own body and wicks, with rejection wicks at the turns, and a <b>light travels along the path</b> from the current price toward its target to show the direction.', x: 'It should feel like the chart kept moving, with a flowing light pointing where the scenario is headed.' },
  { t: 'Respecting the Past', d: 'Every path is built from the <b>levels on the left</b>: it bounces where price bounced, stalls where it ranged, and reaches to the next barrier. When it revisits the birthplace of a strong impulse it reacts again, but <b>moderately</b>, not with the same force. The scenario that matches the <b>dominant trend</b> always carries more probability.', x: 'The tool is encoding how price behaves around its own history, not drawing shapes at random.' },
  { t: 'How to Use It', d: 'Pick the scenario that fits your read, follow its clean path, and weigh it by its <b>probability</b>. Treat a high number as an edge over many trades, not a certainty on the next one, and decide with your own risk. This is a <b>probability tool built on structural logic</b>, not a promise of any result.', x: 'It sharpens how you think about what comes next. It never removes the risk. Risk only what you can lose.' }
];
const PASOS_RZ_ES = [
  { t: 'Lógica estructural', d: 'El algoritmo lee la <b>estructura del pasado</b>: dónde rebotó el precio, dónde lateralizó, dónde nacieron los impulsos y cuál es la tendencia dominante. El futuro proyectado <b>respeta esa historia</b>: no cae como piedra al vacío ni sube para siempre, se mueve de nivel en nivel como el precio suele hacerlo. Los ciclos son fractales, así que funciona en cualquier temporalidad; solo cámbiala.', x: 'El pasado le dice al futuro dónde rebotar, dónde frenarse y hasta dónde llegar. La herramienta solo sigue esa lógica.' },
  { t: 'Los botones de escenario', d: 'En vez de una gráfica ruidosa con todo a la vez, eliges un escenario con los <b>botones</b>: Alcista, Bajista o Rango, cada uno con su <b>probabilidad</b>. Se dibuja <b>un solo camino limpio</b> a la vez, abriendo en el más probable para la estructura actual. El botón <b>Todos</b> superpone los tres con profundidad para que sigan legibles.', x: 'Un escenario, un camino claro. Usa Todos para comparar cómo se desarrollaría cada caso, lado a lado.' },
  { t: 'Alcista', d: 'En el caso alcista el precio sube en <b>impulsos y retrocesos</b>. Cada retroceso llega a cerca del <b>50% de su impulso</b> o a la meseta de oscilación de la que salió, luego el precio empuja a la <b>siguiente resistencia</b>, hace máximos y mínimos crecientes, y sube nivel a nivel, no en línea recta.', x: 'Subir no es vertical. Es una escalera de impulsos y retrocesos sanos.' },
  { t: 'Bajista', d: 'En el caso bajista el precio cae al <b>siguiente soporte</b>, luego <b>rebota</b>, pero el rebote respeta las zonas de la izquierda y es <b>moderado, decayendo cada vez</b> (combustible que queda), haciendo máximos y mínimos decrecientes. Es una escalera hacia abajo, con reacciones reales en niveles viejos, nunca una caída libre.', x: 'Hasta una caída reacciona en los niveles donde el precio reaccionó antes. El camino muestra esos rebotes, más pequeños cada vez.' },
  { t: 'Rango', d: 'El caso de rango oscila de forma <b>orgánica entre soporte y resistencia</b>, en pequeños vaivenes que respetan ambos bordes, no una vela mecánica al lado de otra. El mercado hace esto sobre todo en <b>fin de semana</b>, así que sábado y domingo el escenario de rango pesa un poco más.', x: 'Un rango es el precio respirando entre dos paredes, tocando cada una y girando, no quedándose quieto.' },
  { t: 'Orgánico y pegado', d: 'Las velas proyectadas son <b>sólidas, del mismo tamaño que las reales, y arrancan desde la última vela</b>, para que el camino se lea como una continuación natural de la gráfica, no una figura pegada. Cada vela es un <b>paso orgánico</b> con su cuerpo y sus mechas, con mechas de rechazo en los giros, y una <b>luz recorre el camino</b> desde el precio actual hacia su objetivo para marcar la dirección.', x: 'Debe sentirse como si la gráfica hubiera seguido moviéndose, con una luz que fluye señalando hacia dónde va el escenario.' },
  { t: 'Respetar el pasado', d: 'Cada camino se construye con los <b>niveles de la izquierda</b>: rebota donde el precio rebotó, se frena donde lateralizó y alcanza la siguiente barrera. Cuando vuelve a visitar el nacimiento de un impulso fuerte reacciona otra vez, pero <b>con moderación</b>, no con la misma fuerza. El escenario que coincide con la <b>tendencia dominante</b> siempre lleva más probabilidad.', x: 'La herramienta codifica cómo se comporta el precio alrededor de su propia historia, no dibuja figuras al azar.' },
  { t: 'Cómo usarla', d: 'Elige el escenario que encaje con tu lectura, sigue su camino limpio y pondéralo por su <b>probabilidad</b>. Toma un número alto como una ventaja a lo largo de muchas operaciones, no como una certeza en la próxima, y decide con tu propio riesgo. Es una <b>herramienta de probabilidad basada en lógica estructural</b>, no una promesa de ningún resultado.', x: 'Afina cómo piensas lo que viene. Nunca elimina el riesgo. Arriesga solo lo que puedas perder.' }
];
const pasosRZ = () => discEs(false) ? PASOS_RZ_ES : PASOS_RZ;
let _pasoRZ = 0;
function ayuda() {
  if ($('ss-ayuda-box')) { $('ss-ayuda-box').remove(); return; }
  _pasoRZ = 0;
  const d = document.createElement('div'); d.id = 'ss-ayuda-box';
  d.innerHTML = `<div class="ss-ab-bg"></div><div class="ss-ab-c"><button class="ss-ab-x" aria-label="Close">✕</button><div class="ss-ab-eyebrow">Prediction · How it works</div><div id="ss-ab-cuerpo"></div><div class="ss-ab-legal"><button class="ss-disc-link" id="ss-disc-link" type="button">Disclaimer</button></div></div>`;
  document.body.appendChild(d);
  const q = () => d.remove(); d.querySelector('.ss-ab-bg').onclick = q; d.querySelector('.ss-ab-x').onclick = q; $('ss-disc-link').onclick = () => discOB(true);
  pintarPasoRZ();
}
function pintarPasoRZ() {
  const c = $('ss-ab-cuerpo'); if (!c) return; const es = discEs(false); const pasos = pasosRZ(); const p = pasos[_pasoRZ], ultimo = _pasoRZ === pasos.length - 1;
  try { botonIdiomaDisc($('ss-ayuda-box') && $('ss-ayuda-box').querySelector('.ss-ab-c'), es, () => pintarPasoRZ(), { alx: true }); } catch (_) {}
  c.innerHTML = `<div class="ss-ab-card"><div class="ss-ab-n">${_pasoRZ + 1} <em>${es ? 'de' : 'of'} ${pasos.length}</em></div><div class="ss-ab-t">${p.t}</div><div class="ss-ab-d">${p.d}</div><div class="ss-ab-x2">${p.x}</div></div>
    <div class="ss-ab-dots">${pasos.map((_, i) => `<i class="${i === _pasoRZ ? 'on' : ''}" data-paso="${i}"></i>`).join('')}</div>
    <div class="ss-ab-acts">${_pasoRZ > 0 ? `<button class="ss-ab-back" id="ss-ab-back">${es ? 'Atrás' : 'Back'}</button>` : ''}<button class="ss-ab-next" id="ss-ab-next">${ultimo ? (es ? 'Entendido' : 'Got it') : (es ? 'Saber más' : 'Learn more')}</button></div>`;
  $('ss-ab-next').onclick = () => { if (_pasoRZ >= PASOS_RZ.length - 1) { $('ss-ayuda-box')?.remove(); return; } _pasoRZ++; pintarPasoRZ(); };
  const at = $('ss-ab-back'); if (at) at.onclick = () => { _pasoRZ = Math.max(0, _pasoRZ - 1); pintarPasoRZ(); };
  c.querySelectorAll('[data-paso]').forEach((b) => b.onclick = () => { _pasoRZ = Number(b.dataset.paso); pintarPasoRZ(); });
}

/* ══════════════════ ESTILOS ══════════════════ */
let _css = false;
function estilos() { if (_css || $('ss-css')) { _css = true; return; } _css = true; const s = document.createElement('style'); s.id = 'ss-css'; s.textContent = CSS; document.head.appendChild(s); }
const CSS = `
#ss-overlay{position:fixed;inset:0;z-index:9740;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#e7ebf0;--g:#28d26a;--r:#ff4a5a;--gold:#E8B84B;--line:#16181d;--mono:"Chakra Petch",ui-monospace,monospace}
#ss-overlay *{box-sizing:border-box}
.ss-bg{position:absolute;inset:0;background:radial-gradient(1100px 560px at 80% -10%,rgba(232,184,75,.04),transparent 60%),#070b10}
.ss-c{position:relative;width:100%;height:100%;display:flex;flex-direction:column}
.ss-barra{display:flex;align-items:center;gap:10px;height:54px;flex:0 0 auto;padding:0 12px;background:linear-gradient(180deg,#0e141b,#090d12);border-bottom:1px solid var(--line)}
.ss-back{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 13px 0 10px;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid #2a333f;color:#c3cad3;cursor:pointer;font-weight:700;font-size:13px}
.ss-back svg{width:14px;height:14px}
.ss-back:hover{border-color:var(--gold);color:var(--gold)}
.ss-sel{display:inline-flex;align-items:center;gap:9px;height:38px;padding:0 11px;border-radius:10px;background:rgba(255,255,255,.04);border:1px solid #2a333f;color:#e7ebf0;cursor:pointer}
.ss-sel:hover{border-color:var(--gold)}
.ss-sel b{font-family:var(--mono);font-weight:800;font-size:14px}
.ss-sel span{color:#7d8794;font-size:12.5px;max-width:120px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ss-sel svg{width:11px;height:11px;color:#7d8794}
.ss-logo,.ss-mini{flex:0 0 auto;border-radius:50%;background:#13151a center/cover no-repeat;display:grid;place-items:center;font-family:var(--mono);font-weight:800;color:var(--gold);border:1px solid #2a333f;overflow:hidden}
.ss-logo{width:24px;height:24px;font-size:11px}.ss-mini{width:19px;height:19px;font-size:9px}
.ss-logo.con,.ss-mini.con{border-color:transparent;color:transparent}
.ss-tfchip{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px;border-radius:11px;background:#0c0d11;border:1px solid #1d2026;color:#eaecef;cursor:pointer;font-family:var(--mono);font-weight:800;font-size:13.5px}
.ss-tfchip svg{width:12px;height:12px;color:#8b96a3}.ss-tfchip:hover{border-color:var(--gold)}
.ss-px{display:flex;flex-direction:column;justify-content:center;gap:1px;min-width:84px}
.ss-px-v{font-family:var(--mono);font-weight:800;font-size:18px;line-height:1}.ss-px-v.up{color:var(--g)}.ss-px-v.down{color:var(--r)}
.ss-hl{display:flex;gap:10px;font-family:var(--mono);font-size:10px;color:#7d8794}
.ss-hl b{font-weight:800}.ss-hl span:first-child b{color:var(--g)}.ss-hl span:last-child b{color:var(--r)}
.ss-estado{font-family:var(--mono);font-size:11px;color:var(--r)}
.ss-der{display:flex;align-items:center;gap:9px;margin-left:auto}
.ss-ico{width:34px;height:34px;border-radius:9px;display:grid;place-items:center;cursor:pointer;background:rgba(255,255,255,.04);border:1px solid #2a333f;color:#9aa4af;font-weight:800}
.ss-ico:hover{border-color:var(--gold);color:var(--gold)}
.ss-graf{flex:1 1 auto;min-height:0;position:relative;background:#050607}
.ss-esc{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:5;display:flex;gap:6px;padding:5px;border-radius:13px;background:rgba(12,16,23,.82);border:1px solid #2a333f;box-shadow:0 10px 30px rgba(0,0,0,.5);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.ss-esc button{display:flex;align-items:center;gap:7px;height:34px;padding:0 14px;border-radius:9px;border:1px solid transparent;background:transparent;color:#aeb6c0;cursor:pointer;font-family:var(--mono);font-weight:700;font-size:12.5px;transition:background .15s,color .15s,border-color .15s}
.ss-esc button b{font-family:var(--mono);font-weight:800;font-size:11px;color:#6b7681}
.ss-esc button:hover{color:#eaecef;background:rgba(255,255,255,.05)}
.ss-esc button.on{background:rgba(232,184,75,.15);border-color:var(--gold);color:var(--gold)}
.ss-esc button.on b{color:var(--gold)}
@media(max-width:640px){.ss-esc{gap:3px;padding:3px;top:8px;max-width:calc(100% - 20px)}.ss-esc button{height:30px;padding:0 9px;font-size:11px;gap:4px}.ss-esc button b{font-size:10px}}
/* Estilo de los popups de la barra de dibujo dentro de este módulo (el estilos.js compartido
   no duplica .nv-pm fuera de #nv-overlay; aquí quedan bien sin tocar archivos compartidos). */
#ss-overlay .nv-pop{position:absolute;z-index:10001;padding:8px;border-radius:12px;background:linear-gradient(180deg,rgba(24,30,40,.97),rgba(14,18,26,.97));-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.13);box-shadow:0 16px 44px rgba(0,0,0,.62)}
#ss-overlay .nv-pop-col{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;width:184px}
#ss-overlay .nv-pc{width:22px;height:22px;border-radius:6px;border:2px solid transparent;cursor:pointer;padding:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.35)}
#ss-overlay .nv-pc:hover{border-color:rgba(255,255,255,.85)}
#ss-overlay .nv-pop-fib{width:210px}
#ss-overlay .nv-pop-t{font-family:var(--mono,monospace);font-size:9px;letter-spacing:1px;text-transform:uppercase;color:#8b95a1;margin:0 2px 7px}
#ss-overlay .nv-pf-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
#ss-overlay .nv-pf{height:26px;border-radius:7px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:#98a2ad;cursor:pointer;font-family:var(--mono,monospace);font-size:10px;font-weight:700;padding:0}
#ss-overlay .nv-pf:hover{border-color:rgba(255,255,255,.3);color:#eaecef}
#ss-overlay .nv-pf.on{background:rgba(34,211,238,.18);border-color:rgba(34,211,238,.5);color:#22d3ee}
#ss-overlay .nv-pop-fly{display:flex;flex-direction:column;gap:2px;width:158px}
#ss-overlay .nv-pop-menu{display:flex;flex-direction:column;gap:2px;width:180px}
#ss-overlay .nv-pm{display:flex;align-items:center;gap:10px;height:36px;padding:0 12px;border-radius:8px;border:none;background:transparent;color:#d7dde4;cursor:pointer;font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-size:12.5px;font-weight:600;text-align:left}
#ss-overlay .nv-pm:hover{background:rgba(255,255,255,.08)}
#ss-overlay .nv-pm svg{flex:0 0 auto;color:#9aa4b0;width:16px;height:16px}
#ss-overlay .nv-fl{display:flex;align-items:center;gap:9px;height:34px;padding:0 10px;border-radius:8px;border:none;background:transparent;color:#c9d1d9;cursor:pointer;font-family:"Plus Jakarta Sans",system-ui,sans-serif;font-size:12.5px;font-weight:600}
#ss-overlay .nv-fl:hover{background:rgba(255,255,255,.08)}
#ss-overlay .nv-fl.on{background:rgba(34,211,238,.16);color:#22d3ee}
#ss-overlay .nv-tool-fly{position:relative}
#ss-overlay .nv-fly-mark{position:absolute;right:2px;bottom:2px;width:0;height:0;border-left:5px solid transparent;border-bottom:5px solid currentColor;opacity:.7}
.ss-cv{display:block;position:absolute;inset:0}
.ss-cross{position:absolute;inset:0;pointer-events:none;z-index:4}
.ss-marca{position:absolute;left:64px;bottom:40px;z-index:4;height:42px;width:auto;opacity:.85;pointer-events:none;display:flex;align-items:center;filter:drop-shadow(0 2px 9px rgba(0,0,0,.95))}
@media(max-width:620px){.ss-marca{left:58px;bottom:30px;height:32px}}
.ss-esperando{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:30px;background:rgba(5,6,7,.6);z-index:2}
.ss-esperando b{font-family:var(--mono);font-size:14px;color:#cbd3dc}.ss-esperando span{font-size:12px;color:#7d8794;max-width:300px}
.ss-spin{width:30px;height:30px;border:2.5px solid rgba(232,184,75,.2);border-top-color:var(--gold);border-radius:50%;animation:ss-sp .8s linear infinite}
@keyframes ss-sp{to{transform:rotate(360deg)}}
.ss-pop{position:fixed;z-index:10050;background:#07080b;border:1px solid #2a333f;border-radius:12px;box-shadow:0 20px 55px rgba(0,0,0,.65);font-family:var(--mono);color:#e7ebf0}
#ss-picker{width:300px;max-height:70vh;display:flex;flex-direction:column;overflow:hidden}
.ss-cm-top{padding:8px;border-bottom:1px solid var(--line)}
.ss-cm-top input{width:100%;height:32px;border-radius:8px;border:1px solid #2a333f;background:#050608;color:#e7ebf0;padding:0 11px;font-size:12.5px;font-family:var(--mono);outline:none}
.ss-cm-top input:focus{border-color:var(--gold)}
.ss-cm-list{overflow-y:auto;padding:6px}
.ss-cm-cat{font-size:9px;letter-spacing:.14em;color:var(--gold);text-transform:uppercase;padding:8px 8px 4px}
.ss-cm-it{display:flex;align-items:center;gap:9px;width:100%;height:36px;padding:0 9px;border-radius:8px;border:0;background:transparent;color:#e7ebf0;cursor:pointer;text-align:left;font-size:13px}
.ss-cm-it:hover{background:rgba(232,184,75,.1)}.ss-cm-it.on{background:rgba(232,184,75,.16)}
.ss-cm-it b{font-family:var(--mono);min-width:50px;color:var(--gold);font-weight:800}
.ss-cm-it span{color:#7d8794;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ss-tfpop{display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;padding:6px;min-width:210px;background:#0c0d11;border-color:#1d2026;border-radius:14px}
.ss-tf-it{min-height:42px;border-radius:10px;border:1px solid transparent;background:rgba(255,255,255,.04);color:#c7cdd6;cursor:pointer;font-family:var(--mono);font-size:13px;font-weight:700}
.ss-tf-it:hover{border-color:#3a424c;color:#eaecef}
.ss-tf-it.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;border-color:var(--gold)}
#ss-ayuda-box{position:fixed;inset:0;z-index:10300;display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Plus Jakarta Sans",system-ui,sans-serif}
.ss-ab-bg{position:absolute;inset:0;background:rgba(3,5,8,.93)}
.ss-ab-c{position:relative;width:100%;max-width:560px;max-height:88vh;overflow-y:auto;background:linear-gradient(180deg,#0f1014,#060709);border:1px solid #C9A84B;border-radius:20px;padding:24px 20px}
.ss-ab-x{position:absolute;top:12px;right:12px;width:34px;height:34px;border-radius:9px;display:grid;place-items:center;padding:0;cursor:pointer;font-size:15px;z-index:5;background:rgba(255,255,255,.06);border:1px solid #3a424c;color:#b7bdc6}
.ss-ab-eyebrow{font-family:var(--mono);font-size:10px;color:var(--gold);text-transform:uppercase;letter-spacing:2px;text-align:center;margin-bottom:18px}
.ss-ab-card{padding:24px 20px;border-radius:16px;text-align:center;margin-bottom:18px;background:linear-gradient(165deg,rgba(232,184,75,.08),rgba(255,255,255,.015));border:1px solid rgba(232,184,75,.26)}
.ss-ab-n{font-family:var(--mono);font-size:11px;color:var(--gold);font-weight:700;margin-bottom:10px}.ss-ab-n em{font-style:normal;color:#5c6672;font-weight:400}
.ss-ab-t{font-weight:800;font-size:21px;color:#eaecef;margin-bottom:12px;line-height:1.25}
.ss-ab-d{font-size:14px;color:#b7bdc6;line-height:1.65;margin-bottom:14px}.ss-ab-d b{color:var(--gold);font-weight:700}
.ss-ab-x2{padding:12px 14px;border-radius:11px;background:rgba(255,255,255,.035);border-left:2px solid #C9A84B;font-size:12.5px;color:#8b96a3;line-height:1.55;text-align:left}
.ss-ab-dots{display:flex;gap:5px;justify-content:center;margin-bottom:18px;flex-wrap:wrap}
.ss-ab-dots i{width:7px;height:7px;border-radius:50%;background:#1d2026;cursor:pointer;transition:background .18s,transform .18s}.ss-ab-dots i.on{background:var(--gold);transform:scale(1.35)}
.ss-ab-acts{display:flex;gap:9px}
.ss-ab-back{flex:0 0 auto;min-height:48px;padding:0 20px;border-radius:12px;background:transparent;border:1px solid #1d2026;color:#8b96a3;cursor:pointer;font-weight:700;font-size:13px}
.ss-ab-back:hover{border-color:#3a424c;color:#b7bdc6}
.ss-ab-next{flex:1;min-height:48px;border-radius:12px;border:0;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#3a2800;font-weight:800;font-size:14px;cursor:pointer}
.ss-disc{position:fixed;inset:0;z-index:10400;display:flex;align-items:center;justify-content:center;padding:20px;font-family:"Plus Jakarta Sans",system-ui,sans-serif}
.ss-disc-bg{position:absolute;inset:0;background:rgba(4,6,10,.9);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.ss-disc-c{position:relative;width:100%;max-width:560px;border-radius:18px;padding:24px 26px 22px;background:linear-gradient(180deg,#0f1014,#060709);border:1px solid #C9A84B;box-shadow:0 24px 60px rgba(0,0,0,.7);text-align:left;display:flow-root;max-height:88vh;overflow:auto}
.ss-disc-sello{float:right;width:116px;height:116px;margin:0 0 10px 18px;shape-outside:margin-box;filter:drop-shadow(0 8px 18px rgba(0,0,0,.5))}
.ss-disc-c h4{margin:2px 0 12px;font-size:20px;color:var(--gold)}
.ss-disc-c p{font-size:12.8px;line-height:1.65;color:#c4ccd4;margin:0 0 12px}.ss-disc-c p b{color:#eaecef}
.ss-disc-chk{display:flex;align-items:flex-start;gap:10px;clear:both;margin:6px 0 16px;cursor:pointer;font-size:12.5px;line-height:1.5;color:#d4dae1}
.ss-disc-chk input{flex:none;width:18px;height:18px;margin:1px 0 0;accent-color:var(--gold);cursor:pointer}
.ss-disc-ok{clear:both;width:100%;min-height:46px;border-radius:11px;border:1px solid #c79426;background:linear-gradient(180deg,#f7db8d,var(--gold) 45%,#c79426);color:#3a2800;font-weight:800;font-size:14px;cursor:pointer}
.ss-disc-ok[disabled]{opacity:.45;cursor:not-allowed}
.ss-disc-x{position:absolute;top:12px;right:12px;width:30px;height:30px;border-radius:9px;border:1px solid #15181e;background:rgba(255,255,255,.05);color:#c7ccd4;font-size:13px;cursor:pointer;z-index:2}
.ss-ab-legal{margin-top:16px;text-align:center}
.ss-disc-link{display:inline-flex;align-items:center;height:32px;padding:0 16px;border-radius:9px;border:1px solid #1d2026;background:rgba(255,255,255,.03);color:#C9A84B;font-size:12px;font-weight:700;cursor:pointer}
.ss-disc-link:hover{color:#f4d089;border-color:rgba(232,184,75,.5)}
@media(max-width:560px){.ss-disc-sello{float:none;display:block;width:92px;height:92px;margin:0 auto 10px}.ss-disc-c{text-align:center}.ss-disc-c p,.ss-disc-chk{text-align:left}}
@media(max-width:900px){.ss-sel span,.ss-px{display:none}}
`;