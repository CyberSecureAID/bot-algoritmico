# PLAN · Retiro de Bots y de órdenes límite, Spot solo a mercado, List Your Token como sección propia

> Auditoría del 12 de diciembre de 2026 sobre `main` (`dcbf4f4`). Documento de trabajo: primero el
> mapa real de lo que está interconectado, después las decisiones que hay que tomar, y al final el
> plan por fases. Regla de oro: en ningún momento un usuario con fondos en un bot se queda sin forma
> de cerrarlo y retirar.

---

## 1. Por qué (resumen de la decisión)

- Las órdenes límite (Spot y bots) dependen del keeper en Cloudflare. Dos operaciones de prueba agotan el
  consumo diario del KV y el keeper falla de forma intermitente. Un año intentándolo sin resultado fiable.
- Los bots son el origen de la plataforma, pero su ejecución depende de ese mismo keeper: la
  inconsistencia (un bot que no se pudo cerrar durante 15 días) viene de ahí.
- Decisión del owner: Spot **solo a mercado** (long y short, como ya hace el contrato), el clic derecho pasa a
  crear **alertas de precio**, se retira la sección de **Bots**, y **List Your Token** sale de Swap a una
  sección propia.
- La plataforma queda con: Swap, List Your Token, Launchpad, Terminal, Análisis, Spot, Staking, Sale, P2P y Academia.

---

## 2. Mapa de lo interconectado (verificado en el código)

### 2.1 Bots

| Pieza | Qué es | Qué hacer |
|---|---|---|
| `modules/bots/` (1.4 MB) | La sección Bots actual, sellada con sus propias copias de ethers, idioma, estilos, wallet, motor, orden. | Se convierte en "ventana de retiro" (solo cerrar y retirar) y después se borra. |
| `app.html` + `assets/js/gridbot-ui.js` (294) | La app web antigua (colmena). Su pantalla de conexión aún dice "Bots que compran barato y venden caro". Se usa como redirector (`?abrir=analisis`, `?abrir=swap`, `?abrir=shield`, `?abrir=academy`). | Mantener solo el redirector; retirar la UI de bots. |
| `movil.html` + `assets/js/movil/*` | Cáscara móvil. **No es solo bots**: desde ahí se abren Liquidity, Muros, Niveles, Market, Tools, Perfil, Alertas. `operar.js` y `activos.js` son la parte de bots. `disclaimer-bots.js` se carga ahí. | Quitar pestañas y acciones de bots; el resto se queda. |
| `assets/js/gridbot.js` (biblioteca) | ABI, direcciones, `fmt`, `fmtBNB`, `precioGasWei`, `infoToken`, `misRejillas`, `resumenK`. Lo importan `perfil.js`, `tools.js`, `movil.js`, `operar.js`, `fx-saldo-futuros.js`, `colector-polvo.js`, `orden.js`. | **No se borra.** Es biblioteca compartida. Solo deja de usarse lo de rejillas. |
| `assets/js/orden.js` + `orden.js` (raíz) | "Set position" desde el gráfico en las herramientas de Análisis. Una orden límite ahí **es una rejilla de 1 nivel en el GridBot** (DO-NOT-BREAK-MAP §5). Lo importan `muros.js`, `niveles/render.js`, `liquidity.js`, `reaction.js`, `superscalper.js`, `movil/operar.js`. | El clic derecho pasa a crear una **alerta**. Mismo gesto, otro resultado. |
| Enlaces a `/modules/bots/bots` | 13 sitios: barra superior de `index.html`, `aportar.html`, `p2p.html`, `swap.html`, `launchpad.html`, `terminal.html`, `academy.html`, `shield.js`, `bots.html`; botones y "features" de la portada (`index.html` ×4); lista de `analysis/analisis.js`; `movil.js` caso `bots`. | Un solo pase que quita Bots y añade List Your Token en todas las barras a la vez. |
| `transparency.html` + `assets/js/contracts-data.js` | Listan GridBot y las librerías `SwapLib`, `CashOutLib`, `AcumLib`, `DcaLib`. | Pasan a un apartado "Retirados" (transparencia real: estuvieron, siguen verificados, ya no se usan). |
| Textos | `asistente/conocimiento(-en).js`, `academy-ruta.js`, `tutorial.js`, `disclaimer-bots.js`, audios. | Actualizar o quitar en la fase de limpieza. |
| Contratos | `GridBotV15` proxy `0x4e86…F93B` (UUPS). **Es también el motor del Swap de toda la plataforma** (`SWAP = GRIDBOT` en `modules/swap/motor.js`, `assets/js/gridbot.js` y `modules/bots/motor.js`): Swap, Tools y el colector de polvo ejecutan `swap()` en él. `setPausado(true)` bloquea `swap()` y `ejecutar()`. | **NUNCA pausarlo: dejaría sin Swap a la plataforma.** Los bots se cierran por interfaz (candado en `crearRejilla`) y apagando el keeper; el contrato sigue vivo como SwapEngine. Se retiran solo las librerías de estrategia (CashOutLib, AcumLib, DcaLib) del listado. |

