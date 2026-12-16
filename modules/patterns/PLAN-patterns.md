# PLAN · Patterns — detección de figuras y patrones de vela en vivo

> Módulo NUEVO y aislado: `modules/patterns/`. No se toca ni se "engorda" ninguna otra carpeta.
> Lo ÚNICO nuevo que se escribe es el motor de detección de patrones + su capa de dibujo.
> TODO lo demás (gráfica, cruceta, ejes, selector, barra, posiciones, export, stream, historial)
> se REUTILIZA de lo que ya está hecho y confirmado. Si algo ya existe, no se reinventa.

---

## 0. Qué es y qué NO es

**Es:** una gráfica en vivo (la misma de siempre) que, de forma fluida y en tiempo real, **dibuja
sola** los patrones de vela japonesa y las figuras de precio (hombro-cabeza-hombro, dobles, triángulos,
cuñas, banderas, rectángulos, taza, etc.), tanto **en el presente** (mientras se forman) como **en el
pasado** (escaneando todo el historial visible). Cada patrón detectado trae su **sesgo** (dirección
probable de ruptura), su **objetivo medido**, y un **analista especialista** a la derecha que explica
ese patrón y marca la mejor posición (entrada, stop, take profit).

**NO es:** ni soportes/resistencia (ya existe), ni un scanner de mercado (Radar ya existe), ni nada
on-chain, ni diario de trading. No inventa indicadores nuevos ni UI nueva que ya exista.

Nombre de cara al usuario propuesto: **Patterns** (o "Chart Patterns" / "Pattern Hunter"). Pendiente de
confirmar por el usuario.

---

## 1. Reglas de oro de ESTA sección (además del CLAUDE.md)

1. **Reutilizar, no reinventar.** Todo lo gráfico y de interacción ya está hecho y confirmado por el
   usuario. Lista exacta en la sección 2. Inventar un selector, una barra, una cruceta o una lista de
   monedas propia = romper la uniformidad = inaceptable.
2. **Monedas = la lista universal.** Se usa `PARES` de `config.js` (84 cripto con `cg`/logo) y el
   selector universal `abrirSelectorPares`. Nunca una lista reducida ni monedas sin liquidez. Para el
   contexto de posición spot, respetar `operables()` igual que el resto.
3. **Historial de velas REAL y profundo** (ver sección 4). El clásico "la gráfica nueva tiene 4 velas"
   no puede pasar aquí: el usuario va a ir hacia atrás a ver patrones. Hay que paginar historial real.
4. **El cestico NO puede salir roto.** Se hereda la barra ya arreglada (`barra.js` v33 + `cesto.js`);
   no se re-implementa la barra.
5. **Export con logo SIEMPRE.** La imagen sale con el logo de la moneda + marca de agua + dominio +
   nombre de la sección, y si hay posición en la gráfica, con Entry/Stop/TP estilo Chart Signal.
6. **Dibujo fluido en tiempo real**, no figuras "pegadas" de golpe. La formación de velas en stream ya
   está hecha en Footprint Pro: se reutiliza esa mecánica.
7. **Verificar en navegador** (Playwright) el flujo REAL (abrirAnalisis → tarjeta → Open), no el módulo
   suelto. El cestico y los patrones se prueban con datos y con ticks simulados.

---

## 2. Inventario de REUTILIZACIÓN (archivos y funciones exactas)

