# Pruebas locales de SpotDF 2.0 (sin red)

Prueba el upgrade v1 → 2.0 en una EVM local (ethereumjs) con mocks de PancakeSwap V2 / V3 / Quoter:
estado intacto tras el upgrade, elección de la ruta con más salida (V2 o V3), minOut, solo el dueño cierra,
funciones retiradas inexistentes, BNB sobrante devuelto, impacto(), 1.x sigue funcionando, V3 apagable, short
con ganancia íntegra (sin comisión), contrato sin saldo retenido. 41 comprobaciones desde cada versión.

```bash
mkdir /tmp/solbuild && cd /tmp/solbuild
npm init -y && npm i solc@0.8.24 @openzeppelin/contracts@4.9.6 @openzeppelin/contracts-upgradeable@4.9.6 \
  @ethereumjs/vm@8 @ethereumjs/util@9 @ethereumjs/tx@5 @ethereumjs/common@4 @ethereumjs/evm@3 ethers@6
cp <repo>/contracts/spot/SpotDF.sol ./SpotDF.sol
cp <repo>/contracts/spot/SpotDF_v1_desplegado.sol ./SpotDF_v1.sol
cp <repo>/contracts/spot/pruebas/* .
node compile_all.js && node test.mjs      # debe terminar en "TODO OK"
```

## Archivos en contracts/spot

- `SpotDF.sol`: versión 2.0 con imports de npm (fuente de verdad).
- `SpotDF_v2.sol`: la MISMA 2.0 en un solo archivo (OpenZeppelin 4.9.6 pegado dentro, sin imports) para Remix.
  Generada con `flatten.js`; compila al mismo bytecode que `SpotDF.sol` (verificado).
- `SpotDF_v1_desplegado.sol`: versión anterior del repo (con órdenes límite, `__gap[35]`).
- `SpotDF_v0_plano_sin_limites.sol`: la versión intermedia que estaba en Remix como `SpotDF-plano.sol`
  (Fase B comisión de gas, sin órdenes límite, `__gap[38]`). La 2.0 es append-only sobre las dos.

Para probar el upgrade desde la versión "plano": `V1=SpotDF_v0_plano_sin_limites.sol node compile_all.js && node test.mjs`.