### 2.2 Órdenes límite en Spot

| Pieza | Qué hace hoy |
|---|---|
| `modules/spot/spot.js` | Botón `Limit (mark)`, campo `#sp-limit`, clic derecho (`contextmenu` → `marcarEntryLimite`), `dibujarLimit/dibujarLimites`, `S.limites`, `_cargarLimites`, cancelación. |
| `modules/spot/keeper-spot.js` | `ponerLimiteSpot` (approve + `crearLimite` on chain + armar keeper), `reconciliarLimites`, `cancelarLimiteSpotFull`, **y también el TP/SL automático** (`_armarKeeper`, `reconciliarKeeper`, trailing). |
| `modules/spot/motor.js` | `colocarOrden` (límite en modo demo/papel) y `abrirMercado`. |
| `contracts/spot/SpotDF.sol` | `crearLimite / ejecutarLimite / cancelarLimite` siguen existiendo on chain. No hace falta upgrade: simplemente la interfaz deja de llamarlas. |
| Alertas | **Ya existen** en Spot: `S.alertas`, línea punteada cian con X, sonido al cruzar (`_alMark`). Hoy viven solo en memoria de la sesión. |

> **Punto que hay que decidir (ver §3.1):** el TP/SL automático de Spot también lo dispara el keeper
> (el contrato no tiene TP/SL). Quitar el límite y dejar el TP/SL automático sigue consumiendo KV.

### 2.3 List Your Token

| Pieza | Qué hace hoy |
|---|---|
| `modules/swap/listing.js` | Panel completo (formulario, lista, CSS propio) que se despliega al lado del Swap. Usa `mercado.js` (contrato `MercadoTokens`), `firebase-logos.js`, `wallet.js`, `aviso.js` del propio módulo swap. |
| `modules/swap/swap.js` | Botón "List your token", deep link `?abrir=listar`, cierre del panel al pulsar Swap, etiqueta "Community listing" en monedas. |
| `movil.js` caso `addtoken` | Lleva a `/modules/swap/swap?abrir=listar`. |
| Contrato | `MercadoTokens` (ya separado del swap on chain). |

Conclusión: ya es un servicio aparte en código y en contrato; solo está **alojado** dentro de la página de Swap.

---

## 3. Decisiones que necesito del owner antes de tocar código

### 3.1 TP/SL automático en Spot
- **A)** Spot 100% sin keeper: el TP y el SL se convierten en **alertas** (suenan y notifican; el usuario cierra a mercado). Cero dependencia de Cloudflare. Es coherente con la decisión tomada.
- **B)** Mantener el TP/SL automático con el keeper (sigue gastando KV; es la misma fragilidad que se quiere eliminar).

Recomendación: **A**. Si más adelante hay un ejecutor fiable (no Cloudflare), se reactiva.

### 3.2 Ventana de retiro de bots
Cuánto tiempo queda visible la página de "cerrar mis bots" antes de borrar `modules/bots`. Propuesta: **30 días** con aviso dentro de la página y en la portada. Durante la ventana nadie puede crear bots nuevos (se oculta el botón y se apaga el keeper de bots), pero cerrar y retirar funciona.

### 3.3 Pausa on chain del GridBot
Solo si se confirma que `cerrar` y `retirar` no dependen de `!pausado`. Si dependen, **no se pausa**: basta con quitar la interfaz y apagar el keeper.

### 3.4 `app.html`
Queda como redirector de los enlaces viejos (`?abrir=`) o se redirige entero a la portada. Propuesta: redirector a la portada, sin interfaz propia.

---

## 4. Plan por fases (4 fases + limpieza)

Cada fase es una entrega verificable, con cadena `?v=` completa y prueba en navegador antes de subir.
El orden está pensado para que **en ningún momento** se rompa la navegación ni se deje a un usuario sin salida.

