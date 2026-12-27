/* index.js — Worker de verificación de Señales (Cloudflare). READ-ONLY de blockchain, SIN wallet keeper.
   Único trabajo hoy: recibir una petición firmada para guardar el PERFIL (nombre+foto) de una wallet,
   comprobar que la firma EIP-191 es de esa misma wallet, y recién entonces escribir en Firestore él
   (el front deja de escribir directo; así nadie puede sobrescribir el perfil de otro — arregla
   CRITICAL-1 de la auditoría).

   Lo que NO hace: no tiene clave privada de keeper, no ejecuta órdenes, no mueve fondos, no sondea
   precios, no tiene cron. Si algún día hay señales de pago guardadas en servidor, aquí se añadirá la
   ruta /senal que comprueba tieneAcceso() on-chain antes de entregarlas (ver README). Por ahora las
   señales se calculan en el navegador y no pasan por aquí.

   Secretos/vars de Cloudflare (nunca en el repo):
     SA_JSON      (secret) JSON del service account de Firebase con permiso de Datastore.
     PROJECT      (var)    id del proyecto Firestore. Por defecto criptocuba-logos.
     ALLOW_ORIGIN (var)    origen permitido para CORS. Por defecto https://decfreedom.com
*/
import { verificaPerfil } from './verify.js';

const COLECCION = 'perfiles';
let _tok = { valor: '', expira: 0 };           // cache del token del service account (ámbito de módulo)

/*──────── utilidades ────────*/
function b64url(buf) {
  const b = buf instanceof ArrayBuffer ? new Uint8Array(buf) : buf;
  let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlStr(str) { return btoa(unescape(encodeURIComponent(str))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
function pemABuffer(pem) {
  const cuerpo = pem.replace(/-----BEGIN [^-]+-----/, '').replace(/-----END [^-]+-----/, '').replace(/\s+/g, '');
  const bin = atob(cuerpo); const u = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
  return u.buffer;
}

/* Token OAuth del service account (RS256 con WebCrypto). Se cachea ~55 min. */
async function tokenSA(env) {
  const ahora = Math.floor(Date.now() / 1000);
  if (_tok.valor && _tok.expira - 60 > ahora) return _tok.valor;
  const sa = JSON.parse(env.SA_JSON);
  const header = b64urlStr(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = b64urlStr(JSON.stringify({
    iss: sa.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: ahora, exp: ahora + 3600,
  }));
  const data = header + '.' + claim;
  const key = await crypto.subtle.importKey('pkcs8', pemABuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const firma = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(data));
  const jwt = data + '.' + b64url(firma);
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=' + jwt,
  });
  if (!r.ok) throw new Error('token SA ' + r.status);
  const j = await r.json();
  _tok = { valor: j.access_token, expira: ahora + (j.expires_in || 3600) };
  return _tok.valor;
}

/* Escribe el perfil en Firestore como admin (Bearer del SA), solo los campos presentes. */
async function escribirPerfil(env, { wallet, nombre, foto, ts }) {
  const project = env.PROJECT || 'criptocuba-logos';
  const fields = { ts: { integerValue: String(ts) } };
  if (typeof nombre === 'string') fields.nombre = { stringValue: nombre.slice(0, 58) };
  if (typeof foto === 'string' && foto) fields.foto = { stringValue: foto };
  const mask = Object.keys(fields).map(k => 'updateMask.fieldPaths=' + k).join('&');
  const url = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/${COLECCION}/${wallet}?${mask}`;
  const tok = await tokenSA(env);
  const r = await fetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
    body: JSON.stringify({ fields }),
  });
  return r.ok;
}

function cors(env) {
  return {
    'Access-Control-Allow-Origin': env.ALLOW_ORIGIN || 'https://decfreedom.com',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}
const json = (obj, status, env) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json', ...cors(env) },
});

export default {
  async fetch(req, env) {
    const h = cors(env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);

    if (req.method === 'GET' && url.pathname === '/salud') return json({ ok: true, servicio: 'senales-verificador' }, 200, env);

    if (req.method === 'POST' && url.pathname === '/perfil') {
      let body; try { body = await req.json(); } catch (_) { return json({ ok: false, error: 'json invalido' }, 400, env); }
      const v = verificaPerfil(body);
      if (!v.ok) return json(v, 400, env);
      try {
        const ok = await escribirPerfil(env, v);
        return ok ? json({ ok: true }, 200, env) : json({ ok: false, error: 'firestore rechazo' }, 502, env);
      } catch (e) { return json({ ok: false, error: 'fallo al escribir: ' + e.message }, 502, env); }
    }

    return json({ ok: false, error: 'ruta no encontrada' }, 404, env);
  },
};
