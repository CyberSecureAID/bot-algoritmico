# MercadoTokens (List Your Token) · despliegues

Proxy UUPS (OZ 5, ERC-7201: las variables del contrato empiezan en el slot 0): **0x39c48394068299Aa3e3ab114F16bfc3DE11F4112**

| Fecha | Implementación | Qué cambió |
|---|---|---|
| 23 dic 2026 | 0xa7C02c15cb7Ae66917B8c6dde014e4F19eB60d9f (v2.1, verificada BscScan) | El owner ya no puede tocar fondos de usuarios: `rescatarBNB` / `rescatarToken` solo mueven el sobrante (`deudaBNB`, `enVentaPorToken`). Nueva `cerrar(id)` para listados vacíos. `barrerGananciaVieja` exige staking (antes atrapaba el BNB). Tope `setCostoListado` 100 USD. Limpieza en `_depositarStaking`. Storage append only (gap 31 → 29). |
| (anterior) | 0x527a61344324256ef557a9bb3299598a279cc6d5 | Garantía 30 días (`devolver`), filtro de liquidez, prohibidos, Contabilidad. Verificada en BscScan (0.8.22, runs 1, shanghai). |
| (más antigua) | 0x4782c5A49C7d1Bba1C0A785f90775b47B5315a27 | Primera versión. |

## Upgrade a v2.1 (una sola transacción)

1. Remix (`https://app.remix.live`), compilador 0.8.24 (o 0.8.22), optimizer **1 run**, EVM **shanghai**. Archivo plano: `MercadoTokens_remix.sol`.
2. Deploy de `MercadoTokens` con *Deploy with Proxy* DESMARCADO (solo la implementación). Anotar la dirección.
3. En el proxy `0x39c4…4112` (At Address con el ABI de MercadoTokens) → `upgradeToAndCall(nuevaImpl, 0x5cd8a76b)`.
   `0x5cd8a76b` es `initializeV2()`: en la misma tx suma lo que ya es de los usuarios en los listados existentes. Solo puede ejecutarse una vez y solo por el owner.
4. Verificar: slot ERC-1967 del proxy = nueva impl; `deudaBNB()` y `enVentaPorToken(token)` coherentes; `sobranteBNB()` = balance menos deuda.
5. Actualizar `assets/js/contracts-data.js` (impl de `mercadotokens`) y subir `?v=`.

## Pruebas (deben terminar en `TODO OK`)

- `pruebas/testM.mjs`: EVM local, versión vieja → upgrade → v2.1 (38 comprobaciones: storage preservado, contadores, rescates bloqueados, cerrar, garantía).
- `pruebas/simM.mjs`: simulación contra la cadena real con state override (sin firmar nada).
