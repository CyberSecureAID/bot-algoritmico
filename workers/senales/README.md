# workers/senales · worker de Signals

Guarda las señales que publican los **traders con licencia** y las puntúa solo contra las velas de Binance.
El contrato `Senales` (BSC, proxy `0x74a12c374f9bc02f79db053e4e47de54c42d1092`) decide **quién puede leer**;
este worker se lo pregunta por `eth_call` y nunca guarda claves.

- URL: `https://decfreedom-senales.yamicelanvivesqui.workers.dev`
- KV: `decfreedom-senales` (`a3ac0ee6f10b4845a27235aa04daca8c`)
- Cron: cada 5 min (`scheduled` → `puntuar`)
- Tamaño: 12 KB, sin dependencias en producción (`src/evm.js`: keccak, secp256k1 y eth_call propios, validados contra viem en `test-evm.mjs`).

## Rutas
| Ruta | Quién | Qué |
|---|---|---|
| `GET /senales?trader=0x…` | cualquiera | lista; las vivas llegan **bloqueadas** (sin entrada/stop/objetivo/texto) salvo que la cabecera `x-df-auth` pruebe acceso |
| `GET /senal?id=` | cualquiera | una señal, misma regla |
| `POST /publicar` | trader | `{senal, firma}`; firma EIP-191 de `DecFreedom Signals · publish v1\n<hash>`; exige `licenciaValida(trader)` on-chain |
| `POST /cancelar` | el trader | retira una señal viva (queda `cancelled` en su historial) |
| `POST /sellado` | el trader | anota el tx de `sellarSenal(hash)` si decidió sellarla on-chain |
| `POST /puntuar?k=` | cron | puntúa (también lo hace el cron) |

## Cabecera de sesión (el lector firma 1 vez / 30 días, gratis)
`x-df-auth: <wallet>.<expMs>.<firma>` sobre el mensaje
```
DecFreedom Signals · sign in
wallet: <checksum>
valid until: <ISO>

This signature only proves you own this wallet. It costs nothing and moves no funds.
```
Con ella el worker comprueba `esOwner`, `tieneAcceso(lector, trader)` o `tieneAccesoSenal(lector, trader, hash)`.
El lector **nunca firma por señal**. El front está en `assets/js/signals/nube.js` (hash y mensajes idénticos byte a byte).

## Puntuación (solo `mk = crypto`, velas 1m de `data-api.binance.vision`)
pendiente → se llena cuando una vela toca la entrada (o al instante si es `market`) → `won` si toca el objetivo,
`lost` si toca el stop (si ambos en la misma vela, gana el stop: regla conservadora), `expired` al vencer `ttlH`
(con el resultado en R al cierre si estaba dentro). `pnlR` = R ganados o perdidos.

## Pruebas
```
npm i
node test.mjs        # 17 pruebas del worker con KV simulado (incluye eth_call real)
node test-evm.mjs    # primitivas criptográficas contra viem y firmas reales
```
La prueba de extremo a extremo (página real en Chrome + este worker + firmas reales) vive en la sesión de trabajo del 28 dic 2026 (31 comprobaciones, TODO OK).
