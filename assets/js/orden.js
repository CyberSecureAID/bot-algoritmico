// orden.js — Poner órdenes desde el gráfico
//
// QUÉ HACE
//
// El usuario hace clic derecho (o mantiene pulsado en el móvil) en
// cualquier punto del gráfico y pone una orden a ese precio exacto.
//
//   · Por ENCIMA del precio actual → vender (roja)
//   · Por DEBAJO del precio actual → comprar (verde)
//
// DOS FORMAS DE OPERAR, a elección del usuario:
//
//   ORDEN REAL   — se crea en el contrato con un solo nivel. El
//                  keeper la vigila y la ejecuta sola al llegar el
//                  precio. Consume gas, pero no hay que estar
//                  delante.
//
//   AVISO        — se guarda en el navegador y avisa cuando el
//                  precio llega. No cuesta gas, pero hay que
//                  confirmar a mano.
//
// NO HACE FALTA TOCAR EL CONTRATO
//
// `crearRejilla` con un solo nivel ES una orden limit: espera un
// precio, ejecuta y el keeper la vigila. Se reutiliza lo que ya
// está desplegado y probado, sin riesgo de actualizar el proxy.

const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CLAVE_AVISOS = 'cco-ordenes-aviso';
/* Órdenes REALES puestas desde el gráfico. Antes vivían solo en memoria
   (_puestas), así que la marca desaparecía al cambiar de moneda o
   recargar, aunque el bot siguiera vivo en el contrato. Ahora se guardan
   aquí, igual que los avisos, y se vuelven a pintar al reentrar al activo. */
const CLAVE_ORDENES = 'cco-ordenes-grafico';

/* ══════════════════════════════════════════════════════════════
   EQUIVALENCIAS DE SÍMBOLO

   El gráfico usa los nombres de Binance (BTC, ETH…), pero en BNB
   Chain algunos tokens se llaman distinto: Bitcoin es BTCB,
   Ethereum es ETH envuelto, y así.

   Esto es GENÉRICO: una sola tabla para todas las monedas y todas
   las secciones. No hay nada escrito a medida de ninguna.
   ══════════════════════════════════════════════════════════════ */
const EQUIV = {
  BTC: 'BTCB',        // Bitcoin en BNB Chain es BTCB
  WBTC: 'BTCB',
  WETH: 'ETH',
  WBNB: 'BNB',
  MATIC: 'MATIC',
  POL: 'MATIC'
};

/** Busca la moneda en tokens.js, probando todas las variantes. */
function buscarMoneda(MONEDAS, simb) {
  if (!simb) return null;
  const s = String(simb).toUpperCase();
  /* 1. Tal cual. 2. Por su equivalente en BNB Chain. 3. Por el
     campo `simbolo`, que puede no coincidir con la clave. */
  return MONEDAS[s]
      || (EQUIV[s] && MONEDAS[EQUIV[s]])
      || Object.values(MONEDAS).find((m) => String(m.simbolo).toUpperCase() === s)
      || Object.values(MONEDAS).find((m) => String(m.simbolo).toUpperCase() === EQUIV[s])
      || null;
}

let _tr = null;
try { import('./idioma.js?v=174').then((m) => { _tr = m; }).catch(() => {}); } catch (_) {}
const T = (t) => { try { return _tr ? _tr.t(t) : t; } catch (_) { return t; } };

const fmt = (p) => {
  if (!(p > 0)) return '—';
  if (p >= 10000) return p.toLocaleString('en-US', { maximumFractionDigits: 0 });
  if (p >= 100) return p.toFixed(2);
  if (p >= 1) return p.toFixed(4);
  if (p >= 0.01) return p.toFixed(6);
  return p.toFixed(8);
};

/* ══════════════════════════════════════════════════════════════
   LEDGER COMPARTIDO CON SPOT

   Las operaciones a mercado desde el area de analisis se registran en el MISMO
   almacen que Spot (localStorage sp-spot-v1) usando su motor. Asi aparecen en
   Spot › Positions con su PnL en vivo, sin duplicar logica ni tocar el motor.
   Misma URL ?v que spot.js para compartir la instancia del modulo.
   ══════════════════════════════════════════════════════════════ */
let _spot = null;
try { import(new URL('../../modules/spot/motor.js?v=16', import.meta.url).href).then((m) => { _spot = m; if (_marcadorTick) { try { _marcadorTick(); } catch (_) {} } }).catch(() => {}); } catch (_) {}
/* Flechas de Footprint Pro (verde = comprador/long, roja = vendedor/short) para el icono de la ficha. */
const IMG_FLECHA_UP = new URL('../img/fp-flecha-verde.webp', import.meta.url).href;
const IMG_FLECHA_DN = new URL('../img/fp-flecha-roja.webp', import.meta.url).href;

/* Posiciones cuya visualizacion el usuario OCULTO en la grafica (tocando la X).
   Ocultar no vende: la posicion sigue viva en Spot › Positions. */
const CLAVE_POS_OCULTAS = 'cco-pos-ocultas';
function posOcultas() { try { return JSON.parse(localStorage.getItem(CLAVE_POS_OCULTAS) || '[]'); } catch (_) { return []; } }
function ocultarPos(id) { try { const l = posOcultas(); if (!l.includes(id)) { l.push(id); localStorage.setItem(CLAVE_POS_OCULTAS, JSON.stringify(l.slice(-200))); } } catch (_) {} }

/* ── Marcas de precio en vivo para el PnL de las posiciones del grafico ──
   Se piden a ticker/price (via shim, espejo de datos) SOLO de los simbolos
   que tienen posicion abierta. pintar() lee este cache para el PnL en vivo.
   Vive aqui entero: no se toca ninguno de los 8 modulos de analisis. */
const _marks = {};
let _vigMarcas = null;
let _marcadorTick = null;   // referencia al tick, para dispararlo en cuanto _spot cargue
/* cfg por lienzo: en conectar() se registra para poder convertir y->precio al
   arrastrar un TP/SL (cada modulo trae su propio precioEn, log o lineal). */
