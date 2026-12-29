/* nube.js — puente del navegador con el worker de Signals (decfreedom-senales, Cloudflare + KV).
   Guarda y sirve las señales de los traders con licencia. El contrato no guarda señales (caro): aquí viven,
   y el worker comprueba on-chain quién puede leerlas (licenciaValida, tieneAcceso, tieneAccesoSenal, esOwner).

   Dos firmas, las dos gratis (EIP-191, no mueven fondos):
   · El TRADER firma cada señal que publica (prueba de autoría; el hash queda y se puede sellar on-chain).
   · El LECTOR que pagó firma UNA vez cada 30 días para abrir sesión. Nunca firma por señal.
   El hash y los dos mensajes deben coincidir byte a byte con workers/senales/src/worker.js. */
import { cuentaDe } from './contrato.js?v=2';

export const WORKER = 'https://decfreedom-senales.yamicelanvivesqui.workers.dev';
const SES_KEY = 'sg-ses';
const MSG_PUBLICAR = (hash) => `DecFreedom Signals \u00B7 publish v1\n${hash}`;
const MSG_SESION = (addr, iso) => `DecFreedom Signals \u00B7 sign in\nwallet: ${addr}\nvalid until: ${iso}\n\nThis signature only proves you own this wallet. It costs nothing and moves no funds.`;

function prov(wallet, ethers) { const p = (wallet && wallet.proveedorActivo && wallet.proveedorActivo()) || window.ethereum; return new ethers.BrowserProvider(p); }
async function firmante(wallet, ethers) {
  if (!cuentaDe(wallet)) { try { await wallet.conectar(); } catch (_) {} }
  const cuenta = cuentaDe(wallet); if (!cuenta) throw Object.assign(new Error('sin wallet'), { mensaje: 'Connect your wallet first.' });
  return { signer: await prov(wallet, ethers).getSigner(), cuenta };
}
const num = (x) => { const n = Number(x); return Number.isFinite(n) && n > 0 ? n : null; };

/** Canoniza una señal EXACTAMENTE como el worker antes de hashear. */
export function canonica(s, ethers) {
  return {
    trader: ethers.getAddress(s.trader), asset: String(s.asset).toUpperCase(), mk: String(s.mk || 'crypto').slice(0, 12), side: s.side,
    lev: String(s.lev || '1x').slice(0, 6), tf: String(s.tf || '').slice(0, 4), modo: s.modo === 'market' ? 'market' : 'limit',
    e: num(s.e), sl: num(s.sl), tp: num(s.tp), ttlH: Math.min(24 * 14, Math.max(1, Number(s.ttlH) || 24)),
    title: String(s.title || '').slice(0, 120), text: String(s.text || '').slice(0, 1200), img: s.img || '', nonce: String(s.nonce || ''),
  };
}
export function hashSenal(c, ethers) {
  const o = {}; for (const k of Object.keys(c).sort()) { if (k === 'img' || k === 'firma') continue; const v = c[k]; if (v !== undefined && v !== null && v !== '') o[k] = v; }
  if (c.img) o.imgHash = ethers.id(c.img);
  return ethers.id(JSON.stringify(o));
}

/* ── sesión de lectura (una firma cada 30 días) ── */
export function sesionGuardada(cuenta) {
  try { const s = JSON.parse(localStorage.getItem(SES_KEY) || 'null'); if (s && s.w && s.exp > Date.now() + 60000 && (!cuenta || s.w.toLowerCase() === String(cuenta).toLowerCase())) return s; } catch (_) {}
  return null;
}
export const cabeceraSesion = (cuenta) => { const s = sesionGuardada(cuenta); return s ? `${s.w}.${s.exp}.${s.sig}` : ''; };
/** Abre sesión firmando una vez. Devuelve la cabecera x-df-auth. */
export async function abrirSesion(wallet, ethers) {
  const ya = cabeceraSesion(cuentaDe(wallet)); if (ya) return ya;
  const { signer, cuenta } = await firmante(wallet, ethers);
  const w = ethers.getAddress(cuenta); const exp = Date.now() + 30 * 86400000;
  const sig = await signer.signMessage(MSG_SESION(w, new Date(exp).toISOString()));
  try { localStorage.setItem(SES_KEY, JSON.stringify({ w, exp, sig })); } catch (_) {}
  return `${w}.${exp}.${sig}`;
}
export function cerrarSesion() { try { localStorage.removeItem(SES_KEY); } catch (_) {} }

