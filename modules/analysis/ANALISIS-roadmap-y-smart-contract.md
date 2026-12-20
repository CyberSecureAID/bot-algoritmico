
## Nota del usuario (15 dic 2026) · suscripción de Análisis: días restantes, renovar y acumulación

Para el smart contract que administrará la sección de Análisis (cobro mensual/anual, usuarios gratis, etc.):

- En la esquina superior derecha de Análisis hoy se muestra la wallet conectada (últimos 4 caracteres) y su denominación (ej. "owner"). Con el contrato, al lado de la wallet debe mostrarse **el tiempo restante de la suscripción** (días que faltan para vencer) y un **botón "Renovar"** para pagar antes del vencimiento.
- **Acumulación de días (obligatoria):** al pagar, los días de gracia que aún no se consumieron se SUMAN a los días comprados.
  - Ejemplo: plan de 30 días ($12/mes) que vence en 5 días; si paga hoy, queda con 30 + 5 = **35 días**.
  - Ejemplo: paga de nuevo a mitad de mes (le quedan 15): 30 + 15 = **45 días**.
  - Es decir, `nuevoVencimiento = max(ahora, vencimientoActual) + diasComprados`. Nunca se pierden días pagados.
- Lo mismo aplica al plan anual (se suma al tiempo restante).

## Nota del usuario (19 dic 2026) · MetaTrader 5 y bots: APARCADO, pero SÍ se quiere hacer

El usuario pidió guardarlo "en memoria" (la memoria de la cuenta está apagada, por eso queda aquí). Contexto: no hay VPS, ni Cloudflare, ni keeper, y se quiere ganar dinero ofreciendo bots sin perder la identidad de DecFreedom. Lo acordado como plan, para retomarlo DESPUÉS de terminar la sección de Análisis:

1. **Bots que corren en la máquina del usuario**, no en nuestros servidores (cero infraestructura). Se **venden o licencian en DecFreedom, cobrando en BNB** (on-chain, no custodial, como todo lo demás).
2. **Licencia atada al comprador**: al número de cuenta de MT5 o a su wallet. Así una copia no sirve a otra persona.
3. **Camino MT5 (Expert Advisor)**: el más fuerte contra la piratería (EA compilado `.ex5` con comprobación de cuenta). Entrega manual al principio (el usuario paga en BNB en DecFreedom, se le envía el EA ligado a su cuenta); automatizar después.
4. **Alternativa cripto local**: bot que corre en el PC del usuario contra Binance/BSC, con **comprobación de licencia on-chain** (el bot lee el contrato por RPC; sin backend).
5. **Suscripción on-chain de Análisis** (la de arriba, 15 dic): activarla primero. El front solo lee el contrato por RPC, sin servidor.

Reglas que no cambian: nada custodial, ningún secreto en el repo ni en el front, datos de mercado solo por el espejo de Binance (regla 4 de CLAUDE.md).

## Nota del usuario (20 dic 2026) · Contrato de suscripción de Análisis: precios, "paga una y usa todas", referidos y lista blanca

Esta es la lógica completa del contrato que cobrará la sección de Análisis. NO se despliega todavía (faltan wallets de la lista blanca, ver punto 5). Queda documentado para montarlo cuando sea el momento.

### 1. Qué es gratis y qué se cobra

- **Lo único gratis de toda la sección es Chart.** Es análisis técnico libre para quien quiera, no pasa por ningún contrato (ni el de spot ni el de suscripción). En el catálogo ya está marcado como `free` y abre directo.
- **Todo lo demás es de pago**: Sweep Reversal, S Trend Bot, Confluence, Catalyst, Footprint Pro, Reaction Zones, Prediction, Smart Pools, Heat Pools, Liquidity Pools, Order Block Liquidity, Multichart, Trading Demo, VWAP Pro, Radar, Cycles y cualquier servicio nuevo.
- Los **bots de apoyo** de cada sección (el analista del VWAP, los de Smart Pools, el de Footprint, etc.) NO son un producto aparte ni son gratis: vienen incluidos en la sección por la que el usuario ya paga.

### 2. "Paga una, usa todas" (la clave del valor)

- Al tocar cualquier servicio de pago, sale la **ventana de cobro**.
- Pagar desde CUALQUIER servicio **desbloquea TODA la sección de Análisis** por el periodo, no solo ese servicio.
- Ejemplo: Pepito entra, toca Footprint Pro, paga. Cuando luego entre a Trading Demo o a cualquier otro, **ya no le sale el cobro**, porque ya pagó por toda la sección.
- Planes: **12 USD al mes** o **100 USD al año**, siempre por toda la sección.
- Arriba a la derecha, donde hoy sale la wallet y su rol (ej. "owner"), a un usuario normal debe salirle **los días que le quedan de suscripción** y un botón **Renovar** (ver nota del 15 dic). Los días no consumidos se SUMAN al renovar (ver nota del 15 dic).

