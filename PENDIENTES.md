# PENDIENTES (DecFreedom) — anotado el 28 dic 2026

> Lista viva de cosas que quedaron pendientes al cerrar otras tareas. Cuando una se haga, se borra de aquí
> y se documenta donde corresponda.

## Staking v2 (ya actualizado el 28 dic 2026, proxy 0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4)
- [x] Upgrade a v2 ejecutado y verificado en cadena (impl 0x51f3db45997f2f9388b8a2b0aed2206d50812198).
- [x] `setContabilidad` y `setOwners` hechos. owner1 = owner2 = wallet admin **a propósito** (el segundo owner
      no ha facilitado su wallet). Cuando la facilite: `setOwners(owner1, walletOwner2)` desde la wallet admin.
- [x] Contratos autorizados para depositar comisiones: Launchpad, Terminal, MercadoTokens, FeatureTokens.
- [ ] **Shield (WalletShield)** envía su 10 % al staking como BNB simple (`_enviarBNB(staking, aStk)`), no con
      `depositarRecompensaBNB`. Ese BNB llega al contrato pero NO entra en el fondo mensual de los participantes
      (queda como saldo rescatable por el admin). Para que alimente el fondo: upgrade de Shield cambiando el envío
      por `IStaking(staking).depositarRecompensaBNB{value: aStk}(10000)` y autorizar el proxy de Shield
      (0x24E34b95dBd7786b0d11E00e7FA256A8763B6D05) en el staking con `autorizarContrato(addr, true)`.
- [ ] AnalisisPagos no se conecta al staking por diseño (solo reporta a Contabilidad). Revisar si debe aportar.

## Senales v2 (desplegado el 28 dic 2026, proxy 0x74a12c374f9bc02f79db053e4e47de54c42d1092, owner 0x97e0…CA7d)
- [x] Owner autorizó el proxy en Staking y Contabilidad (28 dic); verificado desde ambos lados y con simulación real.
- [x] Código verificado en BscScan (impl y proxy). Falta solo marcar "Is this a proxy" en BscScan para que muestre *Read/Write as Proxy* (opcional; también se opera desde Remix *At Address*).
- [x] Front de Signals conectado al proxy (28 dic): licencia $22/semestre con formulario y pago real (BNB/USDT), Mis precios
      on-chain, planes de traders con licencia (suscribir/comprarSenal), tieneAcceso, referidos `?ref=` + enlace en el panel.
      Transparencia con Signals. **Analistas de la casa GRATIS por ahora** (puedeVer = casa) hasta que el dueño diga "cobrar".
- [x] Publicación de señales de traders con licencia (28 dic): worker `decfreedom-senales` (Cloudflare + KV, `workers/senales/`)
      desplegado por la API; el trader firma cada señal (gratis), el lector que pagó firma UNA vez cada 30 días; puntuación
      automática cada 5 min; front en `assets/js/signals/nube.js`. Probado de extremo a extremo (31/31). **Pendiente del dueño:**
      abrir `https://decfreedom-senales.yamicelanvivesqui.workers.dev/` en el navegador y confirmar que responde `{"ok":true…}`
      (desde el entorno de Claude no se puede llegar a ese dominio). Opcional: dominio propio `senales.decfreedom.com`.
- [ ] Interfaz de Signals: el dueño prefiere la estética y la dinámica de Confidential Signals (sin firmas por señal); rehacer
      Signals (señales, track record, publish, follow) con esa interfaz en una fase propia.
- [ ] Los analistas de la casa aún no son eficientes (motor de señales): mejorar antes de abrir el cobro al público.

## Confidential Signals (hackathon, repo CyberSecureAID/decfreedom-confidential-signals)
- [ ] Wallet del usuario (0x3E8186Af31B266bc29080f75A0e602cBD481A294) debe llamar `acceptOwnership` en:
      testnet v3 `0x2420bf707c22bfbe7f962c13c24fa70ab0ae36f1` y mainnet (pausado) `0xf27ddc3676421ddc776212a9b2182bd2c511a2d9`.
- [ ] Al terminar el hackathon: rotar/borrar la clave de API de Goldsky; la wallet de despliegue
      0x4b38ab60f87184bedcdeae098555e13674632b44 conserva ~0,0095 BNB reales (devolver o gastar en verificación).
- [ ] Integración futura en DecFreedom: redesplegar el contrato con el token confidencial de producción y los feeds
      de mainnet; pedir clave de relayer de mainnet a Zama; cuotas del protocolo en ZAMA.

## Alertas/alarmas de Signals (pendiente, 28 dic)
Que el aviso de nueva señal funcione impecable a nivel de navegador: permiso de notificaciones bien pedido, sonido, que dispare aunque la pestaña esté en segundo plano (Notification API + posible Service Worker/Push), y que no se pierda ninguna señal nueva de los analistas que el usuario sigue.

## Idea: "Prueba tu estrategia" (servicio de pago en Signals) — pendiente, 28 dic
Panel simple e intuitivo para que CUALQUIER usuario arme su estrategia (MA20/MA200 y cruce, RSI, CCI, condiciones
sencillas en 15m, etc.), pulse "Pagar", y el sistema corra un backtest REAL de 6 meses con una animación de carga
dramática y le diga si su estrategia es rentable. Todo testeable, nada ficticio ni placeholder. Sería otro servicio
de pago dentro de Signals (o una pestaña arriba, al lado de Signals). Si se hace: bajar/mover la campanita superior
y recortar la barra de búsqueda (es muy ancha) para ganar espacio. NO hacer ahora, solo anotado.

## BUG (global, grave) — Fibonacci bloqueado en Análisis y Spot — 28 dic
REGRESIÓN: un problema ya resuelto volvió. Al proyectar un Fibonacci de A a B, en cuanto se toca fuera de la gráfica
queda BLOQUEADO: no se puede volver a seleccionar, el cursor no se vuelve manita dentro de su zona, y no se puede
eliminar, mover ni cambiar su longitud. Afecta a TODA la sección de Análisis y a Spot. El que el usuario quiere
pulir es el "dual entry" (dos zonas de entrada, un solo stop, parcial al 50% del take profit). ARREGLAR a nivel global.

## BUG — Catalyst "Trend Shift" detecta mal la tendencia — 28 dic
La estrategia Trend Shift de Catalyst parte la gráfica a la mitad / detecta fatal la tendencia. Revisar y arreglar.

## Objetivo de los analistas (criterio firme del usuario, 28 dic)
NO reducir señales. Cada analista debe publicar AL MENOS ~4 señales/semana (idealmente ~1/día), y ser rentable y
verificable a 6 meses. Enfoque: determinar la tendencia con robustez y operar A FAVOR de ella (2-3 limit orders en
la dirección predominante, RR ~1:2, stop ni muy corto ni muy largo para que la operación resuelva). Nada de cazar
reversiones ni puntos de entrada "adivinados". Validar SIEMPRE con backtest real de 6 meses antes de poner en vivo.
