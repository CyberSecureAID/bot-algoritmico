/* catalyst.js — Servicio "Catalyst" de Analisis.
 *
 * Grafica de acciones de EE.UU. (como TC2000) con las 6 estrategias de opciones.
 * NO reinventa la grafica: reusa la MISMA dinamica del resto de Analisis
 * (lightweight-charts, cruceta, logo watermark cco-marca, y la MISMA barra de
 * dibujo de Smart Pools / Multichart via montarBarra, con la que el usuario traza
 * la linea de tendencia que piden las estrategias). El analista Jesus da soporte
 * en vivo, sin revelar la estrategia. Terminologia LONG/SHORT.
 */

import { ESTRATEGIAS, porId } from './estrategias.js?v=5';
import { sma, bollinger, worden } from './indicadores.js?v=2';
import { leerCatalyst } from './analista.js?v=6';
import { cadenaOpciones } from './datos-opciones.js?v=6';
import { S1, s1Reset, s1Cargar, s1Evaluar, s1TiempoPerdido, s1Dibujar, s1FueraEval, zonaLimpia, ladoLimpio, s1Hover, s1DragStart, s1DragMove, s1DragEnd, s1SetDetectorCripto } from './estrategia1.js?v=48';
import { mensajeCripto } from './analista-cripto.js?v=19';
import { mensajeAcciones } from './analista-acciones.js?v=21';
import { detectarLineaCripto } from './linea-cripto.js?v=14';
import { dibujarMaxMinDia } from './maxmin-dia.js?v=4';
import { dibujarVWAP, vwapRead, vwapNota, abrirVWAPWin } from './vwap.js?v=7';
import { dibujarVolumen } from './volumen.js?v=1';
import { segundaLinea, dibujarTrendPlus } from './trend-plus.js?v=12';
import { detectarFVG, dibujarFVG } from '../../assets/js/fvg-overlay.js?v=1';   // mismo FVG de Sweep Reversal, compartido
import { R as REB, rReset, rEvaluar, rDibujar } from './estrategia-rebote.js?v=6';   // motor BIDIRECCIONAL de Rebote (estrategias 3 y 4)
import { leerIndicadores, balanceIndicadores } from './lectura-indicadores.js?v=2';   // el analista LEE los indicadores que el usuario encienda (incluido el Worden)
import { mensajeRebote } from './analista-rebote.js?v=6';                            // analista ESPECIALIZADO del Rebote
import { I as IMAN, iReset, iEvaluar } from './estrategia-iman.js?v=1';   // motor BIDIRECCIONAL de Efecto imán (Overshoot PUT / Oversell CALL)
import { mensajeIman } from './analista-iman.js?v=3';                     // analista ESPECIALIZADO del Efecto imán
s1SetDetectorCripto(detectarLineaCripto);   // CRIPTO usa su módulo de detección de línea INDEPENDIENTE; acciones el suyo (estrategia1.js). Mismo dibujo/animación/edición.
const esS1 = () => !!(S.estr && S.estr.id === 'cambio-alza');   // la ESTRATEGIA 1: MISMO motor de línea para acciones y cripto (estrategia1.js)
const esRebote = () => !!(S.estr && S.estr.id === 'rebote');   // REBOTE en el punto medio diario: UNA estrategia BIDIRECCIONAL (CALL al alza / PUT a la baja), el motor decide el sentido
const esIman = () => !!(S.estr && S.estr.id === 'iman');   // EFECTO IMÁN: UNA estrategia BIDIRECCIONAL (Overshoot -> PUT / Oversell -> CALL), el motor decide el sentido
const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
import * as D from './datos.js?v=24';
import { streamVelas } from '../trading-demo/datos.js?v=3';   // kline WebSocket de Binance (el shim lo enruta al espejo): VELA EN STREAM para cripto, como en Sweep/Multichart
import { abrirSelectorPares } from '../../assets/js/niveles/selector-pares.js?v=12';   // selector de monedas compartido (el de Liquidity Pools)
import { montarBarra } from '../../assets/js/niveles/barra.js?v=82';
import { N as NIV } from '../../assets/js/niveles/estado.js?v=1';
import { pintarCruceta } from '../../assets/js/niveles/cruceta.js?v=8';   // cruceta UNIFORME de toda la seccion
import { montarAjustes, aplicarLC } from '../../assets/js/ajustes-grafica.js?v=6';   // ⚙ ajustes de gráfica compartidos
import { serieVirtual, botonTipo, crearReplay, velasConReplay } from '../../assets/js/velas-replay.js?v=13';   // tipo de vela + replay (los mismos de Chart)
import { decimales as decPrecio, fmtPrecio as fmtPrecioU, formatoLC, aplicarEjeLC } from '../../assets/js/precio.js?v=3';   // formato de precio y eje UNIFORMES de la plataforma
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';   // botón ES / EN del aviso

const LIB = new URL('../trading-demo/vendor/lightweight-charts.standalone.production.js', import.meta.url).href;
const LOGO = new URL('../../assets/img/cco-marca.png', import.meta.url).href;   // watermark DecFreedom (como Multichart)
const AVATAR = new URL('../../assets/img/file_4-sellada.webp', import.meta.url).href;
const DISC_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;   // MISMA imagen del disclaimer de la plataforma
const $ = (id) => document.getElementById(id);
const anyTfOn = () => { try { return localStorage.getItem('catalyst_any_tf') === '1'; } catch (_) { return false; } };
function lib() { return window.LightweightCharts ? Promise.resolve(window.LightweightCharts) : new Promise((res, rej) => { const s = document.createElement('script'); s.src = LIB; s.onload = () => res(window.LightweightCharts); s.onerror = rej; document.head.appendChild(s); }); }

const IC = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  chev: '▾',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  present: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 5l7 7-7 7M5 5l7 7-7 7"/></svg>',
  ind: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h6M14 17h6"/><circle cx="15" cy="7" r="1.9" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.9" fill="currentColor" stroke="none"/><circle cx="12" cy="17" r="1.9" fill="currentColor" stroke="none"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
  // tabla de contratos (calls | strike | puts): el icono del boton Overview
  overview: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M12 4v16M3 10h18M3 15h18"/></svg>'
};

/* Temporalidades servidas como en Liquidity Pools: un boton con la TF actual que
   abre un menu en rejilla de 3 columnas con todas. */
const TFS = [{ id: '1m', n: '1m' }, { id: '3m', n: '3m' }, { id: '5m', n: '5m' }, { id: '15m', n: '15m' }, { id: '30m', n: '30m' }, { id: '1h', n: '1H' }, { id: '2h', n: '2H' }, { id: '4h', n: '4H' }, { id: '6h', n: '6H' }, { id: '1D', n: '1D' }, { id: '48h', n: '48H' }, { id: '1W', n: '1W' }];
const S = { tf: '15m', estr: ESTRATEGIAS[0], activo: D.ACTIVOS[0], lang: 'en', anOpen: true, chart: null, serie: null, ind: {}, indU: {}, anyTf: false, bbCfg: { period: 20, k: 2, maType: 'SMA', source: 'close', offset: 0, col: null, colUp: null, colLo: null, grosor: null, estilo: 'solid', estiloUp: 'solid', estiloLo: 'solid', fondo: 0, ilum: true, precision: 'default', labels: false, status: true, statusInputs: true, waitClose: true, oculto: false, diaHL: false }, maCfg: {}, vwapCfg: { on: false, volOn: false, source: 'hlc3', bands: false, bandK: 2, col: null, volUp: null, volDn: null, ilum: true }, trendPlus: false, showFvg: false, _fvgData: null, _fvgKey: '', feed: [], seq: 0, lastKey: '', velas: [], pin: null, barra: null, _raf: null, ovOpen: false, opc: { sym: null, cargando: false, error: null, data: null, exp: 0, gen: 0 } };

/* Cada FAMILIA de estrategia mira indicadores distintos: por eso la grafica cambia
   de verdad al pasar de una a otra. */
const GRUPO_IND = {
  // Cambio de tendencia: la LINEA DE TENDENCIA (trazada sola) + medias 20/40 para verla romper.
  // Sin Bollinger: asi el escenario se distingue a simple vista del de Rebote.
  // Bollinger (titulo de la diapositiva) con la CENTRAL = media de 20 (la de los requisitos). Nada mas.
  'Cambio de tendencia':   { ma20: 1, ma40: 0, ma100: 0, ma200: 0, bb: 1, worden: 0, pm: 0, trend: 1 },
  // Efecto iman: distancia a la media 20, Bollinger 15m y el Worden Stochastics como CONFIRMACION.
  'Efecto imán':           { ma20: 1, ma40: 0, ma100: 0, ma200: 0, bb: 1, worden: 1, pm: 0, trend: 0 },
  // Rebote en punto medio (Bounce): Bollinger + su media de 20 (= la LINEA CENTRAL = el punto medio).
  // La central es la MISMA MA20 iluminada de Trend Shift (se recicla, no se reinventa): por eso ma20:1 y
  // la banda media bbM queda oculta (se usa la MA20). Nada de MA 100/200. El punto medio del DIARIO se
  // marca ademas con su linea de referencia (rDibujar / lineaRebote) para verlo en toda temporalidad.
  'Rebote en punto medio': { ma20: 1, ma40: 0, ma100: 0, ma200: 0, bb: 1, worden: 0, pm: 0, trend: 0 }
};
/* Nombres de cada linea para el rotulo de la manito (dinamica de Multichart). */
const NOMBRE_IND = { ma20: 'MA 20', ma40: 'MA 40', ma100: 'MA 100', ma200: 'MA 200', trend: 'Trend line', bbA: 'Bollinger', bbB: 'Bollinger' };
const LADO_TXT = { call: { en: 'LONG', es: 'LONG' }, put: { en: 'SHORT', es: 'SHORT' } };
// Etiqueta de dirección: en ACCIONES (opciones) se antepone CALL (al LONG) o PUT (al SHORT);
// en CRIPTO solo LONG/SHORT (no son opciones). CALL = al alza, PUT = a la baja.
const ladoLabel = (lado, cripto) => { const base = lado === 'put' ? 'SHORT' : 'LONG'; return cripto ? base : ((lado === 'put' ? 'PUT ' : 'CALL ') + base); };
const fmtPx = (x) => { const p = (typeof S !== 'undefined' && S && S._prec != null) ? S._prec : 2; return '$' + Number(x).toLocaleString('en-US', { minimumFractionDigits: p, maximumFractionDigits: p }); };

/* ───────── disclaimer de entrada (una vez por navegador) ───────── */
function discOK() { try { return localStorage.getItem('catalyst_disc_ok') === '1'; } catch (_) { return false; } }
/* MISMA dinámica que el disclaimer de la plataforma (mostrarDisclaimer de
   analisis.js): mismas clases .an-modal / .an-disc, en inglés, con la imagen de
   marca (no la foto del analista). Solo cambia el texto, específico de Catalyst. */
function mostrarDisc() {
  const host = $('cat-overlay') || document.body;
  if (host.querySelector('#cat-disc')) return;
  const es = discEs(false);
  const m = document.createElement('div'); m.className = 'an-modal'; m.id = 'cat-disc';
  if (es) m.innerHTML = `
    <div class="an-modal-bg"></div>
    <div class="an-modal-card an-disc-card">
      <div class="an-disc-box">
        <img class="an-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'">
        <p>Catalyst muestra acciones de EE. UU., cripto, divisas y oro con indicadores, solo con fines informativos y educativos. Nada de esto es asesoría financiera, de inversión, legal ni fiscal, y no garantizamos ningún resultado, ganancia ni rendimiento. Operar conlleva un riesgo alto y puedes perder parte o todo tu capital. Cada decisión es tuya y solo tú eres responsable de ella.</p>
        <p>Esta sección incluye un <b>analista</b>, el Bot 5. Está aquí solo para <b>darte soporte</b>, con una lectura en vivo del mercado para que no ejecutes mal la estrategia que estés aplicando en ese momento. Nunca te dice qué comprar o vender y no garantiza ningún resultado. Las herramientas se entregan tal cual, sin garantía de ningún tipo, y parte de los datos puede venir de terceros. En la máxima medida que permita la ley, DecFreedom, sus dueños y afiliados no aceptan responsabilidad por ninguna pérdida o daño derivado del uso de esta plataforma. Al continuar aceptas este aviso y los Términos y Condiciones.</p>
        <label class="an-disc-chk"><input type="checkbox" id="cat-disc-agree"><span>He leído y acepto este aviso y los <b>Términos y Condiciones</b>. Entiendo que estas herramientas no garantizan ningún resultado y que las uso bajo mi entera responsabilidad.</span></label>
        <button class="an-pay gold an-disc-ok" id="cat-disc-ok" disabled style="opacity:.45;cursor:not-allowed">Aceptar</button>
      </div>
    </div>`;
  else m.innerHTML = `
    <div class="an-modal-bg"></div>
    <div class="an-modal-card an-disc-card">
      <div class="an-disc-box">
        <img class="an-disc-fl" src="${DISC_IMG}" alt="" onerror="this.style.display='none'">
        <p>Catalyst shows US stocks with indicators for informational and educational purposes only. Nothing here is financial, investment, legal or tax advice, and we do not guarantee any result, profit or performance. Trading carries substantial risk and you may lose part or all of your capital. Every decision is your own and you are solely responsible for it.</p>
        <p>This section includes an <b>analyst</b>, Jesús. He is here only to <b>support you</b>, with a live read of the market so you do not mis execute the strategy you are applying at that moment. He never tells you what to buy or sell and guarantees no result. Treat it as support, never as a recommendation.</p>
        <label class="an-disc-chk"><input type="checkbox" id="cat-disc-agree"><span>I have read and I accept this notice and the <b>Terms and Conditions</b>. I understand these tools do not guarantee any result and that I use them entirely at my own risk.</span></label>
        <button class="an-pay gold an-disc-ok" id="cat-disc-ok" disabled style="opacity:.45;cursor:not-allowed">Accept</button>
      </div>
    </div>`;
  host.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  botonIdiomaDisc(m.querySelector('.an-disc-card'), es, () => { m.remove(); mostrarDisc(); });
  const bg = m.querySelector('.an-modal-bg'); if (bg) bg.onclick = (e) => { e.preventDefault(); e.stopPropagation(); };
  const chk = $('cat-disc-agree'), ok = $('cat-disc-ok');
  chk.addEventListener('change', () => { if (chk.checked) { ok.removeAttribute('disabled'); ok.style.opacity = ''; ok.style.cursor = ''; } else { ok.setAttribute('disabled', ''); ok.style.opacity = '.45'; ok.style.cursor = 'not-allowed'; } });
  ok.onclick = () => { if (!chk.checked) return; try { localStorage.setItem('catalyst_disc_ok', '1'); } catch (_) {} m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
}

export async function abrirCatalyst() {
  if ($('cat-overlay')) return;
  estilos();
  const ov = document.createElement('div'); ov.id = 'cat-overlay';
  ov.innerHTML = `
    <div class="cat-top">
      <button class="cat-back" id="cat-back">${IC.back}Back</button>
      <div class="cat-sep"></div>
      <button class="cat-coin" id="cat-coin"><i class="cat-coin-lg" id="cat-coin-lg"></i><b id="cat-coin-id"></b><span id="cat-coin-nm"></span><em class="cat-chev">${IC.chev}</em></button>
      <button class="cat-tfsel" id="cat-tfsel"><b id="cat-tfsel-n">15m</b><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg></button>
      <div class="cat-pxbox"><b class="cat-px" id="cat-px">—</b><span class="cat-chg" id="cat-chg"></span></div>
      <button class="cat-ico" id="cat-tipo" title="Chart type"></button>
      <button class="cat-ico" id="cat-replay" title="Bar replay"></button>
      <button class="cat-cripto" id="cat-cripto" title="Cripto · Forex · Oro (Binance, gratis)"><i class="cat-cripto-ic" id="cat-cripto-ic"></i><span class="cat-cripto-nm" id="cat-cripto-nm">Crypto</span><em class="cat-chev">${IC.chev}</em></button>
      <div class="cat-strat" id="cat-strat"></div>
      <div class="cat-top-r">
        <button class="cat-s1ban" id="cat-s1ban" style="display:none" title="Go to 15m to complete the setup"><i></i>Go <em>15m</em></button>
        <button class="cat-ico cat-anbtn" id="cat-anbtn" title="Bot 5 (analyst)"><img src="${AVATAR}" alt="" onerror="this.style.display='none'"></button>
        <button class="cat-ico" id="cat-fvg" title="Mark FVG (imbalances)"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="8" height="5" rx="1"/><rect x="13" y="15" width="8" height="5" rx="1"/><path d="M7 9v6M17 9v6" opacity=".5"/></svg></button>
        <button class="cat-tplus" id="cat-tplus" title="Second-opinion trend line (opposite direction)">Trend<i>+</i></button>
        <span class="cat-src" id="cat-src" title="Fuente de datos / Data source"></span>
        <button class="cat-ico" id="cat-ovbtn" title="Overview · broker option chain">${IC.overview}</button>
        <button class="cat-ico" id="cat-anytf" title="Long/Short alert on any timeframe">${IC.bell}</button>
        <button class="cat-ico" id="cat-exp" title="Export image"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg></button>
      </div>
    </div>
    <div class="cat-stage">
      <div class="cat-cvwrap" id="cat-cvwrap">
        <div class="cat-cv" id="cat-cv"></div>
        <canvas class="cat-fx" id="cat-fx"></canvas>
        <canvas class="cat-cross" id="cat-cross"></canvas>
        <div class="cat-wm"><img src="${LOGO}" alt=""></div>
        <button class="cat-indbtn" id="cat-indbtn" title="Indicators"><i>${IC.ind}</i>Indicators<em class="cat-chev">${IC.chev}</em></button>
        <div class="cat-leg" id="cat-leg"></div>
        <div class="cat-pin" id="cat-pin" style="display:none"></div>
        <div class="cat-pin-box" id="cat-pin-box" style="display:none"></div>
        <div class="cat-osclabel" id="cat-osclabel">Worden Stochastics</div>
        <button class="cat-present" id="cat-present" title="Back to the latest price" style="display:none">${IC.present}</button>
        <div class="cat-spin" id="cat-spin">Loading…</div>
      </div>
      <aside class="cat-an-col" id="cat-an-col"></aside>
    </div>`;
  document.body.appendChild(ov);
  $('cat-back').onclick = cerrar;
  $('cat-anytf').onclick = menuAnyTf;
  $('cat-tplus').onclick = () => { S.trendPlus = !S.trendPlus; S._tpKey = null; if (S.trendPlus) S._tpGen = (S._tpGen || 0) + 1; $('cat-tplus').classList.toggle('on', S.trendPlus); };
  // FVG (desequilibrios): mismo botón que Sweep Reversal. OFF por defecto en Catalyst; aplica a las 3 estrategias (vive en la barra superior, no se resetea al cambiar de estrategia).
  { const fb = $('cat-fvg'); if (fb) fb.onclick = () => { S.showFvg = !S.showFvg; fb.classList.toggle('on', S.showFvg); }; }
  $('cat-s1ban').onclick = s1Pop;
  refrescarAnyTf();
  $('cat-anbtn').onclick = () => { if (S.ovOpen) { S.ovOpen = false; S.anOpen = true; } else { S.anOpen = !S.anOpen; } refrescarOv(); pintarAnalista(); };
  $('cat-ovbtn').onclick = () => { S.ovOpen = !S.ovOpen; if (S.ovOpen) { S.anOpen = true; refrescarOv(); cargarOpciones(); } else { refrescarOv(); } pintarAnalista(); };
  refrescarOv();
  { const be = $('cat-exp'); if (be) be.onclick = exportar; }
  $('cat-coin').onclick = (e) => { e.stopPropagation(); menuActivos(); };
  $('cat-cripto').onclick = (e) => { e.stopPropagation(); menuCripto(); };
  $('cat-tfsel').onclick = (e) => { e.stopPropagation(); menuTfs(); };
  $('cat-indbtn').onclick = (e) => { e.stopPropagation(); menuIndicadores(); };
  $('cat-present').onclick = vistaDefecto;
  if (S.estr && (S.estr.tfs || S.estr.tfEntrada)) S.tf = (S.estr.tfs && S.estr.tfs[0]) || S.estr.tfEntrada;   // arranca en la PRIMERA temporalidad de lectura (la 1 en 1h; el Rebote en 1D/Diario, obligatorio)
  try { S.senalar = localStorage.getItem('catalyst_senalar') === '1'; } catch (_) {}   // "señalar la entrada" recordado
  pintarCoin(); pintarCripto(); pintarSelActivo(); pintarFuente(); pintarTfs(); pintarStrat(); pintarAnalista();
  D.cargarLogosCripto().then(() => pintarCripto()).catch(() => {});   // logos de cripto (CoinGecko, caché del sitio)
  await montarChart();
  if (!S._timer) S._timer = setInterval(tic, 20000);
  // Al VOLVER a la pestaña (estaba oculta y el tic se saltaba para no gastar la clave compartida),
  // se refresca al instante en vez de esperar hasta 20s o tener que recargar la pagina a mano.
  if (!S._visListener) { S._visListener = true; try { document.addEventListener('visibilitychange', () => { if (!document.hidden) { try { tic(); } catch (_) {} } }); } catch (_) {} }
  S._raf = requestAnimationFrame(rafLoop);
  cargar();                        // asincrona: el spinner se encarga, NO bloquea la apertura
  if (!discOK()) mostrarDisc();    // disclaimer ENCIMA del overlay, sin bloquear la carga
}
function cerrar() {
  try { clearInterval(S._timer); } catch (_) {} S._timer = null;
  cerrarStreamCat(); try { S._rep && S._rep.destruir(); } catch (_) {} S._rep = null;
  try { cancelAnimationFrame(S._raf); } catch (_) {} S._raf = null;
  try { S.barra && S.barra.desmontar && S.barra.desmontar(); } catch (_) {} S.barra = null;
  try { quitarPip(); } catch (_) {}
  try { S.chart && S.chart.remove(); } catch (_) {} S.chart = null;
  const ov = $('cat-overlay'); if (ov) ov.remove();
}
function tic() {
  // Si la pestaña no está a la vista, NO se pide nada: no se gastan créditos de la clave
  // compartida mientras nadie mira. Al volver, el siguiente tic (o un cambio) lo retoma.
  if (typeof document !== 'undefined' && document.hidden) return;
  if (S._fetchAt && Date.now() - S._fetchAt > 150000) { cargar(true); return; }
  precioEnVivo();                                  // mueve la ultima vela (como un stream)
  if (esS1()) { const at = anyTfOn(); if (S.tf === '1h' || at) s1Evaluar(S.velas, S._r20, S.tf, at); else if (S.tf !== '15m' && S1.linea) S1._fuera = s1FueraEval(S.velas, S._r20, S1.linea.tipo, S.tf); }
  empujarFeed(); pintarAnalista(); actualizarEntrada(); actualizarPip();
}

/* ───────── top bar ───────── */
function pintarCoin() {
  const a = S._ultAccion || (S.activo && !S.activo.cripto ? S.activo : D.ACTIVOS[0]);
  $('cat-coin-id').textContent = a.s;
  $('cat-coin-nm').textContent = a.n;
  logoEn($('cat-coin-lg'), a);
}
/* Insignia del selector CRIPTO: logo de la moneda elegida + su símbolo (BTC, ETH, EUR, PAXG…);
   por defecto, el logo de Bitcoin y la palabra "Crypto". */
function pintarCripto() {
  const ic = $('cat-cripto-ic'), nm = $('cat-cripto-nm'); if (!ic || !nm) return;
  const a = S._ultCripto;
  ic.classList.remove('mono');
  ic.innerHTML = logoCriptoInner(a || D.CRIPTOS[0]);
  nm.textContent = a ? a.s : 'Crypto';
}
/* Atenúa el selector de la clase que NO estás viendo: si ves cripto, el de acciones se apaga,
   y si ves una acción, el de cripto se apaga. Pista visual de si estás en cripto o en Nasdaq. */
function pintarSelActivo() {
  const cr = !!(S.activo && S.activo.cripto);
  const coin = $('cat-coin'), crip = $('cat-cripto');
  if (coin) coin.classList.toggle('cat-sel-off', cr);     // viendo cripto -> acciones apagadas
  if (crip) crip.classList.toggle('cat-sel-off', !cr);    // viendo acción -> cripto apagada
}
/* Logo de una cripto/divisa/materia: imagen de CoinGecko (misma caché del sitio) con respaldo a
   coincap y, para las divisas (EUR, GBP), su MONEDA SVG; último recurso, monograma. */
function logoCriptoInner(a) {
  if (!a) return '';
  if (!a.cg && a.ico && D.ICONOS[a.ico]) return D.ICONOS[a.ico];
  const url = D.logoCriptoUrl(a), fb = D.logoCriptoFb(a);
  return `<img src="${url || fb}" alt="" referrerpolicy="no-referrer" loading="lazy" data-fb="${url ? fb : ''}" onerror="if(this.dataset.fb){this.src=this.dataset.fb;this.dataset.fb='';}else{this.style.display='none';if(this.parentNode)this.parentNode.classList.add('mono');}"><span>${(a.s || '').slice(0, 2)}</span>`;
}
/* Logo con cadena de respaldo FMP -> Parqet -> monograma, y object-fit:contain
   para que SIEMPRE quepa en su caja (no se desborde). */
function logoEn(el, a) {
  if (!el) return;
  el.classList.remove('mono');
  el.innerHTML = `<img src="${D.logoDe(a)}" alt="" referrerpolicy="no-referrer" loading="lazy" data-alt="${D.logoAlt(a)}" data-dom="${D.logoDom(a)}" data-fav="${D.logoFav(a)}" onerror="if(this.dataset.alt){this.src=this.dataset.alt;this.dataset.alt='';}else if(this.dataset.dom){this.src=this.dataset.dom;this.dataset.dom='';}else if(this.dataset.fav){this.src=this.dataset.fav;this.dataset.fav='';}else{this.style.display='none';this.parentNode.classList.add('mono');}"><span>${a.s.slice(0, 2)}</span>`;
}
/* ══════════════ EXPORTAR IMAGEN ══════════════
   Misma pieza que Sweep / Reaction: cabecera (logo de la moneda + par + tf + fecha +
   "Catalyst" + decfreedom.com), la GRÁFICA COMPLETA (velas + VWAP/volumen + los
   DIBUJOS del usuario de la barra) y la marca de agua. takeScreenshot() solo trae la
   lona de lightweight-charts, por eso se componen encima #cat-fx y la capa .nv-cvh. */
const BRAND_CAT = (() => { const im = new Image(); try { im.crossOrigin = 'anonymous'; } catch (_) {} im.src = LOGO; return im; })();
function _catLogoURLs() {
  const a = S.activo; if (!a) return [];
  const out = [];
  if (a.cripto) {
    try { const u = D.logoCriptoUrl(a); if (u) out.push(u); } catch (_) {}
    if (a.s) out.push('https://raw.githubusercontent.com/spothq/cryptocurrency-icons/master/128/color/' + String(a.s).toLowerCase() + '.png');
  } else {
    try { [D.logoDe(a), D.logoAlt(a), D.logoDom && D.logoDom(a), D.logoFav && D.logoFav(a)].forEach((u) => { if (u) out.push(u); }); } catch (_) {}
  }
  return out.filter(Boolean);
}
function _catCargarImg(url) {
  return new Promise((res) => {
    if (!url) return res(null);
    const im = new Image(); try { im.crossOrigin = 'anonymous'; } catch (_) {} im.referrerPolicy = 'no-referrer';
    im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null);
    im.src = url; setTimeout(() => res(im.naturalWidth ? im : null), 1800);
  });
}
async function _catLogoActivo() { for (const u of _catLogoURLs()) { const im = await _catCargarImg(u); if (im) return im; } return null; }
function _catListo(im) { return new Promise((res) => { if (!im) return res(null); if (im.complete && im.naturalWidth) return res(im); im.onload = () => res(im.naturalWidth ? im : null); im.onerror = () => res(null); setTimeout(() => res(im.naturalWidth ? im : null), 1200); }); }
function _catLienzo() {
  let shot = null; try { shot = S.chart.takeScreenshot(); } catch (_) { return null; }
  if (!shot || !shot.width) return null;
  const cw = shot.width, ch = shot.height, base = document.createElement('canvas'); base.width = cw; base.height = ch;
  const bg = base.getContext('2d'); try { bg.drawImage(shot, 0, 0); } catch (_) {}
  try { const fx = $('cat-fx'); if (fx && fx.width) bg.drawImage(fx, 0, 0, cw, ch); } catch (_) {}      // VWAP + volumen + trend+
  try { const nv = $('cat-cvwrap').querySelector('.nv-cvh'); if (nv && nv.width) bg.drawImage(nv, 0, 0, cw, ch); } catch (_) {}   // dibujos del usuario
  return base;
}
async function exportar() {
  if (!S.chart || !S.serie) return;
  const shot = _catLienzo(); if (!shot) return;
  const W = shot.width, H = shot.height, top = Math.max(56, Math.round(H * 0.085));
  const a = S.activo || {}, sym = a.s || '';
  const imgCoin = await _catLogoActivo();
  const imgWm = await _catListo(BRAND_CAT);
  const out = document.createElement('canvas'); out.width = W; out.height = H + top; const g = out.getContext('2d');
  g.fillStyle = '#05070a'; g.fillRect(0, 0, W, H + top);
  g.fillStyle = '#07080b'; g.fillRect(0, 0, W, top);
  g.fillStyle = '#E8B84B'; g.fillRect(0, 0, W, 3);
  const r = 15, cx = 20 + r, cy = Math.round(top * 0.47);
  if (imgCoin && imgCoin.width) { g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 7); g.closePath(); g.clip(); g.fillStyle = '#fff'; g.fill(); try { g.drawImage(imgCoin, cx - r, cy - r, r * 2, r * 2); } catch (_) {} g.restore(); }
  else { g.fillStyle = '#15181e'; g.beginPath(); g.arc(cx, cy, r, 0, 7); g.fill(); g.fillStyle = '#c9d1d9'; g.font = '800 14px "Plus Jakarta Sans",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText((sym || '?').slice(0, 1), cx, cy + 1); g.textBaseline = 'alphabetic'; }
  const tx = cx + r + 12; g.textAlign = 'left';
  g.font = '800 18px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillStyle = '#eaecef'; g.fillText(sym + (a.n ? '  ' + a.n : ''), tx, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText(String(S.tf).toUpperCase() + '  ·  ' + new Date().toLocaleString('en-US'), tx, cy + 15);
  g.textAlign = 'right'; g.font = '800 15px "Plus Jakarta Sans",system-ui,sans-serif'; g.fillStyle = '#E8B84B'; g.fillText('Catalyst', W - 18, cy - 3);
  g.font = '700 11px "IBM Plex Mono",monospace'; g.fillStyle = '#8b96a3'; g.fillText('decfreedom.com', W - 18, cy + 15);
  try { g.drawImage(shot, 0, top); } catch (_) {}
  if (imgWm && imgWm.naturalWidth) { const wmH = 24, wmW = imgWm.naturalWidth * (wmH / imgWm.naturalHeight); g.save(); g.globalAlpha = .82; try { g.drawImage(imgWm, 18, out.height - wmH - 30, wmW, wmH); } catch (_) {} g.restore(); }
  try { const l = document.createElement('a'); l.download = 'DecFreedom-Catalyst-' + sym + '-' + S.tf + '.png'; l.href = out.toDataURL('image/png'); l.click(); } catch (_) {}
}
/* Forex/oro (EUR) en Binance es una linea plana con ruido de 1 tick por debajo de 15m: inanalizable
   (datos reales verificados). Para esos activos NO se ofrecen 1m/3m/5m; 15m es el minimo analizable. */
