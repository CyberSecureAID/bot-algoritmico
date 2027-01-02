try { console.log('%cDecFreedom','color:#E8B84B;font-weight:700', 'Analysis · build 2026-12-12 TrendShift-v7 (deteccion-garantizada)'); } catch (_) {}   // marca de versión: confirma en consola que la app carga el código nuevo
/* analisis.js. Entrada y catalogo del Analisis Profesional.
   ──────────────────────────────────────────────────────────────────────────
   FASE 1 (estetica): catalogo con la MISMA cinta superior de las secciones
   aprobadas (Swap/Launchpad/Terminal/Bots), copiada tal cual (no recreada),
   con Analysis iluminado entre Bots y Futures. Debajo, buscador funcional y
   dos filtros (Strategies / Indicators) con el mismo chip de Terminal. Rejilla
   de herramientas data-driven, tarjetas de igual alto/ancho con inclinacion 3D
   (la misma de Shield). Solo tema oscuro, paleta de la casa, particulas y
   fondo de la casa.

   Pendiente de fases siguientes (requieren contrato nuevo): valoracion 5
   estrellas + like/dislike on-chain, pago por servicio + carrito, colaboracion
   y disclaimer. Por eso la compuerta de cobro actual se mantiene de momento.

   Uso:
     import { abrirAnalisis } from '../../modules/analysis/analisis.js';
     abrirAnalisis(origen, wallet, ethers);
*/

import { brasas } from './chispas.js';
import { abrirCobroAnalisis, tieneAccesoAnalisis, segundosAnalisis, esOwnerAnalisis } from './analisis-pro.js?v=8';
import { discEs, botonIdiomaDisc } from '../../assets/js/disc-idioma.js?v=169';   // botón ES / EN del aviso
import * as SUB from './suscripcion.js?v=3';
import { montarCabecera } from '../../assets/js/cabecera-comun.js?v=15';   // contrato AnalisisPagos: acceso, precios y pago de TODA la sección

/* Rutas de imagen RESUELTAS DESDE EL MODULO (import.meta.url), no desde el
   documento: asi funcionan tanto si Analisis se monta como overlay sobre la
   raiz (index/app/futuros) como si se abre su pagina propia
   modules/analysis/analisis.html (a la que redirige app.html?abrir=analisis).
   Antes eran relativas al documento y en la pagina propia daban 404. */
const RAIZ   = new URL('../../', import.meta.url).href;
const LOGO   = RAIZ + 'assets/img/cco-full.webp';
const BANNER = RAIZ + 'assets/portada/img/header.webp';
const FONDO  = new URL('./img/fondo-analisis.webp', import.meta.url).href;   // SUBIR a modules/analysis/img/fondo-analisis.webp

/* ── CATALOGO (data-driven; agregar herramienta = una linea) ──────────────────
   cat: solo 'strategy' o 'indicator' (los dos unicos filtros).
   NOTA fases siguientes: aqui iran serviceId + precio + rating, leidos de contrato. */
export const HERRAMIENTAS = [
  // "Chart" = modulo propio modules/chart/ (GRATIS): mesa de analisis tecnico estilo TradingView con las piezas de la casa.
  { id:'chart', abre:'chart', nombre:'Chart', cat:'analysis', img:'assets/img/serv-chart.webp?v=2', activos:['Crypto'], free:true, listo:true,
    lema:'Full technical analysis, free',
    pitch:'A free, full-screen technical analysis chart: deep history, every drawing tool, 50 indicators, bar replay, watchlist, price alerts and snapshots. Premium strategies are one tap away.',
    desc:'The free technical analysis desk of the platform. Any Binance coin with its full price history (scroll back as far as the exchange has data), all the drawing tools of the terminal (lines, Fibonacci, brush, text, ruler, long and short positions), 50 indicators, bar replay with speed control, a live watchlist, price alerts and one-tap snapshots with your brand. No trading here: it is built for analysis. The Premium tab inside Indicators opens the paid strategies on the same coin.' },
  { id:'pools', abre:'pools', nombre:'Liquidity Pools', cat:'indicator', img:'assets/img/serv-pools.webp', activos:['Crypto'], spot:true,  listo:true,
    lema:'Where the money is trapped',
    pitch:'A live liquidation map. See the exact price zones where leveraged positions are stacked and waiting to be swept.',
    desc:'A real time liquidation map. We reconstruct the volume resting inside every block of orders and project the exact price zones where leveraged positions are waiting to be swept.' },
  { id:'hair', abre:'heat', nombre:'Heat Pools', cat:'indicator', img:'assets/img/serv-libro.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'See what the big players do',
    pitch:'A live order book heatmap. Watch the real resting walls build and pull in real time, and tell committed capital from theater.',
    desc:'The order book lies. We watch every wall over time and separate the real committed capital from the theater, so you know which levels truly hold.' },
  { id:'smart', abre:'levels', nombre:'Smart Pools', cat:'indicator', img:'assets/img/serv-tres.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'Where to buy and where to sell',
    pitch:'Automatic support and resistance from live market structure, so you see where to buy and where to sell at a glance.',
    desc:'Market structure, read and drawn for you. The engine maps the precise levels of entry and exit from live structure and explains, at each moment, why.' },
  // "VWAP Pro" (nombre de cara al usuario) = el módulo modules/institutional/ (archivo NO renombrado).
  { id:'inst', abre:'inst', nombre:'VWAP Pro', cat:'analysis', img:'assets/img/serv-vwap.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'The institutional VWAP, read live',
    pitch:'The institutional VWAP with its deviation bands and a live analyst that reads where price sits against fair value right now.',
    desc:'A professional VWAP desk. The institutional VWAP with its deviation bands, plus a live analyst that reads where price sits against the VWAP right now, on this coin and timeframe, and explains the professional play as a guide to your own analysis. Pro charting, live quotes, a market-wide heatmap and macro sentiment, wired into one screen.' },
  { id:'react', abre:'react', nombre:'Reaction Zones', cat:'analysis', img:'assets/img/preview.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'Where price is going to react',
    pitch:'Maps the exact levels where price is likely to react, with a live break pressure read and auto projected long and short positions.',
    desc:'A structural engine that maps the exact levels where price is likely to react, built from repeated pivots with a live break-pressure read. Red zones above the price mark short context, green below mark long, with auto-projected positions (Single / Double) and right-click orders.' },
  // "Trading Demo" = modulo propio y aislado modules/trading-demo/ (gratis, sin contrato).
  { id:'demo', abre:'demo', nombre:'Trading Demo', cat:'trading', img:'assets/img/serv-demo.webp', activos:['Crypto'], free:true, listo:true,
    lema:'Trade freely, with no risk',
    pitch:'A risk free, futures style practice desk. Mark your trade on a live chart and let real price decide the outcome.',
    desc:'A professional futures-style practice desk. A high-frequency live chart with the same coins and the same drawing tools as the rest of the terminal, a live order book and trades, leverage and a demo balance. Mark your trade on the chart and let the price decide when it is taken. No real orders, no risk, completely free.' },
  // "Multichart" = modulo propio y aislado modules/multichart/.
  { id:'multi', abre:'multi', nombre:'Multichart', cat:'analysis', img:'assets/img/serv-multi.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'Many markets, one glance',
    pitch:'Four live charts at once, each with its own coin, timeframe and indicators, to watch the whole market move together.',
    desc:'Four live charts at once, each with its own coin, timeframe and indicators. Opens with BTC, ETH, BNB and SOL side by side; swap any coin from the full USDT catalog, resize every chart by its corner, pop out extra floating charts and load the maximum set of indicators (moving averages, VWAP, Bollinger, RSI, MACD, Stochastic, CCI) with the same live glow as VWAP Pro. Built to watch the whole market move in real time.' },
  // "Footprint Pro" = modulo propio modules/footprint/ (flujo de órdenes).
  { id:'foot', abre:'foot', nombre:'Footprint Pro', cat:'analysis', img:'assets/img/serv-footprint.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'Order flow, candle by candle',
    pitch:'A professional footprint chart from live trades: buy vs sell at every price, imbalances, delta and a live flow analyst.',
    desc:'A professional footprint chart (ATAS / Sierra Chart style) built from live Binance trades. Buy vs sell volume in every price cell, highlighted diagonal imbalances, a POC on every candle and a delta row, plus stacked imbalance zones extended right as support and resistance. Three views (buy vs sell, delta, volume profile), a cumulative delta panel with divergence arrows, absorption alerts, and a live Footprint analyst that reads the flow in plain language. For order flow traders.' },
    // "Catalyst" = modulo propio modules/catalyst/ (6 estrategias de opciones sobre acciones de EE.UU.).
    { id: 'catalyst', abre:'catalyst', nombre: 'Catalyst', cat: 'strategy', img:'assets/img/serv-catalyst.webp', activos:['Stocks'], spot:true, listo:true,
      lema:'Six setups, one trigger',
      pitch:'Six options setups (put/call) on US stocks, one at a time on a live chart, with moving averages, Bollinger and a Worden-style oscillator, plus email alerts when an entry is close.',
      desc:'A focused options desk built around six entry setups, trend change, magnet effect and midpoint bounce, each in its bullish and bearish version. Load one strategy at a time on a live US stock chart with moving averages 20/40/100/200, Bollinger bands and a Worden style stochastic, flip between Day, 1 hour and 15 minutes, and read the step by step checklist for that setup. Subscribe your email to be alerted the moment a setup is about to trigger, so you are early, not late. Education and signals, never financial advice.' },
  // "Sweep Reversal" = modulo propio y aislado modules/sweep/ (barrido de liquidez + FVG; EUR/USD y cripto).
  { id:'sweep', abre:'sweep', nombre:'Sweep Reversal', cat:'strategy', img:'assets/img/serv-sweep.webp', activos:['Forex','Crypto'], spot:true, listo:true,
    lema:'Sweep the liquidity, enter on the gap',
    pitch:'A liquidity-sweep strategy for EUR/USD and any crypto: mark the 1h-4h range, wait for the sweep and its rejection, then enter on the fair value gap with a 1:2 target.',
    desc:'A session-based liquidity-sweep strategy, built for EUR/USD and usable on any crypto. Phase 1 marks the high and low of the 1h to 4h range as fixed, draggable reference levels. Phase 2 waits for price to sweep one of those levels and then reject it (close back inside), which is the signal to drop to a lower timeframe. Phase 3 finds the fair value gap (a three-candle imbalance) left by that move and projects a ready long or short position on it, with the stop beyond the swept extreme and a 1:2 target. Two session clocks (London and New York) show whether you are inside the active window, and a Confirmations checklist tracks each condition as it is met. Education and signals, never financial advice.' },
  // "Radar" = escaner del mercado con S Trend 2.0 (modules/radar/). Reutiliza el nucleo de estrategia.js y el shell aprobado.
  { id:'radar', abre:'radar', nombre:'Radar', cat:'strategy', img:'assets/img/serv-radar.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'The whole market, scanned with S Trend 2.0',
    pitch:'A live scanner that runs S Trend 2.0 on the top 50, top 100 or every USDT pair on Binance Spot and tells you which coins have a fresh BUY or SELL, a rejection or a premium-zone entry right now, on 45m to 1D.',
    desc:'Radar applies the full S Trend 2.0 system to the whole market at once. Pick the universe (Top 50, Top 100 or all USDT pairs by 24h volume, without leveraged tokens or stablecoins) and the timeframe (45m to 1D) and the radar scans every coin, ranks them by opportunity and refreshes every three minutes. Each row shows the bias and how old it is, the current status (fresh BUY or SELL, rejection of the reaction line, premium zone, touching, pullback near or waiting), the distance to the reaction line, the width of the band (the stop size), the projected ratio and a mini chart with the yellow and red/green lines. Filters, search and sortable columns narrow it down; the bell pings you with sound and a browser notification whenever a new BUY or SELL appears; the analyst summarizes where the market leans and lists his first looks; and one tap on any row opens that coin in S Trend 2.0 on the same timeframe, with the entries ready. Export a shareable card of the current list. Education and signals, never financial advice.' },
  // "S Trend 2.0" = modulo propio y aislado modules/strendbot/ (SuperTrend 2/19 + 6 EMAs + gestion; clon del shell de Sweep).
  { id:'strendbot', abre:'strendbot', nombre:'S Trend 2.0', cat:'strategy', img:'assets/img/serv-strendbot.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'Follow the trend threshold, trade the flip',
    pitch:'A trend-following bot for crypto on 5m to 15m: a yellow trend threshold tracks price and every confirmed flip fires a LONG or SHORT signal with Entry 1, two limit orders and TP1/TP2 ready on the chart.',
    desc:'A trend-following system built around a single yellow line, the trend threshold (a SuperTrend with ATR 2 and multiplier 19). When a candle closes on the other side of it the cycle flips and a BUY (LONG) or SELL (SHORT) signal fires on the chart. Each signal comes with its full management drawn live: Entry 1 at market, Limit 2 and Limit 3 to scale in (2.5% and 5% away), TP1 at +2.5% (+25% at 10x, take partial and move the stop to entry) and TP2 at +5% (+50%), plus a dashboard with every level and the current trend. Six optional EMAs (50 to 700) and the dashboard can be toggled from the indicator settings. A bell can notify you with sound and a browser notification on every confirmed signal, and a live analyst follows the system with you and reminds you it performs best on 5m to 15m. Opens with DOGE/USDT; any coin from the catalog works. Education and signals, never financial advice.' },
  { id:'scalp', abre:'scalp', nombre:'Prediction', cat:'analysis', img:'assets/img/serv-vela.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'The most logical path price could take next',
    pitch:'Reads the market structure and projects the most logical path price could take next, as organic candles flowing from the current price.',
    desc:'A real time prediction built on the structural logic of the chart, not a statement of what will happen. It reads the continuity of the market structure, where price bounced, where it ranged, where impulses were born, plus the dominant trend, and projects the most logical path that structure could continue into, as solid candles the same size as the chart, flowing from the last real candle so it reads as a natural continuation, with a light that travels along the path to show its direction. You choose the scenario with on chart buttons, Bullish, Bearish or Range, each with its probability, and see one clean path at a time, or press All to overlay the three in layers with depth. Every path is organic and respects the levels on the left: it bounces where price bounced, reacts at the origin of past impulses but moderately, and ranges organically. Works on any timeframe since cycles are fractal, and recomputes live. It is a probability tool, not financial advice and not a promise of any result, profit or benefit.' },
  // "Order Block Liquidity" = modulo propio y aislado modules/orderblock/.
  { id:'obliq', abre:'obliq', nombre:'Order Block Liquidity', cat:'analysis', img:'assets/img/serv-orderblock.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'Where liquidity is flowing, live',
    pitch:'A live money-flow radar of the whole crypto market: see where liquidity enters, which coins it pushes and the key levels where price reacts.',
    desc:'A cinematic, market-wide liquidity radar. Real time flow from the main exchanges and DEXs runs through a central filter that splits the market into buying and selling pressure and into the coins moving the most right now. Every card carries the live price plus the strongest support (SELL) and resistance (BUY) read from the 4h/daily volume profile, with a fine internal profile and a neural web of connections you can trace on hover. Built to read the whole market at a glance, and made to be shared.' },
  // "Confluence" = modulo propio y aislado modules/confluence/ (3 osciladores flotantes + analista de confluencia).
  // "El Veredicto" (The Verdict) = sistema Smart Trend Advanced (medias sobre maximos/minimos + EMA 200 blanca). Seccion propia modules/veredicto/.
  { id:'veredicto', abre:'veredicto', nombre:'The Verdict', cat:'analysis', img:'assets/img/serv-veredicto.webp?v=3', activos:['Crypto'], spot:true, listo:true,
    lema:'Smart Trend, the clean verdict',
    pitch:'A trend engine that marks every long and short with a rhombus and projects the most recent entry: stop on the far side of the white EMA, target at 1:1.5.',
    desc:'The Verdict runs the Smart Trend system on crypto. Two fast EMAs over the highs and the lows flag each trend flip, and the white 200 EMA sets the background trend: a green rhombus marks a long when the low breaks above the highs-EMA with the trend in favor, a red rhombus marks a short on the mirror. It keeps marking entries while the trend holds, the first rhombus of each run sharp and the next ones fading. Tap "Show me the entry" and it projects only the most recent one, with the stop on the far side of the white line and the target at 1:1.5 and an animated line on the confluence. Every timeframe and every coin, Heikin Ashi and the replay player, the uniform crosshair, the shared drawing tools, right-click Spot and positions, signal alerts, and image export with the coin logo and our brand. Education and analysis, never financial advice.' },
  { id:'confluence', abre:'confluence', nombre:'Confluence', cat:'analysis', img:'assets/img/serv-confluence.webp?v=2', activos:['Crypto'], spot:true, listo:true,
    lema:'When three signals agree, you listen',
    pitch:'Three floating oscillators over the chart (MACD, RSI and Stochastic) and an analyst that calls the moment two or more of them line up for a long or a short.',
    desc:'Confluence puts three floating oscillators right on the chart \u2014 MACD (12,26,9), RSI (14) and Stochastic (14,3,3), the configurations traders actually use \u2014 each in its own glass panel with a live glow, overbought and oversold lines drawn with their numbers (RSI 70/30, Stochastic 80/20) and a midline. A specialist analyst reads the three in real time and speaks in plain words, not numbers: when two or more agree it calls the signal without fear \u2014 RSI bouncing off the green while the MACD crosses up and the Stochastic turns up from below is a buy; the mirror is a sell. Works on every timeframe and every coin, with deep history that loads as you scroll back, the uniform crosshair, the shared drawing tools, right-click Spot and positions, and image export with the coin logo and our brand (Entry/Stop/Take Profit when a position is on the chart). Education, never financial advice.' },
  // "Cycles" = modulo propio y aislado modules/cycles/ (analisis de ciclos de Bitcoin).
  { id:'cycles', abre:'cycles', nombre:'Cycles', cat:'analysis', img:'assets/img/serv-cycles.webp', activos:['Crypto'], spot:true, listo:true,
    lema:'Where Bitcoin sits in its cycle',
    pitch:'Bitcoin’s big-picture cycle tools on one live chart: a logarithmic Rainbow now, halvings and a macro roadmap next.',
    desc:'A home for Bitcoin’s market-cycle tools, all on one live chart with real data that keeps updating. The Rainbow is a logarithmic regression over Bitcoin’s whole history, with colored bands from deep value at the bottom to bubble territory at the top that rise on their own with time, so it never freezes into an old picture. Switch indicators from the top, read where price sits versus fair value, flip the whole interface between English and Spanish, and save a clean image. Halving cycles and a clean macro roadmap with projection are on the way.' }
];
/* Las imagenes del catalogo tambien se resuelven desde la raiz del sitio, para
   que no se rompan en la pagina propia de Analisis (ver nota en LOGO/RAIZ). */
