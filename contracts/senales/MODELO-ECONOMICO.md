# Modelo económico — Signals (para revisar)

> Esto es lo que había puesto yo (marcado "inventado") + tu corrección del 26 dic.
> Nada de esto está cobrando todavía: el contrato de pago aún no se despliega.
> Las decisiones pendientes están marcadas con ❓ y las decides tú.

## 1. Licencia del analista (abrir su sala)
Lo que paga un trader para poder publicar señales y tener su sala.

| | Antes (inventado) | **Ahora (tu decisión)** |
|---|---|---|
| Precio | $29 / año | **$22 / año** |
| Reparto | (no definido) | **$2 → staking · $10 → owner 1 · $10 → owner 2** |

- ❓ ¿La licencia es **anual** (se renueva cada 365 días) o de pago único? (El front decía "/year".)
- ❓ Dirección del **contrato de staking** que recibe los $2 (hoy el contrato de Signals no la tiene; hay que conectarla).
- Nota: hoy `registrarAnalista()` en `Senales.sol` es **gratis**. Hay que **añadir** el cobro de la licencia con ese reparto.

## 2. Suscripción (un usuario paga a un analista)
Lo que paga un seguidor para ver las señales de un analista.

| Plan | Precio (inventado) | Qué da |
|---|---|---|
| Una señal | $3 | esa señal completa hasta que se resuelva |
| Mensual | $15 | 30 días de todas sus señales |
| Anual | $99 | 365 días de todas sus señales |

**Reparto de cada suscripción:**
- En el **contrato** (`Senales.sol`) está hoy: **80 % analista / 20 % plataforma** (y ese 20 % se parte 50/50 entre owner 1 y owner 2).
- En el **front** (texto de marketing) puse: **75 % analista / 25 % plataforma + referido**.
- ❓ **No coinciden.** ¿Cuál es el bueno? Opciones:
  - A) 80 / 20 (como el contrato ahora), sin referido.
  - B) 75 / 25, con parte para un **referido** (habría que programar el referido en el contrato: hoy NO existe).
  - C) otro reparto que me digas.
- ❓ ¿Los $3 / $15 / $99 están bien o los cambias? (También puedes dejar que **cada analista** ponga su precio, que es lo que el contrato ya permite con `precioUSD`.)

## 3. Sello de señal (opcional, on-chain)
`sellarSenal(hash)` solo emite un evento (gas mínimo). Sirve para que el ranking de aciertos sea verificable: cualquiera comprueba que la señal existió a esa hora y no se tocó. No cuesta suscripción.

## 4. Lo que NO hay (y está bien)
- **Sin wallet keeper.** El pago es on-chain directo del usuario al contrato, que reparte en la misma transacción. No hay firmante que ejecute órdenes ni que custodie dinero (por eso no se satura ningún límite como pasaba con el bot de trading).
- **Sin custodia.** El contrato no retiene BNB salvo lo que un destinatario no pudo recibir (saldo retirable).

## Resumen de decisiones que necesito de ti
1. Licencia $22: ¿anual o única?
2. Dirección del contrato de staking (para los $2).
3. Reparto de la suscripción: 80/20, 75/25 + referido, u otro.
4. Precios de suscripción: $3 / $15 / $99, otros, o precio libre por analista.
