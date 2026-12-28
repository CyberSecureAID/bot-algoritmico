# Senales v2 — mercado de señales (desplegado el 28 dic 2026)

Proxy UUPS propio (OpenZeppelin 5), **upgrade inmediato por el owner, SIN espera de 48 h**. BNB o USDT.

## Direcciones (BSC mainnet, chainId 56)

| Qué | Dirección |
|---|---|
| **Proxy Senales (la que usa el front)** | `0x74a12c374f9bc02f79db053e4e47de54c42d1092` |
| Implementación v2 | `0xccebffdfe09f5c180c4855c75e0beec6bfaeb6ff` |
| Owner1 = Owner2 | `0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d` (desde el bloque cero; el deployer no es owner) |
| Oráculo · Contabilidad · Staking · USDT | `0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3` · `0x7FdE85E0bD53208F380980cfE317A9D4982434Ab` · `0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4` · `0x55d398326f99059fF775485246999027B3197955` |

**Código verificado en BscScan** (impl y proxy, 28 dic 2026; acción `verify-external` del repo decfreedom-confidential-signals, fuente `Senales_remix.sol` / `ERC1967Proxy_remix.sol`).

Tx: impl `0xc3b5c868f71d32ac04e643975fa2feccae24d7a96f2a43b8de85e2d614fecbcd` · proxy `0x7936d7d42c1c2e3c5e36fbc9dccba0e1a96c63b4f70dc33310f8a489c239ebb7`. Detalle en `pruebas/desplegado.json`.

## Autorizaciones del owner (HECHAS el 28 dic 2026 y verificadas en cadena desde ambos lados)

1. **Staking** `0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4` → *Write as Proxy* → `autorizarContrato(0x74a12c374f9bc02f79db053e4e47de54c42d1092, true)`.
2. **Contabilidad** `0x7FdE85E0bD53208F380980cfE317A9D4982434Ab` → *Write as Proxy* → `setReportador(0x74a12c374f9bc02f79db053e4e47de54c42d1092, true)`.

Comprobado con `PROXY_REAL=0x74a1…1092 node simSe.mjs`: el staking recibe 2 USD + 10 % + 10 %, Contabilidad registra 4 operaciones y 55 USD brutos, el referidor su 10 %. TODO OK.

## Qué hace

- **Licencia del analista:** 22 USD por semestre (180 días), hasta 4 semestres por transacción. 2 USD a quien lo refirió o, sin referido, al staking (`depositarRecompensaBNB` / `depositarRecompensa`, lo único que entra en su fondo mensual); 20 USD a owner1/owner2.
- **Planes del seguidor** (precios en USD que fija cada analista, con mínimos de plataforma): plan 0 señal suelta (acceso permanente a ESA señal por su id, mín. 3 USD), plan 1 mensual 30 días (mín. 15), plan 2 anual 365 días (mín. 99). Reparto: **75 % analista · 10 % referido o staking · 15 % owners** (7,5 / 7,5). La plataforma nunca más del 30 % (tope en código).
- **Referidos sticky y perpetuos:** se fijan la primera vez (`registrarReferido` o en el primer pago), sin auto referido; cobran en cada pago futuro del referido.
- **Contabilidad:** reporta el USD **bruto** del pago (así el pagador pesa igual que en Análisis en las recompensas del staking) y el desglose staking / owners.
- `tieneAcceso(suscriptor, analista)` (plan vigente) y `tieneAccesoSenal(suscriptor, analista, idSenal)` (plan o señal suelta): es lo único que pregunta el front/worker.
- `sellarSenal(hash)`: evento con hash y hora; devuelve id correlativo. Requiere licencia vigente.
- Sin keeper, sin custodia: el contrato reparte en la misma transacción; solo retiene lo que un destino no haya podido recibir (`retirar(token)`).

## Pruebas (obligatorio antes de cualquier upgrade)

```bash
cd contracts/senales/pruebas && npm i
node compileSe.js && node testSe.mjs        # EVM local: debe terminar en "TODO OK" (121 comprobaciones)
node flattenSe.js && node cmpSe.js          # regenera Senales_remix.sol y comprueba bytecode idéntico
node compileSim.js && node simSe.mjs        # simulación con un proxy nuevo de prueba (eth_call + state override): "TODO OK"
PROXY_REAL=0x74a12c374f9bc02f79db053e4e47de54c42d1092 node simSe.mjs   # el flujo completo contra el proxy REAL ya autorizado: "TODO OK"
```

## Upgrade (Remix, 0.8.24, optimizer 1 run, shanghai, bytecodeHash none)

1. Pegar `Senales_remix.sol`, Deploy de `Senales` con *Deploy with Proxy* DESMARCADO (solo la implementación).
2. En el proxy `0x74a1…1092` → *Write as Proxy* → `upgradeToAndCall(nuevaImpl, 0x)`. Inmediato.
3. **Storage append only:** lo nuevo al final consumiendo `__gap[30]`. Correr `testSe.mjs` y `simSe.mjs` antes.

## Operar (Remix "At Address" o BscScan "Write as Proxy")

- Reparto: `setReparto(7500, 1000)` (analista bps, referido/staking bps; owners = resto).
- Mínimos: `setMinimos(3e18, 15e18, 99e18)`. Licencia: `setLicencia(22e18, 2e18)`.
- Bloquear analista: `setAnalistaBloqueado(addr, true)`. Pausa de emergencia: `setPausa(true)` (los accesos pagados siguen).
- Cambiar owner: `proponerOwner(1|2, nueva)` y, desde la nueva, `aceptarOwner(1|2)`.

## Lecturas del front (RPC)

`pagina(desde, n)` (fichas), `preciosDe(analista)`, `precioPlanToken(analista, plan, token)`, `precioLicenciaToken(token)`, `tieneAcceso`, `tieneAccesoSenal`, `diasRestantes`, `diasLicencia`, `licenciaValida`, `referidoDe`, `refContar`, `ganadoRef(ref, token)`, `ingresoAnalista(analista, token)`, `saldoRetirable(wallet, token)`.

## Escrituras

- Analista: `registrarAnalista(pSenal, pMes, pAnio, alias, semestres, token, referidor)` payable · `renovarLicencia(semestres, token, referidor)` · `setPreciosAnalista` · `setPerfil` · `setActivoAnalista` · `sellarSenal(hash)`.
- Seguidor: `suscribir(analista, plan 1|2, periodos, token, referidor)` payable · `comprarSenal(analista, idSenal, token, referidor)` payable · `registrarReferido(referidor)`.
- `token = 0x0` paga en BNB con `value` (el pico se devuelve); `token = USDT` requiere `approve` previo y `value = 0`.