const _cfgPorCanvas = new WeakMap();
function arrancarMarcador() {
  if (_vigMarcas) return;
  const tick = async () => {
    try {
      const posis = (_spot && _spot.posiciones) ? _spot.posiciones() : [];
      if (!posis.length) return;
      const simbolos = [...new Set(posis.map((p) => String(p.par || '').toUpperCase() + 'USDT').filter((s) => s.length > 5))];
      for (const s of simbolos) {
        try {
          const r = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${s}`);
          if (!r.ok) continue;
          const j = await r.json();
          const v = Number(j.price);
          if (isFinite(v) && v > 0) _marks[s] = v;
        } catch (_) {}
      }
      revisarTPSL(posis);   // suena la alerta si el precio llego a un TP o SL
    } catch (_) {}
  };
  _marcadorTick = tick;
  tick();                               // ya, por si _spot esta listo
  setTimeout(tick, 800);                // red de seguridad para la carga de _spot
  _vigMarcas = setInterval(tick, 7000);
}
/* ¿El precio actual ya alcanzo el TP o el SL de esta posicion? (modelo manual:
   NO cerramos; solo suena la alerta y se retira ese nivel). Direccion:
   long TP arriba / long SL abajo ; short TP abajo / short SL arriba. */
function cruzaTPSL(p, cual, mark) {
  const nivel = cual === 'tp' ? p.tp : p.sl;
  if (!(nivel > 0) || !(mark > 0)) return false;
  if (p.lado === 'long') return cual === 'tp' ? (mark >= nivel) : (mark <= nivel);
  return cual === 'tp' ? (mark <= nivel) : (mark >= nivel);
}
let _arrastrandoTPSL = false;   // mientras se arrastra un TP/SL no se dispara la alerta
function revisarTPSL(posis) {
  if (!_spot || !_spot.setTPSL || _arrastrandoTPSL) return;
  posis.forEach((p) => {
    const mark = _marks[String(p.par || '').toUpperCase() + 'USDT'] || 0;
    if (!(mark > 0)) return;
    ['tp', 'sl'].forEach((cual) => {
      if (cruzaTPSL(p, cual, mark)) {
        try { sonar({ par: p.par, precio: cual === 'tp' ? p.tp : p.sl, vender: cual === 'sl', tipo: cual }, mark); } catch (_) {}
        try { _spot.setTPSL(p.id, cual === 'tp' ? 0 : (p.tp || 0), cual === 'sl' ? 0 : (p.sl || 0)); } catch (_) {}   // retira el nivel que sono
      }
    });
  });
}
/* Aviso de esquina, UNA sola vez: TP/SL son alertas de sonido, cierre manual. */
function avisoTPSLUnaVez() {
  try { if (localStorage.getItem('cco-tpsl-aviso')) return; localStorage.setItem('cco-tpsl-aviso', '1'); } catch (_) {}
  const t = document.createElement('div');
  t.className = 'od-toast';
  t.innerHTML = `<span class="od-t-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg></span>
    <div><b>TP and SL are sound alerts</b><span>Drag them where you want. Keep the volume up and this tab open in the background; we sound an alert when price hits your level, and you close the trade yourself.</span></div>
    <button type="button" class="od-t-x">✕</button>`;
  document.body.appendChild(t);
  t.querySelector('.od-t-x').onclick = () => t.remove();
  setTimeout(() => { if (t.parentNode) t.remove(); }, 13000);
}
/* Nivel por defecto de un TP/SL nuevo (±1.5%/1% segun lado). */
function defNivelTPSL(p, cual) {
  const e = p.entrada || 0;
  if (p.lado === 'long') return cual === 'tp' ? e * 1.015 : e * 0.99;
  return cual === 'tp' ? e * 0.985 : e * 1.01;
}
function posDe(id) { const l = (_spot && _spot.posiciones) ? _spot.posiciones() : []; return l.find((x) => x.id === id) || null; }
/* Fija TP o SL en la posicion (ledger compartido con Spot). */
function aplicarTPSL(p, cual, px) {
  if (!_spot || !_spot.setTPSL || !(px > 0)) return;
  px = +px;
  try { _spot.setTPSL(p.id, cual === 'tp' ? px : (p.tp || 0), cual === 'sl' ? px : (p.sl || 0)); } catch (_) {}
}
/* Quita (pone a 0) un TP o SL de la posicion. */
function quitarNivelTPSL(posId, cual) {
  const p = posDe(posId); if (!p || !_spot || !_spot.setTPSL) return;
  try { _spot.setTPSL(p.id, cual === 'tp' ? 0 : (p.tp || 0), cual === 'sl' ? 0 : (p.sl || 0)); } catch (_) {}
}
/* Boton/recuadro cuadrado del overlay (hueco para crear, solido para el tirador). */
function botonCuadroOd(g, x, y, w, h, col, txt, hueco) {
  g.save();
  if (hueco) { g.fillStyle = 'rgba(10,14,20,.92)'; redondeadoOd(g, x, y, w, h, 5); g.fill(); g.strokeStyle = col; g.lineWidth = 1.3; redondeadoOd(g, x + .7, y + .7, w - 1.4, h - 1.4, 5); g.stroke(); g.fillStyle = col; }
  else { g.fillStyle = col; redondeadoOd(g, x, y, w, h, 5); g.fill(); g.fillStyle = '#04210f'; }
  g.font = '800 10px ui-monospace,monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(txt, x + w / 2, y + h / 2 + .5);
  g.textBaseline = 'alphabetic'; g.restore();
}
/* Cantidad de moneda con decimales utiles, sin ceros de cola (PnL del short). */
function fmtMoneda(x) {
  if (!isFinite(x)) return '0';
  const a = Math.abs(x);
  const d = a >= 1 ? 4 : (a >= 0.01 ? 6 : 8);
  return String(+x.toFixed(d));
}

/* ══════════════════════════════════════════════════════════════
   ENGANCHAR UN GRÁFICO

   Se llama desde cada herramienta pasándole su lienzo y una
   función que traduzca la posición del ratón a un precio.

     conectar({
       canvas,                  // el lienzo del gráfico
       precioEn: (y) => precio, // qué precio hay a esa altura
       precioActual: () => n,   // el precio de mercado ahora
       par: () => 'BTC',        // qué se está mirando
       simbolo: () => 'BTCUSDT'
     })
   ══════════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════════
   LO QUE HAY PUESTO

   Se junta todo —órdenes y alertas— para que las tres herramientas
   lo pinten igual. Las alertas se leen del almacenamiento, así
   sobreviven a recargar la página.
   ══════════════════════════════════════════════════════════════ */
const _puestas = [];
let _ultimoBotId = 0;                 // de la última orden creada
let _ultimoPar = { base: '', quote: '' };

/* ── Persistencia de las órdenes del gráfico ── */
function leerOrdenesGuardadas() {
  try { return JSON.parse(localStorage.getItem(CLAVE_ORDENES) || '[]'); } catch (_) { return []; }
}
function guardarOrdenGrafico(o) {
  try {
    const l = leerOrdenesGuardadas().filter((x) => x.id !== o.id);
    l.push(o);
    localStorage.setItem(CLAVE_ORDENES, JSON.stringify(l.slice(-60)));
  } catch (_) {}
}
function quitarOrdenGrafico(id) {
  try {
    localStorage.setItem(CLAVE_ORDENES, JSON.stringify(leerOrdenesGuardadas().filter((x) => x.id !== id)));
  } catch (_) {}
}
/* Al cargar el módulo se recuperan las órdenes reales guardadas para que
   se vuelvan a pintar en cuanto se abra su gráfico. */
leerOrdenesGuardadas().forEach((o) => {
  if (!_puestas.some((p) => p.id === o.id)) _puestas.push(o);
});

export function ordenesPuestas() {
  // Se lee SIEMPRE del almacenamiento (no de la lista en memoria): así el
  // contador y la ventana muestran el número real aunque otro módulo haya
  // guardado órdenes en otra instancia. Antes mostraba siempre "1" por eso.
  const guardadas = leerOrdenesGuardadas();
  const idsG = new Set(guardadas.map((x) => x.id));
  const enMemoria = _puestas.filter((x) => x.modo !== 'aviso' && !idsG.has(x.id));
  const alertas = leerAvisos().map((a) => ({ ...a, modo: 'aviso' }));
  return [...guardadas.filter((x) => x.modo !== 'aviso'), ...enMemoria, ...alertas];
}

/** Cancela una alerta o una orden real por su identificador. */
export function cancelar(id) {
  quitarAviso(id);
  quitarOrdenGrafico(id);
  const i = _puestas.findIndex((x) => x.id === id);
  if (i >= 0) _puestas.splice(i, 1);
}

/** Cierra cualquier ficha abierta: al cambiar de moneda o marco. */
export function cerrarFichas() { cerrarTodo(); }

export function conectar(cfg) {
  if (!cfg || !cfg.canvas) return;
  const cv = cfg.canvas;
  try { _cfgPorCanvas.set(cv, cfg); } catch (_) {}   // para y->precio al arrastrar TP/SL
  if (cv.dataset.ordenLista) return;
  cv.dataset.ordenLista = '1';
  estilos();

  /* En escritorio: clic derecho. Tres modos:
     - cfg.capturaDoc === true → listener en DOCUMENT, fase de captura, filtrado a cv.
       Es el más robusto: dispara ANTES que CUALQUIER cosa (lightweight-charts,
       overlays, barra de dibujo) pase lo que pase. Lo usa Confluence, cuyo gráfico
       es lightweight-charts y se comía el evento.
     - cfg.captura === true → captura en el propio cv.
     - por defecto → burbuja en cv (pools, reaction, etc.: idéntico a siempre). */
  if (cfg.capturaDoc === true) {
    document.addEventListener('contextmenu', (e) => {
      if (!(cv === e.target || cv.contains(e.target))) return;   // solo dentro del gráfico
      e.preventDefault();
      abrirMenu(e.clientX, e.clientY, cfg, e);
    }, true);
  } else {
    cv.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      abrirMenu(e.clientX, e.clientY, cfg, e);
    }, cfg.captura === true);
  }

  /* En el móvil no hay clic derecho: se mantiene pulsado medio
     segundo. Si el dedo se mueve, se cancela — es que estaba
     arrastrando el gráfico. */
  let temp = null, x0 = 0, y0 = 0, movido = false;
  cv.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) { clearTimeout(temp); return; }
    const t = e.touches[0];
    x0 = t.clientX; y0 = t.clientY; movido = false;
    clearTimeout(temp);
    temp = setTimeout(() => {
      if (movido) return;
      try { if (navigator.vibrate) navigator.vibrate(18); } catch (_) {}
      abrirMenu(x0, y0, cfg, null);
    }, 500);
  }, { passive: true });

  cv.addEventListener('touchmove', (e) => {
    if (!e.touches.length) return;
    const t = e.touches[0];
    if (Math.abs(t.clientX - x0) > 9 || Math.abs(t.clientY - y0) > 9) {
      movido = true; clearTimeout(temp);
    }
  }, { passive: true });

  cv.addEventListener('touchend', () => clearTimeout(temp), { passive: true });
  cv.addEventListener('touchcancel', () => clearTimeout(temp), { passive: true });

  arrancarVigilante();
  if (cfg.repintar) _repintarOrd = cfg.repintar;   // para refrescar el gráfico al completarse una orden
  arrancarVigilanteOrdenes();
  arrancarMarcador();   // precios en vivo para el PnL de las posiciones en la grafica
}

/* Abre la ficha de Set Position directamente, sin pasar por el menu verde/rojo.
   Lo usa Spot: conserva SU menu de clic derecho (Copy price / Set alert / Set
   position) y, al tocar Set position, llama aqui con su propio cfg. Asi la ficha
   (y toda la logica multimoneda) es la MISMA que en analisis. */
export function establecerPosicion(cfg, precio, vender, cx, cy) {
  if (!cfg) return;
  estilos();                       // Spot no pasa por conectar(): hay que inyectar el CSS de la ficha aqui
  const act = (cfg.precioActual && cfg.precioActual()) || 0;
  const px = (precio > 0) ? precio : act;
  if (!(px > 0)) return;
  const v = (typeof vender === 'boolean') ? vender : (px > act);
  abrirFicha(cx != null ? cx : (window.innerWidth / 2), cy != null ? cy : (window.innerHeight / 2), cfg, px, v);
}

/* ══════════════════════════════════════════════════════════════
   EL MENÚ — primer paso
   ══════════════════════════════════════════════════════════════ */
function abrirMenu(cx, cy, cfg, ev) {
  cerrarTodo();
  const cv = cfg.canvas;
  const r = cv.getBoundingClientRect();
  const y = cy - r.top;
  const precio = cfg.precioEn(y);
  const actual = cfg.precioActual();
  /* Si el gráfico aún no tiene datos, se dice en vez de no hacer
     nada: el usuario pensaba que el clic derecho estaba roto. */
  if (!(precio > 0) || !(actual > 0)) {
    const t = document.createElement('div');
    t.className = 'od-toast';
    t.innerHTML = `<span class="od-t-ic">◔</span>
      <div><b>${esc(T('Un momento'))}</b>
      <span>${esc(T('El gráfico todavía se está cargando. Inténtalo en unos segundos.'))}</span></div>
      <button type="button" class="od-t-x">✕</button>`;
    document.body.appendChild(t);
    t.querySelector('.od-t-x').onclick = () => t.remove();
    setTimeout(() => { if (t.parentNode) t.remove(); }, 4000);
    return;
  }

  /* Encima del precio actual = vender. Debajo = comprar. */
  const vender = precio > actual;
  const dist = ((precio - actual) / actual) * 100;

  const d = document.createElement('div');
  d.className = 'od-menu ' + (vender ? 'vender' : 'comprar');
  d.innerHTML = `
    <div class="od-m-cab">
      <span class="od-m-ic">${vender ? '▼' : '▲'}</span>
      <div class="od-m-tx">
        <b>${esc(T(vender ? 'Vender aquí' : 'Comprar aquí'))}</b>
        <span>${fmt(precio)}</span>
      </div>
      <!-- El porcentaje es lo que el usuario busca al hacer clic:
           va grande y arriba a la derecha. -->
      <div class="od-m-pct">
        <b>${dist >= 0 ? '+' : ''}${dist.toFixed(1)}%</b>
        <span>${esc(T(vender ? 'Ganancia' : 'Descuento'))}</span>
      </div>
    </div>
    <div class="od-m-acc">
      <button class="od-m-b" type="button">${esc(T('Establecer posición'))}</button>
      <button class="od-m-alert" type="button" title="${esc(T('Pon una alerta de precio en este nivel'))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg><span>${esc(T('Alerta'))}</span></button>
    </div>`;
  document.body.appendChild(d);
  colocar(d, cx, cy);

  d.querySelector('.od-m-b').onclick = (e) => {
    e.stopPropagation();
    d.remove();
    abrirFicha(cx, cy, cfg, precio, vender);
  };
  /* Alerta de precio en UN clic: crea el MISMO aviso que la ficha en modo
     "Solo avisarme" (sin pasos ni gas). El vigilante que ya está en marcha
     lo recoge y pintar() lo dibuja en dorado sobre el mapa. Real, no
     provisional. El contrato/Cloudflare no interviene en una alerta. */
  d.querySelector('.od-m-alert').onclick = (e) => {
    e.stopPropagation();
    guardarAviso({
      par: cfg.par ? cfg.par() : '',
      simbolo: cfg.simbolo ? cfg.simbolo() : '',
      precio, cant: 0, vender, sl: 0, cuando: Date.now()
    });
    d.remove();
    if (cfg.repintar) cfg.repintar();
    toastAlerta(vender, precio);
  };
  d.addEventListener('click', (e) => e.stopPropagation());
  setTimeout(() => document.addEventListener('click', cerrarTodo, { once: true }), 10);
}

/* ══════════════════════════════════════════════════════════════
   LA FICHA — cantidad, modo y confirmación
   ══════════════════════════════════════════════════════════════ */
function abrirFicha(cx, cy, cfg, precio, vender) {
  cerrarTodo();
  const par = cfg.par ? cfg.par() : '';
  let actual = (cfg.precioActual && cfg.precioActual()) || precio;

  /* Modo por defecto segun DONDE se hizo clic derecho:
     - Clic en un precio ALEJADO del actual  -> LIMIT en ese precio (el usuario marco un nivel).
     - Clic en el precio actual (o muy cerca) -> MARKET (abre a precio de ahora).
     Umbral relativo (0.15%) para que valga igual en monedas caras y baratas. */
  // Solo MARKET (diciembre 2026: las ordenes limite se retiraron de la plataforma; un nivel alejado
  // se marca con el boton de ALERTA del menu, no con una orden pendiente).
  const modoInicial = 'market';

  const d = document.createElement('div');
  d.className = 'od-ficha ' + (vender ? 'vender' : 'comprar');
  d.innerHTML = `
    <button class="od-x" type="button" aria-label="Close">✕</button>

    <div class="od-cab">
      <span class="od-ic"><img class="od-ic-img" src="${vender ? IMG_FLECHA_DN : IMG_FLECHA_UP}" alt="" draggable="false"></span>
      <div class="od-tit">
        <b>${vender ? 'Short' : 'Long'}</b>
        <span class="od-coin">${esc(par)}</span>
        <span class="od-sub-px">Market</span>
      </div>
      <!-- Cuanto tienes para operar: la moneda de la grafica al vender (short), USDT
           al comprar (long). Si no tienes, aqui aparece el boton de Swap. -->
      <div class="od-pct-grande" id="od-disp">
        <b class="od-disp-val">—</b>
        <span>${esc(vender ? par : 'USDT')} available</span>
      </div>
    </div>

    <div class="od-side">
      <button class="od-side-b long ${vender ? '' : 'on'}" type="button" data-lado="long">Long<small>buy</small></button>
      <button class="od-side-b short ${vender ? 'on' : ''}" type="button" data-lado="short">Short<small>sell</small></button>
    </div>

    <!-- Solo Market (a mercado, ahora). Las ordenes limite se retiraron. -->
    <div class="od-modo">
      <button class="od-modo-b on" type="button" data-modo="market">Market</button>
    </div>

    <div class="od-campo od-cantidad">
      <label>Amount</label>
      <div class="od-inp-fila">
        <input class="od-inp" id="od-cant" type="text" inputmode="decimal" placeholder="0.00" autocomplete="off">
        <span class="od-unidad">${esc(vender ? par : 'USDT')}</span>
      </div>
      <input class="od-rango" id="od-rango" type="range" min="0" max="100" value="0" step="1">
      <div class="od-pcts">
        ${[25, 50, 75, 100].map((p) => `<button class="od-pct" type="button" data-pct="${p}">${p === 100 ? 'Max' : p + '%'}</button>`).join('')}
      </div>
      <div class="od-saldo">${esc(T('Leyendo tu saldo…'))}</div>
    </div>

    <div class="od-resumen" id="od-res"></div>

    <button class="od-confirmar" id="od-ok" type="button" disabled>${vender ? 'Sell' : 'Buy'}</button>
    <div class="od-aviso">Manual trade, at your own risk. Not financial advice.</div>`;

  document.body.appendChild(d);
  colocar(d, cx, cy, true);
  d.addEventListener('click', (e) => e.stopPropagation());

  /* Si el usuario la arrastra, se respeta su posicion y no se recoloca sola. */
  let movida = false;

  /* Si la ficha crece (al escribir aparece el resumen), se recoloca
     para que el botón nunca quede fuera de la pantalla. Salvo que el
     usuario ya la haya movido a mano. */
  try {
    const vigilante = new ResizeObserver(() => { if (!movida) colocar(d, cx, cy, true); });
    vigilante.observe(d);
    d._obs = vigilante;
  } catch (_) {}

  const inp = $('od-cant'), rango = $('od-rango'), ok = $('od-ok'), res = $('od-res');

  /* Cifras legibles: nunca por encima del saldo y con los decimales
     justos. Antes salían ocho decimales y cantidades imposibles. */
  function recorta(v) {
    const x = saldo > 0 ? Math.min(v, saldo) : v;
    if (x >= 1000) return x.toFixed(2);
    if (x >= 1) return x.toFixed(4);
    if (x >= 0.0001) return x.toFixed(6);
    return x.toFixed(8);
  }
  let saldo = 0;
  let _tokens = null;

  /* Cantidad legible y sin ceros de relleno para el disponible de arriba. */
  const fmtCant = (x) => {
    if (!(x > 0)) return '0';
    const s = x >= 1000 ? x.toFixed(2) : x >= 1 ? x.toFixed(4) : x.toFixed(6);
    return s.replace(/\.?0+$/, '');
  };
  /* El disponible va grande y en verde arriba a la derecha: la moneda de la
     grafica si es short, USDT si es long. Es lo que puedes meter en la posicion. */
  function pintarDisponible() {
    const el = d.querySelector('.od-disp-val');
    if (el) el.textContent = fmtCant(saldo);
  }
  /* ── INTERPRETACION DE FONDOS (sistema avanzado) ──
     No se mira solo el saldo de la moneda de la grafica. Se leen TODOS los fondos del
     usuario (BNB, USDT y la moneda) y se convierten EN VIVO al poder de compra en la
     unidad que toca: la moneda de la grafica si es short, USDT si es long. Asi el
     usuario nunca ve "no tienes X": ve cuanto puede operar, aunque solo tenga BNB. La
     conversion real (BNB -> USDT / moneda) ocurre al abrir, via el contrato de spot. */
  let _bal = null;   // saldos crudos, para recomputar el poder cuando cambia el precio
  async function leerPoder() {
    const tk = await import('./tokens.js?v=125');
    const gb = await import('./gridbot.js?v=209');
    const w = await import('./wallet.js?v=130');
    let cuenta = (w.cuentaActual && w.cuentaActual()) || null;
    if (!cuenta && window.ethereum) { try { const cs = await window.ethereum.request({ method: 'eth_accounts' }); if (cs && cs.length) cuenta = cs[0]; } catch (_) {} }
    if (!cuenta) return { conectado: false };
    const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
    const leer = async (simb) => {
      const mon = buscarMoneda(tk.MONEDAS, simb); if (!mon) return 0;
      try { const bruto = await gb.saldoParaMostrar(mon.address || WBNB, cuenta); const v = Number(bruto) / Math.pow(10, mon.decimals ?? 18); return isFinite(v) ? v : 0; } catch (_) { return 0; }
    };
    const [bnb, usdt, moneda] = await Promise.all([leer('BNB'), leer('USDT'), leer(par)]);
    let bnbPx = (par === 'BNB') ? ((cfg.precioActual && cfg.precioActual()) || actual || 0) : 0;
    if (!bnbPx) { try { const r = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=BNBUSDT'); const j = await r.json(); bnbPx = Number(j.price) || 0; } catch (_) {} }
    _bal = { bnb, usdt, moneda, bnbPx };
    return { conectado: true };
  }
  /* Poder de compra en la unidad actual, recalculado con el precio en vivo. */
  function recomputarPoder() {
    if (!_bal) return;
    const coinPx = (cfg.precioActual && cfg.precioActual()) || actual || 0;
    const bnbUtil = Math.max(0, _bal.bnb - 0.0015);                    // se reserva algo de BNB para el gas
    const bnbUsd = bnbUtil * _bal.bnbPx;
    // Valor total operable en USD, SIN duplicar: si la grafica es BNB o USDT, esa
    // moneda ya esta contada en bnbUsd / usdt y no se vuelve a sumar.
    const totalUsd = bnbUsd + _bal.usdt + ((par === 'BNB' || par === 'USDT') ? 0 : _bal.moneda * coinPx);
    // Lo que YA tienes en la propia moneda de la grafica (en USD).
    const yaEnMoneda = (par === 'BNB') ? bnbUsd : (par === 'USDT') ? _bal.usdt : _bal.moneda * coinPx;
    if (vender) {
      // SHORT: vendes la moneda de la grafica. Puedes convertir TODO tu portafolio a
      // esa moneda y venderlo (incluido lo que ya tienes en ella). Disponible = total / precio.
      saldo = coinPx > 0 ? totalUsd / coinPx : 0;
    } else {
      // LONG: compras la moneda de la grafica. NO tiene sentido comprarla con lo que YA
      // tienes en esa misma moneda (seria convertirla a si misma). Disponible = total menos
      // lo que ya tienes en ella. Ej.: 50 en BNB + 50 en USDT, comprar BNB -> 50, no 100.
      saldo = Math.max(0, totalUsd - yaEnMoneda);
    }
    if (!isFinite(saldo) || saldo < 0) saldo = 0;
    pintarDisponible();
  }

  /* Lee los fondos una vez y pinta el poder de compra convertido a la unidad actual. */
  (async () => {
    try {
      const r = await leerPoder();
      const et = d.querySelector('.od-saldo');
      if (!r.conectado) {
        saldo = 0; pintarDisponible();
        if (et) { et.className = 'od-saldo'; et.textContent = T('Conecta tu wallet para operar.'); }
        return;
      }
      recomputarPoder();
      if (et) { et.className = 'od-saldo'; et.textContent = ''; }
    } catch (er) {
      const et = d.querySelector('.od-saldo');
      if (et) { et.className = 'od-saldo alerta'; et.textContent = T('No hemos podido leer tu saldo ahora mismo. Puedes continuar: se comprobará al firmar.'); }
      console.warn('[CCO] poder:', er);
    }
  })();

  /** Cuando no hay con qué operar, se dice y se bloquea. */
  /* Sin saldo real (o wallet sin conectar) NO se bloquea: la posicion se registra
     igual como visualizacion/registro hasta que exista el contrato de spot. Solo
     se informa. La ejecucion real on-chain validara al firmar cuando se conecte. */
  function sinSaldo(motivo) {
    const et = d.querySelector('.od-saldo');
    if (et) { et.className = 'od-saldo alerta'; et.textContent = motivo; }
  }

  let modo = modoInicial;
  // Precio de entrada: a mercado usa el precio de AHORA; limit usa el nivel marcado.
  const entryPx = () => (modo === 'limit' && precio > 0) ? precio : actual;
  const refrescar = () => {
    let cant = parseFloat(String(inp.value).replace(',', '.')) || 0;
    /* Nunca por encima de lo que hay (si se pudo leer el saldo). */
    if (saldo > 0 && cant > saldo) { cant = saldo; inp.value = recorta(saldo); }
    ok.disabled = !(cant > 0);
    ok.textContent = modo === 'limit' ? (vender ? 'Place limit sell' : 'Place limit buy') : (vender ? 'Sell' : 'Buy');
    // Encabezado: Market no muestra precio (abre a precio actual); Limit muestra el nivel marcado.
    const sub = d.querySelector('.od-sub-px'); if (sub) sub.textContent = modo === 'limit' ? fmt(entryPx()) : 'Market';
    if (cant > 0) {
      const px = entryPx();
      const total = vender ? cant * px : cant / px;
      const l1 = modo === 'limit'
        ? `<div class="od-r-fila"><span>Limit · opens at</span><b>${fmt(px)}</b></div>`
        : `<div class="od-r-fila"><span>Opens at market</span><b>≈ ${fmt(px)}</b></div>`;
      res.innerHTML = l1 + `
        <div class="od-r-fila"><span>${vender ? 'You receive' : 'You buy'}</span><b>${
          vender ? fmt(total) + ' USDT' : total.toFixed(6) + ' ' + esc(par)}</b></div>`;
      res.classList.add('lleno');
    } else { res.innerHTML = ''; res.classList.remove('lleno'); }
  };

  inp.addEventListener('input', () => {
    // Solo números y un punto decimal
    inp.value = inp.value.replace(/[^0-9.,]/g, '').replace(',', '.');
    refrescar();
  });
  rango.addEventListener('input', () => {
    if (saldo > 0) { inp.value = recorta(saldo * (rango.value / 100)); refrescar(); }
  });


  d.querySelectorAll('[data-pct]').forEach((b) => b.onclick = () => {
    rango.value = b.dataset.pct;
    if (saldo > 0) { inp.value = recorta(saldo * (b.dataset.pct / 100)); refrescar(); }
    else { /* Sin saldo leído, el porcentaje no puede calcularse */ }
    d.querySelectorAll('[data-pct]').forEach((x) => x.classList.toggle('on', x === b));
  });
  /* Lado (Long/Short) estilo Spot. A mercado el lado solo cambia la unidad y las
     etiquetas; reabrimos la ficha para el otro lado y asi el saldo se relee solo. */
  d.querySelectorAll('[data-lado]').forEach((b) => b.onclick = () => {
    const quiereVender = b.dataset.lado === 'short';
    if (quiereVender === vender) return;
    d.remove();
    abrirFicha(cx, cy, cfg, precio, quiereVender);
  });
  /* Market / Limit. Market: a mercado (precio de ahora). Limit: orden pendiente en el
     nivel marcado al hacer clic derecho. Solo cambia el precio de entrada y el registro. */
  d.querySelectorAll('[data-modo]').forEach((b) => b.onclick = () => {
    modo = b.dataset.modo;
    d.querySelectorAll('[data-modo]').forEach((x) => x.classList.toggle('on', x === b));
    refrescar();
  });
  /* [CORREGIDO] La X no cerraba porque el clic se paraba antes de
     llegar. Ahora cierra su propia ficha directamente. */
  const cerrarEsta = (ev) => {
    if (ev) { ev.stopPropagation(); ev.preventDefault(); }
    d.remove();
  };
  const btnX = d.querySelector('.od-x');
  btnX.addEventListener('click', cerrarEsta, true);
  btnX.addEventListener('pointerdown', (ev) => ev.stopPropagation(), true);
  btnX.addEventListener('touchend', cerrarEsta, true);
  /* Y si se cambia de moneda o de marco, la ficha se va sola: no
     tiene sentido dejar una orden de BTC abierta mirando BNB. */
  d._cerrar = cerrarEsta;

  ok.onclick = async () => {
    const cant = parseFloat(String(inp.value).replace(',', '.')) || 0;
    if (!(cant > 0)) return;
    ok.disabled = true;
    // Modo "real": si el host (p.ej. Spot) coloca por su propio sistema on-chain, delega en él
    // y la ficha NO hace su colocación local/gráfica (evita doble orden). La ficha solo recogió
    // monto, lado y modo con su barra de capital. El feedback lo da el host (toasts + wallet).
    if (cfg.colocar) {
      const mk = (cfg.precioActual && cfg.precioActual()) || precio;
      try { cfg.colocar({ precio: (modo === 'limit' ? precio : mk), cant, vender, modo, lado: vender ? 'short' : 'long' }); } catch (_) {}
      if (d._cerrar) d._cerrar();
      return;
    }
    try {
      if (modo === 'limit') {
        // ORDEN LIMIT: pendiente en el precio marcado. Se guarda SIN botId, asi el
        // vigilante on-chain la IGNORA (sincronizarOrdenes salta las que no tienen
        // botId) y solo se dibuja en la grafica. La ejecucion al tocar el precio se
        // conectara con el contrato de spot. Cero accion on-chain por ahora.
        const simb = cfg.simbolo ? cfg.simbolo() : '';
        guardarOrdenGrafico({ id: 'sp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), par, simbolo: simb, precio, cant, vender, modo: 'limit', fuente: 'spot', cuando: Date.now() });
        if (cfg.repintar) cfg.repintar();
        if (cfg.alPoner) cfg.alPoner({ precio, cant, vender, modo: 'limit', lado: vender ? 'short' : 'long' });
        exito(d, vender ? 'Limit sell placed' : 'Limit buy placed',
          `Pending at ${fmt(precio)}. It opens when the price reaches it.`);
        return;
      }
      /* A MERCADO: se registra la posicion en el MISMO ledger que Spot
         (sp-spot-v1) via su motor. Aparece en Spot › Positions con su PnL en
         vivo, y en la grafica de analisis como una linea limpia de tu entrada.
         No usa rejilla, keeper ni Cloudflare: la ejecucion real on-chain se
         conectara con el contrato de spot que crearemos despues. */
      const lado = vender ? 'short' : 'long';
      const mark = (cfg.precioActual ? cfg.precioActual() : 0) || precio;
      const amountUsdt = vender ? cant * mark : cant;   // long: USDT; short: cantidad de moneda · precio
      const simb = cfg.simbolo ? cfg.simbolo() : '';
      let pos = null;

      /* ON CHAIN por el MISMO contrato de Spot (SpotDF): las posiciones abiertas desde Analisis las
         administra Spot y se ven en Spot › Positions. El contrato convierte lo que tengas (USDT o BNB)
         y abre el long o el short sobre la moneda de la grafica. Sin wallet, o si la moneda no tiene
         pool on chain, se registra como vista previa local (lo de siempre). */
      const real = await abrirRealSpot({ par, simb, lado, amountUsdt, mark, ok });
      if (real && real.ok) {
        pos = real.pos;
        notificarPosicion(lado, par, mark, cant, vender, true);
        if (cfg.repintar) cfg.repintar();
        if (cfg.alPoner) cfg.alPoner({ precio: mark, cant, vender, modo: 'market', lado, pos });
        exito(d, vender ? 'Short sent' : 'Long sent',
          `Sent on-chain at market ≈ ${fmt(mark)}. Confirming… follow it live in Spot › Positions.`);
        return;
      }
      if (real && real.error) { ok.disabled = false; ok.textContent = vender ? 'Sell at market' : 'Buy at market'; fallo(d, real.error); return; }

      try { if (_spot && _spot.abrirMercado) { const r = _spot.abrirMercado(par, par, lado, amountUsdt, mark); if (r && r.ok) pos = r.pos; } } catch (_) {}
      notificarPosicion(lado, par, mark, cant, vender, false);
      if (cfg.repintar) cfg.repintar();
      if (cfg.alPoner) cfg.alPoner({ precio: mark, cant, vender, modo: 'market', lado, pos });
      exito(d, vender ? 'Short opened' : 'Long opened',
        `Opened at market ≈ ${fmt(mark)} (local preview: ${real && real.motivo ? real.motivo : 'no wallet'}). Follow it in Spot › Positions.`);
    } catch (er) {
      ok.disabled = false;
      ok.textContent = vender ? 'Sell at market' : 'Buy at market';
      const m = String((er && (er.reason || er.shortMessage || er.message)) || er);
      console.warn('[CCO] orden:', er);
      fallo(d, m.slice(0, 160));
    }
  };

  /* El precio de mercado tiene que coincidir con el de la grafica en todo momento:
     antes se congelaba al abrir la ficha y quedaba desfasado (588 cuando el precio
     ya era 587.9). Se refresca en vivo y se recalcula el resumen. Se corta solo
     cuando la ficha se cierra. */
  const _pxInt = setInterval(() => {
    if (!document.body.contains(d)) { clearInterval(_pxInt); return; }
    const p = cfg.precioActual ? cfg.precioActual() : 0;
    if (p > 0 && p !== actual) {
      actual = p;
      refrescar();         // refrescar pone el encabezado (Market o el precio limit) y el resumen
      recomputarPoder();   // el poder de compra convertido sigue vivo con el precio
    }
  }, 1000);

  /* Estado inicial del modo: si abrio en Limit (clic en un nivel), marca el toggle
     y sincroniza encabezado/boton/resumen. En Market el template ya es coherente. */
  if (modo === 'limit') {
    d.querySelectorAll('[data-modo]').forEach((x) => x.classList.toggle('on', x.dataset.modo === 'limit'));
  }
  refrescar();

  /* ── Arrastrar la ficha ──
     Se agarra por el encabezado (zona limpia, sin botones ni campos) y se mueve a gusto,
     para ponerla donde no tape lo que el usuario quiere ver. Al moverla se desactiva la
     recolocacion automatica. Funciona con raton y con el dedo (pointer events). */
  const cab = d.querySelector('.od-cab');
  if (cab) {
    cab.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0) return;
      if (e.target.closest('button, input, a, select, .od-x')) return;   // no robar el clic a un control
      const r = d.getBoundingClientRect();
      const ox = e.clientX - r.left, oy = e.clientY - r.top;
      const x0 = e.clientX, y0 = e.clientY;
      let arrastrando = false;
      const mover = (ev) => {
        if (!arrastrando && (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0)) < 3) return;
        arrastrando = true; movida = true;
        if (ev.cancelable) ev.preventDefault();
        const w = d.offsetWidth, h = d.offsetHeight, m = 6;
        let nx = ev.clientX - ox, ny = ev.clientY - oy;
        nx = Math.max(m, Math.min(nx, window.innerWidth - w - m));
        ny = Math.max(m, Math.min(ny, window.innerHeight - h - m));
        d.style.left = nx + 'px'; d.style.top = ny + 'px';
      };
      const soltar = () => {
        document.removeEventListener('pointermove', mover);
        document.removeEventListener('pointerup', soltar);
        document.removeEventListener('pointercancel', soltar);
      };
      document.addEventListener('pointermove', mover);
      document.addEventListener('pointerup', soltar);
      document.addEventListener('pointercancel', soltar);
    });
  }

  setTimeout(() => { try { inp.focus(); } catch (_) {} }, 80);
}

/* ══════════════════════════════════════════════════════════════
   PONER LA ORDEN EN EL CONTRATO

   Una rejilla de UN SOLO NIVEL es exactamente una orden limit: el
   keeper la vigila y la ejecuta al llegar el precio. Se reutiliza
   lo que ya está desplegado.
   ══════════════════════════════════════════════════════════════ */
async function ponerOrdenReal({ cfg, precio, cant, vender, sl, alPaso }) {
  const gb = await import('./gridbot.js?v=209');
  const tk = await import('./tokens.js?v=125');
  const w  = await import('./wallet.js?v=130');

  /* ══════════════════════════════════════════════════════════
     [REESCRITO] Antes se montaba la configuración a mano y la
     transacción fallaba siempre.

     El motivo: crear una orden en el contrato necesita CUATRO
     pasos, y solo se hacía el último.

       1. Suscripción activa
       2. Envolver BNB a WBNB si se va a vender BNB
       3. APROBAR el token — sin esto la transacción revierte
       4. Crear la orden

     Ahora se usa la misma maquinaria que los bots que ya
     funcionan: `construirConfigCashOut` para vender (que es
     literalmente una orden limit de venta) y `construirConfigDCA`
     para comprar. Nada montado a mano.
     ══════════════════════════════════════════════════════════ */
  const par = cfg.par ? cfg.par() : '';
  const base = buscarMoneda(tk.MONEDAS, par);
  const quote = tk.MONEDAS.USDT;
  if (!base) throw new Error(T('Esta moneda no se puede operar todavía desde aquí.'));

  const cuenta = (w.cuentaActual && w.cuentaActual()) || null;
  if (!cuenta) throw new Error(T('Conecta tu wallet para poder operar.'));

  const WBNB = '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c';
  const dirBase = base.address || WBNB;
  const decBase = base.decimals ?? 18;
  const decQuote = quote.decimals ?? 18;
  const paso = (t) => { if (alPaso) alPaso(t); };

  /* ── 1. Suscripción y gas: sin esto la orden nace muerta ── */
  paso(T('Comprobando tu suscripción…'));
  const activo = await gb.estaActivo(cuenta).catch(() => false);
  if (!activo) {
    throw new Error(T('Necesitas la suscripción activa para poner órdenes. Actívala desde tu perfil.'));
  }
  const gas = await gb.gasSaldo(cuenta).catch(() => 0n);
  if (!gas || gas <= 0n) {
    throw new Error(T('Necesitas gas para que el bot ejecute la orden. Añádelo desde tu perfil.'));
  }

  const p = {
    base: dirBase, quote: quote.address,
    decBase, decQuote,
    slippageBps: 50
  };

  if (vender) {
    /* ── VENDER: es un Cash Out de un solo objetivo ──
       El contrato exige que el objetivo esté por encima del precio
       actual. Se comprueba antes de firmar nada. */
    const ahora = cfg.precioActual ? cfg.precioActual() : 0;
    if (ahora > 0 && precio <= ahora) {
      throw new Error(T('Para vender, el precio tiene que estar por encima del actual.'));
    }
    paso(T('Preparando la orden con el precio real…'));
    const conf = await gb.construirConfigCashOut({
      ...p,
      cantidadBase: cant,
      targetPrice: precio
    });
    conf.botId = Date.now();
    _ultimoBotId = conf.botId;
    _ultimoPar = { base: dirBase, quote: quote.address };

    /* ── 2. Si se vende BNB, hay que envolverlo primero ── */
    if (gb.esBNB(dirBase)) {
      const wb = await gb.balanceToken(dirBase, cuenta);
      const wbH = Number(gb.fmt(wb, decBase));
      if (cant > wbH + 1e-12) {
        paso(T('Convirtiendo tu BNB a WBNB… firma en tu wallet.'));
        await gb.envolverBNB(unidades(gb, (cant - wbH) * 1.001, decBase));
      }
    }

    /* ── 3. El permiso: sin esto la transacción revierte ── */
    const necesita = unidades(gb, cant * 3, decBase);
    const permiso = await gb.allowance(dirBase, cuenta);
    if (permiso < necesita) {
      paso(T('Dando permiso para vender… firma en tu wallet.'));
      await gb.aprobarToken(dirBase, necesita);
    }

    /* ── 4. Crear la orden ── */
    paso(T('Creando tu orden… firma en tu wallet.'));
    await gb.crearRejilla(conf);
  } else {
    /* ── COMPRAR: una compra programada de una sola vez ── */
    paso(T('Preparando la orden con el precio real…'));
    const conf = await gb.construirConfigDCA({
      ...p,
      montoQuote: cant,
      intervalo: 60,
      comprasMax: 1
    });
    conf.botId = Date.now();
    _ultimoBotId = conf.botId;
    _ultimoPar = { base: dirBase, quote: quote.address };
    /* CLAVE: el DCA (modo 3) compra por TIEMPO a mercado. Lo pasamos a modo 0
       (grid) con UN nivel de compra a tu precio exacto (estado 1): así el keeper
       solo entra cuando el precio BAJA a tu objetivo, nunca a mercado. */
    conf.modo = 0;
    conf.niveles = [{
      minOutCompra: unidades(gb, cant / precio, decBase),
      minOutVenta: 0n,
      estado: 1
    }];
    /* El contrato exige ordenBase > 0 para modo 0 (aunque en una compra no se
       usa). Le ponemos la base que esperas comprar, solo para pasar el requisito
       de creación; no provoca ninguna compra ni cobro al crear la orden. */
    conf.ordenBase = unidades(gb, cant / precio, decBase);
    conf.slippageBps = conf.slippageBps || 50;   // holgura para el swap, no para el disparo

    const necesita = unidades(gb, cant * 3, decQuote);
    const permiso = await gb.allowance(quote.address, cuenta);
    if (permiso < necesita) {
      paso(T('Dando permiso para usar tu USDT… firma en tu wallet.'));
      await gb.aprobarToken(quote.address, necesita);
    }

    paso(T('Creando tu orden… firma en tu wallet.'));
    await gb.crearRejilla(conf);
  }

  /* Se avisa al keeper para que empiece a vigilar el precio.
     [CORREGIDO] Antes se importaba worker.js, que no resuelve sus
     dependencias y lanzaba un error que abortaba todo justo tras
     crear la orden. Se llama directamente, como hace gridbot-ui. */
  try {
    const KEEPER = 'https://bolita-keeper-bot.yamicelanvivesqui.workers.dev';
    fetch(`${KEEPER}/registrar?u=${cuenta}`, { mode: 'cors' }).catch(() => {});
  } catch (_) {}

  /* ── Metadato local del bot, igual que hacen los bots normales ──
     Sin esto, la página de "Mis bots" no sabía el objetivo (lo lee de
     'bot-pares') y mostraba "sin fijar", aunque el objetivo SÍ está en el
     contrato. Se guarda el precio objetivo real (el del clic) y una marca
     `desdeGrafico` para poder identificarla como orden puesta desde la
     gráfica, no como un Cash Out configurado a mano. */
  try {
    const clave = gb.claveBot(cuenta, dirBase, quote.address, _ultimoBotId);
    const store = JSON.parse(localStorage.getItem('bot-pares') || '{}');
    store[clave] = {
      base: dirBase, quote: quote.address,
      targetPrice: precio,
      entry: (cfg.precioActual ? cfg.precioActual() : 0) || 0,
      tipo: vender ? 'cash' : 'dca',
      desdeGrafico: true,
      creadoLocal: Date.now(),
      botId: _ultimoBotId
    };
    localStorage.setItem('bot-pares', JSON.stringify(store));
    const cer = JSON.parse(localStorage.getItem('bot-cerradas') || '{}');
    delete cer[clave]; localStorage.setItem('bot-cerradas', JSON.stringify(cer));
  } catch (_) {}
}

/** Pasa una cantidad humana a las unidades del token. */
function unidades(gb, valor, dec) {
  try {
    if (gb.aBI) return gb.aBI(valor, dec);
  } catch (_) {}
  const s = Number(valor).toFixed(Math.min(dec, 18));
  const [ent, frac = ''] = s.split('.');
  const rell = (frac + '0'.repeat(dec)).slice(0, dec);
  return BigInt(ent + rell);
}

/* ══════════════════════════════════════════════════════════════
   LOS AVISOS — sin gas, se guardan en el navegador
   ══════════════════════════════════════════════════════════════ */
function leerAvisos() {
  try { return JSON.parse(localStorage.getItem(CLAVE_AVISOS) || '[]'); } catch (_) { return []; }
}
function guardarAviso(a) {
  try {
    const l = leerAvisos();
    const id = Date.now() + '-' + Math.random().toString(36).slice(2, 7);
    l.push({ ...a, id });
    localStorage.setItem(CLAVE_AVISOS, JSON.stringify(l.slice(-40)));
    return id;
  } catch (_) { return null; }
}
export function quitarAviso(id) {
  try {
    localStorage.setItem(CLAVE_AVISOS, JSON.stringify(leerAvisos().filter((x) => x.id !== id)));
  } catch (_) {}
}
export const avisos = () => leerAvisos();

/** ¿Se puede operar esta moneda desde el gráfico? */
export async function sePuedeOperar(simb) {
  try {
    const tk = await import('./tokens.js?v=125');
    return !!buscarMoneda(tk.MONEDAS, simb);
  } catch (_) { return false; }
}

/** Todos los símbolos operables, con sus equivalencias. */
export async function simbolosOperables() {
  try {
    const tk = await import('./tokens.js?v=125');
    const out = new Set();
    Object.values(tk.MONEDAS).forEach((m) => out.add(String(m.simbolo).toUpperCase()));
    Object.keys(tk.MONEDAS).forEach((k) => out.add(k.toUpperCase()));
    /* Los alias también cuentan: si BTCB está, BTC se puede operar. */
    Object.entries(EQUIV).forEach(([a, b]) => {
      if (out.has(b.toUpperCase())) out.add(a.toUpperCase());
    });
    return out;
  } catch (_) { return new Set(); }
}

let _vigila = null;
/* ══════════════════════════════════════════════════════════════
   ÓRDENES COMPLETADAS — aviso con sonido y ficha que queda
   Revisa on-chain si una orden ya se ejecutó (el contrato la marca
   inactiva). Cuando ocurre: suena, sale una ficha con lo ocurrido
   (queda hasta que el usuario la cierra) y se repinta el gráfico.
   ══════════════════════════════════════════════════════════════ */
export async function sincronizarOrdenes(cuenta) {
  const ords = leerOrdenesGuardadas();
  if (!cuenta || !ords.length) return [];
  let gb; try { gb = await import('./gridbot.js?v=209'); } catch (_) { return []; }
  const hechas = [];
  for (const o of ords) {
    if (!(o && o.base && o.quote && o.botId != null)) continue;
    try {
      const clave = gb.claveBot(cuenta, o.base, o.quote, o.botId);
      const R = await gb.resumenK(clave);
      if (R && R.activa === false) {
        quitarOrdenGrafico(o.id);
        const i = _puestas.findIndex((x) => x.id === o.id);
        if (i >= 0) _puestas.splice(i, 1);
        hechas.push(o);
      }
    } catch (_) {}
  }
  return hechas;
}

let _repintarOrd = null;
let _vigOrd = null;
function arrancarVigilanteOrdenes() {
  if (_vigOrd) return;
  _vigOrd = setInterval(async () => {
    try {
      if (!leerOrdenesGuardadas().length) return;
      const w = await import('./wallet.js?v=130');
      const cuenta = (w.cuentaActual && w.cuentaActual()) || null;
      if (!cuenta) return;
      const hechas = await sincronizarOrdenes(cuenta);
      if (hechas.length) {
        hechas.forEach(avisarOrdenHecha);
        if (_repintarOrd) { try { _repintarOrd(); } catch (_) {} }
      }
    } catch (_) {}
  }, 12000);
}

/* Sonido característico: un doble "ding" ascendente, bien audible. */
function sonarHecho() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [660, 990].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const t0 = ac.currentTime + i * 0.14;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.5, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + 0.47);
    });
  } catch (_) {}
}

/* Ficha persistente: se queda hasta que el usuario toca la X (deja constancia). */
function avisarOrdenHecha(o) {
  sonarHecho();
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(`${o.par || ''} ${o.vender ? 'VENTA' : 'COMPRA'} completada`, {
        body: `${o.cant} a ${fmt(o.precio)}`, icon: 'assets/img/aurex-192.png'
      });
    }
  } catch (_) {}
  const previas = document.querySelectorAll('.od-hecha').length;
  const t = document.createElement('div');
  t.className = 'od-toast od-hecha ' + (o.vender ? 'vender' : 'comprar');
  t.style.bottom = (20 + previas * 70) + 'px';
  t.innerHTML = `
    <span class="od-t-ic">✔</span>
    <div style="flex:1">
      <b>${o.vender ? 'VENTA' : 'COMPRA'} completada</b>
      <span>${esc(String(o.cant))} · ${esc(o.par || '')} a ${esc(fmt(o.precio))}</span>
    </div>
    <button class="od-t-x" aria-label="Cerrar" style="background:none;border:0;color:#8b95a1;font-size:16px;cursor:pointer;padding:0 4px">✕</button>`;
  document.body.appendChild(t);
  t.querySelector('.od-t-x').onclick = () => t.remove();
}

function arrancarVigilante() {
  if (_vigila) return;
  _vigila = setInterval(async () => {
    const lista = leerAvisos();
    if (!lista.length) return;
    /* Se agrupan por símbolo para pedir un solo precio de cada uno */
    const simbolos = [...new Set(lista.map((x) => x.simbolo).filter(Boolean))];
    for (const s of simbolos) {
      try {
        const r = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${s}`);
        if (!r.ok) continue;
        const j = await r.json();
        const p = Number(j.price);
        lista.filter((x) => x.simbolo === s).forEach((a) => {
          const llegado = a.vender ? p >= a.precio : p <= a.precio;
          if (llegado) { sonar(a, p); quitarAviso(a.id); }
        });
      } catch (_) {}
    }
  }, 30000);
}

