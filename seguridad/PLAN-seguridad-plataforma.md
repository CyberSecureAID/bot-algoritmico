# Plan de ciberseguridad de la plataforma (para el cierre)

> Fecha: 26 dic 2026. Decidido con Jesús: la plataforma NO está terminada, así que el
> blindaje de seguridad se hace **al final, módulo por módulo**, cuando cada sección ya no
> vaya a cambiar. Blindar algo que todavía se va a tocar es trabajo que se rehace.
> Este documento es la lista de lo que falta por asegurar, para no perder nada y ejecutarlo
> de corrido cuando estemos listos. Regla de casa 6: aquí se dice la verdad de qué protege
> de verdad y qué es solo fricción.

---

## 1. Por qué se difiere (no es pereza, es orden)

Falta terminar funcionalidad que cambiará el código que habría que asegurar:

- **Swap:** falta la dinámica **multicadena**.
- **Launchpad:** falta la dinámica **multicadena**.
- **Signals:** falta **mejorar las estrategias de los analistas** (las actuales son marcos
  disciplinados, no ventajas probadas) y **construir e integrar su smart contract**.

Cerrar seguridad antes de esto significaría reofuscar, reencadenar versiones y re-auditar cada
vez que un módulo cambie. Por eso: **primero funcionalidad, luego el pase de seguridad.**

---

## 2. Lo que YA está asegurado (no rehacer)

Hecho en diciembre 2026, confirmado:

- **CRÍTICO-1 cerrado** (perfiles). Ya no se pueden suplantar por `curl`: los perfiles viven en
  Cloudflare KV detrás de un worker que verifica **firma EIP-191** de la wallet antes de
  escribir. (`seguridad/worker-verificador/`). Firestore quedó fuera del camino de escritura.
- **Worker de perfiles sólido:** valida firma, ventana de ±5 min (anti-replay básico), foto
  acotada (88 KB, solo webp/png/jpeg), nombre acotado, CORS a decfreedom.com.
- **Contrato Signals endurecido** (borrador): tope de alias (48), licencia semestral $22,
  referidos, reparto 75/25, owners cambiables. (`contracts/senales/Senales.sol`).
- **JS de Signals ofuscado** (perfiles fuerte/moderado) + **honeypots / trampas de
  prompt-injection** para IA de hackeo. (`seguridad/ofuscar-signals.cjs`).
- **Render de perfiles escapado** con `esc()` consistente en `signals.html` y `ranking.js`.

Murallas reales en pie: contrato (on-chain), firma EIP-191 + worker. Lo demás es fricción.

---

## 3. Capas pendientes por aplicar (cuando cada módulo esté listo)

### A · Endurecer el worker de perfiles (muralla real) — necesita redeploy (pegar worker)
- **Amplificación de costo en `/perfiles`:** hoy enumera TODO el KV (una lectura por perfil) y
  su caché de 30 s se salta añadiendo `?x=aleatorio`. Un atacante fuerza la enumeración completa
  en cada petición. Arreglo: **normalizar la clave de caché** (ignorar query extra) y, a escala,
  mantener un índice agregado en una sola clave que se actualiza al escribir, en vez de recorrer
  todo el KV en cada lectura.
- **Nombre:** el servidor acota a 58; el front ya exige 10. Un `curl` firma hasta 58. Bajar el
  tope del servidor a **10** y **quitar caracteres de control / `<` `>`** (defensa en
  profundidad, aunque el render ya escapa).
- **Rate limiting:** limitar POST /perfil por IP/wallet (recuperar firma secp256k1 es CPU; spam
  de firmas inválidas quema CPU). Requiere contadores en KV.
- **Quitar ruta muerta `/migrar`** (ya responde 403 sin `MIGRA_TOKEN`): elimina el camino que
  hace `fetch` a Firestore y la API key pública incrustada. Reduce superficie.

### B · Más anti-reverse en el JS (fricción, no muralla) — sube solo con git
- Añadir `selfDefending: true` a los perfiles del ofuscador (el código se rompe si lo
  "embellecen" o lo depuran).
