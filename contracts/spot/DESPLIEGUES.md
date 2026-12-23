# Despliegues del Spot

## 23 dic 2026 · PROXY NUEVO (el que usa el front)
- Proxy: `0x18f8d4BCE71CF169Abf3fd7ba799b76069B0CfC6` · Implementación Spot 2.0: `0xBf2924DC65C4340D5F4421A9cd36Dc356bf0223b` (verificada en BscScan y Sourcify).
- Slot ERC-1967 comprobado en cadena: apunta directamente a la implementación. `initialize` sin `_staking` (el Spot no cobra).
- Motivo: el proxy anterior `0xfC3c9516665Ab36D8E56e0797F4392FbFc073c11` tenía en su slot un intermediario NO verificado `0x0a8e38d4c79eee6361c00c422e1467d85dbbbe0c` que reenviaba a la lógica pero se tragaba los `upgradeToAndCall` (emitía `Upgraded` sin cambiar el slot) y contenía una función con llave ajena (`0x638a1a25…`) capaz de llamadas arbitrarias. Se consideró comprometido y se RETIRÓ. Usuarios: revocar aprobaciones a `0xfC3c…73c11`.
- Transparency vigila ahora el slot en vivo de cada proxy y marca en rojo cualquier desajuste.

## Historial anterior (proxy retirado 0xfC3c…73c11)

- Proxy UUPS (dirección fija, la que usa el front): `0xfC3c9516665Ab36D8E56e0797F4392FbFc073c11`
  (ERC-1967 estilo OpenZeppelin 5; las variables del contrato empiezan en el slot 0, ver `pruebas/layout-vivo.md`).

## 19 dic 2026 · primer intento de 2.0: `0x474e5cCFE4fd899Bf017c3C9D4998d87589C1C09` · NO USAR
Compilada con OpenZeppelin 4.9.6: su layout empieza en el slot 101, así que detrás de este proxy leía
`router/usdt/wbnb/owners` a cero y las posiciones antiguas no existían. Síntoma en el front: `execution reverted: "error"`
al abrir cualquier posición. Detectado el 19 dic 2026 simulando la llamada en cadena. Además, tras ese upgrade el slot
ERC-1967 del proxy apunta a `0x0a8e38d4c79eee6361c00c422e1467d85dbbbe0c` (7 KB, no es Spot) que reenvía las llamadas a
`0x474e…` y convierte los reverts vacíos en `"error"`; no está documentado en este repo.

## 2.0 definitiva · 19 dic 2026 · implementación `0xb56621D728f5B269FDF7A60D00865CA8350De0Be` (código verificado en BscScan)
Upgrade hecho con `upgradeToAndCall(impl, 0x)` desde el owner. Comprobado en cadena tras el upgrade: `usdt()/router()/owner1()`
leen el estado real, `posicionesDe` devuelve las 5 posiciones históricas y `abrirLong2` AVAX con 1 USDT simula OK (id 5).
Nota: el slot ERC-1967 del proxy sigue mostrando `0x0a8e…`; ese contrato intermedio es el que guarda el puntero a la
lógica y ahora reenvía a `0xb566…`. Funciona, pero conviene averiguar su origen.
Fuente: `contracts/spot/SpotDF_v2.sol`
Misma lógica 2.0 (sin límites, sin keeper, sin comisiones, ruteo V2 + V3) compilada con **OpenZeppelin 5**
(contracts-upgradeable 5.6.1), layout idéntico al vivo: nuevas variables en los slots 28 y 29. Verificada con
`pruebas/simular-en-cadena.mjs` contra el proxy real (TODO OK) y con `pruebas/test.mjs` en EVM local (TODO OK desde
las dos versiones 1.x). Pasos: en Remix compilar `SpotDF_v2.sol` (0.8.24, optimizer 1, shanghai), Deploy con
"Deploy with Proxy" DESMARCADO, y en el proxy `upgradeToAndCall(nuevaImpl, 0x)`. Después anotar aquí la dirección y
actualizar `assets/js/contracts-data.js`.

## Anteriores
- 1.x con órdenes límite: `pruebas/SpotDF_v1_desplegado.sol` (compilar con OZ 5 para reproducir el layout vivo).
  Confirmado por el evento `LimiteCancelado` del 23 nov 2026 y por `ordenesLim` len 1 en el storage.
