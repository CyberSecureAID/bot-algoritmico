/* estrategias.js — Las estrategias de Catalyst (SIN numerar: solo por nombre).
 *
 * Fuente: las diapositivas del colega (análisis en TC2000, opciones put/call sobre acciones de EE.UU.).
 * Cada estrategia se CARGA de a una en el gráfico: se muestra solo esa, con su temporalidad, sus
 * indicadores y su checklist.
 *
 * LAS TRES son UNA sola estrategia BIDIRECCIONAL cada una: el MISMO procedimiento, en espejo, caza las
 * dos direcciones del mercado (CALL al alza / PUT a la baja). No se separan en dos botones. El motor
 * decide el sentido en vivo.
 *
 * Orden: Trend Shift · Bounce · Efecto imán.
 *
 * `lado`: 'call' (al alza) | 'put' (a la baja); el sentido real lo decide el motor en vivo.
 * `tfs`: temporalidades que intervienen, en orden de lectura. `tfEntrada`: dónde se toma la entrada.
 */

export const ESTRATEGIAS = [
  /* ──────────── CAMBIO DE TENDENCIA / TREND SHIFT (CALL al alza · PUT a la baja) ──────────── */
  {
    id: 'cambio-alza',
    grupo: 'Cambio de tendencia',
    nombre: 'Cambio de tendencia',
    corto: 'Trend Shift',
    lado: 'call',
    tfs: ['1h', '15m'],
    tfEntrada: '1h',
    base: 'Bollinger · temporalidad Hora',
    resumen: 'El precio venía en una tendencia, rompe su línea de tendencia y la media de 20 con una vela de confirmación del nuevo sentido, y en 15min ya se ve totalmente en la nueva dirección. Al alza → CALL; a la baja → PUT.',
    pasos: [
      { clave: 'linea', t: 'Trazar una línea de tendencia que bordee levemente la tendencia previa (por ENCIMA de los máximos si es bajista, por DEBAJO de los mínimos si es alcista), tocando la mayor cantidad de puntos posibles.' },
      { clave: 'ruptura', t: 'Que el precio rompa esa línea de tendencia (puede ocurrir durante el día o en forma de salto).' },
      { clave: 'media20', t: 'Que el precio rompa la media móvil de 20 periodos en esa temporalidad y cierre con una vela de confirmación en el nuevo sentido (verde al alza, roja a la baja).' },
      { clave: 'tf15', t: 'Cambiar a 15 minutos: la tendencia debe mostrarse totalmente en la nueva dirección.' },
      { clave: 'entrada', t: 'Con todo cumplido, tomar la posición: CALL si el giro es al alza, PUT si es a la baja.' }
    ]
  },

  /* ──────────── REBOTE EN PUNTO MEDIO / BOUNCE (CALL al alza · PUT a la baja) ──────────── */
  {
    id: 'rebote',
    grupo: 'Rebote en punto medio',
    nombre: 'Rebote en punto medio',
    corto: 'Bounce',
    lado: 'call',
    tfs: ['1D', '1h', '15m'],
    tfEntrada: '1h',
    base: 'Bollinger · temporalidad Día',
    resumen: 'Mismo procedimiento en espejo: el fondo (Día) manda la dirección y el precio corrige en la Hora hasta el punto medio (media 20). Si lo respeta y rebota, se entra A FAVOR del fondo: fondo alcista → CALL, fondo bajista → PUT.',
    pasos: [
      { clave: 'dia', t: 'Tendencia claramente definida en Bollinger, temporalidad DÍA (alcista o bajista: el fondo manda el sentido).' },
      { clave: 'hora', t: 'En la Hora, una corrección CONTRA ese fondo (baja si el fondo es alcista; sube si el fondo es bajista).' },
      { clave: 'puntomedio', t: 'El precio se acerca al punto medio del diario (la media móvil de 20), que marcamos con una línea como referencia del rebote.' },
      { clave: 'respeto', t: 'Al tocar esa marca, verificar que NO la cruce sino que la respete; cambiar a 15min y esperar que empiece a rebotar a favor del fondo.' },
      { clave: 'entrada', t: 'En temporalidad HORA, esperar la vela de confirmación a favor del fondo y tomar la entrada: CALL si el fondo es alcista, PUT si es bajista.' }
    ]
  },

  /* ──────────── EFECTO IMÁN / MAGNET (Overshoot → PUT · Oversell → CALL) ────────────
     UNA sola estrategia BIDIRECCIONAL (antes estaban separadas como Overshoot y Oversell: son las dos
     caras de la misma moneda). Una sobre-extensión que el imán (la MM20 = línea central de Bollinger)
     regresa a su sitio; se opera EN CONTRA del salto. El motor decide PUT o CALL según el fondo. */
  {
    id: 'iman',
    grupo: 'Efecto imán',
    nombre: 'Efecto imán',
    corto: 'Magnet',
    lado: 'call',
    tfs: ['15m'],
    tfEntrada: '15m',
    base: 'Bollinger + Worden · 15min',
    resumen: 'Misma jugada en espejo: tras una tendencia de varios días, el precio se sobre-extiende con un salto fuerte y una vela de 15m queda completamente fuera de Bollinger, muy lejos de la MM20. El imán lo regresa a la media: salto al alza (fondo alcista) → PUT; desplome (fondo bajista) → CALL. Confirma el cruce del Worden Stochastics.',
    pasos: [
      { clave: 'tendencia', t: 'En las medias móviles, tendencia claramente definida de varios días (alcista para buscar PUT; bajista para buscar CALL).' },
      { clave: 'salto', t: 'El precio abre con un fuerte salto en el sentido del fondo y queda muy alejado de la media de 20 (la línea central de Bollinger).' },
      { clave: 'bollinger', t: 'En Bollinger temporalidad 15min, la primera vela debe quedar completamente fuera de la banda (superior en el salto al alza; inferior en el desplome).' },
      { clave: 'worden', t: 'Cuando se empiece a formar la vela, el Worden Stochastics %K debe cruzar su línea ROJA (hacia abajo → PUT; hacia arriba → CALL): esa es la confirmación de la entrada.' }
    ]
  }
];

export const porId = (id) => ESTRATEGIAS.find((e) => e.id === id) || ESTRATEGIAS[0];
