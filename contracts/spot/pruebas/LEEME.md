# Pruebas de SpotDF 2.0 (EVM local sin red + simulación contra la cadena real)

> **OpenZeppelin 5, no 4.9.** El proxy vivo tiene las variables desde el slot 0 (bases OZ 5 con ERC-7201). Con OZ 4.9 el
> contrato compila igual pero lee ceros detrás del proxy. Lección del 19 dic 2026.

Prueba el upgrade v1 → 2.0 en una EVM local (ethereumjs) con mocks de PancakeSwap V2 / V3 / Quoter:
estado intacto tras el upgrade, elección de la ruta con más salida (V2 o V3), minOut, solo el dueño cierra,
funciones retiradas inexistentes, BNB sobrante devuelto, impacto(), 1.x sigue funcionando, V3 apagable, short
con ganancia íntegra (sin comisión), contrato sin saldo retenido. 41 comprobaciones desde cada versión.

```bash
mkdir /tmp/solbuild && cd /tmp/solbuild
npm init -y && npm i solc@0.8.24 @openzeppelin/contracts@5 @openzeppelin/contracts-upgradeable@5 \
  @ethereumjs/vm@8 @ethereumjs/util@9 @ethereumjs/tx@5 @ethereumjs/common@4 @ethereumjs/evm@3 ethers@6
cp <repo>/contracts/spot/SpotDF.sol ./SpotDF.sol
cp <repo>/contracts/spot/pruebas/* . && cp SpotDF_v1_desplegado.sol SpotDF_v1.sol
node compile_all.js && node test.mjs      # debe terminar en "TODO OK"
node simular-en-cadena.mjs                # contra el proxy REAL con state override: debe terminar en "TODO OK"
```

## Archivos en contracts/spot

- `SpotDF.sol`: versión 2.0 con imports de npm (fuente de verdad).
- `SpotDF_v2.sol`: la MISMA 2.0 en un solo archivo (OpenZeppelin 5 pegado dentro, sin imports) para Remix.
  Generada con `flatten.js`; compila al mismo bytecode que `SpotDF.sol` (verificado).
- `pruebas/SpotDF_v1_desplegado.sol`: versión anterior (con órdenes límite, `__gap[35]`), la que escribió el estado del proxy. Compilada con OZ 5 reproduce el layout vivo (`layout-vivo.md`). Solo material de prueba.
- `pruebas/layout-vivo.md`: los slots reales del proxy leídos de la cadena. `pruebas/simular-en-cadena.mjs`: la simulación con state override.
- `pruebas/SpotDF_v0_plano_sin_limites.sol`: versión intermedia (sin órdenes límite, `__gap[38]`). Solo material de prueba.

Para probar el upgrade desde la versión "plano": `V1=SpotDF_v0_plano_sin_limites.sol node compile_all.js && node test.mjs`.
