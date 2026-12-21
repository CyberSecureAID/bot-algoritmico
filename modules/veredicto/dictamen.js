/* dictamen.js — El Veredicto: funde las lecturas que YA exportan las herramientas de pago en UN solo dictamen.
   No reinventa ninguna: llama a la misma lectura que usa cada sección.
   - VWAP Pro:    leerVWAP + ladoVWAP + scoreVWAP   (modules/institutional/vwap-analista.js)
   - S Trend Bot: evaluarVelas + estadoDe + referenciaDe (da también entrada/stop/objetivo)
   - Confluence:  leerConfluencia sobre RSI + MACD + Estocástico
   Devuelve { dir, conf, entry, stop, tgt, votos, es:{...}, en:{...} } en el MISMO formato que
   consume el panel del analista (renderAnalista): { v, lead, steps:[], risk }. */

import { leerVWAP, scoreVWAP, ladoVWAP } from '../institutional/vwap-analista.js?v=8';
import { evaluarVelas, estadoDe, referenciaDe, DEFAULTS } from '../strendbot/estrategia.js?v=22';
import { leerConfluencia } from '../confluence/indicadores.js?v=3';
import { buscarInd, cfgInicial } from '../indicadores/libreria.js?v=7';
import { tendenciaDominante } from '../catalyst/deteccion.js?v=11';   // Catalyst: tendencia estructural (alcista/bajista)

/* Peso de cada herramienta en el dictamen (fiabilidad relativa). S Trend manda (tendencia + niveles reales). */
const PESO = { 'S Trend Bot': 1.2, 'VWAP Pro': 1.0, 'Confluence': 1.0, 'Catalyst': 0.8 };

