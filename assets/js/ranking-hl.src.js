/* ranking-hl.js — Top traders on-chain (Hyperliquid), leidos EN VIVO desde el navegador.
   - API publica de Hyperliquid (sin clave, sin servidor, CORS abierto): https://api.hyperliquid.xyz/info
   - Las cifras (PnL, ROI, volumen, posiciones, operaciones) son las que reporta la propia cadena de
     Hyperliquid para cada direccion; no las calculamos nosotros. Cada ficha enlaza al explorador.
   - LISTA CURADA: el ranking global pesa 40 MB (48 862 cuentas), asi que se filtra fuera del navegador
     y aqui queda la seleccion: cuentas con nombre publico, >= 250k USD de cuenta, PnL historico
     positivo y >= 50 M USD de volumen en 30 dias. Refrescar la lista cada pocas semanas con
     scripts/hl-curar.mjs. El ORDEN que ve el usuario se calcula en vivo por PnL de 30 dias. */

const API = 'https://api.hyperliquid.xyz/info';
const TTL = 5 * 60 * 1000;
const DIA = 86400000;

export const CURADOS = [
  { a: '0x7fdafde5cfb5465924316eced2d3715494c517d1', n: "BobbyBigSize" },
  { a: '0xf517639a8872e756ac98d3c65507d2ebc25cc032', n: "NMTD -Thank you Jeff" },
  { a: '0x49e96e255ba418d08e66c35b588e2f2f3766e1d0', n: "2 freres 2 fauves" },
  { a: '0x0ddf9bae2af4b874b96d287a5ad42eb47138a902', n: "Penision Fund" },
  { a: '0x0871deb34bfd2052b1c10dc4f6c0912a2a47e927', n: "PURRINA Pro Plan" },
  { a: '0x5c9b84105d63f0c8ed35fd62f66d9b8c6800ce01', n: "Oven Knight" },
  { a: '0x523852be2db1a76a0e088ecbff32e849544054e5', n: "perpfumbler" },
  { a: '0x8923cdff38a43d1fd59d323c35b900047e431bac', n: "Draco" },
  { a: '0x1c1c270b573d55b68b3d14722b5d5d401511bed0', n: "Greg" },
  { a: '0x00897e2d7168165b81558c3cd9257efb007f2410', n: "frog" },
  { a: '0x2d1d925f7144a3dd56913eb4bbd011b52dc2a2f3', n: "wish 2 be rich" },
  { a: '0xf27ebb91ea420f73b59b205ac7e0b77a90ec8f3c', n: "ptas2" },
  { a: '0x68af3f19b7cf1934909bd43776050fe83b0ac654', n: "Bogfather" },
  { a: '0x61c4a9107de33e75ed6fe29550ae2cc29ced2264', n: "Gracias El Jefe" },
  { a: '0x023a3d058020fb76cca98f01b3c48c8938a22355', n: "Auros" }
];

async function info(body, intento) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctl.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return await r.json();
  } catch (e) {
    if (!intento) { await new Promise((ok) => setTimeout(ok, 1500)); return info(body, 1); }   // un reintento (limite de tasa)
    throw e;
  } finally { clearTimeout(t); }
}
const num = (x) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };
const mem = {};
function leer(k) { try { const c = mem[k] || JSON.parse(sessionStorage.getItem('rk-hl:' + k) || 'null'); if (c && Date.now() - c.t < TTL) return c.v; } catch (_) {} return null; }
function guardar(k, v) { mem[k] = { t: Date.now(), v }; try { sessionStorage.setItem('rk-hl:' + k, JSON.stringify(mem[k])); } catch (_) {} }

/* Resumen de un trader: valor de cuenta + ventanas de PnL + curva (portfolio). */
async function resumenDe(c) {
  const pf = await info({ type: 'portfolio', user: c.a });
  const P = Object.fromEntries(pf);
  const ult = (arr) => (arr && arr.length) ? num(arr[arr.length - 1][1]) : 0;
  const pri = (arr) => (arr && arr.length) ? num(arr[0][1]) : 0;
  const win = (k) => { const w = P[k] || {}; const pnl = ult(w.pnlHistory); const base = pri(w.accountValueHistory); return { pnl, roi: base > 0 ? pnl / base : 0, vlm: num(w.vlm), curva: (w.accountValueHistory || []).map((x) => num(x[1])) }; };
  const d = win('day'), s = win('week'), m = win('month'), a = win('allTime');
  const cuenta = ult((P.allTime || {}).accountValueHistory) || ult((P.month || {}).accountValueHistory);
  return { ...c, ok: true, cuenta, dia: d, semana: s, mes: m, total: a, eq: m.curva.length > 1 ? m.curva : a.curva };
}