/* Sonido de la alerta: una campanada ascendente de 3 notas, clara y audible.
   Antes la alerta NO sonaba (solo notificación + toast). Si la pestaña está en
   segundo plano, suena cuando el navegador lo permite; la notificación siempre
   llega. Nada de marca vieja: el texto dice DecFreedom. */
function pitidoAlerta() {
  try {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    [880, 1175, 1568].forEach((f, i) => {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      const t0 = ac.currentTime + i * 0.16;
      g.gain.setValueAtTime(0, t0);
      g.gain.linearRampToValueAtTime(0.5, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.5);
      o.connect(g); g.connect(ac.destination);
      o.start(t0); o.stop(t0 + 0.52);
    });
  } catch (_) {}
}

function sonar(a, precioAhora) {
  pitidoAlerta();
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(`${a.par} ${a.vender ? '▼' : '▲'} ${fmt(a.precio)}`, {
        body: 'Price reached your level, open DecFreedom to confirm.',
        icon: 'assets/img/aurex-192.png'
      });
    }
  } catch (_) {}

  const t = document.createElement('div');
  t.className = 'od-toast ' + (a.vender ? 'vender' : 'comprar');
  t.innerHTML = `
    <span class="od-t-ic">${a.vender ? '▼' : '▲'}</span>
    <div>
      <b>${esc(a.par)} reached ${fmt(a.precio)}</b>
      <span>Alert triggered, price now: ${fmt(precioAhora)}</span>
    </div>
    <button type="button" class="od-t-x">✕</button>`;
  document.body.appendChild(t);
  t.querySelector('.od-t-x').onclick = () => t.remove();
  setTimeout(() => { if (t.parentNode) t.remove(); }, 15000);
}