- Opcional: `debugProtection` (anti-DevTools). Ojo: su intervalo puede pesar; probar que no
  afecte los bucles por vela ni el canvas antes de dejarlo.
- Hacerlo **al final**, una sola vez, cuando las estrategias ya no cambien (si no, se reofusca
  en cada cambio).

### C · Blindar upgrades del contrato (MEDIO-4) — al construir el contrato
- Owner = **multisig**, o **timelock** (p. ej. 48 h) para `_authorizeUpgrade`. Hoy un owner
  comprometido cambia la lógica al instante. No se custodia dinero (el reparto es en la misma
  tx), pero es punto único de fallo. Mínimo, documentarlo.

### D · Bloqueo por dominio (domainLock) — potente pero ARRIESGADO
- `domainLock: ['decfreedom.com', 'www.decfreedom.com']`: el JS solo corre en el dominio
  oficial (anti-copia a otro sitio). **Riesgo:** puede romper el sitio vivo en navegadores de
  wallets o hosts no listados (github.io, subdominios). Listar TODOS los hosts legítimos y
  probar en wallets reales antes de activarlo. Si hay duda, no ponerlo (la regla 1 es no romper).

---

## 4. Hallazgos de auditoría aún abiertos (de `AUDITORIA-signals.md`)

- **ALTO-2 · El paywall es cosmético.** Las señales se calculan en el cliente. Para los 6
  analistas de la casa está bien (son públicos por diseño). Para **analistas de terceros de
  pago** haría falta un **worker de lectura** que entregue `e/tp/sl` solo tras comprobar
  `tieneAcceso` on-chain. Hacerlo **solo si** se venden señales ocultas de terceros.
- **MEDIO-3 · Tope de alias:** ya puesto en el contrato (48). Falta **clampear el alias también
  en el front** al pintarlo (no confiar en el filtro cliente).
- **BAJO-5 · Oráculo de precio:** confirmar que `OraculoPrecios` use fuente robusta
  (Chainlink/TWAP), no spot de un DEX manipulable. Verificar aparte.
- **BAJO-6 · Coherencia reparto/licencia:** front y contrato deben coincidir (75/25 + referido +
  licencia $22). Revisar al cerrar el contrato.
- **INFO-7 · `onerror` con interpolación** en `signals.html` (`alogo()`) y `ranking.js`
  (`logo()`): `esc()` no escapa comilla simple. Riesgo bajo (símbolo de lista controlada).
  Cambiar a `addEventListener('error', ...)`.
- **INFO-8 · localStorage manipulable:** aceptable (solo te afectas a ti mismo). Regla: nada de
  localStorage llega al contrato sin revalidar on-chain.

---

## 5. Orden sugerido para el cierre (cuando la plataforma esté lista)

1. Terminar funcionalidad: swap multicadena, launchpad multicadena, estrategias de Signals,
   contrato de Signals + su integración.
2. **Contrato:** desplegar con **C** (timelock/multisig) y **BAJO-6** alineado. Simular en cadena
   real antes (`contracts/.../simular-en-cadena.mjs`, debe terminar en TODO OK).
3. **Worker:** aplicar **A** (índice agregado, caché normalizada, nombre a 10, rate limit, quitar
   /migrar). Construir, probar con `pruebas/`, redeploy una vez.
4. **Front:** **INFO-7** y clampear alias/nombre al pintar (MEDIO-3 front).
5. **Ofuscación:** pase final con **B** (selfDefending) sobre TODO Signals ya estable, y evaluar
   **D** (domainLock) con pruebas en wallets reales. Reencadenar `?v` una sola vez.
6. **ALTO-2:** solo si para entonces hay analistas de terceros de pago (worker de lectura).
7. Repetir el mismo pase, módulo por módulo, para swap, launchpad y el resto.

---

## 6. Regla de oro para el cierre

El orden importa: **primero las murallas reales** (contrato, worker, firma), **luego la
fricción** (ofuscación, honeypots, domainLock). La fricción frena al 95 %, pero nunca sustituye
una muralla. Y cache busting `?v` encadenado en cada cambio, hasta el HTML de entrada.
