/* evm.js — lo mínimo de EVM para el worker, SIN librerías (≈ 4 KB): keccak-256, direcciones con checksum,
   recuperación de firma EIP-191 (secp256k1) y eth_call. Validado contra firmas reales en test.mjs. */
const te = new TextEncoder();
/* ── keccak-f[1600] compacto (BigInt) ── */
const RC = [1n, 0x8082n, 0x800000000000808an, 0x8000000080008000n, 0x808bn, 0x80000001n, 0x8000000080008081n, 0x8000000000008009n, 0x8an, 0x88n, 0x80008009n, 0x8000000an, 0x8000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n, 0x8000000000008002n, 0x8000000000000080n, 0x800an, 0x800000008000000an, 0x8000000080008081n, 0x8000000000008080n, 0x80000001n, 0x8000000080008008n];
const ROT = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39, 41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
const M64 = (1n << 64n) - 1n; const rotl = (x, n) => n ? ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M64 : x;
function f1600(s) {
  for (let r = 0; r < 24; r++) {
    const c = [0n, 0n, 0n, 0n, 0n]; for (let x = 0; x < 5; x++) c[x] = s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20];
    for (let x = 0; x < 5; x++) { const d = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1); for (let y = 0; y < 25; y += 5) s[x + y] ^= d; }
    const b = new Array(25); for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROT[x + 5 * y]);
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) s[x + 5 * y] = b[x + 5 * y] ^ ((~b[(x + 1) % 5 + 5 * y]) & M64 & b[(x + 2) % 5 + 5 * y]);
    s[0] ^= RC[r];
  }
}
export function keccak256(msg) {
  const m = typeof msg === 'string' ? te.encode(msg) : msg; const R = 136; const s = new Array(25).fill(0n);
  const p = new Uint8Array(Math.ceil((m.length + 1) / R) * R); p.set(m); p[m.length] ^= 0x01; p[p.length - 1] ^= 0x80;
  for (let o = 0; o < p.length; o += R) { for (let i = 0; i < R / 8; i++) { let w = 0n; for (let j = 7; j >= 0; j--) w = (w << 8n) | BigInt(p[o + i * 8 + j]); s[i] ^= w; } f1600(s); }
  const out = new Uint8Array(32); for (let i = 0; i < 4; i++) { let w = s[i]; for (let j = 0; j < 8; j++) { out[i * 8 + j] = Number(w & 0xffn); w >>= 8n; } }
  return out;
}
export const hexDe = (b) => '0x' + Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
export const bytesDe = (h) => { h = String(h).replace(/^0x/, ''); if (h.length % 2) h = '0' + h; const o = new Uint8Array(h.length / 2); for (let i = 0; i < o.length; i++) o[i] = parseInt(h.substr(i * 2, 2), 16); return o; };
export const keccakHex = (x) => hexDe(keccak256(x));
export const isAddress = (a) => typeof a === 'string' && /^0x[0-9a-fA-F]{40}$/.test(a);
export function getAddress(a) {
  const low = a.toLowerCase().replace(/^0x/, ''); const h = keccakHex(low).slice(2); let out = '0x';
  for (let i = 0; i < 40; i++) out += parseInt(h[i], 16) >= 8 ? low[i].toUpperCase() : low[i];
  return out;
}
/* ── secp256k1 mínimo (Jacobiano) ── */
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn, N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = [0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n, 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n];
const mod = (a, m = P) => { const r = a % m; return r >= 0n ? r : r + m; };
function inv(a, m = P) { let [g0, g1, x0, x1] = [mod(a, m), m, 1n, 0n]; while (g1) { const q = g0 / g1; [g0, g1] = [g1, g0 - q * g1]; [x0, x1] = [x1, x0 - q * x1]; } return mod(x0, m); }
function powmod(b, e, m = P) { let r = 1n; b = mod(b, m); while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; }
const dbl = ([X, Y, Z]) => { if (!Y) return [0n, 1n, 0n]; const A = X * X % P, B = Y * Y % P, C = B * B % P; const D = mod(2n * ((X + B) * (X + B) - A - C)); const E = 3n * A % P; const X3 = mod(E * E - 2n * D); const Y3 = mod(E * (D - X3) - 8n * C); const Z3 = mod(2n * Y * Z); return [X3, Y3, Z3]; };
const add = (p, q) => { if (!p[2]) return q; if (!q[2]) return p; const [X1, Y1, Z1] = p, [X2, Y2, Z2] = q; const Z1s = Z1 * Z1 % P, Z2s = Z2 * Z2 % P; const U1 = X1 * Z2s % P, U2 = X2 * Z1s % P; const S1 = Y1 * Z2s * Z2 % P, S2 = Y2 * Z1s * Z1 % P; const H = mod(U2 - U1), R = mod(S2 - S1); if (!H) return R ? [0n, 1n, 0n] : dbl(p); const H2 = H * H % P, H3 = H2 * H % P, V = U1 * H2 % P; const X3 = mod(R * R - H3 - 2n * V); const Y3 = mod(R * (V - X3) - S1 * H3); const Z3 = mod(H * Z1 * Z2); return [X3, Y3, Z3]; };
function mul(p, k) { let r = [0n, 1n, 0n], a = p; while (k > 0n) { if (k & 1n) r = add(r, a); a = dbl(a); k >>= 1n; } return r; }
const afin = ([X, Y, Z]) => { const zi = inv(Z), zi2 = zi * zi % P; return [X * zi2 % P, Y * zi2 * zi % P]; };
const bigDe = (b) => BigInt(hexDe(b));
/* Recupera la dirección que firmó `hash` (32 bytes) con la firma de 65 bytes. */
export function recuperar(hash, sig) {
  const r = bigDe(sig.slice(0, 32)), s = bigDe(sig.slice(32, 64)); let v = sig[64]; if (v >= 27) v -= 27; if (v > 1 || r <= 0n || r >= N || s <= 0n || s >= N) return '';
  const x = r; const y2 = mod(powmod(x, 3n) + 7n); let y = powmod(y2, (P + 1n) / 4n); if (y * y % P !== y2) return ''; if ((y & 1n) !== BigInt(v)) y = P - y;
  const e = bigDe(hash); const ri = inv(r, N);
  const Q = add(mul([x, y, 1n], mod(s * ri, N)), mul([G[0], G[1], 1n], mod(-e * ri, N)));
  if (!Q[2]) return ''; const [qx, qy] = afin(Q);
  const pub = new Uint8Array(64); pub.set(bytesDe(qx.toString(16).padStart(64, '0'))); pub.set(bytesDe(qy.toString(16).padStart(64, '0')), 32);
  return '0x' + keccakHex(pub).slice(-40);
}
export const hashMensaje = (msg) => { const m = te.encode(msg); const pre = te.encode('\x19Ethereum Signed Message:\n' + m.length); const b = new Uint8Array(pre.length + m.length); b.set(pre); b.set(m, pre.length); return keccak256(b); };
export function verifyMessage({ address, message, signature }) {
  try { const sig = bytesDe(signature); if (sig.length !== 65) return false; const a = recuperar(hashMensaje(message), sig); return !!a && a === String(address).toLowerCase(); } catch (_) { return false; }
}
/* eth_call de una función view que devuelve bool. */
const pad = (h) => String(h).replace(/^0x/, '').toLowerCase().padStart(64, '0');
export async function llamarBool(rpc, to, firma, args) {
  const data = keccakHex(firma).slice(0, 10) + args.map(pad).join('');
  const r = await fetch(rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'eth_call', params: [{ to, data }, 'latest'] }) }).then((x) => x.json());
  if (r.error) throw new Error(r.error.message); const out = String(r.result || '0x');
  return out.length >= 66 && /1$/.test(out.slice(0, 66));
}