const esForexCat = () => !!(S.activo && (S.activo.grupo === 'divisa' || S.activo.grupo === 'materia'));
const TF_SUBBAJA = new Set(['1m', '3m', '5m']);
const tfsDisponibles = () => esForexCat() ? TFS.filter((t) => !TF_SUBBAJA.has(t.id)) : TFS;
function pintarTfs() { const el = $('cat-tfsel-n'); if (el) el.textContent = (TFS.find((t) => t.id === S.tf) || TFS[2]).n; }
function menuTfs() {
  if ($('cat-tfmenu')) { cerrarMenus(); return; }
  cerrarMenus();
  // Menu AISLADO por id, igual que #lq-tfmenu: sin la clase .cat-menu para que su base no lo pise.
  const m = document.createElement('div'); m.id = 'cat-tfmenu';
  m.innerHTML = tfsDisponibles().map((t) => `<button type="button" class="cat-tfm-it ${t.id === S.tf ? 'on' : ''}" data-tf="${t.id}">${t.n}</button>`).join('');
  ($('cat-overlay') || document.body).appendChild(m);
  const r = $('cat-tfsel').getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.querySelectorAll('.cat-tfm-it').forEach((b) => b.onclick = () => { if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { cerrarMenus(); S._rep.confirmar(S.lang === 'es' ? 'cambiar la temporalidad' : 'change the timeframe', () => b.onclick()); return; } S.tf = b.getAttribute('data-tf'); pintarTfs(); cerrarMenus(); cargar(); });
  setTimeout(() => document.addEventListener('click', function cl(ev) { const sel = $('cat-tfsel'); if (!m.contains(ev.target) && sel && ev.target !== sel && !sel.contains(ev.target)) { cerrarMenus(); document.removeEventListener('click', cl); } }), 0);
}
/* Boton por estrategia: el ACTIVO muestra su NOMBRE (1-2 palabras) para que
   siempre sepas en cual estas; los demas, solo el numero (con el nombre en title). */
function pintarStrat() {
  $('cat-strat').innerHTML = ESTRATEGIAS.map((e) => {
    const on = e.id === S.estr.id, lock = !['cambio-alza', 'rebote', 'iman'].includes(e.id);   // activas y BIDIRECCIONALES: Trend Shift, Bounce y Efecto imán
    return `<button class="cat-sx ${e.lado} ${on ? 'on' : ''} ${lock ? 'lock' : ''}" data-id="${e.id}" ${lock ? 'disabled aria-disabled="true"' : ''} title="${lock ? (S.lang === 'es' ? 'Próximamente' : 'Coming soon') : e.corto}"><b>${e.corto}</b>${lock ? `<svg class="cat-sx-lk" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>` : ''}</button>`;
  }).join('');
  $('cat-strat').querySelectorAll('.cat-sx:not(.lock)').forEach((b) => b.onclick = () => {
    S.estr = porId(b.getAttribute('data-id'));
    s1Reset(); rReset(); iReset();                  // cada estrategia arranca limpia (los tres motores)
    S.indU = {}; cerrarSetbar();                                    // los indicadores elegidos vuelven al default de la estrategia
    if (S.estr) { S.tf = (S.estr.tfs && S.estr.tfs[0]) || S.estr.tfEntrada; pintarTfs(); }   // al elegir estrategia salta a su temporalidad de ARRANQUE: Rebote -> 1D (Diario)
    S.feed = []; S.lastKey = ''; S.ovOpen = false; S._anSig = null; refrescarOv();   // al cambiar de estrategia se sale del Overview (no se arrastra el estado y el analista vuelve)
    pintarStrat(); cargar();
  });
}

/* ───────── chart ───────── */
async function montarChart() {
  const LC = await lib(); S.LC = LC;
  const chart = LC.createChart($('cat-cv'), {
    autoSize: true, localization: { locale: 'en' },
    layout: { background: { type: 'solid', color: '#05070a' }, textColor: '#8b95a1', fontFamily: 'IBM Plex Mono, monospace', fontSize: 10, attributionLogo: false },
    grid: { vertLines: { color: 'rgba(255,255,255,.028)' }, horzLines: { color: 'rgba(255,255,255,.028)' } },
    rightPriceScale: { borderColor: '#222b35', scaleMargins: { top: 0.08, bottom: 0.08 } },
    timeScale: { borderColor: '#222b35', timeVisible: S.tf !== '1D' && S.tf !== '1W' && S.tf !== '48h', secondsVisible: false, rightOffset: 4, barSpacing: 7, minBarSpacing: 0.5 },
    crosshair: { mode: LC.CrosshairMode ? LC.CrosshairMode.Hidden : 2, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }   // cruceta nativa apagada: se dibuja la UNIFORME (niveles/cruceta.js) encima
  });
  S.chart = chart; aplicarEjeLC(chart);
  S.serie = serieVirtual({ clave: 'catalyst', chart, LC, opciones: { priceLineVisible: true, lastValueVisible: true } });   // serie "virtual": velas, huecas, barras, línea… (botón de las velitas)
  botonTipo($('cat-tipo'), { clave: 'catalyst', serie: S.serie, es: () => S.lang === 'es' });
  if (!S._velasFull) S._velasFull = velasConReplay(S, () => S._rep);   // durante el replay, S.velas = solo las velas visibles: medias, Bollinger, tendencia y analistas reaccionan vela a vela
  S._rep = crearReplay({ host: $('cat-cvwrap'), chart, boton: $('cat-replay'), es: () => S.lang === 'es', getVelas: () => S._velasFull(),
    aplicar: (vis, viva) => { S._pxAnim = null; try { S.serie.setData(vis); if (viva) S.serie.update(viva); } catch (_) {} S._fetchAt = Date.now(); try { recalc(); } catch (_) {} try { pintarAnalista(); } catch (_) {} const u = vis[vis.length - 1]; if (u) pintarPx({ last: (viva || u).close, chgPct: null }); },
    vivo: (c) => { try { S.serie.update(c); } catch (_) {} pintarPx({ last: c.close, chgPct: null }); },
    alSalir: () => { try { S.serie.setData(S._velasFull()); } catch (_) {} S._fetchAt = Date.now(); try { recalc(); } catch (_) {} try { S.chart.timeScale().scrollToRealTime(); } catch (_) {} cargar(true); } });
  try { S._aj = montarAjustes({ host: $('cat-cv'), getChart: () => S.chart, getSeries: () => [S.serie], caps: { cursor: false } }); } catch (_) {}
  const linea = (color, w) => chart.addSeries(LC.LineSeries, { color, lineWidth: w, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  // Grosor 2 y colores OPACOS, como dibuja Multichart sus medias (antes 100/200 iban a
  // grosor 1 y translucidas: "hilos" que apenas se definian).
  S.ind.ma20 = linea('#E8B84B', 2); S.ind.ma40 = linea('#49b6ff', 2);
  S.ind.ma100 = linea('#8f7cf0', 2); S.ind.ma200 = linea('#ff8fbf', 2);
  S.ind.bbA = linea('rgba(120,150,200,.6)', 2); S.ind.bbM = linea('rgba(120,150,200,.35)', 1); S.ind.bbB = linea('rgba(120,150,200,.6)', 2);
  // Linea de tendencia (Cambio de tendencia): la que la estrategia pide trazar; se traza sola.
  S.ind.trend = chart.addSeries(LC.LineSeries, { color: '#f4d089', lineWidth: 2, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  // Worden Stochastics: su panel NO se crea aqui. Solo existe cuando la estrategia
  // lo usa (Efecto iman); ensureWorden() lo crea o lo quita, asi no queda un panel
  // vacio con su eje 0..100 asomando en las estrategias que no lo ocupan.
  // Manito sobre la linea de un indicador (dinamica de Multichart: hitInd). Con una
  // herramienta de dibujo activa manda la barra, asi que no se interfiere.
  const wrap = $('cat-cvwrap'), cvEl = $('cat-cv');
  const CUR = { A: 'grab', E: 'grab', borde: 'ns-resize', banda: 'move', card: 'move', cardBtn: 'pointer', cap: 'pointer' };
  const ponCursor = (c) => { cvEl.classList.remove('hit', 'ed'); cvEl.style.removeProperty('--edcur'); if (c === 'pointer') cvEl.classList.add('hit'); else if (c) { cvEl.classList.add('ed'); cvEl.style.setProperty('--edcur', c); } };
  const enBarra = (e) => !!(e.target && e.target.closest && e.target.closest('.nv-tools,.nv-topbar,.nv-pop,.nv-tools-tab'));
  let _hvRaf = 0, _hvXY = null;   // coalescer del hover/hit pesado a 1 frame (ver abajo)
  wrap.addEventListener('mousemove', (e) => {
    if ((NIV.herr && NIV.herr !== 'cursor') || enBarra(e)) { _hvXY = null; S._cursor = null; ponCursor(null); tipInd(null); S1.hover = null; dibujarCruzCAT(); return; }
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (S1.drag) { s1DragMove(x, y, S.chart, S.serie, S.velas); return; }
    // sobre el eje de PRECIOS: ns-resize; sobre el eje de FECHAS: ew-resize (como los demas servicios)
    let xw = wrap.clientWidth; try { xw = S.chart.timeScale().width() || xw; } catch (_) {}
    if (x > xw) { _hvXY = null; S._cursor = null; ponCursor('ns-resize'); tipInd(null); S1.hover = null; dibujarCruzCAT(); return; }
    if (y > wrap.clientHeight - 26) { _hvXY = null; S._cursor = null; ponCursor('ew-resize'); tipInd(null); S1.hover = null; dibujarCruzCAT(); return; }
    // Lo PESADO (hover de la zona + hit-test de indicadores, que recorre cada linea x cada vela)
    // se coalesce a UN frame con la ultima posicion: no se corre en cada mousemove. Asi el hilo
    // principal no se bloquea y la cruceta NATIVA sigue al cursor al instante aunque muevas rapido.
    _hvXY = { x, y }; S._cursor = { x, y }; dibujarCruzCAT();   // posicion cruda para el hover del volumen (zoom + tooltip)
    if (!_hvRaf) _hvRaf = requestAnimationFrame(() => {
      _hvRaf = 0; const p = _hvXY; if (!p || !S.chart || !S.serie) return;
      const hv = esS1() ? s1Hover(p.x, p.y) : null; S1.hover = hv;
      if (hv) { ponCursor(CUR[hv]); tipInd(null); return; }
      const h = hitIndicador(p.x, p.y);
      ponCursor(h ? 'pointer' : null); tipInd(h, p.x, p.y);
    });
  });
  wrap.addEventListener('mouseleave', () => { S._cursor = null; dibujarCruzCAT(); if (!S1.drag) { ponCursor(null); tipInd(null); S1.hover = null; } });
  // arrastre de la zona: en captura, para que la libreria no haga pan mientras se edita
  wrap.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || !esS1() || (NIV.herr && NIV.herr !== 'cursor') || enBarra(e)) return;
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    S._downHv = s1Hover(x, y); S._downXY = { x, y }; S._moved = false;
    if (s1DragStart(x, y, S.chart, S.serie, S.velas)) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  window.addEventListener('mousemove', (e) => { if (!S1.drag) return; const r = wrap.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; if (S._downXY && Math.hypot(x - S._downXY.x, y - S._downXY.y) > 3) S._moved = true; s1DragMove(x, y, S.chart, S.serie, S.velas); });
  window.addEventListener('mouseup', () => {
    if (!S1.drag) return; const hv = S._downHv; s1DragEnd(S.velas); s1Evaluar(S.velas, S._r20, S.tf, anyTfOn()); empujarFeed(); pintarAnalista(); actualizarEntrada();
    // clic (sin arrastre) sobre la linea de tendencia -> barra de ajustes
    if (!S._moved && (hv === 'borde' || hv === 'banda' || hv === 'A' || hv === 'E')) abrirSetbar('trend');
  });
  // ── Arrastre de la etiqueta LONG/SHORT: se mueve a donde el usuario quiera y queda ANCLADA a su vela
  //    (el conector la sigue uniendo al punto que rompió/confirmó). Igual dinámica en acciones y cripto.
  const pbox = $('cat-pin-box'); let pdrag = null;
  if (pbox) pbox.addEventListener('mousedown', (e) => {
    if (!S.pin || !S._pinConn) return;
    e.preventDefault(); e.stopPropagation();
    pdrag = { sx: e.clientX, sy: e.clientY, l: pbox.offsetLeft, t: pbox.offsetTop };
    pbox.classList.add('drag');
  });
  window.addEventListener('mousemove', (e) => {
    if (!pdrag || !S.pin) return;
    const c = S._pinConn; if (!c) return;
    const W2 = wrap.clientWidth, H2 = wrap.clientHeight, bw = pbox.offsetWidth, bh = pbox.offsetHeight;
    let nl = pdrag.l + (e.clientX - pdrag.sx), nt = pdrag.t + (e.clientY - pdrag.sy);
    nl = Math.max(2, Math.min(W2 - bw - 2, nl)); nt = Math.max(2, Math.min(H2 - bh - 2, nt));
    S.pinOff = { t: S.pin.time, dx: nl - c.bpx, dy: nt - c.bpy };   // offset relativo a la vela: se mantiene anclada
    posicionarPin();
  });
  window.addEventListener('mouseup', () => { if (pdrag) { pdrag = null; if (pbox) pbox.classList.remove('drag'); } });
  // clic sobre la linea de un indicador (Bollinger, MAs) -> su barra de ajustes
  wrap.addEventListener('click', (e) => {
    if ((!esS1() && !esRebote()) || (NIV.herr && NIV.herr !== 'cursor') || enBarra(e)) return;   // ajustes de indicador: estrategia 1 Y Rebote (misma dinamica, sin inconsistencias)
    const r = wrap.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    if (esS1() && s1Hover(x, y)) return;                    // en la 1 la zona de la linea la maneja el mouseup; en el Rebote no hay linea de S1
    const h = hitIndicador(x, y); if (!h) return;
    if (h.key === 'bbA' || h.key === 'bbB' || h.key === 'bbM') abrirSetbar('bb');
    else if (['ma20', 'ma40', 'ma100', 'ma200'].includes(h.key)) abrirSetbar(h.key);
  });
  // (la leyenda OHLC al pasar el cursor se quito: obstruia y su sitio es para el boton de indicadores)
  // boton "volver al presente"
  try { chart.timeScale().subscribeVisibleLogicalRangeChange((r) => { const b = $('cat-present'); if (!b || !r) return; const n = S.velas.length; b.style.display = (r.to < n - 2) ? 'grid' : 'none'; }); } catch (_) {}
  // barra de dibujo de Smart Pools / Multichart: DESPLEGABLE (se oculta sola y sale
  // al acercar el cursor al borde izquierdo), igual que en los demas servicios.
  NIV.seccion = 'catalyst';
  try { S.barra = montarBarra($('cat-cvwrap')); } catch (_) { S.barra = null; }
}

function rafLoop(ts) {
  if (!$('cat-overlay')) { S._raf = null; return; }
  // Las capas de dibujo (iluminacion, barra, fx) se repintan a ~30fps, NO a 60. La animacion se ve
  // igual de fluida, pero se libera la mitad del hilo: asi la cruceta del cursor deja de atrasarse
  // y la grafica no se siente pesada. CADA sub-dibujo va protegido: un error en uno nunca congela el
  // bucle (antes un throw en pintarFx impedia reprogramar el rAF y la grafica quedaba congelada).
  const t = ts || (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (!S._fxT || (t - S._fxT) >= 32) {
    S._fxT = t;
    try { pintarBarra(); } catch (e) { console.error('[cat] pintarBarra', e); }
    try { posicionarPin(); } catch (e) { console.error('[cat] posicionarPin', e); }
    try { animarVela(); } catch (e) { console.error('[cat] animarVela', e); }
    try { pintarFx(); } catch (e) { console.error('[cat] pintarFx', e); }
    try { pintarBanner(); } catch (e) { console.error('[cat] pintarBanner', e); }
    try { posicionarOscLabel(); } catch (e) { console.error('[cat] oscLabel', e); }
  }
  S._raf = requestAnimationFrame(rafLoop);
}
/* Canvas fx encima de la grafica (como el fx de Multichart): aqui se dibuja la
   estrategia 1 (linea de tendencia animada, ruptura, vela de confirmacion). */
/* Cruceta UNIFORME de toda la seccion sobre el chart de LC (ver niveles/cruceta.js).
   La nativa de LC quedo apagada; esta sigue al cursor en su capa cat-cross. */
function dibujarCruzCAT() {
  const cross = $('cat-cross'), wrap = $('cat-cvwrap'); if (!cross || !wrap || !S.chart || !S.serie) return;
  let x1 = wrap.clientWidth; try { x1 = S.chart.timeScale().width() || x1; } catch (_) {}
  let tsH = 26; try { tsH = S.chart.timeScale().height() || 26; } catch (_) {}
  const W = wrap.clientWidth, H = wrap.clientHeight, ts = S.chart.timeScale();
  pintarCruceta(cross, wrap, {
    x1, y1: H - tsH, mDer: Math.max(44, W - x1), yTime: H - tsH,
    priceAt: (cy) => { try { const p = S.serie.coordinateToPrice(cy); return p == null ? null : p; } catch (_) { return null; } },
    timeAt: (cx) => { try { const lg = ts.coordinateToLogical(cx); if (lg == null) return null; const v = S.velas || []; const i = Math.max(0, Math.min(v.length - 1, Math.round(lg))); return v[i] ? v[i].time : null; } catch (_) { return null; } },
    fmt: (p) => (p < 1 ? p.toFixed(6) : p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: p < 100 ? 4 : 2 })),
    fmtFecha: (t) => { const dd = new Date(t * 1000); return dd.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  }, S._cursor);
}
/* La etiqueta del oscilador ("Worden Stochastics") sigue al BORDE SUPERIOR del panel del oscilador:
   si el usuario arrastra el divisor y cambia la altura del panel, la etiqueta se mueve con él (antes
   quedaba pegada en bottom:140px fijo). El logo (marca de agua) no se toca: ese sí va fijo. */
function posicionarOscLabel() {
  const lbl = $('cat-osclabel'); if (!lbl || lbl.style.display === 'none') return;
  let h = 140; try { const pn = S.chart && S.chart.panes(); if (pn && pn[1]) { const gh = pn[1].getHeight(); if (gh > 0) h = gh; } } catch (_) {}
  const b = Math.round(h);
  if (lbl._b !== b) { lbl._b = b; lbl.style.bottom = b + 'px'; }
}
function pintarFx() {
  const cv = $('cat-fx'), wrap = $('cat-cvwrap'); if (!cv || !wrap) return;
  const W = wrap.clientWidth, H = wrap.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
  wrap.classList.toggle('baja', H < 600);                      // panel bajo: barra de dibujo compacta (que quepa entera)
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); cv.style.width = W + 'px'; cv.style.height = H + 'px'; }
  const g = cv.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H);
  if (!S.chart || !S.serie) return;
  let x1 = W; try { x1 = S.chart.timeScale().width() || W; } catch (_) {}
  // cada capa aislada: si una falla, las demas (sobre todo la LINEA DE TENDENCIA) se siguen dibujando.
  try { fondoBollinger(g, W); } catch (e) { console.error('[cat] fondoBollinger', e); }       // relleno entre bandas
  try { cometas(g, W); } catch (e) { console.error('[cat] cometas', e); }                      // iluminacion de indicadores
  try { cierreVivo(g); } catch (e) { console.error('[cat] cierreVivo', e); }                   // halo del cierre vivo
  try {
    if (S.vwapCfg && (S.vwapCfg.on || S.vwapCfg.volOn)) {
      let taxH = 0; try { taxH = S.chart.timeScale().height() || 0; } catch (_) {}
      let logo = null; const _wm = $('cat-wm'); if (_wm && wrap) { const _wr = wrap.getBoundingClientRect(), _lr = _wm.getBoundingClientRect(); logo = { x: _lr.left - _wr.left, y: _lr.top - _wr.top, w: _lr.width, h: _lr.height }; }
      try { dibujarVolumen(g, W, H, { velas: S.velas, chart: S.chart, cfg: S.vwapCfg, now: performance.now(), taxH, logo, cursor: S._cursor, lang: S.lang }); } catch (e) { console.error('[cat] volumen', e); }   // VOLUMEN (modulo propio, con hover + zoom)
      dibujarVWAP(g, W, H, { velas: S.velas, serie: S.serie, chart: S.chart, cfg: S.vwapCfg, now: performance.now(), taxH, logo });
    }
  } catch (e) { console.error('[cat] vwap', e); }   // VWAP de sesion (modulo); el volumen va aparte
  try { if (S.bbCfg && S.bbCfg.diaHL) dibujarMaxMinDia(g, W, H, { velas: S.velas, serie: S.serie, chart: S.chart }); } catch (e) { console.error('[cat] maxmin-dia', e); }   // maximo/minimo del DIA LOCAL (modulo)
  // FVG (desequilibrios), MISMO de Sweep Reversal. Cacheado: detecta solo cuando cambian las velas (pintarFx corre en RAF).
  try {
    if (S.showFvg && S.velas && S.velas.length > 2) {
      const k = S.velas.length + ':' + S.velas[S.velas.length - 1].time + ':' + (S.activo && S.activo.s);
      if (k !== S._fvgKey) { S._fvgKey = k; S._fvgData = detectarFVG(S.velas); }
      dibujarFVG(g, W, H, S.chart, S.serie, S._fvgData);
    }
  } catch (e) { console.error('[cat] fvg', e); }
  try { if (esS1()) s1Dibujar(g, W, H, S.velas, S.chart, S.serie, x1, S._r20); } catch (e) { console.error('[cat] s1Dibujar', e); }   // linea de tendencia
  try { if (esRebote()) rDibujar(g, W, H, S.serie, S.chart, x1); } catch (e) { console.error('[cat] rDibujar', e); }   // Rebote: MM20 diaria + estado
  try {
    if (S.trendPlus && S.velas && S.velas.length) {
      const _tpT = (S1.linea && S1.linea.tipo) || null, _tpK = S.velas[S.velas.length - 1].time + ':' + _tpT + ':' + (S.activo && S.activo.s);
      if (_tpK !== S._tpKey) { S._tpKey = _tpK; S._tpLinea = segundaLinea(S.velas, _tpT); }
      if (S._tpLinea) dibujarTrendPlus(g, W, H, { velas: S.velas, serie: S.serie, chart: S.chart, linea: S._tpLinea, now: performance.now(), x1, sym: S.activo && S.activo.s, gen: S._tpGen || 0 });
    }
  } catch (e) { console.error('[cat] trend-plus', e); }   // segunda opinion de linea (modulo), no toca la principal
  // conector punteado de la tachuela: del punto en la vela a la caja (que esta en zona limpia)
  const c = S._pinConn;
  if (c) {
    const rgb = c.long ? '46,232,106' : '255,91,110';
    const ex = c.lado === 'der' ? c.bx : c.bx + c.bw, ey = Math.max(c.by, Math.min(c.by + c.bh, c.y));
    g.save(); g.strokeStyle = `rgba(${rgb},.8)`; g.setLineDash([3, 4]); g.lineWidth = 1.4; g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(ex, ey); g.stroke(); g.restore();
  }
  pasoSenal(g, W, H);              // "señalar la entrada": el arco que apunta a la vela de entrada (si está activado)
}
/* "Señalar la entrada": con el botón del analista activado y una entrada viva, una línea en ARCO
   llega señalando la vela de entrada (sin tocarla, para no ensuciar la gráfica), late unos segundos
   (tac-tac-tac) y se quita; vuelve 2-3 veces mientras el diagnóstico siga. Capa fx, encima del chart. */
const DUR_SEN = { in: 560, hold: 2000, out: 460, gap: 4200 };
const easeSen = (t) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
function pasoSenal(g, W, H) {
  if (!S.senalar || !S.pin || !S._pinConn) { S.senalAnim = null; return; }
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const sig = S.pin.time + ':' + S.pin.txt;
  let A = S.senalAnim;
  if (!A || A.sig !== sig) A = S.senalAnim = { sig, fase: 'in', t0: now, veces: 0 };
  // avanzar la máquina de fases consumiendo el tiempo transcurrido
  let el = now - A.t0, guard = 0;
  while (A.fase !== 'done' && el >= DUR_SEN[A.fase] && guard++ < 12) {
    el -= DUR_SEN[A.fase];
    if (A.fase === 'in') A.fase = 'hold';
    else if (A.fase === 'hold') A.fase = 'out';
    else if (A.fase === 'out') { A.veces++; A.fase = A.veces >= 3 ? 'done' : 'gap'; }
    else if (A.fase === 'gap') A.fase = 'in';
    A.t0 = now - el;
  }
  if (A.fase === 'done' || A.fase === 'gap') return;   // en el hueco o ya avisó 3 veces: no se dibuja
  const cx = S._pinConn.x, cy = S._pinConn.y;
  if (cx == null || cy == null) return;
  // geometría del arco: llega desde arriba y por el lado que lo mantenga dentro de la gráfica
  const fromRight = cx < W * 0.6;
  const s0 = { x: Math.max(16, Math.min(W - 16, cx + (fromRight ? 155 : -155))), y: Math.max(14, cy - 118) };
  const ang = Math.atan2(s0.y - cy, s0.x - cx);
  const e = { x: cx + Math.cos(ang) * 26, y: cy + Math.sin(ang) * 26 };   // termina cerca, sin tocar la vela
  const ctl = { x: (s0.x + e.x) / 2 + (fromRight ? 38 : -38), y: Math.min(s0.y, e.y) - 34 };
  const B = (t) => ({ x: (1 - t) * (1 - t) * s0.x + 2 * (1 - t) * t * ctl.x + t * t * e.x, y: (1 - t) * (1 - t) * s0.y + 2 * (1 - t) * t * ctl.y + t * t * e.y });
  let p = 1, alpha = 1;
  if (A.fase === 'in') { p = easeSen(el / DUR_SEN.in); alpha = Math.min(1, el / 150); }
  else if (A.fase === 'out') { alpha = 1 - easeSen(el / DUR_SEN.out); }
  const long = S.pin.long, rgb = long ? '46,232,106' : '255,91,110';
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  g.strokeStyle = `rgba(${rgb},${(0.92 * alpha).toFixed(3)})`; g.lineWidth = 2.4; g.shadowColor = `rgba(${rgb},${(0.6 * alpha).toFixed(3)})`; g.shadowBlur = 9;
  g.beginPath(); const q0 = B(0); g.moveTo(q0.x, q0.y);
  const N = 26; for (let i = 1; i <= N; i++) { const q = B((i / N) * p); g.lineTo(q.x, q.y); }
  g.stroke(); g.shadowBlur = 0;
  const head = B(p);
  if (A.fase === 'in' && p < 0.999) { g.fillStyle = `rgba(${rgb},${alpha.toFixed(3)})`; g.beginPath(); g.arc(head.x, head.y, 3.2, 0, Math.PI * 2); g.fill(); }
  if (p > 0.82) {
    const d = Math.atan2(cy - head.y, cx - head.x);                      // flecha apuntando a la vela
    g.save(); g.translate(head.x, head.y); g.rotate(d); g.fillStyle = `rgba(${rgb},${alpha.toFixed(3)})`;
    g.beginPath(); g.moveTo(7, 0); g.lineTo(-6, -5); g.lineTo(-6, 5); g.closePath(); g.fill(); g.restore();
    if (A.fase === 'hold') {                                             // latido tac-tac-tac en la vela
      const ph = (el % 660) / 660, r = 5 + ph * 17;
      g.strokeStyle = `rgba(${rgb},${((1 - ph) * alpha).toFixed(3)})`; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    }
  }
  g.restore();
}
/* ── Iluminacion fluida de los indicadores: COPIA de la "cometa" del VWAP Pro. Una luz
   suave (cola de 150px) recorre cada linea visible de izquierda a derecha, con halo, cada
   una con su periodo y desfase, en la capa fx encima del chart. Asi todo se ve vivo. */