/* Confirmación breve al poner una alerta de precio con un clic.
   Mismo lenguaje visual que el aviso que salta cuando el precio llega. */
function toastAlerta(vender, precio) {
  const t = document.createElement('div');
  t.className = 'od-toast ' + (vender ? 'vender' : 'comprar');
  t.innerHTML = `
    <span class="od-t-ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg></span>
    <div>
      <b>${esc(T('Alerta puesta'))}</b>
      <span>${esc(T('Te avisaremos cuando el precio llegue a'))} ${fmt(precio)}</span>
    </div>
    <button type="button" class="od-t-x">✕</button>`;
  document.body.appendChild(t);
  t.querySelector('.od-t-x').onclick = () => t.remove();
  setTimeout(() => { if (t.parentNode) t.remove(); }, 6000);
}

/* Notificacion al EJECUTAR una posicion desde analisis: sonido + aviso del
   sistema (si hay permiso) + toast visible. La posicion queda en Spot › Positions. */
/* ── Apertura REAL por el contrato de Spot (SpotDF), desde cualquier herramienta de Analisis ──
   Elige con que pagar segun lo que haya en la wallet: USDT si alcanza; si no, BNB (el contrato lo
   convierte a USDT y abre la posicion; es lo que permite abrir un short de BTC teniendo solo BNB).
   Devuelve { ok, pos } si la tx se ENVIO (se confirma en segundo plano, igual que en Spot),
   { motivo } si no procede ir on chain (sin wallet, sin pool) o { error } si fallo de verdad. */
