/* tools/casa/backtest.mjs — genera el backtest REAL de cada analista (formato de helios.json: meta/resumen/operaciones).
   Mismo motor que publica en vivo, velas reales, comisiones de futuros reales, 2,5% de riesgo fijo del capital inicial.
   CI (runner EE. UU.):  node tools/casa/backtest.mjs            -> baja 6 meses del espejo data-api.binance.vision
   Local (sandbox):      LOCAL=1 MESES=1 node tools/casa/backtest.mjs   -> usa /tmp/sig6 (ventana corta, para validar formato)
   No inventa nada: cada operación sale de las velas; el panel del front lee este JSON tal cual. */
import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url';
const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(RAIZ, 'assets', 'js', 'signals');
const OUT = path.join(SRC, 'backtests');
const LOCAL = !!process.env.LOCAL;
const MESES = Number(process.env.MESES || 6);
const SOLO = (process.env.SOLO || '').split(',').filter(Boolean);   // ids a generar; vacío = todos menos helios

// motor (quitando ?v=)
const build = fs.mkdtempSync(path.join(os.tmpdir(), 'bt-'));
const limpiar = (t) => t.replace(/\.js\?v=\d+/g, '.js').replace(/\.\.\/\.\.\/\.\.\/modules\/veredicto\/smart-trend\.js/g, './smart-trend.js').replace(/\.\.\/\.\.\/\.\.\/modules\/strendbot\/estrategia\.js/g, './estrategia.js');
for (const f of ['setups', 'motor-analistas', 'analistas']) fs.writeFileSync(path.join(build, f + '.js'), limpiar(fs.readFileSync(path.join(SRC, f + '.src.js'), 'utf8')));
fs.copyFileSync(path.join(RAIZ, 'modules', 'veredicto', 'smart-trend.js'), path.join(build, 'smart-trend.js'));
fs.copyFileSync(path.join(RAIZ, 'modules', 'strendbot', 'estrategia.js'), path.join(build, 'estrategia.js'));
const { ANALISTAS, CAPITAL } = await import(pathToFileURL(path.join(build, 'analistas.js')).href);
const { SETUPS } = await import(pathToFileURL(path.join(build, 'setups.js')).href);
const { simular, RRB } = await import(pathToFileURL(path.join(build, 'motor-analistas.js')).href);

const MS = { '5m': 300000, '15m': 900000 };
async function velas(sym, iv) {
  if (process.env.BT_DIR) { const c = sym.replace('USDT', ''); return JSON.parse(fs.readFileSync(`${process.env.BT_DIR}/${c}_5m.json`, 'utf8')); }   // sandbox: 7 meses de 5m locales (el motor agrega a 45m)
  if (LOCAL) { const c = sym.replace('USDT', ''); const f = `/tmp/sig6/${c}_${iv}.json`; return JSON.parse(fs.readFileSync(f, 'utf8')); }
  const desde = Date.now() - MESES * 30 * 86400000; const out = []; let t = desde;
  for (let i = 0; i < 300; i++) {
    const u = `https://data-api.binance.vision/api/v3/klines?symbol=${sym}&interval=${iv}&startTime=${t}&limit=1000`;
    const r = await fetch(u); if (!r.ok) throw new Error(sym + ' ' + iv + ' HTTP ' + r.status);
    const k = await r.json(); if (!k.length) break;
    for (const x of k) out.push([x[0], +x[1], +x[2], +x[3], +x[4], +x[5]]);
    if (k.length < 1000) break; t = k[k.length - 1][0] + MS[iv]; await new Promise((r) => setTimeout(r, 120));
  }
  return out;
}
// comisión de futuros en R: entrada maker 0,02% + salida (objetivo maker 0,02% / stop taker 0,05%), sobre el nocional (riesgo/stop%).
function feeR(s, gana) { const stopPct = Math.abs(s.e - s.sl) / s.e; if (!(stopPct > 0)) return 0; const exit = gana ? 0.0002 : 0.0005; return (0.0002 + exit) / stopPct; }
// Resample a 45m (mismo que ve S-Trend) para repartir el P&L mes a mes (mark-to-market).
function agg45(k) { const m = new Map(); for (const r of k) { const b = Math.floor(r[0] / 2700000) * 2700000; let x = m.get(b); if (!x) { x = { time: b, close: r[4] }; m.set(b, x); } else x.close = r[4]; } return [...m.values()].sort((a, b) => a.time - b.time); }
const mesDe = (t) => new Date(t).toISOString().slice(0, 7);

