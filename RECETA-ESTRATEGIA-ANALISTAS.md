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

- **Temporalidad:** 15 minutos. **Moneda:** SOL (su mejor mercado; la regla también es
  positiva en XRP y ADA).
- **Entrada:** con la tendencia alineada (EMA 20 > 50 > 200 y la 200 con pendiente en
  las últimas 30 velas), orden **límite en la EMA 20** esperando el retroceso.
- **Stop:** 2,5 × ATR(14) pasada la media. **Objetivo: 1:2.**
- **Gestión:** una operación a la vez, tope 3 al día, ventana de llenado 3 h.
- **Resultados (6 meses reales, fees de futuros, stop taker, motor de producción):**
  - 533 señales, **~2,9 al día**, acierto 41 %, **netR +0,167 por operación**.
  - Positiva en los tres tercios. Cierra **5 de 6 meses en verde** (solo septiembre
    rojo).
- **Menú de riesgo (el retorno lo decide el riesgo por operación, compuesto):**

  | Riesgo/op | Retorno 6m | Bajón máx |
  |-----------|-----------|-----------|
  | 1 %       | +78 %     | -18 %     |
  | **1,5 %** | **+130 %**| **-26 %** |
  | 2 %       | +192 %    | -33 %     |
  | 3 %       | +342 %    | -47 %     |

- **Elegido: 1,5 %** → $1000 a $2302 (+130 % en 6 meses), bajón máximo -26 %. Fuerte y
  creíble, sin entrar en lo irracional.
- **Honestidad:** septiembre fue mes rojo; el bajón es real y se muestra siempre. 533
  operaciones es muestra decente pero el resultado a futuro varía. Nada se oculta.

---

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

- **Helios · SOL:** Pullback de tendencia 15m (§5). Stop 2,5×ATR, 1:2, slope 30, fees
  de futuros, riesgo 1,5 %. ~2,9 ops/día, +130 %/6m, bajón -26 %, 5/6 meses verdes.
  **Hecho y en producción.**
- **Atlas · BTC:** pendiente (buscar estrategia intradía 1-3/día en BTC).
- **Nova · ETH:** pendiente.
- **Tide · XRP:** pendiente.
- **Argos · ADA:** usa The Verdict (indicador propio).
- **Forge · BNB:** pendiente.