let _spotC = null;
async function abrirRealSpot({ par, simb, lado, amountUsdt, mark, ok }) {
  try {
    if (!_spotC) _spotC = await import(new URL('../../modules/spot/contrato.js?v=17', import.meta.url).href);
    const w = await import('./wallet.js?v=130');
    const cuenta = (w.cuentaActual && w.cuentaActual()) || null;
    if (!cuenta) return { motivo: 'no wallet' };
    const parObj = { id: par, coin: par, simbolo: simb || par };
    if (!_spotC.operableOnchain(parObj)) return { motivo: 'no on-chain pool' };
    if (!(_spot && _spot.abrirMercado)) return { motivo: 'Spot engine not ready' };
    // ¿Con que pagar? USDT si hay; si no, BNB (valorado con el precio BNBUSDT de Binance).
    // PRE-CHEQUEO DE SALDO: si leemos AMBOS saldos y ninguno alcanza, se bloquea ANTES de firmar
    // para no hacer gastar gas en una tx que revierte seguro. Si una lectura falla, NO se bloquea
    // (se deja que la cadena decida, como antes): nunca frenamos una operacion real por un fallo de RPC.
    let pagar = 'USDT', monto = amountUsdt;
    try {
      const gb = await import('./gridbot.js?v=209');
      const USDT = '0x55d398326f99059fF775485246999027B3197955';
      const usdtBal = Number(gb.fmt(await gb.balanceToken(USDT, cuenta), 18));
      if (usdtBal >= amountUsdt) { pagar = 'USDT'; monto = amountUsdt; }
      else {
        let bnbPx = 0; try { const r = await fetch('https://api.binance.com/api/v3/ticker/price?symbol=BNBUSDT'); bnbPx = +((await r.json()).price) || 0; } catch (_) {}
        const bnbBal = Number(gb.fmt(await gb.saldoNativoBNB(cuenta), 18));
        if (bnbPx > 0 && bnbBal * bnbPx >= amountUsdt * 1.01) { pagar = 'BNB'; monto = amountUsdt / bnbPx; }
        else if (bnbPx > 0 && isFinite(usdtBal) && isFinite(bnbBal)) {
          // ambos saldos leidos y ninguno alcanza: no mandamos a firmar una tx condenada a revertir
          return { error: `Not enough balance. You need about ${amountUsdt.toFixed(2)} USDT (or the same in BNB) and your wallet does not have it.` };
        }
      }
    } catch (_) {}
    if (ok) { ok.disabled = true; ok.textContent = 'Confirm in your wallet…'; }
    const env = await _spotC.abrirMercadoSpot({ par: parObj, lado, pagar, monto, slippageBps: 100, floorOut: 0, refPrice: mark });
    const r = _spot.abrirMercado(par, par, lado, (env.costoUsdt > 0 ? env.costoUsdt : amountUsdt), mark, null, null, null, true);   // pend: se confirma al minar
    const posId = r && r.ok ? r.pos.id : null;
    (async () => {
      try {
        const rec = await env.tx.wait();
        if (rec && Number(rec.status) === 0) throw new Error('reverted');
        let cid = null; try { cid = await _spotC.idDeRecibo(rec); } catch (_) {}
        if (posId && cid != null) _spot.setChainId(posId, cid);
      } catch (err) {
        if (posId && err && err.message === 'reverted') { try { _spot.eliminar(posId); } catch (_) {} }
      }
    })();
    return { ok: true, pos: r && r.ok ? r.pos : null };
  } catch (e) {
    const m = String((e && (e.reason || e.shortMessage || e.message)) || e);
    if (m === 'NO_POOL') return { motivo: 'no on-chain pool' };
    if (m === 'POOL_MALO') return { error: 'Blocked: this coin has an illiquid or mispriced on-chain pool. Trading it would lose you money.' };
    if (/user rejected|denied|rechaz/i.test(m)) return { error: 'You cancelled the signature in your wallet.' };
    return { error: m.slice(0, 160) };
  }
}

/* Aviso tras abrir desde Analisis: la posicion vive en Spot › Positions. Con boton para ir y
   "Don't show again" (localStorage). Siempre suena y manda notificacion del sistema. */
const AVISO_SPOT_KEY = 'od-aviso-spot-positions-off';
function notificarPosicion(lado, par, precio, cant, vender, real) {
  try { sonarHecho(); } catch (_) {}
  const titulo = (lado === 'long' ? 'Long' : 'Short') + (real ? ' sent · ' : ' opened · ') + (par || '');
  const cuerpo = cant + ' ' + (vender ? par : 'USDT') + ' at ' + fmt(precio) + ' · see it in Spot › Positions';
  try {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification(titulo, { body: cuerpo, icon: 'assets/img/aurex-192.png' });
    }
  } catch (_) {}
  let silenciado = false; try { silenciado = !!localStorage.getItem(AVISO_SPOT_KEY); } catch (_) {}
  const t = document.createElement('div');
  t.className = 'od-toast ' + (vender ? 'vender' : 'comprar') + (silenciado ? '' : ' od-toast-spot');
  if (silenciado) {
    t.innerHTML = `<span class="od-t-ic">${vender ? '▼' : '▲'}</span>
      <div><b>${esc(titulo)}</b><span>${esc(cuerpo)}</span></div>
      <button type="button" class="od-t-x">✕</button>`;
    setTimeout(() => { if (t.parentNode) t.remove(); }, 9000);
  } else {
    t.innerHTML = `<span class="od-t-ic">${vender ? '▼' : '▲'}</span>
      <div class="od-t-body"><b>${esc(titulo)}</b>
        <span>Your ${lado} position ${real ? 'is being opened by the Spot contract' : 'was registered'}. You will find it, with its live PnL, in <b>Spot › Positions</b>.</span>
        <div class="od-t-btns"><a class="od-t-go" href="/modules/spot/spot">Open Spot › Positions</a><button type="button" class="od-t-mute">Don't show again</button></div>
      </div>
      <button type="button" class="od-t-x">✕</button>`;
    t.querySelector('.od-t-mute').onclick = () => { try { localStorage.setItem(AVISO_SPOT_KEY, '1'); } catch (_) {} t.remove(); };
    setTimeout(() => { if (t.parentNode) t.remove(); }, 20000);
  }
  document.body.appendChild(t);
  t.querySelector('.od-t-x').onclick = () => t.remove();
}

/* ══════════════════════════════════════════════════════════════
   PINTAR LAS ÓRDENES SOBRE EL GRÁFICO

   Uno solo para las tres herramientas: así se ven idénticas en
   todas y se arregla en un sitio.

   Deliberadamente distintas de las líneas de análisis: llevan
   franja rayada, etiqueta con relieve y su botón de cancelar.
   ══════════════════════════════════════════════════════════════ */