// S Trend 2.0 primero en el catalogo (a la izquierda de Chart): decision de producto. Orden estable, el resto no cambia.
HERRAMIENTAS.sort((a, b) => (a.id === 'strendbot') ? -1 : (b.id === 'strendbot') ? 1 : 0);
HERRAMIENTAS.forEach((s) => { if (s.img && s.img.indexOf('assets/') === 0) s.img = RAIZ + s.img; });
const CAT_NOMBRE = { strategy:'Strategy', indicator:'Indicator', analysis:'Analysis', trading:'Trading' };

/* PRECIOS Y DESCUENTOS.
   Base de la sección: $12/mes, $100/año. UN SOLO pago desbloquea TODA la
   sección (no es por servicio). Editable desde el
   panel admin (solo owner) cuando se haga el contrato.
   Descuento por CANTIDAD de servicios comprados juntos (hay 3 en total, no
   acumulativo), creciente, con TOPE al llevar las 3: mensual 30%, anual 50%.
   Comprar el paquete completo (3) = el mayor descuento.
   ⚠ IMPORTANTE: el descuento DEFINITIVO lo calcula y valida el CONTRATO, no el
   front-end, para que nadie pueda forzar un descuento del 100%. Esto de aqui es
   solo la vista; el contrato tendra la misma tabla. */
const MES_BASE = 12;     // USD/mes · UN pago desbloquea TODA la sección
const ANIO_BASE = 100;   // USD/año · UN pago desbloquea TODA la sección
// Referidos: el contrato (Terminal.sol, refBps=1000) paga al referidor el 10% de CADA pago de su referido, en BNB.
const REF_PCT = 10;      // % del pago del referido que gana el referidor (= refBps 1000/10000). NO tocar sin cambiar el contrato.
const DESC_MES  = [0, 0.15, 0.30];     // 1,2,3 servicios (tope 30% con las 3)
const DESC_ANIO = [0, 0.25, 0.50];     // 1,2,3 servicios (tope 50% con las 3)
const descPorCantidad = (tabla, n) => tabla[Math.min(Math.max(n, 1), tabla.length) - 1];
const precioUnit = (n, anual) => Math.round((anual ? ANIO_BASE : MES_BASE) * (1 - descPorCantidad(anual ? DESC_ANIO : DESC_MES, n)));

/* Todo se PAGA EN BNB. Los precios son en USD y se convierten con el MISMO
   oraculo del sitio (OraculoPrecios.precioUSD(address(0)) = BNB/USD, 18 dec). */
const ORACULO = '0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3';
let BNB_USD = 0;
async function leerBNB(wallet, ethers) {
  try {
    const prov = new (ethers.BrowserProvider)((wallet && wallet.proveedorActivo && wallet.proveedorActivo()) || window.ethereum);
    const c = new (ethers.Contract)(ORACULO, ['function precioUSD(address) view returns (uint256)'], prov);
    const raw = await c.precioUSD('0x0000000000000000000000000000000000000000');
    const v = Number(raw) / 1e18;
    if (v > 0) { BNB_USD = v; ['#an-srv', '#an-cart'].forEach((s) => { const m = document.querySelector(s); if (m) pintarBNB(m); }); }
  } catch (_) {}
}
/* BNB/USD EN VIVO desde Binance (spot). El feed-shim enruta al espejo de datos.
   Fuente rápida para el equivalente en pantalla; el oráculo on-chain (leerBNB) es
   el respaldo. Repinta los modales abiertos cada vez que llega un precio nuevo. */
async function leerBNBvivo() {
  try {
    const r = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=BNBUSDT', { cache: 'no-store' });
    const j = await r.json(); const v = Number(j && j.price);
    if (v > 0) { BNB_USD = v; ['#an-srv', '#an-cart'].forEach((s) => { const m = document.querySelector(s); if (m) pintarBNB(m); }); }
  } catch (_) {}
}
function bnbTxt(usd) { if (!(BNB_USD > 0)) return ''; const v = usd / BNB_USD; return '≈ ' + v.toFixed(v < 1 ? 4 : 3) + ' BNB'; }
function pintarBNB(cont) { if (!cont) return; cont.querySelectorAll('[data-bnb]').forEach((el) => { const t = bnbTxt(Number(el.dataset.bnb)); el.textContent = t || 'in BNB'; }); }

