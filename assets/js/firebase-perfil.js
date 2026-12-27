/* firebase-perfil.js — Guarda y lee el perfil (nombre + foto) por wallet en Firestore.
   Misma dinámica que los logos: API REST, sin SDK, funciona en web y móvil.
   La foto llega ya comprimida (WebP pequeño) desde el mismo reductor de imagen. */

const PROJECT = 'criptocuba-logos';
const API_KEY = 'AIzaSyA1xJSheXdcUo5v0jZXGWTvYr3rfK5SifQ';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/documents/perfiles`;

/* ───────────────────────────────────────────────────────────────────────────
   GUARDADO SEGURO (worker de verificación). Mientras WORKER esté vacío, se guarda
   como hasta ahora (PATCH directo). Cuando pongas aquí la URL del worker ya
   desplegado (seguridad/worker-verificador), guardar pasa a: el usuario FIRMA con su
   wallet y el worker comprueba que la firma es de esa wallet antes de escribir. Así
   nadie puede sobrescribir el perfil de otro.
   Activar en el cutover: (1) poner WORKER, (2) subir el ?v de este archivo en sus
   importadores, (3) cerrar las reglas de Firestore (ver README del worker).
   ─────────────────────────────────────────────────────────────────────────── */
const WORKER = 'https://decfreedom-keeper.yamicelanvivesqui.workers.dev';   // worker de verificación desplegado

/* Mensaje canónico: DEBE coincidir BYTE POR BYTE con src/verify.js del worker. */
async function _mensajePerfil(id, nombre, foto, ts, ethers) {
  const n = String(nombre == null ? '' : nombre);
  const h = ethers.keccak256(ethers.toUtf8Bytes(String(foto == null ? '' : foto)));
  return ['DecFreedom - perfil', 'wallet: ' + id, 'nombre: ' + n, 'foto: ' + h, 'ts: ' + String(ts)].join('\n');
}

/* Modo seguro: firma con la wallet conectada y manda {wallet,nombre,foto,ts,firma} al worker. */
async function _guardarConFirma(id, { nombre, foto }) {
  let ethers, w;
  try {
    ethers = await import('./vendor/ethers-6.13.4.min.js?v=129');
    w = await import('./wallet.js?v=130');
  } catch (_) { return false; }
  const prov = w.proveedorActivo && w.proveedorActivo();
  if (!prov) return false;                                  // sin wallet conectada no se puede firmar
  const ts = Date.now();
  let firma;
  try {
    const signer = await new ethers.BrowserProvider(prov).getSigner();
    firma = await signer.signMessage(await _mensajePerfil(id, nombre, foto, ts, ethers));
  } catch (_) { return false; }                             // el usuario rechazó la firma
  try {
    const r = await fetch(WORKER.replace(/\/+$/, '') + '/perfil', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet: id, nombre, foto, ts, firma })
    });
    return r.ok;
  } catch (_) { return false; }
}

/* Guarda el perfil de una wallet. Solo manda los campos que cambian.
   nombre: string (o null para no tocar). foto: dataURL WebP (o null para no tocar). */
export async function guardarPerfil(wallet, { nombre, foto } = {}) {
  if (!wallet) return false;
  const id = wallet.toLowerCase();
  if (WORKER) return _guardarConFirma(id, { nombre, foto });
  // Modo actual (hasta desplegar el worker): PATCH directo con la API key pública.
  const fields = { ts: { integerValue: String(Date.now()) } };
  if (typeof nombre === 'string') fields.nombre = { stringValue: nombre.slice(0, 58) };
  if (typeof foto === 'string') { if (foto.length > 88000) return false; fields.foto = { stringValue: foto }; }
  // Firestore PATCH necesita updateMask para no borrar los otros campos.
  const mask = Object.keys(fields).map(k => `updateMask.fieldPaths=${k}`).join('&');
  try {
    const r = await fetch(`${BASE}/${id}?${mask}&key=${API_KEY}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields })
    });
    return r.ok;
  } catch (_) { return false; }
}

/* Lee el perfil de una wallet. Devuelve { nombre, foto } (campos vacíos si no hay). */
export async function leerPerfil(wallet) {
  if (!wallet) return { nombre: '', foto: '' };
  const id = wallet.toLowerCase();
  try {
    const ctrl = new AbortController();
    const to = setTimeout(() => ctrl.abort(), 8000);  // no colgarse: máx 8s
    const r = await fetch(`${BASE}/${id}?key=${API_KEY}`, { signal: ctrl.signal });
    clearTimeout(to);
    if (!r.ok) return { nombre: '', foto: '' };
    const d = await r.json();
    const f = d.fields || {};
    return {
      nombre: (f.nombre && f.nombre.stringValue) || '',
      foto: (f.foto && f.foto.stringValue) || ''
    };
  } catch (_) { return { nombre: '', foto: '' }; }
}

/* Lee varios perfiles (para el panel admin: quién es cada wallet). */
export async function leerPerfiles(wallets) {
  const out = {};
  await Promise.all((wallets || []).map(async (w) => {
    const p = await leerPerfil(w);
    if (p.nombre || p.foto) out[w.toLowerCase()] = p;
  }));
  return out;
}

/* Lista TODOS los perfiles de la colección (para el Ranking). Misma API REST, lectura pública.
   Devuelve [{ wallet, nombre, foto }]. Pagina solo; si algo falla, devuelve lo que llevara. */
export async function listarPerfiles(max = 500) {
  const out = [];
  let token = '';
  try {
    for (let i = 0; i < 12 && out.length < max; i++) {
      const url = `${BASE}?key=${API_KEY}&pageSize=300` + (token ? `&pageToken=${encodeURIComponent(token)}` : '');
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 9000);
      const r = await fetch(url, { signal: ctrl.signal });
      clearTimeout(to);
      if (!r.ok) break;
      const d = await r.json();
      for (const doc of (d.documents || [])) {
        const f = doc.fields || {};
        const nombre = (f.nombre && f.nombre.stringValue) || '';
        if (!nombre) continue;                                   // solo quienes tienen nombre
        const wallet = (doc.name || '').split('/').pop() || '';
        out.push({ wallet, nombre, foto: (f.foto && f.foto.stringValue) || '' });
      }
      token = d.nextPageToken || '';
      if (!token) break;
    }
  } catch (_) {}
  return out;
}