### Fase 0 · Pequeños arreglos ya pedidos (sin riesgo)
- Liquidity Pulse: el cursor pasa a **manita (`pointer`)** al pasar sobre las etiquetas de liquidez del lado derecho (hoy es cruz; `zonasLiq` ya tiene la geometría de cada etiqueta).
- Alertas de Spot persistentes (`localStorage` por wallet y moneda) para que sirvan como sustituto real del límite en la Fase 2.

### Fase 1 · Red de seguridad para quien tiene bots abiertos
1. `modules/bots` pasa a **modo retiro**: banner claro (ES/EN), se oculta crear bot, quedan visibles cerrar, retirar gas y el historial.
2. Se apaga el keeper de bots (deja de ejecutar niveles). Si se confirma 3.3, se pausa on chain.
3. Verificación: con una wallet de prueba, cerrar un bot y retirar gas desde la página de retiro.

### Fase 2 · Spot solo a mercado + alertas (y "set position" de Análisis → alerta)
1. Spot: se quita el modo `Limit`, el campo, las líneas de límite y toda la ruta `ponerLimiteSpot / reconciliarLimites / cancelarLimite`. El clic derecho crea una **alerta** en ese precio. `Set position` queda solo como **Market** (long/short, igual que ahora).
2. TP/SL según decisión 3.1.
3. Herramientas de Análisis (`orden.js`): el clic derecho crea la misma alerta (compartida, persistente) en vez de una rejilla de 1 nivel.
4. El audio/explicación de Spot lo cambia el owner (fuera del alcance de esta fase).
5. Verificación: Playwright sobre Spot (abrir a mercado long y short en demo, alerta por clic derecho que suena al cruzar, sin llamadas al keeper en la red) y sobre Liquidity/Muros/Niveles (clic derecho → alerta).

### Fase 3 · Bots fuera de la navegación y del producto
1. Un solo pase sobre las 10 barras superiores y la portada: fuera **Bots**, entra **List Your Token** (apunta a la página de la Fase 4; mientras no exista, al Swap con `?abrir=listar`).
2. `movil.js`: fuera pestañas y acciones de bots (`operar`, `activos`, `disclaimer-bots`); se mantienen Liquidity, Muros, Niveles, Market, Tools, Perfil, Alertas.
3. `perfil.js`: "Mis rejillas" pasa a solo lectura (ver y cerrar), después desaparece con la limpieza.
4. `transparency` y `contracts-data.js`: GridBot y sus librerías al apartado "Retirados", con la dirección y el enlace a BscScan (siguen verificados).
5. `app.html`: redirector según 3.4.
6. Textos del asistente, Academy y tutorial.
7. Verificación: recorrido Playwright por las 10 páginas comprobando que ninguna barra enlaza a `/modules/bots/bots` y que todos los enlaces responden.

### Fase 4 · List Your Token como sección propia
1. Nueva página `modules/listing/listing.html` con la misma barra superior, fondo propio y el mismo lenguaje visual que Launchpad; reutiliza `listing.js`, `mercado.js`, `firebase-logos.js`, `aviso.js` (copias selladas, como hace cada módulo).
2. Swap: el botón "List your token" pasa a enlazar la nueva página; se quita el panel lateral y el deep link `?abrir=listar` redirige.
3. `movil.js` caso `addtoken` → nueva página. Portada: botón junto a Launchpad.
4. Verificación: listar un token en testnet/demo desde la nueva página y comprobar que aparece en el Swap con la etiqueta "Community listing".

### Limpieza (cuando venza la ventana de retiro)
- Borrar `modules/bots/`, `assets/js/movil/operar.js`, `activos.js`, `disclaimer-bots.js`, la UI de bots de `gridbot-ui.js` y las rutas de rejilla de `orden.js`. `gridbot.js` se queda como biblioteca (o se reduce a `fmt`, `fmtBNB`, `precioGasWei`, `infoToken` y direcciones).
- Actualizar `DO-NOT-BREAK-MAP.md`, `CLAUDE.md` §0 y `README`.
- Quitar `modules/bots/bots` del `sitemap`/canonical y dejar una redirección a la portada para los enlaces externos.

---

