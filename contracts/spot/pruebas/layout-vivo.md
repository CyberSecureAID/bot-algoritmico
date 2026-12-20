# Layout REAL del proxy Spot en BSC (leído de la cadena, 19 dic 2026)

Proxy: `0xfC3c9516665Ab36D8E56e0797F4392FbFc073c11` (ERC-1967, 225 bytes, estilo OpenZeppelin 5).

Lectura directa con `eth_getStorageAt` (RPC `bsc-rpc.publicnode.com`). Las variables del contrato
**empiezan en el slot 0**: el 1.x que escribió este estado se compiló con **OpenZeppelin 5** (Initializable y
UUPS con almacenamiento por espacios de nombres ERC-7201, que NO ocupan slots). Una build con OZ 4.9.x
corre todo al slot 101 y lee ceros: así falló el primer intento de 2.0 (`0x474e5cCF…`, 19 dic 2026).

| slot | variable | valor leído |
|---|---|---|
| 0 | `esOwner` (mapping) | `esOwner[0x97e0…]` = 1 |
| 1 | `ownersList` | len 1 → `[0] = 0x97e0…` |
| 2 | `owner1` | `0x97e0…` |
| 3 | `owner2` | `0x97e0…` |
| 4, 5 | `owner1Propuesto`, `owner2Propuesto` | 0 |
| 6 | `esKeeper` (mapping) | `esKeeper[0x14af…]` = 1 |
| 7, 8, 9 | `staking`, `contabilidad`, `oraculo` | `0xdc48…`, `0x7fde…`, `0xf51b…` |
| 10 | `router` | `0x10ED…` (PancakeSwap V2) |
| 11 | `wbnb` | `0xbb4C…` |
| 12 | `usdt` | `0x55d3…` |
| 13 | `feeBps` | 100 |
| 14 | `stakingBps` | 1000 |
| 15 | `saldoRetirable` (mapping) | |
| 16 | `pausado` + `_entrada` | 0 |
| 17 | `posiciones` (Pos[], 7 slots por elemento: user · coin+esShort · qty · costo · refQty · floorOut · t+abierta) | len 5 |
| 18 | `posDe` | `posDe[0x97e0…]` len 5 |
| 19 | `abiertasTotal` | 0 |
| 20, 21 | `comisionBNB`, `cierresGanadores` | 0 |
| 22 | `operaciones` | 10 |
| 23 | `walletKeeper` | 0 |
| 24 | `feeAperturaWei` | 0 |
| 25 | `ordenesLim` (OrdenLim[], 8 slots por elemento) | len 1 |
| 26 | `ordenesLimDe` | `[0x97e0…]` len 1 |
| 27 | `ordenesLimAbiertas` | 0 |
| 28 | **2.0:** `routerV3` | nace 0 (usa la constante) |
| 29 | **2.0:** `quoterV3` + `v3Apagado` | nace 0 |
| 30… | `__gap[20]` | |

Slots de OpenZeppelin 5 (espacios de nombres): `Initializable` en
`0xf0c57e16840df040f15088dc2f81fe391c3923bec73e23a9662efc9c229c6a00` = 1 (inicializado, versión 1).

## Cómo se verificó la 2.0 sin desplegar

`simular-en-cadena.mjs`: compila `SpotDF.sol`, y con `eth_call` + *state override* le pone al proxy real esa
implementación (solo dentro de la simulación). Desde la wallet del usuario: `usdt()/router()/owner1()` leen el
estado real, `posicionesDe` devuelve las 5 posiciones históricas, y `abrirLong2/abrirShort2` con 1 USDT (V2,
V3 directa, todas las rutas) y con 0.005 BNB terminan OK. Repetir esto antes de CADA upgrade.
