# Auditoría de seguridad — Sección Signals

> Fecha: 26 dic 2026. Alcance: solo Signals (front + contrato borrador).
> Método: lectura de código, mapa de superficie de ataque, verificación fuente→sumidero.
> Regla de casa 6: lo que no se pudo verificar se dice; nada de "ya quedó" sin comprobar.

## Superficie de ataque (qué toca un atacante)

| Pieza | Archivo | Confianza | Entrada del atacante |
|---|---|---|---|
| Página y render | `signals.html` | pública | DOM, localStorage |
| Motor de analistas | `assets/js/signals/*.js` | pública (se baja al navegador) | velas públicas de Binance |
| Perfiles (nombre+foto) | `assets/js/firebase-perfil.js` | **Firestore REST abierto** | PATCH sin auth a cualquier wallet |
| Ranking | `assets/js/ranking.js`, `ranking-hl.js` | pública | datos de Firestore + Hyperliquid |
| Contrato (borrador) | `contracts/senales/Senales.sol` | on-chain | `suscribir`, `registrarAnalista`, `setPerfil`, `sellarSenal` |
| Wallet | `assets/js/wallet.js` | cliente | la propia wallet del usuario |

**Lo que NO hay (bien):** ni `eval`/`new Function`, ni secretos/claves privadas en los JS de Signals, ni `KEEPER_PK` (el pago de Signals es on-chain directo, sin keeper). El escapado con `esc()` es consistente en `signals.html` y `ranking.js`.

---

## Hallazgos por severidad

### CRÍTICO-1 · Firestore de perfiles abierto a escritura sin autenticación
- **Dónde:** `assets/js/firebase-perfil.js` → `guardarPerfil(wallet, {nombre, foto})` hace `PATCH` a `perfiles/{wallet}` con solo la API key pública, sin token de auth ni firma.
- **Impacto:** cualquiera (con un `curl`) **sobrescribe el nombre y la foto de CUALQUIER wallet**. Suplanta a un analista, ensucia el ranking (`listarPerfiles` lee todo), mete nombres basura. Si algún render futuro no escapa (hoy el front sí escapa), sería XSS almacenado que golpea a todos.
- **Explotación:** `PATCH .../perfiles/0xVICTIMA?...&key=API_KEY` con `{fields:{nombre:{stringValue:"..."}}}`. No requiere ser dueño de la wallet.
- **Causa raíz:** la verificación de "esta wallet es mía" no se puede hacer solo con la API key en el cliente.
- **Arreglo (necesita componente servidor):** reglas de Firestore que **prohíban toda escritura directa**, y un worker mínimo que verifique una **firma EIP-191** del wallet (`"DecFreedom perfil <wallet> <ts>"`) y recién entonces escriba con credencial de admin. Alternativa: Firebase Auth con token personalizado emitido tras verificar la firma. Sin eso, el filtro de palabras (`filtro-palabras.js`) y el límite de 58 caracteres son **solo cosméticos**: se evitan llamando al REST directo.

### ALTO-2 · El paywall es cosmético (las señales se calculan en el cliente)
- **Dónde:** `assets/js/signals/analistas.js` (cabecera: *"cualquier navegador que descargue las mismas velas obtiene las mismas señales"*). `puedeVer()`/`tieneAcceso()` solo ocultan en pantalla; `e/tp/sl` y el motor están en el JS.
- **Impacto:** para los 6 analistas de la casa no hay secreto que proteger (derivan de datos públicos: eso es honesto y está bien). Pero para **analistas de terceros de pago** (`registrarAnalista`), su señal también viviría en el cliente, así que cualquiera con DevTools la ve sin pagar. El contrato menciona un *"worker de lectura"* que entrega la señal completa, **pero ese worker no existe**.
- **Arreglo (necesita componente servidor):** un worker read-only que compruebe `tieneAcceso(sub, analista)` on-chain y recién entonces entregue `e/tp/sl` del analista de terceros. El contenido de pago no puede vivir en el cliente. Los de la casa pueden seguir client-side (son públicos por diseño).
- **Decisión tuya:** esto choca con "sin servidor". Es la única forma real de cobrar por una señal oculta. Ver `MODELO-AMENAZAS-signals.md`.