/* Carrito (local por navegador; el pago real se conecta con el contrato al final). */
const CART_KEY = 'an-carrito';
function cargarCarrito() { try { return JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch (_) { return []; } }
let CARRITO = cargarCarrito();
function guardarCarrito() { try { localStorage.setItem(CART_KEY, JSON.stringify(CARRITO)); } catch (_) {} }
const enCarrito = (id) => CARRITO.indexOf(id) !== -1;
function toggleCarrito(id) { if (enCarrito(id)) CARRITO = CARRITO.filter((x) => x !== id); else CARRITO.push(id); guardarCarrito(); actualizarCart(); }
function actualizarCart() { const n = document.querySelector('#an-sel .an-cartn'); if (n) { n.textContent = CARRITO.length; n.style.display = CARRITO.length ? 'grid' : 'none'; } }

/* Cinta: mismos items y orden que el lobby (Bots retirado; List Your Token junto a Launchpad). */
const NAV = [
  ['Swap', 'modules/swap/swap'],
  ['Launchpad', 'modules/launchpad/launchpad'],
  ['List Token', 'modules/listing/listing'],
  ['Terminal', 'modules/terminal/terminal'],
  ['Analysis', null],
  ['Spot', 'modules/spot/spot'],
  ['Rewards', 'rewards'],
  ['Shield', 'modules/shield/shield']
];

const ICO = {
  chev: '<svg width="12" height="12" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 5l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
  search: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.2-3.2"/></svg>',
  spot: '<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4 4L19 6"/></svg>',
  premium: '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M3 8l4.6 3.2L12 4.6l4.4 6.6L21 8l-1.7 10.4H4.7L3 8z"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  cart: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2.5 3.5h2.2l2.2 11a1.5 1.5 0 0 0 1.5 1.2h8.1a1.5 1.5 0 0 0 1.5-1.2L20.5 7H6.3"/></svg>',
  help: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.3 9.2a2.7 2.7 0 0 1 5.2 1c0 1.8-2.7 2.3-2.7 4"/><path d="M12 17.3h.01"/></svg>',
  colab: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8.5" cy="8" r="3"/><circle cx="16.5" cy="8.5" r="2.6"/><path d="M2.5 19c.5-3 2.6-4.6 6-4.6 1.9 0 3.5.5 4.6 1.5M14 18.8c.3-2.6 2-4 4.6-4 2 0 3.5.9 4.2 2.7"/></svg>',
  copy: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
  check: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4 4L19 6"/></svg>'
};

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export async function abrirAnalisis(origen, wallet, ethers) {
  // VENTANA DE COBRO ELIMINADA: acceso libre a todas las herramientas. El pago
  // pasará a ser POR SERVICIO con un contrato nuevo (pendiente de desplegar).
  // Entrar en Análisis va DIRECTO al selector, haya o no wallet, sea o no owner;
  // así cualquiera puede elegir el servicio que quiera. Ya no se consulta el
  // contrato AnalisisPro ni se muestra la pantalla de planes.
  return abrirSelector(origen, wallet, ethers);
}

/* Prefetch del módulo de una herramienta en cuanto se abre su ficha, para que al
   pulsar "Open now" el import ya esté en caché y la sección entre más rápido (la
   librería de gráficas pesa ~196K). Las URLs/versiones son LAS MISMAS que abrirTool
   y el cache-busting ?v= las encadena a la vez; si se cambia una, cambiar la otra. */
const PREFETCH = {
  chart:    new URL('../chart/chart.js?v=103', import.meta.url).href,
  pools:    new URL('../../assets/js/liquidity.js?v=275', import.meta.url).href,
  heat:     new URL('../../assets/js/muros.js?v=255', import.meta.url).href,
  levels:   new URL('../../assets/js/niveles.js?v=234', import.meta.url).href,
  inst:     new URL('../institutional/institutional.js?v=135', import.meta.url).href,
  react:    new URL('../reaction/reaction.js?v=135', import.meta.url).href,
  demo:     new URL('../trading-demo/trading-demo.js?v=116', import.meta.url).href,
  multi:    new URL('../multichart/multichart.js?v=136', import.meta.url).href,
  cycles:   new URL('../cycles/cycles.js?v=43', import.meta.url).href,
  foot:     new URL('../footprint/footprint.js?v=63', import.meta.url).href,
  scalp:    new URL('../superscalper/superscalper.js?v=134', import.meta.url).href,
  obliq:    new URL('../orderblock/orderblock.js?v=105', import.meta.url).href,
  catalyst: new URL('../catalyst/catalyst.js?v=225', import.meta.url).href,
  sweep:    new URL('../sweep/sweep.js?v=113', import.meta.url).href,
  strendbot: new URL('../strendbot/strendbot.js?v=100', import.meta.url).href,
  radar: new URL('../radar/radar.js?v=62', import.meta.url).href,
  confluence: new URL('../confluence/confluence.js?v=82', import.meta.url).href,
  veredicto: new URL('../veredicto/veredicto.js?v=65', import.meta.url).href
};
const _prefetched = {};
function prefetchTool(abre) {
  if (!abre || _prefetched[abre]) return;
  const u = PREFETCH[abre]; if (!u) return;
  _prefetched[abre] = 1;
  try { import(u).catch(() => {}); } catch (_) {}   // fire-and-forget: solo calienta la caché
}

/* Abre una herramienta sin sacar al usuario de Analisis (sin pestañeo al lobby). */
export async function abrirTool(abre, cardEl) {
  const base = new URL('../../assets/js/', import.meta.url).href;
  const sel = document.getElementById('an-sel');
  const antes = new Set(Array.from(document.body.children));

  const btn = cardEl ? cardEl.querySelector('.an-open') : null;
  const txtPrev = btn ? btn.innerHTML : '';
  if (btn) { btn.classList.add('load'); btn.textContent = 'Loading…'; }

  try {
    if (abre === 'chart')       await (await import(new URL('../chart/chart.js?v=103', import.meta.url).href)).abrirChart();
    else if (abre === 'pools')  await (await import(new URL('../../assets/js/liquidity.js?v=275', import.meta.url).href)).abrirPools();
    else if (abre === 'heat')   await (await import(new URL('../../assets/js/muros.js?v=255', import.meta.url).href)).abrirMuros();
    else if (abre === 'levels') await (await import(new URL('../../assets/js/niveles.js?v=234', import.meta.url).href)).abrirNiveles();
    else if (abre === 'inst')   await (await import(new URL('../institutional/institutional.js?v=135', import.meta.url).href)).abrirInstitutional();
    else if (abre === 'react')  await (await import(new URL('../reaction/reaction.js?v=135', import.meta.url).href)).abrirReaction();
    else if (abre === 'demo')   await (await import(new URL('../trading-demo/trading-demo.js?v=116', import.meta.url).href)).abrirDemo();
    else if (abre === 'multi')  await (await import(new URL('../multichart/multichart.js?v=136', import.meta.url).href)).abrirMulti();
    else if (abre === 'cycles') await (await import(new URL('../cycles/cycles.js?v=43', import.meta.url).href)).abrirCycles();
    else if (abre === 'foot')   await (await import(new URL('../footprint/footprint.js?v=63', import.meta.url).href)).abrirFootprint();
    else if (abre === 'scalp')  await (await import(new URL('../superscalper/superscalper.js?v=134', import.meta.url).href)).abrirSuperScalper();
    else if (abre === 'obliq')  await (await import(new URL('../orderblock/orderblock.js?v=105', import.meta.url).href)).abrirOrderBlock();
    else if (abre === 'catalyst') await (await import(new URL('../catalyst/catalyst.js?v=225', import.meta.url).href)).abrirCatalyst();
    else if (abre === 'sweep')  await (await import(new URL('../sweep/sweep.js?v=113', import.meta.url).href)).abrirSweep();
    else if (abre === 'strendbot') await (await import(new URL('../strendbot/strendbot.js?v=100', import.meta.url).href)).abrirSTrendBot();
    else if (abre === 'radar') await (await import(new URL('../radar/radar.js?v=62', import.meta.url).href)).abrirRadar();
    else if (abre === 'confluence') await (await import(new URL('../confluence/confluence.js?v=82', import.meta.url).href)).abrirConfluence();
    else if (abre === 'veredicto') await (await import(new URL('../veredicto/veredicto.js?v=65', import.meta.url).href)).abrirVeredicto();
  } catch (e) {
    if (btn) { btn.classList.remove('load'); btn.innerHTML = txtPrev; }
    try { toast('Could not load this tool. Try again.'); } catch (_) {}
    return;
  }
  if (btn) { btn.classList.remove('load'); btn.innerHTML = txtPrev; }
  if (!sel) return;

  const nuevos = Array.from(document.body.children).filter(
    (c) => !antes.has(c) && c !== sel && c.tagName !== 'STYLE' && c.tagName !== 'SCRIPT' && c.tagName !== 'LINK'
  );
  sel.style.display = 'none';
  if (!nuevos.length) { sel.style.display = ''; return; }

  // Detectar el cierre por el OVERLAY PRINCIPAL de la sección (su id termina en -overlay), no por "algún nuevo
  // sigue conectado": si la sección dejaba un segundo elemento suelto en el body (stack de alertas, etc.) que no se
  // quitaba al dar Back, vivos() seguía true, el selector no se re-mostraba y se veía la portada (el "bota al lobby").
  const principal = nuevos.find((c) => c.id && /-overlay$/.test(c.id)) || nuevos.find((c) => c.id) || nuevos[0];
  const vivos = () => !!(principal && principal.isConnected);
  // Barrido general al cerrar una herramienta: elimina cualquier menú/popup que la
  // herramienta dejó huérfano en el <body> (p.ej. el menú "Indicators" de Catalyst
  // abierto al pulsar Back), que si no aparecería flotando sobre la siguiente
  // sección. Solo se tocan hijos directos del body que NO existían antes de abrir
  // la herramienta y que no son el selector ni style/script/link.
  const barrerHuerfanos = () => {
    try {
      Array.from(document.body.children).forEach((c) => {
        if (antes.has(c) || c === sel || c.id === 'an-sel') return;
        const tn = c.tagName; if (tn === 'STYLE' || tn === 'SCRIPT' || tn === 'LINK') return;
        try { c.remove(); } catch (_) {}
      });
    } catch (_) {}
  };
  const revisar = () => { if (!vivos()) { obs.disconnect(); clearInterval(tmr); barrerHuerfanos(); const s = document.getElementById('an-sel'); if (s) s.style.display = ''; } };
  const obs = new MutationObserver(revisar);
  obs.observe(document.body, { childList: true });
  const tmr = setInterval(revisar, 400);
}

/* ── Persistencia de sección en la URL (refrescar NO saca al lobby) ──
   El hash refleja qué overlay de herramienta está presente. Un único observador
   lo sincroniza (lo pone al abrir, lo quita al cerrar), independiente de modales
   o del flujo de cada herramienta. Al cargar el selector con #<tool> se reabre. */
const OVERLAY2TOOL = { 'ch-overlay': 'chart', 'lq-overlay': 'pools', 'mu-overlay': 'heat', 'nv-overlay': 'levels', 'it-overlay': 'inst', 'rz-overlay': 'react', 'td-overlay': 'demo' };
function sincronizarHashTool() {
  try {
    const id = Object.keys(OVERLAY2TOOL).find((x) => document.getElementById(x));
    if (id) { const h = '#' + OVERLAY2TOOL[id]; if (location.hash !== h) history.replaceState(null, '', h); }
    else if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  } catch (_) {}
}
function iniciarHashSync() {
  if (window.__anHashObs) return;
  try { window.__anHashObs = new MutationObserver(() => sincronizarHashTool()); window.__anHashObs.observe(document.body, { childList: true }); } catch (_) {}
}
function restaurarDesdeHash() {
  iniciarHashSync();
  // Al RECARGAR se aterriza SIEMPRE en el selector de Analysis: ya NO se reabre
  // directamente la sección en la que estabas (antes "entraba directo adentro"
  // saltándose el selector, que es justo lo que molestaba). Solo se limpia el
  // hash obsoleto para quedarse limpio en el selector. iniciarHashSync sigue
  // reflejando la sección en la URL mientras navegas dentro de la sesión.
  try { if (location.hash) history.replaceState(null, '', location.pathname + location.search); } catch (_) {}
}

function toast(txt) {
  const sel = document.getElementById('an-sel'); if (!sel) return;
  let t = sel.querySelector('.an-toast');
  if (!t) { t = document.createElement('div'); t.className = 'an-toast'; sel.appendChild(t); }
  t.textContent = txt; t.classList.add('on');
  clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 2400);
}

/* Ventana emergente de un servicio: imagen (de la tarjeta) + que es + precio +
   pago mensual / anual / anadir al carrito. El pago real se conecta al final. */
