# Despliegues de Senales

## v2.1 · 28 dic 2026 · implementación `0x232f2c4b59430F1F0052C7F61f709fF0f6C09FC5`

- Tx despliegue: `0x96623807066336f10ee8dcdd898826ddc66f6d6d83868247b57e72bfff73c4b0` (bloque 142077317, deployer 0x4B38…2B44). Verificada en BscScan (workflow verify-external).
- Cambios: `esCasa` (append only, gap 30→29), `registrarAnalistasCasa(address[],uint256[3][],string[])` y `setAnalistaCasa(...)` solo owner; en `_repartirSub` la parte del analista de la casa va a los owners.
- Pruebas: 138/138 local (`testSe.mjs`), layout compatible, `simCasa.mjs` con la impl 2.1 detrás del proxy real por state override: TODO OK.
- Pendiente del owner (0x97e0…): `upgradeToAndCall(0x232f2c4b59430F1F0052C7F61f709fF0f6C09FC5, 0x)` y luego `registrarAnalistasCasa` con los 6 de la casa (Atlas, Nova, Helios, Tide, Argos, Forge; 3/15/99 USD).