## 5. Lo que NO se toca
- `assets/js/liquidity.js` (mapa aprobado), salvo el cursor de la Fase 0.
- Direcciones de contratos en producción. Nada se "elimina" de la cadena.
- `assets/css/styles.css` (define `--gold` y tipografías), `wallet.js`, arranque de `gridbot-ui.js` mientras `app.html` siga sirviendo de redirector.
- Swap, Launchpad, Terminal, Shield, P2P, Staking, Academia: solo cambia su barra superior.

---

## 6. Estado
- [x] Decisiones 3.1 a 3.4: A (TP/SL como alertas), 30 días, pausa solo si no bloquea el cierre (verificado: no lo bloquea), app.html redirige a la portada.
- [x] Fase 0 (12-12-2026): cursor manita en Liquidity; alertas de Spot persistentes.
- [x] Fase 1 (12-12-2026): modules/bots en modo retiro (sin crear, sin recargar gas; cerrar y retirar sí); candado en crearRejilla. Pendiente del owner: setPausado(true) en Remix y apagar el keeper de bots en Cloudflare.
- [x] Fase 2 (12-12-2026): Spot solo Market (sin Limit, sin keeper, TP/SL y trailing como alertas, órdenes límite viejas solo para cancelar); ficha "Set position" solo Market en Spot y en todas las herramientas de Análisis; Operar móvil solo Market.
- [x] Fase 3 (12-12-2026): Bots fuera de las 10 barras, portada, lista de Análisis, móvil (inicio, menú, buscador, Operar), disclaimer de bots fuera de movil.html y app.html; GridBot y sus librerías en "Retired contracts" en transparency; app.html sin parámetros redirige a la portada. La página /modules/bots/bots sigue existiendo SIN enlaces (solo URL directa) como ventana de retiro hasta el 12-01-2027.
- [x] Fase 4 (12-12-2026): /modules/listing/listing con el fondo y las partículas de la antigua sección Bots, misma barra, reutilizando listing.js, mercado.js, wallet y aviso del módulo Swap; Swap, móvil y portada enlazan ahí.
- [x] Fase 5 (12-12-2026): auditoría del contrato GridBot: **es el motor del Swap** (Swap, Tools y colector de polvo ejecutan `swap()` en él): NO se pausa y NO se retira; en transparency pasa a llamarse SwapEngine y solo se retiran CashOutLib, AcumLib y DcaLib; anillo del cerebro sin huecos. Iluminación de la barra también en hover (todas las copias de la cinta). Textos sin bots (portada, meta, Tools, formulario de Análisis, asistente Jesús con respuesta de retiro). Disclaimer de Análisis con el párrafo de operar a mercado por el contrato de Spot. Set position de Análisis abre ON CHAIN por SpotDF (USDT o BNB según la wallet) y avisa "Spot › Positions" con botón y "Don't show again". Spot: pestaña "Price alerts" (lista de alertas de todas las monedas, con quitar; límites viejas solo cancelar). Order Block: 3 reintentos con tope creciente y botón Retry en inglés.
- [x] Fase 6 (12-12-2026): auditoría de las 12 herramientas de Análisis. Hallazgos: el CATÁLOGO ya era único (`niveles/config.js`, 98 pares con EUR, GBP y oro) pero cada herramienta tenía su propio selector (8 variantes distintas: sin filtro, sin grupos, letras en vez de logos, "Filter…"/"Search symbol", Catalyst sin buscador, Order Block con una caja de texto). Solución: `assets/js/niveles/selector-pares.js`, copia exacta del selector de Liquidity Pools (buscador, "Only the ones I can trade", grupos Crypto/Forex/Commodities, logos), usado por VWAP Pro, Reaction Zones, Trading Demo, Multichart, Footprint Pro, Catalyst (solo el de cripto), Prediction, Cycles y Order Block. Liquidity, Heat Pools y Smart Pools ya eran idénticos y no se tocan. Bug corregido en los tres: BTC salía como "analysis only" porque el contrato es BTCB. Liquidez: Spot NO filtraba su lista (ofrecía las 95 cripto del catálogo; solo 24 tienen contrato en BSC) y la guardia de precio permitía 15% de desviación al abrir y 12% al cerrar (hasta 30% ida y vuelta: el caso de los $9 que volvieron como $4). Ahora: lista de Spot (web y móvil) solo con las 24 operables, guardia al 5% en apertura y cierre, y las tarjetas de Order Block solo con esas monedas ordenadas por volumen real.
- [x] Fase 7 (12-12-2026): dos bugs de Análisis.
  **1) Gráficas de EUR/GBP/oro rotas.** Causa raíz verificada contra Binance (nuestra única fuente, regla 4): GBP (GBPUSDT) está SUSPENDIDO (estado `BREAK`), el oro (PAXGUSDT) es casi plano en 5m (rango ~0.02%, inanalizable), y el eje usaba 2 decimales y colapsaba EUR (~1.08) en "1.08". Investigada una fuente real gratis (biquote.io: 5m OHLC, sin clave, 15.000 req/min, CORS; pero SIN reputación independiente, con endpoints que bloquean lectores automáticos -no se pudo verificar en vivo-, y forex/oro cierran fines de semana): no se integra por riesgo en una plataforma que maneja dinero. Decisión del usuario: dejar **solo EUR** (Binance, que sí se mueve 24/7 por ser par de exchange) y **quitar GBP y oro** del catálogo (`niveles/config.js`); desaparecen de todas las herramientas de forma consistente. Precisión del eje adaptativa [1,10)→4 decimales en VWAP Pro (`precioFmt`+`fmtP`+`priceFormatter`), Catalyst (`precisionDe`, sin tocar las acciones >$10), Multichart (`priceFormatter`+`priceFormat` por instrumento) y Cycles.
  **2) Menú "Indicators" pegado entre secciones.** Causa raíz: Catalyst añadía `#cat-indmenu` a `document.body` (no a su overlay); al dar Back quedaba huérfano y se veía sobre la siguiente sección. Arreglo de raíz: el menú va dentro de `cat-overlay` (muere con la herramienta). Arreglo general ("para todos"): barrido central en `analisis.js` `abrirTool` que al cerrar CUALQUIER herramienta elimina del body todo lo que la herramienta dejó huérfano. Verificado con Playwright: Catalyst→menú→Back→Multichart = sin menú.
  **3) Lentitud al abrir.** Auditado: el teardown es limpio en todas las herramientas (cada `cerrar()` cierra su WebSocket, limpia intervalos/RAF/listeners), así que NO hay fuga acumulada. La lentitud es coste inherente de primera carga (módulo grande + librería de gráficas ~196K + hasta 1000 velas + WS). Mitigación segura: **prefetch** del módulo al abrir la ficha del servicio (import en segundo plano mientras el usuario lee), sin tocar el despachador de apertura.
  Bug de cache encontrado y corregido: `portada.js` importaba `analisis.js?v=349` (viejo) con `document.baseURI`, patrón que la cascada no detecta; abrir Análisis desde la portada cargaba código viejo. Subido a 355.

  Pendientes de esta fase:
  - **Fuente real de forex/oro (biquote.io u otra):** verificar en vivo desde una IP de EE. UU. (datos reales, latencia, fiabilidad) y, si cumple, integrarla con un adaptador por herramienta y un fallback que desactive el instrumento si la fuente falla (sin afectar a la cripto). Recordar: forex/oro cierran fines de semana.
  - **Config móvil:** `assets/js/movil/niveles/config.js` es un archivo aparte; si el móvil muestra forex/oro, aplicar el mismo criterio.
  - **Cascada:** `cascada.py` no detecta `import(new URL('…', document.baseURI))`; revisar manualmente esos imports al cambiar un módulo (hoy solo `portada.js → analisis.js`).
  - **Precisión EUR en canvas:** Reaction Zones y Prediction usan 3 decimales en [1,100) (EUR "1.083", aceptable); subir a 4 si se quiere el pip exacto.
