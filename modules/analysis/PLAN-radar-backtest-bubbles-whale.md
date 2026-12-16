# Plan de acción · 4 servicios nuevos de Análisis (dic 2026)

Orden acordado: **1 Radar → 2 Backtest Lab → 3 Bubbles → 4 Whale Radar**. Cada uno completo en una entrega,
el usuario revisa y reporta, se corrige, y solo entonces se pasa al siguiente.

## Reglas estrictas (valen para los cuatro)

1. **Uniformidad total: se reutiliza, no se reinventa.** Todo lo que ya existe y está aprobado se importa tal cual:
   - Selector universal de monedas con logos: `assets/js/niveles/selector-pares.js` (`abrirSelectorPares`, `pintarLogoPar`, `parDe`) y el catálogo `assets/js/niveles/config.js` (`PARES`).
   - Barra de herramientas de dibujo con su papelera: `assets/js/niveles/barra.js` (`montarBarra`). Cruceta: `niveles/cruceta.js`.
   - Capa de indicadores: `modules/indicadores/capa.js`. Barra de ajustes de indicador: `modules/indicadores/ui.js`.
   - **Velas en stream** exactamente como Footprint Pro / S Trend Bot: `streamVelas` de `modules/trading-demo/datos.js` + velas sin huecos (`conectarVelas`) + vela viva por `update`. Historial paginado de Binance Spot solo por el espejo (regla 4 de CLAUDE.md).
   - Marca de agua abajo a la izquierda (`assets/img/cco-full.webp`), avatar del analista, paleta (fondo `#05070a`, dorado `#E8B84B` / `#C9A84B`, bordes `#2b3139`, verdes `#2ee86a` / `#01fe0a`, rojo `#ff5b6e` / `#ff0000`), tipografías Saira Condensed + IBM Plex Mono, botones `.xx-ico` de 34 px, menús de temporalidad, disclaimer con la misma dinámica (`*_disc_ok`), campana (permiso + chime + toast), export con cabecera y marca.
   - Operar en Spot: menú de clic derecho de `assets/js/orden.js` (`conectar`, `pintar`, `clicCancelar`).
   - Núcleo del sistema S Trend Bot: `modules/strendbot/estrategia.js` exporta `evaluarVelas`, `estadoDe`, `referenciaDe`, `escalonadas`, `fmt`. Ningún servicio recalcula el sistema por su cuenta.
2. **Shell de referencia:** `modules/strendbot/strendbot.js` (clon aprobado de Sweep). Cualquier pantalla con gráfica nace de ahí con su prefijo propio; cualquier pantalla sin gráfica (Radar, Bubbles) usa los mismos componentes de la barra superior y la misma hoja de estilos de base.
3. **Datos:** solo Binance Spot (espejo `data-api.binance.vision`, el shim reescribe) y RPC de BSC para lo on-chain. Nunca los proveedores de divisas/acciones. Peso de API vigilado: `ticker/24hr` completo = 80; `klines` ≤500 = 2, 1000 = 5. Escaneos con cola (concurrencia 4) y pausa; nunca ráfagas.
4. **Carga en dos fases** (aprobada en S Trend Bot): lo primero visible en una sola petición; el resto en paralelo; motivo del fallo en pantalla; reintentos; aviso "Loading…" mientras llega. Autoescalado y vista se reponen en cada carga.
5. **Idioma:** inglés por defecto; botón ES/EN donde haya analista o texto largo.
6. **Verificación antes de entregar:** `node --check`, Playwright con datos simulados (klines paginadas, 429, red lenta, WebSocket simulado), capturas revisadas, cero errores de consola. Cache busting encadenado hasta `index.html`.
7. **Tarjeta en Análisis:** entrada en `modules/analysis/analisis.js` (tarjeta + preload + dispatch) con imagen `assets/img/serv-<id>.webp` (1366×750). Nombre de archivo se informa al usuario para que suba la definitiva.

## 1 · Radar (escáner del mercado con nuestros sistemas)

- **Qué:** vigila los pares USDT de Binance Spot (Top 50 / Top 100 / Todos, por volumen de 24 h; fuera tokens apalancados y estables) y aplica S Trend Bot en la temporalidad elegida (45m a 1D). Columnas: moneda (logo), precio, 24 h, sesgo (desde cuándo), estado (BUY/SELL nueva · zona premium · rechazo · retroceso cerca · esperando), distancia al umbral de reacción, ancho de la franja, objetivo 1:X, mini gráfica.
- **Interacción:** filtros por estado, buscador, orden por columna, cuenta regresiva del próximo escaneo, campana (avisa de BUY/SELL nuevas detectadas al escanear), ayuda (?), export (ficha PNG con las filas visibles), un toque en la fila abre la moneda en **S Trend Bot** en esa temporalidad.
- **Archivos:** `modules/radar/radar.js` (+ `abrirSTrendBot({ par, tf })` en strendbot.js para abrir con moneda y TF).

## 2 · Backtest Lab (S Trend Bot)

- Recorre el historial (hasta 4000 velas) aplicando las reglas exactas: señales a dos velas, plan base, entradas de reacción con stop sobre el amarillo y objetivo por tamaño. Curva de capital, aciertos, rachas, lista de operaciones pintadas sobre la gráfica (shell de S Trend Bot), ficha exportable.

## 3 · Bubbles

- Mapa de burbujas (tamaño = volumen 24 h, color = variación) con la capa propia: borde amarillo/rojo según sesgo S Trend Bot y anillo en zona premium. Reutiliza el escáner del Radar. Un toque abre la moneda.

## 4 · Whale Radar (BSC)

- Escucha por RPC (`bsc-dataseed`, `publicnode`, `ankr`): transferencias grandes de BNB/USDT/USDC/tokens del catálogo, flujos hacia/desde wallets de exchanges conocidas, pools nuevos en PancakeSwap, wallets que acumulan. Enlace a BscScan, "Vigilar wallet" con alerta en la campana.
