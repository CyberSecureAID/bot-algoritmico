// liquidity.js — Liquidity Pools 2.0
//
// Traducción a JavaScript del indicador Pine Script de Jesús.
// Detecta bloques de órdenes (order blocks) y reparte el volumen dentro
// de cada uno en rejillas, para ver DÓNDE se concentró la liquidez.
//
// COLORES ORIGINALES DEL INDICADOR (respetados tal cual):
//   #ff0000  volumen alto        (rojo)
//   #fbff00  volumen medio       (amarillo)
//   #15ff00  volumen bajo        (verde)
//   #0037ff  bloque bajista      (azul)

import * as ethers from './vendor/ethers-6.13.4.min.js?v=129';
import * as wallet from './wallet.js?v=130';
import { montarBarra } from './niveles/barra.js?v=83';   // la misma barra de herramientas de Smart Pools
import { N } from './niveles/estado.js?v=1';            // estado compartido del dibujo (para aislar por sección)
import { PARES, pintarIcono } from './niveles/config.js?v=2';        // catálogo ÚNICO de monedas (las tres secciones)
import { montarCapaCanvas } from '../../modules/indicadores/capa.js?v=22';   // indicadores de Multichart (overlays + oscilador)
import { pintarCruceta } from './niveles/cruceta.js?v=8';
import { abrirSelectorPares } from './niveles/selector-pares.js?v=12';   // selector de monedas compartido (misma lista en toda la seccion)   // cruceta UNIFORME de toda la seccion (misma que el resto de graficas)
import { montarAjustes, pintarVela, cerrarVelas, tipoCanvas } from './ajustes-grafica.js?v=6';
import { botonTipo, crearReplay, velasConReplay } from './velas-replay.js?v=13';   // tipo de vela + replay (los mismos de Chart)   // ⚙ ajustes compartidos: SOLO velas y cursor (la cuadricula aqui la manda el mapa de calor)
import { fmtPrecio as fmtPrecioU, pintarEjePrecio } from './precio.js?v=3';   // formato de precio y eje UNIFORMES de la plataforma
import { discEs, botonIdiomaDisc } from './disc-idioma.js?v=169';   // botón ES / EN de la ventana de ayuda

/* ══════════════════════════════════════════════════════════════
   SUSCRIPCIÓN A LAS HERRAMIENTAS PRO

   El acceso va ligado a la WALLET: quien paga entra al momento, sin
   que nadie tenga que aprobar nada a mano. Se comprueba contra el
   contrato cada vez que se abre la herramienta.

   [PENDIENTE] Poner aquí la dirección cuando se despliegue el
   contrato DecFreedomPro.sol. Mientras esté vacío, el acceso queda
   abierto para todos: así se puede seguir probando la herramienta.
   ══════════════════════════════════════════════════════════════ */
const PRO = '';   // ← dirección del contrato

const ABI_PRO = [
  'function planes(uint8) view returns (uint32 dias, uint32 precioUsd, bool activo)',
  'function costeEnBnb(uint8) view returns (uint256)',
  'function costeEnUsdt(uint8) view returns (uint256)',
  'function comprarConBnb(uint8 plan) payable',
  'function comprarConUsdt(uint8 plan)',
  'function tieneAcceso(address) view returns (bool)',
  'function estadoDe(address) view returns (uint64 hasta, uint256 quedan)',
  'function pausado() view returns (bool)'
];



const $ = (id) => document.getElementById(id);
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ══════════════════════════════════════════════════════════════
   LOS COLORES DEL INDICADOR
   Salen del Pine Script original, con su transparencia:
     obHighVolumeColor   = color.new(#ff0000, 23)
     obMediumVolumeColor = color.new(#fbff00, 36)
     obLowVolumeColor    = color.new(#15ff00, 75)
     bearish             = color.new(#0037ff, 50)
   En Pine la transparencia va de 0 (opaco) a 100 (invisible),
   así que la opacidad CSS es (100 - t) / 100.
   ══════════════════════════════════════════════════════════════ */
const COL = {
  /* Las transparencias del Pine original, rebajadas un poco: en
     TradingView el gráfico es más grande y aguanta más carga de color.
     Aquí, con las velas debajo, hay que poder verlas. */
  alto:  { hex: '#ff0000', op: 0.46 },   // original 0.77
  medio: { hex: '#fbff00', op: 0.38 },   // original 0.64
  bajo:  { hex: '#15ff00', op: 0.20 },   // original 0.25
  bear:  { hex: '#0037ff', op: 0.50 }
};
const rgba = (c) => {
  const n = parseInt(c.hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${c.op})`;
};

/* Monedas disponibles, con su par en Binance. */
/* El campo `cg` es el identificador en CoinGecko, para el logo. */
/* [UNIFICADO] La lista de monedas vive en niveles/config.js, compartida por
   las tres secciones. Antes había una lista local (distinta) aquí. */
/* PARES se importa arriba (ver import de ./niveles/config.js). */
const TFS = [
  { id: '1m',  n: '1m' },
  { id: '3m',  n: '3m' },
  { id: '5m',  n: '5m' },
  { id: '15m', n: '15m' },
  { id: '30m', n: '30m' },
  { id: '1h',  n: '1H' },
  { id: '2h',  n: '2H' },
  { id: '4h',  n: '4H' },
  { id: '6h',  n: '6H' },
  { id: '12h', n: '12H' },
  { id: '1d',  n: '1D' },
  { id: '1w',  n: '1W' }
];

let _od = null;              // módulo de órdenes
let _barra = null;           // barra de herramientas compartida (Smart Pools)
let _zonasOd = [];           // dónde pulsar para cancelar
let _par = 'BNB';
let _soloOp = false;          // filtro del selector: solo las operables
let _operables = null;        // símbolos con contrato en BNB Chain (tokens.js)
let _tf = '1h';

/* ══════════════════════════════════════════════════════════════
   ESTADO DE LA VISTA

   El gráfico no se dibuja entero: se dibuja una VENTANA sobre los
   datos. Arrastrar mueve esa ventana; el zoom la ensancha o la
   estrecha. Como el mapa de liquidaciones se pinta con las mismas
   coordenadas que las velas, queda pegado a ellas pase lo que pase.
   ══════════════════════════════════════════════════════════════ */
const V = {
  velas: [],          // todos los datos descargados
  mapa: null,         // el mapa ya calculado
  desde: 0,           // primera vela visible
  ancho: 150,         // cuántas velas caben
  yMin: 0, yMax: 0,   // rango de precio visible (base)
  autoY: true,        // ¿la escala vertical se ajusta sola?
  zoomY: 1,           // escala vertical del usuario (arrastrar el eje de precio, como TradingView/Institutional)
  dragEsc: false,     // ¿se está arrastrando sobre el eje de precio?
  apal: 'todos',      // filtro de apalancamiento
  intensidad: 0.55,       // al mínimo: así se parece más a la referencia
  verPerfil: false,       // el perfil de volumen, apagado por defecto
  verMapa: true,
  arrastrando: false,
  x0: 0, y0: 0,
  cruzX: -1, cruzY: -1,    // dónde está el puntero, para la cruz

  /* Tachuelas de zonas de alta liquidez (banda del perfil) */
  tachuelas: [],           // hitboxes recalculados en cada dibujo
  tachAbierta: null,       // índice de la tachuela desplegada, o null
  perfil: [],              // perfil de volumen de lo visible (compra/venta), para las etiquetas
  tachCerrar: null,        // hitbox de la X de la tarjeta abierta
  tachPanel: null,         // hitbox de la tarjeta abierta (para consumir clics)

  /* ── DIBUJO ──
     Las líneas se guardan en PRECIO y TIEMPO, no en píxeles. Así se
     quedan pegadas al gráfico cuando se hace zoom o se arrastra, que
     es lo que se espera de una herramienta de análisis. */
  herramienta: null,       // null | 'linea' | 'horizontal' | 'fibo'
  dibujos: [],
  enCurso: null
};

/* Los niveles de Fibonacci de siempre. */
const FIBO = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

/* ══════════════════════════════════════════════════════════════
   EL MOTOR — MAPA DE LIQUIDACIONES

   Así es como funcionan estas herramientas de verdad (CoinGlass,
   TradingDifferent y las demás):

   1. Por cada vela se asume que se abrieron posiciones a ese precio.
      El tamaño se estima con el volumen de esa vela.

   2. Esas posiciones llevan apalancamiento. Se reparten según lo que
      se usa de verdad en el mercado: x10 y x25 son lo más común, x100
      es minoría pero deja los niveles más cercanos al precio.

   3. Se calcula dónde saltaría cada una:
        LARGO  → entrada × (1 − 1/apalancamiento)
        CORTO  → entrada × (1 + 1/apalancamiento)

   4. Todo eso se acumula en una rejilla de precio × tiempo. Cada celda
      suma cuánto dinero se liquidaría ahí.

   5. Las posiciones cuyo nivel ya fue tocado por el precio DESAPARECEN:
      ya se liquidaron. Eso es lo que hace que el mapa "se consuma" por
      donde pasa el precio, igual que en las herramientas de pago.

   IMPORTANTE: son estimaciones a partir de precio y volumen, no datos
   del motor de liquidación de ningún exchange. Nadie publica eso.
   ══════════════════════════════════════════════════════════════ */

/* Reparto de apalancamiento. Suma 1. */
const APALANCAMIENTOS = [
  { x: 10,  peso: 0.34 },
  { x: 25,  peso: 0.29 },
  { x: 50,  peso: 0.21 },
  { x: 100, peso: 0.16 }
];

const FILAS = 260;      // resolución vertical del mapa

/* El mapa se calcula UNA vez sobre todos los datos, guardando cada
   nivel por separado. Así, al mover o hacer zoom, no hay que volver a
   calcular nada: solo se vuelve a pintar lo que entra en pantalla. */
/* ══════════════════════════════════════════════════════════════
   DÓNDE ESTÁ LA LIQUIDEZ DE VERDAD

   La liquidez no está repartida por igual: se concentra en sitios
   concretos, y son estos:

   1. MÁXIMOS Y MÍNIMOS (swing highs/lows)
      Encima de un máximo visible están los stops de los cortos y las
      órdenes de quien espera la ruptura. Debajo de un mínimo, igual
      con los largos. Cuanto más obvio el nivel, mayor el montón.

   2. NIVELES TOCADOS VARIAS VECES
      Un techo probado tres veces acumula el triple de órdenes que uno
      tocado una sola vez. Ahí es donde se forman los muros.

   3. LA BASE DE LOS IMPULSOS
      Cuando arranca un movimiento fuerte, en su origen quedan órdenes
      sin ejecutar. El precio suele volver a buscarlas.

   4. VACÍOS DE LIQUIDEZ (velas de cuerpo grande)
      Una vela enorme deja un hueco que el mercado no negoció bien.
      Esos huecos actúan como imán: el precio vuelve a rellenarlos.

   5. LIQUIDACIONES POR APALANCAMIENTO
      Y encima de todo eso, los niveles donde saltan las posiciones
      apalancadas.
   ══════════════════════════════════════════════════════════════ */



/** Encuentra los máximos y mínimos relevantes del gráfico. */
function pivotes(velas, radio) {
  const altos = [], bajos = [];
  for (let i = radio; i < velas.length - radio; i++) {
    let esAlto = true, esBajo = true;
    for (let j = i - radio; j <= i + radio; j++) {
      if (j === i) continue;
      if (velas[j].h >= velas[i].h) esAlto = false;
      if (velas[j].l <= velas[i].l) esBajo = false;
      if (!esAlto && !esBajo) break;
    }
    if (esAlto) altos.push({ i, p: velas[i].h, t: velas[i].t });
    if (esBajo) bajos.push({ i, p: velas[i].l, t: velas[i].t });
  }
  return { altos, bajos };
}

function construirMapa(velas) {
  if (velas.length < 40) return null;

  const his = velas.map((v) => v.h), los = velas.map((v) => v.l);
  const pAlto = Math.max(...his), pBajo = Math.min(...los);
  const margen = (pAlto - pBajo) * 0.22;
  /* Hacia ABAJO se garantiza cubrir las liquidaciones de longs de 10x (caen en ~0.9*precio). En
     monedas poco volatiles (BTC, BNB) el 22% del rango se quedaba corto: el grid terminaba justo
     debajo del precio y toda liquidacion mas abajo se descartaba (fila negativa), por eso NO habia
     heatmap debajo del precio y, si caia, te quedabas sin indicador. Se toma el mayor entre el 22%
     del rango y el 13% del precio: en monedas volatiles manda el rango (sin cambio visual), en las
     estables baja lo justo para que el mapa llegue por debajo del precio. Arriba no cambia. */
  const margenAb = Math.max(margen, pBajo * 0.13);
  const yMax = pAlto + margen, yMin = Math.max(0, pBajo - margenAb);
  const alturaFila = (yMax - yMin) / FILAS;
  const filaDe = (p) => Math.floor((p - yMin) / alturaFila);
  const rango = pAlto - pBajo;

  const niveles = {};
  APALANCAMIENTOS.forEach(({ x }) => {
    niveles[x] = Array.from({ length: velas.length }, () => new Float32Array(FILAS));
  });

  /* ══════════════════════════════════════════════════════════════
     REFUERZO POR ESTRUCTURA

     No se dibuja nada aparte. Lo que se hace es un MULTIPLICADOR por
     altura: las filas que coinciden con máximos y mínimos donde el
     precio rebotó valen más. Así, cuando una liquidación cae ahí, sube
     a naranja o rojo, y el dibujo sigue saliendo de las velas.

     Cuantas más veces se tocó un nivel, más pesa: un techo probado
     tres veces acumula muchísimo más que uno tocado una vez.
     ══════════════════════════════════════════════════════════════ */
  const refuerzo = new Float32Array(FILAS).fill(1);
  const { altos, bajos } = pivotes(velas, 3);
  const tol = (pAlto - pBajo) * 0.006;

  /* Cada pivote aporta según lo importante que sea:
       · cuántas veces se tocó ese nivel
       · el tamaño de la mecha (una mecha larga = mucha liquidez barrida)
       · el volumen de esa vela
     Los extremos absolutos del gráfico —el máximo y el mínimo de todo
     el rango— reciben un extra: son los niveles que todo el mundo mira. */
  /* ══════════════════════════════════════════════════════════════
     SOLO LOS NIVELES QUE IMPORTAN

     Antes se marcaba CADA pivote, y en 500 velas hay decenas. Salían
     bandas rojas por todas partes y el gráfico dejaba de informar: si
     todo es importante, nada lo es.

     Ahora se puntúa cada nivel y se quedan SOLO LOS 6 MEJORES. Un
     trader puede leer seis niveles; sesenta, no.
     ══════════════════════════════════════════════════════════════ */
  const candidatos = [];

  const puntuar = (piv, lista) => {
    const toques = lista.filter((o) => Math.abs(o.p - piv.p) <= tol).length;
    const v = velas[piv.i];
    const esAlto = lista === altos;
    const mecha = esAlto ? (v.h - Math.max(v.o, v.c)) : (Math.min(v.o, v.c) - v.l);
    const relMecha = Math.min(1, mecha / ((pAlto - pBajo) * 0.022));

    // Volumen de esa vela comparado con el normal
    const volMedio = velas.reduce((a, x) => a + x.v, 0) / velas.length;
    const relVol = Math.min(2.2, v.v / Math.max(1e-9, volMedio));

    const extremo = (esAlto && Math.abs(piv.p - pAlto) < tol * 3) ||
                    (!esAlto && Math.abs(piv.p - pBajo) < tol * 3);

    /* La puntuación combina lo que de verdad hace un nivel importante:
       cuántas veces se tocó, qué mecha dejó, cuánto volumen movió y si
       es un extremo del rango. */
    let pts = toques * 2.4 + relMecha * 2.0 + relVol * 1.3;
    if (extremo) pts += 2.6;

    candidatos.push({ p: piv.p, pts, f: filaDe(piv.p), i: piv.i, esAlto, toques });
  };
  altos.forEach((p) => puntuar(p, altos));
  bajos.forEach((p) => puntuar(p, bajos));

  /* ══════════════════════════════════════════════════════════════
     MECHAS GRANDES — zonas de reacción fuerte

     Una mecha del 0,8% o más en una hora significa que el precio llegó
     ahí, encontró órdenes y fue rechazado con fuerza. Eso es una zona
     de liquidez, y va marcada aunque el nivel no sea de los seis
     mejores por otros motivos.

     Se mide en PORCENTAJE sobre el precio, no en valor absoluto: así
     funciona igual en BTC a 90.000 que en DOGE a 0,15.
     ══════════════════════════════════════════════════════════════ */
  /* El umbral es relativo al propio gráfico: la mecha tiene que ser
     grande COMPARADA CON LAS DEMÁS, no solo pasar de un porcentaje.
     En un mercado tranquilo el 0,8% es enorme; en uno volátil, normal. */
  const todasMechas = [];
  velas.forEach((v) => {
    const cA = Math.max(v.o, v.c), cB = Math.min(v.o, v.c);
    todasMechas.push((v.h - cA) / v.h, (cB - v.l) / Math.max(1e-9, v.l));
  });
  todasMechas.sort((a, b) => a - b);
  // El 6% más grande: son las que de verdad destacan
  const UMBRAL_MECHA = Math.max(0.008, todasMechas[Math.floor(todasMechas.length * 0.975)] || 0.008);

  /* [CORREGIDO] Las mechas se marcaban en un solo punto y luego el
     filtro de "9 niveles" las descartaba. Dos fallos:

     1. Una mecha del 743 al 717 es un RANGO entero de rechazo, no una
        línea. Se pinta toda la extensión de la mecha.
     2. Van directas al refuerzo, sin pasar por el filtro de niveles.
        Una mecha grande siempre es zona de liquidez: está comprobado
        que cuando el precio vuelve, reacciona. */
  /* ══════════════════════════════════════════════════════════════
     [CORREGIDO] REFUERZO CON TIEMPO (antes era eterno)

     El refuerzo era un multiplicador POR FILA sin noción de tiempo: una
     fila donde el precio rebotó brillaba en rojo a lo ancho de TODO el
     gráfico, antes de que el rebote existiera y después de que el precio
     ya se hubiera comido esa liquidez. Eso dejaba manchas rojas "placeholder"
     por donde el precio ya pasó, y rayas finas sin relación con lo que
     ocurría en cada momento.

     Ahora cada zona (pivote o mecha) tiene VENTANA: nace en su vela y
     muere cuando un cierre la ROMPE (cierre por encima de un techo, por
     debajo de un suelo). Un simple toque con rechazo no la mata: eso es
     una reacción, y la refuerza. Fuera de su ventana, no pinta nada.
     ══════════════════════════════════════════════════════════════ */
  const zonasEst = [];   // zonas estructurales con ventana de tiempo
  const barridaEn = (i, p, esTecho) => {           // 1.ª vela que CIERRA a través del nivel
    for (let j = i + 1; j < velas.length; j++) { const c = velas[j].c; if (esTecho ? c > p : c < p) return j; }
    return Infinity;
  };
  velas.forEach((v, idx) => {
    const cuerpoAlto = Math.max(v.o, v.c), cuerpoBajo = Math.min(v.o, v.c);

    [[(v.h - cuerpoAlto) / v.h, cuerpoAlto, v.h, true],
     [(cuerpoBajo - v.l) / Math.max(1e-9, v.l), v.l, cuerpoBajo, false]
    ].forEach(([rel, pA, pB, esSuperior]) => {
      if (rel < UMBRAL_MECHA) return;

      // Fuerza según el tamaño: al 2,5% ya es máxima
      const fuerza = 0.5 + Math.min(1, rel / (UMBRAL_MECHA * 2.4)) * 1.9;
      const fA = filaDe(Math.min(pA, pB));
      const fB = filaDe(Math.max(pA, pB));
      const extremo = esSuperior ? v.h : v.l;
      zonasEst.push({ tipo: 'mecha', fA, fB, fuerza, desde: idx, hasta: barridaEn(idx, extremo, esSuperior), p: extremo, esAlto: esSuperior, toques: 1 });
    });
  });

  // Los mejores, sin repetir niveles que estén pegados
  candidatos.sort((a, b) => b.pts - a.pts);
  const elegidos = [];
  for (const c of candidatos) {
    if (elegidos.length >= 9) break;
    if (elegidos.some((e) => Math.abs(e.f - c.f) < 9)) continue;
    elegidos.push(c);
  }

  // Y se marcan, con fuerza proporcional a su puntuación (con ventana de tiempo)
  const ptsMax = elegidos.length ? elegidos[0].pts : 1;
  elegidos.forEach((c) => {
    const rel = c.pts / ptsMax;                 // 0 a 1
    const fuerza = 1.5 + rel * 4.5;             // el mejor llega al rojo
    zonasEst.push({ tipo: 'pivote', f: c.f, fuerza, desde: c.i, hasta: barridaEn(c.i, c.p, c.esAlto), p: c.p, esAlto: c.esAlto, toques: c.toques || 1 });
  });

  /* NIVELES DE REACCION relevantes (los pivotes de mayor puntuacion, bien separados). Solo la lista:
     el dibujo lo hace el propio heatmap como una CUNA que nace en el borde derecho y se afina hacia
     la izquierda (ver el pintado). */
  const reaccion = [];
  for (const c of candidatos) {
    if (reaccion.length >= 10) break;
    if (reaccion.some((r) => Math.abs(r.f - c.f) < 12)) continue;   // bien separados: dos cunas nunca se funden en una masa
    reaccion.push({ p: c.p, f: c.f, rel: Math.min(1, c.pts / (candidatos[0].pts || 1)) });
  }

  /* Refuerzo POR COLUMNA: cada zona multiplica solo las columnas de su
     ventana [desde, hasta). Las columnas sin zona quedan en null (= ×1).
     El pivote se extiende ±3 filas con caída gaussiana (cúmulo, no raya);
     la mecha marca toda su extensión, más fuerte en el extremo. */
  const refuerzoCol = new Array(velas.length).fill(null);
  zonasEst.forEach((z) => {
    const fin = Math.min(velas.length, z.hasta);
    for (let c = z.desde; c < fin; c++) {
      let rc = refuerzoCol[c]; if (!rc) { rc = new Float32Array(FILAS).fill(1); refuerzoCol[c] = rc; }
      if (z.tipo === 'pivote') {
        for (let d = -3; d <= 3; d++) { const f = z.f + d; if (f < 0 || f >= FILAS) continue; rc[f] = Math.max(rc[f], 1 + z.fuerza * Math.exp(-(d * d) / 3.2)); }
      } else {
        for (let f = z.fA - 1; f <= z.fB + 1; f++) { if (f < 0 || f >= FILAS) continue; const pos = (f - z.fA) / Math.max(1, z.fB - z.fA); rc[f] = Math.max(rc[f], 1 + z.fuerza * (0.62 + pos * 0.38)); }
      }
    }
    // El refuerzo plano (sin tiempo) se conserva solo como referencia/compat.
    if (z.tipo === 'pivote') { for (let d = -3; d <= 3; d++) { const f = z.f + d; if (f >= 0 && f < FILAS) refuerzo[f] = Math.max(refuerzo[f], 1 + z.fuerza * Math.exp(-(d * d) / 3.2)); } }
  });

  /* ── 5. LIQUIDACIONES POR APALANCAMIENTO ── */
  velas.forEach((v, ci) => {
    const medio = (v.h + v.l + v.c) / 3;
    const dinero = v.v * medio;
    if (!(dinero > 0)) return;
    const partLargo = v.c >= v.o ? 0.58 : 0.42;

    APALANCAMIENTOS.forEach(({ x, peso }) => {
      const base = dinero * peso;
      const rej = niveles[x];
      [[medio * (1 - 1 / x), base * partLargo],
       [medio * (1 + 1 / x), base * (1 - partLargo)]].forEach(([precio, monto]) => {
        const f = filaDe(precio);
        if (f < 0 || f >= FILAS) return;
        for (let cj = ci; cj < velas.length; cj++) {
          const w = velas[cj];
          if (precio <= w.h && precio >= w.l) break;
          rej[cj][f] += monto;
        }
      });
    });
  });

  /* ══════════════════════════════════════════════════════════════
     6. VOLUMEN REAL NEGOCIADO POR NIVEL  (perfil de volumen, dato REAL y testeable)

     Cada vela negocio v.v (volumen base de Binance) repartido en el rango [l,h] que cubrio.
     Se acumula por fila de precio sobre TODO el historial cargado. A diferencia de las
     liquidaciones (que se CONSUMEN al tocarse y por eso desaparecen por debajo tras una caida),
     el volumen negociado PERSISTE: ahi es donde el precio reacciono de verdad en el pasado y
     donde tiende a reaccionar otra vez. Esto da dos cosas:
       · contenido de heatmap GENUINO por DEBAJO del precio (zonas reaccionarias historicas),
       · el NUMERO REAL que muestran las etiquetas (volumen de verdad, no una acumulacion
         abstracta de miles de millones que no se puede testear).
     ══════════════════════════════════════════════════════════════ */
  const volFila = new Float64Array(FILAS);
  velas.forEach((v) => {
    if (!(v.v > 0)) return;
    const f1 = Math.max(0, filaDe(v.l)), f2 = Math.min(FILAS - 1, filaDe(v.h));
    const n = Math.max(1, f2 - f1 + 1), cuota = v.v / n;
    for (let f = f1; f <= f2; f++) volFila[f] += cuota;
  });
  // Techo de color del volumen: percentil 97 de las filas con volumen (no el maximo, que una
  // sola fila enorme aplastaria). Sirve para normalizar la capa de volumen al pintar.
  const volOrden = Array.from(volFila).filter((x) => x > 0).sort((a, b) => a - b);
  const volMax = volOrden.length ? (volOrden[Math.floor(volOrden.length * 0.97)] || volOrden[volOrden.length - 1]) : 0;

  return { niveles, velas, yMin, yMax, alturaFila, refuerzo, refuerzoCol, zonasEst, volFila, volMax, reaccion };
}

/** Suma los niveles según el filtro de apalancamiento activo. */
/* ══════════════════════════════════════════════════════════════
   [CORREGIDO] Aquí estaba el fallo. Los pools estructurales generan
   cifras muchísimo mayores que las liquidaciones, así que al sumarlos
   directamente aplastaban todo lo demás: el mapa denso desaparecía y
   solo quedaban cuatro bandas sueltas.

   La solución: cada capa se normaliza POR SEPARADO a 0-1 y luego se
   mezclan. Así conviven las dos:
     · las liquidaciones dan el mapa de fondo, denso, que llena la
       pantalla (azules y verdes)
     · los pools estructurales suben por encima y son los que llegan
       a rojo, porque es donde de verdad está la liquidez
   ══════════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════════
   [CORREGIDO] Los pools estructurales se pintaban como rectángulos
   horizontales sueltos y eso rompía el aspecto. Las barras de liquidez
   se forman DESDE CADA VELA hacia la derecha, no como bloques.

   Vuelve el motor de liquidaciones, que daba el dibujo correcto. Lo
   que aportan ahora los máximos y mínimos es solo PESO: si un nivel de
   liquidación cae donde el precio rebotó varias veces, se refuerza y
   sube a rojo. El rojo sale donde debe, sin romper el dibujo.
   ══════════════════════════════════════════════════════════════ */
function columnaDe(mapa, c, sinRefuerzo) {
  const out = new Float32Array(FILAS);
  const lista = V.apal === 'todos'
    ? APALANCAMIENTOS.map((a) => a.x)
    : [Number(V.apal)];
  lista.forEach((x) => {
    const col = mapa.niveles[x] && mapa.niveles[x][c];
    if (!col) return;
    for (let f = 0; f < FILAS; f++) out[f] += col[f];
  });
  /* El refuerzo por estructura se aplica AQUÍ, antes de que se calcule
     el máximo. Si se aplicaba al pintar, el máximo ya estaba fijado sin
     él y el efecto se perdía: por eso los picos no salían en rojo. */
  /* [CORREGIDO] Refuerzo de ESTA columna (con tiempo). Si la columna no
     tiene ninguna zona viva, no se multiplica nada. */
  if (!sinRefuerzo) {
    const rc = mapa.refuerzoCol ? mapa.refuerzoCol[c] : mapa.refuerzo;
    if (rc) for (let f = 0; f < FILAS; f++) out[f] *= rc[f];
  }
  return out;
}

/* ══════════════════════════════════════════════════════════════
   EN VIVO
   La última vela se refresca cada 10 segundos con datos reales de
   Binance. El mapa se recalcula y se vuelve a pintar sin mover la
   vista del usuario.
   ══════════════════════════════════════════════════════════════ */
let _vivo = null;
let _vivoPx = null;

/* ── Velas EN VIVO por WebSocket de Binance ──
   Afina el sondeo de 3 s: la vela en formación se mueve tick a tick (el cierre
   del kline ya es el último precio operado). El mapa de liquidez se recomputa
   solo al abrir/cerrar vela (no en cada tick). El sondeo de 3 s queda de resync.
   `t` en segundos, `v` volumen base, igual que traerVelas. ── */
let _lqStream = null, _lqStreamKey = '', _lqDrawPend = false;
function streamVelasLq(simbolo, tf, onK) {
  const url = `wss://stream.binance.com:9443/ws/${String(simbolo).toLowerCase()}@kline_${tf}`;
  let ws = null, cerrado = false, tmr = null;
  const abrir = () => {
    if (cerrado) return;
    try { ws = new WebSocket(url); } catch (_) { tmr = setTimeout(abrir, 2500); return; }
    ws.onmessage = (ev) => { try { const d = JSON.parse(ev.data); if (d && d.k) onK(d.k); } catch (_) {} };
    ws.onclose = () => { if (!cerrado) { clearTimeout(tmr); tmr = setTimeout(abrir, 2500); } };
    ws.onerror = () => { try { ws.close(); } catch (_) {} };
  };
  abrir();
  return { cerrar: () => { cerrado = true; clearTimeout(tmr); try { if (ws) ws.close(); } catch (_) {} } };
}
function conectarStreamLq() {
  const par = PARES.find((p) => p.id === _par) || PARES[0];
  if (!par || !par.s) return;
  const key = par.s + '|' + _tf;
  if (_lqStreamKey === key && _lqStream) return;
  if (_lqStream) { try { _lqStream.cerrar(); } catch (_) {} _lqStream = null; }
  _lqStreamKey = key;
  try { _lqStream = streamVelasLq(par.s, _tf, onKlineLq); } catch (_) { _lqStream = null; }
}
function lqDibujarVivo() { if (_lqDrawPend) return; _lqDrawPend = true; requestAnimationFrame(() => { _lqDrawPend = false; try { dibujar(); } catch (_) {} }); }
function onKlineLq(k) {
  if (!k || !V.velas || !V.velas.length || V.arrastrando || !V.mapa) return; if (V._rep && V._rep.tick()) return;   // replay activo: el stream no pinta
  const c = { t: Math.floor(k.t / 1000), o: +k.o, h: +k.h, l: +k.l, c: +k.c, v: +k.v, vb: +k.V };   // k.V = volumen taker buy en vivo
  if (!(c.c > 0)) return;
  const last = V.velas[V.velas.length - 1];
  let nueva = false;
  if (c.t === last.t) { V.velas[V.velas.length - 1] = c; }                                   // misma vela en formación
  else if (c.t > last.t) { V.velas.push(c); nueva = true; if (V.velas.length > 520) V.velas = V.velas.slice(-500); }   // nueva vela
  else return;                                                                               // vieja → ignorar
  if (nueva || k.x === true) { const m = construirMapa(V.velas); if (m) V.mapa = m; if (V._capa) try { V._capa.recalc(); } catch (_) {} }         // nueva/cierre → recomputa el mapa de liquidez (y los indicadores)
  lqDibujarVivo();                                                                            // vela en vivo (1/frame)
}

/* ── Cabecera: precio en vivo + rango de 24h de la moneda seleccionada.
   Es INDEPENDIENTE del motor del mapa: solo lee el ticker 24h de Binance y
   pinta la barra superior. No toca velas, ni mapa, ni zonas. ── */
async function actualizarCabeceraPrecio() {
  if (!document.getElementById('lq-px-now')) return;
  try {
    const par = PARES.find((p) => p.id === _par) || PARES[0];
    const r = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${par.s}`);
    const j = await r.json();
    const now = Number(j.lastPrice), hi = Number(j.highPrice), lo = Number(j.lowPrice), chg = Number(j.priceChangePercent);
    const now2 = document.getElementById('lq-px-now');
    if (now2 && isFinite(now) && now > 0) { now2.textContent = fmt(now); now2.className = 'lq-px-now ' + (isFinite(chg) && chg < 0 ? 'dn' : 'up'); }
    const eh = document.getElementById('lq-px-hi'); if (eh && isFinite(hi) && hi > 0) eh.textContent = fmt(hi);
    const el = document.getElementById('lq-px-lo'); if (el && isFinite(lo) && lo > 0) el.textContent = fmt(lo);
  } catch (_) {}
}

/* Calendario económico: si news.js no está cargado (p.ej. tras modularizar el
   área y no venir el index.html que lo traía), se carga al vuelo y luego abre.
   Mismo patrón que muros.js, para que las 3 pools se comporten igual. */
function abrirCalendarioSeguro() {
  const fn = () => { try { window.abrirCalendario && window.abrirCalendario(); } catch (_) {} };
  if (typeof window.abrirCalendario === 'function') { fn(); return; }
  if (document.getElementById('news-js-lazy')) { setTimeout(abrirCalendarioSeguro, 300); return; }
  const s = document.createElement('script'); s.id = 'news-js-lazy'; s.src = 'assets/js/news.js?v=10';
  s.onload = fn;
  document.head.appendChild(s);
}
function arrancarVivo() {
  clearInterval(_vivo);
  if (_lqStream) { try { _lqStream.cerrar(); } catch (_) {} _lqStream = null; _lqStreamKey = ''; }   // corta el stream anterior antes de recargar
  const idVivo = _cargaId;
  _vivo = setInterval(async () => {
    // Si ya se cambió de temporalidad, este reloj es de la carga vieja
    if (idVivo !== _cargaId) { clearInterval(_vivo); return; }
    if (!$('lq-caja') || V.arrastrando || !V.mapa) return;
    if (V._rep && V._rep.activo()) return;   // replay activo: sin resync
    try {
      const par = PARES.find((p) => p.id === _par) || PARES[0];
      const nuevas = await traerVelas(par.s, _tf, 3);
      if (!nuevas.length) return;

      /* [CORREGIDO] El precio salía desfasado unos céntimos porque se
         usaba el cierre de la vela en curso, que solo cambia cuando
         llega una vela nueva. El precio de VERDAD es el último operado,
         y ese lo da otro punto de la API. */
      try {
        const rp = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${par.s}`);
        const jp = await rp.json();
        const px = Number(jp.price);
        if (px > 0) {
          const u = nuevas[nuevas.length - 1];
          u.c = px;
          if (px > u.h) u.h = px;
          if (px < u.l) u.l = px;
        }
      } catch (_) {}

      let cambio = false;
      nuevas.forEach((nv) => {
        const i = V.velas.findIndex((x) => x.t === nv.t);
        if (i >= 0) { V.velas[i] = nv; cambio = true; }
        else if (nv.t > V.velas[V.velas.length - 1].t) { V.velas.push(nv); cambio = true; }
      });
      if (!cambio) return;

      if (V.velas.length > 520) V.velas = V.velas.slice(-500);
      const m2 = construirMapa(V.velas);
      // Solo se sustituye si el mapa nuevo es válido
      if (m2 && idVivo === _cargaId) { V.mapa = m2; dibujar(); }
    } catch (_) {}
  }, 3000);   // 3 s: el precio tiene que verse moverse
  conectarStreamLq();   // velas EN VIVO por WebSocket (el sondeo de 3 s queda de resync)
}

