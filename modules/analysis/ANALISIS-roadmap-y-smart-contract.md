
## Nota del usuario (15 dic 2026) · suscripción de Análisis: días restantes, renovar y acumulación

Para el smart contract que administrará la sección de Análisis (cobro mensual/anual, usuarios gratis, etc.):

- En la esquina superior derecha de Análisis hoy se muestra la wallet conectada (últimos 4 caracteres) y su denominación (ej. "owner"). Con el contrato, al lado de la wallet debe mostrarse **el tiempo restante de la suscripción** (días que faltan para vencer) y un **botón "Renovar"** para pagar antes del vencimiento.
- **Acumulación de días (obligatoria):** al pagar, los días de gracia que aún no se consumieron se SUMAN a los días comprados.
  - Ejemplo: plan de 30 días ($12/mes) que vence en 5 días; si paga hoy, queda con 30 + 5 = **35 días**.
  - Ejemplo: paga de nuevo a mitad de mes (le quedan 15): 30 + 15 = **45 días**.
  - Es decir, `nuevoVencimiento = max(ahora, vencimientoActual) + diasComprados`. Nunca se pierden días pagados.
- Lo mismo aplica al plan anual (se suma al tiempo restante).