### MEDIO-3 · `alias_` del analista sin límite on-chain
- **Dónde:** `contracts/senales/Senales.sol` → `registrarAnalista` / `setPerfil` guardan `string alias_` sin tope de longitud.
- **Impacto:** un alias enorme infla storage y gas; `pagina()` que devuelve todos los alias puede volverse cara o inusable (DoS de lectura). El filtro de groserías es front, se evita.
- **Arreglo:** tope de bytes en el contrato (p. ej. 48) y **re-escapar/clampear siempre** el alias en el front al pintarlo (no confiar en el filtro cliente). Pendiente de aplicar (el contrato aún no está desplegado: momento ideal).

### MEDIO-4 · UUPS sin timelock (centralización)
- **Dónde:** `Senales.sol` → `_authorizeUpgrade` es `soloOwner`, comentado "SIN espera de 48 h".
- **Impacto:** un owner comprometido cambia la lógica al instante. No se custodia dinero (el reparto es en la misma tx), así que el daño se limita a suscripciones futuras, pero es un punto único de fallo.
- **Arreglo:** owner = multisig, o timelock para upgrades. Mínimo, documentarlo.

### BAJO-5 · Confianza en el oráculo de precio
- **Dónde:** `Senales.sol` → `precioWei` usa `oraculo.precioUSD(address(0))`.
- **Impacto:** si el oráculo toma precio spot de un DEX, es manipulable y se podría pagar de menos.
- **Arreglo:** confirmar que `OraculoPrecios` use fuente robusta (Chainlink/TWAP). Verificar aparte.

### BAJO-6 · Incoherencia front↔contrato en el reparto y la licencia
- **Dónde:** `signals.html` (programa) promete **75/25 con "referrer"**; el contrato reparte **80/20 sin referrer**. La "Pro license $29/año" no existe en el contrato (`registrarAnalista` es gratis).
- **Impacto:** promesa que el contrato no cumple → disputa/confusión con dinero.
- **Arreglo:** alinear front y contrato antes de cobrar (decidir el split real y si hay referrer/licencia).

### INFO-7 · Patrón frágil `onerror` con interpolación
- **Dónde:** `signals.html` `alogo()`, `ranking.js` `logo()` → `onerror="...textContent:'${esc(x)}'"`. `esc()` no escapa comilla simple `'`; el símbolo viene de lista controlada (riesgo bajo hoy).
- **Arreglo:** cambiar a `addEventListener('error', …)` en vez de string interpolado.

### INFO-8 · localStorage manipulable (solo te afectas a ti mismo)
- **Dónde:** `sg-alerts`, `sg-risk`, `sg-k:*` (cache de velas), `sg-resumen`.
- **Impacto:** un atacante solo se desbloquea cosas a sí mismo (desbloqueo cosmético incluido). No escala a otros usuarios.
- **Arreglo:** aceptable. Regla: nada de lo que salga de localStorage llega al contrato sin revalidarse on-chain.

---

## Qué arreglar primero (riesgo/esfuerzo)
1. **CRÍTICO-1** (perfiles abiertos): reglas de Firestore + worker de firma. Es el único agujero explotable hoy por un tercero.
2. **MEDIO-3** (tope de alias en el contrato): barato, el contrato aún no se despliega.
3. **ALTO-2** (worker de lectura para terceros): necesario antes de vender señales de terceros ocultas.
4. **BAJO-6** (coherencia del split/licencia): antes de activar cobros.

## Cobertura y límites
- No ejecutado contra un entorno vivo (auditoría de código).
- `OraculoPrecios` y `Contabilidad` quedan fuera de este alcance (verificar aparte).
- Reglas reales de Firestore: no visibles desde el repo; hay que revisarlas en la consola de Firebase.