- [x] Fase 8 (12-12-2026): Catalyst · Trend Shift (estrategias 1 y 2). El usuario reportaba desde hace mucho que la línea de tendencia automática se proyecta POR EN MEDIO de las velas (no bordea como dicta la estrategia) y que la detección y el analista no sirven.
  **Causa raíz 1 (línea a través de las velas):** en acciones la línea final la daba `lineaPorPivotes`, que ADMITE hasta ~20% de pivotes del lado equivocado y quedaba marcada `_bordeada`, con lo que se SALTABA el anti-cruce `bordear`. Arreglo: en acciones se borda SIEMPRE la línea final; y `bordear` ahora desplaza el intercepto considerando solo desde el primer pivote de la línea (no la arrastran las velas anteriores). No cambia la pendiente ni el trazo: solo reposiciona para que nunca cruce (resistencia por encima de los máximos, soporte por debajo de los mínimos). Verificado: soporte sintético pasaba de 3 cruces a 0.
  **Causa raíz 2 (detecta el pasado / línea lejos del precio):** `relevante()` (re-ancla la MISMA dirección a una ventana reciente si la línea cae lejos del precio) estaba definida y documentada pero NO importada ni llamada en acciones. Cableada (conservadora: si no hay nada reciente cerca, deja la línea como estaba).
  **Analista (mensajeAcciones):** ya leía el estado real (S1.fase) y es decisivo (lado CALL/PUT, nivel gatillo, invalidación, %). Su "inutilidad" era CONSECUENCIA de la línea rota: con la línea mal puesta, la fase (ruptura = el precio rompe la línea) disparaba mal o se atascaba en "sin entrada". Al bordear bien, la fase y el analista se vuelven precisos (verificado en Catalyst: "Trend Shift · CALL LONG · up turn forming", nivel gatillo y invalidación concretos, sin errores).
  No se tocó el DIBUJO de la línea ni el vocabulario de acciones (CALL/PUT, short/long), como pidió el usuario. Archivos: `deteccion.js` (bordear por tramo), `estrategia1.js` (bordear siempre + relevante).
  Pendiente de confirmar por el usuario sobre datos reales: que en AAPL/TSLA la línea ya bordee y la dirección del setup sea la correcta (no verificable a fondo con datos sintéticos).
