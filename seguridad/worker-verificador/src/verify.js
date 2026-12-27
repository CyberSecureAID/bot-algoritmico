/* verify.js — Núcleo de verificación EIP-191 del worker de Señales.
   SIN wallet, SIN clave privada: solo recupera quién firmó y comprueba que sea la wallet.
   Se importa tanto desde el worker (src/index.js) como desde las pruebas locales, así que
   lo que se prueba es exactamente lo que corre en producción.

   REGLA (CLAUDE.md §5): el mensaje que firma el front debe coincidir BYTE POR BYTE con el
   que reconstruye aquí mensajePerfil(). Si cambias el formato, cámbialo en los dos sitios.
*/
import { verifyMessage, getAddress, keccak256, toUtf8Bytes } from 'ethers';

export const VENTANA_MS = 300000;            // ±5 min de tolerancia de reloj (anti-replay básico)
export const MAX_NOMBRE = 58;                // igual que firebase-perfil.js
export const MAX_FOTO   = 88000;             // igual que firebase-perfil.js
const FOTO_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;

/* Mensaje canónico que el front hace firmar al usuario (personal_sign / EIP-191).
   La foto no se firma entera (puede pesar ~80 KB): se firma su keccak256, así el mensaje
   es corto pero la firma igual queda atada a esa foto exacta. */
export function mensajePerfil({ wallet, nombre, foto, ts }) {
  const w = String(wallet || '').toLowerCase();
  const n = String(nombre == null ? '' : nombre);
  const h = keccak256(toUtf8Bytes(String(foto == null ? '' : foto)));
  return [
    'DecFreedom - perfil',
    'wallet: ' + w,
    'nombre: ' + n,
    'foto: ' + h,
    'ts: ' + String(ts),
  ].join('\n');
}

/* Devuelve la dirección (checksum) que firmó el mensaje, o null si la firma es inválida. */
export function recuperaFirmante(msg, firma) {
  try { return getAddress(verifyMessage(msg, firma)); } catch (_) { return null; }
}

/* Valida una petición de guardar perfil. No toca red ni Firestore: pura verificación.
   ok:true solo si (1) hay campos, (2) ts está dentro de la ventana, (3) nombre/foto dentro
   de límites y la foto es una imagen, (4) la firma la hizo EXACTAMENTE esa wallet. */
export function verificaPerfil(body, { ventanaMs = VENTANA_MS, ahora = Date.now() } = {}) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'cuerpo invalido' };
  const { wallet, nombre, foto, ts, firma } = body;
  if (!wallet || !firma || ts == null) return { ok: false, error: 'faltan campos (wallet, ts, firma)' };
  if (!/^0x[0-9a-fA-F]{40}$/.test(String(wallet))) return { ok: false, error: 'wallet mal formada' };

  const tsn = Number(ts);
  if (!Number.isFinite(tsn) || Math.abs(ahora - tsn) > ventanaMs) return { ok: false, error: 'ts fuera de ventana' };

  if (nombre != null && typeof nombre !== 'string') return { ok: false, error: 'nombre invalido' };
  if (typeof nombre === 'string' && nombre.length > MAX_NOMBRE) return { ok: false, error: 'nombre > ' + MAX_NOMBRE };
  if (foto != null && typeof foto !== 'string') return { ok: false, error: 'foto invalida' };
  if (typeof foto === 'string' && foto.length > MAX_FOTO) return { ok: false, error: 'foto > ' + MAX_FOTO };
  if (typeof foto === 'string' && foto.length > 0 && !FOTO_RE.test(foto)) return { ok: false, error: 'foto no es imagen webp/png/jpeg' };

  const msg = mensajePerfil({ wallet, nombre, foto, ts: tsn });
  const firmante = recuperaFirmante(msg, firma);
  if (!firmante || firmante.toLowerCase() !== String(wallet).toLowerCase()) return { ok: false, error: 'la firma no es de esa wallet' };

  return { ok: true, wallet: String(wallet).toLowerCase(), nombre, foto, ts: tsn };
}
