# AnalisisPagos · contrato de suscripción de la sección Análisis

Contrato: `AnalisisPagos.sol` (fuente con imports npm) y `AnalisisPagos_remix.sol` (el MISMO en un solo archivo para Remix; compila al mismo bytecode, verificado con `pruebas/cmpA.js`).

## Qué hace

- Cobra la suscripción de TODA la sección Análisis en BNB: **mensual 12 USD (30 días)** y **anual 100 USD (365 días)**, al cambio del OraculoPrecios. Precios editables por el owner (`setPrecio`).
- **Paga una, usa todas:** `tieneAcceso(wallet)` es la única pregunta que hace el front. Si es `true`, la ventana de cobro NO sale en ninguna herramienta.
- **Acumula días:** renovar antes de vencer suma los días que quedaban (`expira = max(ahora, expira) + días`).
- **Múltiplos:** cada múltiplo del precio compra otro periodo (200 USD anual = 2 años; 24 USD mensual = 60 días). Solo se devuelve el pico. Tope 10 periodos por transacción.
- **Lista blanca:** 11 wallets quemadas en el código (acceso gratis de por vida, no se pueden quitar) + las que el owner agregue con `setColaborador(wallet, true)` o `setColaboradores([..], true)`.
- **Referidos:** se fijan una vez, sin auto-referido, el contrato decide el reparto. El referidor cobra **20 %** de cada pago de sus referidos (ajustable 0..30 % con `setRefBps`). El resto va 50/50 a owner1 y owner2. Sin referidor, todo a los owners.
- **Owners:** dos destinos, cambio en dos pasos (`proponerOwner1/2` + `aceptarOwner1/2`). Owners y colaboradores no pagan.
- **Contabilidad:** reporta cada cobro (clave `keccak256("analisis")`). No se conecta a staking.
- **Proxy UUPS (OpenZeppelin 5), upgrade por el owner SIN espera.** Storage desde el slot 0 (ERC-7201), `__gap[40]` para el futuro.

## Pruebas (obligatorio antes de desplegar o de cualquier upgrade)

```bash
mkdir /tmp/solbuild && cd /tmp/solbuild && npm init -y
npm i solc@0.8.24 @openzeppelin/contracts@5.0.2 @openzeppelin/contracts-upgradeable@5.0.2 \
  @ethereumjs/vm@8 @ethereumjs/util@9 @ethereumjs/tx@5 @ethereumjs/common@4 @ethereumjs/evm@3 ethers@6
cp <repo>/contracts/analisis/AnalisisPagos.sol . && cp <repo>/contracts/analisis/pruebas/* .
node compileA.js && node testA.mjs     # debe terminar en "TODO OK" (64 comprobaciones)
node flattenA.js && node cmpA.js       # regenera el plano para Remix y comprueba bytecode idéntico
```

## Despliegue en Remix (igual que Spot)

1. Compilador **0.8.24**, optimizer **ON, runs = 1**, EVM **shanghai**. Pegar `AnalisisPagos_remix.sol`.
2. Deploy de `AnalisisPagos` con **"Deploy with Proxy" MARCADO** (UUPS) y rellenar `initialize`:
   - `_owner1`: wallet del owner 1
   - `_owner2`: wallet del owner 2 (hoy puede ser la misma)
   - `_oraculo`: `0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3` (OraculoPrecios)
   - `_contabilidad`: `0x7FdE85E0bD53208F380980cfE317A9D4982434Ab` (Contabilidad)
3. Apuntar la dirección del **PROXY** (no la de la implementación).
4. En **Contabilidad**, autorizar al proxy nuevo como reportador (misma operación que se hizo con Terminal). Si no se hace, el cobro funciona igual pero Contabilidad no recibe el reporte.
5. En el front: pegar la dirección del proxy en `modules/analysis/suscripcion.js` (constante `ANALISIS_PAGOS`) y subir su `?v=`. Mientras esté vacía, la sección sigue en acceso libre temporal (sin compuerta). Después, añadir el contrato al catálogo de Transparencia (`assets/js/contracts-data.js`).

## Operar después (Remix "At Address" sobre el proxy o BSCScan → Write as Proxy)

- Agregar a la lista blanca: `setColaborador(0x..., true)` · varias: `setColaboradores(["0x..","0x.."], true)` · quitar: `false`.
- Cambiar precio: `setPrecio(1, 12000000000000000000)` (plan 1 = mes, 2 = año; USD con 18 decimales).
- Parte del referidor: `setRefBps(2000)` = 20 %.
- Pausa de emergencia: `setPausa(true/false)` (no quita accesos ya pagados).
- Cambiar owner: `proponerOwner1(nueva)` y luego, desde la nueva wallet, `aceptarOwner1()`.
- Upgrade: desplegar la nueva implementación (Deploy with Proxy DESMARCADO), luego proxy → `upgradeToAndCall(nuevaImpl, 0x)`. **Storage append only**: lo nuevo al final consumiendo `__gap`. Correr `testA.mjs` antes.

## Lecturas que usa el front (RPC, sin servidor)

`tieneAcceso(wallet)`, `diasRestantes(wallet)`, `expiraDe(wallet)`, `esColaborador(wallet)`, `esOwner(wallet)`, `priceWei(plan)`, `precioUSD(plan)`, `refBps()`, `referidoDe(wallet)`, `refContar(wallet)`, `ganadoRef(wallet)`.

## Escribir

`subscribe(plan)` o `subscribe(plan, referidor)` con `value = priceWei(plan)` (el exceso se devuelve). Plan 1 = mes, 2 = año.