/* ══════════════════════════════════════════════════════════════
   DATOS — velas de Binance, que es pública y no pide clave
   ══════════════════════════════════════════════════════════════ */
async function traerVelas(simbolo, tf, n = 300) {
  const url = `https://api.binance.com/api/v3/klines?symbol=${simbolo}&interval=${tf}&limit=${n}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('sin datos');
  const j = await r.json();
  return j.map((x) => ({
    t: Math.floor(x[0] / 1000),
    o: Number(x[1]), h: Number(x[2]), l: Number(x[3]), c: Number(x[4]),
    v: Number(x[5]),
    vb: Number(x[9])            // volumen TAKER BUY (compra real); venta = v - vb
  }));
}

/* ══════════════════════════════════════════════════════════════
   PERFIL DE VOLUMEN REAL — cuanto se negocio de verdad en cada nivel

   Dato REAL y verificable (no una estimacion que cambie al azar): el VOLUMEN
   negociado por las velas EN VISTA, por nivel de precio, partido en COMPRA
   (taker buy = vb) y VENTA (v - vb). Las etiquetas salen en los niveles con
   mas volumen de lo que haya a la vista, por eso aparecen en CUALQUIER zoom y
   temporalidad (1m incluido) y no solo en zonas rojas. El mapa de calor NO se
   toca: esto solo alimenta las etiquetas de la derecha.
   ══════════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════════
   MUROS DE LIQUIDEZ — la MAGNITUD sale del propio mapa de calor.

   Antes el numero salia de un "perfil de volumen" recalculado en CADA
   frame sobre la ventana visible: por eso el mismo precio parpadeaba
   (1.600 -> 2.100 -> 1.600), salian etiquetas donde no habia nada y
   todas las tarjetas mostraban 50/50 (el volumen se repartia uniforme
   por toda la vela). Mal de raiz.

   Ahora la magnitud es la INTENSIDAD del heatmap: columnaDe(ultima
   columna). Reforzada = lo que PINTA el rojo (para ordenar y filtrar);
   cruda = los $ de liquidacion reales por fila (el numero que se
   muestra). Como el mapa SOLO se reconstruye al cerrar vela, esto es
   ESTABLE dentro de la vela (no parpadea) y por definicion COINCIDE con
   lo que se ve: pico rojo fuerte = numero grande; zona sin intensidad =
   NO hay muro (ninguna etiqueta). El mapa de calor NO se toca: se LEE.
   ══════════════════════════════════════════════════════════════ */
function calcularMuros(mapa) {
  if (!mapa || !mapa.velas || !mapa.velas.length) return [];
  const ultima = mapa.velas.length - 1;
  const inten = columnaDe(mapa, ultima);          // REFORZADA: lo que se ve (rojo/amarillo/verde/azul)
  const crudo = columnaDe(mapa, ultima, true);    // CRUDA: $ de liquidacion por fila (sin refuerzo)
  const yMin = mapa.yMin, aF = mapa.alturaFila;
  let mx = 0, sumInt = 0, sumRaw = 0;
  for (let f = 0; f < FILAS; f++) { if (inten[f] > mx) mx = inten[f]; sumInt += inten[f]; sumRaw += crudo[f]; }
  if (!(mx > 0)) return [];
  // $ por unidad de intensidad: reparte el dinero REAL de liquidacion (crudo) en proporcion a lo
  // que pinta el rojo (reforzado). Asi el NUMERO sube con lo rojo que se ve: muro mas rojo = mas $,
  // SIEMPRE, y el total sigue cuadrando con el dinero estimado. Sin esto, un muro menos rojo pero
  // lejano mostraba mas $ que el muro mas rojo (justo la queja del usuario).
  const escala = sumInt > 0 ? sumRaw / sumInt : 0;
  const vf = mapa.volFila || null;        // volumen REAL negociado por fila (dato testeable)
  const muros = [];
  // Pico local de intensidad POR ENCIMA de un piso real (10% del maximo):
  // asi solo hay muro donde de verdad hay mancha; el azul de fondo no cuenta.
  for (let f = 1; f < FILAS - 1; f++) {
    if (inten[f] >= inten[f - 1] && inten[f] >= inten[f + 1] && inten[f] > mx * 0.10) {
      let intBand = 0, volBand = 0;
      for (let d = -3; d <= 3; d++) { const gi = f + d; if (gi < 0 || gi >= FILAS) continue; intBand += inten[gi]; if (vf) volBand += vf[gi]; }
      const precioN = yMin + (f + 0.5) * aF;
      // volBase = unidades reales negociadas en la banda (suma de volumen de klines); volUsd = su nocional.
      muros.push({ precio: precioN, inten: inten[f], rel: inten[f] / mx, usd: intBand * escala, aF: aF, volBase: volBand, volUsd: volBand * precioN });
    }
  }
  return muros.sort((a, b) => a.precio - b.precio);
}

/* De los muros ESTABLES elige los VISIBLES con separacion en pantalla (minPx): los mas rojos
   (mayor intensidad) ganan el hueco, de modo que al hacer zoom caben mas (aparecen los que de
   lejos se tapaban) y al alejar quedan menos y mas grandes. NO recalcula la magnitud: usa la ya
   guardada (estable). venta = por encima del precio; compra = por debajo. */
function murosVisibles(muros, px, Y, y1, maxN) {
  if (!muros || !muros.length) return [];
  const orden = muros.slice().sort((a, b) => b.inten - a.inten);   // las lineas mas rojas primero
  const sel = [], minPx = 34;
  for (const m of orden) {
    const yN = Y(m.precio); if (yN < 10 || yN > y1 - 10) continue;        // solo lo visible
    if (sel.some((sv) => Math.abs(Y(sv.precio) - yN) < minPx)) continue;  // separacion: no encimar
    sel.push({ precio: m.precio, inten: m.inten, rel: m.rel, usd: m.usd,
               volBase: m.volBase || 0, volUsd: m.volUsd || 0,
               pLow: m.precio - m.aF * 3.5, pHigh: m.precio + m.aF * 3.5,
               lado: m.precio >= px ? 'venta' : 'compra' });
    if (sel.length >= maxN) break;
  }
  return sel.sort((a, b) => a.precio - b.precio);
}

/* ══════════════════════════════════════════════════════════════
   ABRIR
   ══════════════════════════════════════════════════════════════ */
/** ¿Tiene esta wallet la suscripción al día? */
/* Wallet del OWNER (en minúsculas). Mientras esté vacío, seguimos en modo
   desarrollo (todos entran, como hasta ahora). Cuando pongas tu dirección aquí,
   solo TÚ entras directo a las herramientas; los demás verán los planes. */
const OWNER = '0x97e01a1c430e0cc826aca6e9be643721e45bca7d';

async function tieneAccesoPro() {
  const cuenta = ((wallet.cuentaActual && wallet.cuentaActual()) || '').toLowerCase();
  // El owner ya pasó por la pantalla de planes en esta sesión: entra a las herramientas.
  if (window.__proOk) return { ok: true, owner: true };
  // El owner NO se salta el cobro: ve los planes como todos, pero no se le cobra.
  if (OWNER && cuenta === OWNER.toLowerCase()) return { ok: false, owner: true };
  // Sin OWNER definido: modo desarrollo (comportamiento actual).
  if (!OWNER && !PRO) return { ok: true, prueba: true };
  // OWNER definido pero aún sin contrato: los que no son owner ven los planes.
  if (!PRO) return { ok: false, sinPlan: true };
  try {
    if (!cuenta) return { ok: false, sinWallet: true };
    const prov = await wallet.proveedor();
    const c = new ethers.Contract(PRO, ABI_PRO, prov);
    const [hasta, quedan] = await c.estadoDe(cuenta);
    return { ok: Number(quedan) > 0, hasta: Number(hasta), quedan: Number(quedan) };
  } catch (_) {
    /* Si la blockchain no responde NO se cierra la puerta: sería
       injusto dejar fuera a quien ya pagó por un fallo de red. */
    return { ok: true, sinComprobar: true };
  }
}

/* ══════════════════════════════════════════════════════════════
   PORTADA DE LIQUIDITY

   Al entrar no se abre nada: se muestran los tres servicios y, debajo,
   los planes de acceso. Así el menú principal queda limpio (un solo
   botón) y el usuario ve de un vistazo qué hay y cuánto cuesta.
   ══════════════════════════════════════════════════════════════ */
const SERVICIOS = [
  {
    id: 'pools',
    nombre: 'Liquidity Pools',
    lema: 'Dónde está el dinero atrapado',
    desc: 'El mapa de liquidaciones: los precios donde hay posiciones esperando a ser barridas. El precio va a buscarlas.',
    img: 'assets/img/serv-pools.webp',
    listo: true
  },
  {
    id: 'libro',
    nombre: 'Gear Pool',
    lema: 'Vea lo que hacen los grandes',
    desc: 'El libro de órdenes miente: la mayoría de las órdenes grandes son falsas. Vigilamos cada una y le decimos cuáles tienen dinero real detrás.',
    img: 'assets/img/serv-libro.webp',
    listo: true
  },
  {
    id: 'tercero',
    nombre: 'Smart Levels',
    lema: 'Dónde comprar y dónde vender',
    desc: 'Analiza la estructura del mercado y dibuja los niveles exactos de entrada y salida sobre la gráfica, explicándole por qué en cada momento.',
    img: 'assets/img/serv-tres.webp',
    listo: true
  }
];

const PLANES_PRO = [
  { id: 0, nombre: 'Una semana', dias: 7,  usd: 3,  etiqueta: 'para probarlo',  destacado: false },
  { id: 1, nombre: 'Un mes',     dias: 30, usd: 10, etiqueta: 'sale a cuenta',  destacado: false },
  { id: 2, nombre: 'Tres meses', dias: 90, usd: 20, etiqueta: 'recomendado',    destacado: true  }
];

export async function abrirLiquidity(par) {
  if (par) _par = par;
  estilos();
  portada();
}

/** La pantalla que se ve al entrar: servicios arriba, planes abajo. */
async function portada() {
  const prev = $('lqp-overlay'); if (prev) prev.remove();

  const acc = await tieneAccesoPro();

  const d = document.createElement('div');
  d.id = 'lqp-overlay';
  d.innerHTML = `<div class="lq-bg"></div>
    <div class="lqp-c">
      <button class="lqp-x" id="lqp-x" aria-label="Close">✕</button>

      <div class="lqp-eyebrow">Herramientas Pro</div>
      <h2 class="lqp-t">Análisis profesional</h2>
      <p class="lqp-s">Tres herramientas para ver lo que el gráfico esconde</p>

      ${acc.ok && !acc.prueba ? `<div class="lqp-activo">
        <b>Tu acceso está activo</b>
        ${acc.quedan ? 'Te quedan ' + Math.ceil(acc.quedan / 86400) + ' días.' : ''}
      </div>` : ''}

      <div class="lqp-servs">
        ${SERVICIOS.map((sv) => `
          <button class="lqp-serv ${sv.listo ? '' : 'pronto'}" data-serv="${sv.id}" ${sv.listo ? '' : 'disabled'}>
            <div class="lqp-img" data-img="${esc(sv.img)}">
              <span class="lqp-ini">${esc(sv.nombre[0])}</span>
            </div>
            <div class="lqp-nom">${esc(sv.nombre)}</div>
            <div class="lqp-lema">${esc(sv.lema)}</div>
            ${sv.listo ? '<span class="lqp-abrir">Abrir</span>' : '<span class="lqp-pronto">Próximamente</span>'}
          </button>`).join('')}
      </div>

      <div class="lqp-sep"><span>Acceso a las tres</span></div>

      <div class="lqp-planes">
        ${PLANES_PRO.map((p) => {
          // Cuánto costaría ese mismo tiempo pagando por semanas
          const semanas = p.dias / 7;
          const suelto = semanas * 3;
          const ahorro = Math.max(0, Math.round((suelto - p.usd) / suelto * 100));
          return `
          <div class="lqp-plan ${p.destacado ? 'top' : ''}">
            ${p.destacado ? '<div class="lqp-badge">Recomendado</div>' : ''}
            <div class="lqp-plan-n">${p.nombre}</div>
            <div class="lqp-precio"><b>${p.usd}</b><span>USD</span></div>
            ${ahorro > 4
              ? `<div class="lqp-ahorro">you save ${ahorro}%</div>`
              : `<div class="lqp-ahorro-x">${p.etiqueta}</div>`}
            <button class="lqp-b" data-plan="${p.id}">Suscribirme</button>
            <div class="lqp-dias">${p.dias} días</div>
          </div>`;
        }).join('')}
      </div>

      <div class="lqp-pago">Se paga en <b>BNB</b> o <b>USDT</b> desde tu wallet. Si renuevas antes de que caduque, los días que te quedan se suman.</div>
    </div>`;
  document.body.appendChild(d);

  const cerrar = () => { const e = $('lqp-overlay'); if (e) e.remove(); };
  d.querySelector('.lq-bg').onclick = cerrar;
  $('lqp-x').onclick = cerrar;

  // Las imágenes se ponen si existen; si no, queda la inicial y su color
  d.querySelectorAll('[data-img]').forEach((el) => {
    const img = new Image();
    img.onload = () => { el.style.backgroundImage = `url(${el.dataset.img})`; el.classList.add('con'); };
    img.src = el.dataset.img;
  });

  d.querySelectorAll('[data-serv]').forEach((b) => b.onclick = async () => {
    if (b._abriendo) return;            // evita que 70 clics apilen la apertura mientras se verifica el acceso
    b._abriendo = true;
    setTimeout(() => { b._abriendo = false; }, 2500);
    const sv = SERVICIOS.find((x) => x.id === b.dataset.serv);
    if (!sv || !sv.listo) { b._abriendo = false; return; }
    const a = await tieneAccesoPro();
    if (!a.ok) {
      // No es owner / no tiene plan: mostramos los planes de suscripción.
      d.classList.add('lqp-verplanes');
      const pl = d.querySelector('.lqp-planes') || d.querySelector('.lqp-sep');
      if (pl) pl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    /* [CORREGIDO] Antes se destruía la portada, así que al cerrar la
       herramienta se salía de Liquidity entero. Ahora solo se oculta
       y vuelve cuando el usuario cierra la herramienta. */
    window.__lqpVolver = () => {
      const p = $('lqp-overlay');
      if (p) p.style.display = '';
      else portada();
    };
    /* [CORREGIDO] El parpadeo: antes se ocultaba la portada ANTES de
       cargar el módulo, así que durante el `import` se veía por un
       instante la página inicial. Ahora la portada se oculta SOLO
       después de que el overlay de la herramienta ya está montado y la
       cubre: la transición es limpia, sin destello. */
    const ocultarPortada = () => { d.style.display = 'none'; };
    if (sv.id === 'pools') { abrirPools(); ocultarPortada(); return; }
    if (sv.id === 'libro') {
      try {
        const mu = await import('./muros.js?v=254');
        mu.abrirMuros(); ocultarPortada();
      } catch (er) { console.warn('[CCO] radar:', er); }
      return;
    }
    if (sv.id === 'tercero') {
      try {
        const sl = await import('./niveles.js?v=233');
        sl.abrirNiveles(); ocultarPortada();
      } catch (er) { console.warn('[CCO] niveles:', er); }
    }

  });

  d.querySelectorAll('[data-plan]').forEach((b) => b.onclick = () => comprarPro(Number(b.dataset.plan)));
}

/** Aviso al intentar entrar sin suscripción. */
function avisoSinAcceso() {
  const p = document.querySelector('.lqp-planes');
  if (!p) return;
  const prev = document.querySelector('.lqp-msg');
  if (prev) prev.remove();
  p.insertAdjacentHTML('beforebegin',
    '<div class="lqp-msg">Elige un plan para entrar a las herramientas.</div>');
  p.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

/** El mapa de liquidaciones. */
/* Gancho para el tutorial guiado (assets/js/tutor): abre o cierra la tarjeta de una tachuela y da sus rectangulos en
   coordenadas de pagina. No cambia nada del comportamiento normal. */
export function tutorLQ() {
  const cv = document.getElementById('lq-cv'); const r0 = cv ? cv.getBoundingClientRect() : { left: 0, top: 0 };
  const aPag = (b) => b ? { left: r0.left + b.x, top: r0.top + b.y, width: b.w, height: b.h } : null;
  return {
    tachuelas: (V.tachuelas || []).map(aPag),
    abrir: (i) => { if (!(V.tachuelas || []).length) return false; const b = V.tachuelas[Math.min(i, V.tachuelas.length - 1)]; V.tachAbierta = b.idx; try { animarTarjeta(); dibujar(); } catch (_) {} return true; },
    cerrar: () => { V.tachAbierta = null; try { animarTarjeta(); dibujar(); } catch (_) {} },
    tarjeta: () => aPag(V.tachPanel),
    tachuela: (i) => aPag((V.tachuelas || [])[Math.min(i, Math.max(0, (V.tachuelas || []).length - 1))])
  };
}
export async function abrirPools() {
  estilos();
  N.seccion = 'liquidity';   // aísla los dibujos de Liquidity (no se mezclan con las otras secciones)
  const prev = $('lq-overlay'); if (prev) prev.remove();

  const d = document.createElement('div');
  d.id = 'lq-overlay';
  d.innerHTML = `<div class="lq-bg"></div>
    <div class="lq-c">
      <!-- Todo en una sola barra, como TradingView: el gráfico manda. -->
      <div class="lq-barra">
        <!-- Back arriba-izquierda, IDÉNTICO al de las demás secciones (sw-back). -->
        <button class="lq-back" id="lq-back" aria-label="Back"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>Back</button>
        <!-- Moneda y temporalidad como desplegables: con 26 monedas
             una fila de botones no cabe en ningún sitio. -->
        <button class="lq-sel" id="lq-sel-par">
          <i class="lq-logo" id="lq-cur-logo" data-cg="${esc((PARES.find((p) => p.id === _par) || PARES[0]).cg || '')}" data-ico="${esc((PARES.find((p) => p.id === _par) || PARES[0]).ico || '')}"></i>
          <b>${_par}</b>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>
        </button>
        <!-- Precio en vivo + rango de las últimas 24h de la moneda. -->
        <div class="lq-px" id="lq-px">
          <b id="lq-px-now" class="lq-px-now">—</b>
          <span class="lq-px-hl">
            <span><em>24h L</em><i id="lq-px-lo">—</i></span>
            <span><em>24h H</em><i id="lq-px-hi">—</i></span>
          </span>
        </div>
        <button class="lq-sel" id="lq-sel-tf">
          <b>${(TFS.find((t) => t.id === _tf) || TFS[3]).n}</b>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 9l6 6 6-6"/></svg>
        </button>
          <button class="lq-ayuda" id="lq-tipo" title="Chart type"></button>
          <button class="lq-ayuda" id="lq-replay" title="Bar replay"></button>
        <div class="lq-grupo" title="Filter by leverage">
          ${['todos', '10', '25', '50', '100'].map((a) =>
            `<button class="lq-b ${a === V.apal ? 'on' : ''}" data-apal="${a}">${a === 'todos' ? 'All' : 'x' + a}</button>`).join('')}
        </div>
        <div class="lq-grupo lq-slider">
          <span>Filter</span>
          <input type="range" id="lq-int" min="55" max="260" value="55">
        </div>
        <!-- En el móvil, todo esto se recoge en un menú: en la barra
             solo quedan moneda, temporalidad, foto, ayuda y cerrar. -->
        <div class="lq-der">
          <button class="lq-ayuda solo-movil" id="lq-mas" title="More options">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
          </button>
          <button class="lq-ayuda lq-indbtn" id="lq-ind" data-ind title="Indicators">I</button>
          <button class="lq-ayuda" id="lq-foto" title="Export image">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v10"/><path d="M8 11l4 4 4-4"/><path d="M5 19h14"/></svg>
          </button>
          <button class="lq-ayuda" id="lq-cal" title="Economic calendar">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9h18M8 2.5v4M16 2.5v4M7.5 13h2M11 13h2M14.5 13h2"/></svg>
          </button>
          <button class="lq-ayuda apagado" id="lq-perfil" title="Volume profile">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M21 6H9M21 11H5M21 16H12M21 21H8"/></svg>
          </button>
          <button class="lq-ayuda" id="lq-ver" title="Show or hide the map">◉</button>
          <button class="lq-ayuda" id="lq-fit" title="Reframe">⤢</button>
          <button class="lq-ayuda" id="lq-ayuda" title="How it works">?</button>
        </div>
      </div>

      <div class="lq-caja" id="lq-caja">
        <div class="lq-cargando">Calculating the liquidity map…</div>
      </div>

      <div class="lq-escala">
        <span>less liquidity</span>
        <i class="lq-gr"></i>
        <span>liquidation walls</span>
      </div>
    </div>`;
  document.body.appendChild(d);
  // "How it works" guiado (26 dic): 1ª vez recorrido completo (y al entrar por primera vez tras el disclaimer); despues, la ayuda clasica de siempre.
  import(new URL('./tutor/tutor.js?v=3', import.meta.url).href).then(async (TU) => {
    const G = await import(new URL('./tutor/guias/pools.js?v=10', import.meta.url).href);
    const b = d.querySelector('#lq-ayuda'); if (!b) return;
    const vivo = () => !!document.getElementById('lq-cv');
    b.onclick = async () => { if (TU.primeraVez('pools')) await TU.guiar({ id: 'pools', pasos: G.pasos(), vivo }); else ayuda(); };
    TU.autoArrancar({ id: 'pools', pasos: G.pasos, espera: 2500, vivo });
  }).catch(() => {});

  const cerrar = () => {
    cerrarMenus(); try { V._rep && V._rep.destruir(); } catch (_) {} V._rep = null;
    clearInterval(_vivo); clearInterval(_vivoPx); clearInterval(_tachAnim);
    if (_lqStream) { try { _lqStream.cerrar(); } catch (_) {} _lqStream = null; _lqStreamKey = ''; }   // cierra el WebSocket de velas en vivo
    const e = $('lq-overlay'); if (e) e.remove();
    /* Al cerrar se vuelve a la portada de Liquidity, no se sale. */
    try { if (window.__lqpVolver) window.__lqpVolver(); } catch (_) {}
  };
  d.querySelector('.lq-bg').onclick = cerrar;
  { const bk = $('lq-back'); if (bk) bk.onclick = cerrar; }

  $('lq-sel-par').onclick = (e) => { e.stopPropagation(); menuPares(); };
  $('lq-sel-tf').onclick  = (e) => { e.stopPropagation(); menuTfs(); };
  $('lq-ayuda').onclick = () => ayuda();

  // Filtro por apalancamiento: no recalcula nada, solo cambia qué suma.
  d.querySelectorAll('[data-apal]').forEach((b) => b.onclick = () => {
    V.apal = b.dataset.apal;
    d.querySelectorAll('[data-apal]').forEach((x) => x.classList.toggle('on', x.dataset.apal === V.apal));
    dibujar();
  });

  // Intensidad: realza las zonas débiles o deja solo las fuertes.
  $('lq-int').oninput = (e) => { V.intensidad = Number(e.target.value) / 100; dibujar(); };
  $('lq-int').value = Math.round(V.intensidad * 100);

  // Mostrar u ocultar el mapa, para ver las velas limpias.
  $('lq-ver').onclick = () => {
    V.verMapa = !V.verMapa;
    $('lq-ver').classList.toggle('apagado', !V.verMapa);
    dibujar();
  };

  $('lq-fit').onclick = () => encuadrar();
  /* El menú del móvil: recoge apalancamiento, filtro, perfil, mapa y
     reencuadrar. En la barra solo se quedan los controles del día a
     día, que es lo que cabe en un teléfono. */
  const bMas = $('lq-mas');
  if (bMas) bMas.onclick = (e) => {
    e.stopPropagation();
    const prev = document.getElementById('lq-mas-menu');
    if (prev) { prev.remove(); return; }

    const m = document.createElement('div');
    m.id = 'lq-mas-menu';
    m.className = 'lq-menu lq-mas-menu';
    m.innerHTML = `
      <div class="lqm-tit">Leverage</div>
      <div class="lqm-fila">
        ${['todos', '10', '25', '50', '100'].map((a) =>
          `<button class="lqm-chip ${a === V.apal ? 'on' : ''}" data-mapal="${a}">${a === 'todos' ? 'All' : 'x' + a}</button>`).join('')}
      </div>

      <div class="lqm-tit">Noise filter</div>
      <input type="range" class="lqm-range" id="lqm-int" min="55" max="260" value="${Math.round(V.intensidad * 100)}">

      <div class="lqm-tit">Show</div>
      <button class="lqm-op" data-mtog="perfil">
        <span>Volume profile</span><i class="${V.verPerfil ? 'on' : ''}"></i>
      </button>
      <button class="lqm-op" data-mtog="mapa">
        <span>Liquidity map</span><i class="${V.verMapa ? 'on' : ''}"></i>
      </button>
      <button class="lqm-op" data-mtog="fit">
        <span>Reframe</span>
      </button>`;
    document.body.appendChild(m);

    const r = bMas.getBoundingClientRect();
    m.style.top = (r.bottom + 6) + 'px';
    m.style.right = '10px';
    m.style.left = 'auto';

    m.addEventListener('click', (ev) => ev.stopPropagation());
    m.querySelectorAll('[data-mapal]').forEach((b) => b.onclick = () => {
      V.apal = b.dataset.mapal;
      m.querySelectorAll('[data-mapal]').forEach((x) => x.classList.toggle('on', x.dataset.mapal === V.apal));
      document.querySelectorAll('[data-apal]').forEach((x) => x.classList.toggle('on', x.dataset.apal === V.apal));
      dibujar();
    });
    m.querySelector('#lqm-int').oninput = (ev) => {
      V.intensidad = Number(ev.target.value) / 100;
      const otro = $('lq-int'); if (otro) otro.value = ev.target.value;
      dibujar();
    };
    m.querySelectorAll('[data-mtog]').forEach((b) => b.onclick = () => {
      const q = b.dataset.mtog;
      if (q === 'fit') { encuadrar(); m.remove(); return; }
      if (q === 'perfil') { V.verPerfil = !V.verPerfil; $('lq-perfil')?.classList.toggle('apagado', !V.verPerfil); }
      if (q === 'mapa') { V.verMapa = !V.verMapa; $('lq-ver')?.classList.toggle('apagado', !V.verMapa); }
      const i = b.querySelector('i');
      if (i) i.classList.toggle('on', q === 'perfil' ? V.verPerfil : V.verMapa);
      dibujar();
    });
    setTimeout(() => document.addEventListener('click', () => {
      const x = document.getElementById('lq-mas-menu'); if (x) x.remove();
    }, { once: true }), 10);
  };

  $('lq-perfil').onclick = () => {
    V.verPerfil = !V.verPerfil;
    $('lq-perfil').classList.toggle('apagado', !V.verPerfil);
    dibujar();
  };

  $('lq-foto').onclick = () => guardarImagen();
  { const bc = $('lq-cal'); if (bc) bc.onclick = () => abrirCalendarioSeguro(); }

  // Cabecera: logo de la moneda actual + precio y rango 24h en vivo.
  ponerLogosLq();
  actualizarCabeceraPrecio();
  clearInterval(_vivoPx);
  _vivoPx = setInterval(actualizarCabeceraPrecio, 6000);

  pintar();
  // Al girar el móvil o cambiar de tamaño, se vuelve a dibujar.
  let _t = null;
  window.addEventListener('resize', () => {
    clearTimeout(_t);
    _t = setTimeout(() => { if ($('lq-caja')) pintar(); }, 250);
  });
}

/* Cada carga lleva su número. Si el usuario cambia de temporalidad
   mientras una petición está en vuelo, la vieja se descarta al volver:
   así no puede pisar los datos de la nueva. */
let _cargaId = 0;

async function pintar() {
  const caja = $('lq-caja'); if (!caja) return;
  if (V._rep && (V._rep.activo() || V._rep.eligiendo())) V._rep.salir(true);   // otra moneda/TF: se sale del replay
  const miId = ++_cargaId;

  /* Se limpia el estado ANTES de pedir nada. Antes, si la carga fallaba,
     V.mapa se quedaba con los datos de la temporalidad anterior y el
     dibujo mezclaba las dos: el mapa desaparecía y solo quedaba la
     gráfica, que es justo lo que viste. */
  clearInterval(_vivo);
  V.mapa = null;
  V.velas = [];
  caja.innerHTML = `<div class="lq-cargando">Calculating liquidity zones…</div>`;

  try {
    const par = PARES.find((p) => p.id === _par) || PARES[0];
    const velas = await traerVelas(par.s, _tf, 500);
    if (miId !== _cargaId) return;              // llegó tarde: se descarta
    if (velas.length < 30) throw new Error('vacío');

    /* [CORREGIDO] El precio salía desfasado porque la última vela trae
       su cierre, que solo cambia cuando termina el periodo. El precio
       de verdad se pide aparte, y ahora YA AL ABRIR, no a los 4
       segundos. Es lo mismo que se ve en la tarjeta de los bots. */
    try {
      const rp = await fetch(`https://api.binance.com/api/v3/ticker/price?symbol=${par.s}`);
      const jp = await rp.json();
      const px = Number(jp.price);
      if (px > 0) {
        const u = velas[velas.length - 1];
        u.c = px;
        if (px > u.h) u.h = px;
        if (px < u.l) u.l = px;
      }
    } catch (_) {}

    if (miId !== _cargaId) return;
    V.velas = velas;
    V.tfLargo = (_tf === '1d' || _tf === '4h');

    const mapa = construirMapa(velas);
    if (!mapa) throw new Error('pocos datos');
    if (miId !== _cargaId) return;
    V.mapa = mapa;

    encuadrar();
    arrancarVivo();
  } catch (_) {
    if (miId !== _cargaId) return;
    /* Con el estado limpio, un fallo deja un mensaje claro y un botón
       para reintentar. Nunca media pantalla con datos viejos. */
    V.mapa = null;
    caja.innerHTML = `<div class="lq-vacio">
      No se pudieron cargar los datos de ${esc(_par)} en ${esc(_tf)}.<br>
      Revisa tu conexión.
      <button class="lq-reintentar" id="lq-reintentar">Reintentar</button>
    </div>`;
    const b = $('lq-reintentar');
    if (b) b.onclick = () => pintar();
  }
}