function fmt(p) {
  if (p == null || !isFinite(p)) return '--';
  const a = Math.abs(p);
  const d = a >= 1000 ? 2 : a >= 1 ? 2 : a >= 0.1 ? 4 : a >= 0.01 ? 5 : 7;
  return Number(p).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
const NOM = { 'VWAP Pro': 'VWAP Pro', 'S Trend Bot': 'S Trend Bot', 'Confluence': 'Confluence', 'Catalyst': 'Catalyst' };
const LADO_ES = { long: 'largo', short: 'corto', wait: 'espera' };
const LADO_EN = { long: 'long', short: 'short', wait: 'wait' };

/* Cada herramienta devuelve su voto normalizado: { tool, lado: 'long'|'short'|'wait', score 0..100, nota } */
function votoVWAP(velas, precio) {
  try {
    const m = leerVWAP(velas, precio);
    if (!m) return null;
    const lado = ladoVWAP(m);
    return { tool: 'VWAP Pro', lado, score: Math.round(scoreVWAP(m)) };
  } catch (_) { return null; }
}
function votoSTrend(velas) {
  try {
    const ST = evaluarVelas(velas, DEFAULTS.in);
    if (!ST) return null;
    const est = estadoDe(velas, ST);
    const ref = referenciaDe(velas, ST, est);
    const lado = (ref && ref.entry != null) ? (ref.bear ? 'short' : 'long') : 'wait';
    // est: 5=rechazo reciente, 4=posición nueva, 3=dentro, 2=toca, 1=cerca, 0=lejos
    const score = est >= 4 ? 90 : est === 3 ? 82 : est === 2 ? 74 : est === 1 ? 58 : 42;
    return { tool: 'S Trend Bot', lado, score, ref };
  } catch (_) { return null; }
}
function votoCatalyst(velas) {
  try {
    const t = tendenciaDominante(velas);   // 'alcista' | 'bajista'
    const lado = t === 'alcista' ? 'long' : t === 'bajista' ? 'short' : 'wait';
    return { tool: 'Catalyst', lado, score: 62 };   // tendencia estructural: siempre elige lado, confianza media
  } catch (_) { return null; }
}
function votoConfluencia(velas) {
  try {
    const slots = ['rsi', 'macd', 'stoch'].map((id) => { const def = buscarInd(id); return def ? { def, cfg: cfgInicial(def) } : null; }).filter(Boolean);
    if (!slots.length) return null;
    const c = leerConfluencia(slots, velas, 'es');
    if (!c) return null;
    const lado = c.veredicto === 'bull' ? 'long' : c.veredicto === 'bear' ? 'short' : 'wait';
    const score = c.fuerza >= 3 ? 90 : c.fuerza >= 2 ? 72 : 46;
    return { tool: 'Confluence', lado, score, fuerza: c.fuerza };
  } catch (_) { return null; }
}

export function calcularDictamen(velas, precio) {
  if (!velas || velas.length < 40) return null;
  const px = precio || velas[velas.length - 1].close;
  const vVwap = votoVWAP(velas, px);
  const vTrend = votoSTrend(velas);
  const vConf = votoConfluencia(velas);
  const vCat = votoCatalyst(velas);
  const votos = [vVwap, vTrend, vConf, vCat].filter(Boolean);
  if (!votos.length) return null;
  votos.forEach((v) => { v.peso = PESO[v.tool] || 1; });

  let L = 0, S = 0;
  votos.forEach((v) => { const w = v.score * v.peso; if (v.lado === 'long') L += w; else if (v.lado === 'short') S += w; });
  let dir = L > S ? 'long' : S > L ? 'short' : 'wait';
  if (L === 0 && S === 0) dir = 'wait';   // nadie se moja -> ESPERAR

  const acuerdo = votos.filter((v) => v.lado === dir);
  const enContra = votos.filter((v) => v.lado !== dir && v.lado !== 'wait');
  let conf = 0;
  if (dir !== 'wait' && acuerdo.length) {
    const wTot = votos.reduce((a, v) => a + v.peso, 0);
    const wAcu = acuerdo.reduce((a, v) => a + v.peso, 0);
    const promP = acuerdo.reduce((a, v) => a + v.score * v.peso, 0) / wAcu;   // calidad media PONDERADA de quien coincide
    conf = Math.round(promP * (wAcu / wTot));                                  // × cuánto peso total coincide
    const wContra = enContra.reduce((a, v) => a + v.peso, 0);
    if (wContra) conf = Math.max(0, conf - Math.round(14 * wContra));          // penaliza según el peso que va en contra
  }
  conf = Math.max(0, Math.min(100, conf));

  // Niveles: si S Trend coincide con la dirección, usamos su entrada/stop/objetivo (reales, con su R:R).
  let entry = null, stop = null, tgt = null;
  const refT = vTrend && vTrend.ref;
  if (refT && refT.entry != null && ((refT.bear ? 'short' : 'long') === dir)) { entry = refT.entry; stop = refT.stop; tgt = refT.tgt; }

  const dirTxtES = { long: 'LARGO', short: 'CORTO', wait: 'ESPERAR' }[dir];
  const dirTxtEN = { long: 'LONG', short: 'SHORT', wait: 'WAIT' }[dir];
  const vES = dir === 'wait' ? 'ESPERAR' : `${dirTxtES} · ${conf}%`;
  const vEN = dir === 'wait' ? 'WAIT' : `${dirTxtEN} · ${conf}%`;

  // Desglose (una línea por herramienta): coincide / discrepa / neutral.
  const pasoES = votos.map((v) => {
    const mark = v.lado === dir && dir !== 'wait' ? 'coincide' : v.lado === 'wait' ? 'neutral' : 'discrepa';
    return `${NOM[v.tool]}: ${LADO_ES[v.lado]} (${v.score}) · ${mark}`;
  });
  const pasoEN = votos.map((v) => {
    const mark = v.lado === dir && dir !== 'wait' ? 'agrees' : v.lado === 'wait' ? 'neutral' : 'disagrees';
    return `${NOM[v.tool]}: ${LADO_EN[v.lado]} (${v.score}) · ${mark}`;
  });

  let leadES, leadEN;
  if (dir === 'wait') {
    leadES = `Tus herramientas no se ponen de acuerdo ahora mismo, así que el dictamen es ESPERAR. Entra solo cuando dos o más apunten al mismo lado.`;
    leadEN = `Your tools do not agree right now, so the verdict is WAIT. Only act when two or more point the same way.`;
  } else {
    const nivelES = entry != null ? ` Plan de S Trend Bot: entrada ${fmt(entry)}, stop ${fmt(stop)}, objetivo ${fmt(tgt)}.` : '';
    const nivelEN = entry != null ? ` S Trend Bot plan: entry ${fmt(entry)}, stop ${fmt(stop)}, target ${fmt(tgt)}.` : '';
    leadES = `${acuerdo.length} de ${votos.length} herramientas coinciden en ${dirTxtES} (confianza ${conf}%).${nivelES}`;
    leadEN = `${acuerdo.length} of ${votos.length} tools agree on ${dirTxtEN} (confidence ${conf}%).${nivelEN}`;
  }

  const riskES = 'Es un análisis que funde tus herramientas, no una promesa. Usa siempre stop y arriesga solo lo que puedas perder.';
  const riskEN = 'This fuses your tools into one read, it is not a promise. Always use a stop and risk only what you can lose.';

  return {
    dir, conf, entry, stop, tgt, votos,
    es: { v: vES, lead: leadES, steps: pasoES, risk: riskES },
    en: { v: vEN, lead: leadEN, steps: pasoEN, risk: riskEN }
  };
}