- [x] Fase 9 (12-12-2026): Catalyst · detección de tendencia (cripto, acciones) y EUR en baja temporalidad.
  **Detección reescrita (cripto Y acciones):** ahora la línea sale SOLO de pivotes de swing REALES, apoyada en **2-3 puntos repartidos** (el usuario pedía 2-3 mínimo; antes salía "de un solo punto"). Si no hay 2-3 pivotes que la sostengan, NO se dibuja línea (mejor sin línea que una falsa). Cambios: `lineaPorPivotes` (deteccion.js y linea-cripto.js) baja el mínimo de 3 a 2 toques y rechaza líneas casi planas/laterales (recorrido < ~1.2 ATR o 0.35% del precio). En `estrategia1.js` se quitaron los fallbacks que generaban la basura: el anclaje a un punto (`anclarAtras`) y la regresión por el medio; y se **borda SIEMPRE** en los dos mercados (antes cripto nunca se bordeaba porque su línea venía `_bordeada` y se saltaba el anti-cruce). En `linea-cripto.js` el fallback `anclarAtrasC` ahora devuelve null. Verificado con datos sintéticos: tendencia -> línea de 2-7 pivotes, 0 cruces, dirección correcta; lateral/plano -> sin línea.
  **Bug de cache encontrado:** `deteccion.js` se importaba con versiones distintas (v=3 en linea-cripto/trend-plus, v=5 en estrategia1): la cascada bumpeaba cada importador por separado, creando instancias distintas del módulo, por eso los arreglos de deteccion NO llegaban a cripto. Normalizado a una sola versión (v=6) en los tres importadores.
  **EUR en 1m/3m/5m:** datos reales verificados = línea plana con ruido de 1 tick (13 de 15 velas con cuerpo cero); el auto-escalado lo magnifica en "código de barras". No hay render que arregle datos planos. Solución: para forex/oro (grupo divisa/materia) Catalyst ya NO ofrece 1m/3m/5m; 15m es el mínimo (y al elegir EUR estando en sub-15m, salta a 15m). Verificado: con cripto el menú tiene 1m/3m/5m; con EUR solo 15m+.
  Pendiente de confirmar por el usuario sobre datos reales: que en AAPL/TSLA/QQQ/SOL la línea ya se apoye en 2-3 puntos y no cruce, y que EUR a 15m+ se vea bien.
- [ ] NUEVO · Sección GRATIS de análisis técnico (aplazada hasta terminar Catalyst): nueva tarjeta en Análisis con etiqueta "Free" (tornasol) junto a las Premium, acceso libre 24/7, para análisis técnico manual estilo TradingView (clon visual en lo posible). Modelo de cobro del resto: entrar a Análisis es gratis; al pulsar Open de un servicio de pago sin plan activo, sale $12/mes o $100/año; un pago en CUALQUIER servicio libera TODA la sección (requiere el contrato nuevo).
- [ ] Limpieza (al vencer la ventana): borrar modules/bots, UI de bots de gridbot-ui.js, operar/activos de bots en móvil, "Mis rejillas" de perfil.js, textos del asistente y Academy, imágenes de bots del hero de la portada; actualizar DO-NOT-BREAK-MAP y CLAUDE.md.
