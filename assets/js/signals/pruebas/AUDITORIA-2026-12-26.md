# Auditoría de las estrategias de los analistas · 26 dic 2026

Datos: velas reales de Hyperliquid (mismo precio que spot a efectos de setup), 10 monedas
(BTC, ETH, SOL, XRP, BNB, DOGE, ADA, LINK, AVAX, SUI). 5 m: 17 días (límite de retención del
proveedor). 15 m: 52 días. Objetivo 1:1,5 sobre el riesgo, reglas y parámetros tal como están en
`setups.js` (v5). Equilibrio a 1:1,5 = 40 % de acierto. Script: `/tmp/ev.mjs` + `/tmp/cand2.mjs`
(copias en esta carpeta: `auditoria-ev.mjs`, `auditoria-candidatos.mjs`).

## Resultado (acierto sobre señales puntuadas · expectativa por señal)

| Regla | Analista | 5 m · 10 monedas · 17 d | 15 m · 10 monedas · 52 d |
|---|---|---|---|
| fvg (hueco de valor) | Atlas | 51 % · +0,28R (174) | **37 % · −0,08R** (420) |
| sweep (barrido + cierre, limit) | Nova | 38 % · −0,06R (61) | 30 % · −0,26R (84) |
| squeeze (Bollinger + EMA 200) | Helios | 42 % · +0,04R (84) | 48 % · +0,20R (125) |
| vwapr (recupera VWAP) | Tide | 46 % · +0,16R (238) | 43 % · +0,07R (499) |
| ob (order block) | Forge | 46 % · +0,15R (91) | 45 % · +0,13R (188) |

Candidatos nuevos probados hoy (lógica de acción del precio, entrada "como la haría un trader"):

| Candidato | 5 m | 15 m |
|---|---|---|
| Ruptura y retest de nivel con 2+ toques (limit en el nivel) | 41 % · +0,03R (273) | 38 % · −0,04R (663) |
| Rebote en nivel probado con vela de rechazo (market) | 43 % · +0,08R (260) | 40 % · −0,01R (432) |
| Pullback a EMA 20 en tendencia (EMA 20>50, sobre VWAP) | 40 % · −0,01R (182) | 41 % · +0,03R (344) |
| Barrido + recuperación con desplazamiento (market) | 40 % · −0,01R (96) | 27 % · −0,32R (110) |

Variantes ya descartadas antes (en `estrategias.js`/historial): versiones anticipadas de squeeze y
VWAP (37–41 %), PDL, pullback EMA simple (≤42 %), filtro de rango en squeeze (empeora), bandas en
expansión / volumen 2x / cierre extremo en squeeze (no mejoran).

## Conclusión honesta

1. **Ninguna regla demuestra ventaja estable** fuera de la muestra en la que se ajustó. El 49–51 %
   de Atlas salía de 5 monedas; con 10 monedas y 52 días en 15 m cae al 37 %. Con ±7 puntos de
   error típico en muestras de ~180 señales, las diferencias entre reglas son ruido.
2. Las reglas que "se leen bien" en la gráfica (ruptura y retest, rebote en soporte probado,
   pullback en tendencia) tampoco pasan del 40–43 % codificadas de forma literal a 1:1,5 en 5 m.
3. El cuello de botella es **la cantidad de datos de 5 m**: 17 días no permiten seleccionar nada
   con rigor. Hace falta un proveedor con meses de historia de 5 m (Binance `data.binance.vision`
   o Bybit `api.bybit.com`) accesible desde el entorno de pruebas.

## Plan (no se toca producción hasta tenerlo)

1. Conseguir 6–12 meses de 5 m para 10–15 monedas.
2. Separar muestra de ajuste y muestra de validación (meses distintos).
3. Probar una familia de reglas por analista con 2–3 parámetros como máximo y quedarse solo con lo
   que aguante en validación con ≥ 300 señales y expectativa > +0,15R.
4. Añadir filtro de sesión (Londres / Nueva York) y de volatilidad mínima (ATR relativo), que en
   5 m suelen pesar más que el patrón en sí.
5. Publicar en la página de cada analista los números de validación, no los de ajuste.

