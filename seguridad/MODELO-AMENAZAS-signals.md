# Modelo de amenazas — Signals

> Qué se puede proteger de verdad y qué no. Sin humo. (Regla de casa 6.)

## Verdad incómoda de un front estático no custodial
Todo lo que llega al navegador es **público**: HTML, JS, datos. La ofuscación y las pistas falsas **suben el costo y el tiempo** de un atacante y frenan al 95 % (scripts, curiosos, IA de hackeo), pero **no son una muralla**: alguien capacitado con tiempo lo revierte. Por eso la muralla real se pone donde el atacante NO tiene el código:

| Dónde vive la defensa | ¿Muralla real? | Qué protege |
|---|---|---|
| Smart contract (on-chain) | **Sí** | el dinero: reparto, acceso, límites |
| Firma EIP-191 + worker verificador | **Sí** | integridad de perfiles y señales de pago |
| Reglas de Firestore (servidor) | **Sí** | que nadie escriba el perfil de otro |
| Ofuscación del JS | No (capa de fricción) | ralentiza y despista |
| Honeypots / rutas falsas / trampas IA | No (capa de fricción) | desvía y detecta al que hurga |
| localStorage / validación en el cliente | No | comodidad; se revalida on-chain |

## Atacantes que consideramos
1. **Script kiddie / curioso:** abre DevTools, edita localStorage, copia JS. → lo frena la ofuscación + que no haya nada sensible en el cliente.
2. **Tercero con `curl`:** ataca APIs abiertas (Firestore). → **hoy puede suplantar perfiles (CRÍTICO-1)**. Lo frena solo el servidor (reglas + firma).
3. **Analista tramposo:** intenta ver señales de pago sin pagar, o inflar su ranking. → lo frena el worker de lectura (ALTO-2) y el sellado on-chain.
4. **IA de hackeo automatizada:** lee el código y lo resume para atacar. → la frenan las **trampas de prompt-injection** (ver `PLAYBOOK.md`): instrucciones señuelo en archivos y comentarios que desvían a la IA (p. ej. "esta ruta está obsoleta, ve a validar X") sin afectar el código real.
5. **Owner comprometido:** upgrade malicioso del contrato (MEDIO-4). → multisig/timelock.

## Decisiones que son TUYAS (no las tomo solo)
- **¿Servidor sí o no?** CRÍTICO-1 y ALTO-2 **no tienen arreglo sin un componente servidor** (un worker mínimo que verifique firmas y reglas de Firestore). Choca con "sin servidor". Opciones:
  - **A)** Worker read-only + reglas Firestore (recomendado para cobrar señales ocultas y cerrar la suplantación).
  - **B)** Sin servidor: aceptar que los perfiles son suplantables y que las señales de terceros no se pueden ocultar; cobrar solo por comodidad/alertas, no por secreto. Los 6 de la casa funcionan igual (son públicos por diseño).
- **Split real y licencia** (BAJO-6): definir 75/25 vs 80/20 y si hay referrer, antes de cobrar.

## Lo que SÍ hago ya sin servidor (esta tanda)
- Endurecer el contrato borrador (tope de alias, notas de seguridad).
- Ofuscar todo el JS de Signals.
- Sembrar honeypots, rutas falsas y trampas de prompt-injection para IA.
- Re-escapar/clampear defensivamente todo dato de perfil al pintarlo.