/* ══════════════════════════════════════════════════════════════
   DIBUJO — el mapa de calor

   Gradiente de frío a caliente, como en las herramientas de pago:
   morado oscuro (poca liquidez) → azul → verde → amarillo → naranja
   → rojo → blanco (muros de liquidación).

   Se pinta en un canvas, no en SVG: son 33.000 celdas y el SVG no
   aguantaría eso sin ir a tirones.
   ══════════════════════════════════════════════════════════════ */

/** Paleta de calor. v va de 0 a 1. */
/* ══════════════════════════════════════════════════════════════
   LOS COLORES — POR ESCALONES, NO EN DEGRADADO

   Antes era un degradado continuo de 8 paradas: entre azul y verde
   salían turquesas, entre verde y amarillo salían limas… y el
   resultado era un revoltijo donde nada se distinguía.

   Ahora son SEIS escalones cerrados. Cada franja de intensidad tiene
   UN color, y punto:

     azul oscuro / azul / azul claro  → poca liquidez
     verde                            → media
     amarillo                         → alta
     naranja + rojo                   → los muros

   Y una regla que pediste y tiene sentido: el naranja SOLO aparece
   acompañando al rojo. Nunca suelto, porque solo sirve para dar
   gradación al muro, no para marcar nada por sí mismo.
   ══════════════════════════════════════════════════════════════ */
const ESCALONES = [
  { hasta: 0.20, c: [10, 36, 92] },     // azul oscuro
  { hasta: 0.40, c: [30, 74, 168] },    // azul
  { hasta: 0.58, c: [56, 130, 220] },   // azul claro
  { hasta: 0.76, c: [8, 190, 12] },     // VERDE
  { hasta: 0.89, c: [228, 229, 5] },    // AMARILLO
  { hasta: 0.96, c: [255, 132, 0] },    // naranja (solo junto al rojo)
  { hasta: 1.01, c: [255, 0, 0] }       // ROJO
];

function calor(v) {
  if (v <= 0) return null;
  const p = Math.max(0, Math.min(1, v));
  for (const e of ESCALONES) if (p <= e.hasta) return e.c;
  return ESCALONES[ESCALONES.length - 1].c;
}

function calorViejo(v) {
  if (v <= 0) return null;
  /* Curva 0,72 en vez de 0,42: antes casi todo saltaba a verde y
     amarillo y no había jerarquía. Ahora la base se queda en azul y
     solo lo que de verdad acumula llega a rojo. Es lo que hace legible
     el mapa: el ojo va directo a los muros. */
  /* Curva 0,52: con 0,62 el amarillo llegaba demasiado pronto y el
     rojo casi no aparecía. Ahora la mayoría se queda en azul y verde,
     y el rojo se reserva para los picos reales. */
  const p = Math.pow(v, 0.85);
  /* ══════════════════════════════════════════════════════════════
     PALETA — sacada píxel a píxel de la herramienta de referencia.

     Seis tonos PUROS y saturados, sin blanco ni morado ni naranja.
     El blanco no informaba de nada y encima ensuciaba el rojo, que es
     el color que de verdad tiene que gritar "aquí está el muro".

     El verde ocupa el tramo medio (es el dominante en su gráfico), el
     amarillo marca lo alto, y el rojo se reserva para lo máximo.
     ══════════════════════════════════════════════════════════════ */
  const paradas = [
    [0.00, [6, 30, 96]],      // azul profundo — poca liquidez
    [0.20, [34, 70, 167]],    // azul — base
    [0.38, [8, 150, 150]],    // turquesa
    [0.56, [8, 190, 12]],     // VERDE puro — el tono dominante
    [0.74, [140, 210, 8]],    // verde lima
    [0.86, [228, 229, 5]],    // AMARILLO puro — zona alta
    [0.92, [255, 120, 10]],   // naranja, transición corta
    [1.00, [255, 0, 0]]       // #FF0000 — ROJO ABSOLUTO: los muros
  ];
  for (let i = 1; i < paradas.length; i++) {
    if (p <= paradas[i][0]) {
      const [a, ca] = paradas[i - 1], [b, cb] = paradas[i];
      const t = (p - a) / Math.max(1e-9, b - a);
      return [
        Math.round(ca[0] + (cb[0] - ca[0]) * t),
        Math.round(ca[1] + (cb[1] - ca[1]) * t),
        Math.round(ca[2] + (cb[2] - ca[2]) * t)
      ];
    }
  }
  return paradas[paradas.length - 1][1];
}

/** Ajusta la escala vertical a lo que se ve, si está en automático. */
function ajustarY() {
  if (!V.autoY || !V.velas.length) return;
  const vis = V.velas.slice(V.desde, V.desde + V.ancho);
  if (!vis.length) return;
  const alto = Math.max(...vis.map((v) => v.h));
  const bajo = Math.min(...vis.map((v) => v.l));
  const m = (alto - bajo) * 0.28 || 1;
  V.yMax = alto + m;
  V.yMin = Math.max(0, bajo - m);
}

/* Rango de precio EFECTIVO = base (auto-fit o desplazado) estirado por zoomY
   alrededor de su centro. Un solo sitio: lo usan el dibujo Y EL mapeo de datos,
   así las velas, el mapa de calor y los dibujos se estiran todos a la vez. */
function rangoY() {
  let yMin = V.yMin, yMax = V.yMax; const z = V.zoomY || 1;
  if (z !== 1) { const c = (yMin + yMax) / 2, s = (yMax - yMin) / 2 * z; yMin = c - s; yMax = c + s; }
  return { yMin, yMax };
}