| Qué | De dónde | Cómo se usa |
|---|---|---|
| Shell de overlay (back, top bar, estilos, paleta, fuentes Jakarta/Chakra) | clon del shell aprobado de `modules/strendbot/strendbot.js` (prefijo propio `pt-`) | copiar estructura, no estilos nuevos raros |
| Selector universal de monedas con logos | `assets/js/niveles/selector-pares.js` → `abrirSelectorPares`, `pintarLogoPar`, `parDe`, `operables` | igual que strendbot/radar |
| Catálogo de monedas + TFs | `assets/js/niveles/config.js` → `PARES`, `TFS`, `ICONOS` | lista universal, nada reducido |
| Barra vertical de herramientas (con cesto arreglado) | `assets/js/niveles/barra.js` (`montarBarra(host, opciones)`) → ya incluye `interaccion.js` + `cesto.js` | montar sobre el host de la gráfica |
| Cruceta, líneas punteadas, eje de precio y de fecha con interacción del cursor | `assets/js/niveles/interaccion.js` (va dentro de `montarBarra`) | no se toca |
| Dibujo/persistencia de herramientas y posiciones | `assets/js/niveles/dibujo.js` (`dibujarHerramientas`, `guardarDib`, `cargarDib`, `dibAxy`, `dibXYa`), estado `estado.js` (`N`) | posiciones long/short y export igual que el resto |
| Botón "ir al precio actual" (esquina inf. der., para volver del pasado al presente sin arrastrar) | clon de `.mc-goright` de Multichart (ya clonado en strendbot como `stb-goright` → `vistaDefecto()`) | `pt-goright` → vista al presente |
| Gráfica (velas) | lightweight-charts vendorizado (`modules/trading-demo/vendor/...`) | mismo motor que strendbot/trading-demo |
| Formación de vela en stream (tiempo real, fluida) | `modules/footprint/footprint.js` + `modules/trading-demo/datos.js` (`streamVelas`) | para la vela en formación |
| Paginador de historial de klines | `modules/strendbot/strendbot.js` (`paginaBinance(sym, iv, endTime, limit)`, `velasBinance`) | base para el historial profundo (sección 4) |
| Export imagen con logo + marca + Entry/Stop/TP | `modules/strendbot/strendbot.js` (`compartirSenal(pos)`, `exportar()`) | mismo render de tarjeta Chart Signal |
| Disclaimer de Análisis | `modules/analysis/analisis.js` (clave `an-disclaimer-ok`) + disclaimer propio del módulo | igual que radar |
| Datos de mercado | SOLO Binance Spot vía espejo (el `feed-shim` reescribe host). Endpoints: `klines`, `aggTrades`/`trades`, `ticker/24hr`, WebSocket de velas/trades | regla 4 de CLAUDE.md |

Cache busting: al insertar, encadenar `?v=` desde `analisis.js` (tarjeta + preload + despacho) → `portada.js` → `index.html`, y la imagen de tarjeta `assets/img/serv-patterns.webp`.

---

## 3. Catálogo de patrones + modelo de probabilidad

El usuario pidió "todos". Se implementan por fases, pero el motor y las reglas cubren el set completo.
Cada patrón lleva 3 atributos y una regla de confirmación.

### 3.1 Clasificación de cada patrón
- **Tipo:** reversión / continuación / bilateral.
- **Sesgo base de ruptura** (de las estadísticas de Bulkowski, thepatternsite.com): hacia arriba / abajo.
- **Modulación por tendencia jerárquica (HTF):** cómo la tendencia dominante cambia la probabilidad.

### 3.2 Tendencia jerárquica (cómo se mide)
Antes de puntuar un patrón se lee la **tendencia dominante** con estructura + EMAs (ej. EMA 50/200 y
secuencia de máximos/mínimos) del TF actual y, como contexto, de un TF mayor. Resultado: ALCISTA /
BAJISTA / LATERAL. Esto decide la modulación de abajo.

### 3.3 Reglas de dirección (lo que pidió el usuario: intención del patrón + tendencia)
- **Continuación** (bandera, banderín, taza con asa, rectángulo dentro de tendencia, triángulos en
  tendencia): rompen **a favor de la tendencia**. Probabilidad sube si el HTF está alineado; baja o se
  marca "dudoso" si va contra el HTF.
- **Reversión** (HCH y HCH invertido, doble/triple techo y piso, isla, diamante): solo son válidos si
  **hubo una tendencia previa que revertir**. Probabilidad de reversión sube cuando la tendencia previa
  está extendida/agotada; se descarta si no hay tendencia que girar.
- **Bilateral** (triángulo simétrico, rectángulo neutro): rompen en la dirección del **HTF** la mayoría
  de las veces; el sesgo final = sesgo de la tendencia dominante.
- **Cuñas:** ascendente = sesgo **bajista**; descendente = sesgo **alcista** (rompen contra su propia
  pendiente), reforzado si además es reversión de la tendencia previa.

### 3.4 Confirmación (clave para el dibujo en vivo)
Un patrón pasa por estados: **en formación** (se dibuja fluido en tiempo real, tentativo, atenuado) →
**confirmado** (cuando una vela **cierra** más allá de la línea de ruptura: neckline, base, línea del
triángulo, etc.) → **objetivo** (proyección = altura del patrón desde la ruptura) / **invalidado**.
Nunca se afirma el resultado: es probabilidad, no promesa (coherente con "no es asesoría financiera").