const LUZ = { ma20: ['255,236,170', 2.6, 12, 3600, 0], ma40: ['190,225,255', 2.2, 9, 4100, 900], ma100: ['215,205,255', 2.2, 9, 4600, 1700], ma200: ['255,215,232', 2.2, 9, 5000, 2600], bbA: ['205,222,245', 1.6, 7, 4300, 1500], bbB: ['205,222,245', 1.6, 7, 4300, 3000], trend: ['255,236,170', 1.8, 8, 3900, 600] };
/* Máximo y mínimo del día: ahora en su MÓDULO independiente maxmin-dia.js (dibujarMaxMinDia). */
function cometas(g, W) {
  if (!S._lin || !S.chart || !S.serie) return;
  let ts0; try { ts0 = S.chart.timeScale(); } catch (_) { return; }
  const now = performance.now();
  for (const [key, arr, ser] of S._lin) {
    const L = LUZ[key]; if (!L || !ser || !arr) continue;
    if ((key === 'bbA' || key === 'bbB') && S.bbCfg.ilum === false) continue;   // iluminacion de Bollinger apagada por el usuario
    if ((key === 'ma20' || key === 'ma40' || key === 'ma100' || key === 'ma200') && S.maCfg[key] && S.maCfg[key].ilum === false) continue;   // iluminacion de esta media apagada
    let vis = true; try { vis = ser.options().visible !== false; } catch (_) {} if (!vis) continue;
    const [col, width, glow, period, fase] = L;
    const pts = [];
    for (let i = 0; i < arr.length; i++) {
      if (arr[i].value == null) continue;
      let x; try { x = ts0.timeToCoordinate(arr[i].time); } catch (_) { x = null; } if (x == null || x < -30 || x > W + 30) continue;
      let y; try { y = S.serie.priceToCoordinate(arr[i].value); } catch (_) { y = null; } if (y == null) continue;
      pts.push([x, y]);
    }
    if (pts.length < 2) continue;
    const frac = (((now + fase) % period) / period), headX = frac * (W + 240) - 120, tail = 150;
    g.save(); g.lineJoin = 'round'; g.lineCap = 'round'; g.shadowColor = `rgba(${col},.85)`; g.shadowBlur = glow; g.lineWidth = width;
    for (let i = 1; i < pts.length; i++) {
      const mx = (pts[i - 1][0] + pts[i][0]) / 2, d = Math.abs(mx - headX); if (d > tail) continue;
      const a = 1 - d / tail; g.strokeStyle = `rgba(${col},${(0.10 + 0.72 * a * a).toFixed(3)})`;
      g.beginPath(); g.moveTo(pts[i - 1][0], pts[i - 1][1]); g.lineTo(pts[i][0], pts[i][1]); g.stroke();
    }
    g.restore();
  }
}
/* Relleno "Fondo" entre la banda de arriba y la de abajo. Transparente por defecto (fondo:0); el
   usuario sube la opacidad en la ventana de ajustes. Se dibuja en la capa fx. */
function fondoBollinger(g, W) {
  const op = +S.bbCfg.fondo || 0; if (op <= 0 || !S._lin || !S.chart || !S.serie) return;
  let aArr = null, bArr = null, aSer = null;
  for (const [k, arr, ser] of S._lin) { if (k === 'bbA') { aArr = arr; aSer = ser; } else if (k === 'bbB') bArr = arr; }
  if (!aArr || !bArr) return;
  try { if (aSer && aSer.options().visible === false) return; } catch (_) {}
  let ts; try { ts = S.chart.timeScale(); } catch (_) { return; }
  const top = [], bot = [];
  for (let i = 0; i < aArr.length; i++) {
    if (aArr[i].value == null || bArr[i].value == null) continue;
    let x, yT, yB; try { x = ts.timeToCoordinate(aArr[i].time); yT = S.serie.priceToCoordinate(aArr[i].value); yB = S.serie.priceToCoordinate(bArr[i].value); } catch (_) { continue; }
    if (x == null || yT == null || yB == null || x < -20 || x > W + 20) continue;
    top.push([x, yT]); bot.push([x, yB]);
  }
  if (top.length < 2) return;
  const rgb = (S.bbCfg.col && hexRGB(S.bbCfg.col)) || '120,150,200';
  g.save(); g.beginPath(); g.moveTo(top[0][0], top[0][1]);
  for (let i = 1; i < top.length; i++) g.lineTo(top[i][0], top[i][1]);
  for (let i = bot.length - 1; i >= 0; i--) g.lineTo(bot[i][0], bot[i][1]);
  g.closePath(); g.fillStyle = `rgba(${rgb},${(op * 0.5).toFixed(3)})`; g.fill(); g.restore();
}
/* Halo que late en el cierre de la vela viva (como el punto vivo del CVD en Footprint). */
function cierreVivo(g) {
  if (!S.velas.length || !S.chart || !S.serie) return;
  const u = S.velas[S.velas.length - 1]; let x, y;
  try { x = S.chart.timeScale().timeToCoordinate(u.time); y = S.serie.priceToCoordinate(u.close); } catch (_) { return; }
  if (x == null || y == null) return;
  const up = u.close >= u.open, col = up ? '46,232,106' : '255,91,110', p = 0.5 + 0.5 * Math.sin(performance.now() / 260);
  g.save(); g.shadowColor = `rgba(${col},1)`; g.shadowBlur = 10 + 6 * p; g.fillStyle = `rgba(${col},${0.75 + 0.25 * p})`; g.beginPath(); g.arc(x, y, 2.6 + 0.8 * p, 0, 6.2832); g.fill(); g.restore();
}
/* Cartel del Bounce: cuando el setup del diario avanza, indica a QUE temporalidad pasar (sigue a pipTgt:
   toque->15m para ver arrancar el rebote; rebote/confirmada->1h para la vela de confirmacion y la
   entrada; vigilar->1h para ver la correccion). Mismo cartel que Trend Shift, reutilizado. */
function bounceCta() {
  if (!esRebote() || !REB.lado) return null;
  if (!['vigilar', 'toque', 'rebote', 'confirmada'].includes(REB.fase)) return null;
  const tgt = pipTgt();
  if (S.tf === tgt) return null;        // ya estas en la temporalidad correcta: no hay a donde mandar
  return { tgt, fase: REB.fase };
}
/* Texto del popup del Bounce segun la fase (requisitos de la estrategia, paso a paso). */
function bouncePopTxt(fase, es) {
  const up = REB.lado === 'call';
  const linea = es ? 'la línea central de Bollinger (la MM20 diaria)' : 'the central Bollinger line (daily MA20)';
  if (fase === 'toque') return {
    title: es ? 'El precio tocó el nivel' : 'Price tagged the level',
    body: es ? `El precio llegó a ${linea} y la está respetando. Pasa a 15m para ver ARRANCAR el rebote.` : `Price reached ${linea} and is respecting it. Switch to 15m to watch the bounce START.`
  };
  if (fase === 'rebote') return {
    title: es ? 'El rebote arrancó' : 'Bounce has started',
    body: es ? `El 15m ya rebota. Pasa a la hora y espera la vela de confirmación ${up ? 'alcista' : 'bajista'} para tomar la entrada.` : `The 15m is already bouncing. Switch to the hour and wait for the ${up ? 'bullish' : 'bearish'} confirmation candle to take the entry.`
  };
  if (fase === 'confirmada') return {
    title: es ? 'Entrada lista' : 'Entry ready',
    body: es ? 'La hora cerró su vela de confirmación. Pasa a la hora: la entrada ya está marcada en la gráfica.' : 'The hour closed its confirmation candle. Switch to the hour: the entry is already marked on the chart.'
  };
  return {   // vigilar
    title: es ? 'Setup formándose' : 'Setup forming',
    body: es ? `El diario está en tendencia y el precio se acerca a ${linea}. Pasa a la hora para ver la corrección hacia el nivel.` : `The daily is trending and price is nearing ${linea}. Switch to the hour to watch the correction into the level.`
  };
}
/* Cartel junto a las estrategias: Trend Shift -> ir a 15m (con el tiempo perdido); Bounce -> ir a la
   temporalidad del paso actual. Reutiliza el MISMO boton (cat-s1ban) y el mismo popup. */
function pintarBanner() {
  const b = $('cat-s1ban'); if (!b) return;
  const seg = esS1() ? s1TiempoPerdido(S.tf) : null;
  const cta = esS1() ? (seg != null ? { tgt: '15m', seg } : null) : esRebote() ? bounceCta() : null;
  if (!cta) { if (b.style.display !== 'none') b.style.display = 'none'; const p = $('cat-s1pop'); if (p) p.remove(); return; }
  if (b.style.display === 'none') b.style.display = 'inline-flex';
  const em = b.querySelector('em'); if (em && em.textContent !== cta.tgt) em.textContent = cta.tgt;   // "Go 15m" / "Go 1h"
  if (cta.seg != null) { const t = $('cat-s1pop-tv'); if (t) { const mm = ('0' + Math.floor(cta.seg / 60)).slice(-2) + ':' + ('0' + (cta.seg % 60)).slice(-2); if (t.textContent !== mm) t.textContent = mm; } }
}
/* Ventanita emergente de la estrategia 1 (al tocar el chip "Go 15m"): explica que ya casi esta y
   lleva a 15m. Sin texto rojo de alarma: es una buena noticia (el escenario esta por cumplirse). */
function s1Pop() {
  const anchor = $('cat-s1ban'); if (!anchor) return;
  const ex = $('cat-s1pop'); if (ex) { ex.remove(); return; }   // toggle
  const es = S.lang === 'es';
  let title, body, extra = '', tgt;
  if (esRebote()) {
    const cta = bounceCta(); if (!cta) return;
    tgt = cta.tgt;
    const t = bouncePopTxt(cta.fase, es); title = t.title; body = t.body;
  } else {
    const seg = esS1() ? s1TiempoPerdido(S.tf) : null;
    const mm = seg != null ? ('0' + Math.floor(seg / 60)).slice(-2) + ':' + ('0' + (seg % 60)).slice(-2) : '';
    const tfD = (S.tf || '1h').toUpperCase();
    tgt = '15m';
    title = es ? 'Ya casi' : 'Almost there';
    body = es ? `El 90% del escenario ya está cumplido en ${tfD}. Ve a la temporalidad de 15 minutos para completar la estrategia y poder efectuar la entrada.` : `90% of the setup is already met on ${tfD}. Switch to the 15-minute timeframe to complete the strategy and take the entry.`;
    extra = mm ? `<div class="cat-s1pop-t">${es ? 'Tiempo transcurrido' : 'Time elapsed'}: <b id="cat-s1pop-tv">${mm}</b></div>` : '';
  }
  const pop = document.createElement('div'); pop.id = 'cat-s1pop'; pop.className = 'cat-s1pop';
  pop.innerHTML = `
    <div class="cat-s1pop-h"><i></i><b>${title}</b></div>
    <p>${body}</p>
    ${extra}
    <button class="cat-s1pop-go" id="cat-s1pop-go">${(es ? 'Ir a ' : 'Go to ') + tgt}</button>`;
  const host = $('cat-overlay') || document.body; host.appendChild(pop);
  const r = anchor.getBoundingClientRect();
  pop.style.top = (r.bottom + 8) + 'px';
  pop.style.right = Math.max(12, window.innerWidth - r.right) + 'px';
  const go = $('cat-s1pop-go'); if (go) go.onclick = () => { pop.remove(); const d = esRebote() ? pipTgt() : '15m'; if (S.tf !== d) { S.tf = d; try { pintarTfs(); } catch (_) {} cargar(); } };
  setTimeout(() => document.addEventListener('click', function cl(ev) { if (!pop.contains(ev.target) && ev.target !== anchor && !anchor.contains(ev.target)) { pop.remove(); document.removeEventListener('click', cl); } }), 0);
}

/* ─────────── PANTALLITA 15m (PiP) ───────────
   Cuando la estrategia se cumple en 1h (fase 'confirmada': el analista ya marco "LISTO" y pide ir a 15m)
   aparece un recuadro pequeno en la esquina SUPERIOR DERECHA DENTRO de la grafica (no sobre el analista),
   con bordes redondeados y sombra 3D, mostrando una mini-grafica de 15m ACERCADA de la MISMA accion:
   velas + media 20 + la estructura reciente, en la direccion confirmada. Le dice al usuario "ya es momento
   de ir a 15m"; al tocarla (manito) cambia automaticamente a 15m. Es SOLO visual: no toca el estado S1,
   asi que no interfiere con el procedimiento de 1h, que sigue mostrandose igual. */
let _pip = { chart: null, velas: null, ma: null, linea: null, at: 0, key: '' };
function quitarPip() {
  const el = $('cat-pip'); if (el) el.remove();
  try { if (_pip.chart) _pip.chart.remove(); } catch (_) {}
  _pip = { chart: null, velas: null, ma: null, linea: null, at: 0, key: '' };
}
/* Temporalidad que muestra el PiP "de cerca":
   · Estrategia 1: siempre 15m (el paso 1h -> 15m).
   · Rebote (Bounce): el DIARIO manda; antes del toque mira la 1h (la correccion hacia el punto medio),
     y al tocar/rebotar pasa a 15m (donde se ve arrancar el rebote). */