### 3. Reparto del dinero (owners y referidos)

Hay dos owners; el dinero base se divide 50/50 entre los dos. El margen por encima de los 10 USD cerrados es lo que financia la dinámica de referidos.

| Plan | Sin referido | Con referido |
|---|---|---|
| Mensual (12 USD) | owner1 6 USD · owner2 6 USD | owner1 5 USD · owner2 5 USD · **referidor 2 USD** |
| Anual (100 USD) | owner1 50 USD · owner2 50 USD *(asumido por analogía, confirmar)* | owner1 40 USD · owner2 40 USD · **referidor 20 USD** |

> **DECISIÓN PENDIENTE (dinero, no la invento):** sobre el plan anual dijiste primero que el referidor gane **10 USD** (quedando 45/45) y después **20 USD** (quedando 40/40). Dejé escrito **20 USD (40/40)** por ser lo último que dijiste. Confírmame cuál va.

El referidor cobra su parte **en cada renovación** de sus referidos: 2 USD cada vez que un referido renueva el mes, y la parte anual cada vez que renueve el año.

### 4. Cómo funcionan los referidos

- Cada persona tiene su **propio enlace de referido**, generado con **su propia wallet**, sobre el dominio oficial **decfreedom.com**.
- **Cualquiera puede referir**, no hace falta ser suscriptor de pago (lo dejamos abierto a propósito).
- Cuando alguien entra por el enlace de X, el contrato **deja registrada esa wallet como referida de X de forma permanente**.
- Cada vez que esa wallet referida paga o renueva, la parte del referidor va **directa a la wallet del referidor**, dentro del mismo pago que el usuario ya firma (igual criterio que la comisión de apertura del spot: no crea multifirma).

### 5. Seguridad del referido (anti trampa)

Esto hay que blindarlo para que ningún "listo" meta su wallet y se lleve el dinero de otros:

- El referidor de una wallet se **fija la primera vez** que entra y **no se puede sobreescribir** después.
- **Prohibido auto referirse** (la wallet que paga no puede ser su propio referidor).
- El reparto lo decide **el contrato**, nunca un parámetro que mande el front; el front no puede inyectar la wallet que cobra.
- El enlace solo ata una wallet referida a una referidora; no mueve fondos por sí mismo.

### 6. Lista blanca (colaboradores)

- Wallets que usan toda la sección **sin pagar** (equipo que revisa la plataforma). Detalle y código: **`modules/ANALISIS-colaboradores-acceso-gratis.md`**.
- Falta por añadir 2 o 3 wallets (la del owner y alguna más). **Por eso el contrato no se despliega aún.**

### 7. Conexiones del contrato

- **SÍ** se conecta a **Contabilidad**. **NO** se conecta a staking.
- No custodial, ningún secreto en el repo ni en el front, firma byte a byte, datos de mercado solo por el espejo de Binance (reglas de CLAUDE.md). El front solo lee el contrato por RPC, sin servidor.

### 8. Cambios de interfaz que trae esto (pendientes, para hacer de a uno)

1. **Chart**: quitarle la etiqueta "Premium" y dejarlo marcado como **"free"** (mover el "free" arriba a la derecha, junto a donde estaba). Es el único gratis.
2. **Ventana de cobro** (`modules/analysis/analisis-pro.js`):
   - (a) Los **botones de plan** tienen que ser cliqueables; hoy no lo son.
   - (b) El texto debe dejar MUY claro que pagar **desbloquea toda la sección**, no solo ese servicio.
   - (c) 12 USD = toda la sección un mes; 100 USD = toda la sección un año.
3. **Botón "Colaboración"** (arriba a la izquierda, `abrirColaboracion` en `analisis.js`): renombrar a **"Referidos"** (mismo tamaño, texto interno más pequeño, se puede dejar el icono de dos personas), **quitar la foto/correo** que sale al tocar, y al tocar mostrar **cuánto gana el usuario** (2 USD al mes por cada referido en cada renovación, 20 USD por cada referido que pague el plan anual) y su enlace de referido.
4. **Arriba a la derecha**: para un usuario normal, los **días restantes** de suscripción y el botón Renovar (nota 15 dic).

### 9. Estado

- Contrato **sin desplegar** (faltan wallets de la lista blanca).
- Pendiente de definir el **servicio estrella** antes de cerrar la sección.
