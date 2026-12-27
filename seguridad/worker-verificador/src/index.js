/* index.js — Worker de perfiles de DecFreedom (Cloudflare, almacenamiento en KV).
   SIN wallet keeper, SIN Firebase, SIN clave privada.

   - POST /perfil  : verifica la firma EIP-191 (que el firmante sea la wallet) y guarda el
                     perfil en KV. Fusiona: si solo mandas nombre, no borra la foto, y al revés.
   - GET  /perfil?wallet=0x...  : devuelve { nombre, foto } (lectura pública, cacheada 30 s).
   - GET  /perfiles             : lista [{ wallet, nombre, foto }] de quienes tienen nombre
                                   (para el ranking), cacheada 30 s.
   - GET  /salud                : estado.
   - POST /migrar?token=...      : copia única de los perfiles de Firestore a KV (se desactiva
                                   quitando MIGRA_TOKEN tras usarla).

   Pensado para no saturar: KV (lecturas baratas y cacheadas en el borde). El sistema de LOGOS
   en Firestore NO se toca; esto solo maneja la coleccion de perfiles.

   Vars/bindings de Cloudflare: PERFILES (KV), ALLOW_ORIGIN (texto), MIGRA_TOKEN (solo durante la migración).
*/
import { verificaPerfil } from './verify.js';

function cors(env) {
  return {
    'Access-Control-Allow-Origin': (env && env.ALLOW_ORIGIN) || 'https://decfreedom.com',
    'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
}
const json = (obj, status, env, extra) => new Response(JSON.stringify(obj), {
  status, headers: { 'Content-Type': 'application/json', ...cors(env), ...(extra || {}) },
});

export default {
  async fetch(req, env, ctx) {
    const h = cors(env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
    const url = new URL(req.url);
    const cache = caches.default;

    if (req.method === 'GET' && url.pathname === '/salud') {
      return json({ ok: true, servicio: 'senales-verificador', store: 'kv' }, 200, env);
    }

    // Leer un perfil (cacheado en el borde 30 s)
    if (req.method === 'GET' && url.pathname === '/perfil') {
      const w = (url.searchParams.get('wallet') || '').toLowerCase();
      if (!/^0x[0-9a-f]{40}$/.test(w)) return json({ nombre: '', foto: '' }, 200, env);
      const ck = new Request(url.toString());
      const hit = await cache.match(ck); if (hit) return hit;
      const v = (await env.PERFILES.get('p:' + w, 'json')) || {};
      const r = json({ nombre: v.nombre || '', foto: v.foto || '' }, 200, env, { 'Cache-Control': 'public, max-age=30' });
      ctx.waitUntil(cache.put(ck, r.clone()));
      return r;
    }

    // Listar perfiles con nombre, para el ranking (cacheado 30 s)
    if (req.method === 'GET' && url.pathname === '/perfiles') {
      const ck = new Request(url.toString());
      const hit = await cache.match(ck); if (hit) return hit;
      const out = [];
      let cursor;
      do {
        const lista = await env.PERFILES.list({ prefix: 'p:', cursor });
        for (const k of lista.keys) {
          const v = await env.PERFILES.get(k.name, 'json');
          if (v && v.nombre) out.push({ wallet: k.name.slice(2), nombre: v.nombre, foto: v.foto || '' });
        }
        cursor = lista.list_complete ? null : lista.cursor;
      } while (cursor);
      const r = json(out, 200, env, { 'Cache-Control': 'public, max-age=30' });
      ctx.waitUntil(cache.put(ck, r.clone()));
      return r;
    }

    // Guardar perfil (verifica firma, fusiona y escribe en KV)
    if (req.method === 'POST' && url.pathname === '/perfil') {
      let body; try { body = await req.json(); } catch (_) { return json({ ok: false, error: 'json invalido' }, 400, env); }
      const v = verificaPerfil(body);
      if (!v.ok) return json(v, 400, env);
      const key = 'p:' + v.wallet;
      const prev = (await env.PERFILES.get(key, 'json')) || {};
      const next = {
        nombre: (typeof v.nombre === 'string') ? v.nombre.slice(0, 58) : (prev.nombre || ''),
        foto: (typeof v.foto === 'string' && v.foto) ? v.foto : (prev.foto || ''),
        ts: v.ts,
      };
      await env.PERFILES.put(key, JSON.stringify(next));
      return json({ ok: true }, 200, env);
    }

    // Migración única desde Firestore (protegida por token). Tras usarla se quita MIGRA_TOKEN.
    if (req.method === 'POST' && url.pathname === '/migrar') {
      if (!env.MIGRA_TOKEN || url.searchParams.get('token') !== env.MIGRA_TOKEN) return json({ ok: false, error: 'no' }, 403, env);
      const API = 'AIzaSyA1xJSheXdcUo5v0jZXGWTvYr3rfK5SifQ';
      const BASE = 'https://firestore.googleapis.com/v1/projects/criptocuba-logos/databases/(default)/documents/perfiles';
      let token = '', n = 0;
      do {
        const u = BASE + '?key=' + API + '&pageSize=300' + (token ? '&pageToken=' + encodeURIComponent(token) : '');
        const d = await (await fetch(u)).json();
        for (const doc of (d.documents || [])) {
          const f = doc.fields || {}; const w = (doc.name || '').split('/').pop().toLowerCase();
          if (!/^0x[0-9a-f]{40}$/.test(w)) continue;
          const rec = {
            nombre: (f.nombre && f.nombre.stringValue) || '',
            foto: (f.foto && f.foto.stringValue) || '',
            ts: Number((f.ts && f.ts.integerValue) || Date.now()),
          };
          await env.PERFILES.put('p:' + w, JSON.stringify(rec)); n++;
        }
        token = d.nextPageToken || '';
      } while (token);
      return json({ ok: true, migrados: n }, 200, env);
    }

    return json({ ok: false, error: 'ruta no encontrada' }, 404, env);
  },
};
