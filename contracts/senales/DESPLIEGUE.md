# Senales — mercado de señales (dic 2026)

Contrato nuevo, proxy UUPS propio (owner inmediato, SIN espera de 48 h).

## Qué hace
- El analista se da de alta con `registrarAnalista(precioUSD, alias)` (precio mensual en USD, 18 dec; `10e18` = 10 USD). Lo cambia con `setPrecioAnalista`. Puede pausar sus ventas (`setActivoAnalista(false)`).
- El suscriptor paga en BNB con `suscribir(analista)` (precio USD convertido por el OraculoPrecios). 30 días, renovar suma, múltiplos compran varios meses (tope 24).
- Reparto en la misma transacción: **80% al analista, 20% a la plataforma** (owner1/owner2 50/50). No custodial.
- `tieneAcceso(suscriptor, analista)` → el worker de lectura entrega la señal completa solo con acceso.
- `sellarSenal(hash)` (solo analista): emite un evento con el hash de la señal y la hora. Gas mínimo. Hace el ranking verificable.
- Reporta a Contabilidad **solo el 20%** (lo que es ingreso real de la plataforma).
- La plataforma no avala a ningún analista: lo deja claro el alta y el aviso de la sección.

## Pruebas (deben terminar en `TODO OK`)
- `pruebas/testSe.mjs`: EVM local, 31 comprobaciones (alta, precio, suscripción 80/20, acceso, acumulación, múltiplos, sello, pausa, bloqueo, comisión tope, upgrade owner-only).

## Despliegue (Remix, 0.8.24, 1 run, shanghai, bytecodeHash none)
Archivo plano: `Senales_remix.sol`.
1. Deploy de `Senales` con *Deploy with Proxy* DESMARCADO (solo la implementación). Anotar dirección.
2. Deploy de `ERC1967Proxy` con:
   - `implementation`: la dirección del paso 1
   - `_data`: el encode de `initialize(owner1, owner2, oraculo, contabilidad)`
     - owner1 = owner2 = `0x97e01a1C430E0cC826AcA6e9BE643721e45BCA7d`
     - oraculo = `0xf51bf11D8C8905bc044B7Fb3B002Bf3F84c977f3`
     - contabilidad = `0x7FdE85E0bD53208F380980cfE317A9D4982434Ab`
3. En Contabilidad `0x7FdE…34Ab`: `setReportador(proxySenales, true)` (si no, el reporte falla en silencio y el cobro sigue).
4. Actualizar `assets/js/contracts-data.js` (añadir `senales`) y subir `?v=`.

Direcciones (rellenar al desplegar): impl `0x…`, proxy `0x…`.