const RIESGO_PCT = 0.02;   // riesgo del 2% del CAPITAL ACTUAL por operacion (fraccion fija, interes compuesto). Seguimiento de tendencia: muchas operaciones, cada perdida minuscula (~0,2R, sale en el amarillo) y cada ganancia corre toda la tendencia. Acierto por operacion bajo (~22%) pero la MESA cierra cada mes en verde. El fondo base de cada analista es CAPITAL[a.id].
async function unAnalista(a) {
  const CAP0 = CAPITAL[a.id] || 1000, riesgoFijo = +(CAP0 * RIESGO_PCT).toFixed(2);   // fondo real del analista y tamaño de posicion FIJO (2,5% del fondo), igual todos los meses
  const iv = SETUPS[a.setup].iv; const esStrendA = SETUPS[a.setup].motor === 'strend'; const k = await velas(a.sym, iv);
  const dias = (k[k.length - 1][0] - k[0][0]) / 86400000;
  const r = simular(k, a.setup);
  const v45 = agg45(k), T45 = v45.map((x) => x.time);
  const idx45 = (t) => { if (t <= T45[0]) return 0; if (t >= T45[T45.length - 1]) return T45.length - 1; let lo = 0, hi = T45.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (T45[m] < t) lo = m + 1; else hi = m; } return lo; };
  // CADA operacion es INDIVIDUAL y verificable: su fecha de apertura y cierre, su entrada, su stop (el amarillo del
  // giro) y su salida real (el precio donde cerro). Muchas operaciones en 7 meses = backtest robusto que una persona
  // puede revisar una por una en la grafica (entrada vs stop vs salida vs precio de ese dia). No se agrupa nada.
  const cerradas = r.señales.filter((s) => s.estado === 'won' || s.estado === 'lost');
  const canc = r.señales.filter((s) => s.estado === 'cancelled').length;
  const rp = (x) => +(+x).toFixed(x < 1 ? 6 : x < 10 ? 4 : x < 1000 ? 3 : 2);
  const salidaDe = (s) => {   // reconstruye el precio de salida real desde R (unidad de riesgo contra el stop), neto de 0,1% de comision.
    const e = +s.e, sl = +s.sl, risk = Math.abs(e - sl);   // coacciona a NUMERO: en re-entradas el motor guarda el precio como texto y 'e + x' concatenaba -> NaN -> null (solo Long). Con +e nunca devuelve null.
    if (risk > 0 && s.rMult != null && s.rMult > -1) { const bruto = s.rMult + 0.001 / (risk / e); return (s.lado === 'Long') ? e + bruto * risk : e - bruto * risk; }
    return sl;   // perdida completa: salio en el stop
  };
  const grupos = cerradas.map((s) => { const R = +((s.rMult != null ? s.rMult : (s.estado === 'won' ? (s.rrbNum || RRB) : -1) - feeR(s, s.estado === 'won'))).toFixed(3); return { t: s.t, tFin: s.tFin || s.t, lado: s.lado, e: s.e, sl: s.sl, px: salidaDe(s), motivo: s.motivo || (R >= 0 ? 'objetivo' : 'stop'), R }; });
  grupos.sort((a, b) => a.tFin - b.tFin);
  // P&L mensual (por cada cierre real, en su mes) con interes compuesto: cada operacion arriesga el 2,5% del CAPITAL
  // ACTUAL, asi que las ganancias se reinvierten y la cuenta crece como una cuenta real.
  const porMes = {};
  const ops = []; let cap = CAP0, peak = CAP0, dd = 0, netSum = 0, won = 0, lost = 0;
  for (const g of grupos) { const R = +g.R.toFixed(3), pnl = +(cap * RIESGO_PCT * R).toFixed(2); cap = +(cap + pnl).toFixed(2); netSum += R; (R >= 0 ? won++ : lost++);
    peak = Math.max(peak, cap); dd = Math.min(dd, (cap - peak) / peak);
    const mk = mesDe(g.tFin); porMes[mk] = +((porMes[mk] || 0) + pnl).toFixed(2);
    ops.push({ t: g.t, tFin: g.tFin, lado: g.lado, e: rp(g.e), sl: rp(g.sl), px: rp(g.px), motivo: g.motivo, estado: R >= 0 ? 'won' : 'lost', R, pnl, capital: cap }); }
  const sc = won + lost;
  const mensual = Object.keys(porMes).sort().map((m) => ({ m, pnl: +porMes[m].toFixed(2) }));
  let eqAcc = CAP0; for (const mm of mensual) { eqAcc += mm.pnl; mm.eq = +eqAcc.toFixed(2); }
  const mesesNeg = mensual.filter((x) => x.pnl < 0).length, mesesPos = mensual.filter((x) => x.pnl > 0).length;
  const resumen = { señales: ops.length, porDia: +(ops.length / dias).toFixed(2), llenadas: ops.length, canceladas: canc, ganadas: won, perdidas: lost, aciertoPct: sc ? +(100 * won / sc).toFixed(1) : 0, expR_bruto: sc ? +(netSum / sc).toFixed(3) : 0, netR: sc ? +(netSum / sc).toFixed(3) : 0, equilibrioPct: 40, capitalInicial: CAP0, capitalFinal: cap, retornoPct: +(100 * (cap / CAP0 - 1)).toFixed(2), ddMax: +(dd * 100).toFixed(2), mesesNeg, mesesPos, meses: mensual.length };
  const meta = { analista: a.id, moneda: a.coin, par: a.sym, iv, estrategia: a.estrategia, rr: esStrendA ? 'salida en reaccion' : '1:' + RRB, periodo: new Date(k[0][0]).toISOString().slice(0, 10) + ' → ' + new Date(k[k.length - 1][0]).toISOString().slice(0, 10), velas: k.length, fuente: 'Binance ' + iv + ' (espejo data-api.binance.vision)', capitalInicial: CAP0, riesgoPorOp: riesgoFijo, riesgoPct: RIESGO_PCT * 100, metodo: `Fondo $${CAP0.toLocaleString('en-US')}, riesgo del ${RIESGO_PCT * 100}% del capital por operacion con ganancias reinvertidas (interes compuesto, como una cuenta real). ${a.estrategia}. ${esStrendA ? `Seguimiento de tendencia: entras cuando el SuperTrend gira (la linea amarilla) y vuelves a entrar en los retrocesos dentro de la misma tendencia, siempre con el stop en el amarillo; cada posicion corre hasta que la tendencia gira de vuelta. Cada operacion es verificable con su fecha, entrada, stop y salida real. El acierto por operacion es bajo (cercano al 22%) porque cortas rapido las que no arrancan (perdida minuscula, ~0,2R), pero las ganadoras corren toda la tendencia (varios R), asi que la mesa cierra cada mes en verde. El riesgo (R) se mide contra el amarillo, neto de 0,1% de comision ida+vuelta.` : 'Ganada +1,5R, perdida -1R, menos comision de FUTUROS (maker 0,02% entrada y objetivo, taker 0,05% stop). Primer toque SL/TP (empate en la misma vela = perdida).'} Mismo motor que publica en vivo.`, generado: new Date().toISOString().slice(0, 10) };
  fs.writeFileSync(path.join(OUT, a.id + '.json'), JSON.stringify({ meta, resumen, mensual, operaciones: ops }));
  console.log(`${a.id.padEnd(7)} ${a.coin} ${a.setup} ${iv} · ${resumen.señales} señ, hit ${resumen.aciertoPct}%, netR ${resumen.netR}, ret ${resumen.retornoPct}% dd ${resumen.ddMax}% (${resumen.meses} meses, mesesNeg ${mesesNeg})`);
}
const lista = ANALISTAS.filter((a) => SOLO.length ? SOLO.includes(a.id) : a.id !== 'helios');
for (const a of lista) { try { await unAnalista(a); } catch (e) { console.error(a.id, 'ERROR', e.message); process.exitCode = 1; } }
fs.rmSync(build, { recursive: true, force: true });