export function pintar(g, opciones) {
  const { x1, y1, Y, pMin, pMax, simbolo } = opciones;
  const lista = ordenesPuestas().filter((o) => !simbolo || o.simbolo === simbolo);
  const zonas = [];
  /* Antes aquí había un "if (!lista.length) return": saltaba el dibujado cuando no
     había órdenes/alertas, y las POSICIONES (que no son órdenes) nunca se pintaban.
     Se quitó para que el bloque de posiciones de abajo corra siempre. */

  const H = y1 || 600;
  let usadosArriba = 0, usadosAbajo = 0;

  lista.forEach((o) => {
    const esAlerta = o.modo === 'aviso';
    const col = esAlerta ? '#E8B84B' : (o.vender ? '#f6465d' : '#2ee86a');

    /* ── La orden queda FUERA de la vista (otra temporalidad u otro zoom) ──
       No se omite: se deja un marcador en el borde apuntando hacia ella,
       con su precio, para que nunca parezca que "desapareció". Así la
       experiencia es consistente en todas las temporalidades. */
    if (!(o.precio >= pMin && o.precio <= pMax)) {
      const arriba = o.precio > pMax;                 // por encima → borde superior
      const fila = arriba ? usadosArriba++ : usadosAbajo++;
      const yB = arriba ? 10 + fila * 26 : H - 22 - fila * 26;
      const flecha = arriba ? '▲' : '▼';
      const tipo = esAlerta ? 'ALERTA' : (o.vender ? 'VENTA' : 'COMPRA');
      const et = `${flecha} ${tipo}  ${fmt(o.precio)}`;
      g.font = 'bold 10px ui-monospace,monospace';
      const w = g.measureText(et).width + 22;
      const xE = x1 - w - 8;
      g.save();
      g.globalAlpha = 0.96;
      g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 7; g.shadowOffsetY = 2;
      g.fillStyle = col;
      redondeadoOd(g, xE, yB, w, 20, 7); g.fill();
      g.restore();
      g.fillStyle = esAlerta ? '#2a1c00' : (o.vender ? '#2a0509' : '#04210f');
      g.textAlign = 'left';
      g.fillText(et, xE + 11, yB + 14);
      return;   // sin botón de cancelar aquí: acércala a la vista para cancelarla
    }

    const y = Y(o.precio);
    /* Franja rayada: nada en la gráfica se ve así, no hay confusión */
    g.save();
    g.beginPath(); g.rect(0, y - 9, x1, 18); g.clip();
    g.fillStyle = col + '14';
    g.fillRect(0, y - 9, x1, 18);
    g.strokeStyle = col + '30';
    g.lineWidth = 1.5;
    for (let xx = -20; xx < x1 + 20; xx += 9) {
      g.beginPath(); g.moveTo(xx, y + 10); g.lineTo(xx + 10, y - 10); g.stroke();
    }
    g.restore();

    // La línea, gruesa y sólida
    g.strokeStyle = col;
    g.lineWidth = 2.4;
    g.beginPath(); g.moveTo(0, y); g.lineTo(x1, y); g.stroke();

    /* La etiqueta: dice qué es, no se parece a nada más */
    const tipo = esAlerta ? 'ALERTA' : (o.vender ? 'VENTA' : 'COMPRA');
    const et = `${tipo}  ${fmt(o.precio)}`;
    g.font = 'bold 11px ui-monospace,monospace';
    const w = g.measureText(et).width + 30;
    const xE = x1 - w - 42;

    // Sombra para despegarla del fondo
    g.save();
    g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.shadowOffsetY = 2;
    g.fillStyle = col;
    redondeadoOd(g, xE, y - 13, w, 26, 8); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(232,184,75,.85)'; g.lineWidth = 1.4;
    redondeadoOd(g, xE, y - 13, w, 26, 8); g.stroke();

    g.fillStyle = esAlerta ? '#2a1c00' : (o.vender ? '#2a0509' : '#04210f');
    g.textAlign = 'left';
    g.fillText(et, xE + 13, y + 4);

    /* El botón de cancelar, a su derecha */
    const xB = x1 - 34;
    g.fillStyle = 'rgba(11,15,22,.92)';
    redondeadoOd(g, xB, y - 13, 26, 26, 8); g.fill();
    g.strokeStyle = col + 'aa'; g.lineWidth = 1.4;
    redondeadoOd(g, xB, y - 13, 26, 26, 8); g.stroke();
    g.strokeStyle = col; g.lineWidth = 1.8; g.lineCap = 'round';
    g.beginPath();
    g.moveTo(xB + 9, y - 4); g.lineTo(xB + 17, y + 4);
    g.moveTo(xB + 17, y - 4); g.lineTo(xB + 9, y + 4);
    g.stroke();
    g.lineCap = 'butt';

    // Dónde se puede pulsar para cancelar
    zonas.push({ x: xB, y: y - 13, w: 26, h: 26, orden: o });
  });

  /* ── Posiciones abiertas (ledger compartido con Spot) ──
     Linea de la entrada + PnL EN VIVO sobre la grafica: short en la moneda que
     vendio (lo que esta ganando en BTC/BNB/etc.), long en %. El cierre real es
     manual, en Spot › Positions. La X solo OCULTA la visualizacion; no vende. */
  try {
    const parAct = String(simbolo || '').replace(/USDT$/i, '');
    const ocultas = posOcultas();
    const posis = (_spot && _spot.posiciones) ? _spot.posiciones() : [];
    posis.filter((p) => p && p.par === parAct && parAct && !ocultas.includes(p.id)).forEach((p) => {
      if (!(p.entrada >= pMin && p.entrada <= pMax)) return;   // fuera de vista: vive en Spot
      const esL = p.lado === 'long';
      const col = esL ? '#2ee86a' : '#ff5b6e';
      const yy = Y(p.entrada);
      g.save();
      g.strokeStyle = col; g.lineWidth = 1.8;
      g.beginPath(); g.moveTo(0, yy); g.lineTo(x1, yy); g.stroke();
      g.restore();

      /* PnL en vivo (misma formula que Spot › Positions). */
      const mark = _marks[parAct.toUpperCase() + 'USDT'] || 0;
      let pnlTxt = '', pnlPos = true;
      if (mark > 0 && _spot && _spot.pnlDe) {
        try {
          const info = _spot.pnlDe(p, mark);
          if (esL) { pnlPos = info.pct >= 0; pnlTxt = (pnlPos ? '+' : '') + info.pct.toFixed(2) + '%'; }
          else { pnlPos = info.pnl >= 0; pnlTxt = (pnlPos ? '+' : '') + fmtMoneda(info.pnl) + ' ' + (p.base || parAct); }
        } catch (_) {}
      }

      const et = `${esL ? 'LONG' : 'SHORT'}  ${fmt(p.entrada)}`;
      g.font = 'bold 10.5px ui-monospace,monospace';
      const wl = g.measureText(et).width + 22;
      const xB = x1 - 30;                 // boton X (ocultar)
      const xE = xB - wl - 6;             // etiqueta de entrada
      let xP = xE;                        // pildora de PnL, a la izquierda

      if (pnlTxt) {
        g.font = 'bold 10.5px ui-monospace,monospace';
        const wp = g.measureText(pnlTxt).width + 18;
        xP = xE - wp - 6;
        const colP = pnlPos ? '#2ee86a' : '#ff5b6e';
        g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 6; g.shadowOffsetY = 2;
        g.fillStyle = 'rgba(9,13,20,.94)'; redondeadoOd(g, xP, yy - 12, wp, 24, 7); g.fill(); g.restore();
        g.strokeStyle = colP; g.lineWidth = 1.4; redondeadoOd(g, xP, yy - 12, wp, 24, 7); g.stroke();
        g.fillStyle = colP; g.textAlign = 'left'; g.fillText(pnlTxt, xP + 9, yy + 4);
      }

      g.font = 'bold 10.5px ui-monospace,monospace';
      g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 7; g.shadowOffsetY = 2;
      g.fillStyle = col; redondeadoOd(g, xE, yy - 12, wl, 24, 7); g.fill(); g.restore();
      g.fillStyle = esL ? '#04210f' : '#2a0509';
      g.textAlign = 'left'; g.fillText(et, xE + 10, yy + 4);

      g.fillStyle = 'rgba(11,15,22,.92)'; redondeadoOd(g, xB, yy - 12, 24, 24, 7); g.fill();
      g.strokeStyle = col + 'aa'; g.lineWidth = 1.3; redondeadoOd(g, xB, yy - 12, 24, 24, 7); g.stroke();
      g.strokeStyle = col; g.lineWidth = 1.7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(xB + 8, yy - 4); g.lineTo(xB + 16, yy + 4); g.moveTo(xB + 16, yy - 4); g.lineTo(xB + 8, yy + 4); g.stroke();
      g.lineCap = 'butt';
      zonas.push({ x: xB, y: yy - 12, w: 24, h: 24, ocultarPos: p.id });

      /* ── TP / SL estilo TradingView: cuadrados arrastrables, SIN escribir ──
         Los no fijados salen como botones a la izquierda de la tachuela; los
         fijados, como linea punteada con tirador que se arrastra. */
      let rx = (pnlTxt ? xP : xE) - 6;
      if (!p.sl) {   // en set position TP/SL son ALERTAS de precio (suenan; el cierre es manual)
        const bw = 62, bx = rx - bw;
        botonCuadroOd(g, bx, yy - 9, bw, 18, '#ff5b6e', 'ALERT SL', true);
        zonas.push({ x: bx - 3, y: yy - 11, w: bw + 6, h: 22, tpslCrear: { posId: p.id, cual: 'sl' } });
        rx = bx - 6;
      }
      if (!p.tp) {
        const bw = 62, bx = rx - bw;
        botonCuadroOd(g, bx, yy - 9, bw, 18, '#2ee86a', 'ALERT TP', true);
        zonas.push({ x: bx - 3, y: yy - 11, w: bw + 6, h: 22, tpslCrear: { posId: p.id, cual: 'tp' } });
        rx = bx - 6;
      }
      const pintarNivel = (cual) => {
        const nivel = cual === 'tp' ? p.tp : p.sl;
        if (!(nivel > 0) || !(nivel >= pMin && nivel <= pMax)) return;
        const esTP = cual === 'tp';
        const c2 = esTP ? '#2ee86a' : '#ff5b6e';
        const ya = Y(nivel);
        const bw = 30, bh = 20, xw = 18;
        const xX = x1 - xw - 2;                 // X (quitar) al borde DERECHO
        const lt = (esTP ? 'ALERT TP ' : 'ALERT SL ') + fmt(nivel);   // en set position no son TP/SL reales: son alertas de precio
        g.font = 'bold 10px ui-monospace,monospace';
        const w2 = g.measureText(lt).width + 16;
        const xLab = xX - 6 - w2;               // etiqueta, a la izquierda de la X
        const xH = xLab - 6 - bw;               // tirador (icono TP/SL) a la IZQUIERDA
        // linea punteada hasta el tirador
        g.save(); g.setLineDash([7, 4]); g.strokeStyle = c2; g.lineWidth = 1.4;
        g.beginPath(); g.moveTo(0, ya); g.lineTo(xH - 4, ya); g.stroke(); g.restore();
        // tirador cuadrado arrastrable (IZQUIERDA)
        botonCuadroOd(g, xH, ya - bh / 2, bw, bh, c2, cual.toUpperCase(), false);
        zonas.push({ x: xH - 4, y: ya - 11, w: bw + 8, h: 22, tpslDrag: { posId: p.id, cual } });
        // etiqueta (CENTRO)
        g.save(); g.shadowColor = 'rgba(0,0,0,.5)'; g.shadowBlur = 5; g.shadowOffsetY = 1;
        g.fillStyle = c2; redondeadoOd(g, xLab, ya - 10, w2, 20, 6); g.fill(); g.restore();
        g.fillStyle = esTP ? '#04210f' : '#2a0509'; g.textAlign = 'left'; g.fillText(lt, xLab + 8, ya + 4);
        // X para quitar (DERECHA)
        g.fillStyle = 'rgba(11,15,22,.92)'; redondeadoOd(g, xX, ya - 9, xw, 18, 5); g.fill();
        g.strokeStyle = c2 + 'aa'; g.lineWidth = 1.1; redondeadoOd(g, xX, ya - 9, xw, 18, 5); g.stroke();
        g.strokeStyle = c2; g.lineWidth = 1.4; g.lineCap = 'round';
        g.beginPath(); g.moveTo(xX + 6, ya - 3); g.lineTo(xX + 12, ya + 3); g.moveTo(xX + 12, ya - 3); g.lineTo(xX + 6, ya + 3); g.stroke();
        g.lineCap = 'butt';
        zonas.push({ x: xX, y: ya - 9, w: xw, h: 18, tpslQuitar: { posId: p.id, cual } });
      };
      if (p.tp) pintarNivel('tp');
      if (p.sl) pintarNivel('sl');
    });
  } catch (_) {}

  return zonas;
}