### 3.5 Figuras de precio (priors de Bulkowski, mercado alcista; se usan como referencia, no promesa)
| Figura | Tipo | Sesgo de ruptura | Nota |
|---|---|---|---|
| Hombro-cabeza-hombro (techo) | reversión | abajo al perder neckline | tasa de fallo baja; objetivo = altura cabeza→neckline |
| HCH invertido (piso) | reversión | arriba al romper neckline | ~73% alcanza objetivo (fuentes) |
| Doble techo | reversión | abajo al perder el valle | confirma recién al romper, no en el 2.º pico |
| Doble piso | reversión | arriba al superar el pico medio | |
| Triple techo / piso | reversión | según ruptura | más fiable que el doble |
| Triángulo ascendente | continuación/bilateral | mayoría **arriba** | a favor de tendencia alcista |
| Triángulo descendente | continuación/bilateral | mayoría **abajo** | |
| Triángulo simétrico | bilateral | dirección del HTF | rompe a favor de la tendencia la mayoría |
| Cuña ascendente | reversión/continuación | **abajo** | contra su pendiente |
| Cuña descendente | reversión/continuación | **arriba** | de las más alcistas |
| Bandera / banderín | continuación | a favor de la tendencia previa | alta continuación |
| Rectángulo | bilateral/continuación | dirección del HTF | ~68% alcanza objetivo (fuentes) |
| Taza con asa | continuación | arriba | |
| Fondo redondeado | reversión | arriba | |
| Isla de reversión / diamante | reversión | según ruptura | menos frecuentes, se añaden al final |

### 3.6 Velas japonesas (prioridad: las de mayor fiabilidad según Bulkowski)
Reversión fuerte: **three line strike** (muy alta pero rara), **three black crows / three white
soldiers**, **morning/evening star**, **abandoned baby**, **engulfing** alcista/bajista, **piercing /
dark cloud cover**, **hammer / hanging man**, **shooting star / inverted hammer**, **harami**,
**tweezer**, **doji** (débil solo: exige contexto + confirmación). Cada vela se puntúa **en contexto de
tendencia** (un martillo en tendencia bajista extendida pesa; en lateral, poco) y con confirmación de la
vela siguiente. No se marca una vela aislada como señal sin contexto.

> Fuente de los priors estadísticos: Thomas Bulkowski, *Encyclopedia of Chart Patterns* /
> thepatternsite.com. Se usan como probabilidades de referencia que el motor ajusta por tendencia; se
> muestran como guía educativa, nunca como garantía.

---

## 4. El problema del historial de velas (y la solución REAL)

**Diagnóstico honesto.** No es que "el semanal tenga más datos y el 15m no". Binance SÍ tiene el 15m
real de BTC desde 2017; lo que pasa es que cada petición de `klines` devuelve como máximo 1000 velas:
1000 semanas ≈ 19 años, pero 1000×15m ≈ 10 días. Por eso el 15m "se ve corto": solo se pidió un lote.
**No se puede** reconstruir un 15m real a partir de una vela semanal (esa información fina no existe en
el semanal); hacerlo sería inventar datos y daría patrones falsos. La solución correcta es pedir el
historial 15m REAL, hacia atrás, por lotes.

**Solución (lazy history / scroll infinito):**
1. Carga inicial ligera (como strendbot: primera página ~1000 velas) para que abra rápido.
2. Al **desplazar la gráfica hacia el pasado**, cuando quedan pocas velas a la izquierda, se pide
   automáticamente el siguiente lote con `paginaBinance(sym, iv, endTime=primeraVelaActual-1, 1000)` y
   se **antepone** (prepend) a la serie, repitiendo mientras el usuario siga yendo atrás. Badge
   "Cargando historial…" mientras llega.
3. Se cachea por (símbolo, TF) en memoria para no repedir al volver.
4. El botón **"ir al precio actual"** (esquina inf. der.) devuelve al presente sin arrastrar.
5. Reusar la gestión de reintentos y de "vista" de strendbot (no reposicionar la vista al anteponer:
   lightweight-charts mantiene el rango lógico; se repone en el siguiente tick si hiciera falta).

Esto mismo servirá para la futura sección de Backtest (reproducción): historial profundo real por
paginación, no derivado de TFs mayores.

---

## 5. Dibujo en tiempo real (presente y pasado)

- **Escaneo histórico:** al cargar (y al traer más historial), el motor recorre las velas visibles y
  marca todos los patrones detectados, dibujados con su geometría (cuello, líneas de triángulo, arcos de
  taza, etc.) y una etiqueta con nombre + sesgo + % de referencia.