function dibujar() {
  const caja = $('lq-caja');
  // Sin mapa no se dibuja nada: evita mezclar datos de dos cargas.
  if (!caja || !V.mapa || !V.mapa.velas || !V.mapa.velas.length) return;

  const W = caja.clientWidth || 900;
  const H = caja.clientHeight || 500;
  if (W < 50 || H < 50) return;

  let cv = caja.querySelector('.lq-cv');
  if (!cv) {
    caja.innerHTML = `<canvas class="lq-cv" id="lq-cv"></canvas><canvas class="lq-div" id="lq-div"></canvas><canvas class="lq-cross" id="lq-cross"></canvas>
      <img class="lq-marca" src="assets/img/cco-marca.webp" alt="">`;
    cv = caja.querySelector('.lq-cv');
    engancharGestos(cv);
    _barra = montarBarra(caja);
    try { montarAjustes({ host: caja, caps: { grid: false, grabbing: false }, onCambio: () => dibujar() }); } catch (_) {}
    botonTipo($('lq-tipo'), { serie: tipoCanvas(() => dibujar(), 'liquidity') });   // botón de las velitas (los 12 tipos, como en Chart)
    if (!V._velasFull) V._velasFull = velasConReplay(V, () => V._rep);   // durante el replay, V.velas = solo las velas visibles (el mapa de liquidez y los indicadores reaccionan vela a vela)
    try { V._rep && V._rep.destruir(); } catch (_) {}
    V._rep = crearReplay({ host: caja, indiceEn: (x) => { const G = V._geo; if (!G || !G.paso) return null; const i = Math.round((x - G.paso / 2) / G.paso + (G.desde || 0)); return (i >= 1 && i < V._velasFull().length) ? i : null; }, boton: $('lq-replay'), getVelas: () => V._velasFull(),
      leer: (c) => ({ time: c.t, open: c.o, high: c.h, low: c.l, close: c.c, volume: c.v }), escribir: (p) => ({ t: p.time, o: p.open, h: p.high, l: p.low, c: p.close, v: p.volume, vb: 0 }),
      aplicar: (vis, viva) => { const m = construirMapa(vis); if (m) V.mapa = m; else if (V.mapa) V.mapa.velas = vis;
        /* Vista: al arrancar deja 6 velas de aire a la derecha; después conserva el margen que el usuario dejó al arrastrar
           (antes se pegaba al divisor de proyección en cada vela nueva). Si el usuario está mirando historial, no se mueve. */
        const prev = V._repLen; V._repLen = vis.length;
        if (prev == null) V.desde = Math.max(0, vis.length - V.ancho + 6);
        else if (V.desde + V.ancho >= prev) V.desde = Math.max(0, V.desde + (vis.length - prev));
        if (V._capa) try { V._capa.recalc(); } catch (_) {} dibujar(); },
      vivo: (c) => { if (V.mapa && V.mapa.velas && V.mapa.velas.length) V.mapa.velas[V.mapa.velas.length - 1] = c; dibujar(); },
      alSalir: () => { V._repLen = null; const all = V._velasFull(); const m = construirMapa(all); if (m) V.mapa = m; V.desde = Math.max(0, all.length - V.ancho); if (V._capa) try { V._capa.recalc(); } catch (_) {} dibujar(); } });
    // Capa de indicadores de Multichart (overlays + oscilador en sub-panel)
    try { V._capa = montarCapaCanvas({ body: caja, el: document.getElementById('lq-ind'), getVelas: () => ((V.mapa && V.mapa.velas) || []).map((v) => ({ time: v.t, open: v.o, high: v.h, low: v.l, close: v.c, volume: v.v })), getGeo: () => { const G = V._geo; if (!G || G.paso == null) return null; return { XL: (i) => (i - G.desde) * G.paso + G.paso / 2, Yp: (pr) => G.y1 - G.y1 * ((pr - G.pMin) / Math.max(1e-12, G.pMax - G.pMin)), x1: G.xVelas, y1: G.y1, oscTop: G.oscTop, oscBot: G.oscBot }; }, redibujar: () => dibujar() }); } catch (_) { V._capa = null; }
  }
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(W * dpr)) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);

  /* Órdenes desde el gráfico: clic derecho o toque largo. */
  if (!cv.dataset.ordenOk) {
    cv.dataset.ordenOk = '1';
    import('./orden.js?v=162').then((od) => {
      od.conectar({
        canvas: cv,
        cursorBase: (cx, cy) => { const r = cv.getBoundingClientRect(); const lx = cx - r.left, ly = cy - r.top; return sobreTachuela(lx, ly) ? 'pointer' : (lx > cv.clientWidth - 56) ? 'ns-resize' : (ly > cv.clientHeight - 24 ? 'ew-resize' : 'crosshair'); },   // eje precios ↕, eje fechas ↔, plot cruz (orden.js lo respeta)
        precioEn: (yy) => {
          if (!V._geo) return 0;
          const { pMin, pMax, y1: h } = V._geo;
          return pMin + (pMax - pMin) * ((h - yy) / h);
        },
        precioActual: () => {
          const v = V.velas || [];
          return v.length ? v[v.length - 1].c : 0;
        },
        par: () => _par,
        simbolo: () => (PARES.find((p) => p.id === _par) || {}).s || '',
        repintar: () => dibujar()
      });
      _od = od;
      od.clicCancelar(cv, () => _zonasOd, () => dibujar());
      dibujar();
    }).catch(() => {});
  }

  const mDer = 56, mAba = 20;
  const x1 = W - mDer;                 // donde empieza la escala
  /* Las velas al 78%: el perfil de la derecha se ha quitado (estaba
     invertido y no aportaba), así que el gráfico recupera ese sitio.
     Queda un margen para ver hacia dónde apuntan los muros. */
  const xVelas = x1 * 0.78;
  const _capaOscH = (V._capa && V._capa.oscActivo && V._capa.oscActivo()) ? Math.max(70, Math.round((H - mAba) * (V._capa.oscFrac ? V._capa.oscFrac() : 0.26))) : 0;
  const y1 = (H - mAba) - _capaOscH;   // hueco abajo para el sub-panel del oscilador

  ajustarY();
  const { yMin, yMax } = rangoY();
  const Y = (p) => y1 - y1 * ((p - yMin) / Math.max(1e-12, yMax - yMin));
  /* Se guarda para que el módulo de órdenes traduzca altura a precio. */
  V._geo = { pMin: yMin, pMax: yMax, y1 };

  /* Tus órdenes y alertas se dibujan AL FINAL de dibujar() (así no las tapa el
     fondo ni las velas). Aquí solo se deja el hueco. */

  g.fillStyle = '#050608';
  g.fillRect(0, 0, W, H);

  const desde = Math.max(0, Math.floor(V.desde));
  const hasta = Math.min(V.mapa.velas.length, desde + V.ancho);
  const vis = V.mapa.velas.slice(desde, hasta);
  if (!vis.length) return;

  const paso = xVelas / V.ancho;
  V._geo.xVelas = xVelas; V._geo.paso = paso; V._geo.desde = desde; V._geo.oscTop = y1 + mAba; V._geo.oscBot = H;   // geometria para la capa de indicadores
  const altoFila = y1 / FILAS;

  /* Zonas de alta liquidez (acumulación de muros rojos), para las
     tachuelas del perfil. Se rellenan con datos REALES del mapa. */
  let zonasLiq = [];

  /* ── EL MAPA DE CALOR ── */
  if (V.verMapa) {
    /* Los valores ya vienen normalizados de 0 a 1 desde columnaDe(),
       con cada capa en su escala. No hay que volver a normalizar. */
    /* El máximo de lo VISIBLE, no el global. Con el global, al hacer
       zoom sobre una zona tranquila todo quedaba del mismo color. */
    /* El máximo se toma de la BASE, sin el refuerzo. Si se incluyera,
       el propio refuerzo subiría el techo y se anularía a sí mismo:
       por eso los picos nunca llegaban a rojo. */
    /* El techo del color se toma de la MEDIANA alta de la base, no del
       máximo. Con el máximo, una sola celda enorme aplastaba todas las
       demás y nada llegaba a rojo. Con este techo, las celdas reforzadas
       superan el 1 y se van al rojo, que es lo que se busca. */
    const cols = [];
    const muestras = [];
    for (let c = desde; c < hasta; c++) {
      cols.push(columnaDe(V.mapa, c));
      const base = columnaDe(V.mapa, c, true);
      for (const v of base) if (v > 0) muestras.push(v);
    }
    muestras.sort((a, b) => a - b);
    const max = muestras.length
      ? muestras[Math.floor(muestras.length * 0.985)] || muestras[muestras.length - 1]
      : 1;
    if (max > 0) {
      const fMin = Math.max(0, Math.floor((yMin - V.mapa.yMin) / V.mapa.alturaFila));
      const fMax = Math.min(FILAS, Math.ceil((yMax - V.mapa.yMin) / V.mapa.alturaFila));

      /* ══════════════════════════════════════════════════════════
         NIVELES DE REACCION — una CUNA, pintada por el propio heatmap

         Cada nivel relevante se marca como un triangulo horizontal: NACE ANCHO en el borde derecho
         (donde acaban las velas) y se va AFINANDO hacia la izquierda hasta quedar finito. Si hay velas
         en medio, la cuna se queda CORTA sin llegar a tocarlas (termina un par de columnas antes). No
         es un tubo infinito ni cruza el precio. No se dibuja nada aparte: se INYECTA intensidad en las
         columnas y el mismo bucle de celdas de abajo lo pinta con el rojo natural (mismo calor, mismo
         suavizado, mismos bordes amarillo/verde). Grosor en FILAS (igual en todas las temporalidades). */
      const reacc = V.mapa.reaccion || [];
      if (reacc.length) {
        const nCols = hasta - desde, vMp = V.mapa.velas, aF = V.mapa.alturaFila;
        const LARGO_MAX = Math.max(6, Math.round(nCols * 0.34));    // nunca un tubo infinito
        reacc.forEach((z) => {
          // TODO proporcional a la fuerza del nivel, para que no sean copias iguales:
          //  · largo: los fuertes se estiran, los flojos son cortos
          //  · ancho en la base: 3 filas los fuertes, 2 medios, 1 los flojos
          //  · intensidad: solo los fuertes llegan al rojo; los medios naranja; los flojos amarillo/verde
          const HW_BASE = z.rel >= 0.75 ? 3 : z.rel >= 0.4 ? 2 : 1;
          if (z.f < fMin - HW_BASE || z.f >= fMax + HW_BASE) return;
          const largoZ = Math.max(4, Math.round(LARGO_MAX * (0.28 + 0.72 * z.rel * z.rel)));
          // hasta donde puede estirarse hacia la izquierda: se para ANTES de la primera vela que toca el nivel
          const tolP = aF * 1.5, pLo = z.p - tolP, pHi = z.p + tolP;
          let largo = largoZ;
          for (let k = 0; k < largoZ; k++) {
            const w = vMp[hasta - 1 - k];
            if (w && w.l <= pHi && w.h >= pLo) { largo = Math.max(0, k - 2); break; }   // deja 2 columnas de aire
          }
          if (largo < 3) return;                                   // precio encima del nivel: la cuna no cabe
          const base = max * (0.72 + 0.5 * z.rel);
          for (let k = 0; k < largo; k++) {
            const t = k / largo;                                   // 0 en la base (derecha) -> 1 en la punta (izquierda)
            const hw = Math.round(HW_BASE * (1 - t));              // se afina hasta 1 fila
            const val = base * (1 - 0.5 * t);                      // y se enfria hacia la punta
            const col = cols[nCols - 1 - k]; if (!col) continue;
            for (let f = z.f - hw; f <= z.f + hw; f++) { if (f < 0 || f >= FILAS) continue; if (col[f] < val) col[f] = val; }
          }
        });
      }

      /* ══════════════════════════════════════════════════════════
         CELDAS, NO BARRAS

         Antes se pintaban franjas que cruzaban toda la pantalla y
         quedaba una masa de color sin lectura. Ahora cada celda es un
         cuadrito con su hueco alrededor, como en las herramientas de
         referencia: se ve la rejilla y cada zona se distingue.

         Y el mapa TERMINA donde terminan las velas. Solo la última
         columna se prolonga un poco: son las zonas que siguen vivas.
         ══════════════════════════════════════════════════════════ */
      const hueco = paso > 6 ? 1 : 0.35;        // separación entre celdas
      const huecoV = altoFila > 5 ? 0.9 : 0.25;

      /* ══════════════════════════════════════════════════════════
         MAPA DE CALOR LIMPIO (sin tocar los rojos)

         El "collage" venía de colorear cada celda por su valor CRUDO:
         como la acumulación es picuda, salían celdas sueltas verdes o
         amarillas entre azules, y despuntes de color en los bordes de
         una línea roja. Aquí los tonos INTERMEDIOS (azul→amarillo) se
         colorean por un valor SUAVIZADO (promedio de su entorno), así
         forman zonas coherentes en vez de ruido. El ROJO real (los muros
         confirmados) se colorea por su valor crudo, intacto: ni se mueve
         ni se apaga. */
      const ROJO_DESDE = 0.96;
      const CUMULO_ROJO = 0.86;   // entorno promedio a partir del cual un cúmulo se pinta rojo
      const suave = (i, f) => {
        let s = 0, w = 0;
        for (let di = -1; di <= 1; di++) {
          const cc = cols[i + di]; if (!cc) continue;
          for (let df = -2; df <= 2; df++) {
            const ff = f + df; if (ff < 0 || ff >= FILAS) continue;
            const wt = (3 - Math.abs(df)) * (di === 0 ? 2 : 1);
            s += cc[ff] * wt; w += wt;
          }
        }
        return w ? s / w : 0;
      };

      cols.forEach((col, i) => {
        const x = i * paso;
        /* El mapa TERMINA donde terminan las velas. Antes la última
           columna se estiraba hasta la escala y se comía la zona del
           perfil de liquidez, que es lo que dejaba el gráfico saturado
           por la derecha. */
        const ancho = Math.max(1, paso - hueco);

        for (let f = fMin; f < fMax; f++) {
          const v = col[f];
          if (v <= 0) continue;
          const umbral = 0.03 + (V.intensidad - 0.55) * 0.30;
          /* [CORREGIDO] Ya NO existe la excepción "fila cruda ≥0.96 = rojo tal
             cual". Esa excepción pintaba en rojo cualquier fila fuerte AISLADA
             (un solo nivel de liquidación) y era la fuente del grafilado de
             hilitos rojos. Ahora el color de TODA celda sale de su entorno: una
             fila sola se absorbe en el fondo azul; solo un CÚMULO denso llega al
             rojo. El color codifica cuánta liquidez hay apilada: fino = azul,
             medio = verde/amarillo, grueso = rojo. */
          let relC;
          {
            /* Tono intermedio: color por el promedio del entorno.
               [CORREGIDO] El tope de 0.95 impedía que un CÚMULO llegara al rojo:
               en una zona de acumulación (muchas filas fuertes pegadas) salía
               una sola línea roja (la fila que tocaba 0.96) en vez de una mancha.
               Ahora, si el entorno es DENSO (sv alto = acumulación real), la celda
               sí es roja; así el cúmulo sale rojo y grueso con sus derivados
               (naranja, amarillo, verde, azul) montados alrededor. Una línea
               suelta tiene entorno pobre y se queda en tonos intermedios. */
            const sv = Math.min(1, suave(i, f) / max);
            relC = sv >= CUMULO_ROJO ? 0.97 : Math.min(0.95, sv);
          }
          if (relC < umbral) continue;
          const rgb = calor(relC);
          if (!rgb) continue;
          const pF = V.mapa.yMin + f * V.mapa.alturaFila;
          const y = Y(pF + V.mapa.alturaFila);
          const h = Math.max(1, Y(pF) - y - huecoV);
          g.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
          g.fillRect(x, y, ancho, h);
        }
      });

      /* ══════════════════════════════════════════════════════════
         ZONAS DE ALTA LIQUIDEZ (datos reales del mapa)

         Se busca dónde se ACUMULAN varios muros rojos: filas de precio
         que salen en ROJO a lo largo de muchas columnas (tiempo). Donde
         eso pasa hay una pared de liquidez real, y el precio suele
         reaccionar al llegar. Se agrupan las filas rojas contiguas en
         zonas y se guardan las más fuertes para marcarlas con tachuela. */
      const redCount = new Float32Array(FILAS);
      cols.forEach((col, i) => {       // [CORREGIDO] cuenta CÚMULOS (entorno denso), no filas sueltas
        for (let f = fMin; f < fMax; f++) {
          if (Math.min(1, suave(i, f) / max) >= CUMULO_ROJO) redCount[f]++;
        }
      });
      const minCols = Math.max(2, Math.floor((hasta - desde) * 0.10)); // rojo en ≥10% del tiempo
      /* Datos REALES para la tarjeta: la columna más reciente SIN refuerzo
         (= dólares estimados de liquidaciones que aún descansan en cada fila),
         y las zonas estructurales vivas (para saber cuántas veces se defendió). */
      const ultBase = columnaDe(V.mapa, hasta - 1, true);
      const estVivas = (V.mapa.zonasEst || []).filter((z) => z.desde <= hasta - 1 && z.hasta > hasta - 1);
      let f = fMin;
      while (f < fMax) {
        if (redCount[f] >= minCols) {
          let f0 = f, fuerza = 0, filas = 0;
          while (f < fMax && redCount[f] >= minCols * 0.6) { fuerza += redCount[f]; filas++; f++; }
          const fc = (f0 + f - 1) / 2;
          const precio = V.mapa.yMin + (fc + 0.5) * V.mapa.alturaFila;
          const pLow = V.mapa.yMin + f0 * V.mapa.alturaFila;
          const pHigh = V.mapa.yMin + f * V.mapa.alturaFila;
          let capital = 0; for (let k = f0; k < f; k++) capital += ultBase[k];
          const tolP = V.mapa.alturaFila * 2;
          const est = estVivas.filter((z) => z.p >= pLow - tolP && z.p <= pHigh + tolP).sort((a, b) => (b.toques || 0) - (a.toques || 0))[0] || null;
          zonasLiq.push({ precio, pLow, pHigh, fuerza, filas, capital, toques: est ? (est.toques || 1) : 0 });
        } else f++;
      }
      // las más fuertes primero; nos quedamos con unas pocas separadas
      zonasLiq.sort((a, b) => b.fuerza - a.fuerza);
      const elegidas = [];
      for (const z of zonasLiq) {
        if (elegidas.length >= 6) break;                 // mas niveles, pero solo los rojos importantes
        if (elegidas.every((e) => Math.abs(Y(e.precio) - Y(z.precio)) > 28)) elegidas.push(z);
      }
      zonasLiq = elegidas;
    }
  }

  /* ── LAS VELAS, con los colores compartidos de Ajustes de grafica (iguales a Confluence) ── */
  const cuerpo = Math.max(1, paso * 0.68), lwM = Math.max(0.8, paso * 0.12);
  vis.forEach((v, i) => {
    const x = i * paso + paso / 2;
    pintarVela(g, x, cuerpo, Y(v.o), Y(v.c), Y(v.h), Y(v.l), v.c >= v.o, lwM);   // apertura y cierre reales (el pintor ordena el cuerpo; así Heikin Ashi y las líneas salen bien)
  });
  cerrarVelas(g, y1);   // tipos de línea / área / columnas (botón de las velitas)

  /* ── LA LÍNEA DEL PRECIO, de borde a borde ── */
  const ult = V.mapa.velas[V.mapa.velas.length - 1];
  const yU = Y(ult.c);
  if (yU > 0 && yU < y1) {
    g.strokeStyle = 'rgba(232,184,75,.8)';
    g.setLineDash([5, 4]); g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, yU); g.lineTo(x1, yU); g.stroke();
    g.setLineDash([]);
  }

  /* ══════════════════════════════════════════════════════════════
     PERFIL DE VOLUMEN — como debe ser

     Nace en el borde derecho y crece HACIA LA IZQUIERDA. Es así en
     todas las plataformas serias: el eje de referencia es la escala de
     precios, y las barras se alejan de ella.

     Y no invade las velas: vive en el 22% que queda libre a la derecha.
     ══════════════════════════════════════════════════════════════ */
  if (V.verPerfil) {
    /* ══════════════════════════════════════════════════════════════
       PERFIL DE VOLUMEN — con información de verdad

       Antes eran barras grises sin criterio. Ahora dice tres cosas
       que un trader usa a diario:

       · COMPRA vs VENTA. Cada barra se parte en dos: verde el volumen
         que entró con velas alcistas, rojo el de las bajistas. De un
         vistazo se ve quién manda a cada precio.

       · EL PUNTO DE CONTROL (POC). El precio donde más se negoció.
         Va en dorado y con su línea: es el imán del rango.

       · EL ÁREA DE VALOR. Donde ocurrió el 70% del negocio. Fuera de
         ella el precio suele moverse rápido; dentro, se atasca.
       ══════════════════════════════════════════════════════════════ */
    const FP = 74;
    const compras = new Float64Array(FP);
    const ventas = new Float64Array(FP);
    const altoP = (yMax - yMin) / FP;

    vis.forEach((v) => {
      const f1 = Math.max(0, Math.floor((v.l - yMin) / altoP));
      const f2 = Math.min(FP - 1, Math.floor((v.h - yMin) / altoP));
      const n = Math.max(1, f2 - f1 + 1);
      // La vela reparte su volumen, y se apunta de qué lado vino
      const sube = v.c >= v.o;
      for (let f = f1; f <= f2; f++) {
        if (sube) compras[f] += v.v / n; else ventas[f] += v.v / n;
      }
    });

    const total = new Float64Array(FP);
    let pocMax = 0, pocIdx = 0, suma = 0;
    for (let f = 0; f < FP; f++) {
      total[f] = compras[f] + ventas[f];
      suma += total[f];
      if (total[f] > pocMax) { pocMax = total[f]; pocIdx = f; }
    }

    if (pocMax > 0) {
      /* El área de valor: se crece desde el POC hacia los lados
         tomando siempre la franja más gruesa, hasta juntar el 70%. */
      let acum = total[pocIdx], arriba = pocIdx, abajo = pocIdx;
      const meta = suma * 0.70;
      while (acum < meta && (abajo > 0 || arriba < FP - 1)) {
        const vA = arriba < FP - 1 ? total[arriba + 1] : -1;
        const vB = abajo > 0 ? total[abajo - 1] : -1;
        if (vA >= vB) { arriba++; acum += Math.max(0, vA); }
        else { abajo--; acum += Math.max(0, vB); }
      }

      const xBorde = x1 - 3;
      const anchoMax = (x1 - xVelas) * 0.90;

      // El fondo del área de valor, muy sutil
      const yVA1 = Y(yMin + (arriba + 1) * altoP), yVA2 = Y(yMin + abajo * altoP);
      g.fillStyle = 'rgba(232,184,75,.045)';
      g.fillRect(xVelas + 4, yVA1, x1 - xVelas - 4, yVA2 - yVA1);

      /* Efecto CRISTAL: cada barra con degradado claro→oscuro, translúcido en
         la punta y sólido en la base (de un lado a otro). ESTÁTICO, sin
         animación. Intenso para que se vea real, no opaco. Mismos datos,
         anchos y split compra/venta; solo cambia el relleno. */
      const segCristal = (xFrom, segW, rgb, op, yA, h) => {
        if (segW <= 0.3) return;
        const gx = g.createLinearGradient(xFrom, 0, xFrom + segW, 0);
        gx.addColorStop(0, `rgba(${rgb},${op * 0.5})`);    // punta: cristal translúcido
        gx.addColorStop(1, `rgba(${rgb},${op})`);          // base: sólido e intenso
        g.fillStyle = gx; g.fillRect(xFrom, yA, segW, h);
      };
      for (let f = 0; f < FP; f++) {
        if (total[f] <= 0) continue;
        const p1 = yMin + f * altoP;
        const yA = Y(p1 + altoP), yB = Y(p1);
        if (yB < -10 || yA > y1 + 10) continue;
        const h = Math.max(1.5, yB - yA - 1);
        const w = anchoMax * (total[f] / pocMax);
        const dentroVA = f >= abajo && f <= arriba;
        const op = dentroVA ? 1 : 0.85;

        if (f === pocIdx) {
          segCristal(xBorde - w, w, '245,205,95', 1, yA, h);    // POC dorado
        } else {
          const wC = w * (compras[f] / Math.max(1e-9, total[f]));
          const wV = w - wC;
          segCristal(xBorde - w, wV, '255,70,90', op, yA, h);   // ventas (izquierda)
          segCristal(xBorde - wC, wC, '46,232,106', op, yA, h); // compras (derecha)
        }
      }

      // La línea del POC, cruzando el gráfico
      const pPoc = yMin + (pocIdx + 0.5) * altoP;
      const yPoc = Y(pPoc);
      if (yPoc > 0 && yPoc < y1) {
        g.strokeStyle = 'rgba(232,184,75,.55)';
        g.setLineDash([3, 4]); g.lineWidth = 1.2;
        g.beginPath(); g.moveTo(0, yPoc); g.lineTo(x1, yPoc); g.stroke();
        g.setLineDash([]);
        g.font = 'bold 9px ui-monospace,monospace';
        g.fillStyle = 'rgba(232,184,75,.9)';
        g.textAlign = 'left';
        g.fillText('POC', xVelas + 8, yPoc - 4);
      }

      // Los bordes del área de valor
      [[yVA1, 'VAH'], [yVA2, 'VAL']].forEach(([yy, et]) => {
        if (yy < 0 || yy > y1) return;
        g.strokeStyle = 'rgba(232,184,75,.22)';
        g.setLineDash([2, 5]); g.lineWidth = 1;
        g.beginPath(); g.moveTo(xVelas + 4, yy); g.lineTo(x1, yy); g.stroke();
        g.setLineDash([]);
        g.font = '8px ui-monospace,monospace';
        g.fillStyle = 'rgba(232,184,75,.5)';
        g.fillText(et, xVelas + 8, yy - 3);
      });
    }
  }

  /* ══════════════════════════════════════════════════════════════
     TACHUELAS DE ALTA LIQUIDEZ

     En la banda del perfil (donde acaban las barras), una tachuelita con
     bordes redondeados y una colita de globo abajo-izquierda marca cada
     zona donde se acumulan muros rojos. Lleva un puntico latente y una
     flecha que apunta al nivel. Al tocar el desplegable, explica que ahí
     hay alta probabilidad de reacción y muestra DATOS REALES: cuántos
     muros se acumulan y el volumen realmente negociado en ese nivel,
     partido en compra y venta. Nada de placeholders.
     ══════════════════════════════════════════════════════════════ */
  V.tachuelas = [];
  V.tachCerrar = null; V.tachPanel = null;
  /* Las etiquetas salen en los NIVELES CON MAS VOLUMEN de lo VISIBLE (perfil de volumen REAL,
     compra/venta), no solo en zonas rojas. Asi aparecen en cualquier zoom y temporalidad (1m
     incluido), siempre con el volumen que de verdad se negocio ahi. El mapa de calor NO se toca. */
  const pxAhora = ult.c;
  // Muros ESTABLES: la magnitud se recalcula SOLO cuando CIERRA una vela (cambia el numero de
  // velas) o cambia el apalancamiento. NO en el refresco intravela de cada 3s (que reconstruye
  // V.mapa con la vela en formacion y, antes, reescalaba todos los numeros: 6.7K -> 57K), ni por
  // frame. Asi el numero de un nivel se queda FIJO toda la vela y solo cambia al cerrar.
  // La clave DEBE incluir la moneda (_par) y la temporalidad (_tf): sin ellas, al cambiar de
  // moneda o de TF con el mismo numero de velas la clave no cambiaba y se quedaban los muros de
  // la moneda anterior (BNB), fuera de pantalla para las demas -> no salian etiquetas en BTC/NEAR
  // ni en temporalidad diaria. Con _par y _tf se recalcula al cambiar de moneda o TF, pero NO en
  // el refresco intravela de 3s (misma moneda, TF y numero de velas), asi sigue estable.
  const claveMuros = _par + '|' + _tf + '|' + V.mapa.velas.length + '|' + V.apal;
  if (V._murosClave !== claveMuros) { V.muros = calcularMuros(V.mapa); V._murosClave = claveMuros; }
  zonasLiq = murosVisibles(V.muros, pxAhora, Y, y1, 9);
  if (zonasLiq.length && !V.verPerfil) {
    const fmtVol = (n) => n >= 1e9 ? (n / 1e9).toFixed(1) + 'B'
      : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M'
      : n >= 1e3 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n).toString();
    const precioAhora = ult.c;
    let carta = null;   // la tarjeta abierta se dibuja al final, encima de todo

    const _now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    zonasLiq.forEach((z, idx) => {
      const yN = Y(z.precio);
      if (yN < 8 || yN > y1 - 10) return;
      const dom = z.volUsd || 0;                             // VOLUMEN REAL negociado ($) en el nivel (testeable)
      /* Debajo del precio = soporte (compra, VERDE); encima = resistencia (venta, ROJO). */
      const alcista = z.lado === 'compra';
      const pal = alcista ? TORNA_VERDE : TORNA_ROJO;
      const col = alcista ? '#2ee86a' : '#ff3b52';
      const cRGB = alcista ? '46,232,106' : '255,59,82';

      g.font = 'bold 9.5px ui-monospace,monospace';
      const pTxt = fmt(z.precio), vTxt = fmtVol(dom);
      const pW = g.measureText(pTxt).width, vW = g.measureText(vTxt).width;
      const h = 21, r = 7, padL = 19, gap = 8, padR = 19;
      const w = Math.min(x1 - 10, padL + pW + gap + vW + padR);
      const x = Math.max(6, Math.min(x1 - w - 4, xVelas + 8));
      const y = Math.max(4, Math.min(y1 - h - 6, yN - h / 2));

      // cuerpo oscuro con SOMBRA NEGRA (relieve 3D), sin brillo de color
      g.save(); g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 8; g.shadowOffsetY = 3;
      g.fillStyle = 'rgba(12,16,23,.96)'; redondeadoLq(g, x, y, w, h, r); g.fill(); g.restore();
      // borde TORNASOL (gradiente que cicla y se desplaza lento, sin parpadeo)
      g.save(); redondeadoLq(g, x + 1, y + 1, w - 2, h - 2, r - 1);
      // Tornasol ESTATICO: la fase sale del PRECIO del nivel (cada etiqueta con su iridiscencia
      // propia) y NO del tiempo. Antes dependia de _now y, como la etiqueta solo se redibuja cada
      // 3s, el degradado saltaba a pasos (el "cambia-pausa-cambia" que se veia raro). Asi es fijo.
      g.strokeStyle = gradTornaLq(g, x, y, x + w, y + h, pal, z.precio * 0.013); g.lineWidth = 2.2; g.stroke(); g.restore();

      // puntico del color
      g.fillStyle = col; g.beginPath(); g.arc(x + 11, y + h / 2, 2.8, 0, Math.PI * 2); g.fill();
      // precio + volumen (el volumen en color, para que se vea)
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      g.fillStyle = '#eef1f4'; g.fillText(pTxt, x + padL, y + h / 2 + 3.3);
      g.fillStyle = col; g.fillText(vTxt, x + padL + pW + gap, y + h / 2 + 3.3);

      // chevron desplegable
      const abierta = V.tachAbierta === idx, cx = x + w - 11, cy = y + h / 2;
      g.strokeStyle = col; g.lineWidth = 1.7; g.lineCap = 'round'; g.beginPath();
      if (abierta) { g.moveTo(cx - 3.5, cy + 2); g.lineTo(cx, cy - 2); g.lineTo(cx + 3.5, cy + 2); }
      else { g.moveTo(cx - 3.5, cy - 2); g.lineTo(cx, cy + 2); g.lineTo(cx + 3.5, cy - 2); }
      g.stroke(); g.lineCap = 'butt';

      V.tachuelas.push({ x, y, w, h, idx });
      if (abierta) carta = { z, idx, alcista, col, cRGB, pal, x, y, h };
    });

    // ── TARJETA DESPLEGABLE (encima de todo) ──
    if (carta) {
      const { z, alcista, col, cRGB, pal } = carta;
      const fmtV = fmtVol;
      const mag = z.volUsd || 0;                        // VOLUMEN REAL negociado ($ nocional) en el nivel
      const volB = z.volBase || 0;                      // unidades reales de la moneda negociadas ahi
      const rel = Math.max(0, Math.min(1, z.rel || 0)); // fuerza 0..1 = lo rojo que es
      const pct = Math.round(rel * 100);
      const dist = ((z.precio - precioAhora) / precioAhora) * 100;
      const signo = dist >= 0 ? '+' : '';
      const F = 'ui-monospace,"IBM Plex Mono",monospace';

      const pw = Math.min(252, x1 - 12);
      const ph = 193;   // margen para el veredicto del pie (Strong supply / Minor level)
      const px = Math.max(6, Math.min(x1 - pw - 6, carta.x));
      let py = carta.y + carta.h + 8;
      if (py + ph > y1 - 4) py = Math.max(4, carta.y - ph - 8);

      // cuerpo + sombra + borde sutil del color del rol
      g.save(); g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 22; g.shadowOffsetY = 7;
      g.fillStyle = 'rgba(15,19,27,.995)'; redondeadoLq(g, px, py, pw, ph, 15); g.fill(); g.restore();
      g.strokeStyle = 'rgba(' + cRGB + ',.30)'; g.lineWidth = 1; redondeadoLq(g, px + .5, py + .5, pw - 1, ph - 1, 15); g.stroke();

      g.save(); redondeadoLq(g, px, py, pw, ph, 15); g.clip();

      // barra de acento superior
      const gacc = g.createLinearGradient(px, py, px + pw, py);
      gacc.addColorStop(0, 'rgba(' + cRGB + ',.9)'); gacc.addColorStop(1, 'rgba(' + cRGB + ',.30)');
      g.fillStyle = gacc; g.fillRect(px, py, pw, 3);

      const tx = px + 15;
      g.textAlign = 'left'; g.textBaseline = 'alphabetic';
      // lado (soporte/demanda arriba verde, resistencia/oferta rojo)
      g.fillStyle = col; g.font = '700 10px ' + F;
      g.fillText(alcista ? '▲  SUPPORT · DEMAND' : '▼  RESISTANCE · SUPPLY', tx, py + 22);

      // precio grande + pildora de distancia
      g.fillStyle = '#f4f6f9'; g.font = '700 18px ' + F;
      g.fillText(fmt(z.precio), tx, py + 48);
      g.font = '700 9.5px ' + F;
      const dtxt = signo + dist.toFixed(2) + '%';
      const dpw = g.measureText(dtxt).width + 18;
      const dpx = px + pw - dpw - 14, dpy = py + 33;
      g.fillStyle = 'rgba(' + cRGB + ',.16)'; redondeadoLq(g, dpx, dpy, dpw, 18, 9); g.fill();
      g.strokeStyle = 'rgba(' + cRGB + ',.5)'; g.lineWidth = 1; redondeadoLq(g, dpx, dpy, dpw, 18, 9); g.stroke();
      g.fillStyle = col; g.textAlign = 'center'; g.fillText(dtxt, dpx + dpw / 2, dpy + 12.5); g.textAlign = 'left';

      // divisor
      g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
      g.beginPath(); g.moveTo(px + 14, py + 62.5); g.lineTo(px + pw - 14, py + 62.5); g.stroke();

      // HERO: magnitud de liquidacion (estatica, sombra negra 3D, sin latido)
      g.fillStyle = '#7e8896'; g.font = '700 8.5px ' + F;
      g.fillText('VOLUME TRADED HERE', tx, py + 79);
      g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 4; g.shadowOffsetY = 2;
      g.fillStyle = col; g.font = '800 30px ' + F;
      g.fillText('$' + fmtV(mag), tx, py + 108); g.restore();
      g.fillStyle = '#9aa4af'; g.font = '400 9px ' + F;
      g.fillText((volB > 0 ? fmtV(volB) + ' ' + _par : 'real') + ' traded at this level (spot volume)', tx, py + 124);

      // STRENGTH: etiqueta + % + barra (en vez de puntos)
      g.fillStyle = '#7e8896'; g.font = '700 8.5px ' + F; g.fillText('WALL STRENGTH', tx, py + 144);
      g.fillStyle = col; g.textAlign = 'right'; g.fillText(pct + '%', px + pw - 15, py + 144); g.textAlign = 'left';
      const bx = tx, by = py + 150, bw = pw - 30, bh = 7;
      g.fillStyle = 'rgba(255,255,255,.08)'; redondeadoLq(g, bx, by, bw, bh, 3.5); g.fill();
      g.save(); redondeadoLq(g, bx, by, bw, bh, 3.5); g.clip();
      const gbar = g.createLinearGradient(bx, by, bx + bw, by);
      gbar.addColorStop(0, 'rgba(' + cRGB + ',.5)'); gbar.addColorStop(1, col);
      g.fillStyle = gbar; g.fillRect(bx, by, Math.max(bh, bw * rel), bh); g.restore();

      // FOOTER: rango de la zona + veredicto
      let lect;
      if (rel >= 0.80) lect = alcista ? ['Strong demand wall', '46,232,106'] : ['Strong supply wall', '255,107,122'];
      else if (rel >= 0.50) lect = ['Significant level', '245,183,74'];
      else lect = ['Minor level', '150,160,172'];
      g.fillStyle = '#6b7482'; g.font = '400 8.5px ' + F;
      g.fillText(fmt(z.pLow) + '  –  ' + fmt(z.pHigh), tx, py + 173);
      g.font = '700 9px ' + F;
      const vpw = g.measureText(lect[0]).width + 24, vph = 17;
      const vpx = px + pw - vpw - 14, vpy = py + 162;
      g.fillStyle = 'rgba(' + lect[1] + ',.14)'; redondeadoLq(g, vpx, vpy, vpw, vph, 8); g.fill();
      g.strokeStyle = 'rgba(' + lect[1] + ',.42)'; g.lineWidth = 1; redondeadoLq(g, vpx, vpy, vpw, vph, 8); g.stroke();
      g.fillStyle = 'rgb(' + lect[1] + ')'; g.beginPath(); g.arc(vpx + 10, vpy + vph / 2, 2.4, 0, Math.PI * 2); g.fill();
      g.fillStyle = 'rgb(' + lect[1] + ')'; g.fillText(lect[0], vpx + 17, vpy + vph / 2 + 3.3);

      g.restore();   // fin recorte

      // X para cerrar
      const xw = 14, xx = px + pw - xw - 10, xy = py + 9;
      g.strokeStyle = 'rgba(210,218,228,.8)'; g.lineWidth = 1.5; g.lineCap = 'round';
      g.beginPath();
      g.moveTo(xx + 2, xy + 2); g.lineTo(xx + xw - 2, xy + xw - 2);
      g.moveTo(xx + xw - 2, xy + 2); g.lineTo(xx + 2, xy + xw - 2);
      g.stroke(); g.lineCap = 'butt';

      V.tachCerrar = { x: xx - 6, y: xy - 6, w: xw + 12, h: xw + 12 };
      V.tachPanel = { x: px, y: py, w: pw, h: ph };
    }
  }

  /* ── LA ESCALA DE PRECIOS: la UNIFORME de la plataforma (assets/js/precio.js) ── */
  pintarEjePrecio(g, { x1, y1, W, H, mDer, pMin: yMin, pMax: yMax, Y, precio: ult.c, sube: ult.c >= ult.o, guia: 'rgba(255,255,255,.05)' });
  if (yU > 0 && yU < y1) { g.font = '8px ui-monospace,monospace'; g.fillStyle = 'rgba(58,40,0,.75)'; g.textAlign = 'left'; g.fillText(_par, x1 + 6, yU + 13); }   // el par junto al precio (si cambió de moneda, aquí lo ve)

  /* ── LAS FECHAS, abajo ── */
  g.fillStyle = '#060709';
  g.fillRect(0, y1, W, mAba);
  g.font = '9px ui-monospace,monospace';
  g.fillStyle = '#6b7681';
  const cada = Math.max(1, Math.floor(vis.length / 6));
  vis.forEach((v, i) => {
    if (i % cada !== 0) return;
    const x = i * paso + paso / 2;
    if (x > xVelas) return;
    const d = new Date(v.t * 1000);
    const et = V.tfLargo
      ? d.toLocaleDateString('es', { day: '2-digit', month: 'short' })
      : d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' });
    g.textAlign = 'center';
    g.fillText(et, x, y1 + 13);
  });
  g.textAlign = 'left';

  /* ══════════════════════════════════════════════════════════════
     LOS DIBUJOS DEL USUARIO

     Se guardan en precio y tiempo, así que al hacer zoom o arrastrar
     se mueven CON el gráfico. Es lo que distingue una herramienta de
     análisis de un simple dibujo encima.
     ══════════════════════════════════════════════════════════════ */
  const Xt = (t) => {
    const i = V.mapa.velas.findIndex((v) => v.t >= t);
    const idx = i < 0 ? V.mapa.velas.length - 1 : i;
    return (idx - desde) * paso + paso / 2;
  };

  const pintarDibujo = (d, enCurso) => {
    const op = enCurso ? 0.65 : 1;
    if (d.tipo === 'horizontal') {
      const y = Y(d.p1);
      if (y < -20 || y > y1 + 20) return;
      g.strokeStyle = `rgba(77,159,255,${op})`;
      g.lineWidth = 1.4;
      g.beginPath(); g.moveTo(0, y); g.lineTo(x1, y); g.stroke();
      g.fillStyle = '#4d9fff';
      g.fillRect(x1 + 1, y - 8, mDer - 3, 16);
      g.fillStyle = '#04121f';
      g.font = 'bold 10px ui-monospace,monospace';
      g.textAlign = 'left';
      g.fillText(fmt(d.p1), x1 + 6, y + 3.5);
      return;
    }

    const xa = Xt(d.t1), xb = Xt(d.t2);
    const ya = Y(d.p1), yb = Y(d.p2);

    if (d.tipo === 'linea') {
      g.strokeStyle = `rgba(77,159,255,${op})`;
      g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(xa, ya); g.lineTo(xb, yb); g.stroke();
      if (!enCurso) {
        g.fillStyle = '#4d9fff';
        [[xa, ya], [xb, yb]].forEach(([px, py]) => {
          g.beginPath(); g.arc(px, py, 3.5, 0, Math.PI * 2); g.fill();
        });
      }
      return;
    }

    if (d.tipo === 'fibo') {
      const alto = d.p2 - d.p1;
      const izq = Math.min(xa, xb), der = Math.max(xa, xb);
      const cols = ['#787b86', '#f23645', '#ff9800', '#4caf50', '#089981', '#00bcd4', '#787b86'];
      FIBO.forEach((niv, i) => {
        const p = d.p1 + alto * niv;
        const y = Y(p);
        if (y < -20 || y > y1 + 20) return;
        g.strokeStyle = cols[i] + (enCurso ? '99' : 'dd');
        g.lineWidth = (niv === 0.618 || niv === 0.5) ? 1.6 : 1;
        g.beginPath(); g.moveTo(izq, y); g.lineTo(Math.max(der, x1), y); g.stroke();
        g.fillStyle = cols[i];
        g.font = '9px ui-monospace,monospace';
        g.textAlign = 'left';
        g.fillText(`${(niv * 100).toFixed(1)}%  ${fmt(p)}`, izq + 5, y - 3);
      });
    }
  };

  V.dibujos.forEach((d) => pintarDibujo(d, false));
  if (V.enCurso) pintarDibujo(V.enCurso, true);

  /* ══════════════════════════════════════════════════════════════
     LA CRUZ — precio y hora bajo el puntero
     ══════════════════════════════════════════════════════════════ */
  /* Cruz del cursor en su capa propia (lq-cross) para seguir al cursor SIN lag,
     sin esperar al redibujo pesado. Aqui solo se guarda su geometria. */
  V._cruzGeo = { x1, y1, yMin, yMax, mDer, paso, vis };
  // Geometria para la LINEA DIVISORIA animada (capa lq-div): marca donde acaban las velas y
  // empieza la zona de proyeccion (etiquetas / perfil). Su loop rAF se anima solo.
  V._divGeo = { xVelas, x1, y1, W, H };
  if (!_divRAF && $('lq-div')) tickDivisorLQ();
  dibujarCruzLQ();

  /* ── Tus órdenes y alertas (clic derecho): AL FINAL, encima de todo ── */
  if (_od) {
    _zonasOd = _od.pintar(g, {
      x1, y1, Y, pMin: yMin, pMax: yMax,
      simbolo: (PARES.find((p) => p.id === _par) || {}).s || ''
    });
  }

  /* Barra de herramientas compartida: se le pasa la geometría de ESTA
     gráfica y repinta los dibujos del usuario encima. */
  if (_barra) _barra.redibujar({ W, H, x1: xVelas, y1, pMin: yMin, pMax: yMax, Y, ancho: V.ancho, paso, fin: desde + V.ancho }, V.mapa.velas, _par);
}

