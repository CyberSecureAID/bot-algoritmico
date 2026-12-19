
## Nota del usuario (15 dic 2026) · suscripción de Análisis: días restantes, renovar y acumulación

Para el smart contract que administrará la sección de Análisis (cobro mensual/anual, usuarios gratis, etc.):

- En la esquina superior derecha de Análisis hoy se muestra la wallet conectada (últimos 4 caracteres) y su denominación (ej. "owner"). Con el contrato, al lado de la wallet debe mostrarse **el tiempo restante de la suscripción** (días que faltan para vencer) y un **botón "Renovar"** para pagar antes del vencimiento.
- **Acumulación de días (obligatoria):** al pagar, los días de gracia que aún no se consumieron se SUMAN a los días comprados.
  - Ejemplo: plan de 30 días ($12/mes) que vence en 5 días; si paga hoy, queda con 30 + 5 = **35 días**.
  - Ejemplo: paga de nuevo a mitad de mes (le quedan 15): 30 + 15 = **45 días**.
  - Es decir, `nuevoVencimiento = max(ahora, vencimientoActual) + diasComprados`. Nunca se pierden días pagados.
- Lo mismo aplica al plan anual (se suma al tiempo restante).

## Nota del usuario (19 dic 2026) · MetaTrader 5 y bots: APARCADO, pero SÍ se quiere hacer

El usuario pidió guardarlo "en memoria" (la memoria de la cuenta está apagada, por eso queda aquí). Contexto: no hay VPS, ni Cloudflare, ni keeper, y se quiere ganar dinero ofreciendo bots sin perder la identidad de DecFreedom. Lo acordado como plan, para retomarlo DESPUÉS de terminar la sección de Análisis:

1. **Bots que corren en la máquina del usuario**, no en nuestros servidores (cero infraestructura). Se **venden o licencian en DecFreedom, cobrando en BNB** (on-chain, no custodial, como todo lo demás).
2. **Licencia atada al comprador**: al número de cuenta de MT5 o a su wallet. Así una copia no sirve a otra persona.
3. **Camino MT5 (Expert Advisor)**: el más fuerte contra la piratería (EA compilado `.ex5` con comprobación de cuenta). Entrega manual al principio (el usuario paga en BNB en DecFreedom, se le envía el EA ligado a su cuenta); automatizar después.
4. **Alternativa cripto local**: bot que corre en el PC del usuario contra Binance/BSC, con **comprobación de licencia on-chain** (el bot lee el contrato por RPC; sin backend).
5. **Suscripción on-chain de Análisis** (la de arriba, 15 dic): activarla primero. El front solo lee el contrato por RPC, sin servidor.

Reglas que no cambian: nada custodial, ningún secreto en el repo ni en el front, datos de mercado solo por el espejo de Binance (regla 4 de CLAUDE.md).