## Fase 4 · validación en anchura (26 dic, tarde)

`data.binance.vision` y `api.bybit.com` siguen bloqueados en el entorno (HTTP 403 del proxy), así que no hay
historia larga de 5 m. Se amplió en anchura: **27 monedas**, 5 m, 17 días (Hyperliquid), regla final (impulso
1,5 ATR, cuerpo 70 %, hueco 0,4 ATR, stop 0,3 ATR, confirmación, 2 largos + 2 cortos al día). Script: `/tmp/val.mjs`
(copia: `auditoria-validacion.mjs`).

| Corte | Publicadas | Puntuadas | Acierto | Expectativa |
|---|---|---|---|---|
| 27 monedas, todo | 1.784 | 964 | **44,4 %** | +0,11R |
| primera mitad (ajuste) | 844 | 450 | 46,7 % | +0,17R |
| segunda mitad (validación) | 940 | 514 | **42,4 %** | +0,06R |
| las 5 de la casa | | 174 | 45,4 % | +0,14R |
| solo publicadas 07 a 16 UTC (Londres + Nueva York) | 731 | 403 | 46,4 % | +0,16R |
| resto de horas | 1.053 | 561 | 43,0 % | +0,07R |
| 1 por lado y día | 915 | 500 | 45,2 % | +0,13R |
| 1 por lado + 07 a 16 UTC | 215 | 113 | 52,2 % | +0,31R |

Sensibilidad (27 monedas): impulso 1,2 → 45,8 %; cuerpo 0,6 → 45,5 %; hueco 0,3 → 44,5 %; aire 0,8 → 45,5 %;
impulso 1,8 → 43,0 %. Largos 45,5 %, cortos 43,3 %.

**Lectura honesta:** la regla queda ligeramente por encima del equilibrio (40 %) y pierde fuerza en la segunda
mitad del periodo. El 50-54 % anterior salía de 10 monedas y ~190 señales: era en parte suerte de muestra. Lo
único que mejora de forma consistente es **operar en sesión (07 a 16 UTC)**, a costa de publicar un 60 % menos.
La decisión es de producto: más señales al 44 % o menos señales al 46-52 %. Las páginas de estrategia ya dicen
los números de 27 monedas, no los de 10.

Para una validación de verdad (meses, no 17 días) sigue haciendo falta abrir `data.binance.vision` o
`api.bybit.com` en Settings > Capabilities del entorno.

## Fase 4 · validación LARGA (26 dic, 10:30) · `data.binance.vision` ya abierto

Datos: Binance spot, 5 m, **mayo a noviembre 2026**, 12 monedas (BTC, ETH, SOL, XRP, BNB, DOGE, ADA, LINK, AVAX,
SUI, LTC, DOT), 739.584 velas, 9.723 huecos de desplazamiento. Scripts: `laboratorio-fvg.mjs` (laboratorio
con entradas, stops, RR y filtros alternativos; datos en `/tmp/sigL`) y el motor de producción (`auditoria-ev.mjs`).

| Variante (hueco 1,5 ATR / 70 % / 0,4 ATR, stop 0,3 ATR, 1:1,5) | Puntuadas | Acierto | Expectativa |
|---|---|---|---|
| **Confirmación (producción)** | 5.476 | **39,3 %** | −0,02R (equilibrio 40 %) |
| por mes | | 34 % (jul) a 44 % (sep) | |
| Entrada en espera en el borde del hueco | 9.160 | 38,5 % | −0,04R |
| Entrada en espera en el 50 % del hueco | 8.662 | 36,4 % | −0,09R |
| RR 1 / 1,25 / 2 / 2,5 / 3 (confirmación) | | siempre en el equilibrio | −0,02 a −0,01R |
| A favor de la EMA 200 (5 m) / tendencia 1 h | 4.586 / 2.218 | 39,7 % / 39,5 % | −0,01R |
| Con barrido previo del extremo de 40 velas | 774 | 38,8 % | −0,03R |
| Sesión 07 a 16 UTC / Nueva York 13 a 16 | 4.077 / 1.861 | 39,5 % / 41,0 % | −0,01R / +0,03R |
| Hueco >= 0,8 ATR / impulso >= 2,5 ATR | 5.286 / 2.713 | 40,4 % / 40,0 % | +0,01R / 0,00R |
| Tendencia 1 h + NY 13-16 | 678 | 44,8 % | +0,12R, pero negativa sep-oct y nula en la ventana vecina 12-17: ajuste a la muestra |

