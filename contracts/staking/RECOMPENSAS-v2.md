# Staking v2 = Recompensas por actividad (dic 2026)

Mismo proxy `0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4` (UUPS, OZ 5, espera de 48 h para upgrades). El contrato **ya no guarda capital de nadie**.

## Regla
- Todo lo que entra por `depositarRecompensa` / `depositarRecompensaBNB` (comisiones de los demás contratos): **50 % a owner1/owner2 al instante**, **50 % al fondo del mes** (`fondoMes[aaaamm][token]`).
- **Participa** cada wallet que **pagó un servicio** ese mes. El peso = USD pagados en el mes (lo acredita **Contabilidad** en `reportar`, que ya recibe wallet y monto de todos los contratos). Admins pagan 0, luego no participan.
- Al **cerrar el mes**, cada participante llama `reclamarRecompensas()` y cobra su prorrata de todos los meses cerrados pendientes (hasta 36 por llamada). Mes sin pagos: el fondo pasa al siguiente mes con entradas.
- Libro público: `libro(token, desde, n)` → wallets, USD pagados históricos, cobrado en `token`. `pagadoA[wallet][token]`, `pendienteRecompensas(wallet)`, `estimacionMesActual(wallet)`.
- El admin **no puede tocar** el fondo de los participantes: `rescatable()` descuenta `deudaToken`. `retirarPlataforma` sigue para lo acumulado antiguo / pagos a owners fallidos.
- `stake()` retirado (revierte). Storage append only: gap 36 → 22. Contabilidad: `recompensas` + gap 40 → 39.

## Pruebas (deben terminar en `TODO OK`)
- `pruebas/testS.mjs`: EVM local, v1 real → upgrade Contabilidad → proponer/esperar 48 h/ejecutar Staking → tres meses completos (44 comprobaciones).
- `pruebas/simS.mjs`: simulación contra los dos proxies reales con state override (sin firmar).

## Pasos de despliegue (Remix, 0.8.24, 1 run, shanghai)
1. **Contabilidad** (`contracts/core/Contabilidad_v2_remix.sol`): Deploy `Contabilidad` sin proxy → en el proxy `0x7FdE85E0bD53208F380980cfE317A9D4982434Ab`: `upgradeToAndCall(nuevaImpl, 0x)` → `setRecompensas(0xdC4802d8871cEf57A34e4e0E3b1a87226a4A84C4)`.
2. **Staking** (`contracts/staking/Staking_v2_remix.sol`): Deploy `Staking` sin proxy → en el proxy: `proponerUpgrade(nuevaImpl)`.
3. **48 h después**: `upgradeToAndCall(nuevaImpl, 0x)` → `setOwners(owner1, owner2)` → `setContabilidad(0x7FdE85E0bD53208F380980cfE317A9D4982434Ab)`.
Mientras tanto nada se rompe: Contabilidad llama `acreditar` con try/catch y el Staking v1 simplemente lo ignora.