/* ══════════════════════════════════════════════════════════════
   GESTOS — arrastrar y zoom

   El mapa NO se recalcula al mover: se vuelve a pintar con las
   coordenadas nuevas. Por eso queda pegado a las velas siempre.
   ══════════════════════════════════════════════════════════════ */
/* Dibuja SOLO la cruz del cursor en su capa ligera (lq-cross). Barata: corre en
   cada mousemove al instante, sin recalcular ni repintar el mapa de liquidez. */
function dibujarCruzLQ() {
  const cc = $('lq-cross'), cvm = $('lq-cv'), G = V._cruzGeo; if (!cc || !cvm || !G) return;
  const paso = G.paso, vis = G.vis || [];
  pintarCruceta(cc, cvm, {
    x1: G.x1, y1: G.y1, mDer: G.mDer, pMin: G.yMin, pMax: G.yMax,
    timeAt: (cx) => { const iv = Math.floor(cx / paso); return (iv >= 0 && iv < vis.length) ? vis[iv].t : null; },
    fmt: (p) => fmt(p),
    fmtFecha: (t) => { const dd = new Date(t * 1000); return dd.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  }, (V.cruzX >= 0 && V.cruzY >= 0) ? { x: V.cruzX, y: V.cruzY } : null);
}
let _lqPend = false;
function lqVivo() { if (_lqPend) return; _lqPend = true; requestAnimationFrame(() => { _lqPend = false; try { dibujar(); } catch (_) {} }); }

/* ══════════════════════════════════════════════════════════════
   LINEA DIVISORIA de la zona de proyeccion (capa propia lq-div)

   La grafica real termina en xVelas; de ahi a la escala de precio hay una banda de PROYECCION
   (transparente) donde viven las etiquetas y el perfil de volumen. Si el usuario arrastra las velas
   hasta meterlas ahi, se le "desaparecen". Esta linea punteada animada marca el limite: "de aqui a la
   derecha es informacion, no metas la grafica". Vive en su propia capa ligera (lq-div) con su loop
   rAF, asi se anima suave SIN repintar el heatmap (que solo se redibuja por evento). No toca el eje
   inferior de precio/fechas (se detiene en y1). El arrastre ademas queda topado (mover/zoom) para que
   las velas nunca se escondan del todo. */
let _divRAF = null;
function dibujarDivisorLQ() {
  const cd = $('lq-div'), G = V._divGeo; if (!cd || !G) return;
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const W = G.W, H = G.H, x = Math.round(G.xVelas) + 0.5, y0 = 5, y1 = G.y1;
  const wPx = Math.round(W * dpr), hPx = Math.round(H * dpr);
  if (cd.width !== wPx || cd.height !== hPx) { cd.width = wPx; cd.height = hPx; cd.style.width = W + 'px'; cd.style.height = H + 'px'; }
  const g = cd.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  const now = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  const CY = '92,208,238';
  // (sin tinte de banda: la zona del perfil de volumen se deja EXACTAMENTE como estaba)
  // Linea punteada animada (marcha hacia abajo) con glow suave.
  g.save();
  g.strokeStyle = `rgba(${CY},.9)`; g.lineWidth = 1.4;
  g.shadowColor = `rgba(${CY},.75)`; g.shadowBlur = 7;
  g.setLineDash([6, 7]); g.lineDashOffset = -((now / 32) % 13);
  g.beginPath(); g.moveTo(x, y0); g.lineTo(x, y1); g.stroke();
  g.restore();
  // Puntico latente arriba y etiqueta vertical pequena.
  const pulso = 0.5 + 0.5 * Math.sin(now / 420);
  g.save(); g.shadowColor = `rgba(${CY},.9)`; g.shadowBlur = 5 + 5 * pulso;
  g.fillStyle = `rgba(${CY},${(0.6 + 0.4 * pulso).toFixed(3)})`;
  g.beginPath(); g.arc(x, y0 + 2.5, 2.4, 0, 6.2832); g.fill(); g.restore();
  g.save();
  g.translate(x + 4, y0 + 14); g.rotate(Math.PI / 2);
  g.font = '700 7.5px ui-monospace,monospace'; g.fillStyle = `rgba(${CY},.72)`;
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('PROJECTION', 0, 0);
  g.restore();
}
function tickDivisorLQ() {
  if (!$('lq-div')) { _divRAF = null; return; }        // seccion cerrada: se detiene solo
  if (!document.hidden) { try { dibujarDivisorLQ(); } catch (_) {} }
  _divRAF = requestAnimationFrame(tickDivisorLQ);
}

function engancharGestos(cv) {
  const total = () => V.mapa ? V.mapa.velas.length : 0;

  const mover = (dx, dy) => {
    const W = cv.clientWidth || 900;
    const paso = (W * 0.70) / V.ancho;
    const velasMovidas = dx / Math.max(0.5, paso);
    /* [CORREGIDO] El tope de "total - 20" cortaba el gráfico al llegar
       a la derecha. Ahora se puede seguir hasta dejar las velas atrás,
       que es lo normal en cualquier gráfico de trading: así se ve el
       espacio de proyección hacia delante. */
    const topeDer = total() - Math.round(V.ancho * 0.5);   // tope: nunca menos del ~50% de velas (no se esconden en la zona de proyeccion)
    V.desde = Math.max(-V.ancho * 0.15, Math.min(topeDer, V.desde - velasMovidas));
    if (dy !== 0) {
      // Mover en vertical desactiva el ajuste automático
      V.autoY = false;
      const H = cv.clientHeight || 500;
      const rango = (V.yMax - V.yMin) * (V.zoomY || 1);   // rango EFECTIVO (con el zoom del usuario)
      const d = (dy / H) * rango;
      V.yMin += d; V.yMax += d;
    }
    dibujar();
  };

  const zoom = (factor, centroX) => {
    const W = cv.clientWidth || 900;
    const rel = Math.max(0, Math.min(1, centroX / (W * 0.70)));
    const anclaje = V.desde + V.ancho * rel;
    V.ancho = Math.max(25, Math.min(total(), Math.round(V.ancho * factor)));
    const topeDer = total() - Math.round(V.ancho * 0.5);   // tope: nunca menos del ~50% de velas (no se esconden en la zona de proyeccion)
    V.desde = Math.max(-V.ancho * 0.15, Math.min(topeDer, anclaje - V.ancho * rel));
    V.autoY = true;
    dibujar();
  };

  /* Traduce un punto de la pantalla a precio y tiempo. Guardar así
     los dibujos es lo que hace que se peguen al gráfico. */
  const aDatos = (px, py) => {
    const W = cv.clientWidth || 900, H = cv.clientHeight || 500;
    const x1 = W - 56, y1 = H - 20;
    const paso = (x1 * 0.70) / V.ancho;
    const i = Math.max(0, Math.min(V.mapa.velas.length - 1,
      Math.round(V.desde + px / Math.max(0.5, paso))));
    const rY = rangoY();
    return {
      t: V.mapa.velas[i].t,
      p: rY.yMin + (rY.yMax - rY.yMin) * ((y1 - py) / y1)
    };
  };

  // ── Ratón ──
  cv.addEventListener('mousedown', (e) => {
    const r = cv.getBoundingClientRect();
    const px = e.clientX - r.left, py = e.clientY - r.top;

    // ¿Se tocó una tachuela de liquidez? Abre/cierra su desplegable.
    if (clicTachuela(px, py)) return;

    // Si hay una herramienta activa, se dibuja en vez de arrastrar.
    if (V.herramienta) {
      const d = aDatos(px, py);
      if (V.herramienta === 'horizontal') {
        V.dibujos.push({ tipo: 'horizontal', p1: d.p });
        V.herramienta = null;
        marcarHerramienta();
        dibujar();
        return;
      }
      V.enCurso = { tipo: V.herramienta, t1: d.t, p1: d.p, t2: d.t, p2: d.p };
      return;
    }

    V.arrastrando = true; V.x0 = e.clientX; V.y0 = e.clientY;
    V.dragEsc = (px > cv.clientWidth - 56);   // sobre el eje de precio (derecha) → escala vertical
    V.dragX = !V.dragEsc && (py > cv.clientHeight - 24) && (px < cv.clientWidth - 56);   // sobre el eje de fechas (abajo) → escala horizontal
    cv.style.cursor = V.dragEsc ? 'ns-resize' : (V.dragX ? 'ew-resize' : 'grabbing');
  });
  window.addEventListener('mousemove', (e) => {
    if (V.enCurso) {
      const r = cv.getBoundingClientRect();
      const d = aDatos(e.clientX - r.left, e.clientY - r.top);
      V.enCurso.t2 = d.t; V.enCurso.p2 = d.p;
      dibujar();
      return;
    }
    if (!V.arrastrando) return;
    // Reaplica el cursor del arrastre en cada movimiento: orden.js repone 'crosshair' con su
    // propio mousemove, asi que al arrastrar el eje de precios la flecha vertical se perdia y
    // volvia la cruceta.
    cv.style.cursor = V.dragEsc ? 'ns-resize' : (V.dragX ? 'ew-resize' : 'grabbing');
    if (V.dragEsc) {   // arrastre sobre el eje de precio → estira/contrae la escala vertical (como TradingView)
      const dy = e.clientY - V.y0;
      if (Math.abs(dy) > 1) { V.zoomY = Math.max(0.2, Math.min(6, (V.zoomY || 1) * (1 + dy * 0.004))); V.y0 = e.clientY; dibujar(); }
      return;
    }
    if (V.dragX) {   // arrastre sobre el eje de FECHAS → estira/contrae el tiempo (↔, como TradingView)
      const dxx = e.clientX - V.x0;
      if (Math.abs(dxx) > 2) { V.ancho = Math.max(25, Math.min(total(), Math.round((V.ancho || 90) * (1 + dxx * 0.006)))); V.x0 = e.clientX; dibujar(); }
      return;
    }
    mover(e.clientX - V.x0, e.clientY - V.y0);
    V.x0 = e.clientX; V.y0 = e.clientY;
  });
  window.addEventListener('mouseup', (e) => {
    if (V.enCurso) {
      // Un clic sin arrastrar no cuenta como línea
      const movido = V.enCurso.t1 !== V.enCurso.t2 || V.enCurso.p1 !== V.enCurso.p2;
      if (movido) V.dibujos.push(V.enCurso);
      V.enCurso = null;
      V.herramienta = null;
      marcarHerramienta();
      dibujar();
      return;
    }
    V.arrastrando = false; V.dragEsc = false; V.dragX = false;
    // Al soltar, recalcula el cursor segun donde quedo (eje de precios -> ns-resize, fechas -> ew-resize).
    const r = cv.getBoundingClientRect(), lx = e.clientX - r.left, ly = e.clientY - r.top;
    cv.style.cursor = (lx >= 0 && ly >= 0 && lx <= r.width && ly <= r.height) ? ((lx > cv.clientWidth - 56) ? 'ns-resize' : ((ly > cv.clientHeight - 24) ? 'ew-resize' : 'crosshair')) : 'crosshair';
  });
  // La cruz sigue al puntero. Se redibuja solo si de verdad se movió.
  cv.addEventListener('mousemove', (e) => {
    const r = cv.getBoundingClientRect();
    const nx = Math.round(e.clientX - r.left), ny = Math.round(e.clientY - r.top);
    if (!V.arrastrando && !V.herramienta) cv.style.cursor = sobreTachuela(nx, ny) ? 'pointer' : (nx > cv.clientWidth - 56) ? 'ns-resize' : ((ny > cv.clientHeight - 24) ? 'ew-resize' : 'crosshair');   // etiqueta → manita · precio → ↕ · fechas → ↔ · grafico → cruz
    if (nx === V.cruzX && ny === V.cruzY) return;
    V.cruzX = nx; V.cruzY = ny;
    dibujarCruzLQ();   // SOLO la cruz (capa ligera lq-cross). El mapa NO depende del cursor, asi que no se repinta al mover: repintarlo en cada mousemove (lo que habia antes) saturaba el hilo y hacia que la cruceta fuera con lag.
  });
  cv.addEventListener('mouseleave', () => { V.cruzX = -1; V.cruzY = -1; dibujarCruzLQ(); });

  cv.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = cv.getBoundingClientRect();
    zoom(e.deltaY > 0 ? 1.14 : 0.88, e.clientX - r.left);
  }, { passive: false });

  // ── Táctil: un dedo mueve, dos dedos hacen zoom (horizontal si el pellizco es
  //    ancho, vertical si es alto — como en Smart Pools) ──
  let d0 = 0, dx0 = 0, dy0 = 0;
  cv.addEventListener('touchstart', (e) => {
    if (e.touches.length === 1) {
      const r = cv.getBoundingClientRect();
      if (clicTachuela(e.touches[0].clientX - r.left, e.touches[0].clientY - r.top)) return;
      V.arrastrando = true;
      V.x0 = e.touches[0].clientX; V.y0 = e.touches[0].clientY;
    } else if (e.touches.length === 2) {
      V.arrastrando = false;
      dx0 = Math.abs(e.touches[0].clientX - e.touches[1].clientX);
      dy0 = Math.abs(e.touches[0].clientY - e.touches[1].clientY);
      d0 = Math.hypot(dx0, dy0);
    }
  }, { passive: true });

  cv.addEventListener('touchmove', (e) => {
    if (e.touches.length === 1 && V.arrastrando) {
      e.preventDefault();
      mover(e.touches[0].clientX - V.x0, e.touches[0].clientY - V.y0);
      V.x0 = e.touches[0].clientX; V.y0 = e.touches[0].clientY;
    } else if (e.touches.length === 2 && d0 > 0) {
      e.preventDefault();
      const dx = Math.abs(e.touches[0].clientX - e.touches[1].clientX);
      const dy = Math.abs(e.touches[0].clientY - e.touches[1].clientY);
      const d = Math.hypot(dx, dy);
      if (Math.abs(dy - dy0) > Math.abs(dx - dx0) && Math.abs(dy - dy0) > 6) {
        // pellizco VERTICAL → estira/contrae la escala de precios
        V.zoomY = Math.max(0.2, Math.min(6, (V.zoomY || 1) * (dy0 / Math.max(1, dy))));
        dibujar();
      } else if (Math.abs(d - d0) > 6) {
        // pellizco HORIZONTAL → zoom en el tiempo (comportamiento de siempre)
        const r = cv.getBoundingClientRect();
        const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2 - r.left;
        zoom(d0 / d, cx);
      }
      d0 = d; dx0 = dx; dy0 = dy;
    }
  }, { passive: false });

  cv.addEventListener('touchend', () => { V.arrastrando = false; d0 = 0; });

  // Doble toque o doble clic: volver al encuadre inicial
  cv.addEventListener('dblclick', () => encuadrar());
  cv.style.cursor = 'crosshair';
}


