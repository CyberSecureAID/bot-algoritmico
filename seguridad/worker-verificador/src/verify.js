/* verify.js — Núcleo de verificación EIP-191 del worker de perfiles.
   SIN wallet, SIN clave privada: recupera quién firmó y comprueba que sea la wallet.
   Usa @noble (cripto auditada, ligera) para que el bundle del worker sea pequeño.
   Se importa en el worker y en las pruebas, así que lo probado es lo que corre.

   REGLA (CLAUDE.md §5): el mensaje que firma el front debe coincidir BYTE POR BYTE con el
   que reconstruye aquí mensajePerfil(). Si cambias el formato, cámbialo en los dos sitios.
*/
import { secp256k1 } from '@noble/curves/secp256k1';
import { keccak_256 } from '@noble/hashes/sha3';

export const VENTANA_MS = 300000;            // ±5 min de tolerancia de reloj (anti-replay básico)
export const MAX_NOMBRE = 58;
export const MAX_FOTO = 88000;
const FOTO_RE = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/;
const enc = new TextEncoder();

function hex(u) { let s = ''; for (const b of u) s += b.toString(16).padStart(2, '0'); return s; }
export function keccakHex(bytes) { return '0x' + hex(keccak_256(bytes)); }

/* Mensaje canónico que el front hace firmar (personal_sign / EIP-191). La foto no se firma
   entera (pesa): se firma su keccak256, igual que ethers.keccak256(ethers.toUtf8Bytes(foto)). */
export function mensajePerfil({ wallet, nombre, foto, ts }) {
  const w = String(wallet || '').toLowerCase();
  const n = String(nombre == null ? '' : nombre);
  const h = keccakHex(enc.encode(String(foto == null ? '' : foto)));
  return ['DecFreedom - perfil', 'wallet: ' + w, 'nombre: ' + n, 'foto: ' + h, 'ts: ' + String(ts)].join('\n');
}

/* Hash EIP-191 (personal_sign) del mensaje. */
function hashMensaje(msg) {
  const b = enc.encode(msg);
  const pre = enc.encode('\x19Ethereum Signed Message:\n' + b.length);
  const all = new Uint8Array(pre.length + b.length);
  all.set(pre, 0); all.set(b, pre.length);
  return keccak_256(all);
}

/* Dirección (minúsculas) que firmó el mensaje, o null si la firma es inválida. */
export function recuperaFirmante(msg, firma) {
  try {
    let s = String(firma || '');
    if (s.startsWith('0x') || s.startsWith('0X')) s = s.slice(2);
    if (s.length !== 130) return null;
    let v = parseInt(s.slice(128, 130), 16);
    if (v >= 27) v -= 27;
    if (v !== 0 && v !== 1) return null;
    const sig = secp256k1.Signature.fromCompact(s.slice(0, 128)).addRecoveryBit(v);
    const pub = sig.recoverPublicKey(hashMensaje(msg)).toRawBytes(false); // 65 bytes: 0x04||X||Y
    const addr = keccak_256(pub.slice(1)).slice(-20);
    return '0x' + hex(addr);
  } catch (_) { return null; }
}

/* Valida una petición de guardar perfil. No toca red ni almacenamiento: pura verificación. */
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

  const firmante = recuperaFirmante(mensajePerfil({ wallet, nombre, foto, ts: tsn }), firma);
  if (!firmante || firmante !== String(wallet).toLowerCase()) return { ok: false, error: 'la firma no es de esa wallet' };

  return { ok: true, wallet: String(wallet).toLowerCase(), nombre, foto, ts: tsn };
}