**Conclusión definitiva:** el hueco de desplazamiento en 5 m, tal como se puede codificar con reglas fijas, **no
tiene ventaja estadística** a 1:1,5 en siete meses. Es un marco disciplinado y verificable, no una ventaja. Los
50-54 % de las pruebas de 17 días eran suerte de muestra. La página de estrategia de los analistas ya lo dice
con esas palabras y esos números. Nota: en una primera pasada el laboratorio dio +0,12R para la entrada en el
50 %; era un sesgo del simulador (contaba como "cancelada" la vela que llenaba la orden y tocaba el stop a la
vez). Corregido, desaparece. El motor de producción no tenía ese sesgo.

## Regla final (26 dic, 11:30) · decisión del usuario: el detector de Sweep Reversal

Por decisión de producto, los cinco analistas usan el MISMO detector de FVG de Sweep Reversal (tres velas, ancho
mínimo 0,22 del rango medio de 40 velas, mitigado al cerrar más allá del borde cercano), entrada en espera en el
borde cercano, stop a 0,3 del alto del hueco tras el borde lejano, 1:1,5, hasta 3 vivas por lado, 1 h entre
señales del mismo lado, 6 por lado y día. Validación 7 meses, 12 monedas: **38,0 % (29.070 puntuadas), −0,05R**.
Stop más amplio (1,0 del alto): 38,7 %. Solo huecos anchos (≥ 1,0 rango medio): 40,5 %, +0,01R.
El usuario conoce los números y asume que "respetar la estrategia" prima; la página de estrategia los publica.

## Publicación desde el pool (26 dic, 12:00)
Los analistas publican desde el POOL de huecos vivos (los mismos que pinta Sweep Reversal): cualquier hueco sin mitigar
y sin tocar a menos del 1,5 % del precio, el más cercano primero, también los antiguos. La pendiente vive mientras viva
el hueco (hasta 72 h). 7 meses, 12 monedas: 37,7 % (28.957 puntuadas), −0,06R; con hueco ≥ 1,0 rango medio 40,2 %.

## Reset 26 dic 2026 17:30 UTC

- Historial de los analistas reiniciado: `INICIO = 2026-12-26 17:30 UTC`, sin relleno previo (`DIAS_PREVIOS = 0`). Todo lo anterior se publicó con otra regla y no cuenta.
- Motor (`porLado`): sin tope diario ni espacio mínimo. Se publican todos los huecos vivos sin publicar a menos del 1,5 % hasta llenar 3 cupos por lado, varios en la misma vela si hace falta. Nuevas señales solo cuando queda cupo y aparece un hueco nuevo.
- Validación 7 meses × 12 monedas con esta publicación: 113 288 publicadas, 110 405 puntuadas, **37,3 %** a 1:1,5 (−0,067R). Igual de honesto que antes: no es ventaja probada.
- Señal completa: ventana de 260 velas, huecos vivos en el color del analista, y las demás señales vivas del analista dibujadas en la misma gráfica. Ids de señal únicos por lado y entrada (antes chocaban al nacer en la misma vela).

### Ajuste 2 (26 dic, tarde)

- Los huecos **tocados y respetados** también se publican (como los pinta Sweep); solo se excluyen los cerrados a través y los que tienen el precio dentro.
- **Relevo por cercanía:** si un lado está lleno y una de sus señales sigue pendiente y lejos, un hueco a menos del 60 % de esa distancia la releva (la lejana se retira sin puntuar, `motivo: relevo`). Una señal activa nunca se releva.
- Validación 7 meses × 12 monedas con esto: 111 930 puntuadas, **37,2 %** a 1:1,5 (−0,070R).
- Señal completa: huecos y niveles proyectados 400 velas a la derecha; sin botón de copiar precio en las posiciones (solo en este módulo; `dibujo.js` intacto).
