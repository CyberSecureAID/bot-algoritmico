# Worker de verificación de Señales (Opción A)

Worker de Cloudflare **sin wallet, sin keeper, sin cron**. Solo verifica firmas y escribe perfiles.

## Qué resuelve

Hoy el front escribe el perfil (nombre + foto) directo en Firestore con la API key pública
(`assets/js/firebase-perfil.js`). Como las reglas de Firestore están abiertas, **cualquiera puede
sobrescribir el perfil de cualquier wallet** (CRITICAL-1 de la auditoría). Con este worker:

1. El front pide al usuario que **firme** (EIP-191 / `personal_sign`) un mensaje con su nombre, el
   hash de su foto y la hora.
2. Manda `{wallet, nombre, foto, ts, firma}` al worker.
3. El worker **recupera quién firmó** y exige que sea esa misma wallet. Si cuadra, **escribe él** en
   Firestore (como admin). Si no, rechaza.
4. Las reglas de Firestore se cierran: nadie más puede escribir.

Lectura de perfiles (ranking, admin) **sigue siendo pública y directa**: el worker no toca eso.

## Qué NO hace

No tiene clave privada, no ejecuta órdenes, no mueve fondos, no sondea precios, no tiene cron ni KV.
Nada que ver con el keeper de trading viejo.

## Desplegar

```bash
cd seguridad/worker-verificador
npm install
# el JSON del service account de Firebase (Datastore) como SECRETO, nunca en el repo:
npx wrangler secret put SA_JSON       # pega el contenido del .json del service account
npx wrangler deploy
```

Para **reutilizar el worker que ya tienes** (`decfreedom-keeper`), pon ese nombre en `wrangler.toml`
y despliega: reemplaza el código viejo. Luego borra en el panel su KV `ORDENES` y su Cron Trigger.

### Service account de Firebase

Firebase → Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada. Ese JSON
(tiene `client_email` y `private_key`) es el `SA_JSON`. Es la credencial del servidor, **no** una
wallet ni la KEEPER_PK: va como secreto cifrado en Cloudflare.

### Reglas de Firestore (cerrar la escritura)

En la consola de Firestore, colección `perfiles`:

```
match /perfiles/{wallet} {
  allow read: if true;          // el ranking y los perfiles siguen siendo públicos de leer
  allow write: if false;        // nadie escribe directo; solo el worker (admin) puede
}
```

El worker usa el service account (Bearer), que **salta las reglas**: por eso puede escribir aunque
`write` sea `false` para todos los demás.

## Mensaje canónico (REGLA: byte por byte igual en front y worker)

El front debe construir y hacer firmar EXACTAMENTE esto (ver `src/verify.js → mensajePerfil`):

```
DecFreedom - perfil
wallet: <wallet en minúsculas>
nombre: <nombre tal cual>
foto: <keccak256(utf8(dataURL de la foto, o "" si no cambia))>
ts: <Date.now() en ms>
```

La foto no se firma entera (pesa): se firma su `keccak256`. Si cambias este formato, cámbialo en los
dos lados o la firma dejará de validar.

## El front YA está cableado (inerte hasta que despliegues)

`assets/js/firebase-perfil.js` ya trae el modo seguro: cuando guardas perfil, si la constante
`WORKER` tiene URL, pide la firma a la wallet y hace `POST <worker>/perfil`; si está vacía, sigue
el PATCH directo de siempre (no rompe nada). El cambio es invisible hasta el cutover.

### Cutover (activar el modo seguro), en este orden:

1. Desplegar este worker (abajo) y copiar su URL.
2. En `assets/js/firebase-perfil.js`, poner esa URL en `const WORKER = '...'`.
3. Subir el `?v` de `firebase-perfil.js` en sus importadores (hoy `?v=2` en `perfil.js`; `?v=3` en
   `portada.js`, `cabecera-comun.js`, `ranking.src.js`) y reofuscar `ranking.js`. (Te lo hago yo
   como entrega aparte cuando tengas la URL.)
4. Cerrar las reglas de Firestore (arriba). A partir de ahí, guardar perfil exige firma.

## Rehacer el bundle (dist/worker.js / cloudflare-worker.js)

```bash
npm install
npm run build        # esbuild empaqueta src/ + ethers en un solo archivo de ~48 KB
```

`cloudflare-worker.js` (en esta carpeta) es ese bundle listo para pegar en el panel de Cloudflare.

## Futuro: señales de pago (ruta `/senal`)

Cuando las señales se guarden en servidor (hoy se calculan en el navegador, en calibración), se añade
`POST /senal`: verifica la firma y consulta `tieneAcceso(wallet, analista)` del contrato de Señales
por RPC de BSC (solo lectura, sin wallet) antes de entregar la señal completa. Necesita la dirección
del contrato ya desplegado.

## Probar en local

```bash
node pruebas/verify.test.mjs      # firma con una wallet y comprueba qué acepta y qué rechaza
```