/** Elegir moneda y pagar. */
function comprarPro(plan) {
  const p = PLANES_PRO.find((x) => x.id === plan) || PLANES_PRO[0];
  const prev = document.querySelector('.lqp-msg');
  if (prev) prev.remove();

  const zona = document.querySelector('.lqp-planes');
  if (!zona) return;

  zona.insertAdjacentHTML('beforebegin', `
    <div class="lqp-msg" id="lqp-pago">
      <b>${p.nombre} · ${p.usd} USD</b>
      ¿Con qué quieres pagar?
      <div class="lqp-mon">
        <button data-pago="bnb">BNB</button>
        <button data-pago="usdt">USDT</button>
      </div>
    </div>`);

  document.querySelectorAll('[data-pago]').forEach((b) => b.onclick = () => pagar(plan, b.dataset.pago));
}

async function pagar(plan, moneda) {
  const caja = $('lqp-pago'); if (!caja) return;
  const decir = (t) => { caja.innerHTML = `<b>Pago</b>${t}`; };

  const cuentaP = ((wallet.cuentaActual && wallet.cuentaActual()) || '').toLowerCase();
  const esOwnerP = OWNER && cuentaP === OWNER.toLowerCase();
  // El owner no paga; y mientras el cobro no esté activo se entra libremente. En ambos
  // casos ya se pasó por la pantalla de planes, así que se concede el acceso.
  if (esOwnerP || !PRO) {
    decir(esOwnerP ? '¡Listo! Acceso de owner, sin cobro.' : 'El cobro todavía no está activo. Estás en fase de pruebas: puedes usar las herramientas libremente.');
    window.__proOk = true;
    setTimeout(() => portada(), 1200);
    return;
  }
  try {
    decir('Confirma en tu wallet…');
    const firm = await wallet.firmante();
    const c = new ethers.Contract(PRO, ABI_PRO, firm);

    if (moneda === 'bnb') {
      const coste = await c.costeEnBnb(plan);
      const tx = await c.comprarConBnb(plan, { value: coste });
      await tx.wait();
    } else {
      /* Con USDT hacen falta dos firmas: primero el permiso por la
         cantidad exacta, después el pago. Se avisa para que nadie se
         extrañe de que la wallet pregunte dos veces. */
      const coste = await c.costeEnUsdt(plan);
      const USDT = '0x55d398326f99059fF775485246999027B3197955';
      const erc = new ethers.Contract(USDT, ['function approve(address,uint256) returns (bool)'], firm);
      decir('Primera firma: dar permiso por la cantidad exacta…');
      await (await erc.approve(PRO, coste)).wait();
      decir('Segunda firma: el pago…');
      await (await c.comprarConUsdt(plan)).wait();
    }
    decir('¡Listo! Ya tienes acceso.');
    setTimeout(() => portada(), 1200);
  } catch (err) {
    const m = String(err?.shortMessage || err?.reason || err?.message || err);
    decir(/reject|denied/i.test(m) ? 'Cancelaste la firma.' : 'No se pudo completar el pago. Inténtalo de nuevo.');
  }
}

/* ══════════════════════════════════════════════════════════════
   DESPLEGABLES
   Con 26 monedas y 9 temporalidades, las filas de botones no caben.
   Un desplegable con buscador es más rápido y ocupa nada.
   ══════════════════════════════════════════════════════════════ */
function cerrarMenus() {
  document.querySelectorAll('.lq-menu, #lq-tfmenu').forEach((x) => x.remove());
}

function abrirMenu(anclaje, html, alSeleccionar, conBuscador) {
  cerrarMenus();
  const r = anclaje.getBoundingClientRect();
  const m = document.createElement('div');
  m.className = 'lq-menu';
  m.innerHTML = (conBuscador
    ? `<input class="lq-buscar" id="lq-buscar" placeholder="Buscar…" autocomplete="off">`
    : '') + `<div class="lq-menu-lista">${html}</div>`;
  document.body.appendChild(m);

  // Se coloca bajo el botón, pero sin salirse de la pantalla
  const ancho = m.offsetWidth || 220;
  m.style.left = Math.max(8, Math.min(window.innerWidth - ancho - 8, r.left)) + 'px';
  m.style.top = (r.bottom + 6) + 'px';
  const alto = m.offsetHeight;
  if (r.bottom + 6 + alto > window.innerHeight - 8) {
    m.style.maxHeight = (window.innerHeight - r.bottom - 18) + 'px';
  }

  m.addEventListener('click', (e) => e.stopPropagation());
  m.querySelectorAll('[data-val]').forEach((b) => b.onclick = () => {
    alSeleccionar(b.dataset.val);
    cerrarMenus();
  });

  const bus = m.querySelector('#lq-buscar');
  if (bus) {
    bus.oninput = () => {
      const q = bus.value.toLowerCase().trim();
      m.querySelectorAll('[data-val]').forEach((x) => {
        x.style.display = !q || x.dataset.busca.includes(q) ? '' : 'none';
      });
    };
    setTimeout(() => { try { bus.focus(); } catch (_) {} }, 60);
  }
  setTimeout(() => document.addEventListener('click', cerrarMenus, { once: true }), 10);
}

/* ══════════════════════════════════════════════════════════════
   LOGOS DE LAS MONEDAS
   Vienen de CoinGecko y se guardan un día en el navegador. Si no
   llegan, queda la inicial: nunca un hueco vacío.
   ══════════════════════════════════════════════════════════════ */
const CLAVE_LOGOS_LQ = 'aurex-logos';
let _logosLq = null;

async function ponerLogosLq() {
  if (!_logosLq) {
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE_LOGOS_LQ) || 'null');
      if (g && Date.now() - g.cuando < 86400000) _logosLq = g.datos;
    } catch (_) {}
  }
  if (!_logosLq) {
    try {
      const ids = PARES.map((p) => p.cg).filter(Boolean).join(',');
      const r = await fetch(`https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${ids}&per_page=250`);
      const j = await r.json();
      _logosLq = {};
      j.forEach((x) => { _logosLq[x.id] = x.image; });
      try { localStorage.setItem(CLAVE_LOGOS_LQ, JSON.stringify({ cuando: Date.now(), datos: _logosLq })); } catch (_) {}
    } catch (_) { _logosLq = {}; }
  }
  document.querySelectorAll('.lq-logo').forEach((el) => {
    const url = _logosLq && el.dataset.cg && _logosLq[el.dataset.cg];
    if (url) { el.style.backgroundImage = `url(${url})`; el.classList.add('con'); el.textContent = ''; el.classList.remove('con-ico', 'con-svg'); }
    else if (el.dataset.ico) { el.style.backgroundImage = ''; el.classList.remove('con'); pintarIcono(el); }
    else { el.textContent = ''; el.classList.remove('con-ico', 'con-svg'); }
  });
}

function menuPares() {
  /* [UNIFICADO] EL selector compartido de Análisis (selector-pares.js): misma lista en todas las secciones,
     solo monedas operables, precio + 24 h + liquidez real, y tocar el botón de nuevo lo cierra. */
  abrirSelectorPares($('lq-sel-par'), { actual: _par, alSeleccionar: (v) => {
    _par = v;
    /* Una ficha de otra moneda no puede quedarse abierta. */
    try { if (_od && _od.cerrarFichas) _od.cerrarFichas(); } catch (_) {}
    const b = $('lq-sel-par').querySelector('b');
    if (b) b.textContent = v;
    // cabecera: logo + precio/rango de la nueva moneda
    const lg = $('lq-cur-logo'), np = PARES.find((p) => p.id === v) || PARES[0];
    if (lg) { lg.dataset.cg = np.cg || ''; lg.dataset.ico = np.ico || ''; lg.style.backgroundImage = ''; lg.classList.remove('con'); lg.textContent = ''; lg.classList.remove('con-ico'); ponerLogosLq(); }
    ['lq-px-now', 'lq-px-hi', 'lq-px-lo'].forEach((id) => { const e = $(id); if (e) e.textContent = '—'; });
    actualizarCabeceraPrecio();
    V.dibujos = [];          // los dibujos son de la moneda anterior
    pintar();
  } });
}

/* Cablea el filtro "solo operables" y la búsqueda agrupada sobre el menú que
   crea abrirMenu (.lq-menu en el body). Se llama justo tras abrir el menú. */
function montarFiltroLq() {
  const m = document.querySelector('.lq-menu'); if (!m) return;
  const ocultarVacios = () => m.querySelectorAll('.lq-cat').forEach((g) => {
    let hay = false, sig = g.nextElementSibling;
    while (sig && !sig.classList.contains('lq-cat')) { if (sig.style.display !== 'none') { hay = true; break; } sig = sig.nextElementSibling; }
    g.style.display = hay ? '' : 'none';
  });
  const aplicarBusqueda = () => {
    const bus = m.querySelector('#lq-buscar');
    const q = (bus && bus.value || '').toLowerCase().trim();
    m.querySelectorAll('[data-val]').forEach((x) => {
      const okB = !q || x.dataset.busca.includes(q);
      const okF = !_soloOp || !x.classList.contains('no-operable');
      x.style.display = (okB && okF) ? '' : 'none';
    });
    ocultarVacios();
  };
  const bus = m.querySelector('#lq-buscar');
  if (bus) bus.oninput = aplicarBusqueda;      // reemplaza la búsqueda plana de abrirMenu
  const aplicarFiltro = async () => {
    if (!_operables) {
      try { const tk = await import('./tokens.js?v=125'); _operables = new Set(Object.values(tk.MONEDAS).map((x) => x.simbolo)); if (_operables.has('BTCB')) _operables.add('BTC'); }
      catch (_) { _operables = new Set(); }
    }
    m.querySelectorAll('[data-val]').forEach((x) => x.classList.toggle('no-operable', !_operables.has(x.dataset.val)));
    aplicarBusqueda();
  };
  const bf = m.querySelector('#lq-filtro');
  if (bf) bf.onclick = (e) => {
    e.stopPropagation();
    _soloOp = !_soloOp;
    bf.classList.toggle('on', _soloOp);
    bf.querySelector('.lq-fl-ic').textContent = _soloOp ? '\u2713' : '\u25CB';
    aplicarFiltro();
  };
  aplicarFiltro();
}

function menuTfs() {
  /* Mismo desplegable que Heat Pools (#mu-tfmenu): un cuadradito en rejilla de
     3 columnas con TODAS las temporalidades, no la lista vertical. Uniformidad
     entre secciones. Volver a tocar el botón lo cierra. */
  const ancla = $('lq-sel-tf');
  const ya = $('lq-tfmenu'); if (ya) { ya.remove(); return; }
  cerrarMenus();
  const menu = document.createElement('div');
  menu.id = 'lq-tfmenu';
  menu.innerHTML = TFS.map((t) =>
    `<button type="button" class="lq-tfmenu-it ${t.id === _tf ? 'on' : ''}" data-ltf="${t.id}">${esc(t.n)}</button>`).join('');
  document.body.appendChild(menu);
  const r = ancla.getBoundingClientRect();
  const w = menu.offsetWidth || 210;
  menu.style.top = (r.bottom + 6) + 'px';
  menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
  menu.querySelectorAll('.lq-tfmenu-it').forEach((it) => it.onclick = () => {
    _tf = it.dataset.ltf;
    const b = ancla.querySelector('b');
    if (b) b.textContent = (TFS.find((t) => t.id === _tf) || {}).n || _tf;
    V.dibujos = [];
    menu.remove();
    pintar();
  });
  const cerrarM = (ev) => {
    if (!menu.contains(ev.target) && ev.target !== ancla && !ancla.contains(ev.target)) {
      menu.remove(); document.removeEventListener('click', cerrarM);
    }
  };
  setTimeout(() => document.addEventListener('click', cerrarM), 10);
}

/* ══════════════════════════════════════════════════════════════
   GUARDAR IMAGEN

   Se copia el gráfico a un lienzo nuevo y se le añade NUESTRA marca:
   el nombre y el par abajo. Así, cuando alguien comparte su análisis,
   va firmado. Es publicidad que se reparte sola.
   ══════════════════════════════════════════════════════════════ */
/* ══════════════════════════════════════════════════════════════
   GUARDAR IMAGEN

   La imagen que se comparte lleva su propia franja de marca abajo:
   el logo grande y nítido, y a su derecha los dos textos en dorado.

   IMPORTANTE: la marca de agua de la interfaz NO sale aquí. Son dos
   cosas distintas, y duplicarlas quedaría mal. Por eso se oculta
   mientras se hace la captura y se devuelve después.
   ══════════════════════════════════════════════════════════════ */
