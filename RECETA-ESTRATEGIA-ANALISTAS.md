# RECETA DE ESTRATEGIA PARA ANALISTAS

> Léeme ANTES de tocar la estrategia de cualquier analista de la casa (Signals).
> Aquí está el método para encontrar y validar una estrategia que de verdad sea
> rentable, intradía y testeable, sin mentirle a nadie. Se maneja dinero de la
> gente: un backtest bonito pero falso es peor que no tener nada.

---

## 0. Las dos reglas que mandan

1. **Una señal de la casa es mecánica y recomputable:** cada navegador recalcula el
   mismo historial con las mismas velas públicas. Ese es su valor (nadie puede
   falsearlo). El retorno se escala con el riesgo por operación, y SIEMPRE se muestra
   el bajón.
2. **Tiene que servir como servicio de señales de verdad:** entre **1 y 3
   operaciones al DÍA**. Una estrategia de 2 o 3 operaciones al MES no sirve, por
   buena que se vea. Ningún trader paga por eso. Esto descarta de entrada las
   temporalidades altas (2h, 4h, 6h): dan pocas señales.

---

## 1. La verdad sobre las comisiones (esto lo decide casi todo)

Las señales llevan **apalancamiento**, así que se operan en **FUTUROS**, no en spot.
Comisiones Binance futuros: **maker 0,02 %**, **taker 0,05 %** por lado. Mucho más
baratas que spot (0,08 / 0,15). Esto es lo que hace viable el intradía.

- Modelo de fees HONESTO para el backtest: **maker en la entrada (orden límite) y en
  el objetivo (límite), taker en el stop (a mercado).** El stop no se puede garantizar
  maker.
- Error que NO se repite: contar el stop como maker (infla el resultado), o usar fees
  de spot cuando la señal es apalancada (mata el intradía sin razón). El primer
  backtest de Helios daba +23 % porque asumía maker en el stop con fees de spot; con
  el modelo correcto de futuros el mismo pullback rinde mucho más.

---

## 2. El método de búsqueda

1. **Datos reales:** 6 meses de velas de Binance, las 6 monedas (SOL, BTC, ETH, XRP,
   ADA, BNB). 5m y 15m; temporalidades mayores por remuestreo.
2. **Backtester honesto** (`/tmp/bt5`, reproducible): orden límite que se llena si el
   precio la toca dentro de la ventana; primer toque SL/TP (empate en la misma vela =
   pérdida); una operación a la vez; fees de futuros reales (maker/taker).
3. **Métricas:** operaciones, **operaciones por DÍA** (debe caer en 1-3), acierto %,
   R:B, **netR por operación**, retorno, **bajón máximo**, meses negativos, y robustez
   por **tercios**.
4. **Validación cruzada:** la misma regla y parámetros se prueban en varias monedas.
   Si solo gana en una, es sobreajuste.

---

## 3. Criterios de aceptación

- **1 a 3 operaciones al día.** Si da menos, no sirve como servicio.
- netR por operación **positivo con fees de futuros** (stop taker).
- **Positivo en los tres tercios** del periodo (robusto en el tiempo).
- Positivo en varias monedas (no una celda suelta de un barrido).
- El retorno NUNCA se muestra sin su bajón máximo.
- Pocos parámetros; la vecindad de parámetros también positiva (no curva-fitting).

---

## 4. Trampas ya detectadas (no repetir)

- **Temporalidades altas (2h-6h):** pueden dar edges robustos, pero 2-3 operaciones al
  mes. Inservibles como señal. Descartadas por frecuencia.
- **Breakout de momentum 4h:** se veía con +100 %/6m, pero baja frecuencia y, en una
  sola moneda, sobreajuste. Rechazado.
- **5m mecánico puro:** las familias probadas (pullback, breakout, reversión) pierden
  incluso con fees de futuros por el ruido; el 15m es el punto dulce del intradía.
- **Asumir maker en el stop o usar fees de spot en señales apalancadas:** infla o
  hunde el resultado sin razón. Siempre fees de futuros, stop taker.

---

## 5. La receta ganadora actual · Pullback de tendencia 15m (Helios)

