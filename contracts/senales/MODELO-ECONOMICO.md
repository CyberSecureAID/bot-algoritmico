# Modelo económico — Signals (decidido 26 dic 2026)

> Decisiones del dueño. Esto guía el contrato (aún no desplegado).
> Pagos en BNB o su equivalente en USDT, red BSC.

## 1. Licencia del analista (abrir su sala) — **$22, SEMESTRAL (6 meses)**
Un trader paga **$22** para poder publicar señales durante **6 meses**.

Reparto del pago, según cómo llegó el que paga:
- **Si llegó por un enlace de referido:** $2 → **quien lo refirió**; $20 → **$10 owner 1 + $10 owner 2**.
- **Si llegó por su cuenta (sin referido):** $2 → **contrato de staking** (se reparte entre quienes consumen servicios de pago en la plataforma); $20 → **$10 owner 1 + $10 owner 2**.

En ambos casos los owners se llevan $10 + $10. Solo cambia el destino de los $2.

- Ajustar en el front los textos/reglas: la licencia es **semestral**, no anual (hoy decía "/year").
- Hoy `registrarAnalista()` en `Senales.sol` es gratis: hay que **añadir** el cobro de la licencia con este reparto y la lógica de referido.
- ❓ Dirección del **contrato de staking** (pendiente; el upgrade del staking se hace mañana domingo, ya pasadas las 48 h). Hasta tenerla, dejo la conexión del staking como parámetro que el owner fija luego (`setStaking`).

## 2. Suscripción (un usuario paga a un analista) — **75 / 25**
Lo que paga un seguidor por ver las señales:

| Plan | Precio | Qué da |
|---|---|---|
| Una señal | $3 | esa señal completa hasta que se resuelva |
| Mensual | $15 | 30 días de todas sus señales |
| Anual | $99 | 365 días de todas sus señales |

Reparto de cada suscripción: **75 % al analista**, **25 % a la plataforma**. El 25 % de la plataforma se parte **owner 1 / owner 2** (dos mitades).
- Hay que cambiar el contrato borrador (hoy reparte 80/20) a **75/25**.
- Precios confirmados ($3 / $15 / $99).

## 3. Owners (cambiables en el futuro)
El contrato debe permitir **cambiar los owners**, y **solo un owner puede cambiar a un owner**. El borrador ya trae `proponerOwner` + `aceptarOwner` con `soloOwner`: sirve. Lo mantenemos.

## 4. Staking
Los $2 de las licencias sin referido van al contrato de staking, que reparte entre quienes pagan servicios en la plataforma. La dinámica de reparto (corte mensual o continuo) la define ese contrato (lo revisamos al hacer su upgrade mañana).

## 5. Sin wallet keeper
El pago es on-chain directo del usuario al contrato, que reparte en la misma transacción. No hay firmante que ejecute ni custodie. (El worker que se reutilizará es **solo de verificación de firma**, no mueve dinero.)

## Pendiente antes de desplegar el contrato de Signals
- Dirección del contrato de staking (mañana).
- Implementar: licencia $22 semestral + lógica de referido (2 → referido o staking; 20 → 10/10), suscripción 75/25, `setStaking`, tope de alias, y mantener `proponerOwner/aceptarOwner`.
