# Investigación de estrategias para los analistas de Signals

> Fecha: 27 dic 2026. Objetivo (pedido de Jesús): encontrar, por backtest, estrategias que
> den **profit a 1:2** si se siguen al pie de la letra, que funcionen como **orden límite**
> (los parámetros de la orden se mandan como señal) y que disparen **varias señales al día**.
> Regla de casa 6: aquí van los números reales, con comisiones. Sin adornos.

## Método (para que los números sean confiables)

- **Datos reales:** 6 meses (jun-nov 2026) descargados de `data.binance.vision`, para las 6
  monedas, en 5m (~52,700 velas) y 15m (~17,600). No son 17 días: es ~183 días.
- **Backtest honesto:** orden límite que se llena solo si el precio toca la entrada dentro de
  una ventana; primer toque SL/TP (si en la misma vela se tocan ambos, cuenta pérdida, es lo
  conservador); una operación a la vez (sin solapar, realista); caducidad si no resuelve.
- **Comisiones incluidas:** se mide NET expR descontando comisión ida+vuelta sobre el nocional.
  Dos escenarios: **0.08%** (límite/maker con descuento) y **0.15%** (taker, peor caso).
- **Sin mirar al futuro:** cada señal usa solo velas hasta esa vela.
- **Prueba de robustez:** los 6 meses partidos en 3 tercios; una estrategia buena debe ganar en
  los tres, no en uno con suerte.
- `expR` = ganancia media por operación en múltiplos de riesgo (R). A 1:2, el equilibrio es
  33.3% de acierto; a 1:1.5, 40%.

## Qué se probó

Pullback a favor de tendencia (límite en EMA), ruptura Donchian con retest, ruptura con
contracción previa (squeeze), reversión a Bollinger, y variantes con RSI. En 5m y 15m, a 1:1.5
y 1:2, barriendo el tamaño del stop (1.1 / 2 / 3 × ATR).

## Hallazgo principal

**La estrategia ganadora es el PULLBACK A FAVOR DE TENDENCIA, como orden límite.** En criollo:
cuando la tendencia está alineada y con pendiente (EMA20 > EMA50 > EMA200 y la EMA200 subiendo,
para largo; al revés para corto), se deja una **orden límite de compra en la EMA20** (comprar el
retroceso), **stop a 2×ATR** por debajo y **objetivo a 1:2**. Espejo para corto. Si el precio no
retrocede a la EMA20, la orden no se llena y no se pierde nada (justo tu idea, Jesús).

En bruto (sin comisiones) da ~44% de acierto a 1:2 (expR +0.33) en las 6 monedas. Pero **las
comisiones deciden**:

- En **5m con stop ajustado, las comisiones se comen la ventaja** (el riesgo por trade es muy
  chico). Solo sirve con comisión casi cero. Descartado.
- En **15m con stop 2×ATR, sobrevive** porque el riesgo por trade es mayor y la comisión pesa
  menos. Es la temporalidad correcta.

## Resultados por analista (15m, pullback, stop 2×ATR, objetivo 1:2)

| Analista | Moneda | Señales llenadas/día | Acierto | NET expR (maker 0.08%) | NET expR (taker 0.15%) | Robustez (tercios) | Veredicto |
|---|---|---|---|---|---|---|---|
| helios | SOL | ~1.8 | 42.9% | **+0.185** | **+0.099** | 3/3 y 3/3 | **Ganador sólido** |
| tide | XRP | ~2.1 | 41.1% | **+0.125** | **+0.032** | 3/3 y 3/3 | **Ganador sólido** |
| argos | ADA | ~1.9 | 45.0% | **+0.276** | **+0.214** | 3/3 y 3/3 | **Ganador sólido (el mejor)** |
| atlas | BTC | ~1.8 | 40.9% | +0.068 | -0.070 | 2/3 y 1/3 | Positivo solo con maker |
| nova | ETH | ~1.8 | 38.9% | +0.044 | -0.061 | 2/3 y 1/3 | Positivo solo con maker |
| forge | BNB | ~1.9 | 36.9% | -0.052 | -0.191 | 1/3 y 0/3 | **Sin ventaja (ver abajo)** |

Frecuencia: ~2 operaciones llenadas al día por moneda, y ~3-4 señales **publicadas** al día por
moneda (muchas no se llenan, y eso no cuesta nada). En toda la plataforma, varias señales al
día. Cumple tu requisito del tiempo.

## La verdad sobre las comisiones (importante)

- SOL, XRP y ADA ganan **incluso con comisiones taker** (peor caso) y en los tres tercios. Son
  los más confiables.
- BTC y ETH ganan **con comisiones maker** (orden límite de entrada y de salida), pero quedan en
  empate o leve pérdida con taker. Dependen de ejecutar bien (límite, no mercado).
- Conclusión práctica: la señal debe ejecutarse con **orden límite** (maker) en entrada y
  objetivo. Si el usuario entra a mercado (taker) en monedas grandes, el margen se diluye.

## BNB (forge): no encontró ventaja

Ni el pullback ni la ruptura dan profit en BNB en estos 6 meses (0/3 tercios con taker). No te
voy a inventar un número bonito. Opciones para forge: (a) dejarlo con otra lógica y aceptar que
es el más flojo, (b) cambiar su moneda por una que sí funcione, o (c) seguir probando conceptos
solo para BNB (con cuidado de no sobreajustar).

## Recomendación

1. Adoptar el **pullback a favor de tendencia en 15m (stop 2×ATR, objetivo 1:2)** como la
   estrategia base de los analistas, cada uno en su moneda, conservando su persona y narrativa.
2. Entrada y salida como **orden límite** (para pagar maker). Entrada = EMA20; stop = 2×ATR;
   objetivo = 1:2.
3. SOL, XRP y ADA quedan sólidos. BTC y ETH, con nota de "ejecutar con límite". BNB, decisión
   aparte.
4. Mantener `PRUEBAS=true` un tiempo tras cablearlo, para calibrar en vivo sin dinero.

## Límites de esta investigación (rigor, no excusa)

- Validado en 6 meses reales y en 3 sub-periodos; el resultado es consistente, pero el margen
  depende de ejecutar con límite/maker. No es una promesa de rentabilidad futura: es la mejor
  evidencia disponible sobre datos reales.
- Faltaría, si se quiere, probar en otros 6 meses distintos (walk-forward más largo) y medir el
  deslizamiento (slippage) real en el venue donde ejecuten los usuarios.

## Siguiente paso (cuando des luz verde)

Cablear el pullback 15m en el motor de analistas (`setups.src.js` como setup nuevo, manejo de
15m, texto EN/ES, marcas de la EMA y de la orden, cascada de versiones, prueba en navegador).
Es una entrega aparte.
