# Departamento de ciberseguridad · DecFreedom

Carpeta viva de seguridad. Empezamos por **Signals**, luego el resto de módulos.

## Documentos
- [`AUDITORIA-signals.md`](AUDITORIA-signals.md) — hallazgos por severidad (26 dic 2026).
- [`MODELO-AMENAZAS-signals.md`](MODELO-AMENAZAS-signals.md) — qué se puede proteger y qué no; decisiones tuyas.
- [`PLAYBOOK.md`](PLAYBOOK.md) — proceso, capas de defensa, ofuscación, honeypots, trampas IA y checklist.

## Principio rector
La muralla real está en el **contrato**, la **firma EIP-191** y las **reglas del almacén** (servidor). La ofuscación y las pistas falsas son una **capa de fricción**: frenan y despistan, no son la defensa única. (Regla de casa 6: decir la verdad.)

## Resumen de hallazgos Signals
| # | Sev. | Qué | Necesita servidor |
|---|---|---|---|
| 1 | CRÍTICO | Firestore de perfiles abierto: cualquiera suplanta perfiles | Sí |
| 2 | ALTO | Paywall cosmético: señales en el cliente | Sí (para terceros) |
| 3 | MEDIO | `alias_` sin tope en el contrato | No |
| 4 | MEDIO | UUPS sin timelock | No (multisig) |
| 5 | BAJO | Confianza en el oráculo | — |
| 6 | BAJO | Front promete 75/25 + referrer; contrato hace 80/20 | No |

## Decisión pendiente (tuya)
¿Sumamos un **worker mínimo** (firma + reglas Firestore) para cerrar CRÍTICO-1 y habilitar señales de pago ocultas (ALTO-2)? Es la única forma real. Si seguimos "sin servidor", los perfiles quedan suplantables y las señales de terceros no se pueden ocultar.