function pipTgt() {
  if (esRebote()) {
    if (REB.fase === 'toque') return '15m';                                 // toco el punto medio: ve a 15m a ver ARRANCAR el rebote (requisito 4)
    if (REB.fase === 'rebote' || REB.fase === 'confirmada') return '1h';    // ya rebota: vuelve a la HORA por la vela de confirmacion y la entrada (requisito 5)
    return '1h';                                                            // acercandose: mira en la hora la correccion hacia el punto medio
  }
  return '15m';
}
async function actualizarPip() {
  const tgt = pipTgt();
  // Estrategia 1: en 1h con el escenario confirmado (momento de ir a 15m).
  // Rebote: escenario activo (el diario manda) y aun no estamos en la temporalidad "de cerca" -> se ofrece.
  const activa = (esS1() && S.tf === '1h' && !S.ovOpen && s1TiempoPerdido('1h') != null)
    || (esRebote() && !S.ovOpen && REB.lado && ['vigilar', 'toque', 'rebote', 'confirmada'].includes(REB.fase) && S.tf !== tgt);
  if (!activa) { if ($('cat-pip')) quitarPip(); return; }
  const wrap = $('cat-cvwrap'); if (!wrap || !S.LC) return;
  const es = S.lang === 'es';
  const baja = esRebote() ? (REB.lado === 'put') : (S1.nuevo === 'bajista');
  const ftxt = esRebote()
    ? (es ? `Punto de rebote · pasa a ${tgt}` : `Rebound level · go to ${tgt}`)
    : (es ? 'Cumplido en 1H · confirma en 15m' : 'Met on 1H · confirm on 15m');
  let box = $('cat-pip');
  if (!box) {
    box = document.createElement('div'); box.id = 'cat-pip'; box.className = 'cat-pip';
    box.innerHTML = `<div class="cat-pip-h"><b class="cat-pip-tf">${tgt}</b><span class="cat-pip-dir"></span><em class="cat-pip-go">${es ? 'Toca para ir →' : 'Tap to go →'}</em></div><div class="cat-pip-cv" id="cat-pip-cv"></div><div class="cat-pip-ft">${ftxt}</div>`;
    wrap.appendChild(box);
    box.onclick = () => { const go = pipTgt(); quitarPip(); if (S.tf !== go) { S.tf = go; try { pintarTfs(); } catch (_) {} cargar(); } };
    try {
      const LC = S.LC;
      _pip.chart = LC.createChart($('cat-pip-cv'), { width: 238, height: 126, layout: { background: { type: 'solid', color: '#0a0e13' }, textColor: '#8b95a1', fontFamily: 'IBM Plex Mono, monospace', fontSize: 8, attributionLogo: false }, rightPriceScale: { visible: false, borderVisible: false }, leftPriceScale: { visible: false }, timeScale: { visible: false, borderVisible: false }, grid: { vertLines: { visible: false }, horzLines: { visible: false } }, crosshair: { mode: 0, vertLine: { visible: false, labelVisible: false }, horzLine: { visible: false, labelVisible: false } }, handleScroll: false, handleScale: false });
      _pip.velas = _pip.chart.addSeries(LC.CandlestickSeries, { upColor: '#2ee86a', downColor: '#ff5b6e', borderVisible: false, wickUpColor: '#2ee86a', wickDownColor: '#ff5b6e', priceLineVisible: false, lastValueVisible: false });
      try { aplicarLC(null, _pip.velas); } catch (_) {}   // misma vela que la gráfica grande (la miniatura no lleva cuadrícula ni ⚙)
      _pip.ma = _pip.chart.addSeries(LC.LineSeries, { color: '#E8B84B', lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
      _pip.linea = _pip.chart.addSeries(LC.LineSeries, { color: '#f4d089', lineWidth: 2, lineStyle: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
    } catch (_) {}
  }
  const tfEl = box.querySelector('.cat-pip-tf'); if (tfEl) tfEl.textContent = tgt;
  const ftEl = box.querySelector('.cat-pip-ft'); if (ftEl) ftEl.textContent = ftxt;
  const dl = box.querySelector('.cat-pip-dir'); if (dl) { dl.textContent = baja ? (es ? '▼ bajista' : '▼ down') : (es ? '▲ alcista' : '▲ up'); dl.className = 'cat-pip-dir ' + (baja ? 'd-baja' : 'd-alza'); }
  const sym = S.activo.par || S.activo.s, key = sym + '|' + S.activo.s + '|' + tgt;
  if (_pip.key !== key) { _pip.at = 0; _pip.key = key; }              // cambio de activo o de temporalidad del PiP: refresca ya
  if (Date.now() - _pip.at < 20000) return;                           // refresco suave cada 20s (D.velas cachea)
  _pip.at = Date.now();
  try {
    const r = await D.velas(sym, tgt, 160, S.activo.cripto); const v = r && r.velas;
    if (!v || !v.length || !_pip.velas || !$('cat-pip')) return;
    const vis = v.slice(-56);                                          // estructura reciente, acercada
    _pip.velas.setData(vis.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    const ma = []; for (let i = 19; i < v.length; i++) { let s = 0; for (let k = i - 19; k <= i; k++) s += v[k].close; ma.push({ time: v[i].time, value: s / 20 }); }
    if (_pip.ma) _pip.ma.setData(ma.filter((p) => p.time >= vis[0].time));
    // Rebote: la linea del PiP es el PUNTO DE REBOTE REAL (MM20 diaria), plana, para VER el rebote
    // contra el nivel sobre velas REALES. Nada de regresiones que parezcan una simulacion. En la
    // estrategia 1 se mantiene la estructura reciente por regresion.
    if (_pip.linea) {
      if (esRebote() && REB.maDia != null) {
        _pip.linea.setData(vis.map((c) => ({ time: c.time, value: REB.maDia })));
      } else {
        const W = Math.min(40, vis.length), s0 = vis.length - W; let sx = 0, sy = 0, sxy = 0, sxx = 0;
        for (let i = s0; i < vis.length; i++) { const x = i - s0, y = vis[i].close; sx += x; sy += y; sxy += x * y; sxx += x * x; }
        const den = W * sxx - sx * sx, m = den ? (W * sxy - sx * sy) / den : 0, b = (sy - m * sx) / W;
        _pip.linea.setData(vis.slice(s0).map((c, i) => ({ time: c.time, value: m * i + b })));
      }
    }
    try { _pip.chart.timeScale().fitContent(); } catch (_) {}
  } catch (_) {}
}
/* VELA VIVA con la fluidez de Footprint: alli cada trade mueve la vela. Aqui no hay
   trades (acciones sin WebSocket), asi que la vela avanza hacia el precio real en
   PASOS irregulares, como si fueran llegando trades: cada 180..520 ms un paso de tamano
   variable, siempre entre dos cotizaciones reales (no se inventan precios fuera de ese
   tramo). El precio de la barra superior va con ella. */
function animarVela() {
  const a = S._pxAnim; if (!a || !S.serie || !S.velas.length) return;
  const now = performance.now();
  if (a._next == null) a._next = now;
  if (now < a._next) return;
  a._next = now + 140 + Math.random() * 260;
  const u = S.velas[S.velas.length - 1];
  const resto = a.to - u.close;
  const pasoFrac = 0.05 + Math.random() * 0.1;                  // "trades" pequenos: muchos pasos
  let px = u.close + resto * pasoFrac;
  const jit = Math.abs(a.to - a.from) * 0.08 * (Math.random() - 0.5);   // pequeno vaiven, acotado al tramo real
  const lo = Math.min(a.from, a.to), hi = Math.max(a.from, a.to);
  px = Math.max(lo, Math.min(hi, px + jit));
  if (Math.abs(a.to - px) < Math.abs(a.to - a.from) * 0.004) px = a.to;
  u.close = px; if (px > u.high) u.high = px; if (px < u.low) u.low = px;
  try { S.serie.update({ time: u.time, open: u.open, high: u.high, low: u.low, close: u.close }); } catch (_) {}
  pintarPx({ last: px, chgPct: a.chg });
  if (px === a.to) S._pxAnim = null;
}
function vistaDefecto() { try { const n = S.velas.length; if (n > 3 && S.chart) S.chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - 130), to: n + 3 }); } catch (_) {} }

/* Decimales según el precio del activo: una acción a $350 va con 2; ADA a 0.15 con 4; DOGE
   a 0.06 con 5; PEPE a 0.000012 con 8. Así el eje y la etiqueta no redondean de más. */
function precisionDe(px) {
  const a = Math.abs(+px || 0);
  // Acciones y cripto grande (>=10) en 2 decimales; EUR (~1.08) y cripto 1-10 en 4,
  // para que el eje no colapse en "1.08".
  return decPrecio(a);   // regla única de la plataforma (assets/js/precio.js)
}
function ajustarPrecision(velas) {
  const last = velas && velas.length ? velas[velas.length - 1].close : 0;
  const p = precisionDe(last);
  S._prec = p;
  try { S.serie.applyOptions({ priceFormat: { type: 'price', precision: p, minMove: Math.pow(10, -p) } }); } catch (_) {}
}
/* Indicador de la FUENTE de datos (junto a Overview): cripto = Binance (gratis, sin tope);
   acciones = Twelve Data. Aquí irá el proveedor activo cuando haya respaldo con rotación. */
function pintarFuente() {
  const el = $('cat-src'); if (!el) return;
  const cr = S.activo && S.activo.cripto, es = S.lang === 'es';
  let nombre = cr ? 'Binance' : (D.proveedorActivo ? D.proveedorActivo() : 'Twelve Data');
  if (S._dataState === 'nodata') nombre = es ? 'Sin datos' : 'No data';           // la verdad: no hay dato real (no se inventan velas)
  else if (S._dataState === 'stale') nombre += es ? ' · caché' : ' · cached';      // sirviendo caché mientras el proveedor se recupera
  el.innerHTML = `<i></i>${nombre}`;
  el.className = 'cat-src' + (cr ? '' : ' td') + (S._dataState === 'nodata' ? ' off' : '');
}
/* Velas ESTRICTAMENTE ascendentes y sin duplicados (lightweight-charts lo exige; un tiempo repetido o
   desordenado pinta velas pisadas/torcidas = "mala formacion"). No cambia OHLC. Igual que en Sweep/S Trend. */
function saneaVelasCat(v) {
  if (!Array.isArray(v) || !v.length) return v || [];
  const m = new Map();
  for (const c of v) { if (!c || c.time == null || !(c.close > 0)) continue; m.set(c.time, c); }
  return Array.from(m.values()).sort((a, b) => a.time - b.time);
}
/* GRAFICA SIN HUECOS: la vela N abre donde cerro la N-1 (open[N] = close[N-1]). Los feeds de acciones/forex de
   Catalyst NO vienen de un solo exchange, asi que la apertura de cada barra no coincide con el cierre de la
   anterior y las velas "no nacen donde murio la anterior" (salian a media altura). Se fija SOLO la apertura;
   high/low/close siguen siendo los REALES (se estira la mecha si hace falta). NO es Heikin Ashi. Crea objetos
   nuevos: nunca muta las velas cacheadas por datos.js. Mismo arreglo ya aplicado en Sweep, S Trend, Veredicto. */
function conectarVelasCat(v) {
  if (!Array.isArray(v) || v.length < 2) return v || [];
  const out = v.slice();
  for (let i = 1; i < out.length; i++) {
    const o = out[i - 1].close, c = out[i];
    if (!(o > 0) || !c) continue;
    out[i] = { ...c, open: o, high: Math.max(c.high, o), low: Math.min(c.low, o) };
  }
  return out;
}
async function cargar(soft) {
  if (S._rep && (S._rep.activo() || S._rep.eligiendo())) { if (soft) return; S._rep.salir(true); }   // replay: el refresco no pisa; una carga nueva (otro par/TF) lo cierra
  const sp = $('cat-spin'); if (sp && !soft) sp.style.display = 'grid';
  // Trend+ es una ACCION puntual sobre la vista actual, no un modo que se queda activado: al cambiar
  // de activo o temporalidad (carga dura) se APAGA y se limpia, asi nunca arrastra una linea vieja
  // (indices de otro activo) ni se "bloquea". El usuario lo vuelve a tocar en la vista nueva si quiere.
  if (!soft && S.trendPlus) { S.trendPlus = false; S._tpLinea = null; S._tpKey = null; const _tb = $('cat-tplus'); if (_tb) _tb.classList.remove('on'); }
  const gen = (S.gen = (S.gen || 0) + 1);
  try {
    const rv = await D.velas(S.activo.par || S.activo.s, S.tf, 500, S.activo.cripto);
    if (gen !== S.gen) return;
    const velas = (rv && rv.velas) || [];
    S._dataState = !velas.length ? 'nodata' : (rv && rv.stale ? 'stale' : 'live');
    if (!velas.length) {
      // SIN dato real: NO se inventan velas. PERO el analista SIEMPRE se pinta (no se queda en blanco) y,
      // si aún no hay nada, se REINTENTA solo hasta que llegue el dato real. Antes el sintético tapaba el
      // primer hueco; al quitarlo, sin este reintento el analista no aparecía hasta tocar una estrategia.
      pintarFuente();
      const sp2 = $('cat-spin');
      if (!S.velas.length) {
        S._noDataN = (S._noDataN || 0) + 1;
        if (sp2) { sp2.textContent = S._noDataN >= 4 ? (S.lang === 'es' ? 'Datos de mercado no disponibles ahora mismo' : 'Market data unavailable right now') : (S.lang === 'es' ? 'Cargando datos de mercado…' : 'Loading market data…'); sp2.style.display = 'grid'; }
        if (!soft) { clearTimeout(S._retry); S._retry = setTimeout(() => { if (!S.velas.length) cargar(); }, 2500); }
      } else if (sp2 && !soft) sp2.style.display = 'none';
      try { pintarAnalista(); } catch (_) {}
      return;
    }
    clearTimeout(S._retry); S._noDataN = 0;
    const spL = $('cat-spin'); if (spL && spL.textContent !== 'Loading…') spL.textContent = 'Loading…';
    const limpias = conectarVelasCat(saneaVelasCat(velas));   // ascendentes, sin duplicados y SIN HUECOS (cada vela abre donde cerro la anterior)
    S.velas = limpias; S._pxAnim = null; S._fetchAt = Date.now();   // corta cualquier animación del activo anterior (si no, arrastra la última vela al precio viejo = mechazo falso)
    S.serie.setData(limpias.map((c) => ({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close })));
    ajustarPrecision(velas);
    recalc();
    sincronizarStreamCat();   // cripto: vela en formación por WebSocket (abre la vela nueva al cerrar la anterior, sin huecos)
    if (esS1()) { const at = anyTfOn(); s1Cargar(S.velas, S.tf, S.activo.s, S._r20, soft, at, S.activo.cripto); s1Evaluar(S.velas, S._r20, S.tf, at); }
    if (esRebote()) {
      /* REBOTE (3/4): multi-temporalidad SIN duplicar proveedores. Se REUTILIZA S.velas para el TF que
         ya esta en pantalla y se piden los otros con D.velas, que CACHEA por (simbolo, TF) con su TTL:
         pedir Diario/Hora/15m repetido no vuelve a golpear a Binance dentro del TTL. */
      const sym = S.activo.par || S.activo.s, cr = S.activo.cripto;
      const need = { '1D': null, '1h': null, '15m': null };
      if (Object.prototype.hasOwnProperty.call(need, S.tf)) need[S.tf] = S.velas;   // el TF actual ya esta cargado
      const faltan = Object.keys(need).filter((tf) => !need[tf]);
      const got = await Promise.all(faltan.map((tf) => D.velas(sym, tf, 400, cr).then((r) => r && r.velas).catch(() => null)));
      if (gen !== S.gen) return;
      faltan.forEach((tf, i) => { need[tf] = got[i]; });
      try { rEvaluar({ d1: need['1D'], h1: need['1h'], m15: need['15m'], lado: S.estr.lado }); } catch (_) {}
      lineaRebote();
    }
    if (esIman()) {
      /* EFECTO IMÁN: tendencia de VARIOS DÍAS (Diario) + sobre-extensión y Worden en 15m. Se reutiliza
         S.velas para el TF en pantalla y se piden los otros con D.velas (cachea por simbolo+TF). */
      const sym = S.activo.par || S.activo.s, cr = S.activo.cripto;
      const need = { '1D': null, '15m': null };
      if (Object.prototype.hasOwnProperty.call(need, S.tf)) need[S.tf] = S.velas;
      const faltan = Object.keys(need).filter((tf) => !need[tf]);
      const got = await Promise.all(faltan.map((tf) => D.velas(sym, tf, 400, cr).then((r) => r && r.velas).catch(() => null)));
      if (gen !== S.gen) return;
      faltan.forEach((tf, i) => { need[tf] = got[i]; });
      try { iEvaluar({ d1: need['1D'], m15: need['15m'] }); } catch (_) {}
    }
    if (S.chart) S.chart.timeScale().applyOptions({ timeVisible: S.tf !== '1D' && S.tf !== '1W' && S.tf !== '48h' });
    if (!soft) { try { S.chart.priceScale('right').applyOptions({ autoScale: true }); } catch (_) {} vistaDefecto(); }   // en el refresco en vivo NO se resetea el zoom (antes 'parpadeaba')
    const t = await D.ticker(S.activo.par || S.activo.s, S.activo.cripto).catch(() => null);
    if (gen !== S.gen) return;   // cambió de activo mientras pedía el ticker
    pintarPx(t); pintarFuente();
    empujarFeed(); pintarAnalista(); actualizarEntrada(); actualizarPip();
    if (S.ovOpen && S.opc.sym !== S.activo.s) cargarOpciones(true);   // cambio de simbolo: recarga la cadena
  } catch (_) {}
  if (gen === S.gen && sp && !soft) sp.style.display = 'none';
}

/* Linea de tendencia automatica para Cambio de tendencia: une los pivotes (maximos de
   la tendencia bajista previa cuando se busca el cambio AL ALZA; minimos de la alcista
   cuando se busca A LA BAJA) de las ultimas velas con una regresion y la prolonga hasta
   la vela actual. Es la linea que la estrategia pide trazar; aqui aparece sola para que
   el escenario se vea de verdad. Devuelve un array alineado por indice (null antes). */
/* [REESCRITA] La version anterior buscaba el extremo de una "tendencia previa" y degeneraba en
   una tendencia limpia (en una alcista el minimo mas bajo cae al inicio, el tramo queda minusculo
   y la recta se clavaba en un solo punto). Ahora se detecta la tendencia REAL por pivotes swing y
   se traza la recta que DESCANSA sobre ellos: casco inferior para el soporte alcista, superior
   para la resistencia bajista. Asi se apoya en 3-4 pivotes o mas, no en uno. */
function lineaTendencia(velas, alza) {
  const n = velas.length, out = velas.map((c) => ({ time: c.time, value: null }));
  if (n < 40) return out;
  const N = Math.min(140, n), i0 = n - N, w = 3;
  // pivotes swing confirmados (ventana w a cada lado)
  const piv = (lado) => { const r = []; for (let i = i0 + w; i < n - w; i++) { let ok = true; for (let j = i - w; j <= i + w; j++) { if (j === i) continue; if (lado === 'lo' ? velas[j].low <= velas[i].low : velas[j].high >= velas[i].high) { ok = false; break; } } if (ok) r.push(i); } return r; };
  const lows = piv('lo'), highs = piv('hi');
  // direccion REAL: minimos ascendentes => alcista (soporte); maximos descendentes => bajista (resistencia)
  const subLows = lows.length >= 2 && velas[lows[lows.length - 1]].low > velas[lows[0]].low;
  const subHighs = highs.length >= 2 && velas[highs[highs.length - 1]].high > velas[highs[0]].high;
  let soporte;
  if (subLows && subHighs) soporte = true;
  else if (!subLows && !subHighs) soporte = false;
  else soporte = !!alza;                                 // mixto: lo decide la estrategia
  const pts = soporte ? lows : highs;
  if (pts.length < 2) return out;
  const Y = (i) => soporte ? velas[i].low : velas[i].high;
  // casco monotono: inferior para soporte (deja todos los minimos por encima), superior para resistencia
  const hull = [];
  for (const i of pts) {
    while (hull.length >= 2) {
      const a = hull[hull.length - 2], b = hull[hull.length - 1];
      const cross = (b.i - a.i) * (Y(i) - a.y) - (b.y - a.y) * (i - a.i);
      if (soporte ? cross <= 0 : cross >= 0) hull.pop(); else break;
    }
    hull.push({ i, y: Y(i) });
  }
  if (hull.length < 2) return out;
  // arista MAS RECIENTE del casco: es el soporte/resistencia vigente sobre el que descansa
  // el precio AHORA. La version anterior tomaba el tramo mas ANCHO (casi siempre el mas viejo,
  // anclado 120 de 140 velas atras) y por eso la recta cruzaba toda la grafica en diagonal.
  const s1 = hull[hull.length - 2], s2 = hull[hull.length - 1];
  const m = (s2.y - s1.y) / (s2.i - s1.i);
  if (!isFinite(m)) return out;
  for (let i = s1.i; i < n; i++) out[i].value = s1.y + m * (i - s1.i);   // prolongada hasta la vela actual
  return out;
}
function recalc() {
  const v = S.velas; if (!v || !v.length) return;
  const cl = (a) => a.filter((p) => p.value != null);
  const r20 = sma(v, 20), r40 = sma(v, 40), r100 = sma(v, 100), r200 = sma(v, 200);
  const m20 = cl(r20);
  S.ind.ma20.setData(m20); S.ind.ma40.setData(cl(r40));
  S.ind.ma100.setData(cl(r100)); S.ind.ma200.setData(cl(r200));
  S._ma20 = m20.length ? m20[m20.length - 1].value : null;
  const bb = bollinger(v, S.bbCfg.period || 20, S.bbCfg.k || 2, S.bbCfg.maType || 'SMA', S.bbCfg.source || 'close', S.bbCfg.offset || 0);
  S.ind.bbA.setData(cl(bb.alta)); S.ind.bbM.setData(cl(bb.media)); S.ind.bbB.setData(cl(bb.baja));
  const tr = lineaTendencia(v, S.estr.lado === 'call');
  try { S.ind.trend.setData(cl(tr)); } catch (_) {}
  // arrays CRUDOS (alineados por indice) para la manito sobre cada linea
  S._r20 = r20;
  S._lin = [['ma20', r20, S.ind.ma20], ['ma40', r40, S.ind.ma40], ['ma100', r100, S.ind.ma100], ['ma200', r200, S.ind.ma200], ['trend', tr, S.ind.trend], ['bbA', bb.alta, S.ind.bbA], ['bbM', bb.media, S.ind.bbM], ['bbB', bb.baja, S.ind.bbB]];
  const w = worden(v, 14, 3, 3);
  S._wData = { k: cl(w.k), s: cl(w.señal) };               // se cachea; se aplica si el panel existe
  if (S.ind.wK) { try { S.ind.wK.setData(S._wData.k); S.ind.wS.setData(S._wData.s); } catch (_) {} }
  aplicarVisibilidad();
}
/* Crea o quita el panel del Worden Stochastics segun lo use la estrategia. Al
   quitarlo (removeSeries deja el panel sin series y la libreria lo elimina), la
   grafica de precio recupera TODO el alto y no asoma ningun eje 0..100. */
function ensureWorden(on) {
  const LC = S.LC, chart = S.chart; if (!chart || !LC) return;
  if (on && !S.ind.wK) {
    S.ind.wK = chart.addSeries(LC.LineSeries, { color: '#2ee86a', lineWidth: 2, priceLineVisible: false, lastValueVisible: true }, 1);
    S.ind.wS = chart.addSeries(LC.LineSeries, { color: '#ff5b6e', lineWidth: 2, priceLineVisible: false, lastValueVisible: false }, 1);
    try { S.ind.wK.applyOptions({ autoscaleInfoProvider: () => ({ priceRange: { minValue: 0, maxValue: 100 } }) }); } catch (_) {}
    [20, 50, 80].forEach((lv) => { try { S.ind.wK.createPriceLine({ price: lv, color: 'rgba(255,255,255,.18)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true }); } catch (_) {} });
    if (S._wData) { try { S.ind.wK.setData(S._wData.k); S.ind.wS.setData(S._wData.s); } catch (_) {} }
    try { const ps = chart.panes(); if (ps[1]) ps[1].setHeight(140); } catch (_) {}
  } else if (!on && S.ind.wK) {
    try { chart.removeSeries(S.ind.wK); } catch (_) {}
    try { chart.removeSeries(S.ind.wS); } catch (_) {}
    S.ind.wK = null; S.ind.wS = null;
  }
}
function aplicarVisibilidad() {
  const cfg = GRUPO_IND[S.estr.grupo] || GRUPO_IND['Cambio de tendencia'];
  const set = (s, on) => { try { s && s.applyOptions({ visible: !!on }); } catch (_) {} };
  set(S.ind.ma20, cfg.ma20); set(S.ind.ma40, cfg.ma40);
  set(S.ind.ma100, cfg.ma100); set(S.ind.ma200, cfg.ma200);
  // En la estrategia 1 la central de Bollinger ES la media de 20 (ya pintada en dorado): no se
  // duplica, y las bandas van finas y suaves para que la media mande.
  // La LINEA CENTRAL es siempre la MA20 iluminada (como en Trend Shift): la banda media bbM solo se
  // muestra si la estrategia NO trae MA20 encendida, para no duplicar y para que la central se ilumine.
  set(S.ind.bbA, cfg.bb); set(S.ind.bbM, cfg.bb && !cfg.ma20); set(S.ind.bbB, cfg.bb);
  try {
    const sub = esS1(), LS = { solid: 0, dotted: 1, dashed: 2 };
    const bcol = S.bbCfg.col || (sub ? 'rgba(120,150,200,.45)' : 'rgba(120,150,200,.6)');
    const bw = S.bbCfg.grosor || (sub ? 1 : 2), lab = !!S.bbCfg.labels;
    const prec = (S.bbCfg.precision && S.bbCfg.precision !== 'default') ? +S.bbCfg.precision : null;
    const comun = { lineWidth: bw, lastValueVisible: lab, priceLineVisible: false };
    if (prec != null) comun.priceFormat = { type: 'price', precision: prec, minMove: Math.pow(10, -prec) };
    S.ind.bbA.applyOptions({ ...comun, color: S.bbCfg.colUp || bcol, lineStyle: LS[S.bbCfg.estiloUp] != null ? LS[S.bbCfg.estiloUp] : 0 });
    S.ind.bbB.applyOptions({ ...comun, color: S.bbCfg.colLo || bcol, lineStyle: LS[S.bbCfg.estiloLo] != null ? LS[S.bbCfg.estiloLo] : 0 });
    S.ind.bbM.applyOptions(Object.assign({ lastValueVisible: lab, priceLineVisible: false, lineStyle: LS[S.bbCfg.estilo] != null ? LS[S.bbCfg.estilo] : 0 }, prec != null ? { priceFormat: comun.priceFormat } : {}, S.bbCfg.col ? { color: S.bbCfg.col } : {}));
  } catch (_) {}
  // estilos por indicador (barra de ajustes al hacer clic en su linea)
  for (const key of ['ma20', 'ma40', 'ma100', 'ma200']) {
    const c = S.maCfg[key]; if (!c || !S.ind[key]) continue;
    try {
      const o = Object.assign({}, c.col ? { color: c.col } : {}, c.grosor ? { lineWidth: c.grosor } : {}, c.estilo ? { lineStyle: LS[c.estilo] != null ? LS[c.estilo] : 0 } : {}, c.labels != null ? { lastValueVisible: !!c.labels } : {});
      if (c.precision && c.precision !== 'default') { const p = +c.precision; o.priceFormat = { type: 'price', precision: p, minMove: Math.pow(10, -p) }; }
      S.ind[key].applyOptions(o);
    } catch (_) {}
  }
  set(S.ind.trend, cfg.trend && !esS1());          // en la estrategia 1 la linea la traza su motor (fx)
  // Worden Stochastics: SOLO en Efecto iman (es su confirmacion de compra). En el
  // resto se quita su panel para que la grafica de precio ocupe todo el alto, en
  // vez de dejar un oscilador que la estrategia no usa.
  ensureWorden(!!cfg.worden);
  const lbl = $('cat-osclabel'); if (lbl) lbl.style.display = cfg.worden ? '' : 'none';
  const wrap = $('cat-cvwrap'); if (wrap) wrap.classList.toggle('con-osc', !!cfg.worden);   // el logo sube si hay panel abajo
  try { if (S.ind.pmLine) { S.serie.removePriceLine(S.ind.pmLine); S.ind.pmLine = null; } } catch (_) {}
  if (cfg.pm && S._ma20 != null && !esRebote()) {   // en Rebote el punto medio REAL es el MM20 DIARIO, lo dibuja rDibujar (no el MM20 del TF actual)
    try { S.ind.pmLine = S.serie.createPriceLine({ price: S._ma20, color: 'rgba(232,184,75,.55)', lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: 'Midpoint' }); } catch (_) {}
  }
  lineaRebote();
  // Panel de indicadores del cliente: lo que el usuario elige GANA sobre el default de la estrategia.
  // (La iluminacion del VWAP Pro ya recorre toda linea visible, asi que al encender una, se ilumina.)
  for (const id of ['ma20', 'ma40', 'ma100', 'ma200', 'bb']) {
    if (S.indU[id] == null) continue;
    indKeys(id).forEach((k) => set(S.ind[k], S.indU[id]));
  }
  const ib = $('cat-indbtn'); if (ib) ib.classList.toggle('on', indAlgunoVisible());
}
/* Rebote: etiqueta del punto medio DIARIO en el eje de precios (price line nativa SIN linea: la linea
   tornasol la dibuja rDibujar en fx). Se quita sola al salir de la estrategia o si no hay nivel. */
function lineaRebote() {
  try { if (S.ind.rebLine) { S.serie.removePriceLine(S.ind.rebLine); S.ind.rebLine = null; } } catch (_) {}
  if (!esRebote() || !S.serie || REB.maDia == null) return;
  const color = REB.fase === 'roto' ? 'rgba(150,160,172,.9)' : REB.lado === 'call' ? 'rgba(46,232,106,.9)' : REB.lado === 'put' ? 'rgba(255,91,110,.9)' : 'rgba(140,200,255,.9)';
  try { S.ind.rebLine = S.serie.createPriceLine({ price: REB.maDia, color, lineWidth: 1, lineStyle: 1, lineVisible: false, axisLabelVisible: true, title: 'Daily MA20' }); } catch (_) {}
}
/* Series que controla cada indicador del panel (individuales, para poder quitar la MA 20 sola). */
function indKeys(id) {
  if (id === 'bb') return esS1() ? ['bbA', 'bbB'] : ['bbA', 'bbM', 'bbB'];
  if (id === 'ma20' || id === 'ma40' || id === 'ma100' || id === 'ma200') return [id];
  return [];
}
const indVisible = (k) => { try { return S.ind[k] && S.ind[k].options().visible !== false; } catch (_) { return false; } };
const indOn = (id) => id === 'trend' ? !(S1.estilo && S1.estilo.oculto) : id === 'vwap' ? !!(S.vwapCfg && S.vwapCfg.on) : id === 'vol' ? !!(S.vwapCfg && S.vwapCfg.volOn) : indKeys(id).every((k) => indVisible(k));
const indAlgunoVisible = () => indVisible('ma40') || indVisible('ma100') || indVisible('ma200');
/* Menu de indicadores (estilo Multichart): los que usa el cliente. Toca y se enciende/apaga. */
function menuIndicadores() {
  if ($('cat-indmenu')) { cerrarMenus(); return; }
  cerrarMenus();
  const secs = [
    ['Moving averages', [
      { id: 'ma20', nom: 'MA 20', dot: '#E8B84B' }, { id: 'ma40', nom: 'MA 40', dot: '#49b6ff' },
      { id: 'ma100', nom: 'MA 100', dot: '#8f7cf0' }, { id: 'ma200', nom: 'MA 200', dot: '#ff8fbf' }
    ]],
    ['Bands', [{ id: 'bb', nom: 'Bollinger (20)', dot: '#7e96c8' }]],
    ['Volume & VWAP', [{ id: 'vwap', nom: 'VWAP', dot: '#8ab4ff', gear: true }, { id: 'vol', nom: 'Volume', dot: '#49b6ff', gear: true }]]
  ];
  if (esS1()) secs.push(['Strategy', [{ id: 'trend', nom: 'Trend zone', dot: (S1.estilo && S1.estilo.rgb) ? `rgb(${S1.estilo.rgb})` : '#2bf59e' }]]);
  const m = document.createElement('div'); m.id = 'cat-indmenu';
  m.innerHTML = `<div class="cat-ihdr">Indicators</div>` + secs.map(([lbl, rows]) =>
    `<div class="cat-isec">${lbl}</div>` + rows.map((d) => `<button type="button" class="cat-irow ${indOn(d.id) ? 'on' : ''}" data-id="${d.id}">
      <i class="cat-idot" style="background:${d.dot}"></i><span class="cat-iname">${d.nom}</span>${d.gear ? `<span class="cat-igear" data-gear="${d.id}" title="Settings">${IC.gear}</span>` : ''}<span class="cat-isw"><i></i></span></button>`).join('')
  ).join('');
  ($('cat-overlay') || document.body).appendChild(m);   // dentro del overlay: al dar Back se va con la herramienta y no queda flotando sobre otra sección
  const r = $('cat-indbtn').getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.style.maxHeight = Math.max(160, window.innerHeight - (r.bottom + 6) - 12) + 'px';   // responsivo: nunca rompe la parte de abajo, hace scroll
  m.querySelectorAll('.cat-igear').forEach((gr) => gr.onclick = (e) => {
    e.stopPropagation();
    abrirVWAPWin($('cat-overlay') || document.body, S.vwapCfg, () => { ['vwap', 'vol'].forEach((id) => { const r = m.querySelector(`.cat-irow[data-id="${id}"]`); if (r) r.classList.toggle('on', indOn(id)); }); }, S.lang);
  });
  m.querySelectorAll('.cat-irow').forEach((b) => b.onclick = (e) => {
    e.stopPropagation(); const id = b.getAttribute('data-id'); const on = !indOn(id);
    if (id === 'trend') { if (S1.estilo) S1.estilo.oculto = !on; }
    else if (id === 'vwap') { S.vwapCfg.on = on; try { pintarAnalista(); } catch (_) {} }   // refresca la lectura de VWAP del analista al instante
    else if (id === 'vol') { S.vwapCfg.volOn = on; try { pintarAnalista(); } catch (_) {} }
    else { S.indU[id] = on; aplicarVisibilidad(); try { pintarAnalista(); } catch (_) {} }
    b.classList.toggle('on', indOn(id));
  });
  setTimeout(() => document.addEventListener('click', function cl(ev) { const sel = $('cat-indbtn'); if (!m.contains(ev.target) && sel && !sel.contains(ev.target)) { cerrarMenus(); document.removeEventListener('click', cl); } }), 0);
}

/* ───────── barra de ajustes del indicador (COPIA de la barra de Multichart) ─────────
   Clic en la linea de tendencia o en las bandas de Bollinger -> barra horizontal arriba al
   centro: color, grosor, intensidad (trend) o periodo/desviacion (bb), y quitar. No se inventa
   la barra: usa el mismo estilo que la de dibujo (nv-topbar / nv-tb-*). */
const SB_PALETA = ['#2bf59e', '#E8B84B', '#22d3ee', '#49b6ff', '#8f7cf0', '#ff5b6e', '#ff8fbf', '#a3e635', '#ffffff'];
const hexRGB = (hex) => { if (hex.indexOf('rgb') === 0) return hex.replace(/[^0-9,]/g, ''); const n = parseInt(hex.slice(1), 16); return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`; };
let _setbarFor = null;
function cerrarSetbar() { const b = $('cat-setbar'); if (b) b.remove(); document.querySelectorAll('.cat-sb-pop').forEach((p) => p.remove()); _setbarFor = null; }
function colorActual(target) {
  if (target === 'trend') { if (S1.estilo && S1.estilo.rgb) return `rgb(${S1.estilo.rgb})`; const baj = S1.linea && S1.linea.tipo === 'bajista'; return baj ? 'rgb(255,77,110)' : 'rgb(43,245,158)'; }
  if (target === 'bb') return S.bbCfg.col || 'rgb(120,150,200)';
  return (S.maCfg[target] && S.maCfg[target].col) || '#E8B84B';
}
function grosorActual(target) {
  if (target === 'trend') return (S1.estilo && S1.estilo.grosor) || 1;
  if (target === 'bb') return S.bbCfg.grosor || (esS1() ? 1 : 2);
  return (S.maCfg[target] && S.maCfg[target].grosor) || 2;
}
function abrirSetbar(target) {
  if (_setbarFor === target && $('cat-setbar')) { cerrarSetbar(); return; }
  cerrarSetbar(); cerrarMenus(); _setbarFor = target;
  const bar = document.createElement('div'); bar.id = 'cat-setbar'; bar.className = 'cat-setbar';
  $('cat-cvwrap').appendChild(bar);
  pintarSetbar(bar, target);
  // arrastrable por el grip (como la barra de Multichart)
  let drag = null;
  bar.addEventListener('mousedown', (e) => { if (!e.target.closest('.nv-tb-grip')) return; e.preventDefault(); const r = bar.getBoundingClientRect(), pr = $('cat-cvwrap').getBoundingClientRect(); drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, pr }; });
  window.addEventListener('mousemove', (e) => { if (!drag) return; const w = bar.offsetWidth, h = bar.offsetHeight; let nx = e.clientX - drag.dx - drag.pr.left, ny = e.clientY - drag.dy - drag.pr.top; nx = Math.max(4, Math.min(drag.pr.width - w - 4, nx)); ny = Math.max(4, Math.min(drag.pr.height - h - 4, ny)); bar.style.left = nx + 'px'; bar.style.top = ny + 'px'; bar.style.transform = 'none'; });
  window.addEventListener('mouseup', () => { drag = null; });
  setTimeout(() => document.addEventListener('mousedown', function cl(ev) { if (!bar.contains(ev.target) && !ev.target.closest('.cat-sb-pop')) { cerrarSetbar(); document.removeEventListener('mousedown', cl); } }), 0);
}
function pintarSetbar(bar, target) {
  const esTrend = target === 'trend', esBB = target === 'bb';
  const titulo = esTrend ? 'Trend line' : esBB ? 'Bollinger' : (NOMBRE_IND[target] || target);
  const col = colorActual(target), gro = grosorActual(target);
  let h = `<span class="nv-tb-grip" title="Move"><svg viewBox="0 0 12 20" width="11" height="18"><circle cx="3.5" cy="4" r="1.3" fill="currentColor"/><circle cx="8.5" cy="4" r="1.3" fill="currentColor"/><circle cx="3.5" cy="10" r="1.3" fill="currentColor"/><circle cx="8.5" cy="10" r="1.3" fill="currentColor"/><circle cx="3.5" cy="16" r="1.3" fill="currentColor"/><circle cx="8.5" cy="16" r="1.3" fill="currentColor"/></svg></span>`;
  h += `<span class="cat-sb-tag">${titulo}</span><span class="nv-tb-sep"></span>`;
  h += `<button class="nv-tb-b nv-tb-color" data-a="color" title="Color"><span class="nv-tb-swatch" style="background:${col}"></span></button>`;
  h += '<span class="nv-tb-sep"></span>' + [1, 2, 3].map((w) => `<button class="nv-tb-b nv-tb-gr ${gro === w ? 'on' : ''}" data-gr="${w}"><i style="height:${w + 1}px"></i></button>`).join('');
  if (esTrend) { const iv = (S1.estilo && S1.estilo.inten) || 1; h += '<span class="nv-tb-sep"></span>' + [['Soft', 0.6], ['Med', 1], ['Strong', 1.5]].map((e) => `<button class="nv-tb-b nv-tb-tx ${iv === e[1] ? 'on' : ''}" data-int="${e[1]}" title="Intensity">${e[0]}</button>`).join(''); }
  if (!esTrend) { const es = S.lang === 'es'; h += `<span class="nv-tb-sep"></span><button class="nv-tb-b nv-tb-cfg" data-a="cfg" title="${es ? 'Ajustes' : 'Settings'}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h6M14 17h6"/><circle cx="15" cy="7" r="1.8" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.8" fill="currentColor" stroke="none"/><circle cx="12" cy="17" r="1.8" fill="currentColor" stroke="none"/></svg><span>${es ? 'Configuración' : 'Settings'}</span></button>`; }
  h += `<span class="nv-tb-sep"></span><button class="nv-tb-b nv-tb-del" data-a="del" title="Hide"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>`;
  bar.innerHTML = h;
  const aplicarGro = (w) => { if (esTrend) { if (S1.estilo) S1.estilo.grosor = w; } else if (esBB) { S.bbCfg.grosor = w; aplicarVisibilidad(); } else { (S.maCfg[target] = S.maCfg[target] || {}).grosor = w; aplicarVisibilidad(); } pintarSetbar(bar, target); };
  bar.querySelectorAll('.nv-tb-gr').forEach((b) => b.onclick = (e) => { e.stopPropagation(); aplicarGro(+b.dataset.gr); });
  bar.querySelectorAll('[data-int]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); if (S1.estilo) S1.estilo.inten = +b.dataset.int; pintarSetbar(bar, target); });
  bar.querySelectorAll('[data-p]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); S.bbCfg.period = Math.max(5, Math.min(60, S.bbCfg.period + (+b.dataset.p))); recalc(); pintarSetbar(bar, target); });
  bar.querySelectorAll('[data-k]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); S.bbCfg.k = Math.max(1, Math.min(4, +(S.bbCfg.k + (+b.dataset.k)).toFixed(1))); recalc(); pintarSetbar(bar, target); });
  const cb = bar.querySelector('[data-a="color"]'); if (cb) cb.onclick = (e) => { e.stopPropagation(); setbarColorPop(cb, target, bar); };
  const cfg = bar.querySelector('[data-a="cfg"]'); if (cfg) cfg.onclick = (e) => { e.stopPropagation(); if (esBB) abrirBBWin(); else abrirMAWin(target); };
  const del = bar.querySelector('[data-a="del"]'); if (del) del.onclick = (e) => { e.stopPropagation();
    if (esTrend) { if (S1.estilo) S1.estilo.oculto = true; } else if (esBB) { S.indU.bb = false; aplicarVisibilidad(); } else { S.indU[target] = false; aplicarVisibilidad(); }
    cerrarSetbar(); };
}
function setbarColorPop(anchor, target, bar) {
  document.querySelectorAll('.cat-sb-pop').forEach((p) => p.remove());
  const pop = document.createElement('div'); pop.className = 'nv-pop nv-pop-col cat-sb-pop';
  pop.innerHTML = SB_PALETA.map((c) => `<button class="nv-pc" data-col="${c}" style="background:${c}"></button>`).join('');
  $('cat-cvwrap').appendChild(pop);
  const ar = anchor.getBoundingClientRect(), pr = $('cat-cvwrap').getBoundingClientRect();
  pop.style.left = Math.max(6, Math.min(pr.width - 196, ar.left - pr.left)) + 'px'; pop.style.top = (ar.bottom - pr.top + 6) + 'px';
  pop.querySelectorAll('[data-col]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const hex = b.dataset.col;
    if (target === 'trend') { if (S1.estilo) S1.estilo.rgb = hexRGB(hex); } else if (target === 'bb') { S.bbCfg.col = hex; aplicarVisibilidad(); } else { (S.maCfg[target] = S.maCfg[target] || {}).col = hex; aplicarVisibilidad(); }
    pop.remove(); pintarSetbar(bar, target); });
}

/* ───────── Ventana de ajustes de Bollinger (estilo TradingView, con NUESTRA paleta) ─────────
   Se abre con el boton Configuracion de la barra. Dos pestañas: Estilo y Entradas de datos (sin
   Visibilidad). Ingles por defecto, con EN/ES junto a la X. NO cambia el calculo por defecto: solo
   si el usuario toca una opcion. Cancelar deshace; Aceptar mantiene. */
let _bbTab = 'estilo';
function cerrarBBWin() { ['cat-bbwin', 'cat-bbwin-bd'].forEach((id) => { const e = $(id); if (e) e.remove(); }); document.querySelectorAll('.cat-bw-pop').forEach((p) => p.remove()); }
function bbWinColorPop(anchor, attr, redibuja) {
  document.querySelectorAll('.cat-bw-pop').forEach((p) => p.remove());
  const pop = document.createElement('div'); pop.className = 'nv-pop nv-pop-col cat-bw-pop';
  pop.innerHTML = SB_PALETA.map((c) => `<button class="nv-pc" data-col="${c}" style="background:${c}"></button>`).join('');
  document.body.appendChild(pop);
  const ar = anchor.getBoundingClientRect();
  pop.style.left = Math.max(6, Math.min(window.innerWidth - 200, ar.left)) + 'px'; pop.style.top = (ar.bottom + 6) + 'px';
  pop.querySelectorAll('[data-col]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); S.bbCfg[attr] = b.dataset.col; recalc(); aplicarVisibilidad(); pop.remove(); redibuja(); });
  setTimeout(() => document.addEventListener('click', function cl(ev) { if (!pop.contains(ev.target) && ev.target !== anchor) { pop.remove(); document.removeEventListener('click', cl); } }), 0);
}
function abrirBBWin() {
  cerrarBBWin(); cerrarSetbar();
  const es0 = S.lang === 'es', snap = JSON.stringify(S.bbCfg);
  const bd = document.createElement('div'); bd.id = 'cat-bbwin-bd'; bd.className = 'cat-bbwin-bd';
  const w = document.createElement('div'); w.id = 'cat-bbwin'; w.className = 'cat-bbwin';
  document.body.appendChild(bd); document.body.appendChild(w);
  const apply = () => { recalc(); aplicarVisibilidad(); };
  const render = () => {
    const es = S.lang === 'es', T = (en, e) => es ? e : en, c = S.bbCfg;
    const MA = ['SMA', 'EMA', 'SMMA', 'WMA', 'VWMA'];
    const SRC = [['close', T('Close', 'Cierre')], ['open', T('Open', 'Apertura')], ['high', T('High', 'Máximo')], ['low', T('Low', 'Mínimo')], ['volume', T('Volume', 'Volumen')], ['hl2', '(H+L)/2'], ['hlc3', '(H+L+C)/3'], ['ohlc4', '(O+H+L+C)/4'], ['hlc4', '(H+L+C)/4']];
    const LST = [['solid', T('Solid', 'Sólida')], ['dashed', T('Dashed', 'Discontinua')], ['dotted', T('Dotted', 'Punteada')]];
    const selOpts = {};
    const sel = (val, opts, f) => { selOpts[f] = opts; const cur = opts.find((o) => String(Array.isArray(o) ? o[0] : o) === String(val)); const lab = cur ? (Array.isArray(cur) ? cur[1] : cur) : val; return `<button type="button" class="cat-bw-sel" data-self="${f}"><span>${esc(String(lab))}</span><i class="cat-bw-cv"></i></button>`; };
    const spin = (f, val, mn, mx, st) => `<span class="cat-bw-numw"><input type="number" class="cat-bw-num" data-f="${f}" value="${val}" min="${mn}" max="${mx}"${st ? ` step="${st}"` : ''}><span class="cat-bw-steps"><button type="button" class="cat-bw-st up" data-dir="1" tabindex="-1"></button><button type="button" class="cat-bw-st dn" data-dir="-1" tabindex="-1"></button></span></span>`;
    const sw = (col, f) => `<button class="cat-bw-sw" data-sw="${f}" style="background:${col || '#7896c8'}"></button>`;
    const chk = (on, f, l) => `<label class="cat-bw-ck"><input type="checkbox" data-c="${f}" ${on ? 'checked' : ''}><i></i><span>${l}</span></label>`;
    const tog = (on, f) => `<button class="cat-bw-tog ${on ? 'on' : ''}" data-t="${f}"><i></i></button>`;
    let body;
    if (_bbTab === 'entradas') {
      body = `
        <div class="cat-bw-r"><span>${T('Length', 'Longitud')}</span>${spin('period', c.period, 1, 200)}</div>
        <div class="cat-bw-r"><span>${T('Basis MA type', 'Tipo de base de MA')}</span>${sel(c.maType, MA, 'maType')}</div>
        <div class="cat-bw-r"><span>${T('Source', 'Fuente')}</span>${sel(c.source, SRC, 'source')}</div>
        <div class="cat-bw-r"><span>StdDev</span>${spin('k', c.k, 0.1, 10, 0.1)}</div>
        <div class="cat-bw-r"><span>${T('Offset', 'Compensación')}</span>${spin('offset', c.offset, -50, 50)}</div>
        <div class="cat-bw-sec">${T('CALCULATION', 'CÁLCULO')}</div>
        <div class="cat-bw-r"><span>${T('Timeframe', 'Intervalo de tiempo')}</span>${sel('chart', [['chart', T('Chart', 'Gráfico')]], 'tfcalc')}</div>
        <div class="cat-bw-r wide">${chk(c.waitClose, 'waitClose', T('Wait for timeframe closes', 'Espere al cierre de los intervalos'))}</div>
        <div class="cat-bw-sec">${T('LEVELS', 'NIVELES')}</div>
        <div class="cat-bw-r glow"><span>${T('Day high / low', 'Máximo y mínimo del día')}</span>${tog(c.diaHL, 'diaHL')}</div>`;
    } else {
      body = `
        <div class="cat-bw-r"><span>${T('Basis', 'Base')}</span><div class="cat-bw-line">${sw(c.col, 'col')}${sel(c.estilo, LST, 'estilo')}</div></div>
        <div class="cat-bw-r"><span>${T('Upper', 'Superior')}</span><div class="cat-bw-line">${sw(c.colUp || c.col, 'colUp')}${sel(c.estiloUp, LST, 'estiloUp')}</div></div>
        <div class="cat-bw-r"><span>${T('Lower', 'Menor')}</span><div class="cat-bw-line">${sw(c.colLo || c.col, 'colLo')}${sel(c.estiloLo, LST, 'estiloLo')}</div></div>
        <div class="cat-bw-r"><span>${T('Background', 'Fondo')}</span><input type="range" class="cat-bw-rng" data-r="fondo" min="0" max="1" step="0.05" value="${c.fondo}"></div>
        <div class="cat-bw-r"><span>${T('Thickness', 'Grosor')}</span>${sel(c.grosor || 1, [['1', '1'], ['2', '2'], ['3', '3']], 'grosor')}</div>
        <div class="cat-bw-r glow"><span>${T('Illumination', 'Iluminación')}</span>${tog(c.ilum !== false, 'ilum')}</div>
        <div class="cat-bw-sec">${T('OUTPUT VALUES', 'VALORES DE SALIDA')}</div>
        <div class="cat-bw-r"><span>${T('Precision', 'Precisión')}</span>${sel(c.precision, [['default', T('Default', 'Por defecto')], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], 'precision')}</div>
        <div class="cat-bw-r wide">${chk(c.labels, 'labels', T('Labels on price scale', 'Etiquetas en la escala de precios'))}</div>
        <div class="cat-bw-r wide">${chk(c.status, 'status', T('Values in status line', 'Valores en la línea de estado'))}</div>
        <div class="cat-bw-r wide">${chk(c.statusInputs, 'statusInputs', T('Inputs in status line', 'Entradas en línea de estado'))}</div>`;
    }
    w.innerHTML = `
      <div class="cat-bw-h"><b>BB</b><span class="cat-bw-sp"></span><button class="cat-bw-lang" data-lang>${es ? 'EN' : 'ES'}</button><button class="cat-bw-x" data-x title="${T('Close', 'Cerrar')}">✕</button></div>
      <div class="cat-bw-tabs"><button class="cat-bw-tab ${_bbTab === 'entradas' ? 'on' : ''}" data-tab="entradas">${T('Inputs', 'Entradas de datos')}</button><button class="cat-bw-tab ${_bbTab === 'estilo' ? 'on' : ''}" data-tab="estilo">${T('Style', 'Estilo')}</button></div>
      <div class="cat-bw-body">${body}</div>
      <div class="cat-bw-foot"><button class="cat-bw-cancel" data-cancel>${T('Cancel', 'Cancelar')}</button><button class="cat-bw-ok" data-ok>${T('OK', 'Aceptar')}</button></div>`;
    w.querySelectorAll('[data-tab]').forEach((b) => b.onclick = () => { _bbTab = b.dataset.tab; render(); });
    w.querySelector('[data-lang]').onclick = () => { S.lang = es ? 'en' : 'es'; render(); };
    w.querySelector('[data-x]').onclick = () => cerrarBBWin();
    w.querySelector('[data-ok]').onclick = () => cerrarBBWin();
    w.querySelector('[data-cancel]').onclick = () => { try { Object.assign(S.bbCfg, JSON.parse(snap)); } catch (_) {} apply(); cerrarBBWin(); };
    w.querySelectorAll('input[data-f]').forEach((el) => { el.oninput = () => { const v = el.value, num = +v; S.bbCfg[el.dataset.f] = (v !== '' && isFinite(num) && /^-?\d+(\.\d+)?$/.test(v)) ? num : v; apply(); }; });
    w.querySelectorAll('[data-r]').forEach((r) => r.oninput = () => { S.bbCfg[r.dataset.r] = +r.value; });
    w.querySelectorAll('[data-c]').forEach((c2) => c2.onchange = () => { S.bbCfg[c2.dataset.c] = c2.checked; apply(); });
    w.querySelectorAll('[data-t]').forEach((t) => t.onclick = () => { S.bbCfg[t.dataset.t] = !S.bbCfg[t.dataset.t]; t.classList.toggle('on'); });
    w.querySelectorAll('[data-sw]').forEach((s) => s.onclick = (e) => { e.stopPropagation(); bbWinColorPop(s, s.dataset.sw, render); });
    w.querySelectorAll('.cat-bw-st').forEach((b) => b.onclick = (e) => { e.preventDefault(); const inp = b.closest('.cat-bw-numw').querySelector('.cat-bw-num'); const st = +inp.step || 1, mn = inp.min !== '' ? +inp.min : -Infinity, mx = inp.max !== '' ? +inp.max : Infinity; let v = (+inp.value || 0) + (+b.dataset.dir) * st; v = Math.min(mx, Math.max(mn, +v.toFixed(4))); inp.value = v; inp.dispatchEvent(new Event('input')); });
    w.querySelectorAll('[data-self]').forEach((btn) => btn.onclick = (e) => { e.stopPropagation(); abrirSelPop(btn, btn.dataset.self, selOpts[btn.dataset.self]); });
  };
  const abrirSelPop = (anchor, f, opts) => {
    document.querySelectorAll('.cat-bw-pop').forEach((p) => p.remove());
    const pop = document.createElement('div'); pop.className = 'cat-bw-pop cat-bw-selpop';
    const cur = String(S.bbCfg[f]);
    pop.innerHTML = (opts || []).map((o) => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return `<button type="button" class="cat-bw-opt${String(v) === cur ? ' on' : ''}" data-v="${esc(String(v))}">${esc(String(l))}</button>`; }).join('');
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect(), pw = Math.max(anchor.offsetWidth, 124);
    pop.style.width = pw + 'px';
    let left = r.left, top = r.bottom + 6;
    if (top + pop.offsetHeight > innerHeight - 8) top = Math.max(8, r.top - pop.offsetHeight - 6);
    if (left + pw > innerWidth - 8) left = innerWidth - 8 - pw;
    pop.style.left = Math.max(8, left) + 'px'; pop.style.top = top + 'px';
    pop.querySelectorAll('.cat-bw-opt').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const v = b.dataset.v, nv = +v; S.bbCfg[f] = (v !== '' && isFinite(nv) && /^-?\d+(\.\d+)?$/.test(v)) ? nv : v; apply(); pop.remove(); render(); });
    const off = (e) => { if (!pop.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) { pop.remove(); document.removeEventListener('mousedown', off); } };
    setTimeout(() => document.addEventListener('mousedown', off), 0);
  };
  bd.onclick = () => cerrarBBWin();
  render();
}

/* ───────── Ventana de ajustes de una MEDIA MÓVIL (20/40/100/200) ─────────
   Mismo estilo que la de Bollinger (reutiliza las clases cat-bw-*): color, estilo de línea,
   grosor, iluminación, precisión y etiquetas. La Longitud es fija (identidad de la media) y se
   muestra como dato. Cancelar deshace; Aceptar mantiene. */
const MA_PER = { ma20: 20, ma40: 40, ma100: 100, ma200: 200 };
const MA_DEFCOL = { ma20: '#E8B84B', ma40: '#49b6ff', ma100: '#8f7cf0', ma200: '#ff8fbf' };
function cerrarMAWin() { ['cat-mawin', 'cat-mawin-bd'].forEach((id) => { const e = $(id); if (e) e.remove(); }); document.querySelectorAll('.cat-mw-pop').forEach((p) => p.remove()); }
function maWinColorPop(anchor, target, redibuja) {
  document.querySelectorAll('.cat-mw-pop').forEach((p) => p.remove());
  const pop = document.createElement('div'); pop.className = 'nv-pop nv-pop-col cat-bw-pop cat-mw-pop';
  pop.innerHTML = SB_PALETA.map((c) => `<button class="nv-pc" data-col="${c}" style="background:${c}"></button>`).join('');
  document.body.appendChild(pop);
  const ar = anchor.getBoundingClientRect();
  pop.style.left = Math.max(6, Math.min(window.innerWidth - 200, ar.left)) + 'px'; pop.style.top = (ar.bottom + 6) + 'px';
  pop.querySelectorAll('[data-col]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); (S.maCfg[target] = S.maCfg[target] || {}).col = b.dataset.col; aplicarVisibilidad(); pop.remove(); redibuja(); });
  setTimeout(() => document.addEventListener('click', function cl(ev) { if (!pop.contains(ev.target) && ev.target !== anchor) { pop.remove(); document.removeEventListener('click', cl); } }), 0);
}
function abrirMAWin(target) {
  cerrarMAWin(); cerrarSetbar();
  const c = (S.maCfg[target] = S.maCfg[target] || {}), snap = JSON.stringify(c);
  const bd = document.createElement('div'); bd.id = 'cat-mawin-bd'; bd.className = 'cat-bbwin-bd';
  const w = document.createElement('div'); w.id = 'cat-mawin'; w.className = 'cat-bbwin';
  document.body.appendChild(bd); document.body.appendChild(w);
  const apply = () => aplicarVisibilidad();
  const selOpts = {};
  const render = () => {
    const es = S.lang === 'es', T = (en, e) => es ? e : en;
    const col = c.col || MA_DEFCOL[target] || '#E8B84B';
    const LST = [['solid', T('Solid', 'Sólida')], ['dashed', T('Dashed', 'Discontinua')], ['dotted', T('Dotted', 'Punteada')]];
    const sel = (val, opts, f) => { selOpts[f] = opts; const cur = opts.find((o) => String(Array.isArray(o) ? o[0] : o) === String(val)); const lab = cur ? (Array.isArray(cur) ? cur[1] : cur) : val; return `<button type="button" class="cat-bw-sel" data-self="${f}"><span>${esc(String(lab))}</span><i class="cat-bw-cv"></i></button>`; };
    const sw = (col2, f) => `<button class="cat-bw-sw" data-sw="${f}" style="background:${col2}"></button>`;
    const chk = (on, f, l) => `<label class="cat-bw-ck"><input type="checkbox" data-c="${f}" ${on ? 'checked' : ''}><i></i><span>${l}</span></label>`;
    const tog = (on, f) => `<button class="cat-bw-tog ${on ? 'on' : ''}" data-t="${f}"><i></i></button>`;
    w.innerHTML = `
      <div class="cat-bw-h"><b>${esc(NOMBRE_IND[target] || target)}</b><span class="cat-bw-sp"></span><button class="cat-bw-lang" data-lang>${es ? 'EN' : 'ES'}</button><button class="cat-bw-x" data-x title="${T('Close', 'Cerrar')}">✕</button></div>
      <div class="cat-bw-body">
        <div class="cat-bw-r"><span>${T('Length', 'Longitud')}</span><span class="cat-mw-fixed">${MA_PER[target] || ''}</span></div>
        <div class="cat-bw-r"><span>${T('Line', 'Línea')}</span><div class="cat-bw-line">${sw(col, 'col')}${sel(c.estilo || 'solid', LST, 'estilo')}</div></div>
        <div class="cat-bw-r"><span>${T('Thickness', 'Grosor')}</span>${sel(String(c.grosor || 2), [['1', '1'], ['2', '2'], ['3', '3']], 'grosor')}</div>
        <div class="cat-bw-r glow"><span>${T('Illumination', 'Iluminación')}</span>${tog(c.ilum !== false, 'ilum')}</div>
        <div class="cat-bw-sec">${T('OUTPUT VALUES', 'VALORES DE SALIDA')}</div>
        <div class="cat-bw-r"><span>${T('Precision', 'Precisión')}</span>${sel(c.precision || 'default', [['default', T('Default', 'Por defecto')], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4']], 'precision')}</div>
        <div class="cat-bw-r wide">${chk(!!c.labels, 'labels', T('Labels on price scale', 'Etiquetas en la escala de precios'))}</div>
      </div>
      <div class="cat-bw-foot"><button class="cat-bw-cancel" data-cancel>${T('Cancel', 'Cancelar')}</button><button class="cat-bw-ok" data-ok>${T('OK', 'Aceptar')}</button></div>`;
    w.querySelector('[data-lang]').onclick = () => { S.lang = es ? 'en' : 'es'; render(); };
    w.querySelector('[data-x]').onclick = () => cerrarMAWin();
    w.querySelector('[data-ok]').onclick = () => cerrarMAWin();
    w.querySelector('[data-cancel]').onclick = () => { try { const o = JSON.parse(snap); Object.keys(c).forEach((k) => delete c[k]); Object.assign(c, o); } catch (_) {} apply(); cerrarMAWin(); };
    w.querySelectorAll('[data-c]').forEach((cb) => cb.onchange = () => { c[cb.dataset.c] = cb.checked; apply(); });
    w.querySelectorAll('[data-t]').forEach((t) => t.onclick = () => { c.ilum = !(c.ilum !== false); t.classList.toggle('on', c.ilum !== false); });
    w.querySelectorAll('[data-sw]').forEach((s) => s.onclick = (e) => { e.stopPropagation(); maWinColorPop(s, target, render); });
    w.querySelectorAll('[data-self]').forEach((btn) => btn.onclick = (e) => { e.stopPropagation(); maSelPop(btn, btn.dataset.self); });
  };
  const maSelPop = (anchor, f) => {
    document.querySelectorAll('.cat-mw-pop').forEach((p) => p.remove());
    const opts = selOpts[f], pop = document.createElement('div'); pop.className = 'cat-bw-pop cat-bw-selpop cat-mw-pop';
    const cur = String(c[f] != null ? c[f] : (f === 'grosor' ? 2 : f === 'estilo' ? 'solid' : 'default'));
    pop.innerHTML = (opts || []).map((o) => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o; return `<button type="button" class="cat-bw-opt${String(v) === cur ? ' on' : ''}" data-v="${esc(String(v))}">${esc(String(l))}</button>`; }).join('');
    document.body.appendChild(pop);
    const r = anchor.getBoundingClientRect(), pw = Math.max(anchor.offsetWidth, 124); pop.style.width = pw + 'px';
    let left = r.left, top = r.bottom + 6; if (top + pop.offsetHeight > window.innerHeight - 8) top = Math.max(8, r.top - pop.offsetHeight - 6); if (left + pw > window.innerWidth - 8) left = window.innerWidth - 8 - pw;
    pop.style.left = Math.max(8, left) + 'px'; pop.style.top = top + 'px';
    pop.querySelectorAll('.cat-bw-opt').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const v = b.dataset.v; c[f] = (f === 'grosor') ? (+v || 2) : v; apply(); pop.remove(); render(); });
    const off = (e) => { if (!pop.contains(e.target) && e.target !== anchor && !anchor.contains(e.target)) { pop.remove(); document.removeEventListener('mousedown', off); } }; setTimeout(() => document.addEventListener('mousedown', off), 0);
  };
  bd.onclick = () => cerrarMAWin();
  render();
}

/* ───────── manito sobre los indicadores (COPIA de hitInd de Multichart) ─────────
   Recorre cada linea VISIBLE en el rango que se ve, pasa cada punto a pixeles con la
   misma libreria y mide la distancia del cursor al segmento: a menos de 5px hay hit. */
const distSeg = (px, py, ax, ay, bx, by) => { const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1; let t = ((px - ax) * dx + (py - ay) * dy) / L; t = Math.max(0, Math.min(1, t)); return Math.hypot(px - (ax + t * dx), py - (ay + t * dy)); };
function hitIndicador(x, y) {
  const chart = S.chart, serie = S.serie; if (!chart || !serie || !S._lin) return null;
  let ts, vr; try { ts = chart.timeScale(); vr = ts.getVisibleLogicalRange(); } catch (_) { return null; } if (!vr) return null;
  const iA = Math.max(0, Math.floor(vr.from)), iB = Math.min(S.velas.length - 1, Math.ceil(vr.to));
  for (const [key, arr, ser] of S._lin) {
    if (!ser || !arr) continue; let vis = true; try { vis = ser.options().visible !== false; } catch (_) {} if (!vis) continue;
    let px = null, py = null;
    for (let i = iA; i <= iB; i++) {
      const p = arr[i]; if (!p || p.value == null) { px = null; continue; }
      let cx = null, cy = null; try { cx = ts.logicalToCoordinate(i); cy = serie.priceToCoordinate(p.value); } catch (_) {}
      if (cx == null || cy == null) { px = null; continue; }
      if (px != null && x >= Math.min(px, cx) - 3 && x <= Math.max(px, cx) + 3 && distSeg(x, y, px, py, cx, cy) < 5) return { key, value: p.value };
      px = cx; py = cy;
    }
  }
  return null;
}
/* Rotulo pequeno junto al cursor con el nombre y el valor de la linea tocada. */
function tipInd(h, x, y) {
  let t = $('cat-indtip');
  if (!h) { if (t) t.style.display = 'none'; return; }
  if (!t) { t = document.createElement('div'); t.id = 'cat-indtip'; t.className = 'cat-indtip'; $('cat-cvwrap').appendChild(t); }
  t.textContent = `${NOMBRE_IND[h.key] || h.key} · ${fmtPx(h.value)}`;
  t.style.left = (x + 14) + 'px'; t.style.top = (y - 26) + 'px'; t.style.display = 'block';
}

/* precio en vivo: mueve la ULTIMA vela con el ultimo precio (stream simulado;
   las acciones no tienen WS gratis, pero asi la vela respira como en los demas). */
async function precioEnVivo() {
  if (!S.velas.length || (S._rep && S._rep.activo())) return;
  const act = S.activo;                                    // a quién pertenece este tick
  const t = await D.ticker(act.par || act.s, act.cripto).catch(() => null);
  if (!t || !S.velas.length || S.activo !== act) return;   // cambió de activo mientras pedía: se descarta (si no, pinta el precio viejo sobre la vela nueva)
  S._chg24 = t.chgPct;
  // VELA EN STREAM: no se salta al nuevo precio, se fija como OBJETIVO y animarVela()
  // la lleva ahi suavemente frame a frame (solo recorre precios reales entre dos
  // cotizaciones), para que la vela respire como en Footprint sin inventar ticks
  // ni gastar mas creditos de la clave compartida.
  if (S._ws && S._wsTickAt && Date.now() - S._wsTickAt < 15000) { pintarPx(t); return; }   // el stream ya mueve la vela: solo se refresca el % del día
  let u = S.velas[S.velas.length - 1];
  /* VELA NUEVA al cambiar de periodo (acciones, sin WebSocket): antes la última vela seguía absorbiendo el precio
     después de su hora de cierre hasta el siguiente refresco (hasta 5 min), y la formación se veía mal. Solo se
     abre si el precio CAMBIÓ (con el mercado cerrado la cotización no se mueve: no se fabrican velas planas) y
     solo para el periodo inmediatamente siguiente (la sesión nueva la trae el proveedor). Abre donde cerró la
     anterior, como en el resto de secciones. */
  const sec = TF_SEG[S.tf] || 0, ahora = Math.floor(Date.now() / 1000);
  if (sec && !S.activo.cripto && t.last !== S._lastTick && S._lastTick != null && ahora >= u.time + sec && ahora < u.time + 2 * sec) {
    const nv = { time: u.time + sec, open: u.close, high: Math.max(u.close, t.last), low: Math.min(u.close, t.last), close: u.close, volume: 0 };
    S.velas.push(nv); try { S.serie.update({ time: nv.time, open: nv.open, high: nv.high, low: nv.low, close: nv.close }); } catch (_) {}
    u = nv; S._fetchAt = Math.min(S._fetchAt || 0, Date.now() - 120000);   // adelanta el próximo refresco real
  }
  S._lastTick = t.last;
  S._pxAnim = { from: u.close, to: t.last, t0: performance.now(), dur: 9000, chg: t.chgPct };
  if (t.last > u.high) u.high = t.last; if (t.last < u.low) u.low = t.last;
}
const TF_SEG = { '1m': 60, '3m': 180, '5m': 300, '15m': 900, '30m': 1800, '1h': 3600, '2h': 7200, '4h': 14400, '6h': 21600, '1D': 86400, '48h': 172800, '1W': 604800 };
const BIN_IV_CAT = { '1m': '1m', '3m': '3m', '5m': '5m', '15m': '15m', '30m': '30m', '1h': '1h', '2h': '2h', '4h': '4h', '6h': '6h', '1D': '1d', '1W': '1w' };
function cerrarStreamCat() { try { if (S._ws) S._ws.cerrar(); } catch (_) {} S._ws = null; S._wsKey = ''; S._wsTickAt = 0; }
/* VELA EN STREAM (cripto): la misma mecánica de Sweep/Multichart. La vela en formación se pinta con su OHLC real del
   WebSocket y, al cerrar el periodo, se abre la nueva donde cerró la anterior. Acciones: no hay WS gratis (ver precioEnVivo). */
function sincronizarStreamCat() {
  const iv = BIN_IV_CAT[S.tf], cripto = !!(S.activo && S.activo.cripto);
  const key = (cripto && iv) ? ((S.activo.par || (S.activo.s + 'USDT')) + '|' + iv) : '';
  if (!key) { cerrarStreamCat(); return; }
  if (S._wsKey === key && S._ws) return;
  cerrarStreamCat(); S._wsKey = key;
  const par = String(S.activo.par || (S.activo.s + 'USDT')).toUpperCase();
  try {
    S._ws = streamVelas(par, iv, (k) => {
      if (!S.serie || S._wsKey !== key || !S.velas.length) return;
      if (S._rep && S._rep.tick()) return;        // replay activo: el stream no pinta (al salir se recarga)
      S._wsTickAt = Date.now();
      const c = { time: Math.floor(k.t / 1000), open: +k.o, high: +k.h, low: +k.l, close: +k.c, volume: +(k.v || 0) };
      if (!(c.close > 0)) return;
      const v = S.velas, last = v[v.length - 1];
      if (last && c.time === last.time) { c.open = last.open; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); v[v.length - 1] = c; }
      else if (c.time > last.time) { c.open = last.close; c.high = Math.max(c.high, c.open); c.low = Math.min(c.low, c.open); v.push(c); if (v.length > 1500) v.shift(); }
      else return;
      S._pxAnim = null;   // el stream manda: sin animación simulada encima
      try { S.serie.update({ time: c.time, open: c.open, high: c.high, low: c.low, close: c.close }); } catch (_) {}
      pintarPx({ last: c.close, chgPct: S._chg24 != null ? S._chg24 : null });
    });
  } catch (_) { S._ws = null; S._wsKey = ''; }
}
function pintarPx(t) {
  const px = t ? t.last : (S.velas.length ? S.velas[S.velas.length - 1].close : 0);
  const chg = t ? t.chgPct : null;
  const pe = $('cat-px'); if (pe) pe.textContent = fmtPx(px);
  const ce = $('cat-chg'); if (ce) { if (chg != null) { ce.textContent = (chg >= 0 ? '+' : '') + chg.toFixed(2) + '%'; ce.className = 'cat-chg ' + (chg >= 0 ? 'up' : 'dn'); } else ce.textContent = ''; }
}
/* leyenda OHLC al pasar el cursor (la grafica reacciona, como Multichart) */
function pintarLeg(p) {
  const el = $('cat-leg'); if (!el) return;
  if (!p || !p.time || !p.seriesData || !S.serie) { el.classList.remove('on'); return; }
  const d = p.seriesData.get(S.serie); if (!d || d.open == null) { el.classList.remove('on'); return; }
  const up = d.close >= d.open;
  el.innerHTML = `<b>${S.activo.s}</b> <span class="${up ? 'u' : 'd'}">O ${fmtPx(d.open)}  H ${fmtPx(d.high)}  L ${fmtPx(d.low)}  C ${fmtPx(d.close)}</span>`;
  el.classList.add('on');
}

/* ───────── analista: feed en vivo ───────── */
function hhmm() { const d = new Date(); return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
function empujarFeed() {
  const e = S.estr; e._sym = S.activo.s;
  // MISMO motor (S1) para acciones y cripto; solo cambia la VOZ: en cripto habla en long/short con SL/TP.
  const m = esS1() ? (S.activo.cripto ? mensajeCripto(S.activo.s, S.velas, S._r20) : mensajeAcciones(S.activo.s, S.velas, S._r20))
          : esRebote() ? mensajeRebote(REB, S.activo.cripto)
          : esIman() ? mensajeIman(IMAN, S.activo.cripto)
          : leerCatalyst(S.velas, e, S.seq);
  if (!m) return;
  // en la estrategia 1 cada vela de confirmacion nueva es un aviso nuevo (la mas reciente manda)
  const key = e.id + ':' + m.escena + (esS1() && S1.confirm ? ':' + S1.confirm.time + ':' + S1.confirm.evT : '') + (esS1() && S1._fuera ? ':' + S1.tfLinea : '') + (esRebote() ? ':' + REB.fase + ':' + (REB.lado || '') + (REB.entrada ? ':' + REB.entrada.time : '') : '') + (esIman() ? ':' + IMAN.fase + ':' + (IMAN.lado || '') + (IMAN.entrada ? ':' + IMAN.entrada.time : '') : '') + (S.activo.cripto && S1.linea && S1.linea.manual ? ':man' : '');
  if (key === S.lastKey && S.feed.length) return;
  S.lastKey = key; S.seq++;
  S.feed.unshift({ seq: S.seq, ts: hhmm(), ...m });
  S.feed = S.feed.slice(0, 4);
}

/* EFECTO DE ESCRITURA del analista: el parrafo del mensaje NUEVO de arriba se "teclea" letra a letra,
   como si Jesus lo escribiera en vivo. Corre UNA sola vez por mensaje (lo dispara pintarAnalista cuando
   el mensaje de arriba es nuevo); el refresco en vivo no lo reinicia porque el panel no se reconstruye
   si no cambia. El mensaje mas nuevo siempre gana (cancela la escritura anterior). Respeta
   "prefers-reduced-motion": si el usuario pidio menos animacion, el texto aparece completo de golpe. */
function escribirTop(col, seq) {
  if (S._typeRaf) { try { cancelAnimationFrame(S._typeRaf); } catch (_) {} S._typeRaf = null; }
  S._typing = false;
  let reduce = false;
  try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (_) {}
  const el = col.querySelector('.cat-msg.top .cat-msg-x');
  if (!el) return;
  const full = el.textContent;
  if (reduce || !full || full.length < 2) return;            // sin animacion: el texto ya esta completo
  S._typing = true; S._typingSeq = seq;
  el.textContent = ''; el.classList.add('cat-typing');
  const total = full.length, dur = Math.min(1100, Math.max(280, total * 9));   // ~9 ms/letra, tope 1.1 s
  const ahora = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const t0 = ahora();
  const paso = (t) => {
    const p = Math.min(1, ((t || ahora()) - t0) / dur);
    el.textContent = full.slice(0, Math.round(p * total));
    if (p < 1) S._typeRaf = requestAnimationFrame(paso);
    else { el.textContent = full; el.classList.remove('cat-typing'); S._typing = false; S._typeRaf = null; }
  };
  S._typeRaf = requestAnimationFrame(paso);
}

function pintarAnalista() {
  const col = $('cat-an-col'), btn = $('cat-anbtn');
  if (S.ovOpen) { if (btn) btn.style.display = 'flex'; S._anSig = null; return pintarOverview(); }   // modo Overview: el panel muestra la cadena de opciones. S._anSig=null para que al CERRAR el Overview el analista SIEMPRE se reconstruya (si no, la firma coincide y el panel se queda bloqueado en la cadena)
  if (btn) btn.style.display = S.anOpen ? 'none' : 'flex';   // la foto arriba SOLO cuando el analista esta colapsado
  if (!col) return;
  if (!S.anOpen) { col.style.display = 'none'; return; }
  col.style.display = 'flex';
  const lang = S.lang, e = S.estr;
  const dis = lang === 'es' ? 'No es asesoría financiera. Jesús solo te da soporte para que actúes en el momento correcto. Operar conlleva riesgo.' : 'Not financial advice. Jesús only supports you so you act at the right time. Trading carries risk.';
  const esc = (s) => String(s == null ? '' : s).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
  const TAG = { lejos: ['WAIT', 'ESPERA'], vigilar: ['WATCH', 'VIGILA'], cerca: ['CLOSE', 'CERCA'], listo: ['READY', 'LISTO'], entra: ['GO', 'ENTRA'], invalida: ['OFF', 'FUERA'] };
  const vdir = (esS1() && S1 && S1.nuevo) ? (S1.nuevo === 'bajista' ? 'down' : 'up') : null;
  let vnota = '';
  try { if (S.vwapCfg && S.vwapCfg.on && S.velas && S.velas.length) vnota = vwapNota(vwapRead(S.velas, S.vwapCfg), lang, vdir); } catch (_) { vnota = ''; }
  // El analista LEE los indicadores que el usuario tenga encendidos (medias, Bollinger, volumen) en
  // funcion del setup en marcha: lado, estrategia y nivel de referencia. Calculado, no texto fijo.
  let notas = [], balance = '';
  try {
    const ladoAn = esRebote() ? (REB.lado || null) : esIman() ? (IMAN.lado || null) : (esS1() && S1.nuevo) ? (S1.nuevo === 'bajista' ? 'put' : 'call') : (esS1() ? null : e.lado);
    notas = leerIndicadores({
      velas: S.velas, lin: (S._wData ? S._lin.concat([['wK', S._wData.k], ['wS', S._wData.s]]) : S._lin), tf: S.tf, estr: e.id, lado: ladoAn, cripto: !!(S.activo && S.activo.cripto),
      nivel: esRebote() ? REB.maDia : esIman() ? IMAN.mm20 : null, volOn: !!(S.vwapCfg && S.vwapCfg.volOn),
      visibles: { ma20: indVisible('ma20'), ma40: indVisible('ma40'), ma100: indVisible('ma100'), ma200: indVisible('ma200'), bb: indVisible('bbA'), worden: !!(S.ind.wK) }
    });
    balance = balanceIndicadores(notas, ladoAn, lang, !!(S.activo && S.activo.cripto));
  } catch (err) { notas = []; balance = ''; console.error('[cat] indicadores', err); }
  const notasHtml = (vnota ? `<div class="cat-msg-vwap"><b>VWAP</b><span>${esc(vnota)}</span></div>` : '')
    + notas.map((n) => `<div class="cat-msg-vwap s-${n.sesgo}"><b>${esc(n.nombre)}</b><span>${esc(lang === 'es' ? n.es : n.en)}</span></div>`).join('')
    + (balance ? `<div class="cat-msg-vwap s-bal"><b>${lang === 'es' ? 'Lectura' : 'Read'}</b><span>${esc(balance)}</span></div>` : '');
  const cards = S.feed.map((m, i) => {
    const tg = (TAG[m.escena] || ['', ''])[lang === 'es' ? 1 : 0];
    const prox = Math.round((m.prox || 0) * 100);
    return `<div class="cat-msg e-${m.escena} ${i === 0 ? 'top' : ''}">
      <div class="cat-msg-h"><span class="cat-msg-n">#${m.seq}</span><em class="cat-msg-tg">${tg}</em><span class="cat-msg-pct e-${m.escena}">${prox}<i>%</i></span><span class="cat-msg-ts">${m.ts}</span>${i === 0 ? `<span class="cat-msg-new">${lang === 'es' ? 'NUEVO' : 'NEW'}</span>` : ''}</div>
      <div class="cat-msg-t">${esc(m.titulo[lang])}</div>
      <p class="cat-msg-x">${esc(m.txt[lang])}</p>
      ${i === 0 ? notasHtml : ''}
      <div class="cat-msg-do"><i style="width:${prox}%"></i><b>${esc(m.hacer[lang])}</b></div>
    </div>`;
  }).join('');
  const topSeq = S.feed.length ? S.feed[0].seq : 0;
  /* Firma de lo VISIBLE: si no cambia, NO se reconstruye el panel (evita el parpadeo del refresco en
     vivo y deja terminar la escritura del mensaje). Mientras se teclea el de arriba y no llega uno
     nuevo, tampoco se toca; asi la animacion corre entera. */
  const sig = [lang, S.senalar ? 1 : 0, e.id, e.corto, ladoLabel(esRebote() && REB.lado ? REB.lado : esIman() && IMAN.lado ? IMAN.lado : e.lado, S.activo && S.activo.cripto), S.feed.map((m) => m.seq + m.escena).join(','), notasHtml].join('|');
  const vacio = !col.querySelector('.cat-anc-head');   // columna vacía (recién creada o limpiada): se pinta SIEMPRE, aunque la firma no cambie
  if (!vacio && S._typing && topSeq === S._typingSeq) return;
  if (!vacio && sig === S._anSig) return;
  S._anSig = sig;
  col.innerHTML = `
    <div class="cat-anc-head">
      <img class="cat-anc-ava" src="${AVATAR}" alt="Jesús" onerror="this.style.display='none'">
      <div class="cat-anc-id"><b>Bot 5</b><span>${lang === 'es' ? 'Soporte, no consejo' : 'Support, not advice'}</span></div>
      <button class="cat-anc-point ${S.senalar ? 'on' : ''}" id="cat-anc-point" title="${lang === 'es' ? 'Señalar la entrada en la gráfica' : 'Point to the entry on the chart'}"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><path d="M12 1.5v3.2M12 19.3v3.2M1.5 12h3.2M19.3 12h3.2"/></svg></button>
      <button class="cat-anc-lang" id="cat-anc-lang">${lang === 'en' ? 'ES' : 'EN'}</button>
      <button class="cat-anc-min" id="cat-anc-min" title="${lang === 'es' ? 'Ocultar' : 'Hide'}">${IC.close}</button>
    </div>
    <div class="cat-anc-sub"><i class="cat-anc-dot"></i><span>${lang === 'es' ? 'EN VIVO' : 'LIVE'}</span><em>${esc(e.corto)} · ${ladoLabel(esRebote() && REB.lado ? REB.lado : esIman() && IMAN.lado ? IMAN.lado : e.lado, S.activo && S.activo.cripto)}</em></div>
    <div class="cat-feed">${cards || `<div class="cat-anc-wait">${lang === 'es' ? 'Leyendo el precio…' : 'Reading the tape…'}</div>`}</div>
    <p class="cat-anc-dis">${dis}</p>`;
  const lb = $('cat-anc-lang'); if (lb) lb.onclick = () => { S.lang = S.lang === 'en' ? 'es' : 'en'; pintarAnalista(); };
  const mb = $('cat-anc-min'); if (mb) mb.onclick = () => { S.anOpen = false; pintarAnalista(); };
  const sb = $('cat-anc-point'); if (sb) sb.onclick = () => { S.senalar = !S.senalar; try { localStorage.setItem('catalyst_senalar', S.senalar ? '1' : '0'); } catch (_) {} if (!S.senalar) S.senalAnim = null; pintarAnalista(); try { actualizarEntrada(); } catch (_) {} };   // responde al toque al instante (Bounce: apunta al nivel esperado)
  // El mensaje NUEVO de arriba se teclea una sola vez (Jesus escribiendo en vivo).
  if (topSeq && topSeq !== S._typedSeq) { S._typedSeq = topSeq; escribirTop(col, topSeq); }
}

/* ───────── Overview: la cadena de OPCIONES del broker en el mismo panel derecho ─────────
   Boton cuadrado junto a Jesus; al tocarlo se ilumina y el panel muestra los contratos
   (calls a la izquierda = al alza, puts a la derecha = a la baja), con Bid/Ask/Last y strike,
   como en el broker. Dato real y retrasado de CBOE; si no carga, se dice (no se inventa). */
function refrescarOv() { const b = $('cat-ovbtn'); if (b) b.classList.toggle('on', S.ovOpen); }

async function cargarOpciones(force) {
  const want = S.activo.s;
  if (S.opc.sym !== want) S.opc.exp = 0;              // simbolo nuevo: a la expiracion mas proxima
  const exi = S.opc.exp || 0, key = want + ':' + exi;
  S.opc.cache = S.opc.cache || {};
  // cache por simbolo+expiracion (datos retrasados): re-abrir o volver a una expiracion ya vista NO
  // vuelve a gastar creditos del plan gratis.
  if (!force && S.opc.cache[key] && Date.now() - S.opc.cache[key].ts < 15 * 60000) {
    S.opc.sym = want; S.opc.data = S.opc.cache[key]; S.opc.error = null; S.opc.cargando = false; if (S.ovOpen) pintarOverview(); return;
  }
  const gen = (S.opc.gen = (S.opc.gen || 0) + 1), mismo = S.opc.sym === want;
  S.opc.sym = want; S.opc.cargando = true; S.opc.error = null; S.opc.gen = gen;
  if (!mismo) S.opc.data = null;
  if (S.ovOpen) pintarOverview();
  const res = await cadenaOpciones(want, exi).catch(() => ({ ok: false, error: 'red' }));
  if (gen !== S.opc.gen) return;   // llego una carga mas nueva
  if (res && res.ok) { S.opc.data = res; S.opc.error = null; S.opc.exp = res.expIdx; S.opc.cache[want + ':' + res.expIdx] = res; }
  else { S.opc.error = (res && res.error) || 'red'; }
  S.opc.cargando = false;
  if (S.ovOpen) pintarOverview();
}

function fmtExp(iso, es) {
  const p = String(iso || '').split('-'); if (p.length < 3) return iso || '';
  const mo = (es ? ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'] : ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'])[(+p[1]) - 1] || '';
  return `${(+p[2])} ${mo} '${String(p[0]).slice(2)}`;
}

function pintarOverview() {
  const col = $('cat-an-col'); if (!col) return;
  col.style.display = 'flex';
  const es = S.lang === 'es', o = S.opc, fmt = (x) => (x > 0 ? x.toFixed(2) : '—');
  const head = `<div class="cat-ov-h">
      <div class="cat-ov-id"><b>Overview</b><span>${esc(S.activo.s)} · ${es ? 'contratos del broker' : 'broker contracts'}</span></div>
      <button class="cat-anc-lang" id="cat-ov-lang">${es ? 'EN' : 'ES'}</button>
      <button class="cat-anc-min" id="cat-ov-x" title="${es ? 'Cerrar' : 'Close'}">${IC.close}</button>
    </div>`;
  let body;
  if (o.cargando && !o.data) body = `<div class="cat-ov-state"><i class="cat-ov-spin"></i>${es ? 'Cargando cadena…' : 'Loading chain…'}</div>`;
  else if ((o.error === 'notoken' || o.error === 'token') && !o.data) {
    body = `<div class="cat-ov-state err">
      <b>${es ? 'Cadena de opciones no disponible' : 'Option chain unavailable'}</b>
      <p>${es ? 'La cadena de opciones en vivo no está disponible por ahora. El análisis de velas y las estrategias funcionan con normalidad.' : 'The live option chain is not available right now. Candle analysis and the strategies work normally.'}</p></div>`;
  } else if (o.error && !o.data) body = `<div class="cat-ov-state err">
      <b>${es ? 'Cadena no disponible' : 'Chain unavailable'}</b>
      <p>${es ? 'No se pudo cargar la cadena de opciones en vivo. Revisa la conexión e inténtalo de nuevo.' : 'Could not load the live option chain. Check the connection and try again.'}</p>
      <button class="cat-ov-retry" id="cat-ov-retry">${es ? 'Reintentar' : 'Retry'}</button></div>`;
  else if (o.data && o.data.filas && o.data.filas.length) {
    const dd = o.data, fechas = dd.fechas || [], ei = dd.expIdx || 0, filas = dd.filas, px = dd.precio;
    let atm = 0, best = Infinity; filas.forEach((f, i) => { const d = Math.abs(f.strike - px); if (d < best) { best = d; atm = i; } });
    const opts = fechas.map((x, i) => `<option value="${i}" ${i === ei ? 'selected' : ''}>${esc(fmtExp(x, es))}</option>`).join('');
    const cell = (q, key) => (q && q[key] > 0 ? q[key].toFixed(2) : '—');
    const strk = (s) => (Number.isInteger(s) ? s : s.toFixed(s < 10 ? 2 : 1));
    const rows = filas.map((f, i) => {
      const sc = f.call && f.call.ask > 0 ? (f.call.ask - f.call.bid) : null, sp = f.put && f.put.ask > 0 ? (f.put.ask - f.put.bid) : null;
      const ct = sc != null && sc >= 0 && sc <= 10, pt = sp != null && sp >= 0 && sp <= 10;   // spread <= $10 = operable
      return `<div class="cat-ov-r${i === atm ? ' atm' : ''}">
        <span class="c${ct ? ' ok' : ''}">${cell(f.call, 'bid')}</span><span class="c">${cell(f.call, 'ask')}</span><span class="c lp">${cell(f.call, 'last')}</span>
        <span class="k">${strk(f.strike)}</span>
        <span class="p${pt ? ' ok' : ''}">${cell(f.put, 'bid')}</span><span class="p">${cell(f.put, 'ask')}</span><span class="p lp">${cell(f.put, 'last')}</span>
      </div>`;
    }).join('');
    body = `<div class="cat-ov-sub"><span class="cat-ov-px">$${fmt(px)}</span><select class="cat-ov-exp" id="cat-ov-exp">${opts}</select></div>
      <div class="cat-ov-legend"><span class="up">▲ ${es ? 'CALLS · al alza' : 'CALLS · up'}</span><span class="dn">${es ? 'PUTS · a la baja' : 'PUTS · down'} ▼</span></div>
      <div class="cat-ov-gh"><span>Bid</span><span>Ask</span><span>Last</span><span class="k">Strike</span><span>Bid</span><span>Ask</span><span>Last</span></div>
      <div class="cat-ov-rows" id="cat-ov-rows">${rows}</div>
      <p class="cat-ov-dis">${es ? 'Precio medio operable: bid-ask ≤ $10 (resaltado). Datos de Market Data. No es asesoría.' : 'Tradable spread: bid-ask ≤ $10 (highlighted). Data from Market Data. Not advice.'}</p>`;
  } else body = `<div class="cat-ov-state"><i class="cat-ov-spin"></i>${es ? 'Cargando…' : 'Loading…'}</div>`;
  col.innerHTML = `<div class="cat-ov">${head}${body}</div>`;
  const xb = $('cat-ov-x'); if (xb) xb.onclick = () => { S.ovOpen = false; refrescarOv(); pintarAnalista(); };
  const lb = $('cat-ov-lang'); if (lb) lb.onclick = () => { S.lang = S.lang === 'en' ? 'es' : 'en'; pintarOverview(); };
  const rb = $('cat-ov-retry'); if (rb) rb.onclick = () => cargarOpciones(true);
  const se = $('cat-ov-exp'); if (se) se.onchange = () => { S.opc.exp = +se.value; cargarOpciones(false); };   // otra expiracion = otra peticion (usa cache si ya se vio)
  const rr = $('cat-ov-rows'); if (rr) { const a = rr.querySelector('.atm'); if (a) rr.scrollTop = Math.max(0, a.offsetTop - rr.clientHeight / 2 + a.clientHeight / 2); }
}

/* ───────── tachuela de entrada: punto en la vela + linea punteada + etiqueta
   alejada (long por ABAJO, short por ARRIBA) con sombra 3D ───────── */
function actualizarEntrada() {
  const top = S.feed[0];
  const live = top && top.escena === 'entra';
  const pin = $('cat-pin'), box = $('cat-pin-box');
  try { if (S.ind.entryLine) { S.serie.removePriceLine(S.ind.entryLine); S.ind.entryLine = null; } } catch (_) {}
  if (!live && S.velas.length && S.senalar && esRebote() && REB.maDia != null && (REB.lado === 'call' || REB.lado === 'put') && REB.fase !== 'roto' && REB.fase !== 'leyendo') {
    /* BOUNCE sin entrada confirmada todavía: "señalar la entrada" apunta a la LÍNEA donde se espera que el precio
       llegue (el punto medio diario, Daily MA20), en la última vela. Antes el botón no hacía nada hasta que la
       entrada se confirmaba, y el usuario lo tocaba sin ver respuesta. */
    const long = REB.lado === 'call', ult = S.velas[S.velas.length - 1], px = REB.maDia;
    const etq = S.lang === 'es' ? 'ENTRADA ESPERADA' : 'EXPECTED ENTRY';
    S.pin = { long, price: px, time: ult.time, txt: etq, esperada: true };
    if (pin) pin.className = 'cat-pin ' + (long ? 'long' : 'short');
    if (box) { box.className = 'cat-pin-box ' + (long ? 'long' : 'short'); box.innerHTML = `<b>${etq}</b><span>${fmtPx(px)}</span>`; }
    posicionarPin(); return;
  }
  if (!live || !S.velas.length) { S.pin = null; S._pinConn = null; S.pinOff = null; if (pin) pin.style.display = 'none'; if (box) box.style.display = 'none'; return; }
  const long = top.lado === 'call';
  // la alerta va donde se cumplio (la vela de 15m del mismo horario que la hora), no en el precio actual
  let ult = top.entrada ? top.entrada : S.velas[S.velas.length - 1];
  if (top.entrada && top.entrada.time != null && !S.velas.some((c) => c.time === top.entrada.time)) {
    // la entrada se confirmo en OTRA temporalidad (p.ej. la hora del Rebote mirando el diario): se ancla a la vela de este TF que la contiene
    let k = S.velas.length - 1; while (k > 0 && S.velas[k].time > top.entrada.time) k--;
    ult = Object.assign({}, top.entrada, { time: S.velas[k].time });
  }
  const px = top.entrada ? top.entrada.price : ult.close;
  const etq = ladoLabel(top.lado, S.activo && S.activo.cripto);   // CALL LONG / PUT SHORT en acciones; LONG / SHORT en cripto
  try { S.ind.entryLine = S.serie.createPriceLine({ price: px, color: long ? '#2ee86a' : '#ff5b6e', lineWidth: 1, lineStyle: 1, axisLabelVisible: true, title: etq }); } catch (_) {}
  S.pin = { long, price: px, time: ult.time, txt: etq };
  if (pin) pin.className = 'cat-pin ' + (long ? 'long' : 'short');
  if (box) { box.className = 'cat-pin-box ' + (long ? 'long' : 'short'); box.innerHTML = `<b>${S.pin.txt}</b><span>${fmtPx(px)}</span>`; }
  posicionarPin();
}
/* La tachuela: el PUNTO va en la vela de entrada; la caja 3D se coloca en una ZONA LIMPIA
   (sin velas ni media), abajo para LONG y arriba para SHORT si cabe, y se unen con una
   linea punteada que dibuja pintarFx(). Nunca encima del precio. */
function posicionarPin() {
  const pin = $('cat-pin'), box = $('cat-pin-box'); const p = S.pin;
  const ocultar = () => { if (pin) pin.style.display = 'none'; if (box) box.style.display = 'none'; S._pinConn = null; };
  if (!pin || !box || !p || !S.chart || !S.serie) { ocultar(); return; }
  let x = null, y = null;
  try { x = S.chart.timeScale().timeToCoordinate(p.time); } catch (_) {}
  try { y = S.serie.priceToCoordinate(p.price); } catch (_) {}
  if (x == null || y == null) { ocultar(); return; }
  pin.style.left = Math.round(x) + 'px'; pin.style.top = Math.round(y) + 'px'; pin.style.display = 'block';
  const wrap = $('cat-cvwrap'); const H = wrap.clientHeight, W = wrap.clientWidth; let x1 = W; try { x1 = S.chart.timeScale().width() || W; } catch (_) {}
  if (box.style.display === 'none') box.style.display = 'flex';
  const bw = box.offsetWidth || 96, bh = box.offsetHeight || 40;
  const cap = S1._capEntrada;
  // punto estable de la vela (base del arrastre y origen del conector)
  const bpx = cap ? (cap.x + cap.w / 2) : x, bpy = cap ? cap.cy : y;
  let bx, by, lado;
  if (S.pinOff && S.pinOff.t === p.time) {
    // posición PERSONALIZADA: el usuario arrastró la etiqueta; se mantiene relativa a SU vela
    bx = bpx + S.pinOff.dx; by = bpy + S.pinOff.dy;
    bx = Math.max(2, Math.min(W - bw - 2, bx)); by = Math.max(2, Math.min(H - bh - 2, by));
    lado = (bx + bw / 2 >= bpx) ? 'der' : 'izq';
  } else {
    const z = ladoLimpio(S.velas, S.chart, S.serie, S._r20, H, x1, x, cap ? cap.cy : y, bw, bh);
    bx = z.x; by = z.y; lado = z.lado;
  }
  box.style.left = Math.round(bx) + 'px'; box.style.top = Math.round(by) + 'px';
  pin.style.display = cap ? 'none' : 'block';   // con capsula, la capsula marca la vela
  // el conector sale por el LADO de la capsula (o del punto) hacia el borde del recuadro
  const ax = cap ? (lado === 'der' ? cap.x + cap.w : cap.x) : x, ay = cap ? cap.cy : y;
  S._pinConn = { x: ax, y: ay, bx, by, bw, bh, long: p.long, lado, bpx, bpy };   // bpx/bpy: base estable de la vela para el arrastre
}

/* ───────── geometria para la barra de dibujo (igual que Multichart) ───────── */
function geoBar() {
  const chart = S.chart, serie = S.serie, body = $('cat-cvwrap');
  if (!chart || !serie || !body || !S.velas.length) return null;
  let ts; try { ts = chart.timeScale(); } catch (_) { return null; }
  const W = body.clientWidth, H = body.clientHeight;
  let x1; try { x1 = ts.width(); } catch (_) { x1 = W; } if (!(x1 > 0)) x1 = W;
  let y1 = H; try { const pn = chart.panes(); y1 = (pn && pn[0]) ? pn[0].getHeight() : H; } catch (_) { y1 = H; } if (!(y1 > 0)) y1 = H;
  let vr; try { vr = ts.getVisibleLogicalRange(); } catch (_) { vr = null; } if (!vr) return null;
  const nV = S.velas.length;
  const iA = Math.max(0, Math.min(nV - 1, Math.ceil(vr.from))), iB = Math.max(0, Math.min(nV - 1, iA + 1));
  let paso, b; const xA = ts.logicalToCoordinate(iA), xB = ts.logicalToCoordinate(iB);
  if (xA == null || xB == null || iB === iA) { paso = (ts.options().barSpacing) || 7; b = (xA != null) ? xA - paso * iA : 0; }
  else { paso = (xB - xA) / (iB - iA); b = xA - paso * iA; }
  if (!(paso > 0)) paso = 7;
  const pri = 0.5 - b / paso, ancho = x1 / paso, fin = pri + ancho;
  const pMax = serie.coordinateToPrice(0), pMin = serie.coordinateToPrice(y1);
  if (pMax == null || pMin == null) return null;
  const Y = (pp) => { const c = serie.priceToCoordinate(pp); return (c == null) ? (y1 * (pMax - pp) / ((pMax - pMin) || 1)) : c; };
  return { W, H, x1, y1, pMin, pMax, Y, ancho, paso, fin };
}
function pintarBarra() {
  if (!S.barra) return;
  const g = geoBar(); if (!g) return;
  try { S.barra.redibujar(g, S.velas.map((v) => ({ t: v.time, o: v.open, h: v.high, l: v.low, c: v.close, v: v.volume })), S.activo.s); } catch (_) {}
}

/* ───────── menu de acciones ───────── */
function cerrarMenus() { document.querySelectorAll('.cat-menu, #cat-tfmenu, #cat-indmenu, #cat-anytfmenu').forEach((m) => m.remove()); }
function menuActivos() {
  if (document.querySelector('.cat-menu')) { cerrarMenus(); return; }
  const m = document.createElement('div'); m.className = 'cat-menu';
  m.innerHTML = D.ACTIVOS.map((a) => `<button data-s="${a.s}"><i class="cat-mlg"><img src="${D.logoDe(a)}" alt="" referrerpolicy="no-referrer" loading="lazy" data-alt="${D.logoAlt(a)}" data-dom="${D.logoDom(a)}" data-fav="${D.logoFav(a)}" onerror="if(this.dataset.alt){this.src=this.dataset.alt;this.dataset.alt='';}else if(this.dataset.dom){this.src=this.dataset.dom;this.dataset.dom='';}else if(this.dataset.fav){this.src=this.dataset.fav;this.dataset.fav='';}else{this.style.display='none';this.parentNode.classList.add('mono');}"><span>${a.s.slice(0, 2)}</span></i><b>${a.s}</b><em>${a.n}</em></button>`).join('');
  document.body.appendChild(m);
  const r = $('cat-coin').getBoundingClientRect(); m.style.left = r.left + 'px'; m.style.top = (r.bottom + 6) + 'px';
  m.querySelectorAll('button').forEach((b) => b.onclick = () => { S.activo = D.ACTIVOS.find((a) => a.s === b.getAttribute('data-s')) || D.ACTIVOS[0]; S._ultAccion = S.activo; S.feed = []; S.lastKey = ''; pintarCoin(); pintarSelActivo(); cerrarMenus(); cerrarSetbar(); cargar(); });
  setTimeout(() => document.addEventListener('click', function cl(ev) { if (!m.contains(ev.target) && ev.target.id !== 'cat-coin') { cerrarMenus(); document.removeEventListener('click', cl); } }), 0);
}

/* Selector de CRIPTO/FOREX/ORO: MISMO catálogo y logos que Liquidity Pools (PARES). La moneda
   elegida se muestra en ESTE selector (logo + símbolo), no en el de acciones. */
/* [UNIFICADO] El selector de CRIPTO es el compartido de Análisis (el de Liquidity Pools): mismas
   monedas, Forex y oro, buscador y filtro. El de ACCIONES (cat-coin) no se toca. */
async function menuCripto() {
  cerrarMenus();
  if (!$('cat-cripto')) return;
  abrirSelectorPares($('cat-cripto'), { actual: S.activo && S.activo.cripto ? S.activo.s : null, alSeleccionar: (id) => { const a = D.CRIPTOS.find((x) => x.s === id) || D.CRIPTOS[0]; S.activo = a; if ((a.grupo === 'divisa' || a.grupo === 'materia') && TF_SUBBAJA.has(S.tf)) S.tf = '15m'; S._ultCripto = a; S.feed = []; S.lastKey = ''; S.ovOpen = false; pintarCripto(); pintarSelActivo(); pintarTfs(); refrescarOv(); cerrarSetbar(); cargar(); } });
}

/* ───────── ajustes (correo de alerta) ───────── */
function refrescarAnyTf() { const b = $('cat-anytf'); if (b) b.classList.toggle('on', anyTfOn()); }
function menuAnyTf() {
  if ($('cat-anytfmenu')) { cerrarMenus(); return; }
  cerrarMenus();
  const es = S.lang === 'es', on = anyTfOn();
  const m = document.createElement('div'); m.id = 'cat-anytfmenu';
  m.innerHTML = `<div class="cat-atf-h">${es ? 'Alertas en cualquier temporalidad' : 'Alerts on any timeframe'}</div>
    <p class="cat-atf-x">${es ? '¿Recibir la alerta de LONG/SHORT en cuanto se cumplan las condiciones en la temporalidad que estés viendo, sin esperar el paso de 1h a 15m?' : 'Get the LONG/SHORT alert the moment the conditions are met in the timeframe you are on, without waiting for the 1h to 15m step?'}</p>
    <button type="button" class="cat-atf-row ${on ? 'on' : ''}" id="cat-atf-row"><span>${es ? 'Alertar en cualquier temporalidad' : 'Alert on any timeframe'}</span><span class="cat-isw"><i></i></span></button>
    <p class="cat-atf-foot">${es ? 'Lo normal (apagado): la dinámica corre en 1h y se valida en 15m.' : 'Default (off): the setup runs on 1h and validates on 15m.'}</p>`;
  document.body.appendChild(m);
  const r = $('cat-anytf').getBoundingClientRect(); m.style.right = (window.innerWidth - r.right) + 'px'; m.style.top = (r.bottom + 6) + 'px';
  $('cat-atf-row').onclick = (e) => { e.stopPropagation(); const nv = !anyTfOn(); try { localStorage.setItem('catalyst_any_tf', nv ? '1' : '0'); } catch (_) {} $('cat-atf-row').classList.toggle('on', nv); refrescarAnyTf(); cargar(); };
  setTimeout(() => document.addEventListener('click', function cl(ev) { const sel = $('cat-anytf'); if (!m.contains(ev.target) && sel && !sel.contains(ev.target)) { cerrarMenus(); document.removeEventListener('click', cl); } }), 0);
}

/* ───────── estilos ───────── */
let _css = false;
function estilos() {
  if (_css) return; _css = true;
  const st = document.createElement('style'); st.id = 'cat-css';
  st.textContent = `
  #cat-overlay{position:fixed;inset:0;z-index:9400;background:#05070a;color:#eaecef;display:flex;flex-direction:column;font-family:'Plus Jakarta Sans',system-ui,sans-serif}
  #cat-overlay *{box-sizing:border-box}
  .cat-top{display:flex;align-items:center;gap:9px;padding:9px 13px;border-bottom:1px solid #1a2029;background:#070a0e;flex:none;overflow-x:auto;scrollbar-width:none}
  .cat-top::-webkit-scrollbar{display:none}
  .cat-sep{width:1px;height:24px;background:#222b35;flex:none}
  .cat-back{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 12px 0 9px;border-radius:9px;font-family:inherit;font-size:13px;font-weight:600;color:#a7b0bb;background:rgba(255,255,255,.05);border:1px solid #29313b;cursor:pointer;flex:none}
  .cat-back svg{width:13px;height:13px}.cat-back:hover{border-color:#C9A84B;color:#E8B84B}
  .cat-coin{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 10px;border-radius:9px;background:rgba(255,255,255,.04);border:1px solid #29313b;color:#eaecef;font-family:inherit;cursor:pointer;flex:none}
  .cat-coin b{font-weight:700;font-size:13.5px}.cat-coin span{color:#7c868f;font-size:12px}.cat-chev{color:#7c868f;font-style:normal;font-size:11px}
  .cat-coin-lg,.cat-mlg{position:relative;width:24px;height:24px;border-radius:6px;overflow:hidden;background:#fff;display:grid;place-items:center;flex:none}
  .cat-coin-lg img,.cat-mlg img{width:78%;height:78%;object-fit:contain}
  .cat-coin-lg span,.cat-mlg span{position:absolute;inset:0;display:none;place-items:center;font-size:9px;font-weight:800;color:#060709;font-family:'IBM Plex Mono',monospace}
  .cat-coin-lg.mono,.cat-mlg.mono{background:linear-gradient(160deg,#f7db8d,#E8B84B 60%,#c79426)}.cat-coin-lg.mono span,.cat-mlg.mono span{display:grid}
  .cat-coin-lg.mono img,.cat-mlg.mono img{display:none}
  .cat-tfsel{display:inline-flex;align-items:center;gap:8px;flex:0 0 auto;min-height:34px;padding:0 11px;border-radius:9px;background:#0c0d11;border:1px solid #1d2026;color:#eaecef;cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:12px;white-space:nowrap}
  .cat-tfsel b{font-weight:700}
  .cat-tfsel svg{width:13px;height:13px;opacity:.6}
  .cat-tfsel:hover{border-color:#C9A84B}
  /* Temporalidades servidas IGUAL que Liquidity Pools (#lq-tfmenu / .lq-tfmenu-it):
     rejilla de 3 columnas, cuadros de 42px, y el activo con el degradado dorado. */
  /* COPIA LITERAL de #lq-tfmenu / .lq-tfmenu-it. Es un menu AISLADO por id (no
     lleva la clase .cat-menu): asi la base compartida ".cat-menu button" no puede
     pisar estos estilos (era la causa del hover gris con texto casi negro y del
     hueco a la derecha). */
  #cat-tfmenu{position:fixed;z-index:12000;background:#0c0d11;border:1px solid #1d2026;border-radius:14px;
    padding:6px;box-shadow:0 18px 44px rgba(0,0,0,.6);display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;
    min-width:210px;max-height:60vh;overflow-y:auto;animation:catTfMenu .16s ease}
  @keyframes catTfMenu{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  #cat-tfmenu .cat-tfm-it{min-height:42px;border-radius:10px;border:1px solid transparent;
    background:rgba(255,255,255,.04);color:#c7cdd6;font-family:'IBM Plex Mono',monospace;font-weight:700;
    font-size:13px;cursor:pointer}
  #cat-tfmenu .cat-tfm-it:hover{border-color:#3a424c;color:#eaecef}
  #cat-tfmenu .cat-tfm-it.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);
    color:#3a2800;border-color:#E8B84B}
  /* Boton de indicadores (arriba a la izquierda, donde antes salia la leyenda OHLC) + su menu
     con el estilo de las filas de Multichart. La iluminacion ya la pone cometas() al hacerlos visibles. */
  .cat-indbtn{position:absolute;left:12px;top:10px;z-index:5;display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px 0 9px;border-radius:9px;border:1px solid #29313b;background:rgba(5,6,7,.82);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);color:#c4ccd4;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:12.5px;font-weight:700;cursor:pointer;transition:border-color .14s,color .14s}
  .cat-indbtn i{display:inline-flex}.cat-indbtn i svg{width:16px;height:16px}
  .cat-indbtn .cat-chev{font-style:normal;color:#7c868f;font-size:10px}
  .cat-indbtn:hover{border-color:#C9A84B;color:#eaecef}
  .cat-indbtn.on{border-color:#C9A84B;color:#E8B84B;background:rgba(232,184,75,.1)}
  #cat-indmenu{position:fixed;z-index:12000;background:linear-gradient(180deg,#0d0e12,#08090c);border:1px solid #28303a;border-radius:15px;padding:7px;box-shadow:0 20px 50px rgba(0,0,0,.66);display:flex;flex-direction:column;gap:1px;width:248px;max-height:min(74vh,560px);overflow-y:auto;animation:catTfMenu .16s ease}
  #cat-indmenu::-webkit-scrollbar{width:9px}
  #cat-indmenu::-webkit-scrollbar-thumb{background:#2b333d;border-radius:9px;border:2px solid #08090c}
  #cat-indmenu .cat-igear{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;flex:0 0 auto;color:#6b7684;cursor:pointer;border-radius:6px}
  #cat-indmenu .cat-igear svg{width:14px;height:14px}
  #cat-indmenu .cat-igear:hover{color:#E8B84B;background:rgba(255,255,255,.07)}
  .cat-msg-vwap{display:flex;gap:7px;align-items:baseline;margin:9px 0 10px;padding:7px 9px;background:rgba(138,180,255,.08);border-left:2px solid rgba(138,180,255,.6);border-radius:5px}
  .cat-msg-vwap b{font-family:'IBM Plex Mono',monospace;font-size:9px;letter-spacing:.06em;color:#8ab4ff;flex:0 0 auto}
  .cat-msg-vwap span{font-size:11.5px;color:#c4ccd4;line-height:1.35}
  .cat-msg-vwap+.cat-msg-vwap{margin-top:-5px}
  .cat-msg-vwap.s-favor{background:rgba(46,232,106,.07);border-left-color:rgba(46,232,106,.6)} .cat-msg-vwap.s-favor b{color:#2ee86a}
  .cat-msg-vwap.s-contra{background:rgba(255,91,110,.07);border-left-color:rgba(255,91,110,.6)} .cat-msg-vwap.s-contra b{color:#ff5b6e}
  .cat-msg-vwap.s-bal{background:rgba(232,184,75,.07);border-left-color:rgba(232,184,75,.6)} .cat-msg-vwap.s-bal b{color:#E8B84B}
  #cat-indmenu .cat-ihdr{font-family:'Chakra Petch',system-ui,sans-serif;font-weight:700;font-size:13.5px;color:#eaecef;padding:5px 8px 3px}
  #cat-indmenu .cat-isec{font-family:'IBM Plex Mono',monospace;font-size:9px;letter-spacing:1.3px;text-transform:uppercase;color:#616b76;padding:9px 8px 4px}
  #cat-indmenu .cat-irow{display:flex;align-items:center;gap:11px;width:100%;padding:8px 9px;border-radius:9px;border:none;background:transparent;color:#cdd4dc;cursor:pointer;text-align:left;font-family:'Plus Jakarta Sans',system-ui,sans-serif;transition:background .13s}
  #cat-indmenu .cat-irow:hover{background:rgba(255,255,255,.05)}
  #cat-indmenu .cat-idot{width:11px;height:11px;border-radius:50%;flex:0 0 auto;box-shadow:0 0 0 1px rgba(0,0,0,.4),0 0 7px currentColor}
  #cat-indmenu .cat-iname{flex:1;font-size:13px;font-weight:600;white-space:nowrap}
  #cat-indmenu .cat-isw{width:34px;height:19px;border-radius:19px;background:#2b333d;flex:0 0 auto;position:relative;transition:background .17s;box-shadow:inset 0 1px 2px rgba(0,0,0,.4)}
  #cat-indmenu .cat-isw i{position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:#8b95a1;transition:left .17s,background .17s;box-shadow:0 1px 2px rgba(0,0,0,.5)}
  #cat-indmenu .cat-irow.on .cat-iname{color:#fff}
  #cat-indmenu .cat-irow.on .cat-isw{background:linear-gradient(180deg,#f7db8d,#E8B84B 60%,#c79426)}
  #cat-indmenu .cat-irow.on .cat-isw i{left:17px;background:#2a1c00}
  .cat-pxbox{display:flex;flex-direction:column;justify-content:center;line-height:1.1;margin-left:2px;flex:none}
  .cat-px{font-family:'IBM Plex Mono',monospace;font-weight:600;font-size:15px}
  .cat-chg{font-family:'IBM Plex Mono',monospace;font-size:11px}.cat-chg.up{color:#2ee86a}.cat-chg.dn{color:#ff5b6e}
  .cat-strat{display:flex;gap:5px;margin-left:8px;flex:none}
  .cat-sx{position:relative;display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 8px;border-radius:9px;border:1px solid #222b35;background:#060709;color:#c4ccd4;font-family:'Chakra Petch',system-ui,sans-serif;cursor:pointer}
  .cat-sx i{font-style:normal;font-weight:700;font-size:14px;width:16px;text-align:center}
  .cat-sx b{font-weight:700;font-size:12.5px;white-space:nowrap;padding-right:2px}
  .cat-sx::after{content:"";position:absolute;left:7px;right:7px;bottom:4px;height:2px;border-radius:2px}
  .cat-sx.call::after{background:#2ee86a}.cat-sx.put::after{background:#ff5b6e}
  .cat-sx:hover{border-color:#3a424c}.cat-sx.on{border-color:#C9A84B;background:#15181f;color:#fff}
  .cat-sx.lock{opacity:.4;cursor:not-allowed;filter:saturate(.4)}
  .cat-sx.lock::after{display:none}
  .cat-sx .cat-sx-lk{width:9px;height:9px;margin-left:1px;opacity:.8}
  .cat-top-r{margin-left:auto;display:flex;align-items:center;gap:7px;flex:none;padding-left:8px}
  .cat-ico{width:34px;height:34px;display:grid;place-items:center;border-radius:9px;border:1px solid #29313b;background:rgba(255,255,255,.04);color:#a7b0bb;cursor:pointer;overflow:hidden}
  .cat-ico svg{width:16px;height:16px}.cat-ico:hover{border-color:#C9A84B;color:#E8B84B}
  .cat-ico.on{border-color:#2ee86a;color:#2ee86a;background:rgba(46,232,106,.12);box-shadow:0 0 8px rgba(46,232,106,.25)}
  .cat-anbtn{padding:0;border-radius:50%;overflow:hidden}
  #cat-anytfmenu{position:fixed;z-index:12000;width:290px;background:linear-gradient(180deg,#0d0e12,#08090c);border:1px solid #28303a;border-radius:15px;padding:13px;box-shadow:0 20px 50px rgba(0,0,0,.66);animation:catTfMenu .16s ease}
  #cat-anytfmenu .cat-atf-h{font-family:'Chakra Petch',system-ui,sans-serif;font-weight:700;font-size:14px;color:#eaecef;margin-bottom:6px}
  #cat-anytfmenu .cat-atf-x{font-size:12.5px;line-height:1.5;color:#c4ccd4;margin:0 0 12px}
  #cat-anytfmenu .cat-atf-row{display:flex;align-items:center;gap:11px;width:100%;padding:10px 11px;border-radius:10px;border:1px solid #28303a;background:rgba(255,255,255,.02);color:#eaecef;cursor:pointer;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:13px;font-weight:600}
  #cat-anytfmenu .cat-atf-row span:first-child{flex:1;text-align:left}
  #cat-anytfmenu .cat-atf-row .cat-isw{width:34px;height:19px;border-radius:19px;background:#2b333d;flex:0 0 auto;position:relative;transition:background .17s;box-shadow:inset 0 1px 2px rgba(0,0,0,.4)}
  #cat-anytfmenu .cat-atf-row .cat-isw i{position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:#8b95a1;transition:left .17s,background .17s;box-shadow:0 1px 2px rgba(0,0,0,.5)}
  #cat-anytfmenu .cat-atf-row.on{border-color:rgba(46,232,106,.5)}
  #cat-anytfmenu .cat-atf-row.on .cat-isw{background:linear-gradient(180deg,#44ee7f,#16a34a)}
  #cat-anytfmenu .cat-atf-row.on .cat-isw i{left:17px;background:#06330f}
  #cat-anytfmenu .cat-atf-foot{font-size:11px;line-height:1.5;color:#7c868f;margin:11px 0 0}
  .cat-anbtn img{width:100%;height:100%;object-fit:cover;object-position:center;display:block}
  .cat-anbtn.on{box-shadow:0 0 0 2px rgba(201,168,75,.35)}
  .cat-stage{flex:1;display:flex;min-height:0}
  .cat-cvwrap{flex:1;position:relative;min-width:0}
  .cat-cv{position:absolute;inset:0;cursor:crosshair}
  .cat-pip{position:absolute;top:12px;right:12px;z-index:40;width:238px;background:#0a0e13;border:1px solid #1d2026;border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.55),0 2px 8px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.04);overflow:hidden;cursor:pointer;transition:transform .12s ease,box-shadow .12s ease;animation:catPipIn .28s cubic-bezier(.2,.9,.3,1)}
  .cat-pip:hover{transform:translateY(-2px);box-shadow:0 18px 40px rgba(0,0,0,.6),0 0 0 1px rgba(232,184,75,.55)}
  @keyframes catPipIn{from{opacity:0;transform:translateY(-8px) scale(.95)}to{opacity:1;transform:none}}
  .cat-pip-h{display:flex;align-items:center;gap:7px;padding:7px 10px 5px}
  .cat-pip-h b{font-family:'IBM Plex Mono',monospace;font-size:12px;color:#E8B84B;letter-spacing:.05em}
  .cat-pip-dir{font-size:10px;font-weight:700}
  .cat-pip-dir.d-alza{color:#2ee86a}
  .cat-pip-dir.d-baja{color:#ff5b6e}
  .cat-pip-go{margin-left:auto;font-style:normal;font-size:9.5px;color:#9aa4b0}
  .cat-pip-cv{width:238px;height:126px}
  .cat-pip-ft{padding:5px 10px 8px;font-size:9.5px;color:#c4ccd4;line-height:1.3}
  .cat-cv canvas,.cat-cv td{cursor:crosshair}
  .cat-fx{position:absolute;inset:0;z-index:4;pointer-events:none}
  .cat-cross{position:absolute;inset:0;z-index:5;pointer-events:none}
  /* Cartel de la estrategia 1: junto a las estrategias, corto (cabe en movil), con el tiempo perdido */
  .cat-s1ban{display:inline-flex;align-items:center;gap:6px;height:34px;padding:0 11px 0 9px;border-radius:9px;border:1px solid rgba(232,184,75,.55);background:rgba(232,184,75,.12);color:#E8B84B;font-family:'Chakra Petch',system-ui,sans-serif;font-size:12.5px;font-weight:700;white-space:nowrap;flex:none;cursor:pointer;animation:catBanIn .25s ease;transition:background .15s,border-color .15s}
  .cat-s1ban:hover{border-color:#E8B84B;background:rgba(232,184,75,.2)}
  .cat-s1ban i{width:8px;height:8px;border-radius:50%;background:#E8B84B;box-shadow:0 0 0 0 rgba(232,184,75,.55);animation:catBanDot 1.1s ease-out infinite}
  .cat-s1ban em{font-style:normal;font-weight:700;color:#f4d089;opacity:.9}
  @keyframes catBanDot{0%{box-shadow:0 0 0 0 rgba(232,184,75,.55)}100%{box-shadow:0 0 0 9px rgba(232,184,75,0)}}
  @keyframes catBanIn{from{opacity:0;transform:translateY(-4px)}to{opacity:1;transform:none}}
  .cat-s1pop{position:fixed;z-index:60;width:290px;max-width:calc(100vw - 24px);padding:14px 15px;border-radius:13px;border:1px solid #2b333d;background:#0c1118;box-shadow:0 18px 44px rgba(0,0,0,.55),0 0 0 1px rgba(232,184,75,.12);animation:catBanIn .2s ease}
  .cat-s1pop-h{display:flex;align-items:center;gap:8px;margin-bottom:7px}
  .cat-s1pop-h i{width:9px;height:9px;border-radius:50%;background:#E8B84B;box-shadow:0 0 10px rgba(232,184,75,.8)}
  .cat-s1pop-h b{font-family:'Chakra Petch',system-ui,sans-serif;font-size:14px;font-weight:700;color:#f4d089}
  .cat-s1pop p{margin:0 0 10px;font-size:12.6px;line-height:1.5;color:#c4ccd4}
  .cat-s1pop-t{font-size:11.5px;color:#8b95a1;margin-bottom:11px}.cat-s1pop-t b{color:#eaecef;font-family:'IBM Plex Mono',monospace}
  .cat-s1pop-go{display:block;width:100%;height:36px;border:none;border-radius:9px;background:linear-gradient(180deg,#f7db8d,#E8B84B 60%,#c79426);color:#2a1c00;font-family:'Chakra Petch',system-ui,sans-serif;font-size:13px;font-weight:700;cursor:pointer}
  .cat-s1pop-go:hover{filter:brightness(1.06)}
  @media(max-width:680px){.cat-s1ban{font-size:11.5px;padding:0 9px}}
  /* manito sobre la linea de un indicador (como .mc-cap.hit en Multichart) */
  .cat-cv.hit,.cat-cv.hit canvas,.cat-cv.hit td{cursor:pointer}
  /* edicion de la zona de tendencia: grab en las manijas, ns-resize en el borde, move en la banda */
  .cat-cv.ed,.cat-cv.ed canvas,.cat-cv.ed td{cursor:var(--edcur,move)}
  .cat-indtip{position:absolute;z-index:8;pointer-events:none;display:none;font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;color:#eaecef;background:rgba(12,14,18,.96);border:1px solid #1d2026;border-radius:6px;padding:3px 8px;white-space:nowrap;box-shadow:0 6px 18px rgba(0,0,0,.5)}
  /* Marca de agua: COPIA de .lq-marca (Liquidity): esquina inferior izquierda, justo sobre
     el eje de fechas. Si la estrategia trae el panel Worden abajo, sube por encima de el
     (como resuelve Multichart ese caso) via la clase con-osc que pone aplicarVisibilidad(). */
  .cat-wm{position:absolute;left:64px;bottom:40px;z-index:3;opacity:.85;pointer-events:none;user-select:none}
  .cat-wm img{height:42px;width:auto;filter:drop-shadow(0 2px 9px rgba(0,0,0,.95))}
  .cat-cvwrap.con-osc .cat-wm{bottom:170px}
  .cat-leg{position:absolute;left:60px;top:10px;z-index:4;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#c4ccd4;background:rgba(5,7,10,.72);border:1px solid #1c232c;border-radius:7px;padding:4px 9px;pointer-events:none;opacity:0;transition:opacity .12s}
  .cat-leg.on{opacity:1}.cat-leg b{color:#fff}.cat-leg .u{color:#2ee86a}.cat-leg .d{color:#ff5b6e}
  .cat-osclabel{position:absolute;left:60px;bottom:140px;transform:translateY(-6px);font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#7c868f;background:rgba(5,7,10,.7);padding:2px 7px;border-radius:6px;pointer-events:none;z-index:3}
  .cat-present{position:absolute;right:66px;bottom:160px;width:34px;height:34px;border-radius:50%;border:1px solid #29313b;background:rgba(6,7,9,.9);color:#E8B84B;cursor:pointer;place-items:center;z-index:8}.cat-present svg{width:15px;height:15px}
  .cat-spin{position:absolute;inset:0;display:grid;place-items:center;color:#7c868f;font-family:'IBM Plex Mono',monospace;font-size:12px;background:rgba(5,7,10,.5);pointer-events:none;z-index:7}
  /* tachuela: punto + linea punteada + etiqueta alejada */
  /* Tachuela: el punto en la vela; la caja 3D aparte, en zona limpia (la une una linea punteada en el canvas fx) */
  .cat-pin{position:absolute;z-index:6;pointer-events:none;width:9px;height:9px;border-radius:50%;transform:translate(-50%,-50%)}
  .cat-pin.long{background:#2ee86a;box-shadow:0 0 9px rgba(46,232,106,.9)}
  .cat-pin.short{background:#ff5b6e;box-shadow:0 0 9px rgba(255,91,110,.9)}
  .cat-pin-box{position:absolute;z-index:6;pointer-events:auto;cursor:grab;user-select:none;display:flex;flex-direction:column;align-items:center;padding:6px 14px;border-radius:11px;line-height:1}
  .cat-pin-box:active,.cat-pin-box.drag{cursor:grabbing}
  .cat-pin-box b{font-family:'Chakra Petch',system-ui,sans-serif;font-size:12.5px;font-weight:800;letter-spacing:.11em}
  .cat-pin-box span{font-family:'IBM Plex Mono',monospace;font-size:10px;margin-top:3px}
  .cat-pin-box.long{background:linear-gradient(180deg,#34ee74,#15933f);color:#fff;box-shadow:0 16px 30px rgba(0,0,0,.72),0 5px 10px rgba(0,0,0,.55),0 0 7px rgba(46,232,106,.22),inset 0 1px 0 rgba(255,255,255,.3),inset 0 -2px 4px rgba(0,0,0,.25)}
  .cat-pin-box.short{background:linear-gradient(180deg,#ff6476,#c81840);color:#fff;box-shadow:0 16px 30px rgba(0,0,0,.72),0 5px 10px rgba(0,0,0,.55),0 0 7px rgba(255,91,110,.22),inset 0 1px 0 rgba(255,255,255,.28),inset 0 -2px 4px rgba(0,0,0,.25)}
  .cat-an-col{width:330px;flex:none;border-left:1px solid #1a2029;background:#070a0e;overflow:auto;padding:16px;display:flex;flex-direction:column;gap:12px}
  @media(max-width:900px){.cat-an-col{width:280px}}
  @media(max-width:680px){.cat-stage{flex-direction:column}.cat-an-col{width:auto;border-left:0;border-top:1px solid #1a2029;max-height:46%}}
  .cat-anc-head{display:flex;align-items:center;gap:10px}
  .cat-anc-ava{width:40px;height:40px;border-radius:50%;object-fit:cover;flex:none;border:2px solid #C9A84B}
  .cat-anc-id{display:flex;flex-direction:column;line-height:1.15}.cat-anc-id b{font-family:'Chakra Petch',system-ui,sans-serif;font-size:15px}.cat-anc-id span{font-size:10.5px;color:#7c868f}
  .cat-anc-point{margin-left:auto;width:26px;height:26px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;padding:0;border-radius:7px;border:1px solid #29313b;background:rgba(255,255,255,.04);color:#a7b0bb;cursor:pointer;transition:border-color .15s,color .15s,box-shadow .15s}
  .cat-anc-point svg{display:block}
  .cat-anc-point:hover{color:#eaecef}
  .cat-anc-point.on{border-color:#2ee86a;color:#2ee86a;background:rgba(46,232,106,.1);box-shadow:0 0 9px rgba(46,232,106,.32)}
  .cat-anc-lang{margin-left:6px;height:26px;padding:0 10px;border-radius:7px;border:1px solid #29313b;background:rgba(255,255,255,.04);color:#a7b0bb;font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;cursor:pointer}
  .cat-anc-lang:hover{border-color:#C9A84B;color:#E8B84B}
  .cat-anc-min{width:26px;height:26px;display:grid;place-items:center;border-radius:7px;border:1px solid #29313b;background:rgba(255,255,255,.04);color:#a7b0bb;cursor:pointer}.cat-anc-min svg{width:13px;height:13px}
  .cat-anc-sub{display:flex;align-items:center;gap:7px;font-family:'IBM Plex Mono',monospace;font-size:11px;color:#7c868f}
  .cat-anc-dot{width:7px;height:7px;border-radius:50%;background:#2ee86a;box-shadow:0 0 8px #2ee86a;animation:catpulse 1.6s infinite}
  @keyframes catpulse{0%,100%{opacity:1}50%{opacity:.35}}
  .cat-anc-sub em{font-style:normal;margin-left:auto;color:#a7b0bb}
  .cat-anc-wait{color:#7c868f;font-size:12.5px;padding:10px 0}
  .cat-feed{display:flex;flex-direction:column;gap:9px}
  .cat-msg{border:1px solid #1c232c;border-radius:12px;padding:12px 13px;background:#0a0e13;transition:opacity .3s}
  .cat-msg:not(.top){opacity:.62}
  .cat-msg-h{display:flex;align-items:center;gap:8px;font-family:'IBM Plex Mono',monospace;font-size:10.5px;color:#7c868f;margin-bottom:6px}
  .cat-msg-n{color:#a7b0bb}
  .cat-msg-tg{font-style:normal;font-weight:700;padding:1px 7px;border-radius:5px;letter-spacing:.06em}
  .cat-msg-ts{margin-left:auto}
  .cat-msg-new{font-style:normal;background:rgba(46,232,106,.18);color:#2ee86a;padding:1px 6px;border-radius:5px;letter-spacing:.06em}
  .e-lejos .cat-msg-tg,.e-invalida .cat-msg-tg{background:rgba(124,134,143,.18);color:#9aa4ad}
  .e-vigilar .cat-msg-tg,.e-cerca .cat-msg-tg{background:rgba(232,184,75,.16);color:#E8B84B}
  .e-listo .cat-msg-tg{background:rgba(232,184,75,.26);color:#f7db8d}
  .e-entra .cat-msg-tg{background:rgba(46,232,106,.2);color:#2ee86a}
  .cat-msg-t{font-family:'Chakra Petch',system-ui,sans-serif;font-size:16px;line-height:1.15;color:#fff;margin-bottom:5px}
  .cat-msg-x{font-size:12.8px;line-height:1.5;color:#c4ccd4;margin:0 0 9px}
  .cat-msg-x.cat-typing::after{content:'▌';color:#E8B84B;margin-left:1px;animation:catCaret .7s step-end infinite}
  @keyframes catCaret{0%,100%{opacity:1}50%{opacity:0}}
  .cat-msg-pct{margin-left:auto;font-family:'IBM Plex Mono',monospace;font-size:11.5px;font-weight:800;color:#9aa4b0;letter-spacing:.02em}
  .cat-msg-pct i{font-style:normal;font-size:9px;opacity:.7;margin-left:1px}
  .cat-msg-pct.e-rotura,.cat-msg-pct.e-cerca{color:#E8B84B;text-shadow:0 0 6px rgba(232,184,75,.45)}
  .cat-msg-pct.e-listo{color:#f7d774;text-shadow:0 0 7px rgba(247,215,116,.5)}
  .cat-msg-pct.e-entra{color:#3ff08a;text-shadow:0 0 8px rgba(63,240,138,.55)}
  .cat-msg-do{position:relative;font-size:12.5px;font-weight:700;color:#eaecef;padding:9px 11px;border-radius:9px;background:rgba(255,255,255,.03);border:1px solid #1c232c;overflow:hidden}
  .cat-msg-do i{position:absolute;left:0;top:0;bottom:0;background:rgba(201,168,75,.12);border-right:2px solid rgba(201,168,75,.4);z-index:0}
  .e-entra .cat-msg-do i{background:rgba(46,232,106,.12);border-right-color:#2ee86a}
  .cat-msg-do b{position:relative;z-index:1;font-weight:700}
  .cat-anc-dis{font-size:10.5px;line-height:1.5;color:#5f6872;margin:2px 0 0}
  /* ── Overview: cadena de opciones del broker ── */
  .cat-ov{display:flex;flex-direction:column;gap:11px;min-height:0;flex:1}
  .cat-ov-h{display:flex;align-items:center;gap:10px}
  .cat-ov-id{display:flex;flex-direction:column;line-height:1.25;margin-right:auto}
  .cat-ov-id b{font-family:'Chakra Petch',system-ui,sans-serif;font-size:15px;color:#eaecef;letter-spacing:.02em}
  .cat-ov-id span{font-size:11px;color:#8b95a1}
  .cat-ov-sub{display:flex;align-items:center;gap:10px}
  .cat-ov-px{font-family:'IBM Plex Mono',monospace;font-size:15px;font-weight:700;color:#eaecef;background:rgba(255,255,255,.05);border:1px solid #242c35;border-radius:8px;padding:4px 10px}
  .cat-ov-exp{margin-left:auto;background:#08090c;border:1px solid #2b333d;border-radius:8px;color:#eaecef;font-family:inherit;font-size:12.5px;padding:5px 8px;cursor:pointer}
  .cat-ov-legend{display:flex;justify-content:space-between;font-family:'IBM Plex Mono',monospace;font-size:10.5px;letter-spacing:.04em}
  .cat-ov-legend .up{color:#2ee86a}.cat-ov-legend .dn{color:#ff6072}
  .cat-ov-gh,.cat-ov-r{display:grid;grid-template-columns:1fr 1fr 1fr 56px 1fr 1fr 1fr;align-items:center;text-align:center}
  .cat-ov-gh{font-family:'IBM Plex Mono',monospace;font-size:9.5px;letter-spacing:.05em;color:#6b747e;text-transform:uppercase;padding:0 2px 5px;border-bottom:1px solid #1a222b}
  .cat-ov-gh .k{text-align:center}
  /* las filas CRECEN para llenar todo el alto del panel cuando hay pocas (se ve completo, de
     arriba a abajo); si hay muchas, se quedan a su alto minimo y la lista hace scroll. */
  .cat-ov-rows{overflow:auto;min-height:0;flex:1;margin:0 -4px;padding:0 4px;display:flex;flex-direction:column}
  .cat-ov-r{flex:1 0 30px;min-height:30px;font-family:'IBM Plex Mono',monospace;font-size:11.5px;padding:0 2px;border-bottom:1px solid rgba(255,255,255,.035)}
  .cat-ov-r .c{color:#86efac}.cat-ov-r .p{color:#fca5b0}
  .cat-ov-r .c,.cat-ov-r .p{opacity:.72}
  .cat-ov-r .c.ok,.cat-ov-r .p.ok{opacity:1;font-weight:600}
  .cat-ov-r .lp{color:#cdd4dc;opacity:.9}
  .cat-ov-r .k{text-align:center;font-weight:700;color:#aeb7c1;background:rgba(255,255,255,.03)}
  .cat-ov-r.atm{background:linear-gradient(90deg,rgba(46,232,106,.08),rgba(255,96,114,.08));border-top:1px dashed #3a4450;border-bottom:1px dashed #3a4450}
  .cat-ov-r.atm .k{color:#ffd54a;background:transparent}
  .cat-ov-dis{font-size:10px;line-height:1.5;color:#5f6872;margin:0}
  .cat-ov-state{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;color:#8b95a1;font-size:13px;padding:20px}
  .cat-ov-state.err b{color:#eaecef;font-size:14px}
  .cat-ov-state.err p{font-size:12px;line-height:1.5;color:#8b95a1;margin:0;max-width:220px}
  .cat-ov-retry{margin-top:4px;background:rgba(46,232,106,.12);border:1px solid #2ee86a;color:#2ee86a;border-radius:8px;padding:7px 16px;cursor:pointer;font-family:inherit;font-size:12.5px;font-weight:600}
  .cat-ov-state.tok{justify-content:center}
  .cat-ov-tok{width:100%;max-width:240px;background:#08090c;border:1px solid #2b333d;border-radius:8px;color:#eaecef;font-family:'IBM Plex Mono',monospace;font-size:12px;padding:8px 10px;text-align:center}
  .cat-ov-tok:focus{outline:none;border-color:#2ee86a}
  .cat-ov-link{font-size:11.5px;color:#7c9cff;text-decoration:none;margin-top:2px}
  .cat-ov-link:hover{text-decoration:underline}
  .cat-ov-spin{width:22px;height:22px;border:2.5px solid #242c35;border-top-color:#2ee86a;border-radius:50%;animation:catSpin .8s linear infinite}
  @keyframes catSpin{to{transform:rotate(360deg)}}
  .cat-menu{position:fixed;z-index:9550;background:#060709;border:1px solid #1d2026;border-radius:12px;padding:6px;box-shadow:0 20px 60px rgba(0,0,0,.6);min-width:230px;max-height:380px;overflow:auto}
  .cat-menu button{display:flex;align-items:center;gap:9px;width:100%;padding:8px 9px;border:0;border-radius:8px;background:transparent;color:#eaecef;cursor:pointer;text-align:left;font-family:inherit}
  .cat-menu button:hover{background:rgba(255,255,255,.06)}
  .cat-menu b{font-size:13px;font-weight:700}.cat-menu em{font-style:normal;font-size:11px;color:#7c868f;margin-left:auto}
  .cat-menu{scrollbar-width:thin;scrollbar-color:#2b333d transparent}
  .cat-menu::-webkit-scrollbar{width:10px}
  .cat-menu::-webkit-scrollbar-track{background:transparent;margin:5px 0}
  .cat-menu::-webkit-scrollbar-thumb{background:#2b333d;border-radius:8px;border:2px solid #060709}
  .cat-menu::-webkit-scrollbar-thumb:hover{background:#3a4450}
  .cat-cripto{display:inline-flex;align-items:center;gap:7px;height:34px;padding:0 10px;border-radius:9px;background:#0c0d11;border:1px solid #1d2026;color:#eaecef;cursor:pointer;font-family:inherit;font-size:12.5px;font-weight:600;flex:none}
  .cat-cripto:hover{border-color:#3a4450}
  .cat-cripto-ic{position:relative;width:22px;height:22px;border-radius:5px;overflow:hidden;background:transparent;display:grid;place-items:center;flex:none}
  .cat-cripto-ic img{width:100%;height:100%;object-fit:contain}
  .cat-cripto-ic span{position:absolute;inset:0;display:none;place-items:center;font-size:8px;font-weight:800;color:#060709;font-family:'IBM Plex Mono',monospace}
  .cat-cripto-ic.mono{background:linear-gradient(160deg,#f7db8d,#E8B84B 60%,#c79426)}.cat-cripto-ic.mono span{display:grid}.cat-cripto-ic.mono img{display:none}
  .cat-cripto .cat-chev{display:flex;color:#7c868f}
  /* Selector de la clase que NO estás viendo: apagado/suspendido (sigue siendo clicable). */
  .cat-coin,.cat-cripto{transition:opacity .18s ease, filter .18s ease}
  .cat-coin.cat-sel-off,.cat-cripto.cat-sel-off{opacity:.38;filter:grayscale(1) brightness(.9)}
  .cat-coin.cat-sel-off:hover,.cat-cripto.cat-sel-off:hover{opacity:.72;filter:grayscale(.3)}
  .cat-src{display:inline-flex;align-items:center;gap:5px;height:34px;padding:0 10px;border-radius:9px;background:rgba(20,26,33,.7);border:1px solid #232c36;color:#aeb6c0;font-size:11px;font-weight:600;white-space:nowrap;flex:none;box-sizing:border-box}
  .cat-src i{width:6px;height:6px;border-radius:50%;background:#F3BA2F;box-shadow:0 0 6px rgba(243,186,47,.7);flex:none}
  .cat-src.td i{background:#5b8def;box-shadow:0 0 6px rgba(91,141,239,.6)}
  .cat-tplus{display:inline-flex;align-items:center;height:34px;padding:0 11px;border-radius:9px;background:rgba(20,26,33,.7);border:1px solid #232c36;color:#aeb6c0;font-family:'Chakra Petch',system-ui,sans-serif;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap;flex:none;box-sizing:border-box;transition:background .15s,border-color .15s,color .15s}
  .cat-tplus i{font-style:normal;margin-left:2px;font-size:15px;line-height:1;color:#8b95a1}
  .cat-tplus:hover{border-color:#C9A84B;color:#eaecef}
  .cat-tplus.on{background:rgba(232,184,75,.12);border-color:#C9A84B;color:#E8B84B}
  .cat-tplus.on i{color:#E8B84B}
  .cat-mlg-cr{background:transparent;border-radius:5px}
  .cat-mlg-cr img{width:100%;height:100%;object-fit:contain}
  .cat-coin-lg svg,.cat-mlg svg,.cat-cripto-ic svg{width:100%;height:100%;display:block}
  /* barra de dibujo (Smart Pools / Multichart) montada a la DERECHA */
  #cat-overlay .nv-tools{position:absolute;left:8px;right:auto;top:calc(50% - 13px);transform:translateY(-50%);z-index:12;display:flex;flex-direction:column;gap:2px;padding:4px;border-radius:13px;background:rgba(13,17,24,.86);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);border:1px solid rgba(255,255,255,.08);box-shadow:0 10px 34px rgba(0,0,0,.55);max-height:calc(100% - 46px);overflow-y:auto;scrollbar-width:none}
  #cat-overlay .cat-cvwrap.baja .nv-tools{gap:1px;padding:3px}
  #cat-overlay .cat-cvwrap.baja .nv-tool{width:26px;height:26px;border-radius:7px}
  #cat-overlay .cat-cvwrap.baja .nv-tool svg{width:15px;height:15px}
  #cat-overlay .cat-cvwrap.baja .nv-tool-sep{margin:2px 4px}
  #cat-overlay .nv-tools::-webkit-scrollbar{display:none}
  #cat-overlay .nv-tool{position:relative;width:30px;height:30px;flex:0 0 auto;border-radius:9px;border:none;padding:0;background:transparent;color:#98a2ad;cursor:pointer;display:grid;place-items:center;transition:background .14s,color .14s}
  #cat-overlay .nv-tool svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
  #cat-overlay .nv-tool:hover{background:rgba(255,255,255,.07);color:#eaecef}
  #cat-overlay .nv-tool.on{background:rgba(232,184,75,.16);color:#E8B84B;box-shadow:inset 0 0 0 1px rgba(232,184,75,.4)}
  #cat-overlay .nv-tool-tg.on{background:rgba(232,184,75,.16);color:#E8B84B;box-shadow:inset 0 0 0 1px rgba(232,184,75,.4)}
  #cat-overlay .nv-tool-sep{height:1px;background:rgba(255,255,255,.1);margin:3px 5px;flex:0 0 auto}
  /* DESPLEGABLE: se oculta sola y sale al acercar el cursor al borde izquierdo (igual que los demas servicios) */
  #cat-overlay .nv-tools.nv-oculta{transform:translate(calc(-100% - 12px),-50%);opacity:0;pointer-events:none;transition:transform .22s ease,opacity .22s ease}
  #cat-overlay .nv-tools.nv-oculta.abierta,#cat-overlay .nv-tools.nv-oculta.forz{transform:translate(0,-50%);opacity:1;pointer-events:auto}
  #cat-overlay .nv-tools-tab{position:absolute;left:0;top:calc(50% - 13px);transform:translateY(-50%);z-index:11;pointer-events:none;width:11px;height:80px;border-radius:0 8px 8px 0;background:linear-gradient(180deg,#22d3ee 0%,#8b5cf6 38%,#e8b84b 70%,#22d3ee 100%);box-shadow:2px 0 12px rgba(0,0,0,.5),inset -1px 0 0 rgba(255,255,255,.25);transition:opacity .2s}
  #cat-overlay .nv-tools.abierta ~ .nv-tools-tab,#cat-overlay .nv-tools.forz ~ .nv-tools-tab{opacity:0;pointer-events:none}
  /* popups / flyouts / barra de ajustes de la barra de dibujo (de Smart Pools), re-scopeados a #cat-overlay */
  #cat-overlay .nv-topbar{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:50;display:flex;align-items:center;gap:3px;padding:6px 8px;border-radius:14px;background:linear-gradient(180deg,rgba(24,30,40,.94),rgba(14,18,26,.94));-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.12);box-shadow:0 14px 40px rgba(0,0,0,.6),inset 0 1px 0 rgba(255,255,255,.05);max-width:calc(100% - 96px);overflow-x:auto;scrollbar-width:none}
  /* Barra de ajustes del indicador (clic en la linea de tendencia o en Bollinger): mismo look que la de Multichart */
  #cat-overlay .cat-setbar{position:absolute;top:12px;left:50%;transform:translateX(-50%);z-index:52;display:flex;align-items:center;gap:3px;padding:6px 8px;border-radius:14px;background:linear-gradient(180deg,rgba(24,30,40,.96),rgba(14,18,26,.96));-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(232,184,75,.35);box-shadow:0 14px 40px rgba(0,0,0,.62),inset 0 1px 0 rgba(255,255,255,.05);max-width:calc(100% - 96px);overflow-x:auto;scrollbar-width:none;animation:catSetbar .16s ease}
  /* animacion PROPIA que mantiene el centrado translateX(-50%) en todos los fotogramas, para que
     la barra aparezca YA centrada y no salte del lado derecho al centro. */
  @keyframes catSetbar{from{opacity:0;transform:translateX(-50%) translateY(-6px)}to{opacity:1;transform:translateX(-50%) translateY(0)}}
  #cat-overlay .cat-setbar::-webkit-scrollbar{display:none}
  #cat-overlay .cat-sb-tag{font-family:'Chakra Petch',system-ui,sans-serif;font-weight:700;font-size:12px;color:#E8B84B;padding:0 4px;white-space:nowrap}
  #cat-overlay .cat-sb-lbl{font-family:'IBM Plex Mono',monospace;font-size:11px;color:#8b95a1;padding:0 2px}
  #cat-overlay .cat-sb-val{font-family:'IBM Plex Mono',monospace;font-size:12px;font-weight:700;color:#eaecef;min-width:26px;text-align:center}
  #cat-overlay .nv-tb-cfg{gap:6px;padding:0 11px;color:#E8B84B}
  #cat-overlay .nv-tb-cfg span{font-family:'Chakra Petch',system-ui,sans-serif;font-size:12px;font-weight:700}
  /* ── Ventana de ajustes de Bollinger ── */
  .cat-bbwin-bd{position:fixed;inset:0;z-index:13000;background:rgba(4,6,10,.55);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px);animation:catFade .15s ease}
  @keyframes catFade{from{opacity:0}to{opacity:1}}
  .cat-bbwin{position:fixed;z-index:13001;top:50%;left:50%;transform:translate(-50%,-50%);width:338px;max-width:calc(100vw - 28px);max-height:calc(100vh - 56px);display:flex;flex-direction:column;background:linear-gradient(180deg,#0d0e12,#08090c);border:1px solid #2b333d;border-radius:16px;box-shadow:0 30px 80px rgba(0,0,0,.7);font-family:'Plus Jakarta Sans',system-ui,sans-serif;overflow:hidden;animation:catFade .15s ease}
  .cat-bbwin .cat-bw-h{display:flex;align-items:center;gap:8px;padding:13px 14px;border-bottom:1px solid #222a33}
  .cat-bbwin .cat-bw-h b{font-family:'Chakra Petch',system-ui,sans-serif;font-size:16px;color:#eaecef;letter-spacing:.03em}
  .cat-bbwin .cat-bw-sp{flex:1}
  .cat-bbwin .cat-bw-lang{background:rgba(255,255,255,.05);border:1px solid #2b333d;border-radius:8px;color:#c9d1d9;font-family:inherit;font-size:11.5px;font-weight:700;height:28px;padding:0 10px;box-sizing:border-box;display:inline-flex;align-items:center;cursor:pointer}
  .cat-bbwin .cat-bw-lang:hover{background:rgba(255,255,255,.1)}
  .cat-bbwin .cat-bw-x{width:28px;height:28px;border-radius:8px;border:none;background:transparent;color:#8b95a1;font-size:14px;cursor:pointer}
  .cat-bbwin .cat-bw-x:hover{background:rgba(255,255,255,.08);color:#eaecef}
  .cat-bbwin .cat-bw-tabs{display:flex;gap:4px;padding:8px 12px 0}
  .cat-bbwin .cat-bw-tab{flex:1;background:transparent;border:none;border-bottom:2px solid transparent;color:#8b95a1;font-family:inherit;font-size:12.5px;font-weight:700;padding:8px 4px;cursor:pointer}
  .cat-bbwin .cat-bw-tab.on{color:#E8B84B;border-bottom-color:#E8B84B}
  .cat-bbwin .cat-bw-body{padding:12px 14px;overflow-y:auto;display:flex;flex-direction:column;gap:9px}
  .cat-bbwin .cat-bw-r{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:30px}
  .cat-bbwin .cat-bw-r>span{font-size:12.5px;color:#c4ccd4;flex:0 0 auto}
  .cat-bbwin .cat-bw-r.wide{justify-content:flex-start}
  .cat-bbwin .cat-bw-line{display:flex;align-items:center;gap:7px}
  .cat-bbwin .cat-bw-sec{font-family:'IBM Plex Mono',monospace;font-size:9.5px;letter-spacing:.08em;color:#6b747e;margin:6px 0 1px;border-top:1px solid #1c232c;padding-top:10px}
  .cat-bbwin .cat-bw-sel{display:inline-flex;align-items:center;justify-content:space-between;gap:8px;appearance:none;-webkit-appearance:none;background:#08090c;border:1px solid #2b333d;border-radius:8px;color:#eaecef;font-family:inherit;font-size:12.5px;padding:7px 11px;cursor:pointer;min-width:106px;text-align:left}
  .cat-bbwin .cat-bw-sel>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .cat-bw-cv{width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent;border-top:5px solid #8b95a1;flex:none}
  .cat-mw-fixed{color:#8b95a1;font-family:'IBM Plex Mono',monospace;font-size:12.5px;padding-right:4px}
  .cat-bbwin .cat-bw-sel:hover .cat-bw-cv{border-top-color:#aeb6c0}
  .cat-bbwin .cat-bw-sel:hover{border-color:#3a4450}
  .cat-bbwin .cat-bw-num{width:78px;background:#08090c;border:1px solid #2b333d;border-radius:8px;color:#eaecef;font-family:'IBM Plex Mono',monospace;font-size:12.5px;padding:6px 22px 6px 8px;text-align:right;-moz-appearance:textfield}
  .cat-bbwin .cat-bw-num::-webkit-inner-spin-button,.cat-bbwin .cat-bw-num::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
  .cat-bw-numw{position:relative;display:inline-flex;align-items:center}
  .cat-bw-steps{position:absolute;right:6px;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;gap:4px}
  .cat-bw-st{width:14px;height:10px;padding:0;background:none;border:0;cursor:pointer;position:relative;opacity:.72}
  .cat-bw-st:hover{opacity:1}
  .cat-bw-st::before{content:"";position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:0;height:0;border-left:4px solid transparent;border-right:4px solid transparent}
  .cat-bw-st.up::before{border-bottom:5px solid #8b95a1}
  .cat-bw-st.dn::before{border-top:5px solid #8b95a1}
  .cat-bw-pop.cat-bw-selpop{display:flex;flex-direction:column;gap:2px;grid-template-columns:none;width:auto;padding:6px;max-height:264px;overflow:auto}
  .cat-bw-opt{display:block;width:100%;text-align:left;background:none;border:0;border-radius:7px;color:#cbd2da;font-family:inherit;font-size:12.5px;padding:8px 11px;cursor:pointer;white-space:nowrap}
  .cat-bw-opt:hover{background:#0f1014;color:#eaecef}
  .cat-bw-opt.on{background:#1b2330;color:#ffd84d}
  .cat-bbwin .cat-bw-sw{width:30px;height:22px;border-radius:6px;border:1px solid rgba(255,255,255,.2);cursor:pointer;flex:0 0 auto}
  .cat-bbwin .cat-bw-rng{flex:1;max-width:150px;accent-color:#E8B84B}
  .cat-bbwin .cat-bw-ck{display:flex;align-items:center;gap:9px;cursor:pointer;font-size:12.5px;color:#c4ccd4}
  .cat-bbwin .cat-bw-ck input{position:absolute;opacity:0;width:0;height:0}
  .cat-bbwin .cat-bw-ck i{width:17px;height:17px;border-radius:5px;border:1.5px solid #3a4450;flex:0 0 auto;display:grid;place-items:center;transition:.15s}
  .cat-bbwin .cat-bw-ck input:checked+i{background:#E8B84B;border-color:#E8B84B}
  .cat-bbwin .cat-bw-ck input:checked+i::after{content:'';width:9px;height:5px;border-left:2px solid #060709;border-bottom:2px solid #060709;transform:rotate(-45deg) translateY(-1px)}
  .cat-bbwin .cat-bw-tog{width:38px;height:22px;border-radius:22px;border:none;background:#2b333d;cursor:pointer;position:relative;flex:0 0 auto;transition:background .17s}
  .cat-bbwin .cat-bw-tog i{position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#8b95a1;transition:.17s}
  .cat-bbwin .cat-bw-tog.on{background:linear-gradient(180deg,#f3d27a,#E8B84B)}
  .cat-bbwin .cat-bw-tog.on i{left:18px;background:#1a1203}
  .cat-bbwin .cat-bw-r.glow .cat-bw-tog.on{box-shadow:0 0 10px rgba(232,184,75,.5)}
  .cat-bbwin .cat-bw-foot{display:flex;justify-content:flex-end;gap:8px;padding:12px 14px;border-top:1px solid #222a33}
  .cat-bbwin .cat-bw-cancel,.cat-bbwin .cat-bw-ok{border-radius:9px;font-family:inherit;font-size:12.5px;font-weight:700;padding:8px 18px;cursor:pointer}
  .cat-bbwin .cat-bw-cancel{background:transparent;border:1px solid #2b333d;color:#c4ccd4}
  .cat-bbwin .cat-bw-ok{background:linear-gradient(180deg,#f3d27a,#E8B84B);border:none;color:#1a1203}
  /* popup del color DENTRO de la ventana BB: va en el body (fuera de #cat-overlay), asi que lleva
     su propio estilo (si no, salia sin fondo ni rejilla). */
  .cat-bw-pop{position:fixed;z-index:13002;background:#060709;border:1px solid #1d2026;border-radius:12px;padding:10px;box-shadow:0 20px 60px rgba(0,0,0,.6);display:grid;grid-template-columns:repeat(6,1fr);gap:7px;width:206px}
  .cat-bw-pop .nv-pc{width:24px;height:24px;border-radius:6px;border:2px solid transparent;cursor:pointer;padding:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.35)}
  .cat-bw-pop .nv-pc:hover{border-color:rgba(255,255,255,.45)}
  #cat-overlay .nv-topbar::-webkit-scrollbar{display:none}
  #cat-overlay .nv-tb-grip{flex:0 0 auto;width:16px;height:26px;margin-right:2px;cursor:grab;display:inline-flex;align-items:center;justify-content:center;color:#5c6672}
  #cat-overlay .nv-tb-grip:hover{color:#9aa4b0}
  #cat-overlay .nv-tb-b{height:30px;min-width:30px;padding:0 9px;border-radius:9px;border:none;background:transparent;color:#c9d1d9;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:700;line-height:1}
  #cat-overlay .nv-tb-b:hover{background:rgba(255,255,255,.09)}
  #cat-overlay .nv-tb-b.on{background:rgba(232,184,75,.2);color:#E8B84B;box-shadow:inset 0 0 0 1px rgba(232,184,75,.4)}
  #cat-overlay .nv-tb-pin{color:#7d8794}
  #cat-overlay .nv-tb-pin.on{background:rgba(46,232,106,.18);color:#3ee88a;box-shadow:inset 0 0 0 1px rgba(46,232,106,.4)}
  #cat-overlay .nv-tb-del:hover{background:rgba(255,59,82,.2);color:#ff6b7a}
  #cat-overlay .nv-tb-color{padding:0 6px}
  #cat-overlay .nv-tb-swatch{width:20px;height:20px;border-radius:6px;display:block;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.35),0 1px 3px rgba(0,0,0,.5)}
  #cat-overlay .nv-tb-niv{font-size:10.5px;letter-spacing:.3px}
  #cat-overlay .nv-tb-gr{width:32px}
  #cat-overlay .nv-tb-gr i{display:block;width:16px;background:currentColor;border-radius:2px}
  #cat-overlay .nv-tb-sep{width:1px;height:20px;background:rgba(255,255,255,.14);margin:0 3px;flex:0 0 auto}
  #cat-overlay .nv-pop{position:absolute;z-index:51;padding:8px;border-radius:12px;background:linear-gradient(180deg,rgba(24,30,40,.97),rgba(14,18,26,.97));-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.13);box-shadow:0 16px 44px rgba(0,0,0,.62)}
  #cat-overlay .nv-pop-col{display:grid;grid-template-columns:repeat(6,1fr);gap:6px;width:184px}
  #cat-overlay .nv-pc{width:22px;height:22px;border-radius:6px;border:2px solid transparent;cursor:pointer;padding:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.35)}
  #cat-overlay .nv-pc:hover{border-color:rgba(255,255,255,.85)}
  #cat-overlay .nv-pop-fib{width:210px}
  #cat-overlay .nv-pop-t{font-family:'IBM Plex Mono',monospace;font-size:9px;letter-spacing:1px;text-transform:uppercase;color:#8b95a1;margin:0 2px 7px}
  #cat-overlay .nv-pf-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
  #cat-overlay .nv-pf{height:26px;border-radius:7px;border:1px solid rgba(255,255,255,.1);background:rgba(255,255,255,.03);color:#98a2ad;cursor:pointer;font-family:'IBM Plex Mono',monospace;font-size:10px;font-weight:700;padding:0}
  #cat-overlay .nv-pf:hover{border-color:rgba(255,255,255,.3);color:#eaecef}
  #cat-overlay .nv-pf.on{background:rgba(232,184,75,.18);border-color:rgba(232,184,75,.5);color:#E8B84B}
  #cat-overlay .nv-pop-fly{display:flex;flex-direction:column;gap:2px;width:158px}
  #cat-overlay .nv-pop-menu{display:flex;flex-direction:column;gap:2px;width:180px}
  #cat-overlay .nv-pm{display:flex;align-items:center;gap:10px;height:36px;padding:0 12px;border-radius:8px;border:none;background:transparent;color:#d7dde4;cursor:pointer;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:12.5px;font-weight:600;text-align:left}
  #cat-overlay .nv-pm:hover{background:rgba(255,255,255,.08)}
  #cat-overlay .nv-pm svg{flex:0 0 auto;color:#9aa4b0}
  #cat-overlay .nv-fl{display:flex;align-items:center;gap:9px;height:34px;padding:0 10px;border-radius:8px;border:none;background:transparent;color:#c9d1d9;cursor:pointer;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:12.5px;font-weight:600}
  #cat-overlay .nv-fl:hover{background:rgba(255,255,255,.08)}
  #cat-overlay .nv-fl.on{background:rgba(232,184,75,.16);color:#E8B84B}
  #cat-overlay .nv-tool-fly{position:relative}
  #cat-overlay .nv-fly-mark{position:absolute;right:2px;bottom:2px;width:0;height:0;border-left:5px solid transparent;border-bottom:5px solid currentColor;opacity:.7}
  #cat-overlay .nv-txt-in{position:absolute;z-index:52;width:190px;height:32px;padding:0 11px;border-radius:9px;background:rgba(13,17,24,.97);border:1px solid #E8B84B;color:#eaecef;outline:none;font-family:'Plus Jakarta Sans',system-ui,sans-serif;font-size:13px;box-shadow:0 10px 28px rgba(0,0,0,.55)}
  /* disclaimer de entrada: MISMO estilo que el de la plataforma (an-disc), re-scopeado a #cat-overlay */
  #cat-overlay .an-modal{position:fixed;inset:0;z-index:9700;display:grid;place-items:center;opacity:0;transition:opacity .18s;padding:20px}
  #cat-overlay .an-modal.on{opacity:1}
  #cat-overlay .an-modal-bg{position:absolute;inset:0;background:rgba(3,5,8,.72);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)}
  #cat-overlay .an-modal-card{position:relative;z-index:1;width:100%;max-width:600px;max-height:88vh;overflow-y:auto;scrollbar-width:none;background:linear-gradient(180deg,#0c0d11,#060709);border:1px solid #2a333f;border-radius:20px;box-shadow:0 30px 80px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.05);transform:translateY(8px) scale(.98);transition:transform .18s}
  #cat-overlay .an-modal-card::-webkit-scrollbar{display:none}
  #cat-overlay .an-modal.on .an-modal-card{transform:none}
  #cat-overlay .an-disc-card{padding:0}
  #cat-overlay .an-disc-box{display:flow-root;padding:24px 26px 22px;text-align:left}
  #cat-overlay .an-disc-fl{float:right;width:120px;height:120px;margin:2px 0 8px 20px;shape-outside:margin-box;border-radius:14px;filter:drop-shadow(0 8px 18px rgba(0,0,0,.5))}
  #cat-overlay .an-disc-box p{font-size:12.8px;line-height:1.65;color:#c4ccd4;margin:0 0 12px}
  #cat-overlay .an-disc-chk{display:flex;align-items:flex-start;gap:10px;margin:2px 0 14px;cursor:pointer;font-size:12.5px;line-height:1.5;color:#d4dae1}
  #cat-overlay .an-disc-chk input{flex:none;width:18px;height:18px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer}
  #cat-overlay .an-disc-chk b{color:#e9eef3}
  #cat-overlay .an-pay{display:inline-flex;align-items:center;justify-content:center;height:46px;border-radius:12px;border:1px solid #2a333f;background:linear-gradient(180deg,#121419,#08090c);color:#eaecef;font-family:'Chakra Petch',system-ui,sans-serif;font-weight:700;font-size:13.5px;cursor:pointer;box-shadow:0 3px 0 #030405}
  #cat-overlay .an-pay.gold{border-color:#cf9f2e;background:linear-gradient(180deg,#f4d089,#E8B84B 55%,#cf9f2e);color:#241900;box-shadow:0 3px 0 #8f6a1a}
  #cat-overlay .an-disc-ok{clear:both;width:100%;margin-top:4px}
  #cat-set{position:fixed;inset:0;z-index:9600;display:grid;place-items:center;padding:18px;background:rgba(5,7,10,.72);backdrop-filter:blur(3px)}
  .cat-set-card{position:relative;width:min(400px,100%);background:linear-gradient(180deg,#0c0d11,#0a0e13);border:1px solid #29313b;border-radius:16px;padding:24px;color:#eaecef}
  .cat-set-x{position:absolute;top:12px;right:14px;width:30px;height:30px;border-radius:8px;border:1px solid #29313b;background:rgba(255,255,255,.04);color:#a7b0bb;cursor:pointer;display:grid;place-items:center}.cat-set-x svg{width:14px;height:14px}
  .cat-set-card h3{font-family:'Chakra Petch',system-ui,sans-serif;font-size:19px;margin:0 0 8px}
  .cat-set-note{font-size:12.5px;line-height:1.5;color:#c4ccd4;margin:0 0 16px}
  .cat-set-card label{display:block;font-size:12.5px;color:#c4ccd4;margin-bottom:16px}
  .cat-set-card input{width:100%;margin-top:6px;height:44px;border-radius:10px;border:1px solid #29313b;background:#060709;color:#eaecef;padding:0 12px;font-family:inherit;font-size:14px}
  .cat-set-card input:focus{outline:none;border-color:#C9A84B}
  .cat-set-lang{margin:0 0 16px}
  .cat-set-lang>span{display:block;font-size:12.5px;color:#c4ccd4;margin-bottom:6px}
  .cat-set-seg{display:flex;gap:6px;background:#060709;border:1px solid #29313b;border-radius:10px;padding:4px}
  .cat-set-seg button{flex:1;height:36px;border-radius:7px;border:none;background:transparent;color:#a7b0bb;font-family:inherit;font-size:13px;font-weight:600;cursor:pointer}
  .cat-set-seg button.on{background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#241900}
  .cat-set-foot{font-size:11px;line-height:1.5;color:#7c868f;margin:14px 0 0}
  .cat-set-go{width:100%;height:46px;border-radius:12px;border:1px solid #c79426;background:linear-gradient(180deg,#f7db8d,#E8B84B 55%,#c79426);color:#241900;font-family:'Chakra Petch',system-ui,sans-serif;font-weight:700;font-size:14px;cursor:pointer}`;
  document.head.appendChild(st);
}