function guardarImagen() {
  const cv = document.querySelector('.lq-cv');
  if (!cv) return;

  // Fuera la marca de la interfaz durante la captura
  const marca = document.querySelector('.lq-marca');
  const antes = marca ? marca.style.display : null;
  if (marca) marca.style.display = 'none';
  const devolver = () => { if (marca) marca.style.display = antes || ''; };

  try {
    const esc2 = cv.width / cv.clientWidth;
    const barra = 78 * esc2;
    const out = document.createElement('canvas');
    out.width = cv.width;
    out.height = cv.height + barra;
    const g = out.getContext('2d');

    g.fillStyle = '#050608';
    g.fillRect(0, 0, out.width, out.height);
    g.drawImage(cv, 0, 0);
    try { const nv = cv.parentNode && cv.parentNode.querySelector('.nv-cvh'); if (nv && nv.width) g.drawImage(nv, 0, 0, cv.width, cv.height); } catch (_) {}   // los DIBUJOS del usuario

    const yB = cv.height;
    g.fillStyle = '#060709';
    g.fillRect(0, yB, out.width, barra);
    g.fillStyle = 'rgba(232,184,75,.35)';
    g.fillRect(0, yB, out.width, 2 * esc2);

    /* Los textos y la fecha se pintan siempre; el logo se añade cuando
       carga. Si tardara o fallara, la imagen sale igual con su marca
       de texto: nunca se queda el usuario sin su captura. */
    const pintarTextos = (xTexto) => {
      g.textAlign = 'left';
      g.fillStyle = '#E8B84B';
      g.font = `800 ${19 * esc2}px system-ui,sans-serif`;
      g.fillText('Liquidity Pools', xTexto, yB + 34 * esc2);

      g.font = `700 ${14 * esc2}px ui-monospace,monospace`;
      g.fillStyle = '#C9A84B';
      g.fillText('decfreedom.com', xTexto, yB + 56 * esc2);

      // A la derecha, el par y la fecha
      g.textAlign = 'right';
      g.fillStyle = '#8b96a3';
      g.font = `700 ${14 * esc2}px ui-monospace,monospace`;
      g.fillText(`${_par} · ${_tf}`, out.width - 20 * esc2, yB + 34 * esc2);
      g.font = `${11 * esc2}px ui-monospace,monospace`;
      g.fillStyle = '#6b7681';
      g.fillText(new Date().toLocaleString('es',
        { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
        out.width - 20 * esc2, yB + 56 * esc2);
      g.textAlign = 'left';
    };

    const bajar = () => out.toBlob((blob) => {
      devolver();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `decfreedom-liquidity-${_par}-${_tf}-${Date.now()}.png`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    }, 'image/png');

    const logo = new Image();
    let hecho = false;
    const una = (conLogo) => {
      if (hecho) return; hecho = true;
      pintarTextos(conLogo ? 20 * esc2 + conLogo + 18 * esc2 : 20 * esc2);
      bajar();
    };
    logo.onload = () => {
      try {
        // Nítido y grande: es la firma de la imagen
        const alto = 52 * esc2;
        const ancho = Math.round(logo.width * (alto / logo.height));
        g.drawImage(logo, 20 * esc2, yB + (barra - alto) / 2, ancho, alto);
        una(ancho);
      } catch (_) { una(0); }
    };
    logo.onerror = () => una(0);
    setTimeout(() => una(0), 1500);
    logo.src = 'assets/img/cco-marca.png';
  } catch (_) { devolver(); }
}

/** Refleja en los botones qué herramienta está activa. */
function marcarHerramienta() {
  document.querySelectorAll('[data-tool-lq]').forEach((b) => {
    b.classList.toggle('on', b.dataset.toolLq === V.herramienta);
  });
  const cv = document.querySelector('.lq-cv');
  if (cv) cv.style.cursor = 'crosshair';
}

/** Deja la vista en su posición natural: lo último, a la derecha. */
function encuadrar() {
  const n = V.mapa ? V.mapa.velas.length : 0;
  V.ancho = Math.min(n, window.innerWidth < 700 ? 90 : 150);
  V.desde = Math.max(0, n - V.ancho);
  V.autoY = true;
  V.zoomY = 1;                 // el doble clic también resetea la escala vertical
  dibujar();
}

const fmt = (p) => fmtPrecioU(p);   // regla única de decimales (assets/js/precio.js)

function redondeadoLq(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/* ── TORNASOL de las etiquetas (como las H/L de Catalyst): gradiente IRIDISCENTE que recorre
   varios tonos y se desplaza LENTO (sin parpadeo). Dos familias: una CALIDA que lee ROJO estilo
   YouTube (ventas) y una FRIA que lee VERDE neon (compras). Varios tonos a la vez = tornasol que
   se ve de verdad; moderado, sin neon agresivo. El 3D lo da la sombra NEGRA, no un brillo. */
const TORNA_ROJO = ['#ff4d6e', '#ff7a3c', '#ffcf5e', '#ff5bc0', '#ff3b52', '#ffa86b'];
const TORNA_VERDE = ['#2ee86a', '#46f0c0', '#8ef0ff', '#c6f07a', '#15b84f', '#7af0a0'];
function gradTornaLq(g, x0, y0, x1b, y1b, pal, off) {
  let grad; try { grad = g.createLinearGradient(x0, y0, x1b, y1b); } catch (_) { return pal[0]; }
  const N = pal.length, o = ((off % 1) + 1) % 1;
  for (let s = 0; s <= 8; s++) { const p = s / 8, idx = ((Math.floor((p + o) * N) % N) + N) % N; grad.addColorStop(p, pal[idx]); }
  return grad;
}

/* ¿El punto (px,py) cayó sobre una tachuela, su X de cierre o su
   tarjeta? Actúa en consecuencia y devuelve true si consumió el toque. */
/* Mientras una tarjeta está abierta, redibuja suave (~11 fps) para que el tornasol y el latido del
   número se vean VIVOS. Se apaga sola al cerrar o al salir. Nada pesado: reusa lqDibujarVivo (1/frame). */
let _tachAnim = null;
function animarTarjeta() {
  clearInterval(_tachAnim); _tachAnim = null;
  if (V.tachAbierta == null) return;
  _tachAnim = setInterval(() => {
    if (V.tachAbierta == null || !document.getElementById('lq-cv')) { clearInterval(_tachAnim); _tachAnim = null; return; }
    lqDibujarVivo();
  }, 90);
}
/* ¿El punto esta sobre una etiqueta de liquidez (tachuela) o sobre la X de la tarjeta abierta?
   Para que el cursor se vuelva manita y el usuario sepa que ahi se puede tocar. */
function sobreTachuela(px, py) {
  const dentro = (b) => b && px >= b.x - 4 && px <= b.x + b.w + 4 && py >= b.y - 4 && py <= b.y + b.h + 4;
  if (dentro(V.tachCerrar)) return true;
  for (const b of (V.tachuelas || [])) if (dentro(b)) return true;
  return false;
}
function clicTachuela(px, py) {
  const dentro = (b) => b && px >= b.x - 4 && px <= b.x + b.w + 4 && py >= b.y - 4 && py <= b.y + b.h + 4;
  // 1) la X cierra la tarjeta
  if (dentro(V.tachCerrar)) { V.tachAbierta = null; animarTarjeta(); dibujar(); return true; }
  // 2) tocar dentro de la tarjeta no hace nada (no arrastra ni cierra)
  if (dentro(V.tachPanel)) return true;
  // 3) tocar una tachuela abre/cierra su tarjeta
  for (const b of (V.tachuelas || [])) {
    if (dentro(b)) { V.tachAbierta = (V.tachAbierta === b.idx) ? null : b.idx; animarTarjeta(); dibujar(); return true; }
  }
  // 4) tocar fuera cierra cualquier tarjeta abierta
  if (V.tachAbierta != null) { V.tachAbierta = null; animarTarjeta(); dibujar(); }
  return false;
}

/** Qué significa cada cosa. */
/* ══════════════════════════════════════════════════════════════
   LA GUÍA — dos partes

   1. CÓMO OPERAR CON ESTO. Lo primero que ve el usuario: qué hacer
      con la información, no qué significan los colores.
   2. CÓMO SE LEE EL MAPA. La referencia técnica, para consultar.

   El orden importa: quien paga por una herramienta quiere saber cómo
   sacarle partido, no un glosario.
   ══════════════════════════════════════════════════════════════ */
function ayuda() {
  const d = document.createElement('div');
  d.id = 'lq-ayuda-box';
  d.innerHTML = `<div class="lq-bg"></div>
    <div class="lqa-c">
      <button class="lqa-x" id="lqa-x" aria-label="Close">✕</button>

      <div class="lqa-tabs">
        <button class="lqa-tab on" data-gtab="operar">How to trade it</button>
        <button class="lqa-tab" data-gtab="leer">How to read the map</button>
      </div>

      <div class="lqa-pane on" id="gp-operar">
        <div class="lqa-intro">
          What you are looking at is <b>the map of where the money is trapped</b>.
          These levels are not opinions or forecasts: they are real leveraged
          positions waiting to be closed out, and price tends to go hunting for them.
        </div>

        <div class="lqa-p">
          <b>1 · The red walls are magnets</b>
          Where the map turns red, a cluster of positions would be liquidated at
          that price. <b>The deeper the red, the more liquidity sits there.</b>
          When price approaches, those liquidations fire in a chain and
          <b>accelerate the move</b> toward the wall.
          <i>How to use it: the most intense red is where price is most likely to be pulled, and often where it bounces once that liquidity is taken. If you are in a trade and a red wall sits against you, treat it as a danger zone.</i>
        </div>

        <div class="lqa-p">
          <b>2 · Price hunts liquidity, not your analysis</b>
          A ceiling with orders stacked above it rarely holds forever. The market
          tends to <b>sweep that zone</b>, collect the liquidations, and only then
          decide where to go.
          <i>How to use it: be wary of breakouts right before a wall. More often than not it is the sweep, not the real move.</i>
        </div>

        <div class="lqa-p">
          <b>3 · Empty zones get crossed fast</b>
          Where the map is dark, nothing slows price down. These are stretches the
          market <b>covers in minutes</b>.
          <i>How to use it: if your target sits on the far side of an empty zone, it is reachable. Behind a red wall, it is much harder.</i>
        </div>

        <div class="lqa-p">
          <b>4 · Switch leverage to see who is holding</b>
          The x10 filter shows the conservative positions; x100, the aggressive
          ones. <b>The x100 positions blow up first</b> and are what triggers the
          sharp moves.
          <i>How to use it: if x100 shows a wall near price, expect volatility soon.</i>
        </div>

        <div class="lqa-p">
          <b>5 · Zoom out for the big picture</b>
          On 15 minutes you see what happens today. On the daily, where the real
          money sits. <b>Daily levels outrank intraday ones.</b>
          <i>How to use it: check 4h or daily first to see which way the wind is blowing, then drop down to find your entry.</i>
        </div>

        <div class="lqa-aviso">
          This is <b>information, not a signal</b>. We do not tell you when to buy
          or sell: we show you where the liquidity is, so you decide with more
          context than you had before.
        </div>
      </div>

      <div class="lqa-pane" id="gp-leer">
        <div class="lqa-p">
          <b>Where this data comes from</b>
          For every candle we estimate which positions opened and at what leverage.
          From that we compute the price each one would be liquidated at, and it all
          stacks into the map. When price touches a level, those positions
          <b>have already been liquidated</b> and disappear: that is why the map
          burns away where price has been.
        </div>

        <div class="lqa-p">
          <b>The colors</b>
          <span class="lqa-col"><i style="background:rgb(34,70,167)"></i>Blue · background liquidity</span>
          <span class="lqa-col"><i style="background:rgb(8,190,12)"></i>Green · medium build-up</span>
          <span class="lqa-col"><i style="background:rgb(228,229,5)"></i>Yellow · important zone</span>
          <span class="lqa-col"><i style="background:rgb(255,0,0)"></i>Red · <b>liquidation zone, the most liquidity</b></span>
        </div>

        <div class="lqa-p">
          <b>The volume profile</b>
          On the right, how much traded at each price.
          <span class="lqa-col"><i style="background:rgb(38,166,154)"></i>Green · buying volume</span>
          <span class="lqa-col"><i style="background:rgb(239,83,80)"></i>Red · selling volume</span>
          <span class="lqa-col"><i style="background:rgb(232,184,75)"></i>Gold (POC) · where the most traded</span>
          <b>VAH</b> and <b>VAL</b> mark the value area: where 70% of the business
          happened. Inside it price stalls; outside it runs.
        </div>

        <div class="lqa-p">
          <b>The noise filter</b>
          Raise it to keep only the strong zones. Lower it to see the full map. It
          does not change the data: only how much is shown.
        </div>

        <div class="lqa-aviso">
          These are <b>estimates</b> from public price and volume. No exchange
          publishes its liquidation engine: no tool on the market, not even the
          most expensive, has that data.
        </div>
      </div>

      <button class="lqa-b" id="lqa-cerrar">Got it</button>
    </div>`;
  if (discEs(false)) d.innerHTML = `<div class="lq-bg"></div>
    <div class="lqa-c">
      <button class="lqa-x" id="lqa-x" aria-label="Cerrar">✕</button>

      <div class="lqa-tabs">
        <button class="lqa-tab on" data-gtab="operar">Cómo operarlo</button>
        <button class="lqa-tab" data-gtab="leer">Cómo leer el mapa</button>
      </div>

      <div class="lqa-pane on" id="gp-operar">
        <div class="lqa-intro">
          Lo que ves es <b>el mapa de dónde está atrapado el dinero</b>.
          Estos niveles no son opiniones ni pronósticos: son posiciones reales con apalancamiento
          esperando a ser cerradas, y el precio tiende a ir a cazarlas.
        </div>

        <div class="lqa-p">
          <b>1 · Los muros rojos son imanes</b>
          Donde el mapa se pone rojo, un grupo de posiciones se liquidaría a ese
          precio. <b>Cuanto más intenso el rojo, más liquidez hay ahí.</b>
          Cuando el precio se acerca, esas liquidaciones se disparan en cadena y
          <b>aceleran el movimiento</b> hacia el muro.
          <i>Cómo usarlo: el rojo más intenso es donde es más probable que el precio sea arrastrado, y a menudo donde rebota una vez tomada esa liquidez. Si estás en una operación y un muro rojo te queda en contra, trátalo como zona de peligro.</i>
        </div>

        <div class="lqa-p">
          <b>2 · El precio caza liquidez, no tu análisis</b>
          Un techo con órdenes apiladas encima rara vez aguanta para siempre. El mercado
          tiende a <b>barrer esa zona</b>, recoger las liquidaciones, y solo entonces
          decide hacia dónde ir.
          <i>Cómo usarlo: desconfía de las rupturas justo antes de un muro. La mayoría de las veces es el barrido, no el movimiento real.</i>
        </div>

        <div class="lqa-p">
          <b>3 · Las zonas vacías se cruzan rápido</b>
          Donde el mapa está oscuro, nada frena al precio. Son tramos que el
          mercado <b>cubre en minutos</b>.
          <i>Cómo usarlo: si tu objetivo está al otro lado de una zona vacía, es alcanzable. Detrás de un muro rojo, es mucho más difícil.</i>
        </div>

        <div class="lqa-p">
          <b>4 · Cambia el apalancamiento para ver quién aguanta</b>
          El filtro x10 muestra las posiciones conservadoras; x100, las agresivas.
          <b>Las posiciones x100 estallan primero</b> y son las que disparan los
          movimientos bruscos.
          <i>Cómo usarlo: si x100 muestra un muro cerca del precio, espera volatilidad pronto.</i>
        </div>

        <div class="lqa-p">
          <b>5 · Aléjate para ver el cuadro grande</b>
          En 15 minutos ves lo que pasa hoy. En el diario, dónde está el dinero
          de verdad. <b>Los niveles diarios mandan sobre los intradía.</b>
          <i>Cómo usarlo: mira primero el 4h o el diario para ver hacia dónde sopla el viento, luego baja a buscar tu entrada.</i>
        </div>

        <div class="lqa-aviso">
          Esto es <b>información, no una señal</b>. No te decimos cuándo comprar
          o vender: te mostramos dónde está la liquidez, para que decidas con más
          contexto del que tenías antes.
        </div>
      </div>

      <div class="lqa-pane" id="gp-leer">
        <div class="lqa-p">
          <b>De dónde salen estos datos</b>
          Para cada vela estimamos qué posiciones se abrieron y con qué apalancamiento.
          Con eso calculamos el precio al que cada una se liquidaría, y todo se
          apila en el mapa. Cuando el precio toca un nivel, esas posiciones
          <b>ya han sido liquidadas</b> y desaparecen: por eso el mapa
          se consume donde el precio ya ha estado.
        </div>

        <div class="lqa-p">
          <b>Los colores</b>
          <span class="lqa-col"><i style="background:rgb(34,70,167)"></i>Azul · liquidez de fondo</span>
          <span class="lqa-col"><i style="background:rgb(8,190,12)"></i>Verde · acumulación media</span>
          <span class="lqa-col"><i style="background:rgb(228,229,5)"></i>Amarillo · zona importante</span>
          <span class="lqa-col"><i style="background:rgb(255,0,0)"></i>Rojo · <b>zona de liquidación, la mayor liquidez</b></span>
        </div>

        <div class="lqa-p">
          <b>El perfil de volumen</b>
          A la derecha, cuánto se operó en cada precio.
          <span class="lqa-col"><i style="background:rgb(38,166,154)"></i>Verde · volumen comprador</span>
          <span class="lqa-col"><i style="background:rgb(239,83,80)"></i>Rojo · volumen vendedor</span>
          <span class="lqa-col"><i style="background:rgb(232,184,75)"></i>Dorado (POC) · donde más se operó</span>
          <b>VAH</b> y <b>VAL</b> marcan el área de valor: donde ocurrió el 70% del
          negocio. Dentro de ella el precio se frena; fuera, corre.
        </div>

        <div class="lqa-p">
          <b>El filtro de ruido</b>
          Súbelo para quedarte solo con las zonas fuertes. Bájalo para ver el mapa
          completo. No cambia los datos: solo cuánto se muestra.
        </div>

        <div class="lqa-aviso">
          Son <b>estimaciones</b> a partir del precio y el volumen públicos. Ningún
          exchange publica su motor de liquidaciones: ninguna herramienta del mercado,
          ni la más cara, tiene ese dato.
        </div>
      </div>

      <button class="lqa-b" id="lqa-cerrar">Entendido</button>
    </div>`;
  document.body.appendChild(d);
  try { botonIdiomaDisc(d.querySelector('.lqa-c'), discEs(false), () => { d.remove(); ayuda(); }, { alx: true }); } catch (_) {}

  const q = () => d.remove();
  d.querySelector('.lq-bg').onclick = q;
  $('lqa-x').onclick = q;
  $('lqa-cerrar').onclick = q;

  d.querySelectorAll('[data-gtab]').forEach((b) => b.onclick = () => {
    d.querySelectorAll('.lqa-tab').forEach((x) => x.classList.toggle('on', x === b));
    d.querySelectorAll('.lqa-pane').forEach((p) => p.classList.remove('on'));
    const p = $('gp-' + b.dataset.gtab);
    if (p) p.classList.add('on');
    d.querySelector('.lqa-c').scrollTop = 0;
  });
}

/* ══════════════════════════════════════════════════════════════
   ESTILOS
   ══════════════════════════════════════════════════════════════ */
function estilos() {
  if ($('lq-css')) return;
  const s = document.createElement('style'); s.id = 'lq-css';
  s.textContent = `
  #lq-overlay{position:fixed;inset:0;z-index:9740;display:flex;align-items:center;justify-content:center;padding:0}
  #lq-overlay .lq-bg{position:absolute;inset:0;background:rgba(3,5,8,.94)}
  #lq-overlay .lq-c{position:relative;width:100%;height:100vh;height:100dvh;display:flex;flex-direction:column;
    background:#07090c;padding:0}

  /* Una sola barra arriba: monedas, temporalidad y botones. El resto
     es gráfico, que es a lo que viene el usuario. */
  /* La barra: los selectores se deslizan, pero cerrar y ayuda quedan
     SIEMPRE a la vista. Si se van con el scroll, no puedes salir. */
  #lq-overlay .lq-barra{display:flex;align-items:center;gap:8px;flex:0 0 auto;position:relative;
    padding:8px 190px 8px 10px;background:#060709;border-bottom:1px solid #1c2128;
    overflow-x:auto;scrollbar-width:none}
  #lq-overlay .lq-barra::-webkit-scrollbar{display:none}
  #lq-overlay .lq-grupo{display:flex;gap:2px;flex:0 0 auto;padding:3px;background:#0c0d11;border-radius:9px}
  #lq-overlay .lq-b{min-height:32px;padding:0 12px;border-radius:7px;border:none;background:transparent;color:#7d8794;
    font-family:var(--mono,monospace);font-size:11.5px;font-weight:700;cursor:pointer;white-space:nowrap}
  #lq-overlay .lq-b.on{background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 55%,#c79426);color:#3a2800}
  #lq-overlay .lq-b:not(.on):hover{background:rgba(255,255,255,.05);color:#b7bdc6}
  #lq-overlay .lq-der{position:absolute;right:8px;top:50%;transform:translateY(-50%);
    display:flex;gap:5px;z-index:6;background:#060709;padding-left:8px}
  #lq-overlay .lq-ayuda.apagado{opacity:.4}
  /* Selectores desplegables */
  #lq-overlay .lq-sel{display:inline-flex;align-items:center;gap:8px;flex:0 0 auto;
    min-height:34px;padding:0 11px;border-radius:9px;background:#0c0d11;border:1px solid #1d2026;
    color:#eaecef;cursor:pointer;font-family:var(--mono,monospace);font-size:12px;white-space:nowrap}
  #lq-overlay .lq-sel:hover{border-color:var(--gold-soft,#C9A84B)}
  #lq-overlay .lq-sel b{font-weight:700}
  #lq-overlay .lq-sel svg{width:13px;height:13px;opacity:.6}
  .lq-menu{position:fixed;z-index:9780;min-width:212px;max-height:340px;overflow:hidden;
    display:flex;flex-direction:column;
    background:linear-gradient(180deg,#121419,#08090c);border:1px solid var(--gold-soft,#C9A84B);
    border-radius:13px;padding:6px;box-shadow:0 16px 44px rgba(0,0,0,.7)}
  .lq-menu-lista{overflow-y:auto;display:flex;flex-direction:column;gap:2px}
  .lq-buscar{width:100%;box-sizing:border-box;padding:9px 11px;margin-bottom:6px;border-radius:9px;
    border:1px solid #1d2026;background:#060709;color:#eaecef;
    font-family:var(--sans,sans-serif);font-size:13px;min-height:38px}
  .lq-buscar:focus{outline:none;border-color:var(--gold-soft,#C9A84B)}
  /* [UNIFICADO] Mismo botón de filtro que Smart Pools (nv). El menú (.lq-menu)
     se inserta en el body, por eso se ancla a .lq-menu, no a #lq-overlay. */
  .lq-menu .lq-filtro{display:flex;align-items:center;gap:8px;width:100%;min-height:36px;
    padding:0 11px;margin-bottom:6px;border-radius:9px;cursor:pointer;
    background:rgba(255,255,255,.04);border:1px solid #1d2026;color:#8b96a3;
    font-family:"Plus Jakarta Sans", system-ui, sans-serif;font-size:12px;text-align:left}
  .lq-menu .lq-filtro:hover{border-color:var(--gold-soft,#C9A84B)}
  .lq-menu .lq-filtro.on{background:rgba(232,184,75,.14);border-color:var(--gold,#E8B84B);
    color:var(--gold,#E8B84B);font-weight:600}
  .lq-menu .lq-fl-ic{font-size:12px;flex:0 0 auto}
  .lq-menu .lq-cat{font-family:var(--mono,monospace);font-size:8.5px;color:var(--gold,#E8B84B);
    text-transform:uppercase;letter-spacing:1.3px;padding:9px 11px 4px}
  .lq-menu .lq-op.no-operable b{color:#5c6672}
  .lq-menu .lq-op.no-operable:after{content:'analysis only';margin-left:auto;
    font-family:var(--mono,monospace);font-size:8px;color:#4a525c;flex:0 0 auto}
  .lq-op{display:flex;align-items:center;gap:9px;width:100%;padding:9px 11px;border-radius:9px;
    background:transparent;border:none;color:#b7bdc6;cursor:pointer;text-align:left;min-height:40px}
  .lq-op:hover{background:rgba(255,255,255,.05)}
  .lq-op.on{background:rgba(232,184,75,.1);color:var(--gold,#E8B84B)}
  .lq-logo{width:22px;height:22px;border-radius:50%;flex:0 0 auto;
    background:rgba(255,255,255,.06) center/cover no-repeat;border:1px solid #1d2026}
  .lq-logo.con-ico{background:#131519;color:#e8ecf2;font-weight:700;font-size:11px;display:flex;align-items:center;justify-content:center;line-height:1}
  .lq-logo.con{background-size:cover;background-position:center}
  .lq-logo.con{background-color:transparent;border-color:transparent}
  .lq-logo.con-svg{background:none;border-color:transparent;overflow:hidden;padding:0}
  .lq-logo.con-svg svg{width:100%;height:100%;display:block}
  .lq-op b{font-family:var(--mono,monospace);font-size:12px;font-weight:700;min-width:44px}
  .lq-op span{flex:1;font-family:var(--sans,sans-serif);font-size:12px;color:#7d8794;
    overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .lq-op.on span{color:#b7bdc6}
  .lq-op svg{width:14px;height:14px;flex:0 0 auto;color:var(--gold,#E8B84B)}
  /* Botones de herramienta: solo el icono, cuadrados. */
  #lq-overlay .lq-ico{width:32px;padding:0;display:grid;place-items:center}
  #lq-overlay .lq-ico svg{width:15px;height:15px}
  #lq-overlay .lq-ico.on{background:linear-gradient(180deg,#8fc4ff,#4d9fff 55%,#2b7fe0);color:#04121f}
  /* El deslizador de intensidad */
  #lq-overlay .lq-slider{align-items:center;gap:8px;padding:3px 10px 3px 8px}
  #lq-overlay .lq-slider span{font-family:var(--mono,monospace);font-size:9px;color:#6b7681;
    text-transform:uppercase;letter-spacing:.5px;white-space:nowrap}
  #lq-overlay .lq-slider input{-webkit-appearance:none;appearance:none;width:74px;height:4px;
    border-radius:20px;background:#1d2026;outline:none}
  #lq-overlay .lq-slider input::-webkit-slider-thumb{-webkit-appearance:none;width:14px;height:14px;
    border-radius:50%;background:var(--gold,#E8B84B);cursor:pointer;border:none}
  #lq-overlay .lq-slider input::-moz-range-thumb{width:14px;height:14px;border-radius:50%;
    background:var(--gold,#E8B84B);cursor:pointer;border:none}
  /* La marca de agua: nuestra, en la esquina, discreta */
  /* La marca de agua: se tiene que ver quiénes somos. Al 28% de
     opacidad prácticamente desaparecía sobre el mapa. */
  #lq-overlay .lq-marca{position:absolute;left:56px;bottom:30px;pointer-events:none;
    height:40px;width:auto;opacity:.72;user-select:none;
    filter:drop-shadow(0 2px 6px rgba(0,0,0,.85))}
  @media(max-width:760px){
    #lq-overlay .lq-marca{height:30px;left:10px;bottom:26px}
  }
  #lq-overlay .lq-ayuda,#lq-overlay .lq-x{width:34px;height:34px;min-height:34px;flex:0 0 auto;border-radius:9px;display:grid;place-items:center;
    padding:0;cursor:pointer;background:rgba(255,255,255,.05);border:1px solid #1d2026;color:#8b96a3;
    font-family:var(--mono,monospace);font-size:14px;font-weight:700}
  #lq-overlay .lq-ayuda:hover,#lq-overlay .lq-x:hover{border-color:var(--gold-soft,#C9A84B);color:var(--gold,#E8B84B)}
  /* Desplegable de temporalidad: IDÉNTICO al de Heat Pools (#mu-tfmenu): rejilla
     de 3 columnas con todas las TFs. Va en el body, por eso no lleva #lq-overlay. */
  #lq-tfmenu{position:fixed;z-index:12000;background:#0c0d11;border:1px solid #1d2026;border-radius:14px;
    padding:6px;box-shadow:0 18px 44px rgba(0,0,0,.6);display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;
    min-width:210px;max-height:60vh;overflow-y:auto;animation:lqTfMenu .16s ease}
  @keyframes lqTfMenu{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
  #lq-tfmenu .lq-tfmenu-it{min-height:42px;border-radius:10px;border:1px solid transparent;
    background:rgba(255,255,255,.04);color:#c7cdd6;font-family:var(--mono,monospace);font-weight:700;
    font-size:13px;cursor:pointer}
  #lq-tfmenu .lq-tfmenu-it:hover{border-color:#3a424c;color:#eaecef}
  #lq-tfmenu .lq-tfmenu-it.on{background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 55%,#c79426);
    color:#3a2800;border-color:var(--gold,#E8B84B)}
  /* Back arriba-izquierda: COPIA 1:1 del botón sw-back de las demás secciones */
  #lq-overlay .lq-back{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;height:36px;padding:0 12px 0 9px;border-radius:9px;
    font-family:var(--sans,inherit);font-size:13px;font-weight:600;color:var(--ink2,#8b96a3);background:rgba(255,255,255,.05);
    border:1px solid var(--line2,#1d2026);text-shadow:0 1px 4px rgba(0,0,0,.9);white-space:nowrap;cursor:pointer;margin-right:8px}
  #lq-overlay .lq-back svg{width:12px;height:12px}
  #lq-overlay .lq-back:hover{border-color:var(--gold-lo,#C9A84B);color:var(--gold,#E8B84B)}
  /* Logo de la moneda dentro del selector */
  #lq-overlay #lq-sel-par .lq-logo{width:18px;height:18px}
  /* Precio en vivo + rango 24h */
  #lq-overlay .lq-px{display:flex;align-items:center;gap:10px;flex:0 0 auto;padding:0 2px;white-space:nowrap}
  #lq-overlay .lq-px-now{font-family:ui-monospace,monospace;font-weight:800;font-size:15px;color:#eaecef}
  #lq-overlay .lq-px-now.up{color:#2ebd85}
  #lq-overlay .lq-px-now.dn{color:#f6465d}
  #lq-overlay .lq-px-hl{display:flex;gap:10px;align-items:center}
  #lq-overlay .lq-px-hl>span{display:flex;flex-direction:column;line-height:1.05}
  #lq-overlay .lq-px-hl em{font-style:normal;font-size:8px;letter-spacing:.3px;text-transform:uppercase;color:#79838f;font-family:ui-monospace,monospace}
  #lq-overlay .lq-px-hl i{font-style:normal;font-size:11px;font-weight:700;color:#aeb6c0;font-family:ui-monospace,monospace}
  @media(max-width:900px){#lq-overlay .lq-px-hl{display:none}}
  @media(max-width:760px){#lq-overlay .lq-px{display:none}}
  #lq-overlay .lq-news{position:relative}
  #lq-overlay .lq-news .lq-news-dot{position:absolute;top:4px;right:4px;width:7px;height:7px;border-radius:50%;background:#f6465d;box-shadow:0 0 0 0 rgba(246,70,93,.6);animation:lqNewsPulse 2.2s infinite}
  @keyframes lqNewsPulse{0%{box-shadow:0 0 0 0 rgba(246,70,93,.55)}70%{box-shadow:0 0 0 6px rgba(246,70,93,0)}100%{box-shadow:0 0 0 0 rgba(246,70,93,0)}}

  /* El gráfico se lo come todo. */
  #lq-overlay .lq-caja{flex:1;min-height:0;position:relative;background:#07090c;
    display:flex;align-items:center;justify-content:center;overflow:hidden}
  #lq-overlay .lq-cv{display:block}
  #lq-overlay .lq-div{position:absolute;inset:0;pointer-events:none;z-index:3}
  #lq-overlay .lq-cross{position:absolute;inset:0;pointer-events:none;z-index:4}
  #lq-overlay .lq-info{position:absolute;left:9px;top:8px;font-family:var(--mono,monospace);font-size:10px;
    color:#6b7681;background:rgba(7,9,12,.75);padding:3px 8px;border-radius:20px;pointer-events:none}
  #lq-overlay .lq-reintentar{display:block;margin:14px auto 0;min-height:42px;padding:0 22px;
    border-radius:11px;border:1px solid #c79426;
    background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 45%,#c79426);color:#3a2800;
    font-family:var(--display,sans-serif);font-weight:800;font-size:13px;cursor:pointer}
  #lq-overlay .lq-cargando,#lq-overlay .lq-vacio{font-family:var(--mono,monospace);font-size:12px;
    color:#7d8794;text-align:center;padding:30px;line-height:1.7}

  /* La escala de color, fina y abajo. */
  #lq-overlay .lq-escala{flex:0 0 auto;display:flex;align-items:center;gap:9px;
    padding:7px 12px;background:#060709;border-top:1px solid #1c2128}
  #lq-overlay .lq-escala span{font-family:var(--mono,monospace);font-size:9px;color:#6b7681;
    text-transform:uppercase;letter-spacing:.6px;white-space:nowrap}
  /* La escala refleja la paleta real del mapa. */
  /* La escala refleja los escalones exactos del mapa, sin degradados
     intermedios: lo que se ve abajo es lo que se ve arriba. */
  #lq-overlay .lq-gr{flex:1;height:8px;border-radius:20px;
    background:linear-gradient(90deg,
      rgb(10,36,92) 0 20%, rgb(30,74,168) 20% 40%, rgb(56,130,220) 40% 58%,
      rgb(8,190,12) 58% 76%, rgb(228,229,5) 76% 89%,
      rgb(255,132,0) 89% 96%, rgb(255,0,0) 96% 100%)}

  /* ── Planes Pro ── */
  #pro-overlay{position:fixed;inset:0;z-index:9750;display:flex;align-items:center;justify-content:center;padding:16px}
  #pro-overlay .lq-bg{position:absolute;inset:0;background:rgba(3,5,8,.93);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  #pro-overlay .pro-c{position:relative;width:100%;max-width:640px;max-height:calc(100vh - 32px);overflow-y:auto;
    background:linear-gradient(180deg,#0f1014,#060709);border:1px solid var(--gold-soft,#C9A84B);
    border-radius:20px;padding:28px 22px;text-align:center}
  #pro-overlay .lq-x{position:absolute;top:14px;right:14px}
  #pro-overlay .pro-eyebrow{font-family:var(--mono,monospace);font-size:10px;color:var(--gold,#E8B84B);
    text-transform:uppercase;letter-spacing:2px;margin-bottom:8px}
  #pro-overlay .pro-t{font-family:var(--display,sans-serif);font-weight:800;font-size:24px;color:#eaecef;margin:0 0 6px}
  #pro-overlay .pro-s{font-family:var(--sans,sans-serif);font-size:13px;color:#7d8794;margin:0 0 20px}
  #pro-overlay .pro-lista{display:flex;flex-direction:column;gap:9px;margin-bottom:22px;text-align:left}
  #pro-overlay .pro-item{padding:12px 14px;border-radius:12px;background:rgba(255,255,255,.03);border:1px solid #1d2026}
  #pro-overlay .pro-item b{display:block;font-family:var(--display,sans-serif);font-size:14px;color:var(--gold,#E8B84B);margin-bottom:3px}
  #pro-overlay .pro-item span{font-family:var(--sans,sans-serif);font-size:12.5px;color:#8b96a3;line-height:1.5}
  #pro-overlay .pro-planes{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px}
  #pro-overlay .pro-plan{position:relative;padding:20px 12px 16px;border-radius:14px;
    background:rgba(255,255,255,.025);border:1px solid #1d2026;display:flex;flex-direction:column;gap:7px}
  #pro-overlay .pro-plan.top{border-color:var(--gold,#E8B84B);background:rgba(232,184,75,.07)}
  #pro-overlay .pro-badge{position:absolute;top:-9px;left:50%;transform:translateX(-50%);white-space:nowrap;
    padding:3px 10px;border-radius:20px;background:var(--gold,#E8B84B);color:#3a2800;
    font-family:var(--mono,monospace);font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.5px}
  #pro-overlay .pro-nom{font-family:var(--display,sans-serif);font-weight:700;font-size:14px;color:#eaecef}
  #pro-overlay .pro-precio b{font-family:var(--display,sans-serif);font-weight:800;font-size:30px;color:var(--gold,#E8B84B)}
  #pro-overlay .pro-precio span{font-family:var(--mono,monospace);font-size:10px;color:#7d8794;margin-left:3px}
  #pro-overlay .pro-ahorro{font-family:var(--mono,monospace);font-size:10px;color:var(--neon-lit,#2ee86a)}
  #pro-overlay .pro-ahorro-x{font-family:var(--mono,monospace);font-size:10px;color:#6b7681}
  #pro-overlay .pro-b{min-height:44px;border-radius:11px;border:1px solid #c79426;margin-top:4px;
    background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 45%,#c79426);color:#3a2800;
    font-family:var(--display,sans-serif);font-weight:800;font-size:13px;cursor:pointer;box-shadow:0 3px 0 #8f6a1a}
  #pro-overlay .pro-b:active{transform:translateY(2px)}
  #pro-overlay .pro-dias{font-family:var(--mono,monospace);font-size:9.5px;color:#6b7681}
  #pro-overlay .pro-aviso{padding:12px 14px;border-radius:11px;background:rgba(232,184,75,.06);
    border-left:2px solid var(--gold-soft,#C9A84B);font-family:var(--sans,sans-serif);
    font-size:12px;color:#b7bdc6;line-height:1.6;text-align:left}
  #pro-overlay .pro-msg{grid-column:1/-1;padding:10px;border-radius:10px;background:rgba(232,184,75,.1);
    font-family:var(--mono,monospace);font-size:11.5px;color:var(--gold,#E8B84B)}
  @media(max-width:620px){
    #pro-overlay .pro-c{padding:22px 15px}
    #pro-overlay .pro-t{font-size:20px}
    #pro-overlay .pro-planes{grid-template-columns:1fr;gap:12px}
    #pro-overlay .pro-plan{flex-direction:row;align-items:center;flex-wrap:wrap;text-align:left;padding:16px 14px}
    #pro-overlay .pro-nom{flex:1;min-width:80px}
    #pro-overlay .pro-b{width:100%;order:9}
    #pro-overlay .pro-dias{width:100%;order:10}
  }

  /* ══════════════ PORTADA DE LIQUIDITY ══════════════ */
  #lqp-overlay{position:fixed;inset:0;z-index:9745;display:flex;align-items:center;justify-content:center;padding:16px}
  #lqp-overlay .lq-bg{position:absolute;inset:0;background:rgba(3,5,8,.93);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  #lqp-overlay .lqp-c{position:relative;width:100%;max-width:820px;max-height:calc(100vh - 32px);overflow-y:auto;
    background:linear-gradient(180deg,#0f1014,#060709);border:1px solid var(--gold-soft,#C9A84B);
    border-radius:20px;padding:28px 22px;text-align:center}
  #lqp-overlay .lqp-x{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:10px;
    display:grid;place-items:center;padding:0;cursor:pointer;font-size:15px;z-index:5;
    background:rgba(255,255,255,.06);border:1px solid #3a424c;color:#b7bdc6}
  #lqp-overlay .lqp-x:hover{border-color:var(--gold-soft,#C9A84B);color:var(--gold,#E8B84B)}
  #lqp-overlay .lqp-eyebrow{font-family:var(--mono,monospace);font-size:10px;color:var(--gold,#E8B84B);
    text-transform:uppercase;letter-spacing:2px;margin-bottom:8px}
  #lqp-overlay .lqp-t{font-family:var(--display,sans-serif);font-weight:800;font-size:26px;color:#eaecef;margin:0 0 5px}
  #lqp-overlay .lqp-s{font-family:var(--sans,sans-serif);font-size:13px;color:#7d8794;margin:0 0 22px}
  #lqp-overlay .lqp-activo{padding:11px 15px;border-radius:12px;margin-bottom:20px;
    background:rgba(46,232,106,.08);border:1px solid rgba(46,232,106,.3);
    font-family:var(--sans,sans-serif);font-size:12.5px;color:#b7bdc6}
  #lqp-overlay .lqp-activo b{display:block;color:var(--neon-lit,#2ee86a);
    font-family:var(--display,sans-serif);font-size:13.5px;margin-bottom:2px}

  #lqp-overlay .lqp-servs{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:24px}
  #lqp-overlay .lqp-serv{display:flex;flex-direction:column;align-items:center;gap:6px;
    padding:16px 13px 14px;border-radius:16px;cursor:pointer;text-align:center;
    background:rgba(255,255,255,.025);border:1px solid #1d2026;transition:border-color .16s,transform .1s}
  #lqp-overlay .lqp-serv:not(.pronto):hover{border-color:var(--gold,#E8B84B);transform:translateY(-2px)}
  #lqp-overlay .lqp-serv.pronto{opacity:.5;cursor:default}
  #lqp-overlay .lqp-img{width:100%;aspect-ratio:16/10;border-radius:12px;margin-bottom:6px;
    background:linear-gradient(140deg,#1b2230,#08090c) center/cover no-repeat;
    border:1px solid #1d2026;display:grid;place-items:center}
  #lqp-overlay .lqp-img.con{border-color:transparent}
  #lqp-overlay .lqp-img.con .lqp-ini{display:none}
  #lqp-overlay .lqp-ini{font-family:var(--display,sans-serif);font-weight:800;font-size:32px;
    color:rgba(232,184,75,.3)}
  #lqp-overlay .lqp-nom{font-family:var(--display,sans-serif);font-weight:800;font-size:15px;color:#eaecef}
  #lqp-overlay .lqp-lema{font-family:var(--mono,monospace);font-size:10px;color:var(--gold,#E8B84B);
    text-transform:uppercase;letter-spacing:.7px}
  #lqp-overlay .lqp-desc{font-family:var(--sans,sans-serif);font-size:12px;color:#7d8794;line-height:1.5;flex:1}
  #lqp-overlay .lqp-abrir{font-family:var(--mono,monospace);font-size:11px;color:var(--gold,#E8B84B);margin-top:4px}
  #lqp-overlay .lqp-pronto{font-family:var(--mono,monospace);font-size:10px;color:#6b7681;margin-top:4px}

  #lqp-overlay .lqp-sep{display:flex;align-items:center;gap:12px;margin:0 0 16px}
  #lqp-overlay .lqp-sep:before,#lqp-overlay .lqp-sep:after{content:'';flex:1;height:1px;background:#1d2026}
  #lqp-overlay .lqp-sep span{font-family:var(--mono,monospace);font-size:10px;color:#6b7681;
    text-transform:uppercase;letter-spacing:1.4px}

  #lqp-overlay .lqp-planes{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:14px}
  #lqp-overlay .lqp-plan{position:relative;padding:20px 12px 14px;border-radius:14px;
    background:rgba(255,255,255,.025);border:1px solid #1d2026;display:flex;flex-direction:column;gap:6px}
  #lqp-overlay .lqp-plan.top{border-color:var(--gold,#E8B84B);background:rgba(232,184,75,.08)}
  #lqp-overlay .lqp-badge{position:absolute;top:-9px;left:50%;transform:translateX(-50%);white-space:nowrap;
    padding:3px 11px;border-radius:20px;background:var(--gold,#E8B84B);color:#3a2800;
    font-family:var(--mono,monospace);font-size:9px;font-weight:700;text-transform:uppercase;letter-spacing:.6px}
  #lqp-overlay .lqp-plan-n{font-family:var(--display,sans-serif);font-weight:700;font-size:14px;color:#eaecef}
  #lqp-overlay .lqp-precio b{font-family:var(--display,sans-serif);font-weight:800;font-size:30px;color:var(--gold,#E8B84B)}
  #lqp-overlay .lqp-precio span{font-family:var(--mono,monospace);font-size:10px;color:#7d8794;margin-left:3px}
  #lqp-overlay .lqp-ahorro{font-family:var(--mono,monospace);font-size:10px;color:var(--neon-lit,#2ee86a)}
  #lqp-overlay .lqp-ahorro-x{font-family:var(--mono,monospace);font-size:10px;color:#6b7681}
  #lqp-overlay .lqp-b{min-height:44px;border-radius:11px;border:1px solid #c79426;margin-top:3px;
    background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 45%,#c79426);color:#3a2800;
    font-family:var(--display,sans-serif);font-weight:800;font-size:13px;cursor:pointer;box-shadow:0 3px 0 #8f6a1a}
  #lqp-overlay .lqp-b:active{transform:translateY(2px)}
  #lqp-overlay .lqp-dias{font-family:var(--mono,monospace);font-size:9.5px;color:#6b7681}
  #lqp-overlay .lqp-pago{font-family:var(--sans,sans-serif);font-size:11.5px;color:#7d8794;line-height:1.6}
  #lqp-overlay .lqp-pago b{color:var(--gold,#E8B84B)}
  #lqp-overlay .lqp-msg{padding:14px 16px;border-radius:12px;margin-bottom:14px;
    background:rgba(232,184,75,.1);border:1px solid rgba(232,184,75,.32);
    font-family:var(--sans,sans-serif);font-size:12.5px;color:#b7bdc6;line-height:1.6}
  #lqp-overlay .lqp-msg b{display:block;color:var(--gold,#E8B84B);
    font-family:var(--display,sans-serif);font-size:14px;margin-bottom:3px}
  #lqp-overlay .lqp-mon{display:flex;gap:8px;justify-content:center;margin-top:10px}
  #lqp-overlay .lqp-mon button{min-width:96px;min-height:42px;border-radius:11px;border:1px solid #c79426;
    background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 45%,#c79426);color:#3a2800;
    font-family:var(--display,sans-serif);font-weight:800;font-size:13px;cursor:pointer}

  @media(max-width:720px){
    #lqp-overlay{padding:9px}
    #lqp-overlay .lqp-c{padding:22px 14px;border-radius:17px}
    #lqp-overlay .lqp-t{font-size:21px}
    #lqp-overlay .lqp-servs{grid-template-columns:1fr;gap:10px}
    /* En fila, pero con el texto en su propia columna: si no, los
       hijos empujan y la tarjeta se sale de la pantalla. */
    #lqp-overlay .lqp-serv{position:relative;display:grid;
      grid-template-columns:72px minmax(0,1fr);gap:4px 12px;
      align-items:center;text-align:left;padding:12px}
    #lqp-overlay .lqp-img{width:72px;flex:0 0 auto;aspect-ratio:1;margin:0;grid-row:1/span 3}
    #lqp-overlay .lqp-nom,#lqp-overlay .lqp-lema,#lqp-overlay .lqp-desc{
      grid-column:2;min-width:0;overflow-wrap:anywhere}
    #lqp-overlay .lqp-desc{font-size:11.5px;line-height:1.45}
    #lqp-overlay .lqp-abrir,#lqp-overlay .lqp-pronto{grid-column:2;justify-self:start;margin-top:2px}
    #lqp-overlay .lqp-planes{grid-template-columns:1fr;gap:12px}
    #lqp-overlay .lqp-plan{flex-direction:row;align-items:center;flex-wrap:wrap;text-align:left;padding:16px 14px}
    #lqp-overlay .lqp-plan-n{flex:1;min-width:86px}
    #lqp-overlay .lqp-b{width:100%;order:9}
    #lqp-overlay .lqp-dias{width:100%;order:10}
  }

  /* Ayuda */
  #lq-ayuda-box{position:fixed;inset:0;z-index:9760;display:flex;align-items:center;justify-content:center;padding:16px}
  #lq-ayuda-box .lq-bg{position:absolute;inset:0;background:rgba(3,5,8,.93)}
  #lq-ayuda-box .lqa-c{position:relative;width:100%;max-width:540px;max-height:calc(100vh - 32px);overflow-y:auto;
    background:linear-gradient(180deg,#0f1014,#060709);border:1px solid var(--gold-soft,#C9A84B);border-radius:20px;padding:24px 20px}
  #lq-ayuda-box .lqa-x{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:10px;
    display:grid;place-items:center;padding:0;cursor:pointer;font-size:15px;z-index:5;
    background:rgba(255,255,255,.06);border:1px solid #3a424c;color:#b7bdc6}
  #lq-ayuda-box .lqa-x:hover{border-color:var(--gold-soft,#C9A84B);color:var(--gold,#E8B84B)}
  #lq-ayuda-box .lqa-tabs{display:flex;gap:4px;padding:4px;margin:0 42px 18px 0;
    background:#060709;border:1px solid #1d2026;border-radius:12px}
  #lq-ayuda-box .lqa-tab{flex:1;min-height:40px;padding:0 10px;border-radius:9px;border:none;background:transparent;
    color:#7d8794;font-family:var(--display,sans-serif);font-weight:700;font-size:12.5px;cursor:pointer;line-height:1.25}
  #lq-ayuda-box .lqa-tab.on{background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 55%,#c79426);color:#3a2800}
  #lq-ayuda-box .lqa-pane{display:none}
  #lq-ayuda-box .lqa-pane.on{display:block}
  #lq-ayuda-box .lqa-intro{padding:14px 16px;border-radius:13px;margin-bottom:18px;
    background:linear-gradient(180deg,rgba(232,184,75,.09),rgba(232,184,75,.02));
    border:1px solid rgba(232,184,75,.3);
    font-family:var(--sans,sans-serif);font-size:13.5px;color:#b7bdc6;line-height:1.65}
  #lq-ayuda-box .lqa-intro b{color:var(--gold,#E8B84B)}
  #lq-ayuda-box .lqa-p i{display:block;margin-top:8px;padding:9px 12px;border-radius:9px;font-style:normal;
    background:rgba(255,255,255,.03);border-left:2px solid var(--gold-soft,#C9A84B);
    font-size:12.5px;color:#8b96a3;line-height:1.55}
  #lq-ayuda-box .lqa-t{font-family:var(--display,sans-serif);font-weight:800;font-size:20px;color:var(--gold,#E8B84B);
    text-align:center;margin-bottom:18px}
  #lq-ayuda-box .lqa-p{margin-bottom:15px;font-family:var(--sans,sans-serif);font-size:13px;color:#8b96a3;line-height:1.65}
  #lq-ayuda-box .lqa-p > b:first-child{display:block;font-family:var(--display,sans-serif);font-size:14px;
    color:#eaecef;margin-bottom:5px}
  #lq-ayuda-box .lqa-p b{color:#eaecef}
  #lq-ayuda-box .lqa-col{display:flex;align-items:center;gap:9px;margin-top:7px;font-size:12.5px}
  #lq-ayuda-box .lqa-col i{width:16px;height:11px;border-radius:3px;flex:0 0 auto}
  #lq-ayuda-box .lqa-aviso{padding:12px 14px;border-radius:11px;background:rgba(232,184,75,.07);
    border-left:2px solid var(--gold-soft,#C9A84B);font-family:var(--sans,sans-serif);
    font-size:12px;color:#b7bdc6;line-height:1.6;margin-bottom:18px}
  #lq-ayuda-box .lqa-aviso b{color:var(--gold,#E8B84B)}
  #lq-ayuda-box .lqa-b{width:100%;min-height:48px;border-radius:12px;border:1px solid #c79426;
    background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 45%,#c79426);color:#3a2800;
    font-family:var(--display,sans-serif);font-weight:800;font-size:14px;cursor:pointer;box-shadow:0 4px 0 #8f6a1a}

  /* El botón de "más" solo existe en el móvil. */
  #lq-overlay .solo-movil{display:none}

  /* ── Menú de opciones del móvil ── */
  .lq-mas-menu{min-width:252px;max-width:calc(100vw - 20px);padding:12px}
  .lq-mas-menu .lqm-tit{font-family:var(--mono,monospace);font-size:9px;color:#6b7681;
    text-transform:uppercase;letter-spacing:1px;margin:12px 0 7px}
  .lq-mas-menu .lqm-tit:first-child{margin-top:0}
  .lq-mas-menu .lqm-fila{display:flex;gap:5px;flex-wrap:wrap}
  .lq-mas-menu .lqm-chip{flex:1;min-width:46px;min-height:36px;padding:0 8px;border-radius:9px;border:1px solid #1d2026;
    background:#0c0d11;color:#8b96a3;font-family:var(--mono,monospace);font-size:11px;font-weight:700;cursor:pointer}
  .lq-mas-menu .lqm-chip.on{background:linear-gradient(180deg,#f7db8d,var(--gold,#E8B84B) 55%,#c79426);
    color:#3a2800;border-color:#c79426}
  .lq-mas-menu .lqm-range{-webkit-appearance:none;appearance:none;width:100%;height:5px;
    border-radius:20px;background:#1d2026;outline:none;margin:2px 0}
  .lq-mas-menu .lqm-range::-webkit-slider-thumb{-webkit-appearance:none;width:18px;height:18px;
    border-radius:50%;background:var(--gold,#E8B84B);cursor:pointer;border:none}
  .lq-mas-menu .lqm-range::-moz-range-thumb{width:18px;height:18px;border-radius:50%;
    background:var(--gold,#E8B84B);cursor:pointer;border:none}
  .lq-mas-menu .lqm-op{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;
    padding:11px 12px;border-radius:10px;background:transparent;border:none;color:#b7bdc6;cursor:pointer;
    min-height:44px;font-family:var(--sans,sans-serif);font-size:13px;text-align:left}
  .lq-mas-menu .lqm-op:hover{background:rgba(255,255,255,.05)}
  .lq-mas-menu .lqm-op i{width:34px;height:19px;border-radius:20px;background:#1d2026;
    flex:0 0 auto;position:relative;transition:background .18s}
  .lq-mas-menu .lqm-op i:after{content:'';position:absolute;top:2.5px;left:2.5px;width:14px;height:14px;
    border-radius:50%;background:#6b7681;transition:transform .18s,background .18s}
  .lq-mas-menu .lqm-op i.on{background:rgba(232,184,75,.3)}
  .lq-mas-menu .lqm-op i.on:after{transform:translateX(15px);background:var(--gold,#E8B84B)}

  @media(max-width:760px){
    /* En el móvil la barra deja SOLO lo del día a día: moneda,
       temporalidad, foto, ayuda y cerrar. El resto vive en el menú. */
    #lq-overlay .solo-movil{display:grid}
    #lq-overlay .lq-barra > .lq-grupo,
    #lq-overlay .lq-slider,
    #lq-overlay #lq-cal,
    #lq-overlay #lq-perfil,
    #lq-overlay #lq-ver,
    #lq-overlay #lq-fit{display:none}
    #lq-overlay .lq-barra{padding:7px 8px;gap:6px;padding-right:150px}
    #lq-overlay .lq-sel{min-height:34px;font-size:12.5px}
    #lq-overlay .lq-b{padding:0 10px;font-size:11px;min-height:34px}
    #lq-overlay .lq-marca{font-size:11px;bottom:24px}
    #lq-overlay .lq-escala{padding:6px 10px;gap:7px}
    #lq-overlay .lq-escala span{font-size:8px}
    #lq-ayuda-box .lqa-c{padding:20px 14px}
    #lq-ayuda-box .lqa-tabs{margin-right:44px;flex-direction:column}
    #lq-ayuda-box .lqa-tab{font-size:12px;min-height:38px}
    #lq-ayuda-box .lqa-intro{font-size:12.5px;padding:12px 13px}
  }`;
  document.head.appendChild(s);
}
