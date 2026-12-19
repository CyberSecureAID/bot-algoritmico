# Spot · historial de despliegues (BSC mainnet)

- Proxy UUPS (dirección fija, la que usa el front): `0xfC3c9516665Ab36D8E56e0797F4392FbFc073c11`
- **2.0 · 19 dic 2026**: implementación `0x474e5cCFE4fd899Bf017c3C9D4998d87589C1C09`
  (`upgradeToAndCall(impl, 0x)`; evento `Upgraded` en los bloques 140333557 y 140334878, misma implementación).
  Fuente: `SpotDF.sol` / `SpotDF_v2.sol` (commit 057cbad1). Sin órdenes límite, sin keeper, sin comisiones, ruteo V2 + V3.
- Anterior (1.x con órdenes límite): `SpotDF_v1_desplegado.sol`. Confirmado por el evento `LimiteCancelado` del 23 nov 2026.

Pendiente: verificar el código fuente de la implementación 2.0 en BscScan (archivo único `SpotDF_v2.sol`,
0.8.24, optimizer 1, shanghai, bytecodeHash none) y conectar el front a `abrirLong2/abrirShort2/cerrar2`.