async function pedir(ruta, opts = {}, cuenta) {
  const h = { ...(opts.headers || {}) }; const auth = cabeceraSesion(cuenta); if (auth) h['x-df-auth'] = auth;
  const r = await fetch(WORKER + ruta, { ...opts, headers: h });
  let j = null; try { j = await r.json(); } catch (_) {}
  if (!r.ok || !j || j.ok === false) throw Object.assign(new Error((j && j.error) || ('HTTP ' + r.status)), { codigo: j && j.error, estado: r.status });
  return j;
}
/** Señales (todas o de un trader). Si hay sesión válida, las pagadas llegan abiertas. */
export async function traer(trader, cuenta) { const j = await pedir('/senales' + (trader ? '?trader=' + encodeURIComponent(trader) : ''), {}, cuenta); return j.senales || []; }

/** Analistas de la casa: se calculan fuera (GitHub Actions) y el worker los sirve ya bloqueados según el acceso
    on-chain de quien pregunta (con sesión válida, los pagados llegan completos; sin pagar, solo el gancho). */
export async function traerCasa(cuenta) { const j = await pedir('/casa', {}, cuenta); return { ts: j.ts || 0, analistas: j.analistas || [] }; }

/** Publica: firma el hash y lo manda. `senal` = {asset, mk, side, lev, tf, modo, e, sl, tp, ttlH, title, text, img}. */
export async function publicar(wallet, ethers, senal) {
  const { signer, cuenta } = await firmante(wallet, ethers);
  const c = canonica({ ...senal, trader: cuenta, nonce: Date.now() + '-' + Math.random().toString(36).slice(2, 10) }, ethers);
  if (!c.e || !c.sl || !c.tp) throw Object.assign(new Error('niveles'), { mensaje: 'Entry, target and stop must be numbers above zero.' });
  const hash = hashSenal(c, ethers);
  const firma = await signer.signMessage(MSG_PUBLICAR(hash));
  try { return await pedir('/publicar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ senal: c, firma }) }, cuenta); } catch (e) { throw legible(e); }
}
export async function cancelar(wallet, ethers, id) { await abrirSesion(wallet, ethers); try { return await pedir('/cancelar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }, cuentaDe(wallet)); } catch (e) { throw legible(e); } }
export async function marcarSellada(wallet, ethers, id, tx) { await abrirSesion(wallet, ethers); return pedir('/sellado', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, tx }) }, cuentaDe(wallet)); }

const ERR = { licencia: 'Your trader licence is not active. Pay or renew it first.', firma: 'The signature did not match. Try again.', repetida: 'This exact signal was already published.', niveles_lado: 'For a Long the stop goes below the entry and the target above; for a Short the other way round.', niveles: 'Entry, target and stop must be numbers above zero.', img: 'The image is too big (max 400 KB) or is not an image.', rpc: 'The blockchain did not answer. Try again in a moment.', auth: 'Sign in with your wallet first.', resuelta: 'This signal is already resolved and cannot be cancelled.', ruta: 'Service route not found.' };
function legible(e) { if (e && e.mensaje) return e; const m = ERR[e && e.codigo] || (String(e && e.message || e).includes('Failed to fetch') ? 'The Signals service is unreachable right now.' : ('Could not complete: ' + String(e && e.message || e).slice(0, 120))); return Object.assign(e instanceof Error ? e : new Error(m), { mensaje: m }); }