**Criterio que manda (definido por el usuario): rentable = CONSISTENTE.** No basta con que
el total sea positivo ni con que "ningún mes cierre en rojo": una curva que gana mucho los
primeros meses y casi nada los últimos es una racha que se apaga, no una estrategia.
Regla de aceptación añadida: 1-3 ops/día, **ningún mes por debajo de +2R** y **la segunda
mitad del periodo debe rendir al menos la mitad que la primera**. De 324 combinaciones en el
motor real (SOL/ADA/XRP) solo 4 pasaron; esta es la más pareja.

- **Temporalidad:** 15 minutos. **Moneda:** SOL.
- **Entrada:** tendencia alineada (EMA 20 > 50 > 200 y la 200 con pendiente en 30 velas),
  orden **límite en la EMA 20** esperando el retroceso.
- **Stop:** 3 × ATR(14) pasada la media. **Objetivo: 1:1.5** (acierta ~50 %).
- **Gestión:** una a la vez, **tope 2 al día y 3 h entre señales** (menos y mejores; con
  3/día y 2-4 h la curva decaía).
- **Resultados (motor de producción, fees de futuros, stop taker):** 358 señales, ~2 al día,
  **50,2 % de acierto**, netR +0,203/op. **Los 6 meses entre +5R y +13R** (7,1 · 13,1 ·
  11,0 · 5,1 · 6,3 · 5,8): estable, sin decaer.
- **Riesgo fijo 2,5 % por operación:** $1000 → $2207 (**+121 % en 6 meses**), bajón máximo
  **-16 %**, cada mes ≥ +12 %.

> La versión anterior (1:2, 2,5×ATR, 3/día) daba más total (+132 %) pero con meses de
> $592 → $9: rechazada por decreciente. Preferir siempre la curva pareja.

## 6. Modelo de capital para el JSON del backtest

- Capital inicial $1000. Riesgo = X % del capital por operación (compuesto).
- Ganada = +rr·(X % del capital), perdida = -(X % del capital), menos comisión de
  futuros (maker entrada+objetivo, taker stop).
- Por operación: fecha, lado, entrada, SL, TP, estado, R, pnl($), capital($).
- Resumen: capital final, retorno %, **bajón máximo (ddMax)**, acierto, netR, meses y
  mesesNeg. Mostrar SIEMPRE retorno + bajón + meses verdes juntos.
- Generar el JSON con `/tmp/genbt.mjs` desde el motor REAL (ofuscado), no desde un
  harness aparte.

---

## 7. Flujo para cada analista (de uno en uno, no todos a la vez)

1. Elegir UN analista. Buscar una estrategia que pase §3 (sobre todo 1-3 ops/día).
2. No forzar la estrategia de otro analista: si no es rentable a esa frecuencia en esa
   moneda, se busca otra distinta.
3. Fijar el riesgo por operación (menú retorno/bajón).
4. Cablearla en el motor en vivo (`setups.src.js`, `motor-analistas.src.js`,
   `analistas.src.js`, `estrategias.src.js`) para que el backtest sea el MISMO motor
   que publica en vivo. Si el analista deja de usar su "lente" viejo, vaciarlo en
   `LENTES` y `LENTE_SVGS` (como Argos y Helios).
5. Generar el JSON desde el motor real, re-ofuscar, encadenar `?v=`, probar en
   navegador (escritorio y móvil) y commitear.
6. Documentar aquí la receta y pasar al siguiente analista.

---

## 8. Recetas por analista

- **Helios · SOL:** Pullback de tendencia 15m (§5). Stop 3×ATR, 1:1.5, slope 30, 2/día
  con 3 h entre señales, fees de futuros, riesgo fijo 2,5 %. ~2 ops/día, 50 % acierto,
  +121 %/6m, bajón -16 %, los 6 meses entre +5R y +13R. **Hecho y en producción.**
- **Atlas · BTC:** pendiente (buscar estrategia intradía 1-3/día en BTC).
- **Nova · ETH:** pendiente.
- **Tide · XRP:** pendiente.
- **Argos · ADA:** usa The Verdict (indicador propio).
- **Forge · BNB:** pendiente.