- **En formación (vivo):** el patrón candidato se dibuja **atenuado/animado** mientras se forma y se
  "fija" al confirmarse (cierre más allá de la ruptura). Trazo fluido (no aparición de golpe),
  reutilizando el loop de render de la vela en stream de Footprint/trading-demo.
- **Rendimiento:** detección incremental (solo re-evalúa la ventana afectada por la vela nueva, no todo
  el historial en cada tick). Dibujo en canvas sobre la gráfica, como el resto de módulos.

---

## 6. Analista especialista por patrón (panel derecho)

Reutiliza el panel/estética del analista de strendbot/VWAP (Jesús). Para el patrón **activo/seleccionado**:
- Explica QUÉ es ese patrón y su intención (continuación/reversión) en lenguaje llano.
- Dice **cuándo entrar** (p. ej. "espera el cierre bajo la neckline", "entra en el retroceso a la base
  rota"), dónde va el **stop** (al otro lado del patrón) y el **take profit** (objetivo medido), con la
  relación R:R.
- Señala la mejor posición aplicando las herramientas de posición ya existentes (long/short), que el
  usuario puede exportar.
- Sesgo según tendencia jerárquica (sección 3). Bilingüe ES/EN como el resto. Nunca promete resultados.

---

## 7. Export de imagen (regla que SIEMPRE falla y aquí no puede fallar)

- Botón de export en la top bar.
- La imagen lleva **el logo de la moneda** (vía `pintarLogoPar`/`logos`), **marca de agua** + **logo
  DecFreedom** + **dominio decfreedom.com** + **nombre de la sección** en un lugar cómodo.
- Si hay una **posición** (long/short) en la gráfica, se exporta con la dinámica **Chart Signal**:
  Entry / Stop / Take Profit, exactamente como `compartirSenal(pos)` de strendbot. Si no hay posición,
  export normal de la gráfica con patrones visibles.
- Verificación específica en Playwright: el PNG contiene el logo de la moneda (no se da por bueno sin
  comprobarlo).

---

## 8. Resto de la UI (todo reutilizado)

- Botón **How it works (?)**: explica la dinámica (qué detecta, estados en formación/confirmado, cómo
  leer el sesgo, cómo exportar, ir al pasado/presente).
- **Barra de herramientas** izquierda con cesto arreglado (heredada), **posiciones** long/short,
  **TFs** de la lista universal, **monedas** de la lista universal.
- **Disclaimer** al abrir (educativo, no asesoría financiera).
- **Go-to-current** abajo a la derecha.

---

## 9. Verificación (antes de entregar)

- `node --check` de cada archivo nuevo y `?v=` encadenado.
- Playwright por el flujo REAL (abrirAnalisis → tarjeta Patterns → Open):
  - La gráfica carga historial y al hacer scroll al pasado pide más (lazy history).
  - Se detectan y dibujan patrones en histórico; uno en formación se "fija" al confirmar (tick simulado).
  - El cestico abre su menú (no roto) y no lo tapa la zona admin.
  - Export produce PNG con logo de la moneda (+ Entry/Stop/TP si hay posición).
  - Cambio de moneda/TF limpia y recarga sin pantalla en blanco.
  - Cero errores de consola.
- Borrar harness y matar el server antes de commitear.

---

## 10. Fases de entrega (todo en una, como pidió; internamente por capas)

1. Shell + gráfica + historial profundo (lazy) + barra/cesto/posiciones/export reutilizados.
2. Motor de detección: primero velas japonesas (alta fiabilidad) + figuras más frecuentes
   (HCH/HCH inv., doble techo/piso, triángulos, cuñas, banderas, rectángulo, taza).
3. Dibujo fluido (formación) + escaneo histórico + etiquetas con sesgo/objetivo.
4. Analista especialista por patrón + How it works + disclaimer.
5. Figuras menos frecuentes (triple, isla, diamante, fondo redondeado) y pulido.
6. Tarjeta en `analisis.js` (+ imagen `serv-patterns.webp`) + cache busting + verificación + push.

---

## 11. Lo que NO se hace (para no romper ni duplicar)
- No soportes/resistencia (ya existe).
- No scanner de mercado (Radar).
- No backend/Cloudflare, no API keys de pago, no futuros (`fapi`/`fstream`): solo Binance Spot.
- No se reescribe barra, selector, cruceta, dibujo, export ni stream: se reutilizan.
