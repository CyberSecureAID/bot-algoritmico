# Pruebas locales de SpotDF 2.0 (sin red)

Prueba el upgrade v1 → 2.0 en una EVM local (ethereumjs) con mocks de PancakeSwap V2 / V3 / Quoter:
estado intacto tras el upgrade, elección de la ruta con más salida (V2 o V3), minOut, piso del keeper,
impacto(), 1.x sigue funcionando, V3 apagable, short con comisión.

```bash
mkdir /tmp/solbuild && cd /tmp/solbuild
npm init -y && npm i solc@0.8.24 @openzeppelin/contracts@4.9.6 @openzeppelin/contracts-upgradeable@4.9.6 \
  @ethereumjs/vm@8 @ethereumjs/util@9 @ethereumjs/tx@5 @ethereumjs/common@4 @ethereumjs/evm@3 ethers@6
cp <repo>/contracts/spot/SpotDF.sol ./SpotDF.sol
cp <repo>/contracts/spot/SpotDF_v1_desplegado.sol ./SpotDF_v1.sol
cp <repo>/contracts/spot/pruebas/* .
node compile_all.js && node test.mjs      # debe terminar en "TODO OK"
```
