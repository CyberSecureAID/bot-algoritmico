/* firebase-perfil.js — Perfil (nombre + foto) por wallet, vía worker de Cloudflare (KV).
   Lectura pública por GET (cacheada en el borde); guardado con firma EIP-191 por POST
   (el worker comprueba que la firma es de esa wallet antes de escribir, así nadie puede
   sobrescribir el perfil de otro). Ya NO usa Firestore. El sistema de LOGOS sigue aparte.
   La foto llega ya comprimida (WebP pequeño) desde el mismo reductor de imagen. */

const WORKER = 'https://decfreedom-keeper.yamicelanvivesqui.workers.dev';
const U = (p) => WORKER.replace(/\/+$/, '') + p;

async function _get(path, to = 8000) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), to);
    const r = await fetch(U(path), { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    return await r.json();
  } catch (_) { return null; }
}

/* Mensaje canónico: DEBE coincidir BYTE POR BYTE con src/verify.js del worker. */
async function _mensajePerfil(id, nombre, foto, ts, ethers) {
  const n = String(nombre == null ? '' : nombre);
  const h = ethers.keccak256(ethers.toUtf8Bytes(String(foto == null ? '' : foto)));
  return ['DecFreedom - perfil', 'wallet: ' + id, 'nombre: ' + n, 'foto: ' + h, 'ts: ' + String(ts)].join('\n');
}

/* Guarda el perfil: firma con la wallet conectada y manda {wallet,nombre,foto,ts,firma} al worker.
   Solo manda los campos que cambian; el worker fusiona (no borra la foto si solo cambia el nombre). */
export async function guardarPerfil(wallet, { nombre, foto } = {}) {
  if (!wallet) return false;
  const id = wallet.toLowerCase();
  let ethers, w;
  try {
    ethers = await import('./vendor/ethers-6.13.4.min.js?v=129');
    w = await import('./wallet.js?v=130');
  } catch (_) { return false; }
  const prov = w.proveedorActivo && w.proveedorActivo();
  if (!prov) return false;                                   // sin wallet conectada no se puede firmar
  const ts = Date.now();
  let firma;
  try {
    const signer = await new ethers.BrowserProvider(prov).getSigner();
    firma = await signer.signMessage(await _mensajePerfil(id, nombre, foto, ts, ethers));
  } catch (_) { return false; }                             // el usuario rechazó la firma
  try {
    const r = await fetch(U('/perfil'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ wallet: id, nombre, foto, ts, firma })
    });
    return r.ok;
  } catch (_) { return false; }
}

/* Lee el perfil de una wallet. Devuelve { nombre, foto } (campos vacíos si no hay). */
export async function leerPerfil(wallet) {
  if (!wallet) return { nombre: '', foto: '' };
  const d = await _get('/perfil?wallet=' + wallet.toLowerCase(), 8000);
  return { nombre: (d && d.nombre) || '', foto: (d && d.foto) || '' };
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

/* Lista TODOS los perfiles con nombre (para el Ranking). Devuelve [{ wallet, nombre, foto }]. */
export async function listarPerfiles(max = 500) {
  const d = await _get('/perfiles', 9000);
  return Array.isArray(d) ? d.slice(0, max) : [];
}