export async function abrirServicio(h, card) {
  const sel = document.getElementById('an-sel'); if (!sel) return;
  if (h && h.free && h.listo && h.abre) { abrirTool(h.abre, card); return; }   // servicio GRATIS: abre directo, sin ventana de cobro

  /* COMPUERTA. Con el contrato activo, la ventana de cobro SOLO tiene permiso de salir si la wallet NO tiene
     acceso (ni pagado vigente, ni owner, ni colaborador). Quien ya pagó entra DIRECTO, siempre, hasta que venza. */
  const conContrato = SUB.activo();
  let est = null;
  if (conContrato) {
    const btn = card ? card.querySelector('.an-open') : null; const txt0 = btn ? btn.innerHTML : '';
    if (btn) { btn.classList.add('load'); btn.textContent = 'Checking…'; }
    try { est = await SUB.estadoAcceso(_walletRef, _ethersRef); } catch (_) { est = null; }
    if (btn) { btn.classList.remove('load'); btn.innerHTML = txt0; }
    if (est && est.acceso && h && h.listo && h.abre) { abrirTool(h.abre, card); return; }
  }

  const old = sel.querySelector('#an-srv'); if (old) old.remove();
  // Precios: del contrato si está activo (nunca fijos); si no, los base de la vista.
  let mes = MES_BASE, anio = ANIO_BASE, mesWei = 0n, anioWei = 0n;
  if (conContrato) { try { const p = await SUB.precios(_walletRef, _ethersRef); if (p.mesUSD > 0) mes = p.mesUSD; if (p.anioUSD > 0) anio = p.anioUSD; mesWei = p.mesWei; anioWei = p.anioWei; } catch (_) {} }
  const fUSD = (v) => (Math.round(v * 100) / 100).toString().replace(/\.00$/, '');
  const nPrem = N_PREMIUM();
  const generico = !h;   // ficha genérica (botón Renew / Subscribe de arriba): sin herramienta concreta
  const nombre = generico ? 'Analysis desk' : h.nombre;
  const lema = generico ? `All ${nPrem} premium tools, one payment` : (h.lema || '');
  const media = generico ? '' : (h.img
    ? `<div class="an-srv-img" data-img="${esc(h.img)}"></div>`
    : `<div class="an-srv-img ph ph-${esc(h.cat)}"><span class="an-ph-ini">${esc(h.nombre[0])}</span></div>`);
  const m = document.createElement('div');
  m.className = 'an-modal'; m.id = 'an-srv';
  m.innerHTML = `
    <div class="an-modal-bg"></div>
    <div class="an-modal-card an-srv-card${generico ? ' an-srv-gen' : ''}">
      <button class="an-modal-x" aria-label="Close">${ICO.x}</button>
      <div class="an-srv-grid">
        <div class="an-srv-info">
          <h2 class="an-srv-nom">${esc(nombre)}</h2>
          <p class="an-srv-desc">${esc(lema)}</p>
          <div class="an-srv-precio">
            <div class="an-pp"><span>Monthly</span><b>$${fUSD(mes)}</b><i data-bnb="${mes}"></i></div>
            <div class="an-pp best"><span class="an-pp-tag">Most popular</span><span>Annual</span><b>$${fUSD(anio)}</b><i data-bnb="${anio}"></i></div>
          </div>
          <div class="an-srv-acts">
            <button class="an-pay" data-plan="mes">Pay monthly · $${fUSD(mes)}</button>
            <button class="an-pay gold" data-plan="anio">Pay annual · $${fUSD(anio)}</button>
          </div>
          <div class="an-srv-hint"><b>One payment unlocks all ${nPrem} premium tools.</b> Pay here and the whole Analysis section opens for you: 30 days on monthly, a full year on annual. No second checkout anywhere.</div>
          ${(!conContrato && h && h.listo) ? '<button class="an-srv-open">Open now</button>' : ''}
          ${(h && !h.listo) ? '<div class="an-srv-soon">Coming soon</div>' : ''}
          <div class="an-srv-msg" id="an-srv-msg" hidden></div>
        </div>
        ${generico ? '' : `<div class="an-srv-media">${media}</div>`}
      </div>
    </div>`;
  sel.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  pintarBNB(m);
  const im = m.querySelector('.an-srv-img[data-img]');
  if (im) { const i = new Image(); i.onload = () => { im.style.backgroundImage = `url(${im.dataset.img})`; im.classList.add('con'); }; i.src = im.dataset.img; }
  leerBNBvivo();                                   // BNB en vivo al abrir + refresco mientras el modal esté abierto
  const bnbTmr = setInterval(leerBNBvivo, 10000);
  const cerrar = () => { clearInterval(bnbTmr); m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
  m.querySelector('.an-modal-x').onclick = cerrar;
  m.querySelector('.an-modal-bg').onclick = cerrar;
  const msg = m.querySelector('#an-srv-msg');
  const aviso = (t, mal) => { if (!msg) return; msg.textContent = t; msg.classList.toggle('mal', !!mal); msg.hidden = !t; };
  m.querySelectorAll('.an-pay').forEach((b) => b.onclick = async () => {
    if (!conContrato) { toast('Payments open with the contract. Everything is free for now.'); return; }
    const plan = b.dataset.plan === 'anio' ? SUB.PLAN_ANIO : SUB.PLAN_MES;
    m.querySelectorAll('.an-pay').forEach((x) => { x.disabled = true; });
    const t0 = b.textContent; b.textContent = 'Confirm in your wallet…'; aviso('');
    try {
      await SUB.pagar(plan, _walletRef, _ethersRef);
      b.textContent = 'Paid ✓';
      aviso('Payment confirmed. The whole Analysis section is unlocked.');
      try { actualizarPildora(); } catch (_) {}
      setTimeout(() => { cerrar(); if (h && h.listo && h.abre) abrirTool(h.abre, card); }, 900);
    } catch (e) {
      aviso((e && e.mensaje) || 'Payment failed.', true);
      b.textContent = t0; m.querySelectorAll('.an-pay').forEach((x) => { x.disabled = false; });
    }
  });
  if (h && h.listo && h.abre) prefetchTool(h.abre);   // calienta el módulo mientras el usuario lee la ficha
  const open = m.querySelector('.an-srv-open');
  if (open) open.onclick = () => { cerrar(); if (h.abre) abrirTool(h.abre, card); };
}

/* Carrito: pagar varios servicios de una vez (mensual o anual). Pago real al final. */
function abrirCarrito() {
  const sel = document.getElementById('an-sel'); if (!sel) return;
  const old = sel.querySelector('#an-cart'); if (old) old.remove();
  const items = CARRITO.map((id) => HERRAMIENTAS.find((h) => h.id === id)).filter(Boolean);
  const n = items.length;
  const uMes = precioUnit(n, false), uAnio = precioUnit(n, true);
  const totMes = n * uMes, totAnio = n * uAnio;
  const baseMes = n * MES_BASE, baseAnio = n * ANIO_BASE;
  const dMes = Math.round(descPorCantidad(DESC_MES, n) * 100), dAnio = Math.round(descPorCantidad(DESC_ANIO, n) * 100);
  const m = document.createElement('div');
  m.className = 'an-modal'; m.id = 'an-cart';
  m.innerHTML = `
    <div class="an-modal-bg"></div>
    <div class="an-modal-card an-cart-card">
      <button class="an-modal-x" aria-label="Close">${ICO.x}</button>
      <h2 class="an-srv-nom">Your cart</h2>
      ${items.length ? `
        <div class="an-cart-list">${items.map((h) => `<div class="an-cart-item" data-id="${esc(h.id)}"><div class="an-cart-it-n"><b>${esc(h.nombre)}</b><span>${esc(CAT_NOMBRE[h.cat] || '')}</span></div><button class="an-cart-rm" aria-label="Remove">${ICO.x}</button></div>`).join('')}</div>
        ${n >= 2 ? `<div class="an-cart-desc">Bundle of ${n} · <b>${dMes}% off</b> monthly · <b>${dAnio}% off</b> annual</div>` : ''}
        <div class="an-cart-tot"><span>Total</span><b>${n >= 2 ? `<s>$${baseMes}</s> ` : ''}$${totMes}/mo &nbsp;·&nbsp; ${n >= 2 ? `<s>$${baseAnio}</s> ` : ''}$${totAnio}/yr</b></div>
        <div class="an-cart-bnb"><span data-bnb="${totMes}"></span> / mo &nbsp;·&nbsp; <span data-bnb="${totAnio}"></span> / yr &nbsp;·&nbsp; charged in BNB</div>
        <div class="an-srv-acts">
          <button class="an-pay" data-plan="mes">Pay all monthly · $${totMes}</button>
          <button class="an-pay gold" data-plan="anio">Pay all annual · $${totAnio}</button>
        </div>` : '<div class="an-cart-empty">Your cart is empty. Open a service and add it here to pay several at once. The more you bundle, the bigger the discount.</div>'}
    </div>`;
  sel.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  const cerrar = () => { m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
  m.querySelector('.an-modal-x').onclick = cerrar;
  m.querySelector('.an-modal-bg').onclick = cerrar;
  pintarBNB(m);
  m.querySelectorAll('.an-pay').forEach((b) => b.onclick = () => toast('El pago del carrito se conecta en la ultima fase (contrato).'));
  m.querySelectorAll('.an-cart-rm').forEach((b) => b.onclick = () => { const id = b.closest('.an-cart-item').dataset.id; toggleCarrito(id); abrirCarrito(); });
}

/* Colaboracion: terceros que quieran VENDER su estrategia/indicador/bot aqui.
   Es por CORREO (@gmail del footer): el formulario abre el correo del usuario con
   los datos listos; les respondemos por el mismo correo. Reutiliza la corona. */
const CORONA = 'assets/portada/img/analisis-pro.webp';
let _walletRef = null;   // módulo de wallet (lo fija abrirSelector) para armar el enlace de referido
let _ethersRef = null;   // ethers (lo fija abrirSelector) para hablar con el contrato de suscripción
const N_PREMIUM = () => HERRAMIENTAS.filter((h) => !h.free).length;   // herramientas premium que abre UN solo pago
/* Sección REFERIDOS (antes "Colaboración"/email). El enlace se arma con el dominio actual + ?ref=<wallet>.
   Sin wallet conectada no hay enlace: botón para conectar. La mecánica on-chain (quién refirió a quién, y el
   pago al referidor) vive en el contrato, igual que el programa de referidos de la Terminal. */
function abrirColaboracion() {
  const sel = document.getElementById('an-sel'); if (!sel) return;
  const old = sel.querySelector('#an-colab-m'); if (old) old.remove();
  let w = ''; try { w = (_walletRef && _walletRef.cuentaActual && _walletRef.cuentaActual()) || ''; } catch (_) {}
  const base = (location.origin && location.origin !== 'null') ? (location.origin + location.pathname) : location.href.split('?')[0];
  const link = w ? `${base}?ref=${w}` : '';
  const m = document.createElement('div');
  m.className = 'an-modal'; m.id = 'an-colab-m';
  m.innerHTML = `
    <div class="an-modal-bg"></div>
    <div class="an-modal-card an-colab-card">
      <button class="an-modal-x" aria-label="Close">${ICO.x}</button>
      <h3 class="an-colab-title">Referral program</h3>
      <p class="an-colab-sub">Share your link. Anyone who joins DecFreedom through it is tied to your wallet on the blockchain, and you earn <b>${REF_PCT}% of every payment they make</b>, in BNB, automatically, every time they pay.</p>
      <div class="an-colab-earn">
        <div class="an-colab-earn-row"><span>Your referral takes the <b>monthly</b> plan ($${MES_BASE})</span><b class="an-colab-earn-v">you earn $${(MES_BASE * REF_PCT / 100).toFixed(2)}</b></div>
        <div class="an-colab-earn-row"><span>Your referral takes the <b>annual</b> plan ($${ANIO_BASE})</span><b class="an-colab-earn-v">you earn $${(ANIO_BASE * REF_PCT / 100).toFixed(0)}</b></div>
        <p class="an-colab-earn-note">Paid in BNB on every payment they make. The more people you bring and the longer they stay, the more you earn.</p>
      </div>
      ${link
        ? `<div class="an-colab-mailbox"><span class="an-colab-addr" id="an-ref-link">${esc(link)}</span><button class="an-colab-copy" id="an-ref-copy" type="button" aria-label="Copy link">${ICO.copy}</button></div>`
        : `<button class="an-pay gold an-colab-mail" id="an-ref-connect" type="button">Connect your wallet to get your link</button>`}
      <ul class="an-colab-list">
        <li>Your referral link is built from your own wallet address.</li>
        <li>Referrals are recorded on the blockchain against your wallet, set once and impossible to steal or reassign.</li>
        <li>Fully non custodial: we never touch the funds; your share lands in your wallet by itself.</li>
      </ul>
    </div>`;
  sel.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  const cerrar = () => { m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
  m.querySelector('.an-modal-x').onclick = cerrar;
  m.querySelector('.an-modal-bg').onclick = cerrar;
  const cp = m.querySelector('#an-ref-copy');
  if (cp) cp.onclick = () => { try { navigator.clipboard.writeText(link); } catch (_) {} cp.classList.add('ok'); cp.innerHTML = ICO.check; setTimeout(() => { cp.classList.remove('ok'); cp.innerHTML = ICO.copy; }, 1500); };
  const cc = m.querySelector('#an-ref-connect');
  if (cc) cc.onclick = async () => { try { if (_walletRef && _walletRef.conectar) await _walletRef.conectar(); } catch (_) {} cerrar(); setTimeout(abrirColaboracion, 250); };
}

/* "How it works": explica qué es la sección de Analysis y cómo crece, con acceso
   directo a Colaboración. Es la ventana del botón ? (antes el carrito). Responsiva. */
function abrirComoFunciona() {
  const sel = document.getElementById('an-sel'); if (!sel) return;
  const old = sel.querySelector('#an-how-m'); if (old) old.remove();
  const m = document.createElement('div');
  m.className = 'an-modal'; m.id = 'an-how-m';
  const EN = { h: 'The Analysis desk', btn: 'Open our Telegram community' };
  const pintar = (es, T) => { m.innerHTML = `
    <div class="an-modal-bg"></div>
    <div class="an-modal-card an-how-card">
      <button class="an-modal-x" aria-label="Close">${ICO.x}</button>
      <div class="an-how-ic">${ICO.premium}</div>
      <h2 class="an-how-h">${es ? T.h : EN.h}</h2>
      <p class="an-how-p">${es ? T.p1.replace('{N}', HERRAMIENTAS.length) : `A section built for serious traders: fast, professional grade analysis with <b>${HERRAMIENTAS.length} tools</b> today, and more arriving over time. Here is the part that matters: <b>one payment unlocks the whole desk</b>. Pay for any single tool and every other tool in here opens for you automatically, for the same period you paid, at no extra cost. You never pay twice for the same window of time.`}</p>
      <p class="an-how-p">${es ? T.p2.replace('{N}', HERRAMIENTAS.length) : `Trade right from any chart. Open a long or a short at market in one tap, and the desk reads whatever you hold and shows your buying power already converted, live, into the coin on screen. Your open profit shows on the chart, and you can drag a take profit and a stop loss straight onto it, with an alert the moment price reaches them, so you always close on your own terms.`}</p>
      <p class="an-how-p">${es ? T.p3.replace('{N}', HERRAMIENTAS.length) : `A word on what this is. These tools are for analysis and for learning. They are <b>not financial advice</b> and we promise no profit and no result. Trading carries real risk, every decision is yours alone, and you are the only person responsible for what you choose to do with your money.`}</p>
      <p class="an-how-p">${es ? T.p4.replace('{N}', HERRAMIENTAS.length) : `We are a team and we read everything. If something looks off, if you have a doubt, or if you want to suggest an improvement, write to us in our <b>Telegram community</b>: that is where we are most active and where you get the fastest reply. You can also email us at <a href="mailto:support@decfreedom.com">support@decfreedom.com</a> or <a href="mailto:supportdecfreedom@gmail.com">supportdecfreedom@gmail.com</a>, though email takes us longer to answer. Just tell us which tool you are using and what you noticed, and we will get back to you.`}</p>
      <a class="an-pay gold an-how-colab" href="https://t.me/DecFreedom" target="_blank" rel="noopener">${ICO.colab}<span>${es ? T.btn : EN.btn}</span></a>
      <button class="an-how-exit" type="button" style="display:block;margin:12px auto 0 0;padding:8px 14px;border-radius:9px;border:1px solid rgba(255,255,255,.14);background:none;color:#9aa4af;font-family:inherit;font-weight:700;font-size:12.5px;cursor:pointer">${es ? 'Salir' : 'Exit'}</button>
    </div>`; enganchar();
  };
  const render = () => { if (discEs('en')) import('/assets/js/avisos-es.js?v=2').then((x) => pintar(true, x.AVISOS_ES.analysis_como)).catch(() => pintar(false)); else pintar(false); };
  const enganchar = () => { setTimeout(() => { const cerrar = () => { m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); }; const x = m.querySelector('.an-modal-x'); if (x) x.onclick = cerrar; const bg = m.querySelector('.an-modal-bg'); if (bg) bg.onclick = cerrar; const cb = m.querySelector('.an-how-colab'); if (cb) cb.onclick = () => { setTimeout(cerrar, 60); }; const ex = m.querySelector('.an-how-exit'); if (ex) ex.onclick = cerrar; const card = m.querySelector('.an-how-card'); if (card) botonIdiomaDisc(card, discEs('en'), render, { alx: true }); }, 0); };
  render();
  sel.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
}

/* Disclaimer corporativo (reutiliza el sello del sitio). Sale una vez por
   navegador con aceptacion, y se puede reabrir desde el enlace. Sin promesas de
   resultado: nos exonera de responsabilidad. */
const DISCLAIMER_IMG = new URL('../../assets/portada/red/disclaimer.webp', import.meta.url).href;   // absoluta desde el módulo: no depende de desde qué HTML se abra
const DISC_KEY = 'an-disclaimer-ok';
function mostrarDisclaimer(reView) {
  const sel = document.getElementById('an-sel'); if (!sel) return;
  if (!reView) { try { if (localStorage.getItem(DISC_KEY)) return; } catch (_) {} }
  const old = sel.querySelector('#an-disc'); if (old) old.remove();
  const m = document.createElement('div');
  m.className = 'an-modal'; m.id = 'an-disc';
  // Textos por idioma (se re-pintan EN EL SITIO al cambiar idioma, sin recrear el modal: sin pestañazo).
  const txt = (es) => es ? {
    p1: 'DecFreedom ofrece herramientas de análisis, indicadores y estrategias solo con fines informativos y educativos. Nada de esto es asesoría financiera, de inversión, legal ni fiscal, y no garantizamos ningún resultado, ganancia ni rendimiento. Operar con activos digitales conlleva un riesgo alto y puedes perder parte o todo tu capital. Cada decisión es tuya y solo tú eres responsable de ella.',
    p2: 'Algunas herramientas incluyen un <b>analista</b>. El analista está solo para <b>apoyar tu propio análisis profesional</b> con una lectura en vivo del mercado, en palabras claras. No es un asesor financiero, no garantiza ninguna ganancia ni resultado y nunca te dice qué comprar o vender. Tómalo como soporte, nunca como una recomendación.',
    p3: '<b>Operar desde estas herramientas.</b> Clic derecho sobre una gráfica para poner una alerta de precio o abrir una posición <b>a mercado</b> (larga o corta). Las posiciones las ejecuta, de forma no custodial, el mismo contrato público de Spot que mueve la sección Spot, y aparecen en <b>Spot › Posiciones</b>. No hay órdenes límite: usa alertas de precio. El contrato convierte lo que pagas (USDT o BNB) y cada transacción se firma en tu wallet.',
    p4: 'Todas las herramientas se entregan tal cual, sin garantía de ningún tipo, y parte de los datos puede venir de terceros. En la máxima medida que permita la ley, DecFreedom, sus dueños y afiliados no aceptan responsabilidad por ninguna pérdida o daño derivado del uso de esta plataforma. Al continuar aceptas este aviso y nuestros Términos y Condiciones.',
    chk: 'He leído y acepto los <b style="color:#e9eef3">Términos y Condiciones</b> y este aviso. Entiendo que estas herramientas no garantizan ningún resultado y que las uso bajo mi entera responsabilidad.', ok: 'Aceptar', close: 'Cerrar'
  } : {
    p1: 'DecFreedom provides analytical tools, indicators and strategies for informational and educational purposes only. Nothing here is financial, investment, legal or tax advice, and we do not guarantee any result, profit or performance. Trading digital assets carries substantial risk and you may lose part or all of your capital. Every decision is your own and you are solely responsible for it.',
    p2: 'Some tools include an <b>analyst</b>. The analyst is there only to <b>support your own professional analysis</b> with a live read of the market, in plain words. It is not a financial advisor, it does not guarantee any profit or result, and it never tells you what to buy or sell. Treat it as support, never as a recommendation.',
    p3: '<b>Trading from these tools.</b> Right click on a chart to set a price alert or to open a position <b>at market</b> (long or short). Positions are executed, non custodially, by the same public Spot contract that powers the Spot section, and they appear in <b>Spot › Positions</b>. There are no limit orders: use price alerts instead. The contract converts what you pay with (USDT or BNB) and every transaction is signed in your wallet.',
    p4: 'All tools are provided as is, without warranty of any kind, and part of the data may come from third parties. To the maximum extent permitted by law, DecFreedom, its owners and affiliates accept no liability for any loss or damage arising from the use of this platform. By continuing you accept this notice and our Terms and Conditions.',
    chk: 'I have read and I accept the <b style="color:#e9eef3">Terms and Conditions</b> and this notice. I understand these tools do not guarantee any result and that I use them entirely at my own risk.', ok: 'Accept', close: 'Close'
  };
  // Modo obligatorio (al entrar): EXONERANTE. Sin X y sin cierre tocando fuera; la unica
  // salida es marcar la casilla y pulsar Accept. Asi nadie puede decir que no acepto los
  // terminos. Modo re-lectura (desde el enlace "Disclaimer", ya aceptado): se puede cerrar.
  m.innerHTML = `
    <div class="an-modal-bg"></div>
    <div class="an-modal-card an-disc-card">
      ${reView ? `<button class="an-modal-x" aria-label="Close">${ICO.x}</button>` : ''}
      <div class="an-disc-box">
        <img class="an-disc-top" src="${DISCLAIMER_IMG}" alt="">
        <img class="an-disc-fl" src="${DISCLAIMER_IMG}" alt="">
        <p class="an-disc-p1"></p>
        <p class="an-disc-p2"></p>
        <p class="an-disc-p3"></p>
        <p class="an-disc-p4"></p>
        ${reView ? '' : `<label class="an-disc-chk" style="display:flex;align-items:flex-start;gap:10px;margin:2px 0 14px;cursor:pointer;font-size:12.5px;line-height:1.5;color:#d4dae1">
          <input type="checkbox" id="an-disc-agree" style="flex:none;width:18px;height:18px;margin:1px 0 0;accent-color:#E8B84B;cursor:pointer">
          <span class="an-disc-chk-t"></span>
        </label>`}
        <button class="an-pay gold an-disc-ok" id="an-disc-ok"${reView ? '' : ' disabled style="opacity:.45;cursor:not-allowed"'}></button>
      </div>
    </div>`;
  sel.appendChild(m);
  requestAnimationFrame(() => m.classList.add('on'));
  // Pinta/re-pinta el texto en el idioma actual y coloca el botón de idioma junto a la X (arriba a la derecha).
  const pintar = () => {
    const es = discEs(false), P = txt(es);
    m.querySelector('.an-disc-p1').innerHTML = P.p1; m.querySelector('.an-disc-p2').innerHTML = P.p2;
    m.querySelector('.an-disc-p3').innerHTML = P.p3; m.querySelector('.an-disc-p4').innerHTML = P.p4;
    const ct = m.querySelector('.an-disc-chk-t'); if (ct) ct.innerHTML = P.chk;
    const ok = m.querySelector('#an-disc-ok'); if (ok) ok.textContent = reView ? P.close : P.ok;
    botonIdiomaDisc(m.querySelector('.an-disc-card'), es, pintar, { alx: reView });   // alx: a la IZQUIERDA de la X (ambos arriba a la derecha)
  };
  pintar();
  const cerrar = () => { m.classList.remove('on'); setTimeout(() => { try { m.remove(); } catch (_) {} }, 180); };
  if (reView) {
    const x = m.querySelector('.an-modal-x'); if (x) x.onclick = cerrar;
    m.querySelector('.an-modal-bg').onclick = cerrar;
  } else {
    // Bloqueante: tocar fuera NO cierra.
    m.querySelector('.an-modal-bg').onclick = (e) => { e.preventDefault(); e.stopPropagation(); };
    const chk = m.querySelector('#an-disc-agree'), ok = m.querySelector('#an-disc-ok');
    chk.addEventListener('change', () => {
      if (chk.checked) { ok.removeAttribute('disabled'); ok.style.opacity = ''; ok.style.cursor = ''; }
      else { ok.setAttribute('disabled', ''); ok.style.opacity = '.45'; ok.style.cursor = 'not-allowed'; }
    });
  }
  m.querySelector('#an-disc-ok').onclick = () => {
    if (!reView) {
      const chk = m.querySelector('#an-disc-agree');
      if (!chk || !chk.checked) return;   // sin marcar la casilla, no procede
      try { localStorage.setItem(DISC_KEY, '1'); } catch (_) {}
    }
    cerrar();
  };
}

/* Píldora de wallet + suscripción (arriba a la derecha). Con el contrato: Owner / Free (colaborador) / "N d" + Renew /
   Subscribe. Sin contrato: el lector antiguo. Se vuelve a pintar tras cada pago. */
async function actualizarPildora() {
  const host = document.getElementById('pt-hdr-a'); if (!host) return;
  const wallet = _walletRef;
  if (!wallet) return;
  montarCabecera(host, { wallet, nombre: 'Analysis', raiz: RAIZ, tutorial: 'analysis', como: abrirComoFunciona, suscripcion: estadoSuscripcionCapsula, howInline: true });   // el boton How-it-Works vive junto al buscador (#an-cartbtn); no duplicarlo en la esquina
}
/* Estado de la suscripción para la cápsula de la cinta: días que quedan y botón Renew / Subscribe. */
async function estadoSuscripcionCapsula() {
  const wallet = _walletRef, ethers = _ethersRef;
  let cola = '', boton = '';
  try {
    if (SUB.activo()) {
      const est = await SUB.estadoAcceso(wallet, ethers);
      if (est.tipo === 'owner') cola = 'Owner';
      else if (est.tipo === 'colab') cola = 'Free';
      else if (est.tipo === 'activa') { cola = (est.dias >= 1 ? est.dias + 'd' : '<1d'); boton = 'Renew'; }
      else if (est.tipo === 'vencida') { cola = 'Expired'; boton = 'Subscribe'; }
    } else {
      let dueno = false; try { dueno = await esOwnerAnalisis(wallet, ethers); } catch (_) {}
      if (dueno) cola = 'Owner';
      else { const seg = await segundosAnalisis(wallet, ethers); if (seg > 3650 * 86400) cola = 'Full'; else if (seg > 0) { const d = Math.floor(seg / 86400); cola = d >= 1 ? (d + 'd') : '<1d'; } }
    }
  } catch (_) {}
  if (!cola && !boton) return null;
  return { texto: cola, boton, clase: cola === 'Expired' ? 'off' : '', onBoton: () => abrirServicio(null, null) };
}

export function abrirSelector(origen, wallet, ethers) {
  _walletRef = wallet;   // para el enlace de referido (?ref=<wallet>)
  _ethersRef = ethers;
  SUB.capturarReferido();   // si se llegó con ?ref=0x..., queda guardado para el primer pago
  const prev = document.getElementById('an-sel'); if (prev) prev.remove();

  const ov = document.createElement('div');
  ov.id = 'an-sel';
  ov.style.visibility = 'hidden';

  // ── Cinta (copiada de las secciones aprobadas; Analysis entre Bots y Futures) ──
  const navHTML = NAV.map(([txt, href]) => {
    if (href === null) return `<div class="pt-nav__i"><a class="pt-nav__b lp-on" aria-current="page">${esc(txt)}</a></div>`;
    return `<div class="pt-nav__i"><a class="pt-nav__b" href="${esc(RAIZ + href)}">${esc(txt)}</a></div>`;
  }).join('');
  const colaHTML = `
    <div class="pt-nav__i"><a class="pt-nav__b" href="${RAIZ}signals">Signals</a></div>`;

  const cintaHTML = `
    <header class="pt-hdr">
      <div class="pt-hdr__in">
        <a class="sw-back" id="an-back" href="${RAIZ}" aria-label="Back">${ICO.back}Back</a>
        <a class="pt-logo" href="${RAIZ}" aria-label="DecFreedom"><img src="${LOGO}" alt="DecFreedom" width="150" height="30"></a>
        <nav class="pt-nav" aria-label="Main">${navHTML}${colaHTML}</nav>
        <div class="pt-hdr__a" id="pt-hdr-a"></div>
      </div>
    </header>`;

  // ── Catalogo: buscador + dos chips (Strategies / Indicators). Sin banda negra, sin brand, sin selects. ──
  const catHeadHTML = `
    <div class="an-cat-hd">
      <button class="an-colab" id="an-colab" type="button">${ICO.colab}<span>Referral</span></button>
      <label class="an-search">${ICO.search}<input id="an-q" type="search" autocomplete="off" placeholder="Search for a tool, indicator or strategy..."></label>
      <button class="an-cartbtn" id="an-cartbtn" type="button" aria-label="How it works" title="How it works">${ICO.help}</button>
    </div>`;

  ov.innerHTML = `
    <div class="an-fondo" aria-hidden="true"></div>
    <canvas class="an-chispas" data-n="110" aria-hidden="true"></canvas>
    ${cintaHTML}
    <div class="an-cat">
      <div class="an-cat-in">
        ${catHeadHTML}
        <div class="an-grid" id="an-grid"></div>
        <div class="an-empty" id="an-empty" hidden>No tools match your search.</div>
        <div class="an-foot"><button class="an-disc-link" id="an-disc-link" type="button"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.6-3 7.6-7 9-4-1.4-7-4.4-7-9V6z"/><path d="M12 9v4"/><path d="M12 16.5h.01"/></svg>Disclaimer</button></div>
      </div>
    </div>
    <style>${CSS}</style>`;

  document.body.appendChild(ov);
  requestAnimationFrame(() => { ov.style.visibility = 'visible'; });

  const $ = (sel) => ov.querySelector(sel);

  // Fondo (si existe la imagen; si no, queda el degradado de la casa)
  (function () { const capa = $('.an-fondo'); if (!capa) return; const img = new Image(); img.onload = () => { capa.style.backgroundImage = `url(${FONDO})`; capa.classList.add('con'); }; img.src = FONDO; })();

  // Particulas de la casa
  let particulas = null; try { particulas = brasas($('.an-chispas')); } catch (_) {}
  try { leerBNB(wallet, ethers); } catch (_) {}

  // Píldora de arriba a la derecha: últimos 4 de la wallet + estado de la suscripción (y botón Renew / Subscribe).
  (async () => {
    // Esperar (sin bloquear) a que la reconexión automática de la wallet termine (window.__walletLista).
    for (let i = 0; i < 120 && !window.__walletLista; i++) { await new Promise((r) => setTimeout(r, 100)); }
    actualizarPildora();
  })();

  const grid = $('#an-grid');
  const empty = $('#an-empty');
  const estado = { q: '', cats: new Set() };

  const tarjeta = (h) => {
    const catTxt = CAT_NOMBRE[h.cat] || '';
    const medio = h.img
      ? `<div class="an-img" data-img="${esc(h.img)}"></div>`
      : `<div class="an-img ph ph-${esc(h.cat)}"><span class="an-ph-ini">${esc(h.nombre[0])}</span></div>`;
    return `
      <button class="an-card${h.listo ? '' : ' soon'}" type="button" data-tilt data-id="${esc(h.id)}" data-abre="${esc(h.abre || '')}" data-listo="${h.listo ? '1' : '0'}" title="${esc(h.pitch || h.lema || '')}">
        <div class="an-media">
          ${medio}
          ${h.free ? '<span class="an-spot an-free">Free</span>' : `<span class="an-spot an-premium">${ICO.premium} Premium</span>`}
          ${h.listo ? '' : '<span class="an-soon">Coming soon</span>'}
        </div>
        <div class="an-body">
          <div class="an-nom">${esc(h.nombre)}</div>
          <div class="an-lema">${esc(h.lema)}</div>
          <div class="an-open">${h.listo ? 'Open' : 'Coming soon'}</div>
        </div>
      </button>`;
  };

  const render = () => {
    const q = estado.q.trim().toLowerCase();
    const lista = HERRAMIENTAS.filter((h) => {
      if (estado.cats.size && !estado.cats.has(h.cat)) return false;
      if (q && !((h.nombre + ' ' + h.lema + ' ' + h.desc).toLowerCase().includes(q))) return false;
      return true;
    });
    grid.innerHTML = lista.map(tarjeta).join('');
    empty.hidden = lista.length > 0;
    grid.querySelectorAll('.an-img[data-img]').forEach((el) => {
      const img = new Image();
      img.onload = () => { el.style.backgroundImage = `url(${el.dataset.img})`; el.classList.add('con'); };
      img.src = el.dataset.img;
    });
    wireTilt();
  };

  // Inclinacion 3D (la misma de Shield)
  function wireTilt() {
    grid.querySelectorAll('[data-tilt]').forEach((el) => {
      el.onmousemove = (e) => {
        const r = el.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5;
        const y = (e.clientY - r.top) / r.height - 0.5;
        el.style.transform = 'perspective(650px) rotateY(' + (x * 13) + 'deg) rotateX(' + (-y * 13) + 'deg) translateY(-5px) scale(1.03)';
      };
      el.onmouseleave = () => { el.style.transform = ''; };
    });
  }

  render();

  // ── Interaccion ──
  const cerrar = () => { try { if (particulas) particulas.parar(); } catch (_) {} try { ov.remove(); } catch (_) {} };
  const back = $('#an-back');
  back.onclick = (e) => {
    e.preventDefault();
    if (window.__ANALISIS_PAGINA__) {   // pagina propia: Back SIEMPRE va al inicio (como las demas secciones),
      location.href = new URL('../../', import.meta.url).href;   // no history.back (si venias de Terminal te devolvia alli)
      return;
    }
    cerrar();   // overlay (portada): volvemos a donde estaba el usuario (no recarga)
  };

  const q = $('#an-q');
  q.addEventListener('input', () => { estado.q = q.value || ''; render(); });

  ov.querySelectorAll('.an-chip').forEach((b) => b.onclick = () => {
    const c = b.dataset.cat;
    if (estado.cats.has(c)) estado.cats.delete(c); else estado.cats.add(c);
    b.classList.toggle('on', estado.cats.has(c));
    render();
  });

  grid.addEventListener('click', (e) => {
    const card = e.target.closest('.an-card'); if (!card) return;
    const h = HERRAMIENTAS.find((x) => x.id === card.dataset.id);
    if (h) abrirServicio(h, card);
  });

  const cartBtn = $('#an-cartbtn');
  if (cartBtn) cartBtn.onclick = () => { if (window.lanzarTutorial) window.lanzarTutorial('analysis'); };   // recorrido guiado (resalta cada elemento); funciona en el lobby sin wallet

  const colabBtn = $('#an-colab');
  if (colabBtn) colabBtn.onclick = abrirColaboracion;

  const discLink = $('#an-disc-link');
  if (discLink) discLink.onclick = () => mostrarDisclaimer(true);
  mostrarDisclaimer(false);

  restaurarDesdeHash();   // si venías de un refresco con #<tool>, reabre esa sección
}

/* ── CSS. La CINTA es copia de los cinta.css de las secciones aprobadas
   (reglas #pt...), re-scopeada a #an-sel, con el overflow del nav SOLO en el
   tramo 761-1120 (como en las aprobadas) para que la barra dorada del activo
   NO se recorte. ── */
const CSS = `
#an-sel{position:fixed;inset:0;z-index:40000;height:100dvh;max-height:100dvh;display:flex;flex-direction:column;color:#eaecef;background:#05070a;
  --gold:#E8B84B;--gold-hi:#f4d089;--gold-md:#cf9f2e;--gold-lo:#8f6a1a;--on-gold:#241900;
  --ink:#eaecef;--ink2:#a7b0bb;--ink3:#79838f;--line:#14161b;--line2:#29313b;--surf:#0c0d11;
  --sans:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--mono:"IBM Plex Mono",ui-monospace,Consolas,monospace;--disp:"Chakra Petch",system-ui,sans-serif;
  font-family:var(--sans)}
#an-sel *{box-sizing:border-box}
#an-sel img,#an-sel svg{display:block;max-width:100%}
#an-sel a{color:inherit;text-decoration:none}

/* fondo + particulas (detras de todo) */
#an-sel .an-fondo{position:fixed;inset:0;z-index:0;pointer-events:none;background:#05070a;
  background-image:radial-gradient(1200px 560px at 82% -6%,rgba(232,184,75,.08),transparent 60%),radial-gradient(900px 520px at 8% 2%,rgba(74,163,255,.05),transparent 55%),linear-gradient(180deg,#070a0e,#05070a 62%)}
#an-sel .an-fondo.con::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,7,10,.72),rgba(5,7,10,.9))}
#an-sel .an-chispas{position:fixed;inset:0;z-index:1;width:100%;height:100%;pointer-events:none;display:block}

/* ── CINTA (copia 1:1 de las aprobadas) ── */
#an-sel .pt-hdr{position:relative;z-index:20;flex:0 0 auto;display:flex;align-items:center;height:58px;background:#07090c;border-bottom:1px solid #1a2029}
#an-sel .pt-hdr::before{content:"";position:absolute;inset:0;z-index:0;pointer-events:none;background:url('${BANNER}') center/cover no-repeat;opacity:1}
#an-sel .pt-hdr button{font:inherit;color:inherit;background:none;border:0;cursor:pointer}
#an-sel .pt-hdr__in{position:relative;z-index:2;display:flex;align-items:center;gap:0;width:100%;max-width:none;margin:0 auto;padding:0 14px}
#an-sel a[class$="-back"],button[class$="-back"]{font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif !important;font-weight:600 !important;font-size:13px !important;letter-spacing:0 !important;text-transform:none !important}
  .sw-back{display:inline-flex;align-items:center;gap:6px;height:36px;padding:0 12px 0 9px;border-radius:9px;font-family:var(--sans);font-size:13px;font-weight:600;color:var(--ink2);background:rgba(255,255,255,.05);border:1px solid var(--line2);text-shadow:0 1px 4px rgba(0,0,0,.9);margin-right:26px;white-space:nowrap}
#an-sel .sw-back:hover{border-color:var(--gold-lo);color:var(--gold)}
#an-sel .sw-back svg{width:12px;height:12px}
#an-sel .pt-logo{flex:0 0 auto;display:flex;align-items:center;text-shadow:0 1px 4px rgba(0,0,0,.9)}
#an-sel .pt-logo img{height:40px;width:auto}
#an-sel .pt-nav{display:flex;align-items:center;gap:2px;flex:0 1 auto;margin-left:14px}
#an-sel .pt-nav__i{position:relative}
#an-sel .pt-nav__b{display:flex;align-items:center;gap:5px;font-size:13.5px;font-weight:500;color:var(--ink2);padding:8px 11px;border-radius:8px;white-space:nowrap;text-shadow:0 1px 4px rgba(0,0,0,.9);transition:color .15s,background .15s,transform .08s;cursor:pointer;-webkit-tap-highlight-color:transparent}
#an-sel .pt-nav__b:hover{color:var(--ink);background:rgba(255,255,255,.045)}
#an-sel .pt-nav__b:active{transform:scale(.92);background:rgba(232,184,75,.16);color:var(--gold)}
#an-sel .pt-nav__b svg{width:10px;height:10px;opacity:.55;transition:transform .2s}
#an-sel .pt-nav__i:hover .pt-nav__b svg{transform:rotate(180deg)}
#an-sel .pt-menu{position:absolute;top:calc(100% + 8px);left:0;z-index:300;min-width:200px;padding:7px;background:var(--surf);border:1px solid var(--line2);border-radius:12px;box-shadow:0 20px 44px rgba(0,0,0,.6);opacity:0;visibility:hidden;transform:translateY(-5px);transition:opacity .17s,transform .17s,visibility .17s}
#an-sel .pt-nav__i:hover .pt-menu,#an-sel .pt-nav__i:focus-within .pt-menu{opacity:1;visibility:visible;transform:none}
#an-sel .pt-menu a{display:block;padding:9px 11px;border-radius:8px}
#an-sel .pt-menu a:hover{background:rgba(232,184,75,.07)}
#an-sel .pt-menu b{display:block;font-size:13px;font-weight:600;color:var(--ink)}
#an-sel .pt-hdr__a{display:flex;align-items:center;gap:6px;flex:0 0 auto;margin-left:auto}
#an-sel #pt-hdr-a{min-width:300px;justify-content:flex-end}
@media(max-width:760px){#an-sel #pt-hdr-a{min-width:150px}}
/* SERVICIO ACTIVO (igual que en las aprobadas): dorado + halo + barra inferior */
#an-sel .pt-nav__b.lp-on,#an-sel .pt-nav__b:hover{position:relative;color:#f1cf6a;text-shadow:0 0 16px rgba(232,184,75,.55),0 0 2px rgba(232,184,75,.35),0 1px 4px rgba(0,0,0,.9)}
#an-sel .pt-nav__b.lp-on:hover,#an-sel .pt-nav__b:hover{color:#f6dc8a;background:transparent}
#an-sel .pt-nav__b.lp-on{cursor:default}
#an-sel .pt-nav__b.lp-on::before,#an-sel .pt-nav__b:hover::before{content:"";position:absolute;left:0;right:0;top:calc(50% + 7px);height:22px;pointer-events:none;background:radial-gradient(ellipse 60% 100% at 50% 100%,rgba(232,184,75,.42),rgba(232,184,75,.12) 45%,transparent 72%)}
#an-sel .pt-nav__b.lp-on::after,#an-sel .pt-nav__b:hover::after{content:"";position:absolute;left:2px;right:2px;top:calc(50% + 26px);height:3px;pointer-events:none;border-radius:3px;background:radial-gradient(ellipse 50% 100% at 50% 100%,#fff3c4 0%,#E8B84B 30%,rgba(232,184,75,.55) 60%,transparent 100%)}
/* boton unico wallet+suscripcion */
#an-sel .c-contratos{display:inline-flex;align-items:center;height:36px;padding:0 15px;border:1px solid var(--gold);border-radius:9px;color:var(--gold);background:rgba(232,184,75,.08);font-family:var(--disp);font-weight:700;font-size:12.5px;letter-spacing:.3px;white-space:nowrap;text-shadow:0 1px 4px rgba(0,0,0,.9)}
#an-sel .c-contratos:hover{background:rgba(232,184,75,.16)}

/* ── Catalogo (scroll infinito, sin banda negra) ── */
#an-sel .an-cat{flex:1;min-height:0;overflow-y:auto;scrollbar-width:none;position:relative;z-index:2}
#an-sel .an-cat::-webkit-scrollbar{width:0;height:0;display:none}
#an-sel .an-cat-in{width:100%;max-width:1200px;margin:0 auto;padding:18px clamp(14px,3vw,30px) 40px}
#an-sel .an-cat-hd{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:18px}
#an-sel .an-search{flex:1 1 300px;min-width:0;display:flex;align-items:center;gap:9px;height:42px;padding:0 14px;background:linear-gradient(180deg,#121419,#08090c);border:1px solid #2a333f;border-radius:11px;color:var(--ink3);box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
#an-sel .an-search:focus-within{border-color:var(--gold-lo)}
#an-sel .an-search input{flex:1;min-width:0;background:none;border:0;outline:0;color:#eaecef;font-family:inherit;font-size:14px}
#an-sel .an-search input::placeholder{color:#6d7681}
/* chips = MISMO boton de Terminal (negro con borde; activo = texto/borde dorado, sin relleno) */
#an-sel .an-chip{display:inline-flex;align-items:center;justify-content:center;height:42px;padding:0 18px;border-radius:11px;border:1px solid #2a333f;background:linear-gradient(180deg,#121419,#08090c);color:#b7bdc6;font-family:var(--disp);font-weight:700;font-size:12.5px;letter-spacing:.2px;white-space:nowrap;cursor:pointer;box-shadow:0 3px 0 #030405,inset 0 1px 0 rgba(255,255,255,.06);transition:color .15s,border-color .15s}
#an-sel .an-chip:hover{color:#eaecef;border-color:var(--gold-lo)}
#an-sel .an-chip.on{color:#f1cf6a;border-color:rgba(232,184,75,.55)}
#an-sel .an-chip:active{transform:translateY(2px);box-shadow:0 1px 0 #030405,inset 0 1px 0 rgba(255,255,255,.06)}

/* rejilla 4 col, tarjetas de IGUAL alto y ancho */
#an-sel .an-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;align-items:stretch}
#an-sel .an-card{display:flex;flex-direction:column;text-align:left;font-family:inherit;color:inherit;background:linear-gradient(180deg,#0c0d11,#060709);border:1px solid #15181e;border-radius:16px;overflow:hidden;cursor:pointer;box-shadow:0 10px 30px rgba(0,0,0,.4),inset 0 1px 0 rgba(255,255,255,.04);transform-style:preserve-3d;transition:transform .15s ease,border-color .14s,box-shadow .18s;will-change:transform}
#an-sel .an-card:hover{border-color:var(--gold);box-shadow:0 18px 44px rgba(232,184,75,.14)}
#an-sel .an-card.soon{cursor:default}
#an-sel .an-media{position:relative;width:100%;aspect-ratio:16/9;flex:0 0 auto;border-radius:16px 16px 0 0;overflow:hidden}
#an-sel .an-img{position:absolute;inset:0;background:#0e1319 center/cover no-repeat;border-bottom:1px solid #14161b}
#an-sel .an-img.ph{display:grid;place-items:center}
#an-sel .an-img.ph::after{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.05) 1px,transparent 1px);background-size:20px 20px;opacity:.35}
#an-sel .an-img.ph-indicator{background:radial-gradient(circle at 50% 40%,rgba(46,189,133,.3),rgba(10,14,18,.2))}
#an-sel .an-img.ph-strategy{background:radial-gradient(circle at 50% 40%,rgba(74,163,255,.3),rgba(10,14,18,.2))}
#an-sel .an-ph-ini{position:relative;z-index:1;font-size:44px;font-weight:900;color:rgba(255,255,255,.22)}
#an-sel .an-badge{position:absolute;top:9px;left:9px;z-index:2;font-size:10px;font-weight:800;letter-spacing:.04em;text-transform:uppercase;padding:4px 9px;border-radius:100px;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
#an-sel .an-badge-indicator{color:#5ff0b0;background:rgba(46,189,133,.16);border:1px solid rgba(46,189,133,.4)}
#an-sel .an-badge-analysis{color:#f1cf6a;background:rgba(232,184,75,.16);border:1px solid rgba(232,184,75,.42)}
#an-sel .an-badge-strategy{color:#9cc9ff;background:rgba(74,163,255,.16);border:1px solid rgba(74,163,255,.4)}
#an-sel .an-badge-trading{color:#ffb86b;background:rgba(255,159,67,.16);border:1px solid rgba(255,159,67,.42)}
#an-sel .an-spot{position:absolute;top:9px;right:9px;z-index:2;display:inline-flex;align-items:center;gap:3px;font-size:10px;font-weight:800;letter-spacing:.03em;text-transform:uppercase;color:#cdd5dd;background:rgba(5,7,10,.55);border:1px solid rgba(255,255,255,.14);border-radius:100px;padding:3px 8px;backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
#an-sel .an-spot svg{width:11px;height:11px;color:#2ebd85}
#an-sel .an-free{color:#3ee88a;border-color:rgba(46,232,106,.45);background:rgba(46,232,106,.12)}
#an-sel .an-free svg{color:#3ee88a}
#an-sel .an-premium{color:#2a1d02;border:1px solid rgba(255,255,255,.5);backdrop-filter:none;-webkit-backdrop-filter:none;background:linear-gradient(115deg,#f6d98f 0%,#f0b2de 18%,#bfa6f2 36%,#8ec8ff 54%,#7af0d2 70%,#f6d98f 90%);background-size:260% 100%;animation:an-torna 7s linear infinite;box-shadow:0 2px 12px rgba(150,130,230,.32),0 1px 0 rgba(255,255,255,.55) inset;text-shadow:0 1px 0 rgba(255,255,255,.3)}
#an-sel .an-premium svg{color:#2a1d02}
@keyframes an-torna{0%{background-position:0% 50%}100%{background-position:260% 50%}}
@media (prefers-reduced-motion:reduce){#an-sel .an-premium{animation:none}}
#an-sel .an-soon{position:absolute;top:50%;left:50%;z-index:2;transform:translate(-50%,-50%);font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#cfd6dd;background:rgba(5,7,10,.6);border:1px solid rgba(255,255,255,.16);border-radius:100px;padding:6px 14px}
#an-sel .an-card.soon .an-img{filter:grayscale(.5) brightness(.72)}
/* cuerpo de ALTO FIJO → todas las tarjetas igual */
#an-sel .an-body{display:flex;flex-direction:column;padding:12px 13px 13px;height:112px}
#an-sel .an-nom{font-size:15px;font-weight:800;color:#eaecef;line-height:1.2;margin-bottom:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#an-sel .an-lema{font-size:12px;color:#8b96a3;line-height:1.35;margin-bottom:auto;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
#an-sel .an-open{text-align:center;font-size:12px;font-weight:800;color:var(--gold);border:1px solid rgba(232,184,75,.4);border-radius:10px;padding:8px;background:linear-gradient(180deg,#121419,#08090c);box-shadow:0 2px 0 #030405;margin-top:10px}
#an-sel .an-card:hover .an-open{border-color:rgba(232,184,75,.7)}
#an-sel .an-card.soon .an-open{color:#79838f;border-color:#2b3340;background:rgba(255,255,255,.02);box-shadow:none}
#an-sel .an-open.load{color:var(--ink2);border-color:#2b3340}
#an-sel .an-empty{text-align:center;color:#8b96a3;font-size:14px;padding:50px 0}

/* toast */
#an-sel .an-toast{position:fixed;left:50%;bottom:30px;z-index:40;transform:translateX(-50%) translateY(14px);opacity:0;pointer-events:none;background:rgba(12,16,22,.96);border:1px solid var(--line2);color:#eaecef;font-size:13px;font-weight:600;padding:11px 20px;border-radius:12px;box-shadow:0 14px 40px rgba(0,0,0,.55);transition:opacity .2s,transform .2s}
#an-sel .an-toast.on{opacity:1;transform:translateX(-50%) translateY(0)}

/* ── Responsive (IGUAL que las aprobadas: overflow del nav SOLO 761–1120) ── */
@media(max-width:1340px){#an-sel .pt-nav__b{font-size:12.5px;padding:8px 8px}}
@media(max-width:1200px){#an-sel .pt-nav{margin-left:8px}#an-sel .pt-nav__b{font-size:12px;padding:7px 6px;gap:4px}#an-sel .pt-logo img{width:124px;height:auto}#an-sel .an-grid{grid-template-columns:repeat(3,1fr)}}
@media(max-width:1120px) and (min-width:761px){
  #an-sel .pt-nav{flex:1 1 auto;min-width:0;overflow-x:auto;overflow-y:hidden;scrollbar-width:none;mask-image:linear-gradient(90deg,#000 calc(100% - 22px),transparent)}
  #an-sel .pt-nav::-webkit-scrollbar{display:none}
  #an-sel .pt-hdr__a{flex:0 0 auto}
}
@media(max-width:760px){
  #an-sel .pt-nav{display:none}
  #an-sel .an-grid{grid-template-columns:repeat(2,1fr)}
}
@media(max-width:560px){#an-sel .c-contratos{display:none}}
@media(max-width:480px){#an-sel .an-grid{grid-template-columns:1fr}#an-sel .an-search{flex:1 1 100%}}

/* ── Boton carrito (header) ── */
#an-sel .an-cartbtn{position:relative;width:42px;height:42px;flex:0 0 auto;display:grid;place-items:center;border-radius:11px;border:1px solid #2a333f;background:linear-gradient(180deg,#121419,#08090c);color:#b7bdc6;cursor:pointer;box-shadow:0 3px 0 #030405,inset 0 1px 0 rgba(255,255,255,.06);transition:color .15s,border-color .15s}
#an-sel .an-cartbtn:hover{color:#eaecef;border-color:var(--gold-lo)}
#an-sel .an-cartbtn:active{transform:translateY(2px);box-shadow:0 1px 0 #030405}
#an-sel .an-cartn{position:absolute;top:-6px;right:-6px;min-width:18px;height:18px;padding:0 4px;display:none;place-items:center;border-radius:100px;background:linear-gradient(180deg,#f4d089,#E8B84B 60%,#cf9f2e);color:#241900;font-family:var(--mono);font-size:10.5px;font-weight:800}

/* ── Modales (popup de servicio + carrito) ── */
#an-sel .an-modal{position:fixed;inset:0;z-index:60;display:grid;place-items:center;opacity:0;transition:opacity .18s;padding:20px}
#an-sel .an-modal.on{opacity:1}
#an-sel .an-modal-bg{position:absolute;inset:0;background:rgba(3,5,8,.72);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
#an-sel .an-modal-card{position:relative;z-index:1;width:100%;max-width:720px;max-height:88vh;overflow-y:auto;scrollbar-width:none;background:linear-gradient(180deg,#0c0d11,#060709);border:1px solid #2a333f;border-radius:20px;box-shadow:0 30px 80px rgba(0,0,0,.65),inset 0 1px 0 rgba(255,255,255,.05);transform:translateY(8px) scale(.98);transition:transform .18s}
#an-sel .an-modal-card::-webkit-scrollbar{display:none}
#an-sel .an-modal.on .an-modal-card{transform:none}
#an-sel .an-modal-x{position:absolute;top:12px;right:12px;z-index:3;width:34px;height:34px;display:grid;place-items:center;border-radius:9px;border:1px solid var(--line2);background:rgba(255,255,255,.04);color:var(--ink2);cursor:pointer}
#an-sel .an-modal-x:hover{color:var(--gold);border-color:var(--gold-lo)}
#an-sel .an-srv-grid{display:grid;grid-template-columns:1fr 300px}
#an-sel .an-srv-info{padding:22px 22px 20px;display:flex;flex-direction:column}
#an-sel .an-srv-info .an-badge{position:static;align-self:flex-start;margin-bottom:12px}
#an-sel .an-srv-nom{font-size:21px;font-weight:900;color:#eaecef;margin:0 0 8px}
#an-sel .an-srv-desc{font-size:13.5px;line-height:1.5;color:#c4ccd4;margin:0 0 14px}
#an-sel .an-srv-gen{max-width:520px}
#an-sel .an-srv-msg{margin-top:10px;padding:9px 12px;border-radius:10px;font-size:12.5px;line-height:1.45;text-align:center;color:#bff0cf;background:rgba(46,232,106,.1);border:1px solid rgba(46,232,106,.35)}
#an-sel .an-srv-msg.mal{color:#ffc1c8;background:rgba(255,91,110,.1);border-color:rgba(255,91,110,.4)}
#an-sel .an-srv-msg[hidden]{display:none}
#an-sel .an-pay:disabled{opacity:.6;cursor:wait}
#an-sel .an-srv-acts{display:flex;flex-direction:column;gap:9px;margin-top:auto}
#an-sel .an-pay{display:inline-flex;align-items:center;justify-content:center;height:46px;border-radius:12px;border:1px solid #2a333f;background:linear-gradient(180deg,#121419,#08090c);color:#eaecef;font-family:var(--disp);font-weight:700;font-size:13.5px;cursor:pointer;box-shadow:0 3px 0 #030405;transition:border-color .14s}
#an-sel .an-pay:hover{border-color:var(--gold-lo)}
#an-sel .an-pay:active{transform:translateY(2px);box-shadow:0 1px 0 #030405}
#an-sel .an-pay.gold{border-color:var(--gold-md);background:linear-gradient(180deg,#f4d089,#E8B84B 55%,#cf9f2e);color:#241900;box-shadow:0 3px 0 #8f6a1a}
#an-sel .an-pay.gold:active{box-shadow:0 1px 0 #8f6a1a}
#an-sel .an-cart-add{height:42px;border-radius:12px;border:1px dashed #3a4552;background:transparent;color:var(--ink2);font-family:var(--disp);font-weight:700;font-size:12.5px;cursor:pointer;transition:color .14s,border-color .14s}
#an-sel .an-cart-add:hover{color:#eaecef;border-color:var(--gold-lo)}
#an-sel .an-cart-add.on{color:#5ff0b0;border-color:rgba(46,189,133,.5);border-style:solid}
#an-sel .an-srv-open{margin-top:12px;height:44px;border-radius:12px;border:1px solid rgba(232,184,75,.4);background:rgba(232,184,75,.08);color:var(--gold);font-family:var(--disp);font-weight:800;font-size:13px;cursor:pointer}
#an-sel .an-srv-open:hover{background:rgba(232,184,75,.16)}
#an-sel .an-srv-soon{margin-top:12px;text-align:center;font-size:12px;color:#79838f;padding:11px;border:1px solid #2b3340;border-radius:12px}
#an-sel .an-srv-media{position:relative;min-height:280px;border-left:1px solid #14161b;border-radius:0 20px 20px 0;overflow:hidden}
#an-sel .an-srv-img{position:absolute;inset:0;background:#0e1319 center/cover no-repeat}
#an-sel .an-srv-img.ph{display:grid;place-items:center}
#an-sel .an-srv-img.ph.ph-indicator{background:radial-gradient(circle at 50% 40%,rgba(46,189,133,.3),rgba(10,14,18,.4))}
#an-sel .an-srv-img.ph.ph-strategy{background:radial-gradient(circle at 50% 40%,rgba(74,163,255,.3),rgba(10,14,18,.4))}
#an-sel .an-cart-card{max-width:460px;padding:26px 24px 24px}
#an-sel .an-cart-list{display:flex;flex-direction:column;gap:8px;margin:14px 0}
#an-sel .an-cart-item{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:12px 14px;border:1px solid #15181e;border-radius:12px;background:rgba(255,255,255,.02)}
#an-sel .an-cart-it-n b{display:block;font-size:14px;font-weight:700;color:#eaecef}
#an-sel .an-cart-it-n span{display:block;font-size:11.5px;color:#8b96a3;margin-top:2px}
#an-sel .an-cart-rm{width:30px;height:30px;flex:0 0 auto;display:grid;place-items:center;border-radius:8px;border:1px solid var(--line2);background:transparent;color:#8b96a3;cursor:pointer}
#an-sel .an-cart-rm:hover{color:#f6465d;border-color:rgba(246,70,93,.5)}
#an-sel .an-cart-tot{display:flex;align-items:center;justify-content:space-between;padding:12px 2px;margin-bottom:12px;border-top:1px solid #15181e;font-size:13px;color:#c4ccd4}
#an-sel .an-cart-tot b{color:#eaecef;font-family:var(--mono)}
#an-sel .an-cart-empty{text-align:center;color:#8b96a3;font-size:13.5px;line-height:1.6;padding:24px 10px}
#an-sel .an-srv-hint{margin-top:10px;font-size:11.5px;color:#8b96a3;text-align:center}
#an-sel .an-cart-desc{display:flex;align-items:center;justify-content:center;gap:5px;margin:4px 0 10px;padding:9px;border-radius:10px;background:rgba(46,189,133,.08);border:1px solid rgba(46,189,133,.28);color:#8ef0b0;font-size:12px;font-weight:600}
#an-sel .an-cart-desc b{color:#5ff0b0}
#an-sel .an-cart-tot s{color:#6d7681;font-weight:400;margin-right:2px}
/* boton Collaboration (izquierda del buscador) */
#an-sel .an-colab{display:inline-flex;align-items:center;gap:7px;height:42px;padding:0 15px;flex:0 0 auto;border-radius:11px;border:1px solid #2a333f;background:linear-gradient(180deg,#121419,#08090c);color:#b7bdc6;font-family:var(--disp);font-weight:700;font-size:12.5px;cursor:pointer;box-shadow:0 3px 0 #030405,inset 0 1px 0 rgba(255,255,255,.06);transition:color .15s,border-color .15s}
#an-sel .an-colab:hover{color:var(--gold);border-color:var(--gold-lo)}
#an-sel .an-colab:active{transform:translateY(2px);box-shadow:0 1px 0 #030405}
#an-sel .an-colab svg{color:var(--gold)}
/* modal colaboracion */
#an-sel .an-colab-card{max-width:480px;padding:26px;text-align:center}
#an-sel .an-colab-corona{display:block;width:100%;max-width:300px;height:auto;margin:8px auto 2px;filter:drop-shadow(0 10px 22px rgba(0,0,0,.5))}
#an-sel .an-colab-t{font-size:23px;font-weight:900;color:#eaecef;margin:0 0 8px}
#an-sel .an-colab-title{text-align:center;font-family:'Chakra Petch',system-ui,sans-serif;font-size:19px;color:#E8B84B;margin:4px 0 8px;letter-spacing:.02em}
#an-sel .an-colab-addr{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;color:#d4dae1}
#an-sel .an-colab-sub{text-align:left;font-size:13px;line-height:1.6;color:#c4ccd4;margin:2px 0 12px}
#an-sel .an-colab-earn{text-align:left;margin:0 0 14px;padding:12px 14px;border-radius:13px;border:1px solid rgba(232,184,75,.3);background:linear-gradient(180deg,rgba(232,184,75,.09),rgba(232,184,75,.03))}
#an-sel .an-colab-earn-row{display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12.5px;color:#d4dae1;padding:5px 0}
#an-sel .an-colab-earn-row+.an-colab-earn-row{border-top:1px solid rgba(232,184,75,.14)}
#an-sel .an-colab-earn-row>span b{color:#eaecef;font-weight:700}
#an-sel .an-colab-earn-v{flex:0 0 auto;color:#E8B84B;font-weight:800;font-size:14px;white-space:nowrap}
#an-sel .an-colab-earn-note{margin:8px 0 0;font-size:11.5px;line-height:1.5;color:#9aa7b5}
#an-sel .an-colab-list{text-align:left;margin:0 0 18px;padding:0 0 0 20px;display:flex;flex-direction:column;gap:7px}
#an-sel .an-colab-list li{font-size:12.5px;line-height:1.5;color:#c4ccd4}
#an-sel .an-colab-list li::marker{color:var(--gold)}
#an-sel .an-colab-mailbox{display:flex;align-items:center;gap:8px;margin:2px 0 16px;padding:8px 8px 8px 14px;border:1px solid var(--line2);border-radius:12px;background:rgba(232,184,75,.06)}
#an-sel .an-colab-addr{flex:1;min-width:0;font-family:var(--mono);font-size:13px;font-weight:700;color:var(--gold);text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}
#an-sel .an-colab-copy{flex:0 0 auto;width:36px;height:36px;display:grid;place-items:center;border-radius:9px;border:1px solid var(--line2);background:rgba(255,255,255,.04);color:var(--ink2);cursor:pointer}
#an-sel .an-colab-copy:hover{color:var(--gold);border-color:var(--gold-lo)}
#an-sel .an-colab-copy.ok{color:#5ff0b0;border-color:rgba(46,189,133,.5)}
#an-sel .an-colab-mail{width:100%;text-decoration:none;margin:4px 0 16px}
#an-sel .an-f-lbl{display:block;text-align:left;font-size:12px;font-weight:700;color:#a7b0bb;margin:14px 0 7px}
#an-sel .an-f-lbl span{color:#79838f;font-weight:500}
#an-sel .an-f-seg{display:flex;gap:7px}
#an-sel .an-f-seg button{flex:1;height:40px;border-radius:10px;border:1px solid #2a333f;background:linear-gradient(180deg,#121419,#08090c);color:#b7bdc6;font-family:var(--disp);font-weight:700;font-size:12.5px;cursor:pointer}
#an-sel .an-f-seg button:hover{border-color:var(--gold-lo)}
#an-sel .an-f-seg button.on{color:#f1cf6a;border-color:rgba(232,184,75,.55)}
#an-sel .an-f-in{width:100%;background:#08090c;border:1px solid #2a333f;border-radius:10px;color:#eaecef;font-family:inherit;font-size:13.5px;padding:11px 13px;outline:0}
#an-sel .an-f-in:focus{border-color:var(--gold-lo)}
#an-sel .an-f-in::placeholder{color:#6d7681}
#an-sel .an-f-ta{min-height:88px;resize:vertical;line-height:1.5}
#an-sel .an-colab-nota{text-align:left;font-size:11.5px;line-height:1.5;color:#8b96a3;margin:14px 0 16px}
#an-sel .an-colab-card .an-pay{width:100%}
#an-sel .an-colab-msg{font-size:12.5px;color:#8ef0b0;margin-top:12px;min-height:16px}
@media(max-width:620px){#an-sel .an-colab span{display:none}}
/* precio con BNB en el popup */
#an-sel .an-srv-precio{display:flex;gap:10px;margin-bottom:14px}
#an-sel .an-pp{flex:1;padding:12px;border:1px solid #15181e;border-radius:12px;background:rgba(255,255,255,.02);text-align:center}
#an-sel .an-pp span{display:block;font-size:11px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:#8b96a3;margin-bottom:4px}
#an-sel .an-pp b{display:block;font-size:22px;font-weight:900;color:#eaecef;line-height:1.1}
#an-sel .an-pp i{display:block;font-style:normal;font-family:var(--mono);font-size:11px;color:var(--gold);margin-top:3px}
#an-sel .an-pp.best{position:relative;border-color:rgba(232,184,75,.55);background:rgba(232,184,75,.08)}
#an-sel .an-pp.best b{color:var(--gold-hi,#f4d089)}
#an-sel .an-pp-tag{position:absolute;top:-9px;left:50%;transform:translateX(-50%);white-space:nowrap;font-size:8.5px!important;font-weight:800!important;letter-spacing:.06em!important;color:#241900!important;background:linear-gradient(180deg,#f4d089,#E8B84B 60%,#cf9f2e);border-radius:100px;padding:2px 8px!important;margin:0!important}
#an-sel .an-how-card{max-width:440px;padding:28px 26px 26px;text-align:center}
#an-sel .an-how-ic{width:48px;height:48px;margin:0 auto 12px;display:grid;place-items:center;border-radius:14px;color:var(--gold);background:rgba(232,184,75,.12);border:1px solid rgba(232,184,75,.4)}
#an-sel .an-how-ic svg{width:24px;height:24px}
#an-sel .an-how-h{margin:0 0 12px;font-size:20px;font-weight:800;color:#eaecef}
#an-sel .an-how-p{margin:0 0 14px;font-size:13px;line-height:1.6;color:#c4ccd4;text-align:left}
#an-sel .an-how-colab{width:100%;display:inline-flex;align-items:center;justify-content:center;gap:8px;margin-top:4px}
#an-sel .an-cart-bnb{text-align:right;font-family:var(--mono);font-size:11px;color:var(--gold);margin:-6px 0 12px}
#an-sel .an-pay.off{opacity:.5;cursor:not-allowed}
/* footer disclaimer */
#an-sel .an-foot{text-align:center;padding:22px 0 6px}
/* Botón NEGRO (mismo sistema que los chips de Terminal), no texto subrayado. */
#an-sel .an-disc-link{display:inline-flex;align-items:center;gap:7px;height:40px;padding:0 22px;border-radius:11px;
  border:1px solid #2a333f;background:linear-gradient(180deg,#121419,#08090c);color:#c3cad3;
  font-family:var(--disp);font-weight:700;font-size:12.5px;letter-spacing:.3px;cursor:pointer;
  box-shadow:0 3px 0 #030405,inset 0 1px 0 rgba(255,255,255,.06);transition:color .15s,border-color .15s,transform .05s,box-shadow .05s}
#an-sel .an-disc-link:hover{color:#f1cf6a;border-color:rgba(232,184,75,.55)}
#an-sel .an-disc-link:active{transform:translateY(2px);box-shadow:0 1px 0 #030405,inset 0 1px 0 rgba(255,255,255,.06)}
#an-sel .an-disc-link svg{opacity:.85;flex:0 0 auto}
/* modal disclaimer */
#an-sel .an-disc-card{max-width:600px;padding:0}
#an-sel .an-disc-box{display:flow-root;padding:54px 26px 22px;text-align:left}
#an-sel .an-disc-top{display:none}
#an-sel .an-disc-fl{float:right;width:132px;height:132px;margin:2px 0 8px 20px;shape-outside:margin-box;filter:drop-shadow(0 8px 18px rgba(0,0,0,.5))}
#an-sel .an-disc-box p{font-size:12.8px;line-height:1.65;color:#c4ccd4;margin:0 0 12px}
#an-sel .an-disc-ok{clear:both;width:100%;margin-top:4px}
@media(max-width:620px){
  #an-sel .an-modal{padding:12px}
  #an-sel .an-cat-hd{gap:8px}
  #an-sel .an-search{flex:1 1 100%;order:-1}
  #an-sel .an-chip{flex:1}
  #an-sel .an-srv-grid{grid-template-columns:1fr}
  #an-sel .an-srv-media{min-height:150px;border-left:0;border-bottom:1px solid #14161b;border-radius:20px 20px 0 0;order:-1}
  #an-sel .an-srv-info{padding:18px}
  #an-sel .an-colab-card{padding:0 18px 20px}
  #an-sel .an-colab-corona{max-width:230px}
  #an-sel .an-disc-box{padding:54px 18px 18px;text-align:center}
  #an-sel .an-disc-box p{text-align:left}
  #an-sel .an-disc-fl{display:none}
  #an-sel .an-disc-top{display:block;width:100px;margin:2px auto 12px}
}
@media(max-width:400px){
  #an-sel .an-modal{padding:8px}
  #an-sel .an-srv-precio{gap:7px}
  #an-sel .an-pp b{font-size:19px}
}
`;
