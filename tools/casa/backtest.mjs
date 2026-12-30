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
const { ANALISTAS } = await import(pathToFileURL(path.join(build, 'analistas.js')).href);
const { SETUPS } = await import(pathToFileURL(path.join(build, 'setups.js')).href);
const { simular, RRB } = await import(pathToFileURL(path.join(build, 'motor-analistas.js')).href);

const MS = { '5m': 300000, '15m': 900000 };
async function velas(sym, iv) {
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

const RIESGO_PCT = 0.01, CAP0 = 1000;   // riesgo 1% del SALDO del momento (compuesto). S-Trend abre varias entradas por tendencia (madre + toques a la linea de reaccion + diaria), asi que ~1% por entrada equivale a varios % por idea. A 2,5% por entrada el interes compuesto se dispara (irreal) y el bajon pasa del -90%.
async function unAnalista(a) {
  const iv = SETUPS[a.setup].iv; const esStrendA = SETUPS[a.setup].motor === 'strend'; const k = await velas(a.sym, iv);
  const dias = (k[k.length - 1][0] - k[0][0]) / 86400000;
  const r = simular(k, a.setup);
  const v45 = agg45(k), T45 = v45.map((x) => x.time);
  const idx45 = (t) => { if (t <= T45[0]) return 0; if (t >= T45[T45.length - 1]) return T45.length - 1; let lo = 0, hi = T45.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (T45[m] < t) lo = m + 1; else hi = m; } return lo; };
  const ops = []; let cap = CAP0, peak = CAP0, dd = 0; const porMes = {};
  let grossSum = 0, netSum = 0, won = 0, lost = 0, canc = 0, exp = 0;
  for (const s of [...r.señales].sort((x, y) => (x.tFin || x.t) - (y.tFin || y.t))) {
    if (s.estado === 'active') continue;   // operacion aun abierta al final de la ventana: no puntua en el backtest cerrado
    let R = 0, pnl = 0;
    if (s.estado === 'won' || s.estado === 'lost') {
      const gana = s.estado === 'won'; let gross;
      if (s.rMult != null) { gross = s.rMult; R = s.rMult; }   // S-Trend 2.0: R variable (hold-to-flip); el motor ya resta 0,1% de comision (ida+vuelta)
      else { gross = gana ? (s.rrbNum || RRB) : -1; R = +(gross - feeR(s, gana)).toFixed(3); }
      const riesgo = cap * RIESGO_PCT; pnl = +(R * riesgo).toFixed(2); cap = +(cap + pnl).toFixed(2); grossSum += gross; netSum += R; gana ? won++ : lost++;
      // P&L mensual MARK-TO-MARKET: se reparte por los meses que la operacion estuvo VIVA (no todo en el cierre),
      // repartido segun el movimiento de precio de cada mes. Asi el mes a mes refleja lo que vivio la cuenta.
      const dir = s.lado === 'Long' ? 1 : -1, risk0 = Math.abs(s.e - s.sl);
      const exitP = s.rMult != null ? s.e + dir * s.rMult * risk0 : (gana ? s.tp : s.sl), totalMove = exitP - s.e;
      const ei = idx45(s.t), xi = idx45(s.tFin || s.t);
      if (!(Math.abs(totalMove) > 1e-9) || xi <= ei) { const mk = mesDe(s.tFin || s.t); porMes[mk] = (porMes[mk] || 0) + pnl; }
      else { let prev = s.e; for (let j = ei + 1; j <= xi; j++) { const cur = j === xi ? exitP : v45[j].close; const mk = mesDe(v45[j].time); porMes[mk] = (porMes[mk] || 0) + pnl * ((cur - prev) / totalMove); prev = cur; } }
    } else if (s.estado === 'cancelled') canc++; else exp++;
    peak = Math.max(peak, cap); dd = Math.min(dd, (cap - peak) / peak);
    ops.push({ t: s.tFin || s.t, lado: s.lado, e: +(+s.e).toFixed(s.e < 10 ? 4 : s.e < 1000 ? 2 : 4), sl: s.sl, tp: s.tp, estado: s.estado, R, pnl, capital: cap });
  }
  const sc = won + lost;
  const mensual = Object.keys(porMes).sort().map((m) => ({ m, pnl: +porMes[m].toFixed(2) }));
  let eqAcc = CAP0; for (const mm of mensual) { eqAcc += mm.pnl; mm.eq = +eqAcc.toFixed(2); }
  const mesesNeg = mensual.filter((x) => x.pnl < 0).length, mesesPos = mensual.filter((x) => x.pnl > 0).length;
  const resumen = { señales: r.señales.length, porDia: +(r.señales.length / dias).toFixed(2), llenadas: r.señales.length - canc, canceladas: canc, ganadas: won, perdidas: lost, aciertoPct: sc ? +(100 * won / sc).toFixed(1) : 0, expR_bruto: sc ? +(grossSum / sc).toFixed(3) : 0, netR: sc ? +(netSum / sc).toFixed(3) : 0, equilibrioPct: 40, capitalInicial: CAP0, capitalFinal: cap, retornoPct: +(100 * (cap / CAP0 - 1)).toFixed(2), ddMax: +(dd * 100).toFixed(2), mesesNeg, mesesPos, meses: mensual.length };
  const meta = { analista: a.id, moneda: a.coin, par: a.sym, iv, estrategia: a.estrategia, rr: esStrendA ? 'hold-to-flip' : '1:' + RRB, periodo: new Date(k[0][0]).toISOString().slice(0, 10) + ' → ' + new Date(k[k.length - 1][0]).toISOString().slice(0, 10), velas: k.length, fuente: 'Binance ' + iv + ' (espejo data-api.binance.vision)', capitalInicial: CAP0, riesgoPorOp: +(CAP0 * RIESGO_PCT).toFixed(2), riesgoPct: RIESGO_PCT * 100, metodo: `Capital inicial $${CAP0}, riesgo del ${RIESGO_PCT * 100}% del saldo del momento por operacion (interes compuesto). ${a.estrategia}. ${esStrendA ? 'Hold-to-flip: la operacion madre y cada entrada añadida (los toques a la linea de reaccion + una diaria) se mantienen hasta la alerta contraria, sin objetivo fijo, con el stop en la linea amarilla que trailea; R variable, neto de 0,1% de comision ida+vuelta. Sin break-even. Como se abren varias entradas por tendencia, el 1% por entrada equivale a varios % por idea.' : 'Ganada +1,5R, perdida -1R, menos comision de FUTUROS (maker 0,02% entrada y objetivo, taker 0,05% stop). Primer toque SL/TP (empate en la misma vela = perdida).'} Mismo motor que publica en vivo.`, generado: new Date().toISOString().slice(0, 10) };
  fs.writeFileSync(path.join(OUT, a.id + '.json'), JSON.stringify({ meta, resumen, mensual, operaciones: ops }));
  console.log(`${a.id.padEnd(7)} ${a.coin} ${a.setup} ${iv} · ${resumen.señales} señ, hit ${resumen.aciertoPct}%, netR ${resumen.netR}, ret ${resumen.retornoPct}% dd ${resumen.ddMax}% (${resumen.meses} meses, mesesNeg ${mesesNeg})`);
}
const lista = ANALISTAS.filter((a) => SOLO.length ? SOLO.includes(a.id) : a.id !== 'helios');
for (const a of lista) { try { await unAnalista(a); } catch (e) { console.error(a.id, 'ERROR', e.message); process.exitCode = 1; } }
fs.rmSync(build, { recursive: true, force: true });