function redondeadoOd(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

/** Engancha el clic de cancelar (y el arrastre de TP/SL) en un lienzo. */
export function clicCancelar(cv, dameZonas, repintar) {
  if (cv.dataset.odCancel) return;
  cv.dataset.odCancel = '1';

  let arrastre = null;   // { posId, cual } mientras se arrastra un TP/SL

  const zonaEn = (cx, cy) => {
    const r = cv.getBoundingClientRect();
    const x = cx - r.left, y = cy - r.top;
    return (dameZonas() || []).find((q) =>
      x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h) || null;
  };
  /* y -> precio con el precioEn del propio lienzo (lineal o log, cada modulo trae el suyo). */
  const precioDe = (cy) => {
    const cfg = _cfgPorCanvas.get(cv);
    if (!cfg || !cfg.precioEn) return 0;
    const r = cv.getBoundingClientRect();
    const p = cfg.precioEn(cy - r.top);
    return (p > 0) ? p : 0;
  };

  /* Cursor: mano en las X, doble flecha vertical en lo arrastrable (TP/SL). */
  cv.addEventListener('mousemove', (e) => {
    if (arrastre) return;
    const z = zonaEn(e.clientX, e.clientY);
    const mover = z && (z.tpslDrag || z.tpslCrear);
    if (mover) { cv.style.cursor = 'ns-resize'; cv.dataset.odCur = '1'; }
    else if (z) { cv.style.cursor = 'pointer'; cv.dataset.odCur = '1'; }
    else if (cv.dataset.odCur && (cv.style.cursor === 'pointer' || cv.style.cursor === 'ns-resize')) { delete cv.dataset.odCur; const _cf = _cfgPorCanvas.get(cv); cv.style.cursor = (_cf && _cf.cursorBase) ? (_cf.cursorBase(e.clientX, e.clientY) || 'crosshair') : 'crosshair'; }   // [FIX] solo repone el cursor que puso ESTE modulo: antes pisaba el ns-resize de las lineas TP/SL de la herramienta de posicion (volvia a la cruz)
    else if (cv.dataset.odCur) delete cv.dataset.odCur;   // no pisar el cursor de los ejes (ns-resize/ew-resize): cada grafica lo decide con cursorBase (modular, evita que orden.js rompa la cruceta del eje)
  });

  /* Empezar a arrastrar (o crear) un TP/SL. */
  cv.addEventListener('mousedown', (e) => {
    const z = zonaEn(e.clientX, e.clientY);
    if (!z || !(z.tpslDrag || z.tpslCrear)) return;
    e.stopPropagation(); e.preventDefault();
    const info = z.tpslDrag || z.tpslCrear;
    const p = posDe(info.posId); if (!p) return;
    if (z.tpslCrear) {
      let px = precioDe(e.clientY);
      if (!(px > 0)) px = defNivelTPSL(p, info.cual);
      aplicarTPSL(p, info.cual, px);
      avisoTPSLUnaVez();
    }
    arrastre = { posId: info.posId, cual: info.cual };
    _arrastrandoTPSL = true;
    cv.style.cursor = 'ns-resize';
    if (repintar) repintar();
  }, true);

  window.addEventListener('mousemove', (e) => {
    if (!arrastre) return;
    const px = precioDe(e.clientY); if (!(px > 0)) return;
    const p = posDe(arrastre.posId); if (!p) { arrastre = null; _arrastrandoTPSL = false; return; }
    aplicarTPSL(p, arrastre.cual, px);
    if (repintar) repintar();
  });
  window.addEventListener('mouseup', () => { if (arrastre) { arrastre = null; _arrastrandoTPSL = false; if (repintar) repintar(); } });

  const mirar = (cx, cy) => {
    const z = zonaEn(cx, cy);
    if (z) {
      if (z.ocultarPos) { ocultarPos(z.ocultarPos); if (repintar) repintar(); }   // solo oculta la visualizacion, no vende
      else if (z.tpslQuitar) { quitarNivelTPSL(z.tpslQuitar.posId, z.tpslQuitar.cual); if (repintar) repintar(); }
      else if (z.tpslDrag || z.tpslCrear) { /* lo maneja mousedown/arrastre */ }
      else pedirCancelar(z.orden, repintar);
      return true;
    }
    return false;
  };
  cv.addEventListener('click', (e) => { if (mirar(e.clientX, e.clientY)) { e.stopPropagation(); } }, true);
}

/* ══════════════════════════════════════════════════════════════
   LA VENTANA DE PASOS

   Crear una orden lleva varias firmas. En vez de meter el texto en
   el botón (que lo estiraba y rompía la ficha), se enseña aquí
   qué está pasando en cada momento.
   ══════════════════════════════════════════════════════════════ */
function abrirPasos(vender) {
  cerrarPasos();
  const d = document.createElement('div');
  d.id = 'od-pasos';
  d.innerHTML = `<div class="od-p-fondo"></div>
    <div class="od-p-caja ${vender ? 'vender' : 'comprar'}">
      <div class="od-p-spin"></div>
      <b id="od-p-tx">${esc(T('Preparando…'))}</b>
      <span>${esc(T('Cada firma es un paso. No cierres esta ventana.'))}</span>
    </div>`;
  document.body.appendChild(d);
}

function pintarPaso(t) {
  const el = $('od-p-tx');
  if (el) el.textContent = t;
}

function cerrarPasos() {
  const d = $('od-pasos');
  if (d) d.remove();
}

/* ══════════════════════════════════════════════════════════════
   CANCELAR — con confirmación, que es dinero
   ══════════════════════════════════════════════════════════════ */
export function pedirCancelar(orden, alCancelar) {
  cerrarTodo();
  const esAlerta = orden.modo === 'aviso';
  const d = document.createElement('div');
  d.className = 'od-confirmar-box';
  d.innerHTML = `<div class="od-cb-fondo"></div>
    <div class="od-cb-caja ${orden.vender ? 'vender' : 'comprar'}">
      <div class="od-cb-ic">${esAlerta ? '◔' : '◆'}</div>
      <b>${esc(T(esAlerta ? '¿Cancelar esta alerta?' : '¿Cancelar esta orden?'))}</b>
      <span>${esc(orden.par)} · ${esc(T(orden.vender ? 'Venta' : 'Compra'))} ${esc(T('en'))} ${fmt(orden.precio)}</span>
      <div class="od-cb-acts">
        <button class="od-cb-no" type="button">${esc(T('No, dejarla'))}</button>
        <button class="od-cb-si" type="button">${esc(T('Sí, cancelar'))}</button>
      </div>
    </div>`;
  document.body.appendChild(d);
  const q = () => d.remove();
  d.querySelector('.od-cb-fondo').onclick = q;
  d.querySelector('.od-cb-no').onclick = q;
  d.querySelector('.od-cb-si').onclick = async () => {
    /* [CORREGIDO] Cancelar una orden REAL toca el contrato y
       necesita firma: antes se borraba solo de la pantalla y la
       orden seguía viva en la blockchain. Las alertas sí son
       locales y no llevan firma. */
    if (esAlerta) {
      cancelar(orden.id);
      q();
      if (alCancelar) alCancelar();
      return;
    }
    const si = d.querySelector('.od-cb-si');
    si.disabled = true;
    si.textContent = T('Firma en tu wallet…');
    try {
      const gb = await import('./gridbot.js?v=209');
      const w = await import('./wallet.js?v=130');
      const cuenta = (w.cuentaActual && w.cuentaActual()) || null;
      if (!cuenta) throw new Error(T('Conecta tu wallet.'));
      /* El contrato cancela por par de tokens, que es lo que se
         guardó al crear la orden. */
      if (!orden.base || !orden.quote) {
        throw new Error(T('Esta orden hay que cerrarla desde tus bots, en el panel principal.'));
      }
      await gb.cancelarRejilla(orden.base, orden.quote);
      cancelar(orden.id);
      q();
      if (alCancelar) alCancelar();
    } catch (er) {
      si.disabled = false;
      si.textContent = T('Sí, cancelar');
      const m = String((er && (er.reason || er.message)) || er);
      const av = d.querySelector('.od-cb-caja > span');
      if (av) {
        av.style.color = '#ff6b7a';
        av.textContent = /user rejected|denied|4001/i.test(m)
          ? T('Cancelaste la firma.') : m.slice(0, 120);
      }
    }
  };
}

/* ══════════════════════════════════════════════════════════════
   UTILIDADES
   ══════════════════════════════════════════════════════════════ */
function colocar(el, cx, cy, grande) {
  const m = 10;
  const w = el.offsetWidth || (grande ? 320 : 210);
  const h = el.offsetHeight || (grande ? 420 : 130);
  let x = cx + 8, y = cy + 8;

  if (x + w > window.innerWidth - m) x = cx - w - 8;
  x = Math.max(m, Math.min(x, window.innerWidth - w - m));

  /* Nunca por debajo del borde: el botón de confirmar tiene que
     verse siempre, que es lo que el usuario va a pulsar. */
  if (y + h > window.innerHeight - m) y = window.innerHeight - h - m;
  y = Math.max(m, y);

  el.style.left = x + 'px';
  el.style.top = y + 'px';
}

function cerrarTodo() {
  document.querySelectorAll('.od-menu, .od-ficha').forEach((x) => x.remove());
}

function exito(d, titulo, texto) {
  d.innerHTML = `<div class="od-fin ok">
    <div class="od-fin-ic">✓</div>
    <b>${esc(titulo)}</b>
    <span>${esc(texto)}</span>
    <button class="od-confirmar" type="button">${esc(T('Entendido'))}</button>
  </div>`;
  d.querySelector('button').onclick = cerrarTodo;
  setTimeout(cerrarTodo, 6000);
}

function fallo(d, texto) {
  const prev = d.querySelector('.od-error');
  if (prev) prev.remove();
  const e = document.createElement('div');
  e.className = 'od-error';
  e.textContent = texto;
  const ok = d.querySelector('.od-confirmar');
  if (ok) ok.parentNode.insertBefore(e, ok);
}

/* ══════════════════════════════════════════════════════════════
   ESTILOS
   ══════════════════════════════════════════════════════════════ */
function estilos() {
  if ($('od-css')) return;
  const s = document.createElement('style'); s.id = 'od-css';
  s.textContent = `
  .od-menu,.od-ficha{position:fixed;z-index:9860;
    background:linear-gradient(165deg,rgba(22,28,38,.99),rgba(11,15,22,.99));
    border:1.5px solid #3a424c;border-radius:14px;
    box-shadow:0 18px 50px rgba(0,0,0,.8);animation:odEntra .18s ease both}
  @keyframes odEntra{from{opacity:0;transform:scale(.95) translateY(-6px)}to{opacity:1;transform:none}}
  .od-menu.comprar,.od-ficha.comprar{border-color:rgba(46,232,106,.55)}
  .od-menu.vender,.od-ficha.vender{border-color:rgba(246,70,93,.55)}

  /* El menú del clic derecho */
  .od-menu{width:262px;padding:13px}
  .od-m-cab{display:flex;align-items:flex-start;gap:9px;margin-bottom:10px}
  .od-m-tx{flex:1;min-width:0}
  /* El porcentaje, grande arriba a la derecha */
  .od-m-pct{flex:0 0 auto;text-align:right}
  /* Más específico que la regla general del encabezado, que lo
     estaba pisando y dejaba el porcentaje en 13px. */
  .od-menu .od-m-cab .od-m-pct b{display:block;font-family:var(--display,sans-serif);
    font-weight:800;font-size:32px !important;line-height:1;color:#2ee86a !important;
    text-shadow:0 0 18px rgba(46,232,106,.35)}
  .od-m-pct span{display:block;font-family:var(--sans,sans-serif);font-size:10px;
    font-weight:600;color:#3ee88a;margin-top:2px}
  .od-m-ic{font-size:14px}
  .od-menu.comprar .od-m-ic{color:#2ee86a}
  .od-menu.vender .od-m-ic{color:#f6465d}
  .od-m-cab b{display:block;font-family:var(--display,sans-serif);font-weight:800;
    font-size:13px;color:#eaecef;line-height:1.2}
  .od-m-cab span{display:block;font-family:var(--mono,monospace);font-size:13px;
    color:var(--gold,#E8B84B);font-weight:700}

  .od-m-b{width:100%;min-height:38px;border-radius:9px;cursor:pointer;
    font-family:var(--display,sans-serif);font-weight:800;font-size:12.5px;border:none}
  .od-menu.comprar .od-m-b{background:linear-gradient(180deg,#4dffa0,#1fc96e);color:#04210f}
  .od-menu.vender .od-m-b{background:linear-gradient(180deg,#ff8a95,#e03546);color:#2a0509}
  /* Dos acciones del MISMO tamaño: Establecer posición + Alerta (un clic).
     La alerta lleva el color de la zona (rojo encima del precio, verde
     debajo), igual que el otro botón; el icono de campana la distingue. */
  .od-m-acc{display:flex;gap:7px;align-items:stretch}
  .od-m-acc .od-m-b{flex:1;width:auto}
  .od-m-alert{flex:1;min-height:38px;border-radius:9px;cursor:pointer;border:none;
    display:inline-flex;align-items:center;justify-content:center;gap:5px;line-height:1.1;
    font-family:var(--display,sans-serif);font-weight:800;font-size:12px}
  .od-m-alert svg{width:14px;height:14px;flex:0 0 auto}
  .od-menu.comprar .od-m-alert{background:linear-gradient(180deg,#4dffa0,#1fc96e);color:#04210f}
  .od-menu.vender .od-m-alert{background:linear-gradient(180deg,#ff8a95,#e03546);color:#2a0509}

  /* La ficha */
  /* [CORREGIDO] Al escribir la cantidad aparecía el resumen y la
     ficha crecía hasta salirse por abajo, ocultando el botón.
     Ahora se ancla al borde inferior con su propio scroll. */
  .od-ficha{width:min(330px, calc(100vw - 20px));
    max-height:min(78vh, calc(100vh - 24px));
    overflow-y:auto;overscroll-behavior:contain;padding:15px}
  /* [CORREGIDO] En las ventas el porcentaje se montaba encima de la
     X y se comía el clic. Ahora la X va por encima de todo y el
     porcentaje deja su sitio libre. */
  .od-x{position:absolute;top:11px;right:11px;width:32px;height:32px;border-radius:9px;
    display:grid;place-items:center;padding:0;cursor:pointer;font-size:13px;z-index:20;
    background:rgba(255,255,255,.08);border:1px solid #3a424c;color:#b7bdc6}
  .od-x:hover{background:rgba(255,255,255,.14);color:#eaecef}
  .od-cab{display:flex;align-items:flex-start;gap:10px;margin-bottom:6px;padding-right:44px;cursor:move;user-select:none;-webkit-user-select:none;touch-action:none}
  .od-ic{font-size:17px;display:flex;align-items:center;margin-top:1px}
  .od-ic-img{width:19px;height:19px;display:block;object-fit:contain}
  .od-ficha.comprar .od-ic{color:#2ee86a}
  .od-ficha.vender .od-ic{color:#f6465d}
  .od-tit b{display:block;font-family:var(--display,sans-serif);font-weight:800;
    font-size:15px;line-height:1.1;letter-spacing:.2px;color:#eaecef}
  /* Long/Short del mismo color que la flecha de la esquina */
  .od-ficha.comprar .od-tit b{color:#2ee86a}
  .od-ficha.vender  .od-tit b{color:#f6465d}
  .od-tit span{display:block;font-family:var(--mono,monospace);font-weight:700}
  .od-tit .od-coin{font-size:14px;color:#eaecef;margin-top:4px;letter-spacing:.4px}
  .od-tit .od-sub-px{font-size:12.5px;color:var(--ink2,#a9b2bd);margin-top:2px}
  /* El porcentaje: el dato que decide, bien visible */
  .od-pct-grande{margin-left:auto;text-align:right;flex:0 0 auto;margin-top:1px}
  .od-pct-grande b{display:block;font-family:var(--display,sans-serif);font-weight:800;
    font-size:25px;line-height:1;color:#2ee86a !important}
  .od-pct-grande span{display:block;font-family:var(--sans,sans-serif);font-size:10px;
    color:#3ee88a;margin-top:2px}
  .od-pct-grande .od-disp-val{font-size:22px;font-variant-numeric:tabular-nums;
    white-space:nowrap;max-width:150px;overflow:hidden;text-overflow:ellipsis}
  .od-dist{font-family:var(--mono,monospace);font-size:10px;color:#7d8794;margin-bottom:13px}
  .od-saldo{display:block;margin-top:5px;font-family:var(--mono,monospace);font-size:10.5px;color:#8b96a3}
  .od-saldo b{color:#eaecef}
  .od-mkt-nota{margin:0 0 13px;padding:9px 11px;border-radius:9px;font-family:var(--sans,sans-serif);font-size:11px;line-height:1.5;color:#c4ccd4;background:rgba(232,184,75,.08);border:1px solid rgba(232,184,75,.28)}
  .od-mkt-nota b{color:var(--gold,#E8B84B)}
  .od-saldo.alerta{padding:8px 10px;margin-top:7px;border-radius:8px;
    background:rgba(232,184,75,.1);border:1px solid rgba(232,184,75,.3);
    font-family:var(--sans,sans-serif);font-size:11px;color:var(--gold,#E8B84B);line-height:1.45}

  .od-campo{margin-bottom:13px}
  .od-campo label{display:block;font-family:var(--mono,monospace);font-size:9px;
    color:#5c6672;text-transform:uppercase;letter-spacing:1.1px;margin-bottom:6px}
  .od-inp-fila{display:flex;align-items:center;gap:8px;padding:0 11px;border-radius:10px;
    background:#0b0e12;border:1px solid #2b3139}
  .od-inp-fila:focus-within{border-color:var(--gold-soft,#C9A84B)}
  .od-inp{flex:1;min-width:0;background:transparent;border:none;outline:none;
    color:#eaecef;font-family:var(--mono,monospace);font-size:15px;font-weight:700;
    padding:11px 0;min-height:44px}
  /* Sin las flechitas de incremento */
  .od-inp::-webkit-outer-spin-button,.od-inp::-webkit-inner-spin-button{
    -webkit-appearance:none;margin:0}
  .od-inp[type=number]{-moz-appearance:textfield}
  .od-unidad{font-family:var(--mono,monospace);font-size:11px;color:#7d8794;flex:0 0 auto}

  .od-rango{width:100%;margin:13px 0 14px;height:4px;border-radius:3px;
    -webkit-appearance:none;appearance:none;background:#2b3139;cursor:pointer}
  .od-rango::-webkit-slider-thumb{-webkit-appearance:none;width:17px;height:17px;
    border-radius:50%;background:var(--gold,#E8B84B);cursor:pointer;
    box-shadow:0 2px 6px rgba(0,0,0,.5)}
  .od-rango::-moz-range-thumb{width:17px;height:17px;border:none;border-radius:50%;
    background:var(--gold,#E8B84B);cursor:pointer}
  .od-pcts{display:flex;gap:5px}
  .od-pct{flex:1;min-height:30px;border-radius:7px;cursor:pointer;
    background:rgba(255,255,255,.04);border:1px solid #2b3139;color:#8b96a3;
    font-family:var(--mono,monospace);font-size:10px;font-weight:700}
  .od-pct.on,.od-pct:hover{border-color:var(--gold-soft,#C9A84B);color:var(--gold,#E8B84B)}

  /* Lado Long/Short, estilo Spot (solo a mercado) */
  .od-side{display:flex;gap:7px;margin-bottom:12px}
  .od-side-b{flex:1;min-height:46px;border-radius:10px;cursor:pointer;border:1px solid #2b3139;
    background:rgba(255,255,255,.03);color:#9aa4b0;display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:1px;line-height:1.1;
    font-family:var(--display,sans-serif);font-weight:800;font-size:13px}
  .od-side-b small{font-weight:600;font-size:9.5px;color:#6b7580;letter-spacing:.3px}
  .od-side-b.long.on{background:rgba(46,232,106,.14);border-color:#2ee86a;color:#4dffa0}
  .od-side-b.short.on{background:rgba(255,91,110,.14);border-color:#ff5b6e;color:#ff8a95}
  .od-side-b.on small{color:inherit;opacity:.85}
  .od-modo{display:flex;gap:7px;margin:-6px 0 12px}
  .od-modo-b{flex:1;min-height:34px;border-radius:9px;cursor:pointer;border:1px solid #2b3139;background:rgba(255,255,255,.03);color:#9aa4af;font-weight:700;font-size:12.5px;letter-spacing:.2px}
  .od-modo-b.on{background:rgba(232,184,75,.14);border-color:#E8B84B;color:#f4d089}

  .od-modos{display:flex;flex-direction:column;gap:6px}
  .od-modo{text-align:left;padding:10px 12px;border-radius:10px;cursor:pointer;
    background:rgba(255,255,255,.03);border:1px solid #2b3139}
  .od-modo.on{background:rgba(232,184,75,.1);border-color:var(--gold,#E8B84B)}
  .od-modo b{display:block;font-family:var(--display,sans-serif);font-weight:700;
    font-size:12.5px;color:#eaecef;margin-bottom:2px}
  .od-modo.on b{color:var(--gold,#E8B84B)}
  .od-modo span{display:block;font-family:var(--sans,sans-serif);font-size:10.5px;
    color:#7d8794;line-height:1.4}

  .od-toggle{width:100%;display:flex;align-items:center;justify-content:space-between;
    min-height:38px;padding:0 12px;border-radius:9px;cursor:pointer;
    background:rgba(255,255,255,.03);border:1px solid #2b3139;color:#b7bdc6;
    font-family:var(--sans,sans-serif);font-size:12px}
  .od-toggle span em{font-style:normal;color:#7d8794;font-size:11px}
  .od-toggle .od-fl{font-style:normal;font-size:10px;color:#5c6672;transition:transform .2s}
  .od-opcional.abierto .od-fl{transform:rotate(180deg)}
  .od-sl{display:none;margin-top:8px}
  .od-opcional.abierto .od-sl{display:block}
  .od-nota{margin-top:6px;font-family:var(--sans,sans-serif);font-size:10.5px;
    color:#7d8794;line-height:1.45}

  .od-resumen{display:none;margin-bottom:12px;padding:11px;border-radius:10px;
    background:rgba(0,0,0,.35);border:1px solid #232a33}
  .od-resumen.lleno{display:block}
  .od-r-fila{display:flex;justify-content:space-between;gap:9px;padding:3px 0}
  .od-r-fila span{font-family:var(--sans,sans-serif);font-size:11.5px;color:#8b96a3}
  .od-r-fila b{font-family:var(--mono,monospace);font-size:12px;color:#eaecef}

  .od-confirmar{width:100%;min-height:46px;border-radius:11px;cursor:pointer;border:none;
    font-family:var(--display,sans-serif);font-weight:800;font-size:14px}
  .od-ficha.comprar .od-confirmar{background:linear-gradient(180deg,#4dffa0,#1fc96e);
    color:#04210f;box-shadow:0 4px 0 #157a44}
  .od-ficha.vender .od-confirmar{background:linear-gradient(180deg,#ff8a95,#e03546);
    color:#2a0509;box-shadow:0 4px 0 #8f1f2b}
  .od-confirmar.aviso{background:linear-gradient(180deg,#f7db8d,#E8B84B 50%,#c79426) !important;
    color:#3a2800 !important;box-shadow:0 4px 0 #8f6a1a !important}
  .od-confirmar:disabled{opacity:.4;cursor:not-allowed;box-shadow:none}
  .od-aviso{margin-top:9px;text-align:center;font-family:var(--sans,sans-serif);
    font-size:10px;color:#5c6672;line-height:1.4}
  .od-error{margin-bottom:9px;padding:9px 11px;border-radius:9px;
    background:rgba(246,70,93,.12);border:1px solid rgba(246,70,93,.35);
    font-family:var(--sans,sans-serif);font-size:11.5px;color:#ff6b7a}

  /* En modo aviso sobran la cantidad y el stop */
  .od-ficha.solo-aviso .od-cantidad,
  .od-ficha.solo-aviso .od-opcional{display:none}

  .od-fin{text-align:center;padding:14px 4px}
  .od-fin-ic{width:52px;height:52px;margin:0 auto 12px;border-radius:50%;
    display:grid;place-items:center;font-size:25px;
    background:rgba(46,232,106,.15);color:#2ee86a;border:2px solid rgba(46,232,106,.5)}
  .od-fin b{display:block;font-family:var(--display,sans-serif);font-weight:800;
    font-size:16px;color:#eaecef;margin-bottom:6px}
  .od-fin span{display:block;font-family:var(--sans,sans-serif);font-size:12px;
    color:#8b96a3;line-height:1.5;margin-bottom:14px}

  /* El aviso cuando el precio llega */
  .od-toast.od-toast-spot{align-items:flex-start;max-width:min(460px,calc(100vw - 24px));border-color:rgba(232,184,75,.55)}
  .od-toast .od-t-body{display:flex;flex-direction:column;gap:5px;min-width:0}
  .od-toast .od-t-body > span{font-size:12.5px;line-height:1.45;color:#c4ccd4}
  .od-toast .od-t-body > span b{color:#E8B84B}
  .od-toast .od-t-btns{display:flex;gap:8px;flex-wrap:wrap;margin-top:4px}
  .od-toast .od-t-go{display:inline-flex;align-items:center;height:32px;padding:0 13px;border-radius:9px;background:linear-gradient(180deg,#f7db8d,#E8B84B 45%,#c79426);color:#241503;font-weight:700;font-size:12.5px;text-decoration:none}
  .od-toast .od-t-mute{height:32px;padding:0 11px;border-radius:9px;background:rgba(255,255,255,.05);border:1px solid #3a424c;color:#a7b0bb;font-size:12px;cursor:pointer}
  .od-toast .od-t-mute:hover{color:#eaecef;border-color:#6b7480}
  .od-toast{position:fixed;left:50%;transform:translateX(-50%);bottom:20px;z-index:9880;
    display:flex;align-items:center;gap:11px;max-width:calc(100vw - 24px);
    padding:12px 14px;border-radius:13px;
    background:linear-gradient(165deg,rgba(22,28,38,.99),rgba(11,15,22,.99));
    border:1.5px solid #3a424c;box-shadow:0 14px 44px rgba(0,0,0,.8);
    animation:odSube .3s ease both}
  @keyframes odSube{from{opacity:0;transform:translateX(-50%) translateY(14px)}
                    to{opacity:1;transform:translateX(-50%)}}
  .od-toast.comprar{border-color:rgba(46,232,106,.55)}
  .od-toast.vender{border-color:rgba(246,70,93,.55)}
  .od-t-ic{font-size:16px;flex:0 0 auto}
  .od-t-ic svg{width:16px;height:16px;display:block}
  .od-toast.comprar .od-t-ic{color:#2ee86a}
  .od-toast.vender .od-t-ic{color:#f6465d}
  .od-toast b{display:block;font-family:var(--display,sans-serif);font-weight:800;
    font-size:13px;color:#eaecef}
  .od-toast span{display:block;font-family:var(--sans,sans-serif);font-size:11px;color:#8b96a3}
  .od-t-x{width:26px;height:26px;flex:0 0 auto;border-radius:7px;cursor:pointer;
    display:grid;place-items:center;padding:0;font-size:11px;
    background:rgba(255,255,255,.06);border:1px solid #3a424c;color:#8b96a3}

  /* La ventana de pasos: no cabía en el botón */
  #od-pasos{position:fixed;inset:0;z-index:9910;display:flex;
    align-items:center;justify-content:center;padding:16px}
  .od-p-fondo{position:absolute;inset:0;background:rgba(3,5,8,.88)}
  .od-p-caja{position:relative;width:100%;max-width:320px;padding:26px 22px;
    border-radius:18px;text-align:center;
    background:linear-gradient(165deg,rgba(22,28,38,.99),rgba(11,15,22,.99));
    border:1.5px solid #3a424c;box-shadow:0 20px 60px rgba(0,0,0,.85)}
  .od-p-caja.comprar{border-color:rgba(46,232,106,.5)}
  .od-p-caja.vender{border-color:rgba(246,70,93,.5)}
  .od-p-spin{width:38px;height:38px;margin:0 auto 15px;border-radius:50%;
    border:2.5px solid rgba(232,184,75,.16);border-top-color:var(--gold,#E8B84B);
    animation:odGira .85s linear infinite}
  @keyframes odGira{to{transform:rotate(360deg)}}
  .od-p-caja b{display:block;font-family:var(--display,sans-serif);font-weight:800;
    font-size:15px;color:#eaecef;margin-bottom:7px;line-height:1.35}
  .od-p-caja span{display:block;font-family:var(--sans,sans-serif);font-size:11.5px;
    color:#8b96a3;line-height:1.5}

  /* La ventana de confirmar cancelación */
  .od-confirmar-box{position:fixed;inset:0;z-index:9900;display:flex;
    align-items:center;justify-content:center;padding:16px}
  .od-cb-fondo{position:absolute;inset:0;background:rgba(3,5,8,.86)}
  .od-cb-caja{position:relative;width:100%;max-width:330px;padding:22px 20px;
    border-radius:18px;text-align:center;
    background:linear-gradient(165deg,rgba(22,28,38,.99),rgba(11,15,22,.99));
    border:1.5px solid #3a424c;box-shadow:0 20px 60px rgba(0,0,0,.85);
    animation:odEntra .2s ease both}
  .od-cb-caja.comprar{border-color:rgba(46,232,106,.5)}
  .od-cb-caja.vender{border-color:rgba(246,70,93,.5)}
  .od-cb-ic{width:48px;height:48px;margin:0 auto 13px;border-radius:50%;
    display:grid;place-items:center;font-size:21px;
    background:rgba(232,184,75,.14);color:var(--gold,#E8B84B);
    border:2px solid rgba(232,184,75,.4)}
  .od-cb-caja b{display:block;font-family:var(--display,sans-serif);font-weight:800;
    font-size:16px;color:#eaecef;margin-bottom:6px}
  .od-cb-caja > span{display:block;font-family:var(--mono,monospace);font-size:12px;
    color:#8b96a3;margin-bottom:18px}
  .od-cb-acts{display:flex;gap:8px}
  .od-cb-no,.od-cb-si{flex:1;min-height:44px;border-radius:11px;cursor:pointer;
    font-family:var(--display,sans-serif);font-weight:700;font-size:13px}
  .od-cb-no{background:transparent;border:1px solid #3a424c;color:#b7bdc6}
  .od-cb-si{border:none;background:linear-gradient(180deg,#ff8a95,#e03546);
    color:#2a0509;font-weight:800;box-shadow:0 3px 0 #8f1f2b}

  @media(max-width:560px){
    /* En el móvil la ficha va abajo, a lo ancho */
    .od-ficha{position:fixed !important;left:8px !important;right:8px !important;
      top:auto !important;bottom:10px !important;width:auto !important;
      max-height:min(76dvh, 600px);
      display:flex;flex-direction:column;padding-bottom:0}
    /* [CORREGIDO] El botón quedaba bajo el borde al crecer la ficha.
       Ahora el contenido hace scroll y el botón se queda pegado
       abajo, siempre visible. */
    .od-ficha .od-confirmar{position:sticky;bottom:0;flex:0 0 auto;
      margin-top:auto;z-index:5}
    .od-ficha .od-aviso{flex:0 0 auto;padding-bottom:13px;
      background:rgba(11,15,22,.96)}
    .od-menu{width:196px}
  }`;
  document.head.appendChild(s);
}