export async function resumenTodos() {
  const c = leer('resumen'); if (c) return c;
  const out = await Promise.all(CURADOS.map((x) => resumenDe(x).catch(() => ({ ...x, ok: false, cuenta: 0, dia: { pnl: 0, roi: 0, vlm: 0 }, semana: { pnl: 0, roi: 0, vlm: 0 }, mes: { pnl: 0, roi: 0, vlm: 0, curva: [] }, total: { pnl: 0, roi: 0, vlm: 0 }, eq: [] }))));
  out.sort((x, y) => (y.ok - x.ok) || (y.mes.pnl - x.mes.pnl));
  if (out.some((x) => x.ok)) guardar('resumen', out);
  return out;
}

/* Detalle: posiciones abiertas, operaciones de 30 dias, activos por PnL, win rate. */
export async function detalleDe(a) {
  const c = leer('det:' + a); if (c) return c;
  const [cs, fills, spot] = await Promise.all([
    info({ type: 'clearinghouseState', user: a }),
    info({ type: 'userFills', user: a }).catch(() => null),
    info({ type: 'spotClearinghouseState', user: a }).catch(() => ({ balances: [] }))
  ]);
  const desde = Date.now() - 30 * DIA;
  const fillsOk = Array.isArray(fills);
  const ops = (fills || []).filter((f) => num(f.time) >= desde).map((f) => ({
    coin: String(f.coin || '').replace(/^xyz:/, ''), dir: f.dir || '', sz: num(f.sz), px: num(f.px), pnl: num(f.closedPnl), t: num(f.time), hash: f.hash && !/^0x0+$/.test(f.hash) ? f.hash : null
  }));
  const cierres = ops.filter((o) => /Close|Liquidat/i.test(o.dir) && o.pnl !== 0);
  const win = cierres.length ? Math.round(cierres.filter((o) => o.pnl > 0).length / cierres.length * 100) : null;
  const porCoin = {}; for (const o of ops) porCoin[o.coin] = (porCoin[o.coin] || 0) + o.pnl;
  const activos = Object.entries(porCoin).map(([coin, pnl]) => ({ coin, pnl })).filter((x) => x.pnl !== 0).sort((x, y) => Math.abs(y.pnl) - Math.abs(x.pnl)).slice(0, 6);
  const mejor = cierres.reduce((m, o) => o.pnl > m ? o.pnl : m, 0);
  const pos = (cs.assetPositions || []).map((p) => p.position).filter((p) => p && num(p.szi) !== 0).map((p) => ({
    coin: String(p.coin || '').replace(/^xyz:/, ''), lado: num(p.szi) > 0 ? 'Long' : 'Short', sz: Math.abs(num(p.szi)), entry: num(p.entryPx), valor: num(p.positionValue), upnl: num(p.unrealizedPnl), lev: p.leverage ? num(p.leverage.value) : 0
  })).sort((x, y) => y.valor - x.valor);
  const spotBal = (spot.balances || []).map((b) => ({ coin: b.coin, total: num(b.total) })).filter((b) => b.total > 0 && b.coin !== 'USDC').slice(0, 8);
  // Agrupar ejecuciones del mismo minuto, moneda y sentido (los bots trocean las ordenes).
  const grp = []; for (const o of ops) { const g = grp[grp.length - 1]; const min = Math.floor(o.t / 60000);
    if (g && g.coin === o.coin && g.dir === o.dir && g.min === min) { g.px = (g.px * g.sz + o.px * o.sz) / (g.sz + o.sz); g.sz += o.sz; g.pnl += o.pnl; g.n++; }
    else grp.push({ ...o, min, n: 1 }); }
  const v = { pos, ops: grp.slice(0, 40), nOps: ops.length, win, activos, mejor, spot: spotBal, fillsOk, margen: num((cs.marginSummary || {}).accountValue) };
  if (fillsOk) guardar('det:' + a, v);
  return v;
}

export const explorador = (a) => 'https://app.hyperliquid.xyz/explorer/address/' + a;
export const exploradorTx = (h) => 'https://app.hyperliquid.xyz/explorer/tx/' + h;
